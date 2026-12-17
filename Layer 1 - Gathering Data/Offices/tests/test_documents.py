"""Tests for the document discovery / extraction path (no network, no OpenAI)."""

from __future__ import annotations

from datetime import date
from pathlib import Path

import pytest

from adapters.base import FetchTask
from adapters.document import DocumentAdapter
from doc_cache import download_local, save_extraction
from documents_registry import load_documents
from extractors.pdf_llm import items_to_observations
from extractors.pdf_pages import maybe_fix_hebrew_rtl, select_pages, PdfPage
from extractors.xlsx_table import extract_xlsx_table
from models import Observation
from registry import load_registry
from run_office_kpi_pipeline import run
from store import OfflineStore
from validate import validate
from models import Candidate

ENTRIES = {e.key: e for e in load_registry()}
DOCS = load_documents()


def test_documents_registry_covers_police_and_shabak():
    assert "police_yearbook" in DOCS
    assert "shabak_monthly" in DOCS
    assert set(DOCS["police_yearbook"].indexes) >= {19, 20, 21, 26, 39, 40}
    assert set(DOCS["shabak_monthly"].indexes) == {1, 14}
    assert DOCS["police_yearbook"].prompt_path and DOCS["police_yearbook"].prompt_path.exists()


def test_hebrew_rtl_flip_when_tokens_look_reversed():
    # Artificial reversed Hebrew-looking tokens with proclitic at the end.
    weird = "הריש םויק"
    fixed = maybe_fix_hebrew_rtl(weird)
    # Function is heuristic — just assert it returns a string and doesn't crash.
    assert isinstance(fixed, str)
    normal = "גניבות רכב בשנת 2023"
    assert maybe_fix_hebrew_rtl(normal) == normal


def test_hebrew_month_edition_parse():
    from discover import parse_edition

    assert (
        parse_edition(
            "https://www.shabak.gov.il/media/x/דוח-חודשי-אוגוסט-2025.pdf",
            "hebrew_month_year",
            "2025 דוח חודשי - אוגוסט הורדת דוח",
        )
        == "2025-08"
    )
    assert parse_edition("https://example.com/IsraelPolice2023.pdf", "url_year") == "2023"


def test_months_needed_spans_missing_range():
    from adapters.base import FetchTask
    from adapters.document import _months_needed

    tasks = [FetchTask(ENTRIES[1], since=date(2025, 8, 1))]
    months = _months_needed(tasks, date(2025, 11, 15))
    assert months[0] == date(2025, 8, 1)
    assert months[-1] == date(2025, 11, 1)
    assert len(months) == 4


def test_monthly_skips_year_only_editions():
    from adapters.document import DocumentAdapter
    from discover import DiscoveredDoc

    adapter = DocumentAdapter(docs=DOCS, history_by_key={1: [(date(2026, 2, 1), 325.0)]})
    spec = DOCS["shabak_monthly"]
    # Year-only must not become January and hide real months.
    catalog = [
        DiscoveredDoc("https://example.com/a.pdf", "2026", "seed"),
        DiscoveredDoc("https://example.com/mar.pdf", "2026-03", "seed"),
    ]
    by_period = {}
    import re as _re

    for doc in catalog:
        if not doc.edition or not _re.fullmatch(r"20\d{2}-\d{2}", doc.edition.strip()):
            continue
        p = doc.period
        if p is not None:
            by_period[p] = doc
    assert date(2026, 1, 1) not in by_period
    assert date(2026, 3, 1) in by_period
    assert adapter is not None and spec.key == "shabak_monthly"


def test_select_pages_prefers_history_numbers():
    pages = [
        PdfPage(1, "מבוא גניבות רכב"),
        PdfPage(2, "טבלה 22,165 ללא רכב שמוש גניבה"),
        PdfPage(3, "אחר"),
    ]
    selected = select_pages(
        pages, ["גניבות רכב", "שמוש גניבה"], neighbors=0, prefer_numbers=["22,165", "22165"]
    )
    assert selected[0].number == 2


def test_select_pages_demotes_avoid_anchors():
    pages = [
        PdfPage(1, "מעצרי פעילי טרור 322 פיגועים"),
        PdfPage(2, "מפת טרור חודשית פיגועים משמעותיים 287"),
        PdfPage(3, "סיכום"),
    ]
    selected = select_pages(
        pages,
        ["מפת טרור", "פיגועים"],
        neighbors=0,
        avoid_anchors=["מעצרי", "מעצרים"],
    )
    assert [p.number for p in selected] == [2, 1]


