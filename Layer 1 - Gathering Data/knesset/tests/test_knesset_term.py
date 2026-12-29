"""Unit tests for current-Knesset selection and provisional faction links."""

from __future__ import annotations

import os
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from datetime import date

from knesset_term import (  # noqa: E402
    ConsistencyFacts,
    FactionRef,
    MembershipFactionState,
    PartyRef,
    IncomingPerson,
    PersonName,
    StoredPerson,
    active_flags_for_knesset_rows,
    bridge_member_people,
    plan_candidate_person_links,
    current_knesset_numbers,
    evaluate_consistency,
    knesset_image_folder_candidates,
    knesset_numbers_to_deactivate,
    match_party_to_faction,
    names_refer_to_same_party,
    null_faction_grace_days,
    null_factions_are_warning,
    official_conflicts,
    official_faction_by_person_knesset,
    official_factions_for_existing_memberships,
    person_names_match,
    person_party_map,
    person_sync_payload,
    pick_faction_id_from_member_rows,
    plan_official_faction_writes,
    resolve_mk_odata_faction_ids,
    strip_locked_person_fields,
    plan_provisional_faction_writes,
    select_current_knesset_number,
)
from odata_client import apply_odata_filter  # noqa: E402


class CurrentKnessetTests(unittest.TestCase):
    def test_is_current_rows_only(self) -> None:
        rows = [
            {"KnessetNum": 25, "IsCurrent": False},
            {"KnessetNum": 25, "IsCurrent": "false"},
            {"KnessetNum": 26, "IsCurrent": True},
            {"KnessetNum": 26, "IsCurrent": 1},
            {"KnessetNum": None, "IsCurrent": True},
        ]
        self.assertEqual(current_knesset_numbers(rows), [26])
        self.assertEqual(select_current_knesset_number([25, 26]), 26)
        self.assertIsNone(select_current_knesset_number([]))

    def test_active_flag_follows_odata_and_deactivates_previous(self) -> None:
        flags = active_flags_for_knesset_rows(
            [24, 25, 26],
            odata_current=26,
            existing_active={25: True},
        )
        self.assertEqual(flags, {24: False, 25: False, 26: True})
        self.assertEqual(knesset_numbers_to_deactivate([25], 26), [25])

    def test_missing_odata_current_preserves_db_flag(self) -> None:
        flags = active_flags_for_knesset_rows(
            [25, 26],
            odata_current=None,
            existing_active={25: True},
        )
        self.assertEqual(flags, {25: True, 26: False})
        self.assertEqual(knesset_numbers_to_deactivate([25], None), [])

    def test_image_folder_uses_the_given_number(self) -> None:
        self.assertEqual(
            knesset_image_folder_candidates(26),
            ["הכנסת ה26", "הכנסת ה-26"],
        )


