"""Deterministic PDF summary-table extractor (tier B, no LLM).

Built for the Israel Airports Authority monthly Ben Gurion report. Its summary page
prints one row per measure, each with the same six cells:

    % change | year-to-date, last year | year-to-date | % change | same month last year | month

The Hebrew text layer is unreadable in many editions (custom fonts), so rows are not
found by their names. The digits are always intact, and the table proves itself:

    arriving + departing passengers            = international passengers
    international passengers + domestic ones   = all passengers

The first sum must hold in all four number columns, for aircraft and for passengers; the
second for the month. Printed % changes must agree with the numbers, which also proves
which column is the current year. If anything doesn't add up, we raise instead of guessing.
"""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass
from datetime import date
from pathlib import Path

from adapters.base import AdapterError
from doc_cache import CachedDocument
from documents_registry import DocSpec
from models import Observation
from registry import Entry

log = logging.getLogger(__name__)

DEFAULT_MAX_PAGES = 8
# The report's "same month last year" vs our own series. Wrong month → far bigger gap.
LAST_YEAR_TOLERANCE = 0.03

_TOKEN = re.compile(r"(?P<pct>-?\d[\d,]*(?:\.\d+)?\s?%)|(?P<int>\d{1,3}(?:,\d{3})+|\d+)(?![\d,.])")


@dataclass(frozen=True)
class Row:
    ytd_last_year: int
    ytd: int
    last_year: int
    current: int
    text: str

    @property
    def cells(self) -> tuple[int, int, int, int]:
        return (self.ytd_last_year, self.ytd, self.last_year, self.current)


def _pct_matches(printed: float, old: int, new: int) -> bool:
    return old > 0 and abs((new - old) / old * 100 - printed) <= 0.02


def _tokens(line: str) -> tuple[str, list[float]]:
    """("pnnpnn", values) — p = printed % change, n = whole number."""
    kinds, values = "", []
    for m in _TOKEN.finditer(line):
        if m["pct"]:
            kinds += "p"
            values.append(float(m["pct"].rstrip("% ").replace(",", "")))
        else:
            kinds += "n"
            values.append(int(m["int"].replace(",", "")))
    return kinds, values


def _build_row(kinds: str, values: list[float], rtl: bool, text: str) -> Row | None:
    """Four numbers, each pair with an optional % (IAA leaves it out when it is huge)."""
    if rtl:
        kinds, values = kinds[::-1], values[::-1]
    if not re.fullmatch(r"p?nnp?nn", kinds):
        return None
    queue = list(zip(kinds, values))
    pairs = []
    for _ in range(2):
        pct = queue.pop(0)[1] if queue[0][0] == "p" else None
        old, new = int(queue.pop(0)[1]), int(queue.pop(0)[1])
        if pct is not None and not _pct_matches(pct, old, new):
            return None
        pairs.append((old, new))
    (ytd_old, ytd), (month_old, month) = pairs
    if month > ytd or month_old > ytd_old:
        return None
    return Row(ytd_old, ytd, month_old, month, text.strip())


def parse_rows(text: str) -> list[Row]:
    """All complete rows of a page, in the one column direction its % changes prove."""
    lines = [(line, *_tokens(line)) for line in text.splitlines()]
    best: list[Row] = []
    best_proof = 0
    for rtl in (False, True):
        rows, proof = [], 0
        for line, kinds, values in lines:
            row = _build_row(kinds, values, rtl, line)
            if row:
                rows.append(row)
                proof += kinds.count("p")
        if proof > best_proof:
            best, best_proof = rows, proof
    return best


def _sums(a: Row, b: Row, total: Row) -> bool:
    return all(x + y == z for x, y, z in zip(a.cells, b.cells, total.cells))


def find_international_passengers(text: str) -> Row | None:
    """The international-passengers total on a summary page, or None if it isn't one."""
    rows = parse_rows(text)
    totals: list[Row] = []
    for t, total in enumerate(rows):
        # Arriving and departing are adjacent; a transit row may sit before the total.
        if any(_sums(rows[i], rows[i + 1], total) for i in range(max(0, t - 3), t - 1)):
            if all(total.cells != seen.cells for seen in totals):
                totals.append(total)
    # Aircraft movements come first and follow the same rule, so a page must show both.
    # With only one we could be looking at aircraft instead of passengers.
    if len(totals) != 2:
        return None
    aircraft, passengers = totals
    if passengers.current <= aircraft.current or passengers.ytd <= aircraft.ytd:
        return None
    # international + domestic = all passengers (these rows sometimes wrap over lines).
    numbers = {int(v) for line in text.splitlines() for k, v in zip(*_tokens(line)) if k == "n"}
    if not any(passengers.current + n in numbers for n in numbers if 0 < n < passengers.current):
        return None
    return passengers


def read_pages(path: Path, max_pages: int) -> list[str]:
    # pdfium, not pdfplumber: some editions place invisible dots over the digits, which
    # pdfplumber merges into the numbers ("1.,437,329").
    import pypdfium2 as pdfium

    pdf = pdfium.PdfDocument(str(path))
    try:
        return [
            pdf[i].get_textpage().get_text_range() for i in range(min(len(pdf), max_pages))
        ]
    finally:
        pdf.close()


def extract_pdf_table(
    spec: DocSpec,
    doc: CachedDocument,
    entries: list[Entry],
    *,
    since: date,
    today: date,
    history_by_key: dict[int, list[tuple[date, float]]] | None = None,
) -> list[Observation]:
    m = re.fullmatch(r"(20\d{2})-(\d{2})", doc.edition or "")
    if not m:
        raise AdapterError(f"pdf_table[{spec.key}]: need a YYYY-MM edition, got {doc.edition!r}")
    period = date(int(m[1]), int(m[2]), 1)
    if period < since or period > today:
        return []

    pages = read_pages(doc.path, int(spec.table.get("max_pages") or DEFAULT_MAX_PAGES))
    hit = next(
        ((n, row, text) for n, text in enumerate(pages, 1) if (row := find_international_passengers(text))),
        None,
    )
    if hit is None:
        why = "no text layer" if not any(p.strip() for p in pages) else "summary table not found or its sums don't add up"
        raise AdapterError(f"pdf_table[{spec.key}] {doc.edition}: {why}")
    page, row, text = hit
    if not all(str(y) in text for y in (period.year, period.year - 1)):
        raise AdapterError(f"pdf_table[{spec.key}] {doc.edition}: page {page} is for another year")

    out: list[Observation] = []
    for entry in entries:
        history = {date(d.year, d.month, 1): v for d, v in (history_by_key or {}).get(entry.key, [])}
        ours = history.get(date(period.year - 1, period.month, 1))
        confidence = 1.0
        if ours and abs(row.last_year - ours) / ours > LAST_YEAR_TOLERANCE:
            # Probably a file linked under the wrong month → a person should look.
            log.warning(
                "pdf_table[%s] %s: last-year figure %s differs from our %s",
                spec.key, doc.edition, row.last_year, ours,
            )
            confidence = 0.5
        out.append(
            Observation(
                key=entry.key,
                period=period,
                value=float(row.current),
                raw_value=f"{row.current:,}",
                source_url=doc.url,
                method="table",
                confidence=confidence,
                evidence={
                    "doc_key": spec.key,
                    "document_sha256": doc.sha256,
                    "document_id": doc.db_id,
                    "edition": doc.edition,
                    "extractor": "pdf_table",
                    "page": page,
                    "quote": row.text,
                    "last_year_in_report": row.last_year,
                    "last_year_on_site": ours,
                },
            )
        )
    return out