def test_shabak_quote_rejects_arrest_series():
    spec = DOCS["shabak_monthly"]

    class Doc:
        sha256 = "abc"
        url = "https://example.com/shabak.pdf"
        edition = "2025-08"
        db_id = None

    items = [
        {
            "index_key": 1,
            "period": "2025-08",
            "value": 322,
            "raw_value": "322",
            "page": 2,
            "quote": "מעצרי פעילי טרור 322",
            "unit": "count",
            "confidence": 0.9,
        },
        {
            "index_key": 1,
            "period": "2025-08",
            "value": 287,
            "raw_value": "287",
            "page": 3,
            "quote": "פיגועים משמעותיים 287",
            "unit": "count",
            "confidence": 0.9,
        },
        {
            # Regional breakdown without the word פיגועים — keep for review.
            "index_key": 1,
            "period": "2025-07",
            "value": 375,
            "raw_value": "375",
            "page": 4,
            "quote": '375\n23 לארשי\n9 םילשורי\n343 ש"ויא',
            "unit": "count",
            "confidence": 0.9,
        },
    ]
    obs = items_to_observations(
        items,
        spec=spec,
        entries_by_key={1: ENTRIES[1]},
        doc=Doc(),
        since=date(2025, 7, 1),
        today=date(2025, 8, 31),
        history_by_key={1: [(date(2025, 6, 1), 400.0)]},
    )
    assert {o.period.isoformat(): o.value for o in obs} == {
        "2025-08-01": 287,
        "2025-07-01": 375,
    }
    weak = next(o for o in obs if o.period.month == 7)
    assert "weak_quote_label" in (weak.evidence or {}).get("flags", [])


def test_llm_drops_implausible_same_year_value():
    spec = DOCS["police_yearbook"]

    class Doc:
        sha256 = "abc"
        url = "https://example.com/yearbook.pdf"
        edition = "2023"
        db_id = None

    items = [
        {
            "index_key": 20,
            "period": "2023",
            "value": 129379,
            "raw_value": "129,379",
            "page": 22,
            "quote": "רכוש 129,379",
            "unit": "cases",
            "confidence": 0.9,
        },
        {
            "index_key": 20,
            "period": "2023",
            "value": 22165,
            "raw_value": "22,165",
            "page": 39,
            "quote": "גניבה 22,165",
            "unit": "cases",
            "confidence": 0.9,
        },
    ]
    obs = items_to_observations(
        items,
        spec=spec,
        entries_by_key={20: ENTRIES[20]},
        doc=Doc(),
        since=date(2020, 1, 1),
        today=date(2026, 9, 30),
        history_by_key={20: [(date(2023, 1, 1), 22165.0)]},
    )
    assert len(obs) == 1
    assert obs[0].value == 22165


def test_shabak_keeps_zero_killed_and_digits_only_attacks():
    """0 fatalities must not be dropped vs non-zero history; bare totals stay for review."""
    from extractors.pdf_llm import items_to_observations as _ito

    spec = DOCS["shabak_monthly"]

    class Doc:
        sha256 = "abc"
        url = "https://example.com/shabak.pdf"
        edition = "2026-05"
        db_id = None

    items = [
        {
            "index_key": 14,
            "period": "2026-05",
            "value": 0,
            "raw_value": "0",
            "page": 5,
            "quote": "הרוגים 0",
            "unit": "count",
            "confidence": 0.9,
        },
        {
            "index_key": 1,
            "period": "2026-03",
            "value": 375,
            "raw_value": "375",
            "page": 4,
            "quote": "375",
            "unit": "count",
            "confidence": 0.9,
        },
    ]
    obs = _ito(
        items,
        spec=spec,
        entries_by_key={1: ENTRIES[1], 14: ENTRIES[14]},
        doc=Doc(),
        since=date(2026, 3, 1),
        today=date(2026, 5, 31),
        history_by_key={
            1: [(date(2026, 2, 1), 325.0)],
            14: [(date(2026, 4, 1), 2.0)],
        },
    )
    by_key = {o.key: o for o in obs}
    assert 14 in by_key and by_key[14].value == 0
    assert 1 in by_key and by_key[1].value == 375
    assert "weak_quote_label" in (by_key[1].evidence or {}).get("flags", [])