class NameMatchTests(unittest.TestCase):
    def test_quote_variants_and_leadership_suffix(self) -> None:
        self.assertTrue(names_refer_to_same_party('ש"ס', "ש״ס"))
        self.assertTrue(
            names_refer_to_same_party("הליכוד", "הליכוד בראשות בנימין נתניהו")
        )
        self.assertTrue(
            names_refer_to_same_party(
                "הציונות הדתית", "הציונות הדתית ועוצמה יהודית"
            )
        )
        self.assertFalse(names_refer_to_same_party("ישר", "ישראל ביתנו"))
        self.assertTrue(
            names_refer_to_same_party(
                "ישר",
                "ישר! עם איזנקוט לראשות הממשלה מאחדים את ישראל",
            )
        )
        self.assertTrue(names_refer_to_same_party('רע"ם', 'רע"מ'))
        self.assertTrue(
            names_refer_to_same_party(
                "רע״ם בראשות מנסור עבאס",
                "רע״מ",
            )
        )
        self.assertTrue(
            names_refer_to_same_party(
                "התאחדות הספרדים שומרי תורה תנועתו של מרן הרב עובדיה יוסף",
                "התאחדות הספרדים העולמית שומרי תורה",
            )
        )
        self.assertTrue(
            names_refer_to_same_party(
                "זהות",
                "הציונות הדתית בראשות בצלאל סמוטריץ וזהות בראשות משה פייגלין",
            )
        )

    def test_person_name_bridge_ignores_a_different_knesset_id(self) -> None:
        self.assertTrue(person_names_match("יפה טבג'ה", "יפה טבג’ה"))
        self.assertTrue(person_names_match("\u2060נעם תיבון", "נעם תיבון"))
        self.assertTrue(person_names_match("יאיא (יאיר) פינק", "יאיא פינק"))
        self.assertTrue(person_names_match("חוה אתי עטייה", "אתי עטיה"))
        self.assertTrue(person_names_match("דבורה בכר", "דבורה שריפיאן בכר"))
        self.assertFalse(person_names_match("רפאל בן שטרית", "רפי בן שטרית"))

        bridge = bridge_member_people(
            [
                PersonName(1, "תאיר איפרגן", 30960),
                PersonName(2, "אלי כהן", 30083),
                PersonName(3, "דוד פטר", 30939),
                PersonName(4, "דוד פטר", 30940),
            ],
            [
                PersonName(10, "תאיר איפרגן", None),
                PersonName(11, "אלי כהן", 755),
                PersonName(12, "דוד פטר", None),
            ],
        )
        self.assertEqual(bridge.member_to_candidate, {1: 10})
        self.assertEqual(bridge.kpid_conflicts, 1)
        self.assertGreaterEqual(bridge.ambiguous, 1)

    def test_new_mk_links_only_an_unambiguous_candidate_row(self) -> None:
        stored = [
            StoredPerson(5983, "רון ברקאי", None, "זכר", "1943-10-31", True),
            StoredPerson(5995, "אמיר סטרוגו", None, "זכר", None, True),
            StoredPerson(2505, "אלי כהן", 755, "זכר", None, True),
            StoredPerson(3348, "אלי כהן", None, "זכר", None, True),
        ]
        links = plan_candidate_person_links(
            [
                IncomingPerson(31004, "רון ברקאי", "זכר", None),
                IncomingPerson(31005, "אמיר סטרוגו", "זכר", None),
                IncomingPerson(39999, "אלי כהן", "זכר", None),
            ],
            stored,
        )
        self.assertEqual(links, {31004: 5983, 31005: 5995})

    def test_candidate_link_skips_token_match_and_birth_date_conflict(self) -> None:
        stored = [
            StoredPerson(1, "דבורה שריפיאן בכר", None, "נקבה", None, True),
            StoredPerson(2, "רון ברקאי", None, "זכר", "1943-10-31", True),
        ]
        links = plan_candidate_person_links(
            [
                IncomingPerson(10, "דבורה בכר", "נקבה", None),
                IncomingPerson(11, "רון ברקאי", "זכר", "1950-01-01"),
            ],
            stored,
        )
        self.assertEqual(links, {})

    def test_two_new_people_with_the_same_name_are_not_linked(self) -> None:
        stored = [StoredPerson(7, "דוד פטר", None, "זכר", None, True)]
        links = plan_candidate_person_links(
            [
                IncomingPerson(20, "דוד פטר", "זכר", None),
                IncomingPerson(21, "דוד פטר", "זכר", None),
            ],
            stored,
        )
        self.assertEqual(links, {})

    def test_linked_current_faction_wins_over_name(self) -> None:
        factions = [
            FactionRef(id=1, name="הליכוד"),
            FactionRef(id=2, name="יש עתיד"),
        ]
        party = PartyRef(
            id=10,
            name="יש עתיד",
            short_name="יש עתיד",
            linked_faction_id=1,
        )
        self.assertEqual(match_party_to_faction(party, factions), 1)

    def test_stale_link_falls_through_to_current_name(self) -> None:
        factions = [FactionRef(id=8, name="הליכוד")]
        party = PartyRef(
            id=10,
            name="הליכוד בראשות בנימין נתניהו",
            short_name="הליכוד",
            linked_faction_id=99,
        )
        self.assertEqual(match_party_to_faction(party, factions), 8)

    def test_ambiguous_name_is_not_guessed(self) -> None:
        factions = [
            FactionRef(id=1, name="יש עתיד"),
            FactionRef(id=2, name="יש עתיד בראשות יאיר לפיד"),
        ]
        party = PartyRef(id=3, name="יש עתיד", short_name="יש עתיד")
        self.assertIsNone(match_party_to_faction(party, factions))


