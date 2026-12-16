#!/usr/bin/env python3
"""Fail loudly when the synced Knesset data does not match the current term.

Checks (recorded in pipeline_runs, action=consistency-check):
  - OData IsCurrent Knesset != knessets.is_active
  - current-Knesset memberships with null faction_id
  - OData current committees missing from knesset_committees
  - committees marked current, or last synced, for a non-current Knesset
  - OData current government (GovernmentNum on IsCurrent ministerial positions)
    != governments.is_active
  - the active government has no open minister_appointments (end_date null)
  - (warning) active government exists but no active-Knesset faction has
    is_coalition=true — coalition flags are manual, not in OData
  - current-Knesset committee agenda items (KNS_CmtSessionItem) whose session
    is already stored, missing from knesset_committee_session_items
  - knesset_committee_session_items table missing

A null faction_id is a warning, not a failure, while knessets.start_date is
less than NULL_FACTION_GRACE_DAYS (default 14) ago, and whenever
NULL_FACTION_WARN_ONLY is true. The warning is still logged and stored on
the pipeline_runs row. After the grace it fails the job again. Missing
is_coalition flags are always a non-fatal warning. Every other check is
always a failure.

Exit 0 when there is no hard issue. Exit 1 on any hard issue or on a crash.
Provisional election-list faction links are reported but are not a failure.
"""

from __future__ import annotations

import logging
import os
import sys
from datetime import date, datetime, timezone
from pathlib import Path

from committee_session_items import (
    agenda_item_ids,
    collect_cmt_session_items,
)
from current_knesset import (
    database_active_knesset_number,
    odata_current_knesset_number,
)
from government_sync import (
    current_government_numbers,
    select_current_government_number,
)
from knesset_term import ConsistencyFacts, evaluate_consistency
from load_all_knesset_data import get_supabase
from odata_client import fetch_odata
from provisional_factions import provisional_column_ready

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from record_pipeline_run import record_pipeline_run  # noqa: E402

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-8s  %(message)s",
    datefmt="%H:%M:%S",
)
log = logging.getLogger(__name__)


def _knesset_row(sb, knesset_number: int | None) -> tuple[int | None, date | None]:
    if knesset_number is None:
        return None, None
    rows = (
        sb.table("knessets")
        .select("id, start_date")
        .eq("knesset_number", knesset_number)
        .limit(1)
        .execute()
        .data
        or []
    )
    if not rows:
        return None, None
    raw_start = rows[0].get("start_date")
    start: date | None = None
    if isinstance(raw_start, str) and raw_start:
        start = date.fromisoformat(raw_start[:10])
    return int(rows[0]["id"]), start


def _count(sb, table: str, build) -> int:
    query = build(sb.table(table).select("id", count="exact")).limit(1)
    result = query.execute()
    if result.count is not None:
        return int(result.count)
    return len(result.data or [])


def _fetch_all(sb, table: str, columns: str, build) -> list[dict]:
    rows: list[dict] = []
    page_size = 1000
    offset = 0
    while True:
        query = build(sb.table(table).select(columns))
        batch = query.range(offset, offset + page_size - 1).execute().data or []
        rows.extend(batch)
        if len(batch) < page_size:
            break
        offset += page_size
    return rows


def _committee_ids_for_knesset(sb, knesset_id: int | None) -> frozenset[int]:
    if knesset_id is None:
        return frozenset()
    rows = _fetch_all(
        sb,
        "knesset_committees",
        "knesset_committee_id",
        lambda query: query.eq("knesset_id", knesset_id),
    )
    return frozenset(
        int(row["knesset_committee_id"])
        for row in rows
        if row.get("knesset_committee_id") is not None
    )


def _committees_marked_current(sb) -> frozenset[int]:
    rows = _fetch_all(
        sb,
        "knesset_committees",
        "knesset_id, knesset:knessets(knesset_number)",
        lambda query: query.eq("is_current", True),
    )
    numbers: set[int] = set()
    for row in rows:
        knesset = row.get("knesset")
        if isinstance(knesset, list):
            knesset = knesset[0] if knesset else None
        if isinstance(knesset, dict) and knesset.get("knesset_number") is not None:
            numbers.add(int(knesset["knesset_number"]))
    return frozenset(numbers)


def _last_committees_sync_knesset(sb) -> int | None:
    rows = (
        sb.table("pipeline_runs")
        .select("summary")
        .eq("pipeline", "knesset-committees")
        .order("finished_at", desc=True)
        .limit(1)
        .execute()
        .data
        or []
    )
    if not rows:
        return None
    summary = rows[0].get("summary") or {}
    if not isinstance(summary, dict):
        return None
    raw = summary.get("knesset_num")
    if raw is None:
        return None
    try:
        return int(raw)
    except (TypeError, ValueError):
        return None


