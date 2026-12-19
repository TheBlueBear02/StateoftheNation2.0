"""Ben Gurion passengers: real summary pages from the IAA monthly reports (one page each)."""

from __future__ import annotations

from dataclasses import replace
from datetime import date

import pytest

import adapters.document as document
import discover
from adapters.base import AdapterError, FetchTask
from adapters.document import DocumentAdapter, enabled_doc_keys
from conftest import FIXTURES
from doc_cache import CachedDocument
from documents_registry import load_documents
from extractors.pdf_table import extract_pdf_table, find_international_passengers, read_pages
from models import Candidate, Observation
from registry import load_registry
from run_office_kpi_pipeline import run
from store import OfflineStore
from validate import validate

SPEC = load_documents()["iaa_monthly_stats"]
ENTRY = next(e for e in load_registry() if e.key == 30)

PAGES = {
    "2022-01": 420_438,    # IAA left out the % changes (too large)
    "2025-11": 1_396_129,  # rows wrapped over several lines
    "2026-11": 1_437_329,  # unreadable Hebrew, dots drawn over the digits
}


def cached(edition: str) -> CachedDocument:
    return CachedDocument(
        sha256="x", url=f"https://example.org/{edition}.pdf", path=FIXTURES / f"iaa_{edition}.pdf",
        edition=edition, doc_key=SPEC.key, content_type=None, fetched_at="", discover_method="local",
    )


def extract(edition: str, history=None, doc=None):
    return extract_pdf_table(
        SPEC, doc or cached(edition), [ENTRY],
        since=date(2021, 1, 1), today=date(2026, 12, 19), history_by_key={30: history or []},
    )


@pytest.mark.parametrize("edition, value", PAGES.items())
def test_reads_international_passengers(edition, value):
    [obs] = extract(edition)
    assert (obs.value, obs.method, obs.confidence) == (value, "table", 1.0)
    assert obs.period == date(int(edition[:4]), int(edition[5:]), 1)
    assert obs.raw_value in obs.evidence["quote"]


def test_never_falls_back_to_aircraft_or_changed_numbers():
    text = read_pages(FIXTURES / "iaa_2026-11.pdf", 1)[0]
    assert find_international_passengers(text).current == 1_437_329
    assert find_international_passengers(text.replace("1,437,329", "1,437,328")) is None
    no_passengers = "\n".join(line for line in text.splitlines() if "1,437,329" not in line)
    assert find_international_passengers(no_passengers) is None


def test_file_under_the_wrong_month_goes_to_review():
    [ok] = extract("2026-11", [(date(2025, 11, 1), 1_396_129.0)])
    [wrong] = extract("2026-11", [(date(2025, 11, 1), 1_794_242.0)])
    assert ok.confidence == 1.0
    assert wrong.confidence < 0.9


def test_wrong_year_is_refused():
    with pytest.raises(AdapterError, match="another year"):
        extract("2024-11", doc=replace(cached("2026-11"), edition="2024-11"))


def test_discovery_takes_a_missing_year_from_the_heading(monkeypatch):
    html = """
      <h2>דו"חות פעילות חודשיים לשנת 2026</h2>
      <a href="/media/a/דוח-חודשי-נובמבר-2026-מונגש-עברית.pdf"><span>נובמבר</span></a>
      <h2>דו"חות פעילות חודשיים לשנת 2024</h2>
      <a href="/media/b/דוח-חודשי-אוגוסט-עברית-מונגש-מוקטן.pdf">אוגוסט</a>
      <a href="/media/c/דוח-חודשי-ינואר-24-עברית.pdf">ינואר</a>
      <h2>דו"חות פעילות שנתיים</h2>
      <a href="/media/d/דוח-שנתי2025-עברית-מונגש.pdf">לחצו כאן</a>
    """ + " " * 400

    class Page:
        text = html

        def raise_for_status(self):
            pass

    monkeypatch.setattr(discover.SESSION, "get", lambda *a, **k: Page())
    found = {d.url.rsplit("/", 2)[-2]: d.edition for d in discover.discover_all(SPEC, date(2026, 12, 19))}
    assert found == {"a": "2026-11", "b": "2024-08", "c": "2024-01", "d": "2025"}


def test_no_download_when_there_is_no_new_report(monkeypatch):
    catalog = [discover.DiscoveredDoc("https://example.org/nov.pdf", "2026-11", "page_scrape")]
    monkeypatch.setattr(document, "discover_all", lambda *a: catalog)
    monkeypatch.setattr(document, "download", lambda *a: pytest.fail("downloaded a known month"))
    adapter = DocumentAdapter(history_by_key={30: [(date(2026, 11, 1), 1_437_329.0)]})
    assert adapter.fetch([FetchTask(ENTRY, since=date(2026, 11, 1))], date(2027, 1, 5)) == []


def test_unreadable_report_is_reported_as_missing(monkeypatch):
    catalog = [discover.DiscoveredDoc("https://example.org/nov.pdf", "2026-11", "page_scrape")]
    monkeypatch.setattr(document, "discover_all", lambda *a: catalog)
    monkeypatch.setattr(document, "download", lambda *a: cached("2026-11"))
    monkeypatch.setattr("extractors.pdf_table.read_pages", lambda *a: ["new layout"])
    adapter = DocumentAdapter()
    assert adapter.fetch([FetchTask(ENTRY, since=date(2026, 11, 1))], date(2027, 1, 10)) == []
    assert date(2026, 11, 1) in adapter.gaps[30]


def test_dry_run_stores_no_files(monkeypatch):
    catalog = [discover.DiscoveredDoc("https://example.org/nov.pdf", "2026-11", "page_scrape")]
    monkeypatch.setattr(document, "discover_all", lambda *a: catalog)
    monkeypatch.setattr(document, "download", lambda *a: cached("2026-11"))
    monkeypatch.setattr(document, "persist_to_store", lambda *a: pytest.fail("stored a file"))
    adapter = DocumentAdapter(store=object(), save_documents=False)
    [obs] = adapter.fetch([FetchTask(ENTRY, since=date(2026, 11, 1))], date(2026, 12, 19))
    assert obs.value == 1_437_329


@pytest.mark.parametrize("approved, publishes", [(False, False), (True, True)])
def test_publishes_by_itself_after_the_first_approval(approved, publishes):
    obs = Observation(key=30, period=date(2026, 11, 1), value=1_437_329, source_url="u", method="table")
    cand = Candidate(obs, 30, date(2026, 11, 1), "01.11.2026", "new", None)
    validate(cand, ENTRY, [], date(2026, 12, 19), table_approved=approved)
    assert cand.auto_publish is publishes


def test_documents_setting_can_list_sources(monkeypatch):
    for value, keys in {"": None, "true": None, "false": None, "iaa_monthly_stats, x": {"iaa_monthly_stats", "x"}}.items():
        monkeypatch.setenv("OFFICE_KPI_DOCUMENTS", value)
        assert enabled_doc_keys() == keys


def test_listed_source_runs_and_other_documents_stay_off(monkeypatch):
    monkeypatch.setenv("OFFICE_KPI_DOCUMENTS", "iaa_monthly_stats")
    entries = [e for e in load_registry() if e.adapter_family == "document"]
    result = run(
        OfflineStore(), entries, date(2026, 12, 19), plan_only=True, adapters={"document": DocumentAdapter()}
    )
    assert [it.entry.key for it in result.items if it.due] == [30]