class FactionPlanTests(unittest.TestCase):
    def test_official_overwrites_provisional_and_logs_conflict(self) -> None:
        state = MembershipFactionState(
            knesset_position_id=7,
            person_id=1,
            knesset_id=26,
            faction_id=3,
            faction_id_provisional=True,
        )
        writes = plan_official_faction_writes({7: state}, {7: 9})
        self.assertEqual(len(writes), 1)
        self.assertFalse(writes[0].faction_id_provisional)
        self.assertEqual(writes[0].faction_id, 9)
        self.assertEqual(len(official_conflicts(writes)), 1)

        same = plan_official_faction_writes({7: state}, {7: 3})
        self.assertEqual(same[0].faction_id, 3)
        self.assertFalse(same[0].faction_id_provisional)
        self.assertEqual(official_conflicts(same), [])

    def test_official_unchanged_row_is_skipped(self) -> None:
        state = MembershipFactionState(
            knesset_position_id=7,
            person_id=1,
            knesset_id=26,
            faction_id=9,
            faction_id_provisional=False,
        )
        self.assertEqual(plan_official_faction_writes({7: state}, {7: 9}), [])

    def test_fallback_fills_null_and_refreshes_provisional_only(self) -> None:
        states = [
            MembershipFactionState(1, 10, 5, None, False),
            MembershipFactionState(2, 11, 5, 4, True),
            MembershipFactionState(3, 12, 5, 8, False),
            MembershipFactionState(4, 13, 5, None, False),
            MembershipFactionState(5, 14, 4, None, False),
            MembershipFactionState(6, 15, 5, None, False),
        ]
        writes = plan_provisional_faction_writes(
            states,
            current_knesset_id=5,
            person_to_party={10: 100, 11: 100, 12: 100, 13: 100, 14: 100, 15: 999},
            party_to_faction={100: 4},
            official_position_ids={4},
        )
        by_position = {write.knesset_position_id: write for write in writes}
        self.assertEqual(set(by_position), {1})
        self.assertTrue(by_position[1].faction_id_provisional)
        self.assertEqual(by_position[1].faction_id, 4)
        # position 2 already provisional with the same faction — no write
        # position 3 official — never overwritten
        # position 4 had an OData FactionID (even if unmapped) — skipped
        # position 5 is another knesset
        # position 6 has no party→faction match

    def test_manual_faction_is_not_replaced_by_the_fallback(self) -> None:
        states = [
            MembershipFactionState(1, 10, 5, None, False, faction_id_manual=True),
            MembershipFactionState(2, 11, 5, 8, False, faction_id_manual=True),
        ]
        writes = plan_provisional_faction_writes(
            states,
            current_knesset_id=5,
            person_to_party={10: 100, 11: 100},
            party_to_faction={100: 4},
            official_position_ids=set(),
        )
        self.assertEqual(writes, [])

    def test_official_faction_replaces_a_manual_link(self) -> None:
        state = MembershipFactionState(
            knesset_position_id=7,
            person_id=1,
            knesset_id=26,
            faction_id=3,
            faction_id_provisional=False,
            faction_id_manual=True,
        )
        replaced = plan_official_faction_writes({7: state}, {7: 9})
        self.assertEqual(replaced[0].faction_id, 9)
        self.assertFalse(replaced[0].faction_id_manual)
        self.assertTrue(replaced[0].previous_manual)

        confirmed = plan_official_faction_writes({7: state}, {7: 3})
        self.assertEqual(confirmed[0].faction_id, 3)
        self.assertFalse(confirmed[0].faction_id_manual)

    def test_faction_member_rows_supply_official_faction_for_null_mk_seat(self) -> None:
        mk = {
            "PersonToPositionID": 100,
            "PersonID": 10,
            "PositionID": 43,
            "KnessetNum": 26,
            "FactionID": None,
        }
        member = {
            "PersonToPositionID": 200,
            "PersonID": 10,
            "PositionID": 54,
            "KnessetNum": 26,
            "FactionID": 1113,
            "IsCurrent": True,
            "StartDate": "2026-11-10",
        }
        chair = {
            "PersonToPositionID": 201,
            "PersonID": 10,
            "PositionID": 48,
            "KnessetNum": 26,
            "FactionID": 1113,
            "IsCurrent": True,
            "StartDate": "2026-11-10",
        }
        resolved = resolve_mk_odata_faction_ids(
            [mk],
            lookup_positions=[mk, member, chair],
        )
        self.assertEqual(resolved, {100: 1113})
        by_person = official_faction_by_person_knesset([mk, member, chair])
        self.assertEqual(by_person[(10, 26)], 1113)

    def test_mk_seat_faction_id_wins_over_faction_member_row(self) -> None:
        mk = {
            "PersonToPositionID": 100,
            "PersonID": 10,
            "PositionID": 43,
            "KnessetNum": 26,
            "FactionID": 999,
        }
        member = {
            "PersonToPositionID": 200,
            "PersonID": 10,
            "PositionID": 54,
            "KnessetNum": 26,
            "FactionID": 1113,
            "IsCurrent": True,
        }
        resolved = resolve_mk_odata_faction_ids(
            [mk],
            lookup_positions=[mk, member],
        )
        self.assertEqual(resolved, {100: 999})

    def test_historical_faction_member_rows_prefer_current_then_latest(self) -> None:
        historical = {
            "PersonToPositionID": 1,
            "PersonID": 10,
            "PositionID": 54,
            "KnessetNum": 26,
            "FactionID": 1000,
            "IsCurrent": False,
            "StartDate": "2026-11-10",
            "FinishDate": "2026-12-01",
        }
        current = {
            "PersonToPositionID": 2,
            "PersonID": 10,
            "PositionID": 54,
            "KnessetNum": 26,
            "FactionID": 1113,
            "IsCurrent": True,
            "StartDate": "2026-12-01",
            "FinishDate": None,
        }
        self.assertEqual(
            pick_faction_id_from_member_rows([historical, current]),
            1113,
        )
        older = {
            "PersonToPositionID": 3,
            "PersonID": 10,
            "PositionID": 54,
            "KnessetNum": 26,
            "FactionID": 1000,
            "IsCurrent": False,
            "StartDate": "2026-01-01",
        }
        newer = {
            "PersonToPositionID": 4,
            "PersonID": 10,
            "PositionID": 54,
            "KnessetNum": 26,
            "FactionID": 1113,
            "IsCurrent": False,
            "StartDate": "2026-06-01",
        }
        self.assertEqual(pick_faction_id_from_member_rows([older, newer]), 1113)

    def test_incremental_faction_member_update_hits_existing_membership(self) -> None:
        states = {
            100: MembershipFactionState(
                knesset_position_id=100,
                person_id=501,
                knesset_id=26,
                faction_id=7,
                faction_id_provisional=True,
                faction_id_manual=False,
            ),
            101: MembershipFactionState(
                knesset_position_id=101,
                person_id=502,
                knesset_id=26,
                faction_id=8,
                faction_id_provisional=False,
                faction_id_manual=True,
            ),
        }
        member_map = {(10, 26): 1113, (11, 26): 1116}
        odata_by_person = {501: 10, 502: 11}
        odata_by_knesset = {26: 26}
        resolved = official_factions_for_existing_memberships(
            states,
            member_faction_by_person_knesset=member_map,
            odata_person_by_db_id=odata_by_person,
            odata_knesset_by_db_id=odata_by_knesset,
        )
        self.assertEqual(resolved, {100: 1113, 101: 1116})
        writes = plan_official_faction_writes(
            states,
            {pid: faction_map_id for pid, faction_map_id in ((100, 90), (101, 91))},
        )
        by_pos = {write.knesset_position_id: write for write in writes}
        self.assertEqual(by_pos[100].faction_id, 90)
        self.assertFalse(by_pos[100].faction_id_provisional)
        self.assertEqual(by_pos[101].faction_id, 91)
        self.assertFalse(by_pos[101].faction_id_manual)
        self.assertTrue(by_pos[101].previous_manual)

    def test_locked_person_fields_stay_out_of_the_sync_payload(self) -> None:
        row = {
            "knesset_person_id": 10,
            "full_name": "א ב",
            "gender": "זכר",
            "birth_date": "1970-01-01",
            "email": "a@example.com",
            "is_current": True,
        }
        locked = strip_locked_person_fields(
            row, {"full_name", "email", "image_url"}
        )
        self.assertNotIn("full_name", locked)
        self.assertNotIn("email", locked)
        self.assertEqual(locked["knesset_person_id"], 10)
        self.assertEqual(locked["gender"], "זכר")
        self.assertTrue(locked["is_current"])

    def test_person_sync_payload_omits_nulls_and_keeps_identity(self) -> None:
        payload = person_sync_payload(
            {
                "knesset_person_id": 31004,
                "full_name": "רון ברקאי",
                "gender": None,
                "birth_date": None,
                "email": None,
                "is_current": True,
            }
        )
        self.assertEqual(
            payload,
            {
                "knesset_person_id": 31004,
                "full_name": "רון ברקאי",
                "is_current": True,
            },
        )
        self.assertNotIn("image_url", payload)
        self.assertNotIn("manual_fields", payload)

    def test_person_on_two_lists_is_ambiguous(self) -> None:
        chosen, ambiguous = person_party_map([(1, 10, 1), (1, 11, 4), (2, 10, 2)])
        self.assertEqual(chosen, {2: 10})
        self.assertEqual(ambiguous, [1])