def _odata_current_government_number() -> int | None:
    """Highest GovernmentNum on an IsCurrent ministerial position.

    KNS_Government does not exist. IsCurrent eq true is paginated; ministerial
    rows are the ones that also carry GovMinistryID.
    """
    rows = fetch_odata("KNS_PersonToPosition", "IsCurrent eq true")
    numbers = current_government_numbers(rows)
    if len(numbers) > 1:
        log.warning(
            "OData IsCurrent is set on multiple governments %s — using %s",
            numbers,
            max(numbers),
        )
    return select_current_government_number(numbers)


def _database_active_government(sb) -> tuple[int | None, int | None]:
    """(government_number, id) for governments.is_active. Highest number if several."""
    rows = (
        sb.table("governments")
        .select("id, government_number")
        .eq("is_active", True)
        .execute()
        .data
        or []
    )
    parsed = [
        (int(row["government_number"]), int(row["id"]))
        for row in rows
        if row.get("government_number") is not None and row.get("id") is not None
    ]
    if not parsed:
        return None, None
    if len(parsed) > 1:
        log.warning(
            "Multiple governments.is_active rows %s — using the highest number",
            [number for number, _gov_id in parsed],
        )
    number, gov_id = max(parsed, key=lambda item: item[0])
    return number, gov_id


def _odata_current_committee_ids(knesset_number: int) -> frozenset[int]:
    rows = fetch_odata("KNS_Committee", f"KnessetNum eq {knesset_number}")
    ids: set[int] = set()
    for row in rows:
        if not row.get("IsCurrent"):
            continue
        committee_id = row.get("CommitteeID")
        if committee_id is None:
            continue
        ids.add(int(committee_id))
    return frozenset(ids)


def _items_table_missing(exc: BaseException) -> bool:
    text = str(exc).lower()
    if "knesset_committee_session_items" not in text:
        return False
    return any(
        token in text
        for token in (
            "does not exist",
            "schema cache",
            "pgrst205",
            "could not find the table",
        )
    )


def _session_items_table_ready(sb) -> bool:
    try:
        sb.table("knesset_committee_session_items").select("id").limit(1).execute()
        return True
    except Exception as exc:
        if _items_table_missing(exc):
            return False
        raise


def _current_knesset_sessions(sb, knesset_id: int) -> list[dict]:
    committees = _fetch_all(
        sb,
        "knesset_committees",
        "id",
        lambda query: query.eq("knesset_id", knesset_id),
    )
    committee_ids = [
        int(row["id"]) for row in committees if row.get("id") is not None
    ]
    rows: list[dict] = []
    for start in range(0, len(committee_ids), 80):
        chunk = committee_ids[start : start + 80]
        rows.extend(
            _fetch_all(
                sb,
                "knesset_committee_sessions",
                "id, knesset_session_id",
                lambda query, chunk=chunk: query.in_("committee_id", chunk),
            )
        )
    return rows


def _db_session_item_ids(sb, session_ids: list[int]) -> frozenset[int]:
    found: set[int] = set()
    for start in range(0, len(session_ids), 80):
        chunk = session_ids[start : start + 80]
        rows = _fetch_all(
            sb,
            "knesset_committee_session_items",
            "knesset_cmt_session_item_id",
            lambda query, chunk=chunk: query.in_("session_id", chunk),
        )
        for row in rows:
            item_id = row.get("knesset_cmt_session_item_id")
            if item_id is not None:
                found.add(int(item_id))
    return frozenset(found)


def _agenda_item_facts(
    sb, knesset_id: int | None
) -> tuple[bool, bool, frozenset[int] | None, frozenset[int] | None]:
    """(table_ready, lookup_ok, odata_ids, db_ids).

    Compared ids are agenda items whose committee session is already stored
    for this Knesset. Items for sessions we do not have are out of scope.
    None ids mean the check is skipped or the lookup failed.
    """
    if knesset_id is None:
        return True, True, None, None
    try:
        ready = _session_items_table_ready(sb)
    except Exception as exc:
        log.error("Committee agenda item table probe failed: %s", exc)
        return True, False, None, None
    if not ready:
        return False, True, None, None
    try:
        sessions = _current_knesset_sessions(sb, knesset_id)
        odata_session_ids = [
            int(row["knesset_session_id"])
            for row in sessions
            if row.get("knesset_session_id") is not None
        ]
        internal_ids = [
            int(row["id"]) for row in sessions if row.get("id") is not None
        ]
        db_ids = _db_session_item_ids(sb, internal_ids)
        raw, _source = collect_cmt_session_items(odata_session_ids, since=None)
        odata_ids = agenda_item_ids(
            raw, allowed_session_ids=set(odata_session_ids)
        )
        return True, True, odata_ids, db_ids
    except Exception as exc:
        if _items_table_missing(exc):
            return False, True, None, None
        log.error("OData committee agenda item lookup failed: %s", exc)
        return True, False, None, None


