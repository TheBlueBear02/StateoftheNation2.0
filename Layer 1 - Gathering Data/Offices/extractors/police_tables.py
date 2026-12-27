"""Read yearbook tables and charts by column position, without the LLM.

The yearbook's Hebrew text comes out of the PDF in a scrambled order, and sentences such
as "24 women compared with 27 last year" made the LLM return last year's number. In the
table each value sits straight under its year, and the rows check each other. The ten-year
charts print their numbers as text too, above the year they belong to.
"""

from __future__ import annotations

import logging
import re
from datetime import date
from itertools import combinations

import pdfplumber

from doc_cache import CachedDocument
from documents_registry import DocSpec
from models import Observation
from registry import Entry

log = logging.getLogger(__name__)

WOMEN_TITLE = ("רצח", "נשים", "כללי")
MIN_YEARS = 5
CHART_YEARS = 8


def _xc(w: dict) -> float:
    return (float(w["x0"]) + float(w["x1"])) / 2


def _rows(words: list[dict]) -> list[list[dict]]:
    """Words grouped into text lines, top to bottom."""
    out: list[list[dict]] = []
    for w in sorted(words, key=lambda w: float(w["top"])):
        if out and abs(float(w["top"]) - float(out[-1][0]["top"])) <= 4:
            out[-1].append(w)
        else:
            out.append([w])
    return out


def _has_word(row: list[dict], word: str) -> bool:
    return any(w["text"].strip("-:") in (word, word[::-1]) for w in row)


def read_women_murdered(words: list[dict]) -> dict[int, int]:
    """«קורבנות רצח נשים - כללי» → {year: women murdered, any motive}; {} if unsure.

    Accepted only when the total equals the next row (by a partner) plus one of the rows
    below it (other motives, total). Up to two years may be off by 1: the 2025 edition
    prints 35 for 2024 (9 + 25 in the parts) and 23 for 2022 (9 + 15).
    """
    rows = _rows(words)
    for i, row in enumerate(rows):
        if not all(_has_word(row, w) for w in WOMEN_TITLE):
            continue
        header: list[dict] = []
        for above in reversed(rows[max(0, i - 3):i]):
            header = [w for w in above if re.fullmatch(r"20\d{2}", w["text"])]
            if len(header) >= MIN_YEARS:
                break
        if len(header) < MIN_YEARS or len({w["text"] for w in header}) != len(header):
            continue
        xs = sorted(_xc(w) for w in header)
        reach = min(b - a for a, b in zip(xs, xs[1:])) * 0.3

        def values(line: list[dict]) -> dict[int, int] | None:
            got: dict[int, int] = {}
            for h in header:
                hits = [
                    w for w in line
                    if re.fullmatch(r"\d{1,3}", w["text"]) and abs(_xc(w) - _xc(h)) <= reach
                ]
                if len(hits) != 1:
                    return None
                got[int(h["text"])] = int(hits[0]["text"])
            return got

        total = values(row)
        parts = [v for v in (values(r) for r in rows[i + 1:i + 30]) if v]
        if not total or len(parts) < 2:
            continue
        partner = parts[0]
        for other in parts[1:]:
            off = [d for y in total if (d := abs(total[y] - partner[y] - other[y]))]
            if len(off) <= 2 and all(d == 1 for d in off):
                return total
    return {}


def _number(text: str) -> float | None:
    """A printed number; None for anything else (percentages, years, names)."""
    if re.fullmatch(r"\d{1,3}(,\d{3})+|\d{1,4}|\d{1,3}\.\d", text):
        return float(text.replace(",", ""))
    return None


def _year_row(row: list[dict], least: int) -> dict[int, float] | None:
    """{year: x centre} when the line is a run of consecutive years."""
    found = [(int(w["text"]), _xc(w)) for w in row if re.fullmatch(r"20\d{2}", w["text"])]
    years = sorted(y for y, _ in found)
    if len(years) < least or years != list(range(years[0], years[0] + len(years))):
        return None
    return dict(found)