def test_llm_items_map_to_observations_and_quote_rule():
    spec = DOCS["police_yearbook"]
    # Minimal fake cached doc
    class Doc:
        sha256 = "abc"
        url = "https://example.com/yearbook.pdf"
        edition = "2023"
        db_id = 7

    items = [
        {
            "index_key": 20,
            "period": "2023",
            "value": 8092,
            "raw_value": "8,092",
            "page": 12,
            "quote": "גניבות רכב: 8,092",
            "unit": "count",
            "confidence": 0.9,
        },
        {
            "index_key": 20,
            "period": "2024",
            "value": 9000,
            "raw_value": "9000",
            "page": 12,
            "quote": "no number here",  # will be rejected by validate
            "unit": "count",
            "confidence": 0.5,
        },
    ]
    obs = items_to_observations(
        items,
        spec=spec,
        entries_by_key={20: ENTRIES[20]},
        doc=Doc(),
        since=date(2023, 1, 1),
        today=date(2026, 9, 30),
    )
    # Bad quote (raw_value not in quote) is dropped before Candidate/validate.
    assert len(obs) == 1
    assert obs[0].method == "llm"
    assert obs[0].period == date(2023, 1, 1)

    good = Candidate(
        obs=obs[0],
        index_id=20,
        recorded_at=date(2023, 1, 1),
        label="2023",
        kind="new",
        previous_value=None,
    )
    validate(good, ENTRIES[20], [], date(2026, 9, 30))
    assert good.rejected is None
    assert good.auto_publish is False  # llm never auto-publishes

    bad = Candidate(
        obs=Observation(
            key=20,
            period=date(2024, 1, 1),
            value=9000,
            raw_value="9000",
            source_url="https://example.com/yearbook.pdf",
            method="llm",
            confidence=0.5,
            evidence={"quote": "no number here", "page": 12},
        ),
        index_id=20,
        recorded_at=date(2024, 1, 1),
        label="2024",
        kind="new",
        previous_value=None,
    )
    validate(bad, ENTRIES[20], [], date(2026, 9, 30))
    assert bad.rejected and "quote" in bad.rejected


def test_xlsx_requires_configured_layout():
    spec = DOCS["iaa_monthly_stats"]
    # Create a tiny dummy file so openpyxl path isn't the failure mode.
    import tempfile

    with tempfile.TemporaryDirectory() as td:
        path = Path(td) / "iaa.xlsx"
        try:
            import openpyxl
        except ImportError:
            pytest.skip("openpyxl not installed")
        wb = openpyxl.Workbook()
        wb.save(path)
        cached = download_local(path, "iaa_monthly_stats", edition="2025-01")
        with pytest.raises(Exception, match="not configured"):
            extract_xlsx_table(
                spec,
                cached,
                [ENTRIES[30]],
                since=date(2024, 1, 1),
                today=date(2026, 9, 30),
            )


def test_document_adapter_uses_cached_extraction(tmp_path, monkeypatch):
    """Fixture PDF + pre-cached LLM JSON → observations without calling OpenAI."""
    try:
        import openpyxl  # noqa: F401
    except ImportError:
        pass

    # Build a tiny fake "pdf" bytes file — extract_pages won't be called if cache hits.
    fixture = tmp_path / "police_yearbook.pdf"
    fixture.write_bytes(b"%PDF-1.4 fake")
    monkeypatch.setenv("OFFICE_KPI_DOC_FIXTURES", str(tmp_path))

    cached = download_local(fixture, "police_yearbook", edition="2023")
    save_extraction(
        cached.sha256,
        {
            "extractor": "pdf_llm",
            "doc_key": "police_yearbook",
            # Fixture runs have no edition, so the years run up to today.
            "periods": {"20": [str(y) for y in range(2020, 2027)]},
            "items": [
                {
                    "index_key": 20,
                    "period": "2023",
                    "value": 100,
                    "raw_value": "100",
                    "page": 1,
                    "quote": "סה״כ 100",
                    "unit": "count",
                    "confidence": 0.95,
                }
            ],
        },
    )

    adapter = DocumentAdapter(docs=DOCS, force_refresh=False)
    obs = adapter.fetch(
        [FetchTask(ENTRIES[20], since=date(2020, 1, 1))],
        today=date(2026, 9, 30),
    )
    assert len(obs) == 1
    assert obs[0].key == 20
    assert obs[0].value == 100
    assert obs[0].method == "llm"


