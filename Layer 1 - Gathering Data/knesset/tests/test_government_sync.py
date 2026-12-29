"""Government, office, and appointment plans from official OData rows."""

from __future__ import annotations

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from government_sync import (  # noqa: E402
    GovernmentExisting,
    aggregate_governments,
    appointment_payload,
    current_government_numbers,
    plan_appointment_sync,
    plan_government_sync,
    plan_office_writes,
    prepare_office_writes,
    position_types_compatible,
    select_current_government_number,
)


def _position(**overrides: object) -> dict:
    row = {
        "PersonToPositionID": 1,
        "GovernmentNum": 37,
        "GovMinistryID": 568,
        "KnessetNum": 25,
        "StartDate": "2022-12-29",
        "FinishDate": None,
        "IsCurrent": True,
        "DutyDesc": "ראש הממשלה",
    }
    row.update(overrides)
    return row


class GovernmentAggregateTests(unittest.TestCase):
    def test_current_number_is_highest_iscurrent_government(self) -> None:
        rows = [
            _position(GovernmentNum=36, IsCurrent=False, FinishDate="2022-12-29"),
            _position(
                PersonToPositionID=2,
                GovernmentNum=37,
                KnessetNum=26,
                StartDate="2026-11-10",
                IsCurrent=True,
            ),
            _position(PersonToPositionID=3, GovernmentNum=None, GovMinistryID=1),
            _position(PersonToPositionID=4, GovernmentNum=38, GovMinistryID=None),
        ]
        self.assertEqual(current_government_numbers(rows), [37])
        self.assertEqual(select_current_government_number([36, 37]), 37)
        self.assertIsNone(select_current_government_number([]))

    def test_formation_knesset_and_start_ignore_later_appointments(self) -> None:
        rows = [
            _position(StartDate="2022-12-29", KnessetNum=25, IsCurrent=False, FinishDate="2026-11-10"),
            _position(
                PersonToPositionID=2,
                StartDate="2026-11-10",
                KnessetNum=26,
                IsCurrent=True,
                FinishDate=None,
            ),
        ]
        aggregate = aggregate_governments(rows)[37]
        self.assertEqual(aggregate.start_date, "2022-12-29")
        self.assertEqual(aggregate.knesset_number, 25)
        self.assertIsNone(aggregate.end_date)
        self.assertTrue(aggregate.is_current)


