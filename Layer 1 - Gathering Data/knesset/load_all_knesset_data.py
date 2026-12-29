#!/usr/bin/env python3
"""
sync_knesset_data.py  (v2 — field names verified against live API)
====================
Syncs all Knesset data directly from the official Knesset OData API
into Supabase. No third-party data dependencies.

Tables updated:
  knessets · people · knesset_factions · knesset_memberships
  offices  · governments · minister_appointments

Usage:
  python load_all_knesset_data.py                        # incremental since last watermark
  python load_all_knesset_data.py --full                 # ignore watermarks
  python load_all_knesset_data.py --discover             # all known entities
  python load_all_knesset_data.py --discover KNS_Position  # one entity only
  python load_all_knesset_data.py --table people         # sync one table only

Incremental entities (KNS_Person, KNS_Faction, KNS_GovMinistry,
KNS_PersonToPosition) request LastUpdatedDate greater than the last successful
watermark minus a 6-hour overlap. The first run with no watermark is a full
fetch. Fridays in Asia/Jerusalem are a full refresh, and so is --full.
KNS_KnessetDates is always full. Rows that were not in an incremental batch
are left as they are: offices are closed for absence only on a full fetch,
and a government is closed only when a complete IsCurrent query names a
successor. A Hasadna fallback does not advance the watermark.

Requirements:
  pip install -r requirements.txt

Env vars (.env or shell):
  SUPABASE_URL         — Supabase project URL
  SUPABASE_SERVICE_KEY — service role key (NOT the anon key)
  OPENAI_API_KEY       — optional; homepage ticker after membership/appointment diffs
  PIPELINE_RUN_SOURCE  — optional; default cli (GitHub Actions sets github-actions)

Field name corrections vs v1 (from live API discovery):
  - KNS_Faction / KNS_PersonToPosition: EndDate → FinishDate
  - KNS_PersonToPosition: GovNum → GovernmentNum
  - KNS_Person: GenderID mapping removed — use GenderDesc directly ("נקבה"/"זכר")
  - KNS_GovMinistry: no NameEng, no IsShown fields
  - KNS_Government: 404 — governments are derived from KNS_PersonToPosition.GovernmentNum
"""

import os
import sys
import logging
import argparse
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path

from dotenv import load_dotenv
from supabase import create_client, Client

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from emit_site_updates import (  # noqa: E402
    diff_knesset_positions,
    emit_knesset_run_update,
    snapshot_knesset_positions,
)
from record_pipeline_run import record_pipeline_run  # noqa: E402

from current_knesset import database_active_knesset_number  # noqa: E402
from knesset_term import (  # noqa: E402
    IncomingPerson,
    MembershipFactionState,
    StoredPerson,
    active_flags_for_knesset_rows,
    current_knesset_numbers,
    knesset_numbers_to_deactivate,
    official_conflicts,
    official_faction_by_person_knesset,
    official_factions_for_existing_memberships,
    person_sync_payload,
    plan_candidate_person_links,
    plan_official_faction_writes,
    resolve_mk_odata_faction_ids,
    select_current_knesset_number,
    strip_locked_person_fields,
)
from manual_overrides import (  # noqa: E402
    FACTION_MANUAL_COLUMN,
    load_person_field_locks,
    column_ready as manual_column_ready,
)
from provisional_factions import (  # noqa: E402
    PROVISIONAL_COLUMN,
    build_provisional_plan,
    faction_write_payload,
    provisional_column_ready,
)
from government_sync import (  # noqa: E402
    CURRENT_UNSET,
    GovernmentExisting,
    aggregate_governments,
    POSITION_TYPE_COLUMN,
    appointment_payload,
    current_government_numbers,
    plan_appointment_sync,
    plan_government_sync,
    plan_office_writes,
    prepare_office_writes,
    select_current_government_number,
)
from incremental_sync import (  # noqa: E402
    FetchPlan,
    GovernmentFeed,
    INCREMENTAL_RESOURCES,
    format_watermark,
    government_feed,
    normalize_odata_dates,
    plan_entity_fetch,
    resolve_watermarks,
    run_full_reason,
    summary_watermarks,
    sync_mode_name,
    watermark_after_fetch,
)

from odata_client import (  # noqa: E402
    ODATA_BASE,
    fetch_odata,
    is_reblaze_block,
    parse_atom_feed,
)

load_dotenv()

# ── Logging ───────────────────────────────────────────────────────────────────

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-8s  %(message)s",
    datefmt="%H:%M:%S",
)
log = logging.getLogger(__name__)

# PositionIDs that mean "Knesset Member" in KNS_PersonToPosition.
# Confirmed via --discover KNS_Position against the live API:
#   43 = חבר הכנסת  (male MK)
#   61 = חברת הכנסת (female MK)
# Official FactionID for those seats often lives on faction-member rows instead:
#   48 = יו"ר סיעה · 54 = חבר/ת סיעה  (see FACTION_MEMBER_POSITION_IDS)
MK_POSITION_IDS = {43, 61}

# Confirmed via --probe against the live API:
#   KNS_KnessetDates ✓  — stores plenum sessions; aggregated by KnessetNum in sync_knessets
#   KNS_Government   ✗  — no such entity in $metadata; governments come from
#                         KNS_PersonToPosition.GovernmentNum + KNS_GovMinistry


# ── Supabase ──────────────────────────────────────────────────────────────────

def get_supabase() -> Client:
    url = os.environ.get("SUPABASE_URL")
    key = os.environ.get("SUPABASE_SERVICE_KEY")
    if not url or not key:
        raise EnvironmentError(
            "SUPABASE_URL and SUPABASE_SERVICE_KEY must be set in .env"
        )
    return create_client(url, key)


# ── OData helpers (shared client) ─────────────────────────────────────────────

def probe_entity(name: str) -> bool:
    """Return True if an entity name responds with 200 and at least one row."""
    try:
        from odata_client import NS, _http_get  # noqa: WPS433

        resp = _http_get(
            f"{ODATA_BASE}/{name}",
            params={"$top": 1},
            timeout=15,
        )
        if resp.status_code == 200 and not is_reblaze_block(resp.text):
            root = parse_atom_feed(resp.content)
            return len(root.findall("atom:entry", NS)) > 0
    except Exception:
        pass
    return False


# ── --discover mode ───────────────────────────────────────────────────────────

DISCOVER_ENTITIES = [
    "KNS_Person",
    "KNS_KnessetDates",
    "KNS_Faction",
    "KNS_PersonToPosition",
    "KNS_GovMinistry",
    "KNS_Position",   # all 29 rows printed — find PositionID for חבר כנסת here
]


def discover(entity: str) -> None:
    log.info("Discovering fields for %s…", entity)
    try:
        rows = fetch_odata(entity)
    except Exception as exc:
        print(f"\n── {entity}: FAILED ({exc})")
        return
    if not rows:
        print(f"\n── {entity}: no rows returned")
        return

    # For small tables (≤ 50 rows) print every row so nothing is hidden.
    # For large tables print only the first row as a field-name reference.
    if len(rows) <= 50:
        print(f"\n── {entity} (ALL {len(rows)} rows) ──")
        for i, row in enumerate(rows):
            print(f"\n  [row {i + 1}]")
            for k, v in row.items():
                print(f"    {k:<40} = {repr(v)}")
    else:
        print(f"\n── {entity} ({len(rows)} total rows — showing first row only) ──")
        for k, v in rows[0].items():
            print(f"  {k:<40} = {repr(v)}")


