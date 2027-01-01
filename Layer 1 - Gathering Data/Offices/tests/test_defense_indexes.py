"""add_defense_indexes.sql: unbroken series of 9+ years, a source per value, in step with the registry."""

import re
from datetime import date
from pathlib import Path

from adapters.base import FetchTask
from registry import load_registry
from replay import ReplayWorldbank

SQL = (Path(__file__).resolve().parents[1] / "add_defense_indexes.sql").read_text(encoding="utf-8")
POINT = re.compile(r"^    \('([^']+)', (\d{4}), ([\d.]+), '((?:[^']|'')+)', '(https://[^']+)'\)", re.M)
ENTRIES = {e.name: e for e in load_registry() if 120 <= e.key <= 125}


def _series() -> dict[str, dict[int, float]]:
    out: dict[str, dict[int, float]] = {}
    for name, year, value, _quote, _url in POINT.findall(SQL):
        assert int(year) not in out.setdefault(name, {}), f"{name} {year} twice"
        out[name][int(year)] = float(value)
    return out


def test_every_index_has_nine_years_without_gaps():
    series = _series()
    assert set(series) == set(ENTRIES) and len(series) == 6
    for name, points in series.items():
        years = sorted(points)
        assert len(years) >= 9, name
        assert years == list(range(years[0], years[-1] + 1)), name


def test_defence_spending_matches_world_bank():
    entry = next(e for e in ENTRIES.values() if e.adapter_family == "worldbank")
    task = FetchTask(entry=entry, since=date(2009, 1, 1))
    got = {o.period.year: o.value for o in ReplayWorldbank().fetch([task], date(2027, 1, 1))}
    assert got == _series()[entry.name]