class ConsistencyTests(unittest.TestCase):
    def _facts(self, **overrides: object) -> ConsistencyFacts:
        base = dict(
            odata_knesset_lookup_ok=True,
            odata_current_knesset=26,
            db_active_knesset=26,
            null_faction_memberships=0,
            provisional_faction_memberships=120,
            odata_current_committee_ids=frozenset({1, 2, 3}),
            db_committee_ids_for_current=frozenset({1, 2, 3}),
            committees_marked_current_on_knessets=frozenset({26}),
            last_committees_sync_knesset=26,
            provisional_column_ready=True,
            odata_government_lookup_ok=True,
            odata_current_government=37,
            db_active_government=37,
            active_government_open_appointments=30,
        )
        base.update(overrides)
        return ConsistencyFacts(**base)  # type: ignore[arg-type]

    def test_clean_report_allows_provisional_links(self) -> None:
        report = evaluate_consistency(self._facts())
        self.assertTrue(report["ok"])
        self.assertEqual(report["issues"], [])
        self.assertEqual(report["provisional_faction_memberships"], 120)

    def test_each_failure_mode(self) -> None:
        mismatch = evaluate_consistency(self._facts(db_active_knesset=25))
        self.assertFalse(mismatch["ok"])
        self.assertEqual(mismatch["issues"][0]["code"], "odata_db_knesset_mismatch")

        nulls = evaluate_consistency(
            self._facts(null_faction_memberships=120),
            today=date(2026, 11, 24),
            grace_days=14,
            warn_only=False,
        )
        self.assertEqual(nulls["issues"][0]["code"], "null_faction_memberships")
        self.assertEqual(nulls["warnings"], [])

        missing = evaluate_consistency(
            self._facts(db_committee_ids_for_current=frozenset({1}))
        )
        self.assertEqual(missing["issues"][0]["code"], "missing_current_committees")

        wrong_term = evaluate_consistency(
            self._facts(
                committees_marked_current_on_knessets=frozenset({25}),
                last_committees_sync_knesset=25,
            )
        )
        codes = {issue["code"] for issue in wrong_term["issues"]}
        self.assertIn("committees_current_on_other_knesset", codes)
        self.assertIn("committees_synced_for_non_current_knesset", codes)

        government = evaluate_consistency(self._facts(db_active_government=36))
        self.assertEqual(
            government["issues"][0]["code"], "odata_db_government_mismatch"
        )

        empty = evaluate_consistency(
            self._facts(active_government_open_appointments=0)
        )
        self.assertEqual(
            empty["issues"][0]["code"], "active_government_without_ministers"
        )

    def test_agenda_items_missing_from_the_db_fail(self) -> None:
        missing = evaluate_consistency(
            self._facts(
                odata_session_item_ids=frozenset({1, 2, 3}),
                db_session_item_ids=frozenset({1}),
            )
        )
        self.assertFalse(missing["ok"])
        self.assertEqual(
            missing["issues"][0]["code"], "missing_committee_session_items"
        )
        self.assertEqual(missing["committee_session_items_odata"], 3)
        self.assertEqual(missing["committee_session_items_db"], 1)

    def test_extra_stored_agenda_items_are_not_a_failure(self) -> None:
        report = evaluate_consistency(
            self._facts(
                odata_session_item_ids=frozenset({1}),
                db_session_item_ids=frozenset({1, 9}),
            )
        )
        self.assertTrue(report["ok"])
        self.assertEqual(report["issues"], [])

    def test_missing_agenda_table_and_unreadable_odata_fail(self) -> None:
        table = evaluate_consistency(
            self._facts(committee_session_items_table_ready=False)
        )
        self.assertEqual(
            table["issues"][0]["code"], "committee_session_items_table_missing"
        )
        unread = evaluate_consistency(
            self._facts(odata_session_item_lookup_ok=False)
        )
        self.assertEqual(
            unread["issues"][0]["code"], "odata_committee_session_items_unreadable"
        )

    def test_null_factions_warn_during_grace_and_fail_after(self) -> None:
        start = date(2026, 11, 10)
        facts = self._facts(
            null_faction_memberships=14,
            current_knesset_start=start,
        )
        # 13 days after swearing-in: still inside the 14-day grace.
        during = evaluate_consistency(
            facts, today=date(2026, 11, 23), grace_days=14, warn_only=False
        )
        self.assertTrue(during["ok"])
        self.assertEqual(during["issues"], [])
        self.assertEqual(during["warnings"][0]["code"], "null_faction_memberships")

        # Day 14 is no longer "less than 14 days ago".
        after = evaluate_consistency(
            facts, today=date(2026, 11, 24), grace_days=14, warn_only=False
        )
        self.assertFalse(after["ok"])
        self.assertEqual(after["warnings"], [])
        self.assertEqual(after["issues"][0]["code"], "null_faction_memberships")

        held = evaluate_consistency(
            facts, today=date(2026, 11, 24), grace_days=14, warn_only=True
        )
        self.assertTrue(held["ok"])
        self.assertEqual(held["warnings"][0]["code"], "null_faction_memberships")
        self.assertIn("NULL_FACTION_WARN_ONLY", held["warnings"][0]["message"])

    def test_null_faction_warning_does_not_hide_other_failures(self) -> None:
        report = evaluate_consistency(
            self._facts(
                null_faction_memberships=14,
                current_knesset_start=date(2026, 11, 10),
                db_active_government=36,
            ),
            today=date(2026, 11, 17),
            grace_days=14,
            warn_only=False,
        )
        self.assertFalse(report["ok"])
        self.assertEqual(
            [issue["code"] for issue in report["issues"]],
            ["odata_db_government_mismatch"],
        )
        self.assertEqual(report["warnings"][0]["code"], "null_faction_memberships")

    def test_missing_coalition_flags_warn_when_government_active(self) -> None:
        warned = evaluate_consistency(
            self._facts(
                db_active_government=38,
                odata_current_government=38,
                active_knesset_coalition_factions=0,
            )
        )
        self.assertTrue(warned["ok"])
        self.assertEqual(warned["issues"], [])
        self.assertEqual(warned["warnings"][0]["code"], "missing_coalition_flags")
        self.assertIn("is_coalition=true", warned["warnings"][0]["message"])

        ok = evaluate_consistency(
            self._facts(
                db_active_government=38,
                odata_current_government=38,
                active_knesset_coalition_factions=4,
            )
        )
        self.assertTrue(ok["ok"])
        self.assertEqual(ok["warnings"], [])

        skipped = evaluate_consistency(
            self._facts(
                db_active_government=38,
                odata_current_government=38,
                active_knesset_coalition_factions=None,
            )
        )
        self.assertEqual(skipped["warnings"], [])

        no_gov = evaluate_consistency(
            self._facts(
                db_active_government=None,
                odata_current_government=None,
                active_government_open_appointments=None,
                active_knesset_coalition_factions=0,
            )
        )
        # No active government → coalition check is skipped (government missing
        # is its own hard failure when OData lookup succeeded with no number).
        codes = {warning["code"] for warning in no_gov["warnings"]}
        self.assertNotIn("missing_coalition_flags", codes)

    def test_null_faction_grace_days_env(self) -> None:
        previous = os.environ.get("NULL_FACTION_GRACE_DAYS")
        try:
            os.environ["NULL_FACTION_GRACE_DAYS"] = "21"
            self.assertEqual(null_faction_grace_days(), 21)
            os.environ["NULL_FACTION_GRACE_DAYS"] = "nope"
            self.assertEqual(null_faction_grace_days(), 14)
        finally:
            if previous is None:
                os.environ.pop("NULL_FACTION_GRACE_DAYS", None)
            else:
                os.environ["NULL_FACTION_GRACE_DAYS"] = previous
        self.assertFalse(
            null_factions_are_warning(
                None,
                today=date(2026, 11, 17),
                grace_days=14,
                warn_only=False,
            )
        )

    def test_boolean_odata_filter(self) -> None:
        rows = [
            {"KnessetNum": 26, "IsCurrent": True},
            {"KnessetNum": 25, "IsCurrent": False},
        ]
        filtered = apply_odata_filter(rows, "IsCurrent eq true")
        self.assertEqual(filtered, [rows[0]])
        both = apply_odata_filter(rows, "KnessetNum eq 26 and IsCurrent eq true")
        self.assertEqual(both, [rows[0]])


if __name__ == "__main__":
    unittest.main()
