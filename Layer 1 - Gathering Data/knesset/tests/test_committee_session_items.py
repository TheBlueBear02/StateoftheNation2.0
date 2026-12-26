"""Agenda-item filters, row mapping, and the Friday / --full plan."""

from __future__ import annotations

import sys
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from committee_session_items import (  # noqa: E402
    agenda_full_reason,
    agenda_item_ids,
    item_odata_filter,
    plan_item_fetch,
    prepare_item_rows,
    session_id_batches,
)
from incremental_sync import OVERLAP_BUFFER  # noqa: E402


class PlanTests(unittest.TestCase):
    def test_flag_backfill_and_missing_watermark_are_full(self) -> None:
        watermark = datetime(2026, 12, 10, 9, 0, 0)
        self.assertIsNone(plan_item_fetch(watermark, full_reason="flag"))
        self.assertIsNone(plan_item_fetch(watermark, full_reason="backfill"))
        self.assertIsNone(plan_item_fetch(None, full_reason=None))
        self.assertEqual(
            agenda_full_reason(force_full=True, backfill=False),
            "flag",
        )
        self.assertEqual(
            agenda_full_reason(force_full=False, backfill=True),
            "backfill",
        )

    def test_friday_in_jerusalem_is_full_and_thursday_is_not(self) -> None:
        watermark = datetime(2026, 12, 10, 9, 0, 0)
        # 16 Dec 2026 is Wednesday. Noon UTC Friday is still Friday in Israel.
        friday = datetime(2026, 12, 18, 12, 0, tzinfo=timezone.utc)
        thursday = datetime(2026, 12, 17, 12, 0, tzinfo=timezone.utc)
        # 22:00 UTC Friday is already Saturday in Israel (IST, UTC+2).
        friday_night_utc = datetime(2026, 12, 18, 22, 0, tzinfo=timezone.utc)
        self.assertEqual(
            agenda_full_reason(force_full=False, backfill=False, now=friday),
            "weekly-friday",
        )
        self.assertIsNone(
            plan_item_fetch(
                watermark,
                full_reason=agenda_full_reason(
                    force_full=False, backfill=False, now=friday
                ),
            )
        )
        self.assertIsNone(
            agenda_full_reason(force_full=False, backfill=False, now=thursday)
        )
        self.assertIsNone(
            agenda_full_reason(
                force_full=False, backfill=False, now=friday_night_utc
            )
        )
        since = plan_item_fetch(watermark, full_reason=None)
        self.assertEqual(since, watermark - OVERLAP_BUFFER)
        self.assertEqual(OVERLAP_BUFFER, timedelta(hours=6))


class FilterTests(unittest.TestCase):
    def test_filter_is_only_the_given_sessions(self) -> None:
        clause = item_odata_filter([2247245, 2246543], None)
        self.assertEqual(
            clause,
            "(CommitteeSessionID eq 2247245 or CommitteeSessionID eq 2246543)",
        )
        self.assertNotIn("LastUpdatedDate", clause)
        self.assertNotIn("KnessetNum", clause)
        self.assertNotIn("25", clause)

    def test_incremental_bounds_the_same_sessions(self) -> None:
        since = datetime(2026, 12, 1, 8, 0, 0)
        clause = item_odata_filter([10], since)
        self.assertEqual(
            clause,
            "(CommitteeSessionID eq 10) and "
            "LastUpdatedDate gt datetime'2026-12-01T08:00:00'",
        )

    def test_batches_keep_first_occurrence_only(self) -> None:
        self.assertEqual(
            session_id_batches([4, 1, 4, 2, 3], size=2),
            [[4, 1], [2, 3]],
        )

    def test_empty_session_list_is_rejected(self) -> None:
        with self.assertRaises(ValueError):
            item_odata_filter([], None)


class PrepareTests(unittest.TestCase):
    def test_maps_ids_names_and_skips_unknown_sessions(self) -> None:
        raw = [
            {
                "CmtSessionItemID": 927485,
                "ItemID": 2245672,
                "CommitteeSessionID": 2247245,
                "Ordinal": 1,
                "StatusID": 104,
                "Name": "  חוק-יסוד: השפיטה  ",
                "ItemTypeID": 2,
                "LastUpdatedDate": "2026-12-15T09:14:56.797",
            },
            {
                "CmtSessionItemID": 927456,
                "ItemID": 2247020,
                "CommitteeSessionID": 999,
                "Ordinal": 3,
                "StatusID": None,
                "Name": "הצבעה",
                "ItemTypeID": 11,
            },
            {
                "CmtSessionItemID": None,
                "ItemID": 1,
                "CommitteeSessionID": 2247245,
                "ItemTypeID": 2,
                "Name": "broken",
            },
            {
                "CmtSessionItemID": 927485,
                "ItemID": 2245672,
                "CommitteeSessionID": 2247245,
                "Ordinal": 2,
                "StatusID": 108,
                "Name": "חוק-יסוד: השפיטה",
                "ItemTypeID": 2,
            },
        ]
        rows, invalid, missing, missing_items = prepare_item_rows(
            raw,
            {2247245: 50},
            {2: "הצעת חוק"},
            {104: "הונחה על שולחן הכנסת לדיון מוקדם", 108: "הכנה לקריאה ראשונה"},
        )
        self.assertEqual(invalid, 1)
        self.assertEqual(missing, [999])
        self.assertEqual(missing_items, 1)
        self.assertEqual(len(rows), 1)
        row = rows[0]
        self.assertEqual(row["knesset_cmt_session_item_id"], 927485)
        self.assertEqual(row["session_id"], 50)
        self.assertEqual(row["knesset_item_id"], 2245672)
        self.assertEqual(row["item_type_id"], 2)
        self.assertEqual(row["item_type_desc"], "הצעת חוק")
        self.assertEqual(row["ordinal"], 2)
        self.assertEqual(row["status_id"], 108)
        self.assertEqual(row["status_desc"], "הכנה לקריאה ראשונה")
        self.assertEqual(row["name"], "חוק-יסוד: השפיטה")
        self.assertNotIn(999, {item["session_id"] for item in rows})

    def test_unmapped_type_keeps_the_id_and_leaves_the_name_empty(self) -> None:
        rows, invalid, missing, missing_items = prepare_item_rows(
            [
                {
                    "CmtSessionItemID": 1,
                    "ItemID": 2,
                    "CommitteeSessionID": 3,
                    "Ordinal": 1,
                    "StatusID": None,
                    "Name": "נושא",
                    "ItemTypeID": 11,
                }
            ],
            {3: 9},
            {2: "הצעת חוק"},
            {},
        )
        self.assertEqual(invalid, 0)
        self.assertEqual(missing, [])
        self.assertEqual(missing_items, 0)
        self.assertEqual(rows[0]["item_type_id"], 11)
        self.assertIsNone(rows[0]["item_type_desc"])
        self.assertIsNone(rows[0]["status_desc"])

    def test_agenda_ids_ignore_other_sessions(self) -> None:
        ids = agenda_item_ids(
            [
                {"CmtSessionItemID": 1, "CommitteeSessionID": 10},
                {"CmtSessionItemID": 2, "CommitteeSessionID": 11},
                {"CmtSessionItemID": 1, "CommitteeSessionID": 10},
            ],
            allowed_session_ids={10},
        )
        self.assertEqual(ids, frozenset({1}))


if __name__ == "__main__":
    unittest.main()
