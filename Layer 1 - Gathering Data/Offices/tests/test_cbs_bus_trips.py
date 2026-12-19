"""Bus trips: the real CBS yearbook tables (editions 2025 and 2026)."""

from __future__ import annotations

from datetime import date

import openpyxl
import pytest

import discover
from adapters.base import AdapterError
from conftest import FIXTURES
from doc_cache import CachedDocument
from documents_registry import load_documents
from extractors.xlsx_sections import extract_xlsx_sections, read_section
from registry import load_registry

SPEC = load_documents()["cbs_public_transport_validations"]
ENTRY = next(e for e in load_registry() if e.key == 31)
BUS = "BUS SERVICES ON SCHEDULED LINES"


def rows_of(edition: str) -> list[tuple]:
    wb = openpyxl.load_workbook(FIXTURES / f"cbs_validations_{edition}.xlsx", data_only=True)
    return list(wb.worksheets[0].iter_rows(values_only=True))


def extract(edition: str, since=date(2015, 1, 1)):
    doc = CachedDocument(
        sha256="x", url="https://example.org/st19_12.xlsx", path=FIXTURES / f"cbs_validations_{edition}.xlsx",
        edition=edition, doc_key=SPEC.key, content_type=None, fetched_at="", discover_method="local",
        page_url="https://example.org/yearbook",
    )
    return extract_xlsx_sections(SPEC, doc, [ENTRY], since=since, today=date(2026, 12, 19))


def test_reads_bus_totals_and_matches_the_site():
    obs = {o.period.year: o for o in extract("2026")}
    assert {y: o.value for y, o in obs.items()} == {
        2020: 483_760_000,
        2021: 586_234_000,
        2022: 681_710_000,  # as on the site
        2023: 721_045_000,  # as on the site; the year cell reads "2023(3)"
        2024: 769_800_000,
        2025: 780_922_000,
    }
    assert obs[2025].raw_value == "780922065" and obs[2025].raw_value in obs[2025].evidence["quote"]
    assert obs[2025].source_url == "https://example.org/yearbook"
    assert obs[2025].method == "table"


def test_both_editions_agree():
    old = {o.period: o.value for o in extract("2025")}
    new = {o.period: o.value for o in extract("2026")}
    assert old.pop(date(2019, 1, 1)) == 772_969_000  # only the 2025 edition has it
    assert len(old) == 5 and all(new[p] == v for p, v in old.items())


def test_sections_are_not_mixed():
    rail = read_section(rows_of("2026"), "JERUSALEM LIGHT RAIL", "סך הכל", 2024)
    assert rail[2025][0] == 29_921_968 and sorted(rail) == [2024, 2025]


def test_an_old_row_that_does_not_add_up_only_matters_if_used():
    # CBS's own 2021 light-rail row is 3 million short of its total.
    with pytest.raises(AdapterError, match="2021: the parts add up"):
        read_section(rows_of("2026"), "JERUSALEM LIGHT RAIL", "סך הכל")


def test_wrong_numbers_or_layout_raise():
    rows = [tuple(780_922_165 if c == 780_922_065 else c for c in r) for r in rows_of("2026")]
    with pytest.raises(AdapterError, match="add up"):
        read_section(rows, BUS, "סך הכל")
    with pytest.raises(AdapterError, match="not found"):
        read_section(rows_of("2026"), "BUSES", "סך הכל")
    with pytest.raises(AdapterError, match="column"):
        read_section(rows_of("2026"), BUS, "סהכ")


def test_finds_the_table_by_title_in_the_newest_yearbook(monkeypatch):
    def fake_list(site, folder, what):
        if folder == "DocLib/2026":
            return [{"Name": "19.ShnatonTransportandRoadSafety", "ServerRelativeUrl": "/d/2026/19"},
                    {"Name": "18.ShnatonEnergy", "ServerRelativeUrl": "/d/2026/18"}]
        if folder == "/d/2026/19":
            title = "19.12 תיקופי נסיעות בשירותי תחבורה ציבורית בישראל, לפי פרופיל נוסע"
            return [{"Name": "st19_03.xlsx", "ServerRelativeUrl": "/d/3.xlsx",
                     "ListItemAllFields": {"Title": "19.3 שירותי אוטובוסים בקווים קבועים"}},
                    {"Name": "st19_12.pdf", "ServerRelativeUrl": "/d/12.pdf", "ListItemAllFields": {"Title": title}},
                    {"Name": "st19_12.xlsx", "ServerRelativeUrl": "/d/12.xlsx", "ListItemAllFields": {"Title": title}}]
        return []  # the 2027 yearbook isn't out yet

    monkeypatch.setattr(discover, "_sharepoint_list", fake_list)
    monkeypatch.setattr(discover, "_public_page", lambda template, year: f"page-{year}")
    found = discover.discover(SPEC, date(2027, 3, 1))
    assert (found.url, found.edition, found.page_url) == ("https://www.cbs.gov.il/d/12.xlsx", "2026", "page-2026")