# ── --probe mode ──────────────────────────────────────────────────────────────

def run_probe() -> None:
    """
    Try candidate entity names to find the correct endpoints for
    knessets and governments. Print the first working name for each.
    """
    print("\n── Probing for missing entity names ──")
    for group, candidates in PROBE_CANDIDATES.items():
        print(f"\n  Looking for: {group}")
        found = False
        for name in candidates:
            sys.stdout.write(f"    trying {name}… ")
            sys.stdout.flush()
            if probe_entity(name):
                print("✓ FOUND")
                # print fields of the working entity
                rows = fetch_odata(name)
                if rows:
                    print(f"    Fields in {name}:")
                    for k, v in rows[0].items():
                        print(f"      {k:<40} = {repr(v)}")
                found = True
                break
            else:
                print("✗")
        if not found:
            print(f"    ✗ No working entity found for {group}.")
            print(f"      → Derive {group} from existing data instead (see sync functions).")


# ── Helpers ───────────────────────────────────────────────────────────────────

def _calendar_date(value) -> str | None:
    if value is None:
        return None
    text = str(value).strip()
    if len(text) >= 10 and text[4] == "-" and text[7] == "-":
        return text[:10]
    return text or None


def _empty_write_stats(table: str) -> dict:
    return {
        "table": table,
        "upserted": 0,
        "inserted": 0,
        "updated": 0,
        "skipped": 0,
    }


def _normalize_compare_value(value):
    """Normalize DB/OData values so format noise does not force false updates."""
    if value is None:
        return None
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        return value
    if isinstance(value, datetime):
        return value.date().isoformat()
    text = str(value).strip()
    if not text:
        return None
    # Timestamps / dates from PostgREST → compare on calendar date when present.
    if len(text) >= 10 and text[4] == "-" and text[7] == "-":
        return text[:10]
    if text.lower() in ("true", "false"):
        return text.lower() == "true"
    return text


def _row_fields_equal(incoming: dict, existing: dict, fields: list[str]) -> bool:
    for field in fields:
        left = _normalize_compare_value(incoming.get(field))
        right = _normalize_compare_value(existing.get(field))
        if left != right:
            return False
    return True


def load_existing_rows(
    sb: Client,
    table: str,
    conflict_col: str,
    columns: list[str],
) -> dict:
    """
    Return {conflict_col_value → row dict} for every row in the table.
    Paginates past Supabase's 1000-row default limit.
    """
    select_cols = ", ".join(dict.fromkeys([conflict_col, *columns]))
    result: dict = {}
    page_size = 1000
    offset = 0
    while True:
        rows = (
            sb.table(table)
            .select(select_cols)
            .order("id")
            .range(offset, offset + page_size - 1)
            .execute()
            .data
        )
        for row in rows:
            key = row.get(conflict_col)
            if key is not None:
                result[key] = row
        if len(rows) < page_size:
            break
        offset += page_size
    return result


def upsert(
    sb: Client,
    table: str,
    rows: list[dict],
    conflict_col: str,
    existing_keys: set | None = None,
) -> dict:
    """
    Insert new keys; update existing rows only when synced fields changed;
    skip identical rows. Never deletes.
    """
    if not rows:
        log.info("  → %s: nothing to upsert", table)
        return _empty_write_stats(table)

    # Union of payload keys (except conflict) — used for compare + update bodies.
    compare_fields: list[str] = []
    seen_fields: set[str] = set()
    for row in rows:
        for key in row:
            if key == conflict_col or key in seen_fields:
                continue
            seen_fields.add(key)
            compare_fields.append(key)

    existing_rows = load_existing_rows(sb, table, conflict_col, compare_fields)
    if existing_keys is None:
        existing_keys = set(existing_rows.keys())

    to_insert: list[dict] = []
    to_update: list[dict] = []
    skipped = 0

    for row in rows:
        key = row.get(conflict_col)
        if key is None:
            continue
        if key not in existing_keys:
            to_insert.append(row)
            continue
        existing = existing_rows.get(key)
        if existing is None:
            # Caller marked key as existing (e.g. just written in an earlier
            # pass) but we have no prior snapshot — conflict-upsert as update.
            to_update.append(row)
            continue
        fields = [f for f in row.keys() if f != conflict_col]
        if _row_fields_equal(row, existing, fields):
            skipped += 1
            continue
        to_update.append(row)

    for i in range(0, len(to_insert), 500):
        sb.table(table).insert(to_insert[i:i + 500]).execute()

    # PATCH existing rows. INSERT ... ON CONFLICT still validates NOT NULL on
    # columns omitted from the payload, so a partial upsert (offices.is_active,
    # membership faction_id) fails before the conflict is applied.
    for row in to_update:
        key = row.get(conflict_col)
        payload = {field: value for field, value in row.items() if field != conflict_col}
        if key is None or not payload:
            continue
        sb.table(table).update(payload).eq(conflict_col, key).execute()

    inserted = len(to_insert)
    updated = len(to_update)
    written = inserted + updated
    log.info(
        "  → %s: wrote %d rows (%d new, %d updated, %d skipped unchanged)",
        table,
        written,
        inserted,
        updated,
        skipped,
    )
    return {
        "table": table,
        "upserted": written,
        "inserted": inserted,
        "updated": updated,
        "skipped": skipped,
    }


def _paginate(sb: Client, table: str, columns: str) -> list[dict]:
    rows: list[dict] = []
    page_size = 1000
    offset = 0
    while True:
        batch = (
            sb.table(table)
            .select(columns)
            .order("id")
            .range(offset, offset + page_size - 1)
            .execute()
            .data
            or []
        )
        rows.extend(batch)
        if len(batch) < page_size:
            break
        offset += page_size
    return rows


def load_id_map(sb: Client, table: str, key_col: str) -> dict:
    """
    Return {key_col_value → supabase id} for every row in the table.
    Paginates past Supabase's 1000-row default limit so nothing is silently missed.
    """
    result_map: dict = {}
    page_size   = 1000
    offset      = 0
    while True:
        rows = (
            sb.table(table)
            .select(f"id, {key_col}")
            .range(offset, offset + page_size - 1)
            .execute()
            .data
        )
        for row in rows:
            if row[key_col] is not None:
                result_map[row[key_col]] = row["id"]
        if len(rows) < page_size:
            break
        offset += page_size
    return result_map


# ── Sync functions ────────────────────────────────────────────────────────────

