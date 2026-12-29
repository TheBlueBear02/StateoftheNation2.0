#!/usr/bin/env python3
"""
run_knesset_pipeline_api.py — Knesset pipeline API for /knesset/edit UI
========================================================================
Subcommands return JSON on the last stdout line when --json is passed.

Usage:
  python run_knesset_pipeline_api.py status --json
  python run_knesset_pipeline_api.py stage --stage 1 --json
  python run_knesset_pipeline_api.py stage --stage 7 --json
  python run_knesset_pipeline_api.py save-site-update --update-id 12 --headline "כותרת" --json
  python run_knesset_pipeline_api.py faction-preview --json
  python run_knesset_pipeline_api.py faction-apply --json
  python run_knesset_pipeline_api.py images --json
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.parse
from collections import Counter
from datetime import datetime
from pathlib import Path

from dotenv import load_dotenv

import fix_faction_links_all as faction_links
import load_all_knesset_data as sync
from current_knesset import database_active_knesset_number
from knesset_term import knesset_image_folder_candidates
from manual_overrides import (
    PERSON_MANUAL_COLUMN,
    apply_static_mk_image,
    column_ready,
    knesset_member_ids,
)

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from emit_site_updates import (  # noqa: E402
    diff_knesset_positions,
    emit_knesset_run_update,
    snapshot_knesset_positions,
    update_site_update_headline,
)
from record_pipeline_run import record_pipeline_run  # noqa: E402

load_dotenv()

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
IMAGES_PARENT = PROJECT_ROOT / "public" / "images" / "KM Images"
GITHUB_RAW_ROOT = (
    "https://raw.githubusercontent.com/TheBlueBear02/StateoftheNation2.0/main"
)


def resolve_knesset_image_dir(knesset_number: int) -> Path | None:
    for folder_name in knesset_image_folder_candidates(knesset_number):
        candidate = IMAGES_PARENT / folder_name
        if candidate.is_dir():
            return candidate
    return None


def github_image_base(folder_name: str) -> str:
    prefix = urllib.parse.quote("public/images/KM Images")
    return f"{GITHUB_RAW_ROOT}/{prefix}/{urllib.parse.quote(folder_name)}"

STAGE_LABELS: dict[int, str] = {
    1: "כנסות",
    2: "אנשים",
    3: "סיעות",
    4: "משרדים",
    5: "ממשלות",
    6: "חברויות ומינויים",
    7: "יצירת עדכון",
}

TABLE_NAMES = [
    "knessets",
    "people",
    "knesset_factions",
    "offices",
    "governments",
    "knesset_memberships",
    "minister_appointments",
]

PREVIEW_ITEM_LIMIT = 50
LAST_RUN_FILE = Path(__file__).resolve().parent / "pipeline_last_run.json"
PENDING_SITE_UPDATE_FILE = (
    Path(__file__).resolve().parent / "pending_site_update.json"
)


def read_pending_site_update() -> list[dict]:
    if not PENDING_SITE_UPDATE_FILE.is_file():
        return []
    try:
        data = json.loads(PENDING_SITE_UPDATE_FILE.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError):
        return []
    if isinstance(data, dict):
        changes = data.get("changes")
        return changes if isinstance(changes, list) else []
    return []


def write_pending_site_update(changes: list[dict]) -> None:
    payload = {
        "captured_at": datetime.now().isoformat(timespec="seconds"),
        "changes": changes,
    }
    PENDING_SITE_UPDATE_FILE.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )


def read_last_run() -> dict | None:
    if not LAST_RUN_FILE.is_file():
        return None
    try:
        with open(LAST_RUN_FILE, encoding="utf-8") as handle:
            data = json.load(handle)
        if isinstance(data, dict) and data.get("lastRunAt"):
            return data
    except (json.JSONDecodeError, OSError):
        return None
    return None


def record_last_run(
    action: str,
    stage: int | None = None,
    summary: dict | None = None,
) -> str:
    last_run_at = datetime.now().isoformat(timespec="seconds")
    payload: dict = {
        "lastRunAt": last_run_at,
        "action": action,
    }
    if stage is not None:
        payload["stage"] = stage
    if summary is not None:
        payload["summary"] = summary

    with open(LAST_RUN_FILE, "w", encoding="utf-8") as handle:
        json.dump(payload, handle, ensure_ascii=False, indent=2)

    return last_run_at


def empty_totals() -> dict:
    return {"upserted": 0, "inserted": 0, "updated": 0}


def totals_from_entries(entries: list[dict]) -> dict:
    totals = empty_totals()
    for entry in entries:
        totals["upserted"] += int(entry.get("upserted", 0))
        totals["inserted"] += int(entry.get("inserted", 0))
        totals["updated"] += int(entry.get("updated", 0))
    return totals


def make_stage_summary(
    stage: int,
    label: str,
    entries: list[dict],
    *,
    note: str | None = None,
) -> dict:
    stage_summary = {
        "stage": stage,
        "label": label,
        "entries": entries,
        "upserted": sum(int(entry.get("upserted", 0)) for entry in entries),
        "inserted": sum(int(entry.get("inserted", 0)) for entry in entries),
        "updated": sum(int(entry.get("updated", 0)) for entry in entries),
    }
    if note:
        stage_summary["note"] = note
    return stage_summary


def make_run_summary(stages: list[dict]) -> dict:
    totals = empty_totals()
    for stage_summary in stages:
        totals["upserted"] += int(stage_summary.get("upserted", 0))
        totals["inserted"] += int(stage_summary.get("inserted", 0))
        totals["updated"] += int(stage_summary.get("updated", 0))
    return {"stages": stages, "totals": totals}


def merge_run_summaries(summaries: list[dict]) -> dict:
    stages: list[dict] = []
    for summary in summaries:
        stages.extend(summary.get("stages", []))
    return make_run_summary(stages)


def emit(result: dict, as_json: bool) -> None:
    if as_json:
        print(json.dumps(result, ensure_ascii=False))
    else:
        print(result)


def fail(message: str, as_json: bool, code: int = 1) -> None:
    emit({"ok": False, "error": message}, as_json)
    sys.exit(code)


def count_table_rows(sb, table: str) -> int:
    total = 0
    page_size = 1000
    offset = 0
    while True:
        rows = (
            sb.table(table)
            .select("id")
            .range(offset, offset + page_size - 1)
            .execute()
            .data
        )
        if not rows:
            break
        total += len(rows)
        if len(rows) < page_size:
            break
        offset += page_size
    return total


def count_memberships_missing_faction(sb) -> int:
    total = 0
    page_size = 1000
    offset = 0
    while True:
        rows = (
            sb.table("knesset_memberships")
            .select("id")
            .is_("faction_id", "null")
            .range(offset, offset + page_size - 1)
            .execute()
            .data
        )
        if not rows:
            break
        total += len(rows)
        if len(rows) < page_size:
            break
        offset += page_size
    return total


def cmd_status(sb, as_json: bool) -> None:
    tables: dict[str, int] = {}
    for table in TABLE_NAMES:
        tables[table] = count_table_rows(sb, table)

    memberships_missing_faction = count_memberships_missing_faction(sb)
    last_run = read_last_run()

    emit(
        {
            "ok": True,
            "tables": tables,
            "membershipsMissingFaction": memberships_missing_faction,
            "lastPipelineRunAt": last_run.get("lastRunAt") if last_run else None,
            "lastPipelineAction": last_run.get("action") if last_run else None,
            "lastPipelineStage": last_run.get("stage") if last_run else None,
            "lastRunSummary": last_run.get("summary") if last_run else None,
        },
        as_json,
    )


def run_stage(sb, stage: int) -> tuple[str, str, dict, dict | None]:
    site_update: dict | None = None

    if stage == 1:
        _, stats = sync.sync_knessets(sb)
        summary = make_run_summary(
            [make_stage_summary(stage, STAGE_LABELS[stage], [stats])]
        )
        return STAGE_LABELS[stage], "סנכרון כנסות הושלם", summary, None

    if stage == 2:
        _, stats = sync.sync_people(sb)
        summary = make_run_summary(
            [make_stage_summary(stage, STAGE_LABELS[stage], [stats])]
        )
        return STAGE_LABELS[stage], "סנכרון אנשים הושלם", summary, None

    knesset_map = sync.load_id_map(sb, "knessets", "knesset_number")
    people_map = sync.load_id_map(sb, "people", "knesset_person_id")
    faction_map = sync.load_id_map(sb, "knesset_factions", "knesset_faction_id")
    office_map = sync.load_id_map(sb, "offices", "knesset_category_id")

    if stage == 3:
        _, stats = sync.sync_factions(sb, knesset_map)
        summary = make_run_summary(
            [make_stage_summary(stage, STAGE_LABELS[stage], [stats])]
        )
        return STAGE_LABELS[stage], "סנכרון סיעות הושלם", summary, None

    if stage == 4:
        _, stats = sync.sync_offices(sb)
        summary = make_run_summary(
            [make_stage_summary(stage, STAGE_LABELS[stage], [stats])]
        )
        return STAGE_LABELS[stage], "סנכרון משרדים הושלם", summary, None

    if stage == 5:
        positions = sync.fetch_odata("KNS_PersonToPosition")
        _gov_map, stats = sync.sync_governments(sb, positions, knesset_map)
        summary = make_run_summary(
            [make_stage_summary(stage, STAGE_LABELS[stage], [stats])]
        )
        return STAGE_LABELS[stage], "סנכרון ממשלות הושלם", summary, None

    if stage == 6:
        fetch_meta: dict = {}
        positions = sync.fetch_odata("KNS_PersonToPosition", fetch_meta=fetch_meta)
        gov_map, gov_stats = sync.sync_governments(sb, positions, knesset_map)
        before = snapshot_knesset_positions(sb)
        position_stats = sync.sync_positions(
            sb,
            people_map,
            knesset_map,
            faction_map,
            gov_map,
            office_map,
            positions,
            complete_feed=(fetch_meta.get("source") or "odata") == "odata",
        )
        after = snapshot_knesset_positions(sb)
        changes = diff_knesset_positions(before, after)
        write_pending_site_update(changes)
        entries = [
            gov_stats,
            position_stats["knesset_memberships"],
            position_stats["knesset_memberships_faction_id"],
            position_stats["minister_appointments"],
        ]
        summary = make_run_summary(
            [make_stage_summary(stage, STAGE_LABELS[stage], entries)]
        )
        note = (
            f"{len(changes)} שינויים ממתינים לעדכון דף הבית"
            if changes
            else "אין שינויי חברויות/מינויים לעדכון דף הבית"
        )
        summary["stages"][0]["note"] = note
        return STAGE_LABELS[stage], "סנכרון חברויות ומינויים הושלם", summary, None

    if stage == 7:
        changes = read_pending_site_update()
        site_update = (
            emit_knesset_run_update(sb, changes=changes) if changes else None
        )
        wrote = 1 if site_update else 0
        if site_update:
            message = f"נוצר עדכון לדף הבית: {site_update.get('headline')}"
            note = message
        elif not changes:
            message = (
                "אין שינויי חברויות/מינויים ממתינים — הריצו שלב 6 תחילה"
            )
            note = message
        else:
            message = "יצירת הכותרת נכשלה — לא נשמר עדכון"
            note = message
        summary = make_run_summary(
            [
                make_stage_summary(
                    stage,
                    STAGE_LABELS[stage],
                    [
                        {
                            "table": "site_updates",
                            "upserted": wrote,
                            "inserted": wrote,
                            "updated": 0,
                        }
                    ],
                    note=note,
                )
            ]
        )
        return STAGE_LABELS[stage], message, summary, site_update

    raise ValueError(f"Invalid stage: {stage}")


def cmd_stage(sb, stage: int, as_json: bool) -> None:
    if stage < 1 or stage > 7:
        fail("מספר שלב לא תקין (1–7)", as_json)

    start = time.time()
    started_at = datetime.now()
    try:
        label, message, summary, site_update = run_stage(sb, stage)
    except Exception as exc:
        record_pipeline_run(
            sb,
            pipeline="knesset",
            action=f"stage-{stage}",
            status="error",
            message=f"Stage {stage} failed",
            error=str(exc),
            source="ui",
            started_at=started_at,
        )
        fail(str(exc), as_json)

    elapsed_seconds = int(time.time() - start)
    last_run_at = record_last_run("stage", stage, summary)
    record_pipeline_run(
        sb,
        pipeline="knesset",
        action=f"stage-{stage}",
        status="success",
        message=message,
        summary=summary,
        source="ui",
        started_at=started_at,
    )
    payload: dict = {
        "ok": True,
        "stage": stage,
        "label": label,
        "elapsedSeconds": elapsed_seconds,
        "message": message,
        "lastPipelineRunAt": last_run_at,
        "summary": summary,
    }
    if site_update is not None:
        payload["siteUpdate"] = site_update
    emit(payload, as_json)


def cmd_save_site_update(sb, update_id: int, headline: str, as_json: bool) -> None:
    if update_id < 1:
        fail("מזהה עדכון לא תקין", as_json)
    text = (headline or "").strip()
    if not text:
        fail("חסרה כותרת", as_json)
    saved = update_site_update_headline(sb, update_id=update_id, headline=text)
    if not saved:
        fail("שמירת הכותרת נכשלה", as_json)
    emit(
        {
            "ok": True,
            "message": "הכותרת נשמרה",
            "siteUpdate": saved,
        },
        as_json,
    )


def cmd_sync_full(sb, as_json: bool) -> None:
    start = time.time()
    started_at = datetime.now()
    stage_summaries: list[dict] = []
    site_update: dict | None = None

    try:
        for stage in range(1, 8):
            _, _, summary, stage_site_update = run_stage(sb, stage)
            stage_summaries.extend(summary.get("stages", []))
            if stage_site_update is not None:
                site_update = stage_site_update
    except Exception as exc:
        record_pipeline_run(
            sb,
            pipeline="knesset",
            action="sync-full",
            status="error",
            message="סנכרון מלא נכשל",
            error=str(exc),
            source="ui",
            started_at=started_at,
        )
        fail(str(exc), as_json)

    summary = make_run_summary(stage_summaries)
    elapsed_seconds = int(time.time() - start)
    last_run_at = record_last_run("sync-full", None, summary)
    record_pipeline_run(
        sb,
        pipeline="knesset",
        action="sync-full",
        status="success",
        message="סנכרון מלא הושלם",
        summary=summary,
        source="ui",
        started_at=started_at,
    )
    payload: dict = {
        "ok": True,
        "elapsedSeconds": elapsed_seconds,
        "message": "סנכרון מלא הושלם",
        "lastPipelineRunAt": last_run_at,
        "summary": summary,
    }
    if site_update is not None:
        payload["siteUpdate"] = site_update
    emit(payload, as_json)


def load_faction_plan(sb) -> tuple[list[faction_links.PlannedUpdate], Counter[str]]:
    source_factions = faction_links.load_source_factions()
    people = faction_links.fetch_all(sb, "people", "id,knesset_person_id,full_name")
    knessets = faction_links.fetch_all(
        sb,
        "knessets",
        "id,knesset_number,start_date,end_date,is_active",
    )
    factions = faction_links.fetch_all(
        sb,
        "knesset_factions",
        "id,knesset_faction_id,knesset_id,name,short_name",
    )
    membership_columns = "id,knesset_id,person_id,faction_id,start_date,end_date"
    if column_ready(sb, "knesset_memberships", "faction_id_manual"):
        membership_columns += ",faction_id_manual"
    memberships = faction_links.fetch_all(
        sb,
        "knesset_memberships",
        membership_columns,
    )
    return faction_links.plan_updates(
        people,
        knessets,
        factions,
        memberships,
        source_factions,
    )


def planned_update_to_dict(update: faction_links.PlannedUpdate) -> dict:
    return {
        "membershipId": update.membership_id,
        "knessetNumber": update.knesset_number,
        "personName": update.person_name,
        "currentFactionId": update.current_faction_id,
        "targetFactionId": update.target_faction_id,
        "factionName": update.faction_name,
        "referenceDate": update.reference_date,
    }


def cmd_faction_preview(sb, as_json: bool) -> None:
    try:
        planned_updates, _skipped = load_faction_plan(sb)
    except Exception as exc:
        fail(str(exc), as_json)

    by_knesset: dict[int, int] = {}
    for update in planned_updates:
        by_knesset[update.knesset_number] = by_knesset.get(update.knesset_number, 0) + 1

    emit(
        {
            "ok": True,
            "count": len(planned_updates),
            "byKnesset": by_knesset,
            "items": [
                planned_update_to_dict(update)
                for update in planned_updates[:PREVIEW_ITEM_LIMIT]
            ],
        },
        as_json,
    )


def cmd_faction_apply(sb, as_json: bool) -> None:
    try:
        planned_updates, _skipped = load_faction_plan(sb)
    except Exception as exc:
        fail(str(exc), as_json)

    if not planned_updates:
        summary = make_run_summary(
            [
                {
                    "label": "קישורי סיעות",
                    "entries": [
                        {
                            "table": "knesset_memberships.faction_id",
                            "upserted": 0,
                            "inserted": 0,
                            "updated": 0,
                        }
                    ],
                    "upserted": 0,
                    "inserted": 0,
                    "updated": 0,
                }
            ]
        )
        last_run_at = record_last_run("faction-apply", summary=summary)
        emit(
            {"ok": True, "applied": 0, "lastPipelineRunAt": last_run_at, "summary": summary},
            as_json,
        )
        return

    try:
        applied = faction_links.apply_updates(sb, planned_updates, limit=None)
    except Exception as exc:
        fail(str(exc), as_json)

    summary = make_run_summary(
        [
            {
                "label": "קישורי סיעות",
                "entries": [
                    {
                        "table": "knesset_memberships.faction_id",
                        "upserted": applied,
                        "inserted": 0,
                        "updated": applied,
                    }
                ],
                "upserted": applied,
                "inserted": 0,
                "updated": applied,
            }
        ]
    )
    last_run_at = record_last_run("faction-apply", summary=summary)
    emit(
        {
            "ok": True,
            "applied": applied,
            "lastPipelineRunAt": last_run_at,
            "summary": summary,
        },
        as_json,
    )


def cmd_images(sb, as_json: bool) -> None:
    knesset_number = database_active_knesset_number(sb)
    if knesset_number is None:
        fail("לא נמצאה כנסת פעילה — לא ניתן לבחור תיקיית תמונות", as_json)
    assert knesset_number is not None
    images_root = resolve_knesset_image_dir(knesset_number)
    if images_root is None:
        expected = ", ".join(knesset_image_folder_candidates(knesset_number))
        fail(
            f"תיקיית תמונות לא נמצאה עבור הכנסת ה-{knesset_number} ({expected})",
            as_json,
        )
    assert images_root is not None
    github_base = github_image_base(images_root.name)

    matched: list[str] = []
    unmatched: list[str] = []
    manual_images = column_ready(sb, "people", PERSON_MANUAL_COLUMN)

    try:
        member_ids = knesset_member_ids(sb, knesset_number)
        for party_folder in os.listdir(images_root):
            party_path = images_root / party_folder
            if not party_path.is_dir():
                continue

            for filename in os.listdir(party_path):
                if not filename.endswith(".jpeg"):
                    continue

                full_name = filename.replace(".jpeg", "")
                encoded_party = urllib.parse.quote(party_folder)
                encoded_name = urllib.parse.quote(filename)
                image_url = f"{github_base}/{encoded_party}/{encoded_name}"

                if apply_static_mk_image(
                    sb,
                    full_name,
                    image_url,
                    manual_column_ready=manual_images,
                    member_ids=member_ids,
                ):
                    matched.append(full_name)
                else:
                    unmatched.append(full_name)
    except Exception as exc:
        fail(str(exc), as_json)

    summary = make_run_summary(
        [
            {
                "label": "תמונות",
                "entries": [
                    {
                        "table": "people.image_url",
                        "upserted": len(matched),
                        "inserted": 0,
                        "updated": len(matched),
                        "unmatched": len(unmatched),
                    }
                ],
                "upserted": len(matched),
                "inserted": 0,
                "updated": len(matched),
            }
        ]
    )
    last_run_at = record_last_run("images", summary=summary)
    emit(
        {
            "ok": True,
            "matched": matched,
            "unmatched": unmatched,
            "matchedCount": len(matched),
            "unmatchedCount": len(unmatched),
            "lastPipelineRunAt": last_run_at,
            "summary": summary,
        },
        as_json,
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Knesset pipeline API")
    parser.add_argument(
        "command",
        choices=[
            "status",
            "stage",
            "sync-full",
            "save-site-update",
            "faction-preview",
            "faction-apply",
            "images",
        ],
    )
    parser.add_argument("--stage", type=int, help="Sync stage number (1–7)")
    parser.add_argument("--update-id", type=int, default=None)
    parser.add_argument("--headline", type=str, default=None)
    parser.add_argument("--json", action="store_true", help="Emit JSON on stdout")
    args = parser.parse_args()

    as_json = args.json

    try:
        sb = sync.get_supabase()
    except Exception as exc:
        fail(str(exc), as_json)

    if args.command == "status":
        cmd_status(sb, as_json)
        return

    if args.command == "stage":
        if args.stage is None:
            fail("חסר --stage", as_json)
        cmd_stage(sb, args.stage, as_json)
        return

    if args.command == "save-site-update":
        if args.update_id is None:
            fail("חסר --update-id", as_json)
        if args.headline is None:
            fail("חסרה --headline", as_json)
        cmd_save_site_update(sb, args.update_id, args.headline, as_json)
        return

    if args.command == "sync-full":
        cmd_sync_full(sb, as_json)
        return

    if args.command == "faction-preview":
        cmd_faction_preview(sb, as_json)
        return

    if args.command == "faction-apply":
        cmd_faction_apply(sb, as_json)
        return

    if args.command == "images":
        cmd_images(sb, as_json)
        return

    fail(f"Unknown command: {args.command}", as_json)


if __name__ == "__main__":
    main()