class GovernmentPlanTests(unittest.TestCase):
    def test_new_government_closes_previous_without_touching_curated_fields(self) -> None:
        existing = {
            37: GovernmentExisting(37, knesset_id=11, start_date="2022-12-29", end_date=None, is_active=True)
        }
        rows = [
            _position(IsCurrent=False, FinishDate="2027-03-01"),
            _position(
                PersonToPositionID=8,
                GovernmentNum=38,
                KnessetNum=26,
                StartDate="2027-03-01",
                FinishDate=None,
                IsCurrent=True,
                GovMinistryID=568,
            ),
        ]
        plan = plan_government_sync(
            aggregate_governments(rows),
            existing,
            {25: 11, 26: 22},
        )
        self.assertEqual(
            plan.deactivate_rows,
            [
                {
                    "government_number": 37,
                    "is_active": False,
                    "end_date": "2027-03-01",
                }
            ],
        )
        self.assertEqual(
            plan.upsert_rows,
            [
                {
                    "government_number": 38,
                    "knesset_id": 22,
                    "start_date": "2027-03-01",
                    "is_active": True,
                }
            ],
        )
        self.assertEqual(plan.skipped, [])

    def test_caretaker_government_is_left_unchanged(self) -> None:
        existing = {
            37: GovernmentExisting(
                37,
                knesset_id=11,
                start_date="2022-12-29",
                end_date=None,
                is_active=True,
            )
        }
        rows = [
            _position(IsCurrent=False, FinishDate="2026-11-10", KnessetNum=25),
            _position(
                PersonToPositionID=2,
                StartDate="2026-11-10",
                KnessetNum=26,
                IsCurrent=True,
            ),
        ]
        plan = plan_government_sync(aggregate_governments(rows), existing, {25: 11, 26: 22})
        self.assertEqual(plan.deactivate_rows, [])
        self.assertEqual(plan.upsert_rows, [])

    def test_curated_dates_and_knesset_are_not_overwritten(self) -> None:
        existing = {
            37: GovernmentExisting(
                37,
                knesset_id=99,
                start_date="2022-12-01",
                end_date="2026-11-09",
                is_active=True,
            )
        }
        rows = [
            _position(IsCurrent=False, FinishDate="2026-11-10", StartDate="2022-12-29"),
            _position(
                PersonToPositionID=2,
                GovernmentNum=38,
                KnessetNum=26,
                StartDate="2026-11-10",
                IsCurrent=True,
            ),
        ]
        plan = plan_government_sync(aggregate_governments(rows), existing, {25: 11, 26: 22})
        self.assertEqual(
            plan.deactivate_rows,
            [{"government_number": 37, "is_active": False}],
        )
        self.assertEqual(plan.upsert_rows[0]["government_number"], 38)
        self.assertNotIn(37, {row["government_number"] for row in plan.upsert_rows})

    def test_null_metadata_is_filled_and_second_plan_is_empty(self) -> None:
        rows = [
            _position(IsCurrent=False, FinishDate="2026-11-10"),
        ]
        # Still current via a second open row so end_date stays null.
        rows.append(_position(PersonToPositionID=2, IsCurrent=True, StartDate="2026-11-10", KnessetNum=26))
        aggregates = aggregate_governments(rows)
        first = plan_government_sync(
            aggregates,
            {
                37: GovernmentExisting(37, None, None, None, True),
            },
            {25: 11, 26: 22},
        )
        self.assertEqual(
            first.upsert_rows,
            [
                {
                    "government_number": 37,
                    "knesset_id": 11,
                    "start_date": "2022-12-29",
                }
            ],
        )
        filled = GovernmentExisting(37, 11, "2022-12-29", None, True)
        second = plan_government_sync(aggregates, {37: filled}, {25: 11, 26: 22})
        self.assertEqual(second.upsert_rows, [])
        self.assertEqual(second.deactivate_rows, [])

    def test_end_date_before_start_is_not_written(self) -> None:
        existing = {
            37: GovernmentExisting(37, 11, "2027-06-01", None, True),
        }
        rows = [
            _position(IsCurrent=False, FinishDate="2027-03-01", StartDate="2022-12-29"),
            _position(
                PersonToPositionID=2,
                GovernmentNum=38,
                KnessetNum=26,
                StartDate="2027-03-01",
                IsCurrent=True,
            ),
        ]
        plan = plan_government_sync(aggregate_governments(rows), existing, {25: 11, 26: 22})
        self.assertEqual(
            plan.deactivate_rows,
            [{"government_number": 37, "is_active": False}],
        )

    def test_missing_knesset_skips_insert(self) -> None:
        rows = [
            _position(
                GovernmentNum=38,
                KnessetNum=26,
                StartDate="2027-03-01",
                IsCurrent=True,
            )
        ]
        plan = plan_government_sync(aggregate_governments(rows), {}, {25: 11})
        self.assertEqual(plan.upsert_rows, [])
        self.assertEqual(plan.skipped, [(38, "missing knesset_id")])

    def test_empty_feed_does_not_retire_the_active_government(self) -> None:
        existing = {37: GovernmentExisting(37, 11, "2022-12-29", None, True)}
        plan = plan_government_sync({}, existing, {25: 11})
        self.assertEqual(plan.deactivate_rows, [])
        self.assertEqual(plan.upsert_rows, [])

    def test_finished_feed_without_a_successor_does_not_close_the_active_row(self) -> None:
        existing = {37: GovernmentExisting(37, 11, "2022-12-29", None, True)}
        rows = [_position(IsCurrent=False, FinishDate="2026-11-10")]
        plan = plan_government_sync(aggregate_governments(rows), existing, {25: 11})
        self.assertEqual(plan.deactivate_rows, [])
        self.assertEqual(plan.upsert_rows, [])

    def test_no_current_signal_keeps_active_flag_and_inserts_history(self) -> None:
        existing = {37: GovernmentExisting(37, 11, "2022-12-29", None, True)}
        rows = [
            _position(
                GovernmentNum=36,
                KnessetNum=24,
                StartDate="2021-06-13",
                FinishDate="2022-12-29",
                IsCurrent=False,
            )
        ]
        plan = plan_government_sync(aggregate_governments(rows), existing, {24: 8})
        self.assertEqual(plan.deactivate_rows, [])
        self.assertEqual(plan.upsert_rows[0]["government_number"], 36)
        self.assertFalse(plan.upsert_rows[0]["is_active"])
        self.assertEqual(plan.upsert_rows[0]["end_date"], "2022-12-29")