def sync_knessets(sb: Client) -> dict[int, int]:
    """
    Source:   KNS_KnessetDates (confirmed via --probe)
    Verified: KnessetNum · PlenumStart · PlenumFinish · IsCurrent

    KNS_KnessetDates stores individual plenum sessions — multiple rows per
    Knesset (e.g. Knesset 13 has Assembly 1/Plenum 2, Assembly 1/Plenum 3…).
    We aggregate by KnessetNum:
      start_date = min(PlenumStart)   across all plenums for that Knesset
      end_date   = max(PlenumFinish)  across all plenums for that Knesset
      is_active  = any(IsCurrent)
    """
    from collections import defaultdict

    log.info("── syncing knessets ──")
    raw = fetch_odata("KNS_KnessetDates")
    log.info("  %d plenum-session rows fetched — aggregating by KnessetNum", len(raw))

    groups: dict[int, list] = defaultdict(list)
    for r in raw:
        k = r.get("KnessetNum")
        if k is not None:
            groups[int(k)].append(r)

    current_numbers = current_knesset_numbers(raw)
    odata_current = select_current_knesset_number(current_numbers)
    if len(current_numbers) > 1:
        log.warning(
            "  OData IsCurrent on multiple Knessets %s — using %s",
            current_numbers,
            odata_current,
        )
    elif odata_current is None:
        log.warning(
            "  OData returned no IsCurrent Knesset — leaving knessets.is_active unchanged"
        )
    else:
        log.info("  OData current Knesset: %s", odata_current)

    existing_rows = load_existing_rows(sb, "knessets", "knesset_number", ["is_active"])
    existing_active = {
        int(number): bool(row.get("is_active"))
        for number, row in existing_rows.items()
        if number is not None
    }
    flags = active_flags_for_knesset_rows(
        sorted(groups),
        odata_current=odata_current,
        existing_active=existing_active,
    )
    # Partial unique index: clear the previous active term before writing the new one.
    for number in knesset_numbers_to_deactivate(
        [number for number, active in existing_active.items() if active],
        odata_current,
    ):
        log.info("  deactivating knesset %s (OData current is %s)", number, odata_current)
        sb.table("knessets").update({"is_active": False}).eq("knesset_number", number).execute()

    rows = []
    for knum in sorted(groups):
        plenums     = groups[knum]
        start_dates = [p["PlenumStart"]  for p in plenums if p.get("PlenumStart")]
        end_dates   = [p["PlenumFinish"] for p in plenums if p.get("PlenumFinish")]
        rows.append({
            "knesset_number": knum,
            "knesset_name":   f"כנסת ה-{knum}",
            "start_date":     min(start_dates) if start_dates else None,
            "end_date":       max(end_dates)   if end_dates   else None,
            "is_active":      flags[knum],
        })

    log.info("  aggregated into %d knesset rows", len(rows))
    existing_keys = set(load_id_map(sb, "knessets", "knesset_number").keys())
    stats = upsert(sb, "knessets", rows, "knesset_number", existing_keys)
    return load_id_map(sb, "knessets", "knesset_number"), stats


def sync_people(sb: Client, rows: list[dict] | None = None) -> dict[int, int]:
    """
    Source:   KNS_Person
    Verified: PersonID · LastName · FirstName · GenderDesc · Email · IsCurrent
    Note:     BirthDate not seen in discovery — kept but may be absent.
              GenderDesc already contains "נקבה"/"זכר" — used directly.

    Pass `rows` for an incremental batch. Omitting it pulls the full entity
    (UI stages). People absent from a batch are not marked inactive.

    A PersonID that is not stored yet is written onto an existing election
    candidate row when the normalized name is unique in `people`. Ambiguous
    names insert a new row. A missing BirthDate does not clear a stored date.
    Null OData fields are omitted so a candidate photo or other stored value
    is not overwritten.
    """
    log.info("── syncing people ──")
    raw = fetch_odata("KNS_Person") if rows is None else rows

    locks = load_person_field_locks(sb)
    rows = []
    for r in raw:
        if r.get("PersonID") is None:
            continue
        person_key = int(r["PersonID"])
        rows.append(
            strip_locked_person_fields(
                {
                    "knesset_person_id": person_key,
                    "full_name": f'{r.get("FirstName") or ""} {r.get("LastName") or ""}'.strip(),
                    "gender": r.get("GenderDesc"),  # "נקבה" or "זכר" directly
                    "birth_date": r.get("BirthDate"),  # may be absent — handled as None
                    "email": r.get("Email"),
                    "is_current": bool(r.get("IsCurrent", False)),
                },
                locks.get(person_key, set()),
            )
        )

    existing_keys = set(load_id_map(sb, "people", "knesset_person_id").keys())
    stored_people = _paginate(
        sb, "people", "id, full_name, knesset_person_id, gender, birth_date"
    )
    candidate_ids = {
        int(row["person_id"])
        for row in _paginate(sb, "election_candidates", "person_id")
        if row.get("person_id") is not None
    }
    links = plan_candidate_person_links(
        [
            IncomingPerson(
                knesset_person_id=int(row["knesset_person_id"]),
                full_name=row.get("full_name"),
                gender=row.get("gender"),
                birth_date=row.get("birth_date"),
            )
            for row in rows
        ],
        [
            StoredPerson(
                person_id=int(person["id"]),
                full_name=person.get("full_name"),
                knesset_person_id=(
                    int(person["knesset_person_id"])
                    if person.get("knesset_person_id") is not None
                    else None
                ),
                gender=person.get("gender"),
                birth_date=person.get("birth_date"),
                is_election_candidate=int(person["id"]) in candidate_ids,
            )
            for person in stored_people
            if person.get("id") is not None
        ],
    )
    linked = 0
    payload_by_kpid = {int(row["knesset_person_id"]): row for row in rows}
    for kpid, person_id in links.items():
        payload = person_sync_payload(payload_by_kpid[kpid])
        sb.table("people").update(payload).eq("id", person_id).execute()
        existing_keys.add(kpid)
        linked += 1
        log.info(
            "  linked OData PersonID %s to existing candidate people.id %s (%s)",
            kpid,
            person_id,
            payload.get("full_name"),
        )
    if linked:
        log.info("  people: linked %d new Knesset ids onto candidate rows", linked)

    # KNS_Person currently publishes no BirthDate. Writing null would erase a
    # date already stored on the candidate row after a link, or on any MK.
    # The same rule applies to gender, email, and any other null OData field.
    rows = [person_sync_payload(row) for row in rows]

    stats = upsert(sb, "people", rows, "knesset_person_id", existing_keys)
    stats["linked_candidates"] = linked
    return load_id_map(sb, "people", "knesset_person_id"), stats


def sync_factions(
    sb: Client,
    knesset_map: dict[int, int],
    rows: list[dict] | None = None,
) -> dict[int, int]:
    """
    Source:   KNS_Faction
    Verified: FactionID · Name · KnessetNum · StartDate · FinishDate · IsCurrent

    Fields NOT included in the upsert (manually curated, never overwritten):
      color · logo_url · short_name · is_coalition

    Pass `rows` for an incremental batch. is_current is taken from rows that
    were fetched, never cleared because a faction was absent.
    """
    log.info("── syncing knesset_factions ──")
    raw = fetch_odata("KNS_Faction") if rows is None else rows

    rows, skipped = [], 0
    for r in raw:
        k_id = knesset_map.get(r.get("KnessetNum"))
        if not k_id:
            skipped += 1
            continue
        rows.append({
            "knesset_faction_id": r["FactionID"],
            "knesset_id":         k_id,
            "name":               r.get("Name"),
            "start_date":         r.get("StartDate"),
            "end_date":           r.get("FinishDate"),  # ← FinishDate, NOT EndDate
            "is_current":         bool(r.get("IsCurrent", False)),
        })

    if skipped:
        log.warning("  knesset_factions: skipped %d rows (unknown KnessetNum)", skipped)

    existing_keys = set(load_id_map(sb, "knesset_factions", "knesset_faction_id").keys())
    stats = upsert(sb, "knesset_factions", rows, "knesset_faction_id", existing_keys)
    return load_id_map(sb, "knesset_factions", "knesset_faction_id"), stats