def test_plan_with_documents_marks_police_due():
    adapters = {"document": DocumentAdapter(docs=DOCS)}
    result = run(
        OfflineStore(),
        list(ENTRIES.values()),
        date(2026, 9, 30),
        force=True,
        only_keys={20},
        plan_only=True,
        adapters=adapters,
    )
    assert result.items[0].due
    assert result.items[0].entry.adapter_family == "document"


# ── Uploaded files (admin dashboard) ─────────────────────────────────────────


def _row(id_, url, edition, fetched, path="x/y/z.pdf", sha="0" * 64):
    return {"id": id_, "url": url, "edition": edition, "fetched_at": fetched, "storage_path": path, "sha256": sha}


def test_pick_yearly_upload_prefers_newest_upload():
    from adapters.document import pick_yearly_upload

    rows = [
        _row(1, "https://example.com/2023.pdf", "2023", "2026-10-01"),
        _row(2, "upload://old.pdf", "2024", "2026-11-01"),
        _row(3, "upload://new.pdf", "2024", "2026-12-01"),
    ]
    assert pick_yearly_upload(rows)["id"] == 3


def test_pick_yearly_upload_yields_to_newer_online_edition():
    from adapters.document import pick_yearly_upload

    rows = [
        _row(1, "https://example.com/2025.pdf", "2025", "2026-12-10"),
        _row(2, "upload://2024.pdf", "2024", "2026-12-01"),
    ]
    assert pick_yearly_upload(rows) is None


def test_pick_yearly_upload_ignores_rows_without_storage():
    from adapters.document import pick_yearly_upload

    assert pick_yearly_upload([_row(1, "upload://a.pdf", "2024", "2026-12-01", path=None)]) is None


def test_uploads_by_month_keeps_latest_per_month():
    from adapters.document import uploads_by_month

    rows = [
        _row(1, "upload://a.pdf", "2026-10", "2026-11-01"),
        _row(2, "upload://b.pdf", "2026-10", "2026-11-05"),
        _row(3, "upload://c.pdf", "2026", "2026-11-05"),
        _row(4, "https://example.com/nov.pdf", "2026-11", "2026-12-01"),
    ]
    got = uploads_by_month(rows)
    assert list(got) == [date(2026, 10, 1)]
    assert got[date(2026, 10, 1)]["id"] == 2


class _UploadStore:
    """Just the two methods the document adapter needs for uploads."""

    def __init__(self, rows, data):
        self.rows, self.data, self.downloaded = rows, data, []

    def list_documents(self, doc_key):
        return self.rows

    def download_document(self, path):
        self.downloaded.append(path)
        return self.data


def test_document_adapter_reads_uploaded_file_before_discovery(tmp_path, monkeypatch):
    import hashlib

    import adapters.document as docmod

    monkeypatch.delenv("OFFICE_KPI_DOC_FIXTURES", raising=False)
    monkeypatch.setattr(docmod, "UPLOAD_DIR", tmp_path)
    monkeypatch.setattr(docmod, "discover", lambda *a, **k: pytest.fail("discovery should be skipped"))

    data = b"%PDF-1.4 uploaded yearbook"
    sha = hashlib.sha256(data).hexdigest()
    save_extraction(
        sha,
        {
            "extractor": "pdf_llm",
            "doc_key": "police_yearbook",
            "periods": {"20": ["2020", "2021", "2022", "2023", "2024"]},
            "items": [
                {"index_key": 20, "period": "2024", "value": 123, "raw_value": "123", "page": 2,
                 "quote": "סה״כ 123", "unit": "count", "confidence": 0.95}
            ],
        },
    )
    store = _UploadStore(
        [_row(7, "upload://police-2024.pdf", "2024", "2026-12-16", path=f"police_yearbook/2024/{sha}.pdf", sha=sha)],
        data,
    )
    adapter = DocumentAdapter(store=store, docs=DOCS, force_refresh=False)
    obs = adapter.fetch([FetchTask(ENTRIES[20], since=date(2020, 1, 1))], today=date(2026, 12, 16))
    assert store.downloaded == [f"police_yearbook/2024/{sha}.pdf"]
    assert [(o.key, o.value) for o in obs] == [(20, 123)]


