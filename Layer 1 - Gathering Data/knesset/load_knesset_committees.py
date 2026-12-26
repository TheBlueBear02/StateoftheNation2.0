#!/usr/bin/env python3
"""
load_knesset_committees.py
==========================
Sync committee data for the current Knesset into Supabase.

The Knesset number defaults to OData IsCurrent (KNS_KnessetDates), then knessets.is_active.
The scheduled run stays on that current term. Session rows are incremental
(LastUpdatedDate after the last checkpoint). Protocols, transcripts, and
attendance that are already stored are not downloaded again, so a cancelled
run resumes at the gap. Pass --backfill to ignore the checkpoint; pass
--knesset with --backfill only when an older term must be filled in.

Default sources (Knesset only — Hasadna dumps are stale for committees):
  - OData ParliamentInfo.svc
      KNS_Committee / KNS_CommitteeSession / KNS_DocumentCommitteeSession
      (documents: session-scoped queries only — never full-scan)
      KNS_CmtSessionItem for the current Knesset only (filtered by that
      term's CommitteeSessionIDs; K25 is not requested)
  - Protocol DOC/DOCX FilePath on fs.knesset.gov.il → local self-parse
      (requires `antiword` for .doc; WSL/Linux)

Optional legacy (`--use-hasadna`):
  - Hasadna memberships (OData CommitteeID is empty for K20–25)
  - Hasadna document CSVs + pre-parsed protocol text/parts

Tables written:
  knesset_committees
  knesset_committee_memberships  (only with --use-hasadna)
  knesset_committee_sessions
  knesset_committee_session_items  (current Knesset only)
  knesset_committee_session_documents
  knesset_committee_session_transcripts
  knesset_committee_transcript_parts

Usage:
  python load_knesset_committees.py
  python load_knesset_committees.py --skip-transcripts
  python load_knesset_committees.py --transcripts-mode missing --transcripts-limit 200
  python load_knesset_committees.py --table committees
  python load_knesset_committees.py --use-hasadna --table memberships
  python load_knesset_committees.py --backfill
  python load_knesset_committees.py --backfill --knesset 25
  python load_knesset_committees.py --table session-items --full
  python load_knesset_committees.py --dry-run
  python load_knesset_committees.py --committee "ועדת הכספים" --date 2024-03-12
  python load_knesset_committees.py --table transcripts --committee 977 --date 2024-03-12 --session-oid 2156789

Env:
  SUPABASE_URL, SUPABASE_SERVICE_KEY
  PIPELINE_RUN_SOURCE (optional; default cli)
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import logging
import os
import re
import sys
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import quote
from zoneinfo import ZoneInfo

import requests
from dotenv import load_dotenv
from supabase import Client

# Reuse upsert / id-map helpers from the main knesset loader.
sys.path.insert(0, str(Path(__file__).resolve().parent))
from current_knesset import (  # noqa: E402
    odata_current_knesset_number,
    resolve_current_knesset_number,
)
from load_all_knesset_data import (  # noqa: E402
    get_supabase,
    load_id_map,
    upsert,
)

from committee_protocol_parse import (  # noqa: E402
    ProtocolParseError,
    parse_protocol_url,
)
from committee_incremental import (  # noqa: E402
    ITEM_RESOURCE,
    advance_session_watermark,
    ids_missing,
    read_committee_session_watermark,
    read_committee_watermark,
    session_odata_filter,
    session_query_since,
    sessions_missing_attendance,
    write_committee_session_watermark,
    write_committee_watermark,
)
from committee_session_items import (  # noqa: E402
    agenda_full_reason,
    collect_cmt_session_items,
    knesset_committee_session_ids,
    lookup_item_names,
    plan_item_fetch,
    prepare_item_rows,
    preview_knesset_agenda_items,
    unmapped_type_ids,
)
from incremental_sync import format_watermark, watermark_after_fetch  # noqa: E402
from odata_client import fetch_odata  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from emit_site_updates import emit_committees_run_update  # noqa: E402
from record_pipeline_run import record_pipeline_run  # noqa: E402

# Prefer cwd .env, then repo root (two levels up from knesset/).
load_dotenv()
load_dotenv(Path(__file__).resolve().parents[2] / ".env")

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-8s  %(message)s",
    datefmt="%H:%M:%S",
)
log = logging.getLogger(__name__)

# ── Config ────────────────────────────────────────────────────────────────────

HASADNA_BASE = "https://production.oknesset.org/pipelines/data"
RETRY_MAX = 5
RETRY_DELAY = 4

PROTOCOL_GROUP_TYPE_ID = 23
# Cap OData DocumentCommitteeSession queries when Hasadna CSV fails.
# Full-entity paging is ~120k+ rows and can exceed the GitHub Actions job timeout.
DEFAULT_ODATA_DOC_SESSION_CAP = 400
HASADNA_CSV_TIMEOUT_SEC = 600
ISRAEL_TZ = ZoneInfo("Asia/Jerusalem")

POSITION_TO_SEAT_ROLE = {
    41: "chair",
    42: "member",
    66: "member",
    67: "alternate",
    663: "observer",
}

HTTP_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept": "*/*",
}

# Speaker header cleanup — strip common protocol prefixes before name match.
_SPEAKER_PREFIX_RE = re.compile(
    r"^\s*(?:"
    r"היו\"?ר|יו\"?ר|מ\"?מ היו\"?ר|"
    r"חברת?\s+הכנסת|ח\"?כ|"
    r"השר(?:ה)?|שר(?:ת)?|"
    r"עו\"?ד|ד\"?ר|פרופ(?:'|')?|"
    r"גב(?:'|')?|מר"
    r")\s+",
    re.UNICODE,
)
_SPEAKER_TRAIL_RE = re.compile(r"[:：\-–—].*$")
_WHITESPACE_RE = re.compile(r"\s+")
_ATTENDANCE_ROLE_SUFFIX_RE = re.compile(
    r"\s*[–—\-]\s*(?:היו\"?ר|יו\"?ר|מ\"?מ.*|חבר(?:ת)? ועדה).*$"
)
# Non-MK blocks that end the attendance name list (invitees, staff, etc.).
_ATTENDANCE_SECTION_STOP_RE = re.compile(
    r"^(?:"
    r"מוזמנ(?:ים|ות)|ייעוץ משפטי|מנהל(?:ת)? הוועדה|רש[מת]|"
    r"נציג(?:י|ות)|עובד(?:י|ות)|אורח(?:ים|ות)|משתתפ(?:ים|ות)|"
    r"סגן מזכיר|יועץ משפטי|קצרנ|"
    r"רישום פרלמנטרי"
    r")\s*:?"
)
# Strip "חברי הוועדה:" / "חברי הכנסת" section labels (colon optional).
_ATTENDANCE_MEMBER_PREFIX_RE = re.compile(
    r"^(?:חבר(?:י|ות)\s+הוועדה|חבר(?:י|ות)\s+הכנסת)\s*:?\s*"
)
# Transcript part headers that carry MK attendance names.
_ATTENDANCE_PART_HEADERS = frozenset(
    {
        "נכחו",
        "חברי הכנסת",
        "חברות הכנסת",
        "חבר הכנסת",
        "חברת הכנסת",
    }
)


def fetch_odata_committees(
    entity: str, filter_expr: str | None = None
) -> list[dict]:
    """OData fetch keeping full DateTime values for session timestamps."""
    return fetch_odata(entity, filter_expr, keep_datetime=True)


# ── HTTP helpers (Hasadna / protocol files) ───────────────────────────────────

def http_get_bytes(url: str, timeout: int = 120) -> bytes:
    for attempt in range(1, RETRY_MAX + 1):
        try:
            resp = requests.get(url, headers=HTTP_HEADERS, timeout=timeout)
            resp.raise_for_status()
            return resp.content
        except requests.RequestException as exc:
            if attempt == RETRY_MAX:
                raise
            wait = RETRY_DELAY * attempt
            log.warning(
                "  GET failed (attempt %d/%d) %s — %s; retry in %ds",
                attempt,
                RETRY_MAX,
                url,
                exc,
                wait,
            )
            time.sleep(wait)
    raise RuntimeError(f"unreachable: {url}")


def http_get_text(url: str, timeout: int = 120) -> str:
    return http_get_bytes(url, timeout=timeout).decode("utf-8-sig", errors="replace")


def download_csv_rows(
    url: str, *, timeout: int = HASADNA_CSV_TIMEOUT_SEC
) -> list[dict]:
    """Download a Hasadna CSV. Document dumps are ~40–55MB; allow a long timeout."""
    log.info("  downloading CSV %s", url)
    text = http_get_text(url, timeout=timeout)
    reader = csv.DictReader(io.StringIO(text))
    rows = list(reader)
    log.info("  → %d CSV rows", len(rows))
    return rows


def to_int(value) -> int | None:
    if value is None or value == "":
        return None
    try:
        return int(float(str(value).strip()))
    except (TypeError, ValueError):
        return None


def to_date(value) -> str | None:
    """Normalize to YYYY-MM-DD or None."""
    if value is None:
        return None
    text = str(value).strip()
    if not text:
        return None
    if len(text) >= 10 and text[4] == "-" and text[7] == "-":
        return text[:10]
    return None


def to_timestamptz(value) -> str | None:
    """Normalize OData/Hasadna datetime strings for Postgres timestamptz."""
    if value is None:
        return None
    text = str(value).strip()
    if not text:
        return None
    if len(text) == 10 and text[4] == "-" and text[7] == "-":
        return f"{text}T00:00:00+03:00"
    # Hasadna often uses "YYYY-MM-DD HH:MM:SS"
    text = text.replace(" ", "T", 1)
    if text.endswith("Z"):
        return text
    if "+" in text[10:] or text.count("-") > 2:
        return text
    # Naive local wall clock → treat as Israel time
    if "T" in text:
        return f"{text}+03:00"
    return text


def normalize_person_name(name: str) -> str:
    text = _WHITESPACE_RE.sub(" ", (name or "").strip())
    return text


def speaker_header_to_name(header: str | None) -> str | None:
    if not header:
        return None
    text = header.strip()
    if not text:
        return None
    text = _SPEAKER_TRAIL_RE.sub("", text).strip()
    text = _SPEAKER_PREFIX_RE.sub("", text).strip()
    text = text.strip(" .,:;-–—\"'")
    text = normalize_person_name(text)
    return text or None


def attendance_line_to_name(line: str) -> str | None:
    text = (line or "").strip()
    if not text:
        return None
    text = _ATTENDANCE_MEMBER_PREFIX_RE.sub("", text).strip()
    if not text or _ATTENDANCE_SECTION_STOP_RE.match(text):
        return None
    text = _ATTENDANCE_ROLE_SUFFIX_RE.sub("", text).strip()
    text = text.strip(" .,:;-–—\"'")
    text = normalize_person_name(text)
    return text or None


def parse_attendance_names_from_body(body: str) -> list[str]:
    """
    Extract MK names from a protocol attendance section body, e.g.:

      חברי הוועדה: דוד ביטן – היו"ר
      שלי טל מירון
      חברי הכנסת
      ולדימיר בליאק

    Stops at non-MK blocks (מוזמנים, staff, …). Section labels like
    חברי הכנסת are skipped; names under them are kept.
    """
    names: list[str] = []
    seen: set[str] = set()
    for raw_line in (body or "").splitlines():
        line = raw_line.strip()
        if not line:
            continue
        if _ATTENDANCE_SECTION_STOP_RE.match(line):
            break
        name = attendance_line_to_name(line)
        if not name or name in seen:
            continue
        # Ignore leftover section labels that survived prefix stripping.
        if name in _ATTENDANCE_PART_HEADERS or name in {
            "חברי הוועדה",
            "חברות הוועדה",
        }:
            continue
        seen.add(name)
        names.append(name)
    return names


def is_attendance_part_header(header: str) -> bool:
    text = (header or "").strip()
    if not text:
        return False
    if text in _ATTENDANCE_PART_HEADERS:
        return True
    # Hasadna sometimes keeps trailing punctuation / whitespace variants.
    normalized = text.strip(" .,:;-–—\"'")
    return normalized in _ATTENDANCE_PART_HEADERS


def extract_attendance_names_from_parts(parts: list[dict]) -> list[str]:
    """parts may use header/body (Hasadna) or speaker_header/body (DB).

    Includes both the נכחו block (committee members) and the separate
    חברי הכנסת block (guest MKs who are not committee members).
    """
    names: list[str] = []
    seen: set[str] = set()
    for part in parts:
        header = (
            part.get("header")
            or part.get("speaker_header")
            or ""
        ).strip()
        if not is_attendance_part_header(header):
            continue
        body = part.get("body") or ""
        # When the header itself is "חברי הכנסת", the body is only names —
        # still run through the same line parser.
        for name in parse_attendance_names_from_body(str(body)):
            if name not in seen:
                seen.add(name)
                names.append(name)
    return names


def resolve_person_id(name: str, name_index: dict[str, int]) -> int | None:
    direct = name_index.get(name)
    if direct is not None:
        return direct
    # Try without middle tokens / alternate spacing already normalized.
    for key, person_id in name_index.items():
        if key.endswith(name) or name.endswith(key):
            return person_id
        # Containment for longer official names vs short protocol forms
        if len(name) >= 4 and (name in key or key in name):
            return person_id
    return None


def replace_session_attendance(
    sb: Client,
    *,
    session_id: int,
    attendee_person_ids: list[int],
    source: str = "protocol_nochachu",
) -> int:
    """Replace attendance rows for a session with the parsed attendee set."""
    sb.table("knesset_committee_session_attendance").delete().eq(
        "session_id", session_id
    ).execute()
    if not attendee_person_ids:
        return 0
    # Dedupe while preserving order
    seen: set[int] = set()
    rows = []
    for pid in attendee_person_ids:
        if pid in seen:
            continue
        seen.add(pid)
        rows.append(
            {
                "session_id": session_id,
                "person_id": pid,
                "attended": True,
                "source": source,
            }
        )
    for i in range(0, len(rows), 500):
        sb.table("knesset_committee_session_attendance").insert(
            rows[i : i + 500]
        ).execute()
    return len(rows)


def sync_attendance_for_session_parts(
    sb: Client,
    *,
    session_id: int,
    parts: list[dict],
    name_index: dict[str, int],
) -> dict:
    names = extract_attendance_names_from_parts(parts)
    person_ids: list[int] = []
    unmatched: list[str] = []
    for name in names:
        pid = resolve_person_id(name, name_index)
        if pid is None:
            unmatched.append(name)
        else:
            person_ids.append(pid)
    written = replace_session_attendance(
        sb, session_id=session_id, attendee_person_ids=person_ids
    )
    if unmatched:
        log.info(
            "    attendance unmatched names (%d): %s",
            len(unmatched),
            ", ".join(unmatched[:8]),
        )
    return {
        "names": len(names),
        "matched": written,
        "unmatched": len(unmatched),
    }


def _session_ids_with_attendance(sb: Client, session_ids: set[int]) -> set[int]:
    found: set[int] = set()
    ids = list(session_ids)
    for i in range(0, len(ids), 100):
        chunk = ids[i : i + 100]
        offset = 0
        while True:
            batch = (
                sb.table("knesset_committee_session_attendance")
                .select("session_id")
                .in_("session_id", chunk)
                .range(offset, offset + 999)
                .execute()
                .data
                or []
            )
            for row in batch:
                if row.get("session_id") is not None:
                    found.add(int(row["session_id"]))
            if len(batch) < 1000:
                break
            offset += 1000
    return found


def sync_attendance_from_existing_parts(
    sb: Client,
    *,
    only_session_ids: set[int] | None = None,
    skip_existing: bool = False,
) -> dict:
    """Backfill attendance from נכחו + חברי הכנסת transcript parts.

    only_session_ids limits the pass to one Knesset. skip_existing leaves
    sessions that already have attendance rows alone, so a rerun after a
    cancel only fills the gap.
    """
    log.info("── backfilling attendance from existing attendance parts ──")
    if only_session_ids is not None and not only_session_ids:
        log.info("  no sessions in scope — skip attendance")
        return {
            "table": "knesset_committee_session_attendance",
            "sessions": 0,
            "matched": 0,
            "unmatched": 0,
            "upserted": 0,
            "inserted": 0,
            "updated": 0,
            "skipped": 0,
        }
    todo = set(only_session_ids) if only_session_ids is not None else None
    skipped_existing = 0
    if skip_existing and todo is not None:
        have = _session_ids_with_attendance(sb, todo)
        skipped_existing = len(todo & have)
        todo = sessions_missing_attendance(todo, have)
        log.info(
            "  attendance: %d sessions already stored, %d still missing",
            skipped_existing,
            len(todo),
        )
        if not todo:
            return {
                "table": "knesset_committee_session_attendance",
                "sessions": 0,
                "matched": 0,
                "unmatched": 0,
                "upserted": 0,
                "updated": 0,
                "inserted": 0,
                "skipped": skipped_existing,
            }

    name_index = build_people_name_index(sb)
    attendance_headers = sorted(_ATTENDANCE_PART_HEADERS)
    attendance_rows: list[dict] = []
    if todo is None:
        page_size = 1000
        offset = 0
        while True:
            batch = (
                sb.table("knesset_committee_transcript_parts")
                .select("session_id, speaker_header, body")
                .in_("speaker_header", attendance_headers)
                .range(offset, offset + page_size - 1)
                .execute()
                .data
            )
            attendance_rows.extend(batch or [])
            if len(batch or []) < page_size:
                break
            offset += page_size
    else:
        ids = list(todo)
        for i in range(0, len(ids), 100):
            chunk = ids[i : i + 100]
            offset = 0
            while True:
                batch = (
                    sb.table("knesset_committee_transcript_parts")
                    .select("session_id, speaker_header, body")
                    .in_("session_id", chunk)
                    .in_("speaker_header", attendance_headers)
                    .range(offset, offset + 999)
                    .execute()
                    .data
                    or []
                )
                attendance_rows.extend(batch)
                if len(batch) < 1000:
                    break
                offset += 1000

    by_session: dict[int, list[dict]] = {}
    for row in attendance_rows:
        sid = row["session_id"]
        if todo is not None and int(sid) not in todo:
            continue
        by_session.setdefault(int(sid), []).append(row)

    total_matched = 0
    total_unmatched = 0
    sessions_done = 0
    for session_id, parts in by_session.items():
        stats = sync_attendance_for_session_parts(
            sb,
            session_id=session_id,
            parts=parts,
            name_index=name_index,
        )
        total_matched += stats["matched"]
        total_unmatched += stats["unmatched"]
        sessions_done += 1

    log.info(
        "  → attendance backfill: %d sessions, %d attendees matched, %d unmatched names",
        sessions_done,
        total_matched,
        total_unmatched,
    )
    return {
        "table": "knesset_committee_session_attendance",
        "sessions": sessions_done,
        "matched": total_matched,
        "unmatched": total_unmatched,
        "upserted": total_matched,
        "inserted": total_matched,
        "updated": 0,
        "skipped": skipped_existing,
    }


def build_people_name_index(sb: Client) -> dict[str, int]:
    """
    Map normalized full_name → people.id.
    Prefer rows that have knesset_person_id when names collide.
    """
    index: dict[str, int] = {}
    preferred: dict[str, int] = {}
    page_size = 1000
    offset = 0
    while True:
        rows = (
            sb.table("people")
            .select("id, full_name, knesset_person_id")
            .range(offset, offset + page_size - 1)
            .execute()
            .data
        )
        for row in rows:
            name = normalize_person_name(row.get("full_name") or "")
            if not name:
                continue
            pid = row["id"]
            if row.get("knesset_person_id") is not None:
                preferred[name] = pid
            index.setdefault(name, pid)
        if len(rows) < page_size:
            break
        offset += page_size
    index.update(preferred)
    log.info("  people name index: %d names", len(index))
    return index


# ── Sync: committees ──────────────────────────────────────────────────────────

def sync_committees(sb: Client, knesset_num: int) -> dict:
    log.info("── syncing knesset_committees (Knesset %d) ──", knesset_num)
    knesset_map = load_id_map(sb, "knessets", "knesset_number")
    knesset_id = knesset_map.get(knesset_num)
    if knesset_id is None:
        raise RuntimeError(
            f"knessets row for knesset_number={knesset_num} not found — "
            "run load_all_knesset_data.py first"
        )

    raw = fetch_odata_committees("KNS_Committee", f"KnessetNum eq {knesset_num}")
    rows = []
    for r in raw:
        cid = r.get("CommitteeID")
        name = (r.get("Name") or "").strip()
        if cid is None or not name:
            continue
        rows.append(
            {
                "knesset_committee_id": cid,
                "knesset_id": knesset_id,
                "name": name,
                "committee_type_id": r.get("CommitteeTypeID"),
                "committee_type_desc": r.get("CommitteeTypeDesc"),
                "additional_type_id": r.get("AdditionalTypeID"),
                "additional_type_desc": r.get("AdditionalTypeDesc"),
                "parent_committee_id": r.get("ParentCommitteeID"),
                "start_date": to_date(r.get("StartDate")),
                "end_date": to_date(r.get("FinishDate")),
                "is_current": bool(r.get("IsCurrent")),
                "email": r.get("Email") or None,
            }
        )

    stats = upsert(sb, "knesset_committees", rows, "knesset_committee_id")
    return stats


def demote_other_knesset_committees(sb: Client, current_knesset_id: int) -> int:
    """Clear is_current on committees that belong to a different Knesset term."""
    result = (
        sb.table("knesset_committees")
        .update({"is_current": False})
        .neq("knesset_id", current_knesset_id)
        .eq("is_current", True)
        .execute()
    )
    cleared = len(result.data or [])
    if cleared:
        log.info(
            "  cleared is_current on %d committees outside knesset id %s",
            cleared,
            current_knesset_id,
        )
    return cleared


# ── Sync: memberships (Hasadna) ───────────────────────────────────────────────

def sync_memberships(sb: Client, knesset_num: int) -> dict:
    log.info("── syncing knesset_committee_memberships (Hasadna, K%d) ──", knesset_num)

    mk_url = f"{HASADNA_BASE}/members/mk_individual/mk_individual.csv"
    mem_url = f"{HASADNA_BASE}/members/mk_individual/mk_individual_committees.csv"

    mk_rows = download_csv_rows(mk_url)
    mk_to_person: dict[int, int] = {}
    for row in mk_rows:
        mk_id = to_int(row.get("mk_individual_id"))
        person_id = to_int(row.get("PersonID"))
        if mk_id is not None and person_id is not None:
            mk_to_person[mk_id] = person_id

    people_by_kpid = load_id_map(sb, "people", "knesset_person_id")
    committee_by_oid = load_id_map(sb, "knesset_committees", "knesset_committee_id")

    mem_rows = download_csv_rows(mem_url)
    # Dedupe on natural key — Hasadna can emit multiple position rows
    # for the same person/committee/start (prefer chair > member > …).
    seat_rank = {"chair": 0, "member": 1, "alternate": 2, "observer": 3}
    by_key: dict[tuple, dict] = {}
    skipped_no_committee = 0
    skipped_no_person = 0

    for row in mem_rows:
        if str(row.get("knesset") or "").strip() != str(knesset_num):
            continue
        committee_oid = to_int(row.get("committee_id"))
        mk_id = to_int(row.get("mk_individual_id"))
        if committee_oid is None or mk_id is None:
            continue

        committee_id = committee_by_oid.get(committee_oid)
        if committee_id is None:
            skipped_no_committee += 1
            continue

        knesset_person_id = mk_to_person.get(mk_id)
        person_id = people_by_kpid.get(knesset_person_id) if knesset_person_id else None
        if person_id is None:
            skipped_no_person += 1
            continue

        position_id = to_int(row.get("position_id"))
        seat_role = POSITION_TO_SEAT_ROLE.get(position_id or -1, "member")
        role_desc = (row.get("position_name") or "").strip() or None
        start_date = to_date(row.get("start_date"))

        candidate = {
            "committee_id": committee_id,
            "person_id": person_id,
            "knesset_position_id": position_id,
            "role_desc": role_desc,
            "seat_role": seat_role,
            "start_date": start_date,
            "end_date": to_date(row.get("finish_date")),
        }
        key = (committee_id, person_id, start_date)
        prev = by_key.get(key)
        if prev is None or seat_rank.get(seat_role, 9) < seat_rank.get(
            prev["seat_role"], 9
        ):
            by_key[key] = candidate

    payload = list(by_key.values())

    log.info(
        "  mapped %d memberships (%d no committee, %d no person)",
        len(payload),
        skipped_no_committee,
        skipped_no_person,
    )

    # Memberships have a composite natural key — custom merge (not simple conflict col).
    return upsert_memberships(sb, payload)


def upsert_memberships(sb: Client, rows: list[dict]) -> dict:
    """Upsert memberships on (committee_id, person_id, start_date) NULLS NOT DISTINCT."""
    if not rows:
        return {
            "table": "knesset_committee_memberships",
            "upserted": 0,
            "inserted": 0,
            "updated": 0,
            "skipped": 0,
        }

    existing: dict[tuple, dict] = {}
    page_size = 1000
    offset = 0
    while True:
        batch = (
            sb.table("knesset_committee_memberships")
            .select(
                "id, committee_id, person_id, start_date, end_date, "
                "knesset_position_id, role_desc, seat_role"
            )
            .range(offset, offset + page_size - 1)
            .execute()
            .data
        )
        for row in batch:
            key = (row["committee_id"], row["person_id"], row.get("start_date"))
            existing[key] = row
        if len(batch) < page_size:
            break
        offset += page_size

    to_insert: list[dict] = []
    to_update: list[dict] = []
    skipped = 0

    for row in rows:
        key = (row["committee_id"], row["person_id"], row.get("start_date"))
        prev = existing.get(key)
        if prev is None:
            to_insert.append(row)
            continue
        changed = False
        for field in (
            "end_date",
            "knesset_position_id",
            "role_desc",
            "seat_role",
        ):
            left = row.get(field)
            right = prev.get(field)
            if left != right and not (
                left is None and (right is None or right == "")
            ):
                # normalize empty string vs None for role_desc
                if field == "role_desc" and (left or None) == (right or None):
                    continue
                changed = True
                break
        if not changed:
            skipped += 1
            continue
        update_row = dict(row)
        update_row["id"] = prev["id"]
        to_update.append(update_row)

    for i in range(0, len(to_insert), 500):
        sb.table("knesset_committee_memberships").insert(
            to_insert[i : i + 500]
        ).execute()

    for i in range(0, len(to_update), 500):
        chunk = to_update[i : i + 500]
        # Prefer update by primary key to avoid unique-conflict surprises.
        for item in chunk:
            row_id = item.pop("id")
            sb.table("knesset_committee_memberships").update(item).eq(
                "id", row_id
            ).execute()

    written = len(to_insert) + len(to_update)
    log.info(
        "  → knesset_committee_memberships: wrote %d (%d new, %d updated, %d skipped)",
        written,
        len(to_insert),
        len(to_update),
        skipped,
    )
    return {
        "table": "knesset_committee_memberships",
        "upserted": written,
        "inserted": len(to_insert),
        "updated": len(to_update),
        "skipped": skipped,
    }


# ── Sync: sessions ────────────────────────────────────────────────────────────

def _session_rows_from_raw(
    raw: list[dict],
    committee_by_oid: dict,
) -> tuple[list[dict], int]:
    by_oid: dict[int, dict] = {}
    skipped = 0
    for r in raw:
        sid = r.get("CommitteeSessionID")
        committee_oid = r.get("CommitteeID")
        if sid is None or committee_oid is None:
            continue
        committee_id = committee_by_oid.get(committee_oid)
        if committee_id is None:
            skipped += 1
            continue
        by_oid[int(sid)] = {
            "knesset_session_id": int(sid),
            "committee_id": committee_id,
            "session_number": r.get("Number"),
            "session_type_id": r.get("TypeID"),
            "session_type_desc": r.get("TypeDesc"),
            "status_id": r.get("StatusID"),
            "status_desc": r.get("StatusDesc"),
            "location": r.get("Location"),
            "session_url": r.get("SessionUrl"),
            "broadcast_url": r.get("BroadcastUrl"),
            "note": r.get("Note"),
            "start_at": to_timestamptz(r.get("StartDate")),
            "finish_at": to_timestamptz(r.get("FinishDate")),
        }
    return list(by_oid.values()), skipped


def sync_sessions(
    sb: Client,
    knesset_num: int,
    *,
    backfill: bool = False,
    watermark: datetime | None = None,
    on_checkpoint=None,
) -> dict:
    """Upsert committee sessions for one Knesset.

    Without a watermark (or with backfill) every session for that Knesset is
    read, oldest LastUpdatedDate first, and the checkpoint advances after each
    page so a killed run does not start over. With a watermark, only rows
    newer than the checkpoint minus the overlap are requested. Existing
    protocol files are not touched here.
    """
    since = session_query_since(watermark, backfill=backfill)
    filt = session_odata_filter(knesset_num, since)
    log.info(
        "── syncing knesset_committee_sessions (Knesset %d, %s) ──",
        knesset_num,
        "backfill" if backfill else (f"since {since}" if since else "full current term"),
    )
    committee_by_oid = load_id_map(sb, "knesset_committees", "knesset_committee_id")
    meta: dict = {}
    checkpoint = None if backfill else watermark
    totals = {
        "table": "knesset_committee_sessions",
        "upserted": 0,
        "inserted": 0,
        "updated": 0,
        "skipped": 0,
    }
    paged = False

    def on_page(rows: list[dict]) -> None:
        nonlocal paged, checkpoint
        paged = True
        prepared, skipped = _session_rows_from_raw(rows, committee_by_oid)
        totals["skipped"] += skipped
        if prepared:
            stats = upsert(
                sb, "knesset_committee_sessions", prepared, "knesset_session_id"
            )
            for key in ("upserted", "inserted", "updated", "skipped"):
                totals[key] += int(stats.get(key) or 0)
        nxt = advance_session_watermark(checkpoint, rows)
        if skipped:
            log.warning(
                "  %d session(s) skipped (committee not in this Knesset); "
                "watermark left in place so they are retried",
                skipped,
            )
        elif nxt is not None and nxt != checkpoint and on_checkpoint is not None:
            checkpoint = nxt
            on_checkpoint(nxt)

    raw = fetch_odata(
        "KNS_CommitteeSession",
        filt,
        keep_datetime=True,
        orderby="LastUpdatedDate asc",
        on_page=on_page,
        fetch_meta=meta,
    )
    if not paged:
        prepared, skipped = _session_rows_from_raw(raw, committee_by_oid)
        totals["skipped"] += skipped
        if prepared:
            stats = upsert(
                sb, "knesset_committee_sessions", prepared, "knesset_session_id"
            )
            for key in ("upserted", "inserted", "updated", "skipped"):
                totals[key] += int(stats.get(key) or 0)
        log.info(
            "  prepared %d sessions (%d skipped — unknown committee; %d raw rows, source=%s)",
            len(prepared),
            skipped,
            len(raw),
            meta.get("source") or "odata",
        )
    totals["mode"] = "backfill" if backfill else ("incremental" if since else "full")
    totals["source"] = meta.get("source") or "odata"
    if checkpoint is not None:
        totals["watermark"] = checkpoint.strftime("%Y-%m-%dT%H:%M:%S+00:00")
    return totals


# ── Sync: protocol documents ──────────────────────────────────────────────────

def _protocol_docs_from_raw(
    raw: list[dict], session_by_oid: dict[int, int]
) -> dict[int, dict]:
    """Map DocumentCommitteeSessionID → upsert row for DOC/DOCX protocols."""
    by_doc: dict[int, dict] = {}
    for r in raw:
        group_type = to_int(r.get("GroupTypeID"))
        group_desc = (r.get("GroupTypeDesc") or "").strip()
        if group_type is not None:
            if group_type != PROTOCOL_GROUP_TYPE_ID:
                continue
        elif "פרוטוקול" not in group_desc:
            continue

        doc_id = to_int(r.get("DocumentCommitteeSessionID"))
        session_oid = to_int(r.get("CommitteeSessionID"))
        if doc_id is None or session_oid is None:
            continue
        session_id = session_by_oid.get(session_oid)
        if session_id is None:
            continue
        file_url = (r.get("FilePath") or r.get("file_path") or "").strip() or None
        if not file_url:
            continue
        lower_url = file_url.lower()
        if not (lower_url.endswith(".doc") or lower_url.endswith(".docx")):
            continue
        app_desc = (r.get("ApplicationDesc") or "").strip() or None
        by_doc[doc_id] = {
            "knesset_document_id": doc_id,
            "session_id": session_id,
            "group_type_id": group_type if group_type is not None else PROTOCOL_GROUP_TYPE_ID,
            "group_type_desc": group_desc or "פרוטוקול ועדה",
            "application_desc": app_desc,
            "file_url": file_url,
        }
    return by_doc


def select_session_oids_missing_protocol_docs(
    sb: Client,
    session_by_oid: dict[int, int],
    *,
    limit: int,
    sessions: list[dict] | None = None,
) -> list[int]:
    """Newest-first session OIDs in this map that still lack a protocol DOC/DOCX.

    Sessions that already have a stored protocol are not fetched again.
    """
    if limit <= 0 or not session_by_oid:
        return []
    have_docs = load_protocol_docs_by_session(sb)
    already = {
        oid for oid, sid in session_by_oid.items() if sid in have_docs
    }
    known_ids = set(session_by_oid.values())
    source = sessions if sessions is not None else load_session_rows(sb)
    missing: list[int] = []
    for row in source:
        sid = row["id"]
        if sid not in known_ids:
            continue
        oid = to_int(row.get("knesset_session_id"))
        if oid is None:
            continue
        missing.append(oid)
    return ids_missing(missing, already)[:limit]


def fetch_protocol_docs_via_odata_for_sessions(
    session_oids: list[int],
) -> list[dict]:
    """
    Fetch GroupTypeID=23 docs for specific CommitteeSessionIDs.

    Never page the full KNS_DocumentCommitteeSession entity (~120k+ rows);
    that fallback previously blew the weekly GitHub Actions 2h timeout.
    """
    raw: list[dict] = []
    total = len(session_oids)
    for i, oid in enumerate(session_oids, 1):
        log.info("  OData docs for CommitteeSessionID=%d (%d/%d)…", oid, i, total)
        odata_rows = fetch_odata_committees(
            "KNS_DocumentCommitteeSession",
            f"CommitteeSessionID eq {oid} and GroupTypeID eq {PROTOCOL_GROUP_TYPE_ID}",
        )
        for r in odata_rows:
            raw.append(
                {
                    "DocumentCommitteeSessionID": r.get("DocumentCommitteeSessionID"),
                    "CommitteeSessionID": r.get("CommitteeSessionID"),
                    "GroupTypeID": r.get("GroupTypeID"),
                    "GroupTypeDesc": r.get("GroupTypeDesc"),
                    "ApplicationDesc": r.get("ApplicationDesc"),
                    "FilePath": r.get("FilePath"),
                }
            )
        time.sleep(0.15)
    return raw


def sync_documents(
    sb: Client,
    knesset_num: int,
    *,
    odata_session_cap: int = DEFAULT_ODATA_DOC_SESSION_CAP,
    use_hasadna: bool = False,
) -> dict:
    """
    Load protocol DOC/DOCX FilePaths for sittings already in the DB.

    Default: **session-scoped** Knesset OData for newest sessions still missing
    a protocol file (never full-scan GroupTypeID=23).

    With ``use_hasadna``: try Hasadna document CSVs first, then OData gap-fill.
    """
    source_label = "Hasadna+OData" if use_hasadna else "Knesset OData"
    log.info(
        "── syncing protocol documents (%s, GroupTypeID=%d) ──",
        source_label,
        PROTOCOL_GROUP_TYPE_ID,
    )
    session_rows = load_sessions_for_knesset(sb, knesset_num)
    session_by_oid = {
        int(row["knesset_session_id"]): int(row["id"])
        for row in session_rows
        if row.get("knesset_session_id") is not None and row.get("id") is not None
    }
    if not session_by_oid:
        log.warning("  no sessions in DB — skip documents")
        return {
            "table": "knesset_committee_session_documents",
            "upserted": 0,
            "inserted": 0,
            "updated": 0,
            "skipped": 0,
        }

    by_doc: dict[int, dict] = {}

    if use_hasadna:
        urls = [
            f"{HASADNA_BASE}/committees/kns_documentcommitteesession_dataservice/"
            "kns_documentcommitteesession_dataservice.csv",
            f"{HASADNA_BASE}/committees/kns_documentcommitteesession/"
            "kns_documentcommitteesession.csv",
        ]
        raw: list[dict] = []
        for url in urls:
            try:
                raw = download_csv_rows(url)
                if raw:
                    break
            except Exception as exc:
                log.warning("  document CSV failed (%s): %s", url, exc)
        by_doc = _protocol_docs_from_raw(raw, session_by_oid) if raw else {}
        log.info("  Hasadna matched %d protocol docs for loaded sessions", len(by_doc))

    missing = select_session_oids_missing_protocol_docs(
        sb,
        session_by_oid,
        limit=odata_session_cap,
        sessions=session_rows,
    )
    # Hasadna rows are not upserted yet — don't OData-refetch those sessions.
    covered_session_ids = {d["session_id"] for d in by_doc.values()}
    if covered_session_ids:
        missing = [
            oid
            for oid in missing
            if session_by_oid.get(oid) not in covered_session_ids
        ]
    # Default path: OData is the sole document source for missing sittings.
    # With --use-hasadna: OData only gap-fills what the CSV missed.
    if missing:
        log.info(
            "  OData session-scoped fetch: %d newest sessions missing docs (cap=%d)",
            len(missing),
            odata_session_cap,
        )
        odata_raw = fetch_protocol_docs_via_odata_for_sessions(missing)
        by_doc.update(_protocol_docs_from_raw(odata_raw, session_by_oid))
    else:
        log.info("  no sessions missing protocol docs — skip OData")

    rows = list(by_doc.values())
    log.info("  %d protocol docs to upsert for K%d", len(rows), knesset_num)
    return upsert(
        sb, "knesset_committee_session_documents", rows, "knesset_document_id"
    )


# ── Sync: transcripts + parts (Hasadna) ───────────────────────────────────────

def load_session_rows(
    sb: Client, *, session_ids: list[int] | None = None
) -> list[dict]:
    """Load session rows newest-first, optionally restricted to internal ids."""
    if session_ids is not None:
        if not session_ids:
            return []
        rows: list[dict] = []
        for i in range(0, len(session_ids), 200):
            chunk = session_ids[i : i + 200]
            batch = (
                sb.table("knesset_committee_sessions")
                .select("id, knesset_session_id, start_at")
                .in_("id", chunk)
                .execute()
                .data
            )
            rows.extend(batch)
        rows.sort(key=lambda r: r.get("start_at") or "", reverse=True)
        return rows

    rows = []
    page_size = 1000
    offset = 0
    while True:
        batch = (
            sb.table("knesset_committee_sessions")
            .select("id, knesset_session_id, start_at")
            .order("start_at", desc=True)
            .range(offset, offset + page_size - 1)
            .execute()
            .data
        )
        rows.extend(batch)
        if len(batch) < page_size:
            break
        offset += page_size
    return rows


def _knesset_db_id(sb: Client, knesset_num: int) -> int:
    knesset_map = load_id_map(sb, "knessets", "knesset_number")
    knesset_id = knesset_map.get(knesset_num)
    if knesset_id is None:
        raise RuntimeError(
            f"knessets row for knesset_number={knesset_num} not found — "
            "run load_all_knesset_data.py first"
        )
    return knesset_id


def load_sessions_for_knesset(sb: Client, knesset_num: int) -> list[dict]:
    """Sessions whose committee belongs to this Knesset, newest first.

    Other terms stay out of the document, transcript, and attendance passes.
    """
    knesset_id = _knesset_db_id(sb, knesset_num)
    committee_ids: list[int] = []
    offset = 0
    while True:
        batch = (
            sb.table("knesset_committees")
            .select("id")
            .eq("knesset_id", knesset_id)
            .range(offset, offset + 999)
            .execute()
            .data
            or []
        )
        committee_ids.extend(
            int(row["id"]) for row in batch if row.get("id") is not None
        )
        if len(batch) < 1000:
            break
        offset += 1000
    rows: list[dict] = []
    for i in range(0, len(committee_ids), 100):
        chunk = committee_ids[i : i + 100]
        offset = 0
        while True:
            batch = (
                sb.table("knesset_committee_sessions")
                .select("id, knesset_session_id, start_at, committee_id")
                .in_("committee_id", chunk)
                .range(offset, offset + 999)
                .execute()
                .data
                or []
            )
            rows.extend(batch)
            if len(batch) < 1000:
                break
            offset += 1000
    rows.sort(key=lambda row: row.get("start_at") or "", reverse=True)
    return rows


def load_committees_for_knesset(sb: Client, knesset_num: int) -> list[dict]:
    knesset_id = _knesset_db_id(sb, knesset_num)
    rows: list[dict] = []
    page_size = 1000
    offset = 0
    while True:
        batch = (
            sb.table("knesset_committees")
            .select("id, knesset_committee_id, name")
            .eq("knesset_id", knesset_id)
            .order("name")
            .range(offset, offset + page_size - 1)
            .execute()
            .data
        )
        rows.extend(batch)
        if len(batch) < page_size:
            break
        offset += page_size
    return rows


def resolve_committee(
    sb: Client, knesset_num: int, committee_arg: str
) -> dict:
    """
    Resolve --committee to a knesset_committees row.
    Accepts knesset_committee_id (digits) or Hebrew name (exact, else unique
    case-insensitive substring).
    """
    committees = load_committees_for_knesset(sb, knesset_num)
    if not committees:
        raise RuntimeError(
            f"no committees in DB for Knesset {knesset_num} — "
            "run with --table committees first"
        )

    arg = (committee_arg or "").strip()
    if not arg:
        raise RuntimeError("--committee is empty")

    if arg.isdigit():
        oid = int(arg)
        matches = [c for c in committees if c["knesset_committee_id"] == oid]
        if not matches:
            raise RuntimeError(
                f"no committee with knesset_committee_id={oid} for Knesset {knesset_num}"
            )
        return matches[0]

    exact = [c for c in committees if (c.get("name") or "") == arg]
    if len(exact) == 1:
        return exact[0]
    if len(exact) > 1:
        raise RuntimeError(
            f"multiple committees named exactly {arg!r}; "
            "pass knesset_committee_id instead"
        )

    needle = arg.casefold()
    substr = [
        c
        for c in committees
        if needle in (c.get("name") or "").casefold()
    ]
    if len(substr) == 1:
        return substr[0]
    if not substr:
        sample = ", ".join(
            f"{c['name']} ({c['knesset_committee_id']})" for c in committees[:12]
        )
        raise RuntimeError(
            f"no committee matching {arg!r} for Knesset {knesset_num}. "
            f"Examples: {sample}"
        )
    listed = "; ".join(
        f"{c['name']} (oid={c['knesset_committee_id']}, id={c['id']})"
        for c in substr[:20]
    )
    raise RuntimeError(
        f"ambiguous committee {arg!r} matched {len(substr)} rows — "
        f"use a fuller name or knesset_committee_id. Matches: {listed}"
    )


def israel_day_bounds(day: date) -> tuple[datetime, datetime]:
    """Inclusive start / exclusive end of a calendar day in Asia/Jerusalem."""
    start = datetime(day.year, day.month, day.day, tzinfo=ISRAEL_TZ)
    end = start + timedelta(days=1)
    return start, end


def find_sessions_for_committee_date(
    sb: Client,
    *,
    committee_id: int,
    day: date,
    session_oid: int | None = None,
) -> list[dict]:
    start, end = israel_day_bounds(day)
    rows = (
        sb.table("knesset_committee_sessions")
        .select(
            "id, knesset_session_id, session_number, start_at, committee_id"
        )
        .eq("committee_id", committee_id)
        .gte("start_at", start.isoformat())
        .lt("start_at", end.isoformat())
        .order("start_at")
        .execute()
        .data
    )
    if session_oid is not None:
        pinned = [r for r in rows if r["knesset_session_id"] == session_oid]
        if not pinned:
            available = ", ".join(
                f"oid={r['knesset_session_id']} start={r.get('start_at')}"
                for r in rows
            ) or "(none that day)"
            raise RuntimeError(
                f"no session with knesset_session_id={session_oid} for "
                f"committee_id={committee_id} on {day.isoformat()}. "
                f"That day: {available}"
            )
        return pinned
    return rows


def resolve_target_session_ids(
    sb: Client,
    *,
    knesset_num: int,
    committee_arg: str,
    date_str: str,
    session_oid: int | None = None,
) -> tuple[dict, list[dict]]:
    """
    Resolve --committee + --date (+ optional --session-oid) to session rows.
    All sittings that day are returned unless --session-oid pins one.
    Raises RuntimeError when none match.
    """
    day = date.fromisoformat(date_str)
    committee = resolve_committee(sb, knesset_num, committee_arg)
    sessions = find_sessions_for_committee_date(
        sb,
        committee_id=committee["id"],
        day=day,
        session_oid=session_oid,
    )
    if not sessions:
        raise RuntimeError(
            f"no sessions for committee {committee['name']!r} "
            f"(oid={committee['knesset_committee_id']}) on {day.isoformat()} "
            f"(Israel time). Sync sessions first "
            f"(`--table sessions`) or check the date."
        )
    listed = "; ".join(
        f"oid={r['knesset_session_id']} number={r.get('session_number')} "
        f"start={r.get('start_at')}"
        for r in sessions
    )
    log.info(
        "  target: committee %s (oid=%s, id=%s) on %s → %d session(s): %s",
        committee["name"],
        committee["knesset_committee_id"],
        committee["id"],
        day.isoformat(),
        len(sessions),
        listed,
    )
    return committee, sessions


def load_ready_transcript_session_ids(sb: Client) -> set[int]:
    ready: set[int] = set()
    page_size = 1000
    offset = 0
    while True:
        batch = (
            sb.table("knesset_committee_session_transcripts")
            .select("session_id, parse_status")
            .eq("parse_status", "ready")
            .range(offset, offset + page_size - 1)
            .execute()
            .data
        )
        for row in batch:
            ready.add(row["session_id"])
        if len(batch) < page_size:
            break
        offset += page_size
    return ready


def load_protocol_docs_by_session(sb: Client) -> dict[int, dict]:
    """
    session_id → {id, file_url} for protocol DOC/DOCX rows.
    When several docs exist for one session, keep the first DOC-like URL.
    """
    by_session: dict[int, dict] = {}
    page_size = 1000
    offset = 0
    while True:
        batch = (
            sb.table("knesset_committee_session_documents")
            .select("id, session_id, file_url, application_desc, group_type_id")
            .eq("group_type_id", PROTOCOL_GROUP_TYPE_ID)
            .range(offset, offset + page_size - 1)
            .execute()
            .data
        )
        for row in batch:
            file_url = (row.get("file_url") or "").strip()
            if not file_url:
                continue
            lower = file_url.lower()
            if not (lower.endswith(".doc") or lower.endswith(".docx")):
                continue
            session_id = row["session_id"]
            if session_id in by_session:
                continue
            by_session[session_id] = {
                "id": row["id"],
                "file_url": file_url,
            }
        if len(batch) < page_size:
            break
        offset += page_size
    return by_session


def load_hasadna_session_file_index(knesset_num: int) -> dict[int, dict]:
    """
    CommitteeSessionID → {parts_parsed_filename, text_parsed_filename, ...}
    from Hasadna kns_committeesession.csv.
    """
    url = (
        f"{HASADNA_BASE}/committees/kns_committeesession/kns_committeesession.csv"
    )
    rows = download_csv_rows(url)
    index: dict[int, dict] = {}
    for row in rows:
        if str(row.get("KnessetNum") or "").strip() != str(knesset_num):
            continue
        sid = to_int(row.get("CommitteeSessionID"))
        if sid is None:
            continue
        parts = (row.get("parts_parsed_filename") or "").strip()
        text = (row.get("text_parsed_filename") or "").strip()
        if not parts and not text:
            continue
        index[sid] = {
            "parts_parsed_filename": parts or None,
            "text_parsed_filename": text or None,
        }
    log.info(
        "  Hasadna file index: %d K%d sessions with text/parts",
        len(index),
        knesset_num,
    )
    return index


def replace_transcript_parts(
    sb: Client,
    *,
    transcript_id: int,
    session_id: int,
    parts: list[dict],
    name_index: dict[str, int],
) -> tuple[int, dict]:
    """Delete existing parts for transcript and insert fresh ordered rows.

    Also refreshes session attendance from נכחו / חברי הכנסת parts.
    Returns (parts_written, attendance_stats).
    """
    sb.table("knesset_committee_transcript_parts").delete().eq(
        "transcript_id", transcript_id
    ).execute()

    payload = []
    for ordinal, part in enumerate(parts):
        header = (part.get("header") or "").strip() or None
        body = part.get("body")
        if body is None:
            body = ""
        body = str(body)
        speaker_name = speaker_header_to_name(header)
        person_id = (
            resolve_person_id(speaker_name, name_index) if speaker_name else None
        )
        payload.append(
            {
                "transcript_id": transcript_id,
                "session_id": session_id,
                "ordinal": ordinal,
                "speaker_header": header,
                "person_id": person_id,
                "body": body,
                "start_offset_ms": None,
            }
        )

    for i in range(0, len(payload), 500):
        sb.table("knesset_committee_transcript_parts").insert(
            payload[i : i + 500]
        ).execute()

    attendance_stats = sync_attendance_for_session_parts(
        sb,
        session_id=session_id,
        parts=parts,
        name_index=name_index,
    )
    return len(payload), attendance_stats


def upsert_transcript_row(
    sb: Client,
    *,
    session_id: int,
    full_text: str | None,
    parse_status: str,
    error: str | None = None,
    source: str = "hasadna",
    document_id: int | None = None,
) -> int:
    existing = (
        sb.table("knesset_committee_session_transcripts")
        .select("id")
        .eq("session_id", session_id)
        .limit(1)
        .execute()
        .data
    )
    now = datetime.now(timezone.utc).isoformat()
    row = {
        "session_id": session_id,
        "full_text": full_text,
        "source": source,
        "parse_status": parse_status,
        "parsed_at": now if parse_status in ("ready", "partial", "failed") else None,
        "error": error,
    }
    if document_id is not None:
        row["document_id"] = document_id
    if existing:
        tid = existing[0]["id"]
        sb.table("knesset_committee_session_transcripts").update(row).eq(
            "id", tid
        ).execute()
        return tid

    inserted = (
        sb.table("knesset_committee_session_transcripts")
        .insert(row)
        .execute()
        .data
    )
    return inserted[0]["id"]


def sync_transcripts(
    sb: Client,
    knesset_num: int,
    *,
    mode: str,
    limit: int | None,
    session_ids: list[int] | None = None,
    use_hasadna: bool = False,
) -> dict:
    targeted = session_ids is not None
    log.info(
        "── syncing transcripts/parts (mode=%s, limit=%s, targeted=%s, source=%s) ──",
        mode,
        "n/a" if targeted else (limit if limit is not None else "none"),
        targeted,
        "Hasadna+DOC" if use_hasadna else "Knesset DOC self-parse",
    )
    if mode == "none":
        return {
            "table": "knesset_committee_session_transcripts",
            "upserted": 0,
            "inserted": 0,
            "updated": 0,
            "skipped": 0,
            "parts_written": 0,
        }

    file_index = (
        load_hasadna_session_file_index(knesset_num) if use_hasadna else {}
    )
    docs_by_session = load_protocol_docs_by_session(sb)
    if targeted:
        sessions = load_session_rows(sb, session_ids=session_ids)
    else:
        sessions = load_sessions_for_knesset(sb, knesset_num)
    if targeted:
        found = {s["id"] for s in sessions}
        missing = [sid for sid in session_ids if sid not in found]
        if missing:
            raise RuntimeError(
                f"targeted session id(s) not found in DB: {missing}"
            )
    ready_ids = load_ready_transcript_session_ids(sb) if mode == "missing" else set()
    name_index = build_people_name_index(sb)

    candidates = []
    already_ready = 0
    no_source = 0
    for sess in sessions:
        if mode == "missing" and sess["id"] in ready_ids:
            already_ready += 1
            continue
        oid = sess["knesset_session_id"]
        has_hasadna = use_hasadna and oid in file_index
        has_doc = sess["id"] in docs_by_session
        if not has_hasadna and not has_doc:
            no_source += 1
            continue
        candidates.append(sess)

    if not targeted and limit is not None:
        candidates = candidates[: max(0, limit)]

    log.info(
        "  transcript candidates this run: %d "
        "(Hasadna index %d; protocol DOCs %d)",
        len(candidates),
        len(file_index),
        len(docs_by_session),
    )

    if targeted and not candidates:
        if already_ready and not no_source:
            log.info(
                "  targeted session(s) already have ready transcripts — nothing to do"
            )
            return {
                "table": "knesset_committee_session_transcripts",
                "upserted": 0,
                "inserted": 0,
                "updated": 0,
                "skipped": already_ready,
                "parts_written": 0,
                "candidates": 0,
                "already_ready": already_ready,
            }
        raise RuntimeError(
            "targeted session(s) found but have no protocol DOC URL — "
            "wait for Knesset to publish the protocol, or re-run after "
            "`--table documents`"
        )

    ok = 0
    failed = 0
    parts_written = 0
    attendance_matched = 0
    skipped = 0
    from_hasadna = 0
    from_self_parse = 0

    for i, sess in enumerate(candidates, start=1):
        session_id = sess["id"]
        oid = sess["knesset_session_id"]
        meta = file_index.get(oid) if use_hasadna else None
        doc = docs_by_session.get(session_id)

        # Always prefer live Knesset DOC; Hasadna parts only as opt-in gap-fill.
        use_doc = doc is not None
        use_hasadna_parts = (not use_doc) and use_hasadna and meta is not None
        source_label = "parsed_file" if use_doc else "hasadna"
        log.info(
            "  [%d/%d] session oid=%s db_id=%s source=%s",
            i,
            len(candidates),
            oid,
            session_id,
            source_label,
        )

        full_text = None
        parts_rows: list[dict] = []
        errors: list[str] = []
        source = "parsed_file"
        document_id: int | None = None

        if use_doc:
            source = "parsed_file"
            document_id = doc["id"]
            try:
                full_text, parts_rows = parse_protocol_url(doc["file_url"])
            except ProtocolParseError as exc:
                errors.append(str(exc))
                log.warning("    self-parse failed: %s", exc)
            except Exception as exc:
                errors.append(str(exc))
                log.warning("    self-parse error: %s", exc)
            if not full_text and not parts_rows and use_hasadna and meta:
                log.info("    DOC self-parse empty — trying Hasadna parts")
                use_hasadna_parts = True

        if use_hasadna_parts and meta and not full_text and not parts_rows:
            source = "hasadna"
            parts_path = meta.get("parts_parsed_filename")
            text_path = meta.get("text_parsed_filename")
            try:
                if text_path:
                    text_url = (
                        f"{HASADNA_BASE}/committees/meeting_protocols_text/"
                        f"{quote(text_path, safe='/')}"
                    )
                    full_text = http_get_text(text_url, timeout=120)
                if parts_path:
                    parts_url = (
                        f"{HASADNA_BASE}/committees/meeting_protocols_parts/"
                        f"{quote(parts_path, safe='/')}"
                    )
                    parts_text = http_get_text(parts_url, timeout=120)
                    parts_rows = list(csv.DictReader(io.StringIO(parts_text)))
            except Exception as exc:
                errors.append(str(exc))
                log.warning("    Hasadna fetch failed: %s", exc)

        if not full_text and not parts_rows:
            upsert_transcript_row(
                sb,
                session_id=session_id,
                full_text=None,
                parse_status="failed",
                error="; ".join(errors) or "no text/parts available",
                source=source,
                document_id=document_id,
            )
            failed += 1
            time.sleep(0.15)
            continue

        status = "ready" if parts_rows else "partial"
        if errors and (full_text or parts_rows):
            status = "partial"

        transcript_id = upsert_transcript_row(
            sb,
            session_id=session_id,
            full_text=full_text,
            parse_status=status,
            error="; ".join(errors) if errors else None,
            source=source,
            document_id=document_id,
        )

        if parts_rows:
            n, att_stats = replace_transcript_parts(
                sb,
                transcript_id=transcript_id,
                session_id=session_id,
                parts=parts_rows,
                name_index=name_index,
            )
            parts_written += n
            attendance_matched += att_stats.get("matched", 0)
            log.info(
                "    → %d parts (%s, %s); attendance matched %d/%d",
                n,
                status,
                source,
                att_stats.get("matched", 0),
                att_stats.get("names", 0),
            )
        else:
            log.info("    → text only (%s, %s)", status, source)

        if source == "hasadna":
            from_hasadna += 1
        else:
            from_self_parse += 1
        ok += 1
        time.sleep(0.15)

    return {
        "table": "knesset_committee_session_transcripts",
        "upserted": ok + failed,
        "inserted": ok,
        "updated": 0,
        "skipped": skipped,
        "failed": failed,
        "parts_written": parts_written,
        "attendance_matched": attendance_matched,
        "candidates": len(candidates),
        "from_hasadna": from_hasadna,
        "from_self_parse": from_self_parse,
    }

# ── Sync: agenda items (סעיפי סדר יום) ───────────────────────────────────────

def sync_session_items(
    sb: Client,
    knesset_num: int,
    *,
    full_reason: str | None,
    watermark: datetime | None,
    on_checkpoint,
) -> dict:
    """Upsert KNS_CmtSessionItem rows for the current Knesset's sessions.

    Sessions come from OData `KnessetNum eq <current>`. Items for any other
    term are not requested. An item whose session is not in the database is
    logged and skipped, and the watermark stays put so the next run retries it.
    """
    since = plan_item_fetch(watermark, full_reason=full_reason)
    if since is None:
        reason = full_reason or "no-watermark"
        mode = "full"
    else:
        reason = "watermark"
        mode = "incremental"
    log.info(
        "── syncing knesset_committee_session_items (Knesset %d, %s, %s) ──",
        knesset_num,
        mode,
        reason,
    )
    session_ids, session_source = knesset_committee_session_ids(knesset_num)
    session_by_oid: dict[int, int] = {}
    for row in load_sessions_for_knesset(sb, knesset_num):
        oid = row.get("knesset_session_id")
        internal = row.get("id")
        if oid is None or internal is None:
            continue
        session_by_oid[int(oid)] = int(internal)

    raw, item_source = collect_cmt_session_items(session_ids, since=since)
    type_names, status_names = lookup_item_names()
    prepared, invalid, missing_oids, missing_items = prepare_item_rows(
        raw, session_by_oid, type_names, status_names
    )
    existing_ids = set(
        load_id_map(
            sb,
            "knesset_committee_session_items",
            "knesset_cmt_session_item_id",
        )
    )
    new_names = [
        row["name"]
        for row in prepared
        if row.get("name") and row["knesset_cmt_session_item_id"] not in existing_ids
    ]
    totals = {
        "table": "knesset_committee_session_items",
        "upserted": 0,
        "inserted": 0,
        "updated": 0,
        "skipped": 0,
    }
    if prepared:
        stats = upsert(
            sb,
            "knesset_committee_session_items",
            prepared,
            "knesset_cmt_session_item_id",
        )
        for key in ("upserted", "inserted", "updated", "skipped"):
            totals[key] = int(stats.get(key) or 0)
    totals["invalid"] = invalid
    totals["missing_sessions"] = len(missing_oids)
    totals["missing_items"] = missing_items
    totals["fetched"] = len(raw)
    totals["mode"] = mode
    totals["reason"] = reason
    totals["source"] = item_source
    totals["session_source"] = session_source
    totals["sample_names"] = new_names[:8]
    unmapped = unmapped_type_ids(prepared)
    if unmapped:
        totals["unmapped_item_type_ids"] = unmapped
        log.info("  agenda item types with no KNS_ItemType name: %s", unmapped)
    if missing_oids:
        preview = ", ".join(str(item) for item in missing_oids[:20])
        extra = "" if len(missing_oids) <= 20 else f" (+{len(missing_oids) - 20} more)"
        log.warning(
            "  %d agenda item(s) skipped across %d session(s) not in the DB "
            "(%s%s); watermark left in place so they are retried",
            missing_items,
            len(missing_oids),
            preview,
            extra,
        )

    hold = bool(missing_oids) or session_source != "odata"
    if not session_ids:
        log.warning(
            "  OData returned no committee sessions for Knesset %d; "
            "agenda watermark left in place",
            knesset_num,
        )
        hold = True
    elif item_source != "odata":
        log.warning(
            "  agenda items came from %s; watermark left in place",
            item_source,
        )
        hold = True
    if session_source != "odata":
        log.warning(
            "  committee session ids came from %s; agenda watermark left in place",
            session_source,
        )

    if not hold:
        nxt = watermark_after_fetch(watermark, raw, source=item_source)
        if nxt is not None and nxt != watermark and on_checkpoint is not None:
            on_checkpoint(nxt)
            totals["watermark"] = format_watermark(nxt)
        elif watermark is not None:
            totals["watermark"] = format_watermark(watermark)
    elif watermark is not None:
        totals["watermark"] = format_watermark(watermark)
    log.info(
        "  prepared %d agenda items (%d skipped — session not in DB; "
        "%d invalid; %d raw, source=%s)",
        len(prepared),
        missing_items,
        invalid,
        len(raw),
        item_source,
    )
    return totals


# ── Orchestration ─────────────────────────────────────────────────────────────

TABLE_CHOICES = (
    "committees",
    "memberships",
    "sessions",
    "documents",
    "transcripts",
    "attendance",
    "session-items",
    "all",
)


def run(
    *,
    knesset_num: int,
    table: str,
    transcripts_mode: str,
    transcripts_limit: int | None,
    skip_transcripts: bool,
    committee: str | None = None,
    session_date: str | None = None,
    session_oid: int | None = None,
    odata_doc_session_cap: int = DEFAULT_ODATA_DOC_SESSION_CAP,
    use_hasadna: bool = False,
    align_current_committees: bool = False,
    backfill: bool = False,
    agenda_full: bool = False,
    sync_agenda_items: bool = False,
) -> dict:
    sb = get_supabase()
    started = datetime.now(timezone.utc)
    summary: dict = {
        "knesset_num": knesset_num,
        "use_hasadna": use_hasadna,
        "backfill": backfill,
        "agenda_full": agenda_full,
        "steps": {},
    }
    targeted = committee is not None and session_date is not None

    if targeted and table == "all":
        # Fast path: refresh sitting metadata, then fetch that transcript only.
        want = {"sessions", "documents", "transcripts"}
    elif table == "all":
        want = set(TABLE_CHOICES) - {"all"}
    else:
        want = {table}

    if skip_transcripts:
        want.discard("transcripts")
        transcripts_mode = "none"

    # OData has no CommitteeID for K20–25; seat rosters only via Hasadna.
    if "memberships" in want and not use_hasadna:
        if table == "memberships":
            raise RuntimeError(
                "Committee memberships require --use-hasadna "
                "(Knesset OData CommitteeID is empty for current knessets). "
                "Existing roster rows in Supabase are left unchanged."
            )
        log.info(
            "── skipping memberships (default Knesset-only path; "
            "pass --use-hasadna to refresh from Hasadna CSVs) ──"
        )
        summary["steps"]["memberships"] = {
            "table": "knesset_committee_memberships",
            "skipped": True,
            "reason": "hasadna_disabled",
        }
        want.discard("memberships")

    target_session_ids: list[int] | None = None

    try:
        if "committees" in want:
            summary["steps"]["committees"] = sync_committees(sb, knesset_num)
            if align_current_committees:
                knesset_id = load_id_map(sb, "knessets", "knesset_number").get(knesset_num)
                if knesset_id is not None:
                    summary["steps"]["demote_other_committees"] = {
                        "cleared": demote_other_knesset_committees(sb, knesset_id),
                    }
        if "memberships" in want:
            summary["steps"]["memberships"] = sync_memberships(sb, knesset_num)
        if "sessions" in want:
            watermark = None if backfill else read_committee_session_watermark(sb)
            if watermark is not None:
                log.info(
                    "  committee session watermark %s",
                    watermark.strftime("%Y-%m-%dT%H:%M:%S+00:00"),
                )

            def checkpoint(stamp: datetime) -> None:
                write_committee_session_watermark(sb, stamp)

            summary["steps"]["sessions"] = sync_sessions(
                sb,
                knesset_num,
                backfill=backfill,
                watermark=watermark,
                on_checkpoint=checkpoint,
            )
        if "documents" in want:
            summary["steps"]["documents"] = sync_documents(
                sb,
                knesset_num,
                odata_session_cap=odata_doc_session_cap,
                use_hasadna=use_hasadna,
            )

        if targeted:
            committee_row, session_rows = resolve_target_session_ids(
                sb,
                knesset_num=knesset_num,
                committee_arg=committee,
                date_str=session_date,
                session_oid=session_oid,
            )
            target_session_ids = [r["id"] for r in session_rows]
            summary["target"] = {
                "committee_id": committee_row["id"],
                "knesset_committee_id": committee_row["knesset_committee_id"],
                "committee_name": committee_row["name"],
                "date": session_date,
                "session_ids": target_session_ids,
                "knesset_session_ids": [
                    r["knesset_session_id"] for r in session_rows
                ],
            }

        if "transcripts" in want:
            summary["steps"]["transcripts"] = sync_transcripts(
                sb,
                knesset_num,
                mode=transcripts_mode,
                limit=transcripts_limit,
                session_ids=target_session_ids,
                use_hasadna=use_hasadna,
            )
        if "attendance" in want:
            current_session_ids = {
                int(row["id"])
                for row in load_sessions_for_knesset(sb, knesset_num)
                if row.get("id") is not None
            }
            summary["steps"]["attendance"] = sync_attendance_from_existing_parts(
                sb,
                only_session_ids=current_session_ids,
                skip_existing=True,
            )
        if "session-items" in want:
            if not sync_agenda_items:
                if table == "session-items":
                    raise RuntimeError(
                        "Committee agenda items are synced for the current "
                        "Knesset only."
                    )
                log.info(
                    "── skipping committee agenda items (not the current Knesset) ──"
                )
                summary["steps"]["session_items"] = {
                    "table": "knesset_committee_session_items",
                    "skipped": True,
                    "reason": "not_current_knesset",
                }
            else:
                item_full_reason = agenda_full_reason(
                    force_full=agenda_full,
                    backfill=backfill,
                )
                item_watermark = read_committee_watermark(sb, ITEM_RESOURCE)
                if item_watermark is not None and item_full_reason is None:
                    log.info(
                        "  committee agenda watermark %s",
                        format_watermark(item_watermark),
                    )

                def checkpoint_items(stamp: datetime) -> None:
                    write_committee_watermark(
                        sb,
                        ITEM_RESOURCE,
                        stamp,
                        message="committee agenda item LastUpdatedDate checkpoint",
                    )

                summary["steps"]["session_items"] = sync_session_items(
                    sb,
                    knesset_num,
                    full_reason=item_full_reason,
                    watermark=item_watermark,
                    on_checkpoint=checkpoint_items,
                )

        finished = datetime.now(timezone.utc)
        session_step = (summary.get("steps") or {}).get("sessions") or {}
        item_step = (summary.get("steps") or {}).get("session_items") or {}
        marks: dict[str, str] = {}
        if session_step.get("watermark"):
            marks["committee_session"] = session_step["watermark"]
        if item_step.get("watermark"):
            marks[ITEM_RESOURCE] = item_step["watermark"]
        if marks:
            summary["odata_watermarks"] = marks
        run_id = record_pipeline_run(
            sb,
            pipeline="knesset-committees",
            action="sync",
            status="success",
            message=(
                f"Knesset {knesset_num} committees targeted sync complete"
                if targeted
                else f"Knesset {knesset_num} committees sync complete"
            ),
            summary=summary,
            source=os.environ.get("PIPELINE_RUN_SOURCE", "cli"),
            started_at=started,
            finished_at=finished,
        )
        site_update = emit_committees_run_update(
            sb,
            summary=summary,
            knesset_num=knesset_num,
            pipeline_run_id=run_id,
            started_at=started,
        )
        if site_update:
            log.info(
                "site_updates: committees headline — %s",
                site_update.get("headline"),
            )
            summary["site_update"] = {
                "id": site_update.get("id"),
                "headline": site_update.get("headline"),
                "href": site_update.get("href"),
            }
        else:
            log.info(
                "site_updates: skipped — no new committees/sessions/transcripts/"
                "agenda items (or OPENAI_API_KEY missing)"
            )
        log.info("── done ──")
        return summary
    except Exception as exc:
        finished = datetime.now(timezone.utc)
        record_pipeline_run(
            sb,
            pipeline="knesset-committees",
            action="sync",
            status="error",
            message=f"Knesset {knesset_num} committees sync failed",
            error=str(exc),
            summary=summary,
            source=os.environ.get("PIPELINE_RUN_SOURCE", "cli"),
            started_at=started,
            finished_at=finished,
        )
        raise


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Sync Knesset committee data into Supabase"
    )
    parser.add_argument(
        "--backfill",
        action="store_true",
        help=(
            "Ignore the session LastUpdatedDate checkpoint and read every "
            "session for the selected Knesset. Protocols already stored are "
            "still not downloaded again. Required to pass a non-current --knesset. "
            "Also re-reads every current-Knesset agenda item."
        ),
    )
    parser.add_argument(
        "--full",
        action="store_true",
        help=(
            "Re-read every current-Knesset committee agenda item, ignoring its "
            "LastUpdatedDate watermark. Fridays in Asia/Jerusalem do this too. "
            "Does not change the committee-session checkpoint; use --backfill "
            "for that."
        ),
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help=(
            "Read current-Knesset committee agenda items from OData and print "
            "counts. Does not connect to the database or write anything."
        ),
    )
    parser.add_argument(
        "--knesset",
        type=int,
        default=None,
        help=(
            "Knesset number to sync. Omit to use OData IsCurrent, "
            "then knessets.is_active. A number other than the current "
            "Knesset requires --backfill."
        ),
    )
    parser.add_argument(
        "--table",
        choices=TABLE_CHOICES,
        default="all",
        help="Sync only one stage (default all)",
    )
    parser.add_argument(
        "--skip-transcripts",
        action="store_true",
        help="Skip transcript/parts download and self-parse",
    )
    parser.add_argument(
        "--use-hasadna",
        action="store_true",
        help=(
            "Opt into stale Hasadna dumps for memberships / document CSVs / "
            "pre-parsed parts. Default is Knesset OData + DOC self-parse only."
        ),
    )
    parser.add_argument(
        "--transcripts-mode",
        choices=("missing", "all", "none"),
        default="missing",
        help="missing=only sessions without ready transcript (default)",
    )
    parser.add_argument(
        "--transcripts-limit",
        type=int,
        default=200,
        help="Max sessions to fetch transcripts for this run (default 200; use 0 for no limit)",
    )
    parser.add_argument(
        "--committee",
        type=str,
        default=None,
        help=(
            "Target one sitting: committee Hebrew name (exact or unique substring) "
            "or knesset_committee_id. Requires --date."
        ),
    )
    parser.add_argument(
        "--date",
        dest="session_date",
        type=str,
        default=None,
        metavar="YYYY-MM-DD",
        help="Target sitting calendar day in Asia/Jerusalem. Requires --committee.",
    )
    parser.add_argument(
        "--session-oid",
        type=int,
        default=None,
        help=(
            "Optional: fetch only this Knesset CommitteeSessionID. "
            "Without it, all sittings for --committee on --date are fetched."
        ),
    )
    parser.add_argument(
        "--odata-doc-session-cap",
        type=int,
        default=DEFAULT_ODATA_DOC_SESSION_CAP,
        help=(
            "Max newest sessions missing a protocol DOC to query via OData "
            f"(default {DEFAULT_ODATA_DOC_SESSION_CAP}; 0 disables). "
            "Never full-scans DocumentCommitteeSession."
        ),
    )
    args = parser.parse_args()

    has_committee = args.committee is not None
    has_date = args.session_date is not None
    if has_committee != has_date:
        parser.error("--committee and --date must be used together")
    if args.session_oid is not None and not (has_committee and has_date):
        parser.error("--session-oid requires --committee and --date")
    if has_date:
        try:
            date.fromisoformat(args.session_date)
        except ValueError:
            parser.error("--date must be YYYY-MM-DD")

    limit = args.transcripts_limit
    if limit == 0:
        limit = None

    if args.dry_run:
        try:
            odata_current = odata_current_knesset_number()
        except Exception as exc:
            log.error("OData current-Knesset lookup failed: %s", exc)
            sys.exit(1)
        knesset_num = args.knesset if args.knesset is not None else odata_current
        if knesset_num is None:
            log.error("Could not resolve the current Knesset from OData IsCurrent")
            sys.exit(1)
        if odata_current is not None and knesset_num != odata_current:
            log.error(
                "Agenda items are read for the current Knesset only (%s).",
                odata_current,
            )
            sys.exit(2)
        preview = preview_knesset_agenda_items(knesset_num)
        log.info(
            "dry-run Knesset %s agenda items: %s items across %s sessions "
            "(no database writes)",
            knesset_num,
            preview.get("item_count"),
            preview.get("session_count"),
        )
        print(json.dumps(preview, ensure_ascii=False, indent=2))
        return

    lookup = get_supabase()
    current = resolve_current_knesset_number(lookup)
    if args.knesset is None:
        if current is None:
            log.error(
                "Could not resolve the current Knesset from OData IsCurrent "
                "or knessets.is_active"
            )
            sys.exit(1)
        knesset_num = current
    else:
        knesset_num = args.knesset
        if current is not None and knesset_num != current and not args.backfill:
            log.error(
                "Refusing Knesset %s while the current Knesset is %s. "
                "The scheduled run only syncs the current term. "
                "Pass --backfill to fill an older term.",
                knesset_num,
                current,
            )
            sys.exit(2)
        if current is not None and knesset_num != current:
            log.warning(
                "Backfill committees for Knesset %s (current is %s)",
                knesset_num,
                current,
            )

    try:
        run(
            knesset_num=knesset_num,
            table=args.table,
            transcripts_mode=args.transcripts_mode,
            transcripts_limit=limit,
            skip_transcripts=args.skip_transcripts,
            committee=args.committee,
            session_date=args.session_date,
            session_oid=args.session_oid,
            odata_doc_session_cap=max(0, args.odata_doc_session_cap),
            use_hasadna=args.use_hasadna,
            align_current_committees=current is not None and knesset_num == current,
            backfill=args.backfill,
            agenda_full=args.full,
            sync_agenda_items=current is not None and knesset_num == current,
        )
    except RuntimeError as exc:
        log.error("%s", exc)
        sys.exit(1)


if __name__ == "__main__":
    main()