def load_facts(sb) -> ConsistencyFacts:
    lookup_ok = True
    odata_number = None
    try:
        odata_number = odata_current_knesset_number()
    except Exception as exc:
        lookup_ok = False
        log.error("OData current-Knesset lookup failed: %s", exc)

    db_number = database_active_knesset_number(sb)
    target_number = odata_number if odata_number is not None else db_number
    target_id, knesset_start = _knesset_row(sb, target_number)
    column_ready = provisional_column_ready(sb)

    null_factions = 0
    provisional_factions = 0
    coalition_factions: int | None = None
    if target_id is not None:
        null_factions = _count(
            sb,
            "knesset_memberships",
            lambda query: query.eq("knesset_id", target_id).is_("faction_id", "null"),
        )
        if column_ready:
            provisional_factions = _count(
                sb,
                "knesset_memberships",
                lambda query: query.eq("knesset_id", target_id).eq(
                    "faction_id_provisional", True
                ),
            )
        coalition_factions = _count(
            sb,
            "knesset_factions",
            lambda query: query.eq("knesset_id", target_id).eq("is_coalition", True),
        )

    committee_ids: frozenset[int] | None
    if odata_number is None:
        committee_ids = frozenset()
    else:
        try:
            committee_ids = _odata_current_committee_ids(odata_number)
        except Exception as exc:
            log.error("OData current-committee lookup failed: %s", exc)
            committee_ids = None

    government_lookup_ok = True
    odata_government = None
    try:
        odata_government = _odata_current_government_number()
    except Exception as exc:
        government_lookup_ok = False
        log.error("OData current-government lookup failed: %s", exc)

    (
        items_ready,
        items_lookup_ok,
        odata_item_ids,
        db_item_ids,
    ) = _agenda_item_facts(sb, target_id)

    db_government, db_government_id = _database_active_government(sb)
    open_appointments = None
    if db_government_id is not None:
        open_appointments = _count(
            sb,
            "minister_appointments",
            lambda query: query.eq("government_id", db_government_id).is_(
                "end_date", "null"
            ),
        )

    return ConsistencyFacts(
        odata_knesset_lookup_ok=lookup_ok,
        odata_current_knesset=odata_number,
        db_active_knesset=db_number,
        null_faction_memberships=null_factions,
        provisional_faction_memberships=provisional_factions,
        odata_current_committee_ids=committee_ids,
        db_committee_ids_for_current=_committee_ids_for_knesset(sb, target_id),
        committees_marked_current_on_knessets=_committees_marked_current(sb),
        last_committees_sync_knesset=_last_committees_sync_knesset(sb),
        provisional_column_ready=column_ready,
        odata_government_lookup_ok=government_lookup_ok,
        odata_current_government=odata_government,
        db_active_government=db_government,
        active_government_open_appointments=open_appointments,
        current_knesset_start=knesset_start,
        active_knesset_coalition_factions=coalition_factions,
        committee_session_items_table_ready=items_ready,
        odata_session_item_lookup_ok=items_lookup_ok,
        odata_session_item_ids=odata_item_ids,
        db_session_item_ids=db_item_ids,
    )


def main() -> None:
    started = datetime.now(timezone.utc)
    sb = get_supabase()
    source = os.environ.get("PIPELINE_RUN_SOURCE", "cli")
    try:
        report = evaluate_consistency(load_facts(sb))
    except Exception as exc:
        log.exception("Knesset consistency check failed: %s", exc)
        record_pipeline_run(
            sb,
            pipeline="knesset",
            action="consistency-check",
            status="error",
            message="Knesset consistency check crashed",
            error=str(exc),
            source=source,
            started_at=started,
        )
        sys.exit(1)

    issues = report["issues"]
    warnings = report.get("warnings") or []
    for warning in warnings:
        log.warning("CONSISTENCY %s — %s", warning["code"], warning["message"])
    if issues:
        for issue in issues:
            log.error("CONSISTENCY %s — %s", issue["code"], issue["message"])
        codes = [issue["code"] for issue in issues]
        if warnings:
            codes.extend(f"{warning['code']} (warning)" for warning in warnings)
        message = "Knesset consistency failed: " + "; ".join(codes)
        error = "\n".join(
            [issue["message"] for issue in issues]
            + [warning["message"] for warning in warnings]
        )
        status = "warning"
        exit_code = 1
    else:
        message = (
            "Knesset consistency ok "
            f"(Knesset {report['current_knesset']}, "
            f"government {report['odata_current_government']}, "
            f"provisional faction links: {report['provisional_faction_memberships']})"
        )
        if warnings:
            message += " — warning: " + "; ".join(
                warning["message"] for warning in warnings
            )
            status = "warning"
        else:
            status = "success"
        error = "\n".join(warning["message"] for warning in warnings) or None
        exit_code = 0
        log.info(message)

    record_pipeline_run(
        sb,
        pipeline="knesset",
        action="consistency-check",
        status=status,
        message=message,
        error=error,
        summary=report,
        source=source,
        started_at=started,
    )
    sys.exit(exit_code)


if __name__ == "__main__":
    main()
