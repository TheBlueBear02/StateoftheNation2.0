"""Sources added in December 2026: real files and API answers, read the way the nightly
run reads them. Expected values are the site's own history unless a comment says why not.
"""

from __future__ import annotations

import json
from datetime import date

import pytest
import requests

from adapters import base, cbs_series, shkifut
from adapters.base import AdapterError, FetchTask
from conftest import FIXTURES
from doc_cache import CachedDocument
from documents_registry import load_documents
from extractors import fuel_notice, yearbook_xlsx
from periods import release_window
from registry import load_registry

DOCS = load_documents()
REG = {e.key: e for e in load_registry()}
TODAY = date(2026, 12, 23)
# CBS series 3700, end-of-year population in thousands (as of December 2026).
POPULATION = {
    2015: 8463.4, 2016: 8628.6, 2017: 8797.9, 2018: 8967.6, 2019: 9140.5, 2020: 9289.8,
    2021: 9453.0, 2022: 9662.0, 2023: 9909.8, 2024: 10065.5, 2025: 10202.8,
}


def doc(doc_key: str, fname: str, edition: str) -> CachedDocument:
    return CachedDocument(
        sha256="x", url=f"https://example.org/{fname}", path=FIXTURES / fname, edition=edition,
        doc_key=doc_key, content_type=None, fetched_at="", discover_method="local",
        page_url="https://example.org/page",
    )


def read(doc_key, fname, edition, keys, since=date(2010, 1, 1), extract=None):
    extract = extract or yearbook_xlsx.extract_yearbook_xlsx
    obs = extract(DOCS[doc_key], doc(doc_key, fname, edition), [REG[k] for k in keys], since=since, today=TODAY)
    return {k: {o.period.year: o.value for o in obs if o.key == k} for k in keys}, obs


# ── CBS statistical abstract, education chapter ──────────────────────────────


def test_bagrut_eligibility_matches_the_site_and_adds_2023_2024():
    got, obs = read("cbs_bagrut", "cbs_bagrut_2026.xlsx", "2026", [35])
    assert got[35] == {
        2015: 62.7, 2016: 63.5, 2017: 65.2, 2018: 66.0, 2019: 65.8, 2020: 68.7,
        2021: 71.2, 2022: 70.6, 2023: 70.9, 2024: 71.0,
    }
    assert all(o.method == "table" for o in obs)  # goes to review, never auto-published


def test_bagrut_starts_where_the_site_series_starts():
    got, _ = read("cbs_bagrut", "cbs_bagrut_2026.xlsx", "2026", [35], since=date(1990, 1, 1))
    assert min(got[35]) == 2015  # the table also has 2000 and 2010


@pytest.mark.parametrize("edition, first, second", [
    ("2025", {2023: 52908, 2024: 57127}, {2023: 1735, 2024: 1985}),
    ("2026", {2024: 57127, 2025: 57488}, {2024: 1985, 2025: 1787}),
])
def test_degrees_both_editions(edition, first, second):
    got, _ = read("cbs_degrees", f"cbs_degrees_{edition}.xlsx", edition, [44, 45], since=date(2021, 1, 1))
    assert got[44] == first and got[45] == second  # 2023 = site (52,908 and 1,735)


def test_degrees_older_columns_match_the_site():
    got, _ = read("cbs_degrees", "cbs_degrees_2026.xlsx", "2026", [44, 45])
    assert got[44][2010] == 42934 and got[44][2020] == 50395
    assert got[45][2010] == 1534 and got[45][2020] == 1811


def test_dropouts_total_rounded_to_hundreds_like_the_site():
    got, obs = read("cbs_dropouts", "cbs_dropouts_2026.xlsx", "2026", [62])
    assert got[62] == {2025: 18400}  # 18,424 in the table
    assert obs[0].raw_value.startswith("18424")


def test_university_staff_per_100k(monkeypatch):
    monkeypatch.setattr(yearbook_xlsx, "population_by_year", lambda series_id: POPULATION)
    got, _ = read("cbs_university_staff", "cbs_university_staff_2026.xlsx", "2026", [49])
    # Site: 2016 97.8, 2017 97.2, 2018 96.0, 2020 98.5. 2022 was 94.9 on the site from the
    # 2025 edition; the 2026 edition revised senior staff up (9,163 → 9,469).
    assert {y: got[49][y] for y in (2016, 2017, 2018, 2020)} == {2016: 97.8, 2017: 97.2, 2018: 96.0, 2020: 98.5}
    assert {y: got[49][y] for y in (2022, 2023, 2024, 2025)} == {2022: 98.0, 2023: 98.3, 2024: 98.8, 2025: 99.0}
    assert min(got[49]) == 2015


# ── Bank of Israel, National Insurance, CBS transport ────────────────────────


def test_public_debt_tables():
    got, _ = read("boi_public_debt", "boi_stat_appendix_f_2025.xlsx", "2025", [52, 55])
    # % of GDP: part ב of table ו-נ-18, not part א (NIS billions) with the same row label.
    assert got[52][2022] == 60.5 and got[52][2025] == 68.5 and min(got[52]) == 2014
    # Government debt in NIS, kept to tenths of a billion like the site (1,416.0bn in 2025).
    assert got[55][2025] == 1_416_000_000_000 and got[55][2021] == 1_044_000_000_000
    assert min(got[55]) == 2012


def test_gini_net_income_not_economic_income():
    got, _ = read("btl_poverty_tables", "btl_luhot_2024.xlsx", "2024", [57])
    # The first Gini row in appendix 5 is economic income (0.53); the second is net (0.37).
    assert got[57] == {
        2012: 40.07, 2013: 39.50, 2014: 39.60, 2015: 39.44, 2016: 38.77, 2017: 38.02, 2018: 37.56,
        2019: 37.46, 2020: 37.13, 2021: 37.60, 2022: 37.49, 2023: 37.13, 2024: 36.92,
    }  # the site since fix_dropouts_gini_2026_12.py


