"""Police yearbook indexes read from their tables and charts, never from the LLM."""

from __future__ import annotations

from datetime import date
from pathlib import Path

import adapters.document as docmod
import pytest
from adapters.document import DocumentAdapter
from doc_cache import CachedDocument
from documents_registry import load_documents
from extractors.police_tables import (
    READERS,
    extract_police_tables,
    read_officers_left,
    read_severe_accidents,
    read_women_murdered,
)
from registry import load_registry

SPEC = load_documents()["police_yearbook"]
ENTRIES = {e.key: e for e in load_registry()}
YEARS = (2025, 2024, 2023, 2022, 2021, 2020, 2019)
TOTAL = (46, 35, 32, 23, 27, 29, 17)
PARTNER = (9, 9, 11, 9, 6, 14, 5)
# As printed in the 2025 edition, where 2024 and 2022 are off by one.
OTHER = (37, 25, 21, 15, 21, 15, 12)


def _line(values, top, label=()):
    ws = [{"text": str(v), "x0": 60 + 30 * i, "x1": 68 + 30 * i, "top": top, "bottom": top + 8}
          for i, v in enumerate(values)]
    return ws + [{"text": t[::-1], "x0": 300 + 20 * i, "x1": 315 + 20 * i, "top": top, "bottom": top + 8}
                 for i, t in enumerate(label)]


def _table(total=TOTAL, years=YEARS):
    return (
        _line(years, 400)
        + _line(total, 416, ("כללי", "-", "נשים", "רצח", "קורבנות"))
        + _line(PARTNER, 432, ("זוג", "בן", "נשים", "רצח"))
        + _line(OTHER, 552, ("סה", "שונים"))
    )


def test_reads_each_value_under_its_year():
    assert read_women_murdered(_table()) == dict(zip(YEARS, TOTAL))


def test_column_order_does_not_matter():
    flipped = read_women_murdered(_table(years=tuple(reversed(YEARS))))
    assert flipped == dict(zip(reversed(YEARS), TOTAL))


def test_rejects_a_total_that_its_parts_do_not_support():
    assert read_women_murdered(_table(total=(49, *TOTAL[1:]))) == {}


def _doc(name, edition):
    return CachedDocument(
        sha256="x", url="https://example.com/y.pdf", path=Path(__file__).parent / "fixtures" / name,
        edition=edition, doc_key=SPEC.key, content_type=None, fetched_at="", discover_method="seed",
    )


def test_reads_a_real_yearbook():
    obs = extract_police_tables(
        SPEC, _doc("police_yearbook_2023.pdf", "2023"), [ENTRIES[18]],
        since=date(2017, 1, 1), today=date(2026, 12, 18),
    )
    assert {o.period.year: o.value for o in obs} == {
        2023: 33, 2022: 24, 2021: 27, 2020: 29, 2019: 17, 2018: 29, 2017: 21,
    }
    assert {o.method for o in obs} == {"table"}


def test_never_falls_back_to_the_llm(monkeypatch):
    monkeypatch.setattr(docmod, "extract_police_tables", lambda *a, **k: [])
    monkeypatch.setattr(docmod, "extract_pdf_llm", lambda *a, **k: pytest.fail("LLM was asked"))
    adapter = DocumentAdapter(docs={SPEC.key: SPEC})
    got = adapter._extract(
        SPEC, _doc("police_yearbook.pdf", "2023"), [ENTRIES[18]],
        since=date(2023, 1, 1), today=date(2026, 12, 18),
    )
    assert got == []


# The six pages of the 2025 edition that hold these series, checked by eye against the page.
NEW_2025 = {
    90: [38.1, 37.6, 35.3, 32.7, 30.4, 32.0, 31.3, 30.8, 28.8, 28.3],
    91: [8606, 8592, 7740, 5927, 6333],
    92: [957, 929, 1059, 1160, 1077, 1513, 2124, 1854, 1861, 2282],
    93: [1617, 1514, 1742, 1804, 2178],
    95: [2064, 2314, 2086, 2061, 1726, 1938, 1915, 1909, 1914, 1854],
    94: [840520, 1209634, 1125979, 1242565, 1423775, 1240387, 1201322, 986058, 1090894, 1459604],
}