def _table_row(words: list[dict], label: tuple[str, ...]) -> dict[int, float]:
    """The table row whose whole label is `label`, one value under each year."""
    rows = _rows(words)
    for i, row in enumerate(rows):
        names = [w["text"] for w in row if re.search(r"[\u05d0-\u05ea]", w["text"])]
        if sorted(names) != sorted(label) and sorted(n[::-1] for n in names) != sorted(label):
            continue
        header = next(
            (h for above in reversed(rows[max(0, i - 16):i]) if (h := _year_row(above, MIN_YEARS))),
            None,
        )
        if not header:
            continue
        numbers = [(_number(w["text"]), _xc(w)) for w in row]
        numbers = [(v, x) for v, x in numbers if v is not None]
        out: dict[int, float] = {}
        for v, x in numbers:
            year = min(header, key=lambda y: abs(header[y] - x))
            out[year] = v
        if len(numbers) == len(header) == len(out):
            return out
    return {}


def _chart(
    words: list[dict], title: tuple[str, ...]
) -> tuple[dict[int, list[dict]], list[list[dict]]]:
    """({year: words printed above it}, the lines below the chart) for the titled chart."""
    rows = _rows(words)
    for i, row in enumerate(rows):
        if not all(any(t in w["text"] or t[::-1] in w["text"] for w in row) for t in title):
            continue
        for j in range(i + 1, len(rows)):
            header = _year_row(rows[j], CHART_YEARS)
            if not header:
                continue
            xs = sorted(header.values())
            reach = min(b - a for a, b in zip(xs, xs[1:])) * 0.6
            columns: dict[int, list[dict]] = {y: [] for y in header}
            for w in (w for r in rows[i + 1:j] for w in r):
                year = min(header, key=lambda y: abs(header[y] - _xc(w)))
                if abs(header[year] - _xc(w)) <= reach:
                    columns[year].append(w)
            return columns, rows[j + 1:]
    return {}, []


def read_crime_rate(words: list[dict]) -> dict[int, float]:
    """One line chart: exactly one number above each year."""
    columns, _ = _chart(words, ("שיעור", "פשיעה", "לאלף"))
    out: dict[int, float] = {}
    for year, column in columns.items():
        values = [v for w in column if (v := _number(w["text"])) is not None]
        if len(values) != 1 or not 5 <= values[0] <= 100:
            return {}
        out[year] = values[0]
    return out


def _read_total(words: list[dict], title: tuple[str, ...], parts: int) -> dict[int, float]:
    """Stacked bars with their total above: the largest number over each year.

    Numbers inside the bars are printed sideways and come out reversed. A year counts as
    proven when its total equals the sum of its parts; the newest year and most of the
    others must be proven, or nothing is returned.
    """
    columns, _ = _chart(words, title)
    out: dict[int, float] = {}
    proven: set[int] = set()
    for year, column in columns.items():
        values = [v for w in column if (v := _number(w["text"])) is not None]
        sideways = [
            v for w in column
            if _number(w["text"]) is None and (v := _number(w["text"][::-1])) is not None
        ]
        # A short sideways number ("023" for 320) also parses as it stands.
        flipped = [v for w in column if (v := _number(w["text"][::-1])) is not None]
        if not values:
            return {}
        total = max(values)
        if any(v > total for v in sideways):
            return {}
        out[year] = total
        for pool in ([*values, *sideways], [*values, *flipped]):
            rest = [v for v in pool if v != total]
            if any(sum(c) == total for c in combinations(rest, parts)):
                proven.add(year)
    if not out or max(out) not in proven or len(proven) < len(out) * 0.6:
        return {}
    return out


def read_severe_accidents(words: list[dict]) -> dict[int, float]:
    return _read_total(words, ("תאונות", "חמורות", "קשות"), parts=2)