def sync_offices(
    sb: Client,
    rows: list[dict] | None = None,
    *,
    close_missing: bool = True,
) -> tuple[dict[int, int], dict]:
    """
    Source:   KNS_GovMinistry
    Verified: GovMinistryID · Name · IsActive
    Note:     NameEng and IsShown do NOT exist in the live API.

    Ownership:
      knesset_category_name — mirrored from OData Name
      name — display override; set on insert only, never overwritten by sync
      is_active — mirrored from OData; a ministry missing from a non-empty full
        feed is closed. An incremental batch leaves ministries it did not see.
      info, logo_url, news_feed_id, is_shown, name_en — never written
    """
    log.info("── syncing offices ──")
    raw = fetch_odata("KNS_GovMinistry") if rows is None else rows
    existing_rows = load_existing_rows(
        sb,
        "offices",
        "knesset_category_id",
        ["knesset_category_name", "is_active"],
    )
    existing = {
        int(category_id): row
        for category_id, row in existing_rows.items()
        if category_id is not None
    }
    rows, skipped = prepare_office_writes(
        plan_office_writes(raw, existing, close_missing=close_missing),
        set(existing),
    )
    for category_id, reason in skipped:
        log.warning("  office %s skipped (%s)", category_id, reason)
    stats = upsert(sb, "offices", rows, "knesset_category_id", set(existing))
    if skipped:
        stats["skipped_offices"] = [
            {"knesset_category_id": category_id, "reason": reason}
            for category_id, reason in skipped
        ]
    return load_id_map(sb, "offices", "knesset_category_id"), stats


def sync_governments(
    sb: Client,
    positions: list[dict],
    knesset_map: dict,
    *,
    feed: GovernmentFeed | None = None,
) -> tuple[dict[int, int], dict]:
    """
    There is no KNS_Government entity. Government numbers come from ministerial
    KNS_PersonToPosition rows (GovernmentNum + GovMinistryID).

    A missing number is inserted. is_active follows the highest GovernmentNum
    that still has an IsCurrent position, after the previous active row is
    cleared (partial unique index). A null end_date on that previous row is
    filled from official FinishDate, or from the new government's start date
    when FinishDate is not there yet.

    knesset_id, start_date, and end_date already stored on a row are curated
    and are not overwritten. Nulls may be filled. An empty position feed
    changes nothing.

    An incremental `feed` does not treat FinishDate on the batch as the end of
    a whole government. is_active moves only when that feed names a current
    government from the complete IsCurrent query.
    """
    log.info("── syncing governments from KNS_PersonToPosition ──")
    trust_end = True
    explicit: object = CURRENT_UNSET
    if feed is not None:
        positions = feed.rows
        trust_end = feed.trust_end
        if feed.use_explicit_current:
            explicit = feed.odata_current
    aggregates = aggregate_governments(positions)
    current_numbers = current_government_numbers(positions)
    if explicit is CURRENT_UNSET:
        odata_current = select_current_government_number(current_numbers)
    else:
        odata_current = None if explicit is None else int(explicit)
    if not trust_end:
        log.info(
            "  incremental government sync — IsCurrent query says %s",
            odata_current,
        )
    if explicit is CURRENT_UNSET and len(current_numbers) > 1:
        log.warning(
            "  OData IsCurrent on multiple governments %s — using %s",
            current_numbers,
            odata_current,
        )
    elif odata_current is None:
        log.warning(
            "  OData returned no current government — leaving governments.is_active unchanged"
        )
    else:
        log.info("  OData current government: %s", odata_current)

    existing_rows = load_existing_rows(
        sb,
        "governments",
        "government_number",
        ["knesset_id", "start_date", "end_date", "is_active"],
    )
    existing: dict[int, GovernmentExisting] = {}
    for number, row in existing_rows.items():
        if number is None:
            continue
        existing[int(number)] = GovernmentExisting(
            government_number=int(number),
            knesset_id=int(row["knesset_id"]) if row.get("knesset_id") is not None else None,
            start_date=_calendar_date(row.get("start_date")),
            end_date=_calendar_date(row.get("end_date")),
            is_active=bool(row.get("is_active")),
        )
    knesset_ids = {
        int(number): int(knesset_id)
        for number, knesset_id in knesset_map.items()
        if number is not None and knesset_id is not None
    }
    plan_kwargs: dict = {"trust_end": trust_end}
    if explicit is not CURRENT_UNSET:
        plan_kwargs["odata_current"] = odata_current
    plan = plan_government_sync(aggregates, existing, knesset_ids, **plan_kwargs)
    for number, reason in plan.skipped:
        log.warning("  government %s skipped (%s)", number, reason)

    for row in plan.deactivate_rows:
        number = row["government_number"]
        payload = {key: value for key, value in row.items() if key != "government_number"}
        log.info("  closing government %s %s", number, payload)
        sb.table("governments").update(payload).eq("government_number", number).execute()

    stats = upsert(
        sb,
        "governments",
        plan.upsert_rows,
        "government_number",
        set(existing),
    )
    if plan.deactivate_rows:
        stats["updated"] += len(plan.deactivate_rows)
        stats["upserted"] += len(plan.deactivate_rows)
    stats["skipped_governments"] = [
        {"government_number": number, "reason": reason} for number, reason in plan.skipped
    ]
    gov_map = load_id_map(sb, "governments", "government_number")
    log.info("  governments in DB: %d", len(gov_map))
    return gov_map, stats


def _apply_provisional_factions(
    sb: Client,
    *,
    knesset_map: dict,
    has_provisional_col: bool,
    has_manual_col: bool,
    official_position_ids: set[int],
    states_by_position: dict[int, MembershipFactionState],
    official_writes: list,
) -> dict:
    """Fill null current-Knesset faction links from election lists. Never writes official rows."""
    stats = {
        "table": "knesset_memberships.faction_id_provisional",
        "upserted": 0,
        "inserted": 0,
        "updated": 0,
        "skipped": 0,
        "unmatched_memberships": 0,
        "ambiguous_people": 0,
        "parties_unmatched": [],
        "election_id": None,
    }
    if not has_provisional_col:
        stats["skipped_reason"] = "column_missing"
        return stats

    active_number = database_active_knesset_number(sb)
    active_id = knesset_map.get(active_number) if active_number is not None else None
    if active_number is None or active_id is None:
        log.warning("  provisional faction fallback skipped — no active knesset in the DB")
        stats["skipped_reason"] = "no_active_knesset"
        return stats

    merged = dict(states_by_position)
    for write in official_writes:
        previous = merged.get(write.knesset_position_id)
        merged[write.knesset_position_id] = MembershipFactionState(
            knesset_position_id=write.knesset_position_id,
            person_id=previous.person_id if previous else 0,
            knesset_id=previous.knesset_id if previous else active_id,
            faction_id=write.faction_id,
            faction_id_provisional=False,
            faction_id_manual=False,
        )

    memberships = [
        {
            "knesset_position_id": state.knesset_position_id,
            "person_id": state.person_id,
            "knesset_id": state.knesset_id,
            "faction_id": state.faction_id,
            PROVISIONAL_COLUMN: state.faction_id_provisional,
            FACTION_MANUAL_COLUMN: state.faction_id_manual,
        }
        for state in merged.values()
        if state.knesset_id == active_id and state.person_id
    ]
    plan = build_provisional_plan(
        sb,
        current_knesset_number=active_number,
        current_knesset_id=active_id,
        memberships=memberships,
        official_position_ids=official_position_ids,
    )
    payloads = []
    for write in plan["writes"]:
        payload = faction_write_payload(write)
        if has_manual_col:
            payload[FACTION_MANUAL_COLUMN] = False
        payloads.append(payload)
    if payloads:
        written = upsert(
            sb,
            "knesset_memberships",
            payloads,
            "knesset_position_id",
        )
        stats.update(written)
        stats["table"] = "knesset_memberships.faction_id_provisional"
    stats["unmatched_memberships"] = plan["unmatched_memberships"]
    stats["ambiguous_people"] = plan["ambiguous_people"]
    stats["parties_unmatched"] = plan["parties_unmatched"]
    stats["election_id"] = plan["election_id"]
    log.info(
        "  → provisional faction_id written for %d current-Knesset memberships",
        stats["upserted"],
    )
    return stats


