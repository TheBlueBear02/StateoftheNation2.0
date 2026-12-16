"""Current-Knesset committee agenda items (KNS_CmtSessionItem).

The entity has no Knesset number. Scope is the current term's committee
sessions: OData KNS_CommitteeSession filtered by KnessetNum, then
KNS_CmtSessionItem filtered by those CommitteeSessionIDs. Older terms
(K25 is tens of thousands of rows) are never requested.

Items whose session is not in our database are skipped. A skipped session
holds the LastUpdatedDate watermark so the next run retries them. A missing
watermark, Friday in Asia/Jerusalem, `--full`, or `--backfill` reads every
item on the current term's sessions.
"""

from __future__ import annotations

from datetime import datetime

from incremental_sync import OVERLAP_BUFFER, parse_odata_datetime, run_full_reason
from odata_client import fetch_odata

ENTITY = "KNS_CmtSessionItem"
SESSION_FILTER_BATCH = 20


def agenda_full_reason(
    *,
    force_full: bool,
    backfill: bool,
    now: datetime | None = None,
) -> str | None:
    """Why this run should ignore the agenda-item watermark, or None."""
    if force_full:
        return "flag"
    if backfill:
        return "backfill"
    return run_full_reason(False, now)


def plan_item_fetch(
    watermark: datetime | None,
    *,
    full_reason: str | None,
) -> datetime | None:
    """Lower bound for LastUpdatedDate, or None for every current-term item."""
    if full_reason or watermark is None:
        return None
    return watermark - OVERLAP_BUFFER


def session_id_batches(session_ids: list[int], *, size: int = SESSION_FILTER_BATCH) -> list[list[int]]:
    """Unique ids, original order, split so each OData `$filter` stays short."""
    seen: set[int] = set()
    unique: list[int] = []
    for session_id in session_ids:
        if session_id in seen:
            continue
        seen.add(session_id)
        unique.append(session_id)
    if size < 1:
        raise ValueError("batch size must be positive")
    return [unique[index : index + size] for index in range(0, len(unique), size)]


def item_odata_filter(session_ids: list[int], since: datetime | None) -> str:
    """OR of CommitteeSessionID, optionally AND a LastUpdatedDate lower bound.

    The session list is the current Knesset only. There is no KnessetNum on
    KNS_CmtSessionItem, and a date filter alone would pull other terms.
    """
    if not session_ids:
        raise ValueError("agenda item filter needs at least one session id")
    sessions = " or ".join(
        f"CommitteeSessionID eq {int(session_id)}" for session_id in session_ids
    )
    clause = f"({sessions})"
    if since is None:
        return clause
    stamp = since.strftime("%Y-%m-%dT%H:%M:%S")
    return f"{clause} and LastUpdatedDate gt datetime'{stamp}'"


def _as_int(value: object) -> int | None:
    if isinstance(value, bool) or value is None:
        return None
    if isinstance(value, int):
        return value
    text = str(value).strip()
    if not text:
        return None
    try:
        return int(text)
    except ValueError:
        return None


def _clean_text(value: object) -> str | None:
    if value is None:
        return None
    text = str(value).strip()
    return text or None


def prepare_item_rows(
    raw: list[dict],
    session_by_oid: dict[int, int],
    type_names: dict[int, str],
    status_names: dict[int, str],
) -> tuple[list[dict], int, list[int], int]:
    """Map OData rows to upsert payloads.

    Returns (rows, invalid_count, missing_session_oids, missing_item_count).
    A later duplicate CmtSessionItemID replaces the earlier one.
    Rows with no session in `session_by_oid` are omitted and counted so the
    caller can hold the watermark. Rows missing their OData ids are invalid
    and are not retried via the watermark.
    """
    by_id: dict[int, dict] = {}
    invalid = 0
    missing: list[int] = []
    missing_seen: set[int] = set()
    missing_items = 0
    for row in raw:
        item_id = _as_int(row.get("CmtSessionItemID"))
        session_oid = _as_int(row.get("CommitteeSessionID"))
        item_ref = _as_int(row.get("ItemID"))
        type_id = _as_int(row.get("ItemTypeID"))
        if item_id is None or session_oid is None or item_ref is None or type_id is None:
            invalid += 1
            continue
        session_id = session_by_oid.get(session_oid)
        if session_id is None:
            missing_items += 1
            if session_oid not in missing_seen:
                missing_seen.add(session_oid)
                missing.append(session_oid)
            continue
        status_id = _as_int(row.get("StatusID"))
        ordinal = _as_int(row.get("Ordinal"))
        if ordinal is not None and ordinal < 0:
            ordinal = None
        by_id[item_id] = {
            "knesset_cmt_session_item_id": item_id,
            "session_id": session_id,
            "knesset_item_id": item_ref,
            "item_type_id": type_id,
            "item_type_desc": type_names.get(type_id),
            "ordinal": ordinal,
            "status_id": status_id,
            "status_desc": status_names.get(status_id) if status_id is not None else None,
            "name": _clean_text(row.get("Name")),
        }
    return list(by_id.values()), invalid, missing, missing_items