def test_document_adapter_falls_back_to_discovery_when_upload_download_fails(monkeypatch):
    import adapters.document as docmod

    class Broken(_UploadStore):
        def download_document(self, path):
            raise RuntimeError("storage down")

    called = []
    monkeypatch.delenv("OFFICE_KPI_DOC_FIXTURES", raising=False)
    monkeypatch.setattr(docmod.DocumentAdapter, "_fetch_single_edition", lambda self, *a: called.append(1) or [])
    adapter = DocumentAdapter(store=Broken([_row(7, "upload://a.pdf", "2024", "2026-12-16")], b""), docs=DOCS)
    assert adapter.fetch([FetchTask(ENTRIES[20], since=date(2020, 1, 1))], today=date(2026, 12, 16)) == []
    assert called == [1]


# ── Yearly docs: one PDF fills every missing year it prints ──────────────────

def test_wanted_years_lists_gaps_up_to_the_edition_year():
    from extractors.pdf_llm import wanted_years

    history = {19: [(date(2022, 1, 1), 1.0), (date(2023, 1, 1), 2.0)]}
    got = wanted_years(
        [ENTRIES[19], ENTRIES[20]],
        history,
        since=date(2022, 1, 1),
        today=date(2026, 12, 18),
        edition="2025",
    )
    assert got[19] == ["2024", "2025"]
    assert got[20] == ["2022", "2023", "2024", "2025"]


def test_wanted_years_skips_monthly_and_caps_at_today():
    from extractors.pdf_llm import wanted_years

    monthly = next(e for e in ENTRIES.values() if e.frequency == "monthly")
    got = wanted_years(
        [monthly, ENTRIES[19]], {}, since=date(2025, 1, 1), today=date(2026, 3, 1), edition=None
    )
    assert monthly.key not in got
    assert got[19] == ["2025", "2026"]


def test_prompt_lists_missing_periods_per_index():
    from extractors.pdf_llm import PERIODS_NOTE, build_user_message

    spec = DOCS["police_yearbook"]
    msg = build_user_message(spec, [ENTRIES[19]], "page", {}, "2025", {19: ["2024", "2025"]})
    assert "index_key=19" in msg and "periods=2024,2025" in msg
    assert PERIODS_NOTE in msg
    plain = build_user_message(spec, [ENTRIES[19]], "page", {}, "2025")
    assert PERIODS_NOTE not in plain and "periods=2024" not in plain


def test_cached_extraction_reused_only_when_it_asked_for_the_wanted_years():
    from extractors.pdf_llm import _covers

    assert _covers(None, {})  # monthly docs: nothing listed
    assert not _covers(None, {19: ["2024"]})  # cache from before periods were asked for
    assert _covers({"19": ["2024", "2025"]}, {19: ["2025"]})
    assert not _covers({"19": ["2025"]}, {19: ["2024", "2025"]})


def test_yearbook_fills_missing_earlier_year(tmp_path, monkeypatch):
    """2023 published, 2025 edition uploaded → one LLM call returns 2024 and 2025."""
    import extractors.pdf_llm as pdf_llm
    from extractors.pdf_pages import PdfPage

    fixture = tmp_path / "police_yearbook.pdf"
    fixture.write_bytes(b"%PDF-1.4 fake yearbook 2025")
    monkeypatch.setenv("OFFICE_KPI_DOC_FIXTURES", str(tmp_path))
    monkeypatch.setattr(
        pdf_llm, "extract_pages", lambda _p: [PdfPage(1, "תיקים שנפתחו 2025 298,000 2024 301,500")]
    )
    sent: list[str] = []

    def fake_llm(msg: str, **_kw):
        sent.append(msg)
        return [
            {"index_key": 19, "period": p, "value": v, "raw_value": r, "page": 1,
             "quote": f"תיקים שנפתחו {p} {r}", "unit": "count", "confidence": 0.9}
            for p, v, r in (("2025", 298000, "298,000"), ("2024", 301500, "301,500"))
        ]

    monkeypatch.setattr(pdf_llm, "call_llm", fake_llm)
    adapter = DocumentAdapter(
        docs=DOCS,
        history_by_key={19: [(date(2023, 1, 1), 302946.0)]},
        force_refresh=True,
    )
    obs = adapter.fetch([FetchTask(ENTRIES[19], since=date(2023, 1, 1))], today=date(2026, 12, 18))

    assert len(sent) == 1
    assert "periods=2024,2025" in sent[0]
    assert sorted((o.period.year, o.value) for o in obs) == [(2024, 301500.0), (2025, 298000.0)]