def read_traffic_tickets(words: list[dict]) -> dict[int, float]:
    return _read_total(words, ("בפילוח", "סוג", "4.30"), parts=3)


def read_officers_left(words: list[dict]) -> dict[int, float]:
    """The leavers' line in the recruits / leavers chart.

    The two lines cross, so height does not tell them apart: each number is printed in its
    line's colour. The leavers are the colour whose newest value is repeated as the total
    of the «reasons for leaving» chart lower on the page.
    """
    columns, below = _chart(words, ("גיוסים", "שחרורים", "קבע"))
    if not columns:
        return {}
    lines: dict[str, dict[int, float]] = {}
    for year, column in columns.items():
        for w in column:
            v = _number(w["text"])
            if v is None:
                continue
            line = lines.setdefault(str(w.get("non_stroking_color")), {})
            if year in line:
                return {}
            line[year] = v
    full = [line for line in lines.values() if set(line) == set(columns)]
    if len(full) != 2:
        return {}
    newest = max(columns)
    totals = {v for r in below for w in r if (v := _number(w["text"])) is not None}
    leavers = [line for line in full if line[newest] in totals]
    return leavers[0] if len(leavers) == 1 else {}


READERS = {
    "women_murdered": (read_women_murdered, "קורבנות רצח נשים - כללי"),
    "crime_rate": (read_crime_rate, "שיעור פשיעה לאלף תושבים"),
    "home_burglaries": (
        lambda words: _table_row(words, ("התפרצות", "לבית", "דירה")),
        "התפרצות לבית דירה",
    ),
    "extortion": (lambda words: _table_row(words, ("סחיטה",)), "סחיטה"),
    "officers_left": (read_officers_left, "שחרורים של שוטרי קבע"),
    "severe_accidents": (read_severe_accidents, "תאונות דרכים חמורות (קשות וקטלניות)"),
    "traffic_tickets": (read_traffic_tickets, "דוחות תנועה, סה״כ"),
}


def extract_police_tables(
    spec: DocSpec, doc: CachedDocument, entries: list[Entry], *, since: date, today: date
) -> list[Observation]:
    """Every year from `since` that the table prints. Police revise earlier years, so a
    changed value reaches review as a revision."""
    todo = {
        e.key: (spec.indexes.get(e.key) or {}).get("field")
        for e in entries
        if (spec.indexes.get(e.key) or {}).get("field") in READERS
    }
    out: list[Observation] = []
    if not todo:
        return out
    try:
        with pdfplumber.open(doc.path) as pdf:
            for page in pdf.pages:
                words = page.extract_words(extra_attrs=["non_stroking_color"])
                for key, field in list(todo.items()):
                    reader, label = READERS[field]
                    series = reader(words)
                    if not series:
                        continue
                    del todo[key]
                    for year, value in sorted(series.items()):
                        period = date(year, 1, 1)
                        if not since <= period <= today:
                            continue
                        out.append(
                            Observation(
                                key=key,
                                period=period,
                                value=float(value),
                                raw_value=f"{value:g}" if value < 1000 else f"{value:.0f}",
                                source_url=doc.url,
                                method="table",
                                confidence=1.0,
                                evidence={
                                    "doc_key": spec.key,
                                    "document_sha256": doc.sha256,
                                    "document_id": doc.db_id,
                                    "edition": doc.edition,
                                    "page": page.page_number,
                                    "quote": f"{label}, {year}: {value:,g}" if value < 1000 else f"{label}, {year}: {value:,.0f}",
                                    "extractor": "police_tables",
                                },
                            )
                        )
                if not todo:
                    break
    except Exception as exc:  # noqa: BLE001 — other indexes still go to the LLM
        log.warning("police_tables: could not read %s: %s", doc.path.name, exc)
        return []
    for key, field in todo.items():
        log.warning("police_tables[%s]: key %s (%s) table not found", doc.edition, key, field)
    return out
