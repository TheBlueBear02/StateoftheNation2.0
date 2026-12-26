"""Shabak monthly report: finding every month, reading its slides, reporting gaps."""

from __future__ import annotations

from datetime import date
from pathlib import Path

import pytest

import adapters.document as docmod
from adapters.base import FetchTask
from adapters.document import DocumentAdapter
from discover import DiscoveredDoc, _seed_candidate
from doc_cache import CachedDocument
from documents_registry import load_documents
from extractors.shabak_slides import extract_shabak_slides, read_attacks_total, read_killed
from models import Observation
from planner import PlanItem
from registry import load_registry
from run_office_kpi_pipeline import RunResult, attention_report

DOCS = load_documents()
SPEC = DOCS["shabak_monthly"]
ENTRIES = {e.key: e for e in load_registry()}
RED, BLUE, WHITE = (0.88, 0.31, 0.39), (0.04, 0.51, 0.75), (1.0,)
TODAY = date(2026, 12, 18)


def _w(text, x0, top, color=WHITE, height=10):
    return {"text": text, "x0": x0, "x1": x0 + 10, "top": top, "bottom": top + height,
            "non_stroking_color": color}


def _attack_words(headline="342"):
    return [_w(headline, 430, 60, height=40), _w("2026", 850, 390, height=15)] + [
        _w(n, 100, 200 + i * 20) for i, n in enumerate(("9", "252", "21", "58", "1", "1"))
    ]


def _casualty_words(labels=("לירפא", "יאמ", "ינוי")):
    # Numbers of the real June 2026 slide.
    return [
        _w("3", 250, 206),
        _w("12", 704, 119, BLUE), _w("9", 548, 187, BLUE), _w("8", 390, 210, BLUE),
        _w("1", 763, 371, RED), _w("0", 445, 394, RED), _w("0", 604, 394, RED),
        _w(labels[0], 402, 425), _w(labels[1], 568, 425), _w(labels[2], 729, 425),
    ]


def test_attacks_total_must_match_its_breakdown():
    text = "342 יממע רורט םייתועמשמ םיעוגיפ"
    assert read_attacks_total(_attack_words(), text) == 342
    assert read_attacks_total(_attack_words("343"), text) is None


def test_arrests_slide_is_not_attacks():
    # Total 259 = 31 + 13 + 215 adds up too, but nothing on the slide says attacks.
    words = [_w("259", 800, 60, height=40), _w("31", 1, 1), _w("13", 1, 2), _w("215", 1, 3)]
    assert read_attacks_total(words, "259 / 31 לארשי / 13 םילשורי / 215 ש\"ויא") is None


def test_killed_is_the_red_number_of_the_last_month():
    assert read_killed(_casualty_words(), "עוצפ") == 1


def test_killed_ignores_stale_month_labels():
    assert read_killed(_casualty_words(("ראוני", "ראורבפ", "ץרמ")), "עוצפ") == 1


def test_killed_not_read_when_colours_are_missing():
    words = [{**w, "non_stroking_color": WHITE} for w in _casualty_words()]
    assert read_killed(words, "עוצפ") is None


def test_reads_a_real_deck():
    path = Path(__file__).parent / "fixtures" / "shabak_monthly.pdf"
    doc = CachedDocument(
        sha256="x", url="https://example.com/a.pdf", path=path, edition="2025-08",
        doc_key=SPEC.key, content_type=None, fetched_at="", discover_method="seed",
    )
    obs = extract_shabak_slides(SPEC, doc, [ENTRIES[1], ENTRIES[14]], month=date(2025, 8, 1))
    assert {o.key: o.value for o in obs} == {1: 287, 14: 0}
    assert {o.method for o in obs} == {"table"}  # never auto-published


def test_seeds_cover_every_month_without_holes():
    got = sorted(
        _seed_candidate(u, SPEC.discover["edition_from"]).edition for u in SPEC.discover["seed_urls"]
    )
    start = date(2025, 7, 1)
    want = [f"{start.year + (6 + i) // 12}-{(6 + i) % 12 + 1:02d}" for i in range(len(got))]
    assert got == want


# ── Adapter ──────────────────────────────────────────────────────────────────


def _months(*skip):
    return [(date(2025, m, 28), 300.0) for m in range(7, 13)] + [
        (date(2026, m, 28), 300.0) for m in range(1, 8) if m not in skip
    ]


@pytest.fixture
def run_adapter(monkeypatch):
    monkeypatch.delenv("OFFICE_KPI_DOC_FIXTURES", raising=False)

    def go(editions, *, skip=(), force=False, fail=()):
        read = []

        def download(found, doc_key):
            if found.edition in fail:
                raise RuntimeError("blocked")
            read.append(found.edition)
            return found

        def extract(self, spec, cached, entries, *, since, today):
            return [Observation(e.key, since, 1.0, "1", cached.url, "table", 1.0, {}) for e in entries]

        monkeypatch.setattr(
            docmod, "discover_all",
            lambda *a: [DiscoveredDoc(f"https://example.com/{e}.pdf", e, "playwright") for e in editions],
        )
        monkeypatch.setattr(docmod, "download", download)
        monkeypatch.setattr(DocumentAdapter, "_extract", extract)
        adapter = DocumentAdapter(
            docs=DOCS, history_by_key={1: _months(*skip), 14: _months(*skip)}, force_refresh=force
        )
        tasks = [FetchTask(ENTRIES[k], since=date(2025, 8, 1)) for k in (1, 14)]
        error = None
        try:
            adapter.fetch(tasks, TODAY)
        except Exception as exc:  # noqa: BLE001
            error = exc
        return read, adapter.gaps, error

    return go


def test_fills_a_hole_behind_the_latest_month(run_adapter):
    read, gaps, _ = run_adapter(
        ["2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10"], skip=(6,)
    )
    assert read == ["2026-06", "2026-08", "2026-09", "2026-10"]
    assert gaps == {}  # November is not late yet


def test_complete_months_are_not_read_again(run_adapter):
    read, gaps, _ = run_adapter(["2026-05", "2026-07"])
    assert read == []
    assert gaps[1] == [date(2026, 8, 1), date(2026, 9, 1), date(2026, 10, 1)]
    read, _, _ = run_adapter(["2026-05", "2026-07"], force=True)
    assert read == ["2026-05", "2026-07"]


def test_failed_download_is_reported_as_a_gap(run_adapter):
    _, gaps, _ = run_adapter(["2026-08", "2026-09", "2026-10"], fail=("2026-09",))
    assert gaps == {1: [date(2026, 9, 1)], 14: [date(2026, 9, 1)]}


def test_gaps_are_kept_when_nothing_was_found(run_adapter):
    _, gaps, error = run_adapter(["2024-01"])
    assert error is not None and len(gaps[14]) == 3


def test_attention_report_names_the_missing_months():
    item = PlanItem(ENTRIES[1], None, None, None, "check", "in_window")
    report = attention_report(RunResult(items=[item], gaps={1: [date(2026, 6, 1)]}), 0)
    assert "2026-06" in report and "פיגועים" in report
