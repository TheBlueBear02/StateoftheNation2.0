"""Unit tests for knesset position snapshots used by site-update diffs."""

from __future__ import annotations

import sys
import unittest
from pathlib import Path
from types import ModuleType
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

# emit_site_updates imports supabase only for typing the Client argument.
if "supabase" not in sys.modules:
    _supabase_stub = ModuleType("supabase")
    _supabase_stub.Client = object  # type: ignore[attr-defined]
    sys.modules["supabase"] = _supabase_stub

from emit_site_updates import (  # noqa: E402
    _fetch_all_rows,
    committee_change_facts,
    snapshot_knesset_positions,
)


class _Result:
    def __init__(self, data: list[dict[str, Any]]) -> None:
        self.data = data


class _Query:
    def __init__(self, rows: list[dict[str, Any]]) -> None:
        self._rows = rows
        self._start = 0
        self._end = len(rows) - 1 if rows else -1

    def select(self, _columns: str) -> _Query:
        return self

    def range(self, start: int, end: int) -> _Query:
        self._start = start
        self._end = end
        return self

    def execute(self) -> _Result:
        if self._end < self._start:
            return _Result([])
        # Inclusive end index, matching PostgREST .range behavior.
        return _Result(self._rows[self._start : self._end + 1])


class _FakeSupabase:
    def __init__(self, tables: dict[str, list[dict[str, Any]]]) -> None:
        self._tables = tables

    def table(self, name: str) -> _Query:
        return _Query(list(self._tables.get(name, [])))


class SnapshotPaginationTests(unittest.TestCase):
    def test_fetch_all_rows_pages_past_1000(self) -> None:
        rows = [{"id": i} for i in range(2503)]
        sb = _FakeSupabase({"demo": rows})
        fetched = _fetch_all_rows(sb, "demo", "id")
        self.assertEqual(len(fetched), 2503)
        self.assertEqual(fetched[0]["id"], 0)
        self.assertEqual(fetched[-1]["id"], 2502)

    def test_snapshot_includes_memberships_beyond_default_cap(self) -> None:
        memberships = [
            {
                "knesset_position_id": i,
                "person_id": i,
                "start_date": "2026-11-10",
                "end_date": None,
                "duty_desc": None,
            }
            for i in range(1205)
        ]
        appointments = [
            {
                "knesset_position_id": 10_000 + i,
                "person_id": i,
                "office_id": 1,
                "start_date": "2026-12-10",
                "end_date": None,
                "duty_desc": "שר",
                "is_current": True,
            }
            for i in range(1101)
        ]
        sb = _FakeSupabase(
            {
                "knesset_memberships": memberships,
                "minister_appointments": appointments,
            }
        )
        snap = snapshot_knesset_positions(sb)
        self.assertEqual(len(snap["memberships"]), 1205)
        self.assertEqual(len(snap["appointments"]), 1101)
        self.assertIn("1204", snap["memberships"])
        self.assertIn("11100", snap["appointments"])
        self.assertEqual(snap["memberships"]["0"]["person_id"], 0)
        self.assertEqual(snap["appointments"]["11100"]["is_current"], True)

    def test_snapshot_failure_returns_empty_maps(self) -> None:
        class Boom:
            def table(self, _name: str) -> None:
                raise RuntimeError("storage locked")

        snap = snapshot_knesset_positions(Boom())  # type: ignore[arg-type]
        self.assertEqual(snap, {"memberships": {}, "appointments": {}})


class CommitteeChangeFactTests(unittest.TestCase):
    def test_agenda_inserts_are_a_change_and_updates_alone_are_not(self) -> None:
        quiet = committee_change_facts(
            {"steps": {"session_items": {"inserted": 0, "updated": 4}}},
            knesset_num=26,
        )
        self.assertIsNone(quiet)
        facts = committee_change_facts(
            {
                "steps": {
                    "session_items": {
                        "inserted": 2,
                        "sample_names": ["חוק א", "", "חוק ב"],
                    }
                }
            },
            knesset_num=26,
        )
        assert facts is not None
        self.assertEqual(facts["knesset_num"], 26)
        self.assertEqual(facts["new_agenda_item_count"], 2)
        self.assertEqual(facts["new_session_count"], 0)
        self.assertEqual(facts["new_agenda_items"], ["חוק א", "חוק ב"])


if __name__ == "__main__":
    unittest.main()