class OfficeAndAppointmentTests(unittest.TestCase):
    def test_office_insert_sets_name_and_update_does_not(self) -> None:
        existing = {
            1: {
                "knesset_category_name": "שם ישן",
                "is_active": True,
                "name": "שם שנערך",
            }
        }
        writes = plan_office_writes(
            [
                {"GovMinistryID": 1, "Name": "משרד האוצר", "IsActive": True},
                {"GovMinistryID": 2, "Name": "משרד חדש", "IsActive": False},
            ],
            existing,
        )
        by_id = {row["knesset_category_id"]: row for row in writes}
        self.assertEqual(
            by_id[1],
            {"knesset_category_id": 1, "knesset_category_name": "משרד האוצר"},
        )
        self.assertNotIn("name", by_id[1])
        self.assertEqual(
            by_id[2],
            {
                "knesset_category_id": 2,
                "knesset_category_name": "משרד חדש",
                "name": "משרד חדש",
                "is_active": False,
            },
        )

    def test_missing_office_is_closed_only_when_the_feed_has_rows(self) -> None:
        existing = {5: {"knesset_category_name": "ישן", "is_active": True}}
        closed = plan_office_writes(
            [{"GovMinistryID": 9, "Name": "אחר", "IsActive": True}],
            existing,
        )
        self.assertIn({"knesset_category_id": 5, "is_active": False}, closed)
        self.assertEqual(plan_office_writes([], existing), [])

    def test_legacy_close_is_an_update_without_name_and_nameless_insert_is_skipped(self) -> None:
        # OData ministry ids start at 490. A curated office id such as 33 is not
        # in the feed, so the close payload must not be inserted without name.
        writes = plan_office_writes(
            [{"GovMinistryID": 490, "Name": "אין נתונים", "IsActive": False}],
            {33: {"knesset_category_name": "ישן", "is_active": True}},
        )
        prepared, skipped = prepare_office_writes(writes, {33})
        self.assertIn({"knesset_category_id": 33, "is_active": False}, prepared)
        self.assertTrue(all("name" not in row or row["knesset_category_id"] != 33 for row in prepared))
        nameless, skipped_name = prepare_office_writes(
            [{"knesset_category_id": 900, "name": None, "knesset_category_name": None, "is_active": True}],
            set(),
        )
        self.assertEqual(nameless, [])
        self.assertEqual(skipped_name, [(900, "missing name")])

    def test_inactive_ministry_is_closed_without_renaming(self) -> None:
        writes = plan_office_writes(
            [{"GovMinistryID": 5, "Name": "ישן", "IsActive": False}],
            {5: {"knesset_category_name": "ישן", "is_active": True}},
        )
        self.assertEqual(writes, [{"knesset_category_id": 5, "is_active": False}])

    def test_appointment_close_is_official_and_is_acting_is_insert_only(self) -> None:
        created = appointment_payload(
            _position(FinishDate="2026-11-10", IsCurrent=False),
            person_id=4,
            government_id=7,
            office_id=8,
            is_new=True,
        )
        self.assertEqual(created["end_date"], "2026-11-10")
        self.assertFalse(created["is_current"])
        self.assertFalse(created["is_acting"])

        updated = appointment_payload(
            _position(FinishDate="2026-11-10", IsCurrent=False, DutyDesc="ראש הממשלה"),
            person_id=4,
            government_id=7,
            office_id=8,
            is_new=False,
        )
        self.assertNotIn("is_acting", updated)
        self.assertEqual(updated["duty_desc"], "ראש הממשלה")

    def test_appointment_position_type_is_written_only_when_the_column_exists(self) -> None:
        row = _position(PositionID=40, DutyDesc=".")
        ids = {"person_id": 4, "government_id": 7, "office_id": 8, "is_new": False}
        self.assertEqual(appointment_payload(row, **ids)["position_type_id"], 40)
        self.assertNotIn(
            "position_type_id",
            appointment_payload(row, **ids, has_position_type_col=False),
        )