def sync_positions(
    sb: Client,
    people_map: dict,
    knesset_map: dict,
    faction_map: dict,
    gov_map: dict,
    office_map: dict,
    positions: list[dict] | None = None,
    *,
    expect_members: bool = True,
    complete_feed: bool | None = None,
    faction_lookup_positions: list[dict] | None = None,
) -> dict:
    """
    Writes KNS_PersonToPosition to both:
      - knesset_memberships  (rows where PositionID in MK_POSITION_IDS)
      - minister_appointments (rows where GovernmentNum and GovMinistryID are set).
        A leftover appointment is removed only on a complete OData feed, and
        only when its PersonToPositionID is gone and a live replacement exists.

    Verified fields: PersonToPositionID · PersonID · PositionID · KnessetNum
                     StartDate · FinishDate · GovMinistryID · FactionID
                     GovernmentNum · DutyDesc · IsCurrent

    Pass `positions` when the caller already downloaded the entity (governments
    are derived from the same rows). is_acting is written only on insert.
    Memberships and appointments that are not in `positions` are left unchanged,
    including end_date and is_current. An ended position is closed only when
    its own row is in the batch.

    Official FactionID for MK seats is taken from the MK row when present, else
    from faction-member/chair rows (PositionID 54 / 48) in
    `faction_lookup_positions` (defaults to `positions`). Incremental callers
    should pass the IsCurrent-merged feed so faction-member updates still land
    when the MK seat row is absent from the watermark batch.
    """
    fetched_source = "odata"
    if positions is None:
        log.info("── fetching KNS_PersonToPosition (shared for memberships + appointments) ──")
        fetch_meta: dict = {}
        positions = fetch_odata("KNS_PersonToPosition", fetch_meta=fetch_meta)
        fetched_source = str(fetch_meta.get("source") or "odata")
    if complete_feed is None:
        complete_feed = expect_members and fetched_source == "odata"
    if faction_lookup_positions is None:
        faction_lookup_positions = positions
    log.info("  total positions: %d", len(positions))

    # ── knesset_memberships ──────────────────────────────────────────────────
    log.info("── syncing knesset_memberships ──")
    mk_positions = [r for r in positions if r.get("PositionID") in MK_POSITION_IDS]
    log.info("  MK positions (PositionID in %s): %d", MK_POSITION_IDS, len(mk_positions))

    if not mk_positions and expect_members:
        log.warning(
            "  ⚠ Zero MK rows found! MK_POSITION_IDS %s may be wrong.\n"
            "    Run: python load_all_knesset_data.py --discover\n"
            "    and check KNS_Position output for the correct PositionID for חבר כנסת.",
            MK_POSITION_IDS,
        )
    elif not mk_positions:
        log.info("  no MK rows in this incremental batch — existing memberships left as they are")

    # OData FactionID on the MK seat, else from faction-member/chair rows.
    odata_faction_by_mk = resolve_mk_odata_faction_ids(
        mk_positions,
        lookup_positions=faction_lookup_positions,
    )
    member_faction_by_person = official_faction_by_person_knesset(
        faction_lookup_positions
    )
    if member_faction_by_person:
        log.info(
            "  faction-member/chair FactionID links for %d person+knesset pairs",
            len(member_faction_by_person),
        )

    membership_rows, skipped = [], 0
    # position id → official faction pk, only when OData FactionID resolved.
    official_by_position: dict[int, int] = {}
    # Every position whose OData row carried a FactionID, mapped or not.
    # Unmapped official ids must block the election-list fallback.
    official_position_ids: set[int] = set()
    for r in mk_positions:
        person_id  = people_map.get(r.get("PersonID"))
        knesset_id = knesset_map.get(r.get("KnessetNum"))
        position_id = r["PersonToPositionID"]
        raw_faction = odata_faction_by_mk.get(position_id)
        faction_id = faction_map.get(raw_faction) if raw_faction else None
        if not person_id or not knesset_id:
            skipped += 1
            continue
        # Base row — never includes faction_id so we never overwrite an existing
        # correct link with a null from OData. faction_id is managed separately below.
        membership_rows.append({
            "knesset_position_id": position_id,
            "person_id":           person_id,
            "knesset_id":          knesset_id,
            "start_date":          r.get("StartDate"),
            "end_date":            r.get("FinishDate"),  # ← FinishDate, NOT EndDate
            "duty_desc":           r.get("DutyDesc"),
        })
        if raw_faction:
            official_position_ids.add(position_id)
            if faction_id is None:
                log.warning(
                    "  OData FactionID %s on position %s did not match knesset_factions"
                    " — leaving the existing link and skipping the election fallback",
                    raw_faction,
                    position_id,
                )
            else:
                official_by_position[position_id] = faction_id

    if skipped:
        log.warning("  knesset_memberships: skipped %d unmapped rows", skipped)

    # Pass 1: upsert all base data (person, knesset, dates) — faction_id untouched
    membership_existing = set(
        load_id_map(sb, "knesset_memberships", "knesset_position_id").keys()
    )
    membership_stats = upsert(
        sb,
        "knesset_memberships",
        membership_rows,
        "knesset_position_id",
        membership_existing,
    )
    # Keys just written in pass 1 must count as existing for faction_id pass 2,
    # otherwise partial inserts (position_id + faction_id only) would be attempted.
    for row in membership_rows:
        key = row.get("knesset_position_id")
        if key is not None:
            membership_existing.add(key)

    # Pass 2: official FactionID only. Clears faction_id_provisional.
    # A null OData FactionID never overwrites an existing link.
    has_provisional_col = provisional_column_ready(sb)
    has_manual_col = manual_column_ready(
        sb, "knesset_memberships", FACTION_MANUAL_COLUMN
    )
    state_columns = ["faction_id", "person_id", "knesset_id"]
    if has_provisional_col:
        state_columns.append(PROVISIONAL_COLUMN)
    if has_manual_col:
        state_columns.append(FACTION_MANUAL_COLUMN)
    existing_state = load_existing_rows(
        sb, "knesset_memberships", "knesset_position_id", state_columns
    )
    states_by_position = {
        int(position_id): MembershipFactionState(
            knesset_position_id=int(position_id),
            person_id=int(row["person_id"]) if row.get("person_id") is not None else 0,
            knesset_id=int(row["knesset_id"]) if row.get("knesset_id") is not None else 0,
            faction_id=int(row["faction_id"]) if row.get("faction_id") is not None else None,
            faction_id_provisional=bool(row.get(PROVISIONAL_COLUMN))
            if has_provisional_col
            else False,
            faction_id_manual=bool(row.get(FACTION_MANUAL_COLUMN))
            if has_manual_col
            else False,
        )
        for position_id, row in existing_state.items()
        if position_id is not None
    }

    # Incremental: faction-member/chair rows may update without the MK seat.
    # Match existing memberships by person + knesset and apply those FactionIDs.
    odata_person_by_db = {
        int(db_id): int(odata_id)
        for odata_id, db_id in people_map.items()
        if odata_id is not None and db_id is not None
    }
    odata_knesset_by_db = {
        int(db_id): int(odata_id)
        for odata_id, db_id in knesset_map.items()
        if odata_id is not None and db_id is not None
    }
    from_existing = official_factions_for_existing_memberships(
        states_by_position,
        member_faction_by_person_knesset=member_faction_by_person,
        odata_person_by_db_id=odata_person_by_db,
        odata_knesset_by_db_id=odata_knesset_by_db,
        skip_position_ids=official_position_ids,
    )
    for position_id, raw_faction in from_existing.items():
        official_position_ids.add(position_id)
        faction_id = faction_map.get(raw_faction)
        if faction_id is None:
            log.warning(
                "  OData FactionID %s from faction-member rows for membership %s "
                "did not match knesset_factions — leaving the existing link and "
                "skipping the election fallback",
                raw_faction,
                position_id,
            )
        else:
            official_by_position[position_id] = faction_id

    official_writes = plan_official_faction_writes(states_by_position, official_by_position)
    conflicts = official_conflicts(official_writes)
    for conflict in conflicts:
        log.warning(
            "  official FactionID differs from provisional for position %s: "
            "provisional faction %s → official faction %s",
            conflict.knesset_position_id,
            conflict.previous_faction_id,
            conflict.faction_id,
        )
    for write in official_writes:
        if write.previous_manual and write.previous_faction_id != write.faction_id:
            log.warning(
                "  official FactionID replaces a manual faction for position %s: "
                "%s → %s",
                write.knesset_position_id,
                write.previous_faction_id,
                write.faction_id,
            )
    faction_updates = []
    for write in official_writes:
        payload = {
            "knesset_position_id": write.knesset_position_id,
            "faction_id": write.faction_id,
        }
        if has_provisional_col:
            payload[PROVISIONAL_COLUMN] = False
        if has_manual_col:
            payload[FACTION_MANUAL_COLUMN] = False
        faction_updates.append(payload)

    faction_stats = {
        "table": "knesset_memberships.faction_id",
        "upserted": 0,
        "inserted": 0,
        "updated": 0,
        "skipped": 0,
        "official_conflicts": [
            {
                "knesset_position_id": conflict.knesset_position_id,
                "provisional_faction_id": conflict.previous_faction_id,
                "official_faction_id": conflict.faction_id,
            }
            for conflict in conflicts
        ],
    }
    if faction_updates:
        faction_stats = upsert(
            sb,
            "knesset_memberships",
            faction_updates,
            "knesset_position_id",
            membership_existing,
        )
        faction_stats["table"] = "knesset_memberships.faction_id"
        faction_stats["official_conflicts"] = [
            {
                "knesset_position_id": conflict.knesset_position_id,
                "provisional_faction_id": conflict.previous_faction_id,
                "official_faction_id": conflict.faction_id,
            }
            for conflict in conflicts
        ]
        log.info("  → faction_id updated for %d rows", len(faction_updates))
    elif official_position_ids:
        log.info("  official FactionID links already matched — no faction_id writes")
    else:
        log.warning("  OData returned no FactionID values — official faction links unchanged")

    provisional_stats = _apply_provisional_factions(
        sb,
        knesset_map=knesset_map,
        has_provisional_col=has_provisional_col,
        has_manual_col=has_manual_col,
        official_position_ids=official_position_ids,
        states_by_position=states_by_position,
        official_writes=official_writes,
    )

    # ── minister_appointments ────────────────────────────────────────────────
    log.info("── syncing minister_appointments ──")
    min_positions = [r for r in positions if r.get("GovernmentNum") is not None and r.get("GovMinistryID") is not None]
    log.info("  ministerial positions: %d", len(min_positions))

    appointment_columns = (
        "id, knesset_position_id, person_id, government_id, office_id, "
        "start_date, end_date, duty_desc, is_current"
    )
    has_position_type_col = manual_column_ready(
        sb, "minister_appointments", POSITION_TYPE_COLUMN
    )
    if has_position_type_col:
        appointment_columns += ", position_type_id"
    existing_appointments = _paginate(sb, "minister_appointments", appointment_columns)
    appointment_existing = {
        row["knesset_position_id"]
        for row in existing_appointments
        if row.get("knesset_position_id") is not None
    }
    skipped = 0
    mapped_positions = []
    for r in min_positions:
        person_id = people_map.get(r.get("PersonID"))
        gov_id    = gov_map.get(r.get("GovernmentNum"))  # ← GovernmentNum, NOT GovNum
        office_id = office_map.get(r.get("GovMinistryID"))
        if not person_id or not gov_id or not office_id:
            skipped += 1
            continue
        mapped_positions.append(r)
    if skipped:
        log.warning("  minister_appointments: skipped %d unmapped rows", skipped)
    appointment_plan = plan_appointment_sync(
        mapped_positions,
        existing_appointments,
        people_map=people_map,
        gov_map=gov_map,
        office_map=office_map,
        has_position_type_col=has_position_type_col,
        complete_feed=complete_feed,
    )
    appointment_stats = upsert(
        sb,
        "minister_appointments",
        appointment_plan.inserts + appointment_plan.updates,
        "knesset_position_id",
        appointment_existing,
    )
    retargeted = 0
    for appointment_id, payload in appointment_plan.retargets:
        write = {key: value for key, value in payload.items()}
        sb.table("minister_appointments").update(write).eq("id", appointment_id).execute()
        retargeted += 1
        log.info(
            "  minister_appointments: retargeted id %s to PersonToPositionID %s",
            appointment_id,
            payload.get("knesset_position_id"),
        )
    deleted = 0
    for appointment_id in appointment_plan.delete_ids:
        sb.table("minister_appointments").delete().eq("id", appointment_id).execute()
        deleted += 1
        log.info(
            "  minister_appointments: removed leftover id %s whose PersonToPositionID is gone",
            appointment_id,
        )
    appointment_stats["retargeted"] = retargeted
    appointment_stats["deleted_duplicates"] = deleted
    if retargeted or deleted:
        appointment_stats["upserted"] = (
            appointment_stats.get("upserted", 0) + retargeted
        )

    return {
        "knesset_memberships": membership_stats,
        "knesset_memberships_faction_id": faction_stats,
        "knesset_memberships_faction_id_provisional": provisional_stats,
        "minister_appointments": appointment_stats,
    }