def test_reads_the_2025_charts_and_tables():
    obs = extract_police_tables(
        SPEC, _doc("police_yearbook_2025_pages.pdf", "2025"), [ENTRIES[k] for k in NEW_2025],
        since=date(2016, 1, 1), today=date(2026, 12, 19),
    )
    got = {k: [o.value for o in obs if o.key == k] for k in NEW_2025}
    assert got == NEW_2025
    assert {o.period.year for o in obs if o.key == 91} == set(range(2021, 2026))


def _chart(rows):
    """Words of a ten-year chart from (top, values, colour) lines."""
    out = []
    for top, values, colour in rows:
        out += [{"text": str(v), "x0": 60 + 40 * i, "x1": 80 + 40 * i, "top": top, "bottom": top + 8,
                 "non_stroking_color": colour} for i, v in enumerate(values)]
    return out


def test_rejects_totals_that_their_parts_do_not_support():
    title = [{"text": t, "x0": 60 + 50 * i, "x1": 100 + 50 * i, "top": 10, "bottom": 18}
             for i, t in enumerate(("תאונות", "חמורות", "קשות"))]
    years = list(range(2017, 2027))
    good = _chart([(50, ["2,000"] * 10, 0), (70, [400] * 10, 0), (90, ["1,600"] * 10, 0), (110, years, 0)])
    assert read_severe_accidents(title + good) == dict.fromkeys(years, 2000)
    bad = _chart([(50, ["2,000"] * 10, 0), (70, [400] * 10, 0), (90, ["1,500"] * 10, 0), (110, years, 0)])
    assert read_severe_accidents(title + bad) == {}


def test_leavers_need_the_total_of_the_reasons_chart():
    title = [{"text": t, "x0": 60 + 50 * i, "x1": 100 + 50 * i, "top": 10, "bottom": 18}
             for i, t in enumerate(("גיוסים", "שחרורים", "קבע"))]
    years = list(range(2017, 2027))
    chart = _chart([(50, range(901, 911), "red"), (70, range(801, 811), "blue"), (90, years, "black")])
    assert read_officers_left(title + chart) == {}
    total = _chart([(200, [810], "black")])
    assert read_officers_left(title + chart + total) == dict(zip(years, range(801, 811)))


def _adapter(history=None):
    return DocumentAdapter(docs={SPEC.key: SPEC}, history_by_key=history or {})


def test_every_table_index_is_registered_and_skips_the_llm():
    fields = {k: v["field"] for k, v in SPEC.indexes.items() if v.get("field")}
    assert set(fields) == {18, *NEW_2025}
    assert set(fields.values()) == set(READERS)
    assert all(SPEC.indexes[k].get("layout_only") for k in fields)


def test_an_older_edition_does_not_undo_published_years():
    """The 2023 edition prints 24 and 33 for 2022 and 2023; police later revised both."""
    published = [(date(y, 1, 1), v) for y, v in ((2021, 27), (2022, 23), (2023, 32), (2024, 35))]
    read = _adapter({18: published})._extract(
        SPEC, _doc("police_yearbook_2023.pdf", "2023"), [ENTRIES[18]],
        since=date(2020, 1, 1), today=date(2026, 12, 27),
    )
    assert {o.period.year: o.value for o in read} == {2020: 29}


def test_the_newest_edition_may_revise_published_years():
    read = _adapter({18: [(date(2022, 1, 1), 23)]})._extract(
        SPEC, _doc("police_yearbook_2023.pdf", "2023"), [ENTRIES[18]],
        since=date(2022, 1, 1), today=date(2026, 12, 27),
    )
    assert {o.period.year: o.value for o in read} == {2022: 24, 2023: 33}


def test_a_table_that_cannot_be_read_is_reported(monkeypatch):
    monkeypatch.setattr(docmod, "extract_police_tables", lambda *a, **k: [])
    doc = _doc("police_yearbook_2023.pdf", "2023")
    missing = _adapter()
    missing._extract(SPEC, doc, [ENTRIES[18]], since=date(2022, 1, 1), today=date(2026, 12, 27))
    assert missing.gaps == {18: [date(2023, 1, 1)]}
    known = _adapter({18: [(date(2023, 1, 1), 32)]})
    known._extract(SPEC, doc, [ENTRIES[18]], since=date(2022, 1, 1), today=date(2026, 12, 27))
    assert known.gaps == {}