def _deputy(**overrides: object) -> dict:
    row = {
        "PersonToPositionID": 34611,
        "PersonID": 30990,
        "PositionID": 285080,
        "GovernmentNum": 38,
        "GovMinistryID": 1487,
        "KnessetNum": 26,
        "StartDate": "2026-12-10",
        "FinishDate": None,
        "IsCurrent": True,
        "DutyDesc": "סגנית שרה במשרד האוצר",
        "LastUpdatedDate": "2026-12-16T15:14:57.097",
    }
    row.update(overrides)
    return row


def _stored_appointment(**overrides: object) -> dict:
    row = {
        "id": 1,
        "knesset_position_id": 1,
        "person_id": 1,
        "government_id": 1,
        "office_id": 1,
        "start_date": "2026-12-10",
        "end_date": None,
        "duty_desc": "סגנית שרה במשרד האוצר",
        "position_type_id": None,
    }
    row.update(overrides)
    return row


def _pm_position(**overrides: object) -> dict:
    row = {
        "PersonToPositionID": 30679,
        "PersonID": 965,
        "PositionID": 45,
        "GovernmentNum": 37,
        "GovMinistryID": 568,
        "KnessetNum": 25,
        "StartDate": "2022-12-29",
        "FinishDate": "2026-11-10",
        "IsCurrent": False,
        "DutyDesc": "ראש הממשלה",
    }
    row.update(overrides)
    return row