# ── Incremental fetch ─────────────────────────────────────────────────────────

@dataclass
class _FetchRecord:
    plan: FetchPlan
    source: str
    row_count: int
    next_watermark: datetime | None


@dataclass
class SyncRun:
    full_reason: str | None
    watermarks: dict[str, datetime]
    records: list[_FetchRecord] = field(default_factory=list)
    committed: set[str] = field(default_factory=set)

    def commit(self, resource: str | None) -> None:
        if resource:
            self.committed.add(resource)


def load_stored_watermarks(sb: Client) -> dict[str, datetime]:
    """Last successful LastUpdatedDate per resource.

    pipeline_sync_state.watermark is preferred. pipeline_runs.summary
    odata_watermarks fills gaps when the column is not there yet. A success
    row that never stored the key is ignored, so a full sync from the previous
    loader does not become a watermark.
    """
    state_rows = None
    try:
        state_rows = (
            sb.table("pipeline_sync_state")
            .select("resource, watermark")
            .eq("pipeline", "knesset")
            .execute()
            .data
            or []
        )
    except Exception as exc:
        log.warning(
            "Could not read pipeline_sync_state watermarks (%s); using pipeline_runs",
            exc,
        )
        state_rows = None
    run_rows: list = []
    try:
        run_rows = (
            sb.table("pipeline_runs")
            .select("action, status, summary")
            .eq("pipeline", "knesset")
            .eq("status", "success")
            .order("finished_at", desc=True)
            .limit(40)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        log.warning("Could not read pipeline_runs watermarks (%s)", exc)
    found = resolve_watermarks(state_rows, run_rows)
    if found:
        log.info(
            "OData watermarks: %s",
            {key: format_watermark(value) for key, value in sorted(found.items())},
        )
    else:
        log.info("No OData watermark stored — incremental entities will do a full refresh")
    return found


def pull_entity(entity: str, run: SyncRun) -> tuple[list[dict], FetchPlan]:
    resource = INCREMENTAL_RESOURCES.get(entity)
    plan = plan_entity_fetch(
        entity,
        run.watermarks.get(resource) if resource else None,
        full_reason=run.full_reason,
    )
    meta: dict = {}
    if plan.mode == "incremental":
        log.info(
            "── %s incremental since %s ──",
            entity,
            format_watermark(plan.since) if plan.since else "?",
        )
        rows = fetch_odata(
            entity,
            plan.filter_expr,
            keep_datetime=True,
            fetch_meta=meta,
        )
    elif resource:
        log.info("── %s full refresh (%s) ──", entity, plan.reason)
        rows = fetch_odata(entity, keep_datetime=True, fetch_meta=meta)
    else:
        rows = fetch_odata(entity, fetch_meta=meta)
    if resource:
        normalize_odata_dates(rows)
    source = str(meta.get("source") or "odata")
    nxt = None
    if resource:
        nxt = watermark_after_fetch(
            run.watermarks.get(resource),
            rows,
            source=source,
        )
        if source != "odata":
            log.warning(
                "  %s came from %s — LastUpdatedDate watermark will not move forward",
                entity,
                source,
            )
    run.records.append(_FetchRecord(plan, source, len(rows), nxt))
    log.info("  %s: %d rows via %s (%s)", entity, len(rows), source, plan.mode)
    return rows, plan


def positions_complete_feed(run: SyncRun, plan: FetchPlan) -> bool:
    """True only for a full official OData position fetch.

    Incremental batches and Hasadna fallbacks are not evidence that a stored
    PersonToPositionID is gone from the Knesset API.
    """
    if plan.mode != "full":
        return False
    for rec in reversed(run.records):
        if rec.plan.entity == "KNS_PersonToPosition":
            return rec.source == "odata"
    return False


def positions_government_feed(rows: list[dict], plan: FetchPlan) -> GovernmentFeed:
    """Full feeds plan governments from every row. Incremental feeds do not.

    The complete `IsCurrent eq true` query is what may close the previous
    active government. Positions missing from the incremental batch stay put.
    """
    if plan.mode != "incremental":
        return government_feed(rows, incremental=False, current_rows=[])
    log.info("── current positions for government activation (IsCurrent eq true) ──")
    meta: dict = {}
    current_rows = fetch_odata(
        "KNS_PersonToPosition",
        "IsCurrent eq true",
        keep_datetime=True,
        fetch_meta=meta,
    )
    normalize_odata_dates(current_rows)
    log.info(
        "  IsCurrent positions: %d via %s",
        len(current_rows),
        meta.get("source") or "odata",
    )
    return government_feed(rows, incremental=True, current_rows=current_rows)


def committed_watermarks(run: SyncRun, *, succeeded: bool) -> dict[str, datetime]:
    if not succeeded:
        return {}
    committed: dict[str, datetime] = {}
    for rec in run.records:
        resource = rec.plan.resource
        if resource and resource in run.committed and rec.next_watermark is not None:
            committed[resource] = rec.next_watermark
    return committed


def save_watermarks(sb: Client, committed: dict[str, datetime], when: datetime) -> None:
    for resource, stamp in sorted(committed.items()):
        payload = {
            "pipeline": "knesset",
            "resource": resource,
            "watermark": format_watermark(stamp),
            "last_run_at": when.isoformat(),
            "last_success_at": when.isoformat(),
        }
        try:
            existing = (
                sb.table("pipeline_sync_state")
                .select("id")
                .eq("pipeline", "knesset")
                .eq("resource", resource)
                .limit(1)
                .execute()
                .data
                or []
            )
            if existing:
                (
                    sb.table("pipeline_sync_state")
                    .update(payload)
                    .eq("id", existing[0]["id"])
                    .execute()
                )
            else:
                sb.table("pipeline_sync_state").insert(payload).execute()
            log.info("  watermark %s = %s", resource, payload["watermark"])
        except Exception as exc:
            log.warning(
                "Could not store %s watermark in pipeline_sync_state (%s). "
                "It is still on this run's pipeline_runs summary.",
                resource,
                exc,
            )


def fetch_summary(run: SyncRun, committed: dict[str, datetime]) -> dict:
    modes = {rec.plan.mode for rec in run.records if rec.plan.resource}
    summary = {
        "sync_mode": sync_mode_name(run.full_reason, modes),
        "full_refresh_reason": run.full_reason,
        "fetches": [
            {
                "entity": rec.plan.entity,
                "resource": rec.plan.resource,
                "mode": rec.plan.mode,
                "reason": rec.plan.reason,
                "rows": rec.row_count,
                "since": format_watermark(rec.plan.since) if rec.plan.since else None,
                "source": rec.source,
            }
            for rec in run.records
        ],
    }
    if committed or run.watermarks:
        summary["odata_watermarks"] = summary_watermarks(run.watermarks, committed)
    return summary


# ── Full sync ─────────────────────────────────────────────────────────────────

def sync_all(sb: Client, run: SyncRun) -> dict:
    start = datetime.now()
    log.info(
        "═══ Knesset OData sync — %s (%s) ═══",
        start.strftime("%Y-%m-%d %H:%M"),
        run.full_reason or "incremental",
    )

    knesset_map, knesset_stats = sync_knessets(sb)
    people_rows, people_plan = pull_entity("KNS_Person", run)
    people_map, people_stats = sync_people(sb, people_rows)
    run.commit(people_plan.resource)
    faction_rows, faction_plan = pull_entity("KNS_Faction", run)
    faction_map, faction_stats = sync_factions(sb, knesset_map, faction_rows)
    run.commit(faction_plan.resource)
    office_rows, office_plan = pull_entity("KNS_GovMinistry", run)
    office_map, office_stats = sync_offices(
        sb,
        office_rows,
        close_missing=office_plan.mode == "full",
    )
    run.commit(office_plan.resource)
    positions, pos_plan = pull_entity("KNS_PersonToPosition", run)
    feed = positions_government_feed(positions, pos_plan)
    gov_map, gov_stats = sync_governments(sb, positions, knesset_map, feed=feed)
    before = snapshot_knesset_positions(sb)
    # Incremental IsCurrent merge carries faction-member FactionIDs even when
    # the MK seat row is absent from the watermark batch.
    position_stats = sync_positions(
        sb,
        people_map,
        knesset_map,
        faction_map,
        gov_map,
        office_map,
        positions,
        expect_members=pos_plan.mode == "full",
        complete_feed=positions_complete_feed(run, pos_plan),
        faction_lookup_positions=feed.rows,
    )
    run.commit(pos_plan.resource)
    after = snapshot_knesset_positions(sb)
    changes = diff_knesset_positions(before, after)
    site_update = None
    if changes:
        site_update = emit_knesset_run_update(sb, changes=changes)
        if site_update:
            log.info(
                "site_updates: emitted headline — %s",
                site_update.get("headline"),
            )
        else:
            log.info(
                "site_updates: changes found but emit skipped "
                "(missing OPENAI_API_KEY or API error)"
            )
    else:
        log.info("site_updates: skipped — no membership/appointment field diffs")

    elapsed = (datetime.now() - start).seconds
    log.info("═══ Sync complete in %dm %ds ═══", elapsed // 60, elapsed % 60)

    stages = [
        knesset_stats,
        people_stats,
        faction_stats,
        office_stats,
        gov_stats,
        position_stats["knesset_memberships"],
        position_stats["knesset_memberships_faction_id"],
        position_stats["knesset_memberships_faction_id_provisional"],
        position_stats["minister_appointments"],
    ]
    return {
        "elapsed_seconds": elapsed,
        "stages": stages,
        "change_count": len(changes),
        "site_update_emitted": bool(site_update),
        "site_update": site_update,
    }


# ── CLI ───────────────────────────────────────────────────────────────────────

def main():
    parser = argparse.ArgumentParser(description="Sync Knesset OData → Supabase")
    parser.add_argument(
        "--discover",
        nargs="?",
        const="all",
        metavar="ENTITY",
        help=(
            "Print raw API fields. No argument = all known entities. "
            "Pass an entity name to target one: --discover KNS_Position"
        ),
    )
    parser.add_argument(
        "--table",
        choices=["knessets", "people", "knesset_factions",
                 "offices", "governments", "knesset_memberships",
                 "minister_appointments"],
        help="Sync a single table only",
    )
    parser.add_argument(
        "--full",
        action="store_true",
        help=(
            "Refetch every incremental OData entity. "
            "Without this flag, a missing watermark or a Friday in Jerusalem "
            "also does a full refresh."
        ),
    )
    args = parser.parse_args()

    if args.discover:
        if args.discover == "all":
            for entity in DISCOVER_ENTITIES:
                discover(entity)
        else:
            discover(args.discover)
        return

    sb = get_supabase()
    start = datetime.now(timezone.utc)
    run = SyncRun(
        full_reason=run_full_reason(args.full, start),
        watermarks=load_stored_watermarks(sb),
    )
    run_error: str | None = None
    exit_code = 0
    summary: dict | None = None
    site_update_emitted = False

    try:
        if args.table:
            log.info("Single-table sync: %s", args.table)
            km = load_id_map(sb, "knessets",        "knesset_number")
            pm = load_id_map(sb, "people",           "knesset_person_id")
            fm = load_id_map(sb, "knesset_factions", "knesset_faction_id")

            def sync_positions_with_emit() -> dict:
                # Offices and governments first so a new ministry or GovernmentNum
                # is in place before appointments are written.
                office_rows, office_plan = pull_entity("KNS_GovMinistry", run)
                office_map, office_stats = sync_offices(
                    sb,
                    office_rows,
                    close_missing=office_plan.mode == "full",
                )
                positions, pos_plan = pull_entity("KNS_PersonToPosition", run)
                feed = positions_government_feed(positions, pos_plan)
                gov_map, gov_stats = sync_governments(sb, positions, km, feed=feed)
                before = snapshot_knesset_positions(sb)
                position_stats = sync_positions(
                    sb,
                    pm,
                    km,
                    fm,
                    gov_map,
                    office_map,
                    positions,
                    expect_members=pos_plan.mode == "full",
                    complete_feed=positions_complete_feed(run, pos_plan),
                    faction_lookup_positions=feed.rows,
                )
                run.commit(office_plan.resource)
                run.commit(pos_plan.resource)
                after = snapshot_knesset_positions(sb)
                changes = diff_knesset_positions(before, after)
                emitted = False
                if changes:
                    site_update = emit_knesset_run_update(sb, changes=changes)
                    emitted = bool(site_update)
                    if site_update:
                        log.info(
                            "site_updates: emitted headline — %s",
                            site_update.get("headline"),
                        )
                    else:
                        log.info(
                            "site_updates: changes found but emit skipped "
                            "(missing OPENAI_API_KEY or API error)"
                        )
                else:
                    log.info(
                        "site_updates: skipped — no membership/appointment field diffs"
                    )
                return {
                    "stages": [
                        office_stats,
                        gov_stats,
                        position_stats["knesset_memberships"],
                        position_stats["knesset_memberships_faction_id"],
                        position_stats["knesset_memberships_faction_id_provisional"],
                        position_stats["minister_appointments"],
                    ],
                    "change_count": len(changes),
                    "site_update_emitted": emitted,
                }

            def sync_people_only() -> dict:
                rows, plan = pull_entity("KNS_Person", run)
                stats = sync_people(sb, rows)[1]
                run.commit(plan.resource)
                return {"stages": [stats]}

            def sync_factions_only() -> dict:
                rows, plan = pull_entity("KNS_Faction", run)
                stats = sync_factions(sb, km, rows)[1]
                run.commit(plan.resource)
                return {"stages": [stats]}

            def sync_offices_only() -> dict:
                rows, plan = pull_entity("KNS_GovMinistry", run)
                stats = sync_offices(
                    sb,
                    rows,
                    close_missing=plan.mode == "full",
                )[1]
                run.commit(plan.resource)
                return {"stages": [stats]}

            def sync_governments_only() -> dict:
                # Memberships and appointments are not written here, so the
                # position watermark stays where it was.
                positions, plan = pull_entity("KNS_PersonToPosition", run)
                feed = positions_government_feed(positions, plan)
                _gov_map, gov_stats = sync_governments(sb, positions, km, feed=feed)
                return {"stages": [gov_stats]}

            runners = {
                "knessets":              lambda: {"stages": [sync_knessets(sb)[1]]},
                "people":                sync_people_only,
                "knesset_factions":      sync_factions_only,
                "offices":               sync_offices_only,
                "governments":           sync_governments_only,
                "knesset_memberships":   sync_positions_with_emit,
                "minister_appointments": sync_positions_with_emit,
            }
            summary = runners[args.table]()
            site_update_emitted = bool(summary.get("site_update_emitted"))
        else:
            summary = sync_all(sb, run)
            site_update_emitted = bool(summary.get("site_update_emitted"))
    except Exception as exc:
        exit_code = 1
        run_error = str(exc)
        log.exception("Knesset sync failed: %s", exc)

    elapsed = int((datetime.now(timezone.utc) - start).total_seconds())
    committed = committed_watermarks(run, succeeded=exit_code == 0)
    if exit_code == 0 and committed:
        save_watermarks(sb, committed, start)
    fetch_meta = fetch_summary(run, committed if exit_code == 0 else {})
    if summary is None:
        summary = fetch_meta
    else:
        summary = {**fetch_meta, **summary}
    mode = summary.get("sync_mode") or ("full" if run.full_reason else "incremental")
    if args.table:
        action = f"table-{args.table}"
    elif mode == "full":
        action = "sync-full"
    else:
        action = "sync-incremental"
    source = os.environ.get("PIPELINE_RUN_SOURCE", "cli")
    status = "success" if exit_code == 0 else "error"
    if site_update_emitted:
        ticker_note = "site_updates emitted"
    elif exit_code == 0:
        ticker_note = "site_updates skipped"
    else:
        ticker_note = "site_updates not attempted"
    message = (
        f"Knesset {action} finished in {elapsed}s "
        f"(exit {exit_code}; {ticker_note})"
    )
    record_pipeline_run(
        sb,
        pipeline="knesset",
        action=action,
        status=status,
        message=message,
        error=run_error,
        summary=summary,
        source=source,
        started_at=start,
    )
    sys.exit(exit_code)


if __name__ == "__main__":
    main()