def test_road_deaths_absolute_not_rate():
    got, _ = read("cbs_road_accidents", "cbs_road_accidents_2026.xlsx", "2026", [36])
    # Absolute numbers, not the "Killed" rate per 100,000 further down. 2024: CBS final
    # count 439 (the site had the preliminary 436).
    assert got[36] == {2023: 361, 2024: 439, 2025: 459}


# ── Energy Ministry fuel notice ───────────────────────────────────────────────


def test_fuel_notice_january_price_not_eilat():
    got, obs = read("fuel_price_notice", "fuel_notice_2026-01.pdf", "2026", [32],
                    extract=fuel_notice.extract_fuel_notice)
    assert got[32] == {2026: 6.85}  # as on the site; Eilat (no VAT) is 5.80
    assert "6.85" in obs[0].evidence["quote"]


def test_fuel_notice_for_another_month_is_ignored():
    got, _ = read("fuel_price_notice", "fuel_notice_2025-12.pdf", "2025", [32],
                  extract=fuel_notice.extract_fuel_notice)
    assert got[32] == {}  # December's notice (7.11) is not the January price


def test_fuel_notice_window_opens_before_january():
    entry = REG[32]
    start, end = release_window(date(2027, 1, 1), entry.frequency, entry.release)
    assert start == date(2026, 12, 24) and end == date(2027, 2, 15)


# ── Ministry of Education transparency API ────────────────────────────────────


@pytest.fixture
def shkifut_api(monkeypatch):
    answers = json.loads((FIXTURES / "shkifut_api.json").read_text(encoding="utf-8"))

    def fake_get_json(url, params=None, **_):
        path = url.removeprefix(shkifut.BASE + "/")
        if path == "national/":
            path = f"national/{params['year']}"
        return answers[path]

    monkeypatch.setattr(shkifut, "get_json", fake_get_json)


def fetch_shkifut(keys, since=date(2014, 1, 1)):
    tasks = [FetchTask(entry=REG[k], since=since) for k in keys]
    obs = shkifut.ShkifutAdapter().fetch(tasks, TODAY)
    return {k: {o.period.year: o.value for o in obs if o.key == k} for k in keys}, obs


def test_shkifut_values(shkifut_api):
    got, obs = fetch_shkifut([41, 42, 43, 46, 48])
    assert got[41][2024] == 27.5 and got[41][2025] == 27.6
    assert got[42][2024] == 25344 and got[42][2025] == 26122
    assert got[43][2023] == 1956395 and got[43][2025] == 2018269  # exact counts, no rounding
    assert got[46][2025] == 21.0  # 20.96, rounded half-up
    assert len(got[48]) == 12
    assert {o.method for o in obs} == {"api_unofficial"}
    assert 2026 not in got[42]  # not released yet: artziKlali is null


def test_shkifut_layout_change_fails_loudly(monkeypatch):
    monkeypatch.setattr(shkifut, "get_json", lambda *a, **k: {"arziPikuch": [{"TEUR_SUG_PIKOH": "ממלכתי"}]})
    with pytest.raises(AdapterError, match="missing"):
        fetch_shkifut([41])


# ── CBS series ratio (vehicles per 1,000 residents) ──────────────────────────


def test_vehicle_ratio_uses_parts_when_the_total_is_stale(monkeypatch):
    # Real values: 71338 repeats 2021's total for 2022; the parts are current.
    parts_2022 = [3_000_000, 500_000, 100_000, 20_000, 20_000, 233_311, 100_000]  # sums to 3,973,311
    series = {71338: {2021: 3_840_104, 2022: 3_840_104}, 3700: {2021: 9453.0, 2022: 9662.0}}
    for sid, v in zip(REG[28].params["parts"], parts_2022):
        series[sid] = {2021: v * 0.9, 2022: v}

    def fake_fetch(series_id, last):
        obs = [{"TimePeriod": f"{y}-01", "Value": v} for y, v in series[series_id].items()]
        return {"DataSet": {"Series": [{"obs": obs, "update": "2026-12-01"}]}}

    monkeypatch.setattr(cbs_series, "fetch_series", fake_fetch)
    obs = cbs_series.CbsSeriesAdapter().fetch([FetchTask(entry=REG[28], since=date(2021, 1, 1))], TODAY)
    got = {o.period.year: (o.value, o.evidence["numerator_from"]) for o in obs}
    assert got == {2021: (406, "total"), 2022: (411, "parts")}  # both as on the site


# ── HTTP retries ─────────────────────────────────────────────────────────────


def test_get_json_retries_dropped_connections(monkeypatch):
    calls, waits = [], []

    class Ok:
        def raise_for_status(self): ...
        def json(self): return {"ok": True}

    def flaky(*a, **k):
        calls.append(1)
        if len(calls) < 3:
            raise requests.ConnectionError("reset")
        return Ok()

    monkeypatch.setattr(base.requests, "get", flaky)
    monkeypatch.setattr(base.time, "sleep", waits.append)
    assert base.get_json("https://example.org") == {"ok": True}
    assert waits == [5, 15]


def test_get_json_does_not_retry_a_client_error(monkeypatch):
    calls = []

    class NotFound:
        status_code = 404
        def raise_for_status(self):
            raise requests.HTTPError("404", response=self)

    monkeypatch.setattr(base.requests, "get", lambda *a, **k: calls.append(1) or NotFound())
    monkeypatch.setattr(base.time, "sleep", lambda s: pytest.fail("slept on a 404"))
    with pytest.raises(AdapterError):
        base.get_json("https://example.org")
    assert len(calls) == 1