class AppointmentDedupTests(unittest.TestCase):
    naim_maps = {
        "people_map": {30990: 6230},
        "gov_map": {38: 77},
        "office_map": {1487: 2002},
    }
    pm_maps = {
        "people_map": {965: 100},
        "gov_map": {37: 200},
        "office_map": {568: 300},
    }
    labour_maps = {
        "people_map": {2179: 110},
        "gov_map": {18: 210},
        "office_map": {814: 310},
    }

    def test_live_odata_rows_are_not_collapsed(self) -> None:
        plan = plan_appointment_sync(
            [
                _pm_position(),
                _pm_position(PersonToPositionID=33485, PositionID=39),
            ],
            [],
            complete_feed=True,
            **self.pm_maps,
        )
        inserted = {row["knesset_position_id"] for row in plan.inserts}
        self.assertEqual(inserted, {30679, 33485})
        self.assertEqual(plan.delete_ids, [])
        self.assertEqual(plan.retargets, [])

    def test_known_position_ids_that_differ_are_not_compatible(self) -> None:
        self.assertFalse(position_types_compatible(45, 39))
        self.assertTrue(position_types_compatible(None, 285080))
        self.assertTrue(position_types_compatible(39, 39))

    def test_live_pm_pair_2403_2497_is_kept_on_full_and_incremental(self) -> None:
        existing = [
            _stored_appointment(
                id=2403,
                knesset_position_id=30679,
                person_id=100,
                government_id=200,
                office_id=300,
                start_date="2022-12-29",
                end_date="2026-11-10",
                duty_desc="ראש הממשלה",
                position_type_id=45,
            ),
            _stored_appointment(
                id=2497,
                knesset_position_id=33485,
                person_id=100,
                government_id=200,
                office_id=300,
                start_date="2022-12-29",
                end_date="2026-11-10",
                duty_desc="ראש הממשלה",
                position_type_id=39,
            ),
        ]
        feed = [
            _pm_position(),
            _pm_position(PersonToPositionID=33485, PositionID=39),
        ]
        for complete in (True, False):
            plan = plan_appointment_sync(
                feed, existing, complete_feed=complete, **self.pm_maps
            )
            self.assertEqual(plan.delete_ids, [])
            self.assertEqual(plan.inserts, [])
            self.assertEqual(plan.retargets, [])
            self.assertEqual(
                {row["knesset_position_id"] for row in plan.updates},
                {30679, 33485},
            )

    def test_live_pm_pair_5003_5032_is_kept(self) -> None:
        existing = [
            _stored_appointment(
                id=5003,
                knesset_position_id=34101,
                person_id=100,
                government_id=200,
                office_id=300,
                start_date="2026-11-10",
                end_date="2026-12-10",
                duty_desc="ראש הממשלה",
                position_type_id=39,
            ),
            _stored_appointment(
                id=5032,
                knesset_position_id=34132,
                person_id=100,
                government_id=200,
                office_id=300,
                start_date="2026-11-10",
                end_date="2026-12-10",
                duty_desc="ראש הממשלה",
                position_type_id=45,
            ),
        ]
        feed = [
            _pm_position(
                PersonToPositionID=34101,
                PositionID=39,
                StartDate="2026-11-10",
                FinishDate="2026-12-10",
                KnessetNum=26,
            ),
            _pm_position(
                PersonToPositionID=34132,
                PositionID=45,
                StartDate="2026-11-10",
                FinishDate="2026-12-10",
                KnessetNum=26,
            ),
        ]
        plan = plan_appointment_sync(
            feed, existing, complete_feed=True, **self.pm_maps
        )
        self.assertEqual(plan.delete_ids, [])
        self.assertEqual(plan.retargets, [])
        self.assertEqual(
            {row["knesset_position_id"] for row in plan.updates},
            {34101, 34132},
        )

    def test_live_1977_pair_1170_1849_is_kept_even_with_the_same_position_id(self) -> None:
        existing = [
            _stored_appointment(
                id=1170,
                knesset_position_id=4562,
                person_id=110,
                government_id=210,
                office_id=310,
                start_date="1977-06-20",
                end_date="1977-10-24",
                duty_desc="שר העבודה והרווחה",
                position_type_id=39,
            ),
            _stored_appointment(
                id=1849,
                knesset_position_id=22751,
                person_id=110,
                government_id=210,
                office_id=310,
                start_date="1977-06-20",
                end_date="1977-10-24",
                duty_desc="שר העבודה והרווחה",
                position_type_id=39,
            ),
        ]
        feed = [
            {
                "PersonToPositionID": 4562,
                "PersonID": 2179,
                "PositionID": 39,
                "GovernmentNum": 18,
                "GovMinistryID": 814,
                "StartDate": "1977-06-20",
                "FinishDate": "1977-10-24",
                "IsCurrent": False,
                "DutyDesc": "שר העבודה והרווחה",
            },
            {
                "PersonToPositionID": 22751,
                "PersonID": 2179,
                "PositionID": 39,
                "GovernmentNum": 18,
                "GovMinistryID": 814,
                "StartDate": "1977-06-20",
                "FinishDate": "1977-10-24",
                "IsCurrent": False,
                "DutyDesc": "שר העבודה והרווחה",
            },
        ]
        plan = plan_appointment_sync(
            feed, existing, complete_feed=True, **self.labour_maps
        )
        self.assertEqual(plan.delete_ids, [])
        self.assertEqual(plan.inserts, [])
        self.assertEqual(
            {row["knesset_position_id"] for row in plan.updates},
            {4562, 22751},
        )

    def test_differing_position_ids_are_not_merged_when_one_id_is_gone(self) -> None:
        existing = [
            _stored_appointment(
                id=2403,
                knesset_position_id=30679,
                person_id=100,
                government_id=200,
                office_id=300,
                start_date="2022-12-29",
                end_date="2026-11-10",
                duty_desc="ראש הממשלה",
                position_type_id=45,
            )
        ]
        plan = plan_appointment_sync(
            [_pm_position(PersonToPositionID=33485, PositionID=39)],
            existing,
            complete_feed=True,
            **self.pm_maps,
        )
        self.assertEqual(plan.retargets, [])
        self.assertEqual(plan.delete_ids, [])
        self.assertEqual(plan.inserts[0]["knesset_position_id"], 33485)

    def test_gone_id_is_deleted_only_on_a_complete_feed(self) -> None:
        existing = [
            _stored_appointment(
                id=5143,
                knesset_position_id=34586,
                person_id=6230,
                government_id=77,
                office_id=2002,
                position_type_id=None,
            ),
            _stored_appointment(
                id=5147,
                knesset_position_id=34611,
                person_id=6230,
                government_id=77,
                office_id=2002,
                position_type_id=285080,
            ),
        ]
        plan = plan_appointment_sync(
            [_deputy()],
            existing,
            complete_feed=True,
            **self.naim_maps,
        )
        self.assertEqual(plan.delete_ids, [5143])
        self.assertEqual(plan.inserts, [])
        self.assertEqual(plan.updates[0]["knesset_position_id"], 34611)
        self.assertEqual(plan.retargets, [])

    def test_incremental_run_does_not_infer_that_an_absent_id_is_gone(self) -> None:
        existing = [
            _stored_appointment(
                id=5143,
                knesset_position_id=34586,
                person_id=6230,
                government_id=77,
                office_id=2002,
                position_type_id=None,
            ),
            _stored_appointment(
                id=5147,
                knesset_position_id=34611,
                person_id=6230,
                government_id=77,
                office_id=2002,
                position_type_id=285080,
            ),
        ]
        plan = plan_appointment_sync(
            [_deputy()],
            existing,
            complete_feed=False,
            **self.naim_maps,
        )
        self.assertEqual(plan.delete_ids, [])
        self.assertEqual(plan.retargets, [])
        self.assertEqual(plan.updates[0]["knesset_position_id"], 34611)

    def test_incremental_new_id_is_inserted_instead_of_retargeted(self) -> None:
        existing = [
            _stored_appointment(
                id=5143,
                knesset_position_id=34586,
                person_id=6230,
                government_id=77,
                office_id=2002,
                position_type_id=None,
            )
        ]
        plan = plan_appointment_sync(
            [_deputy()],
            existing,
            complete_feed=False,
            **self.naim_maps,
        )
        self.assertEqual(plan.retargets, [])
        self.assertEqual(plan.delete_ids, [])
        self.assertEqual(plan.inserts[0]["knesset_position_id"], 34611)

    def test_complete_feed_retargets_when_the_old_id_is_gone(self) -> None:
        existing = [
            _stored_appointment(
                id=5143,
                knesset_position_id=34586,
                person_id=6230,
                government_id=77,
                office_id=2002,
                position_type_id=None,
            )
        ]
        plan = plan_appointment_sync(
            [_deputy()],
            existing,
            complete_feed=True,
            **self.naim_maps,
        )
        self.assertEqual(plan.inserts, [])
        self.assertEqual(plan.delete_ids, [])
        self.assertEqual(plan.retargets[0][0], 5143)
        self.assertEqual(plan.retargets[0][1]["knesset_position_id"], 34611)
        self.assertEqual(plan.retargets[0][1]["position_type_id"], 285080)

    def test_empty_complete_feed_does_not_delete_stored_rows(self) -> None:
        existing = [
            _stored_appointment(
                id=5143,
                knesset_position_id=34586,
                person_id=6230,
                government_id=77,
                office_id=2002,
            ),
            _stored_appointment(
                id=5147,
                knesset_position_id=34611,
                person_id=6230,
                government_id=77,
                office_id=2002,
                position_type_id=285080,
            ),
        ]
        plan = plan_appointment_sync(
            [],
            existing,
            complete_feed=True,
            **self.naim_maps,
        )
        self.assertEqual(plan.delete_ids, [])
        self.assertEqual(plan.retargets, [])

    def test_open_appointment_remains_after_gone_id_cleanup(self) -> None:
        existing = [
            _stored_appointment(
                id=5143,
                knesset_position_id=34586,
                person_id=6230,
                government_id=77,
                office_id=2002,
                position_type_id=None,
            ),
            _stored_appointment(
                id=5147,
                knesset_position_id=34611,
                person_id=6230,
                government_id=77,
                office_id=2002,
                position_type_id=285080,
            ),
        ]
        plan = plan_appointment_sync(
            [_deputy()],
            existing,
            complete_feed=True,
            **self.naim_maps,
        )
        remaining_open = [
            row
            for row in existing
            if row["id"] not in plan.delete_ids and row["end_date"] is None
        ]
        self.assertEqual(len(remaining_open), 1)
        self.assertEqual(remaining_open[0]["id"], 5147)


if __name__ == "__main__":
    unittest.main()