def agenda_item_ids(
    rows: list[dict],
    *,
    allowed_session_ids: set[int] | None = None,
) -> frozenset[int]:
    """CmtSessionItemIDs, optionally limited to sessions we already store."""
    found: set[int] = set()
    for row in rows:
        item_id = _as_int(row.get("CmtSessionItemID"))
        session_id = _as_int(row.get("CommitteeSessionID"))
        if item_id is None or session_id is None:
            continue
        if allowed_session_ids is not None and session_id not in allowed_session_ids:
            continue
        found.add(item_id)
    return frozenset(found)


def unmapped_type_ids(rows: list[dict]) -> list[int]:
    found = {
        int(row["item_type_id"])
        for row in rows
        if row.get("item_type_id") is not None and not row.get("item_type_desc")
    }
    return sorted(found)


def knesset_committee_session_ids(knesset_num: int) -> tuple[list[int], str]:
    """CommitteeSessionIDs for one Knesset, from live OData only.

    Hasadna is not a fallback: those dumps are stale for committees and would
    mix in the wrong term. Returns (ids, source).
    """
    meta: dict = {}
    rows = fetch_odata(
        "KNS_CommitteeSession",
        f"KnessetNum eq {int(knesset_num)}",
        allow_hasadna_fallback=False,
        fetch_meta=meta,
    )
    ids: list[int] = []
    seen: set[int] = set()
    for row in rows:
        session_id = _as_int(row.get("CommitteeSessionID"))
        if session_id is None or session_id in seen:
            continue
        seen.add(session_id)
        ids.append(session_id)
    return ids, str(meta.get("source") or "odata")


def collect_cmt_session_items(
    session_ids: list[int],
    *,
    since: datetime | None,
) -> tuple[list[dict], str]:
    """Fetch KNS_CmtSessionItem for these sessions only.

    An empty session list does not call OData. Returns (rows, source).
    `source` is `none` when nothing was requested.
    """
    if not session_ids:
        return [], "none"
    rows: list[dict] = []
    source = "odata"
    for batch in session_id_batches(session_ids):
        meta: dict = {}
        part = fetch_odata(
            ENTITY,
            item_odata_filter(batch, since),
            keep_datetime=True,
            allow_hasadna_fallback=False,
            fetch_meta=meta,
        )
        rows.extend(part)
        source = str(meta.get("source") or source)
    return rows, source


def lookup_item_names() -> tuple[dict[int, str], dict[int, str]]:
    """KNS_ItemType and KNS_Status descriptions. Raises when either is empty."""
    type_names: dict[int, str] = {}
    for row in fetch_odata("KNS_ItemType", allow_hasadna_fallback=False):
        type_id = _as_int(row.get("ItemTypeID"))
        name = _clean_text(row.get("Desc"))
        if type_id is not None and name:
            type_names[type_id] = name
    status_names: dict[int, str] = {}
    for row in fetch_odata("KNS_Status", allow_hasadna_fallback=False):
        status_id = _as_int(row.get("StatusID"))
        name = _clean_text(row.get("Desc"))
        if status_id is not None and name:
            status_names[status_id] = name
    if not type_names or not status_names:
        raise RuntimeError(
            "KNS_ItemType or KNS_Status returned no names — agenda items were not written"
        )
    return type_names, status_names


def preview_knesset_agenda_items(knesset_num: int) -> dict:
    """Read-only count of one Knesset's agenda items. Does not touch the database.

    Every OData session is treated as known, so the count is the term's items
    rather than the subset already stored.
    """
    session_ids, session_source = knesset_committee_session_ids(knesset_num)
    raw, item_source = collect_cmt_session_items(session_ids, since=None)
    type_names, status_names = lookup_item_names()
    prepared, invalid, missing, _missing_items = prepare_item_rows(
        raw,
        {session_id: session_id for session_id in session_ids},
        type_names,
        status_names,
    )
    by_type: dict[str, int] = {}
    for row in prepared:
        key = str(row["item_type_id"])
        by_type[key] = by_type.get(key, 0) + 1
    parsed = [
        stamp
        for stamp in (parse_odata_datetime(row.get("LastUpdatedDate")) for row in raw)
        if stamp is not None
    ]
    return {
        "knesset_num": knesset_num,
        "session_count": len(session_ids),
        "sessions_with_items": len(
            {
                session_id
                for session_id in (_as_int(row.get("CommitteeSessionID")) for row in raw)
                if session_id is not None
            }
        ),
        "session_source": session_source,
        "item_source": item_source,
        "item_count": len(prepared),
        "invalid": invalid,
        "missing_sessions": len(missing),
        "with_status": sum(1 for row in prepared if row.get("status_id") is not None),
        "by_item_type_id": by_type,
        "unmapped_item_type_ids": unmapped_type_ids(prepared),
        "last_updated_min": min(parsed).strftime("%Y-%m-%dT%H:%M:%S") if parsed else None,
        "last_updated_max": max(parsed).strftime("%Y-%m-%dT%H:%M:%S") if parsed else None,
    }