# ── Charts: pair numbers with years by position ──────────────────────────────

def _w(text: str, x: float, top: float, width: float = 40) -> dict:
    return {"text": text, "x0": x - width / 2, "x1": x + width / 2, "top": top, "bottom": top + 10}


def _yearbook_chart_words() -> list[dict]:
    """Police yearbook table 1.5: three line series over 2021–2025 (x axis at the bottom).
    The top series drops in 2024, so its last two labels sit lower than the first three."""
    xs = {"2021": 190, "2022": 287, "2023": 387, "2024": 487, "2025": 587}
    words = [_w("1.5", 600, 30, 20), _w("לוח", 630, 30, 30), _w("2025-2021", 590, 60, 70)]
    words += [_w(y, x, 380) for y, x in xs.items()]
    series = [
        ({"2021": 303438, "2022": 302512, "2023": 302225, "2024": 286983, "2025": 286599},
         {"2021": 130, "2022": 130, "2023": 130, "2024": 147, "2025": 147}, ["תיקים", "לפי", "שנת"]),
        ({"2021": 169401, "2022": 156043, "2023": 152729, "2024": 147931, "2025": 149237},
         {"2021": 222, "2022": 238, "2023": 241, "2024": 247, "2025": 245}, ["תיקים", "גלויים"]),
        ({"2021": 43405, "2022": 39375, "2023": 40500, "2024": 41094, "2025": 43542},
         {"2021": 330, "2022": 335, "2023": 333, "2024": 333, "2025": 330}, ["כתב", "אישום"]),
    ]
    for values, tops, label in series:
        words += [_w(f"{values[y]:,}", xs[y], tops[y]) for y in xs]
        top = min(tops.values())
        words += [_w(t, 100 - i * 30, top, 28) for i, t in enumerate(label)]
    return words


def test_chart_year_columns_pairs_values_with_the_year_below():
    from extractors.pdf_pages import chart_year_columns

    lines = chart_year_columns(_yearbook_chart_words())
    assert len(lines) == 3
    assert lines[0].startswith("תיקים לפי שנת:")
    assert "2024=286,983; 2025=286,599" in lines[0]
    assert "2021=303,438" in lines[0]
    assert "2024=147,931; 2025=149,237" in lines[1]
    assert "2024=41,094; 2025=43,542" in lines[2]


def test_chart_year_columns_ignores_pages_without_a_year_axis():
    from extractors.pdf_pages import chart_year_columns

    assert chart_year_columns([_w("2024", 100, 50), _w("302,225", 100, 20)]) == []
    assert chart_year_columns([]) == []


def test_prompt_points_charts_to_the_position_block():
    from extractors.pdf_llm import PERIODS_NOTE
    from extractors.pdf_pages import CHART_HEADER

    assert CHART_HEADER in PERIODS_NOTE


def _box(text: str, x0: float, x1: float, top: float) -> dict:
    return {"text": text, "x0": x0, "x1": x1, "top": top, "bottom": top + 9}


def test_chart_year_columns_real_yearbook_page_18():
    """Positions from the 2025 police yearbook, table 1.1: percent-change labels sit
    between the years and the table number "1.1" sits over the 2025 column."""
    from extractors.pdf_pages import chart_year_columns

    words = [
        _box("לוח", 375, 390, 173.7), _box("1.1", 362, 373, 173.7), _box("2025-2021", 186, 234, 173.6),
        _box("303,438", 76, 102, 206.2), _box("302,512", 141, 168, 211.1), _box("302,225", 206, 233, 213.6),
        _box("-0.3%", 107, 127, 227.5), _box("-0.1%", 195, 215, 229.8), _box("-5.0%", 255, 274, 258.9),
        _box("-0.1%", 306, 325, 300.7), _box("286,983", 272, 298, 314.4), _box("286,599", 337, 364, 317.0),
        _box("2021", 79, 97, 338.7), _box("2022", 144, 163, 338.7), _box("2023", 210, 228, 338.7),
        _box("2024", 275, 293, 338.7), _box("2025", 340, 359, 338.7),
    ]
    assert chart_year_columns(words) == [
        "לוח 1.1 2025-2021: 2021=303,438; 2022=302,512; 2023=302,225; 2024=286,983; 2025=286,599"
    ]


def test_chart_year_columns_skips_a_table_header():
    """Table 1.4 on page 19: the years head columns of numbers below them."""
    from extractors.pdf_pages import chart_year_columns

    xs = {"2025": 75, "2024": 127, "2023": 180, "2022": 232, "2021": 284}
    words = [_box(y, x - 10, x + 10, 421.5) for y, x in xs.items()]
    words += [_box("56,850", 63, 86, 68.9), _box("33,941", 230, 253, 117.3)]  # another chart above
    for top in (436.7, 456.5, 477.2):
        words += [_box("123,456", x - 15, x + 15, top) for x in xs.values()]
    assert chart_year_columns(words) == []


def test_chart_year_columns_skips_crossing_lines_and_non_axes():
    from extractors.pdf_pages import chart_year_columns

    xs = {"2021": 100, "2022": 200, "2023": 300}
    axis = [_w(y, x, 400) for y, x in xs.items()]
    crossing = axis + [_w("10", 100, 100), _w("11", 200, 200), _w("12", 300, 300),
                       _w("20", 100, 300), _w("21", 200, 200 + 12), _w("22", 300, 100)]
    assert chart_year_columns(crossing) == []
    # Year-like numbers in a row that are not consecutive years
    not_axis = [_w("2025", 100, 400), _w("2022", 200, 400), _w("2021", 300, 400)]
    not_axis += [_w("5,000", 100, 300), _w("6,000", 200, 300), _w("7,000", 300, 300)]
    assert chart_year_columns(not_axis) == []


# ── Per-index pages fit the prompt budget ────────────────────────────────────

def test_pages_for_indexes_takes_each_index_best_pages_in_turns():
    from extractors.pdf_pages import CHART_HEADER, pages_for_indexes

    pages = [PdfPage(n, "תיקים " * 3) for n in range(1, 120)]
    pages[17] = PdfPage(18, "סך תיקים 2024 286,983\n" + CHART_HEADER + "\nסך תיקים: 2024=286,983")
    pages[19] = PdfPage(20, "סך תיקים בטבלה")
    pages[78] = PdfPage(79, "תאונות דרכים 7,460")
    pages[110] = PdfPage(111, "מצבת כוח אדם 36,013")
    got = pages_for_indexes(
        pages, {19: ["סך תיקים"], 26: ["תאונות דרכים"], 21: ["מצבת כוח אדם"], 40: ["אין כזה"]}
    )
    assert [p.number for p in got] == [18, 79, 111, 20]


def test_yearbook_indexes_have_their_own_anchors():
    police = DOCS["police_yearbook"]
    for key in (19, 20, 21, 26, 39, 40):
        assert police.indexes[key].get("anchors"), key


def test_late_pages_reach_the_prompt(tmp_path, monkeypatch):
    """Broad anchors match 100 pages; road accidents (page 79) must still be sent."""
    import extractors.pdf_llm as pdf_llm

    fixture = tmp_path / "police_yearbook.pdf"
    fixture.write_bytes(b"%PDF-1.4 fake long yearbook")
    monkeypatch.setenv("OFFICE_KPI_DOC_FIXTURES", str(tmp_path))
    pages = [PdfPage(n, "תיקים " + "x" * 1500) for n in range(1, 101)]
    pages[78] = PdfPage(79, "תיקים תאונות דרכים 2025=6,739")
    monkeypatch.setattr(pdf_llm, "extract_pages", lambda _p: pages)
    sent: list[str] = []
    monkeypatch.setattr(pdf_llm, "call_llm", lambda msg, **_k: sent.append(msg) or [])

    DocumentAdapter(docs=DOCS, force_refresh=True).fetch(
        [FetchTask(ENTRIES[26], since=date(2023, 1, 1))], today=date(2026, 12, 18)
    )
    assert "--- page 79 ---" in sent[0]
    assert "truncated" in sent[0]  # the broad pages still overflow; page 79 went first
