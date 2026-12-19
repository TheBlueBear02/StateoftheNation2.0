"""Yearly table split into sections, one block of years per service (tier B, no LLM).

Built for CBS yearbook table "תיקופי נסיעות בשירותי תחבורה ציבורית" (public transport
trip validations). Each section has a heading row and then one row per year:

    BUS SERVICES ON SCHEDULED LINES
    2024 | other | blind | ... | undefined | total | 2024

The table proves itself: the passenger profiles in a row must add up to its total.
If the section, the total column or a sum is off, we raise instead of guessing.
"""

from __future__ import annotations

import re
from datetime import date
from typing import Any

from adapters.base import AdapterError
from doc_cache import CachedDocument
from documents_registry import DocSpec
from extractors.xlsx_table import _open_workbook
from models import Observation
from registry import Entry

# The profiles are rounded estimates in places, so a sum may be off by a few trips.
SUM_TOLERANCE = 10


def _text(cell: Any) -> str:
    return re.sub(r"\s+", " ", str(cell)).strip() if cell is not None else ""


def _year(cell: Any) -> int | None:
    """2024, or "2023(3)" / "(3)2023" with a footnote mark."""
    m = re.fullmatch(r"(20\d{2})(?:\.0)?", re.sub(r"\(\d+\)", "", _text(cell)).strip())
    return int(m[1]) if m else None


def _is_number(cell: Any) -> bool:
    return isinstance(cell, (int, float)) and not isinstance(cell, bool)


def read_section(
    rows: list[tuple], section: str, total_header: str, first_year: int = 0
) -> dict[int, tuple[float, str]]:
    """{year: (total, row as text)} for one section, from first_year on.

    Earlier rows aren't checked: CBS has old rows that don't add up (light rail, 2021).
    """
    start = next((i for i, r in enumerate(rows) if any(_text(c) == section for c in r)), None)
    if start is None:
        raise AdapterError(f"section {section!r} not found")
    first_data = next((i for i, r in enumerate(rows) if r and _year(r[0])), len(rows))
    total_cols = {
        j for r in rows[:first_data] for j, c in enumerate(r) if _text(c) == total_header
    }
    if len(total_cols) != 1:
        raise AdapterError(f"expected one {total_header!r} column, found {len(total_cols)}")
    total_col = total_cols.pop()

    out: dict[int, tuple[float, str]] = {}
    for row in rows[start + 1 :]:
        year = _year(row[0]) if row else None
        if year is None:
            break  # next section or the footnotes
        if year < first_year:
            continue
        total = row[total_col]
        parts = row[1:total_col]
        if not _is_number(total) or not all(_is_number(p) for p in parts):
            raise AdapterError(f"{year}: a cell is not a number")
        if abs(sum(parts) - total) > SUM_TOLERANCE:
            raise AdapterError(f"{year}: the parts add up to {sum(parts):,.0f}, not {total:,.0f}")
        if year in out:
            raise AdapterError(f"{year} appears twice in {section!r}")
        out[year] = (float(total), " | ".join(_text(c) for c in row if c is not None))
    if not out:
        raise AdapterError(f"section {section!r} has no years")
    return out


def extract_xlsx_sections(
    spec: DocSpec,
    doc: CachedDocument,
    entries: list[Entry],
    *,
    since: date,
    today: date,
) -> list[Observation]:
    cfg = spec.table
    wb = _open_workbook(doc.path)
    try:
        rows = list(wb[wb.sheetnames[0]].iter_rows(values_only=True))
    finally:
        wb.close()

    title = next((_text(c) for r in rows for c in r if re.search(str(cfg["title_regex"]), _text(c))), None)
    if title is None:
        raise AdapterError(f"xlsx_sections[{spec.key}] {doc.edition}: this is another table")

    step = int(cfg.get("floor_to") or 1)
    first_year = int(cfg.get("first_year") or 0)
    out: list[Observation] = []
    for entry in entries:
        section = str(spec.indexes[entry.key]["section"])
        try:
            years = read_section(rows, section, str(cfg["total_header"]), first_year)
        except AdapterError as exc:
            raise AdapterError(f"xlsx_sections[{spec.key}] {doc.edition}: {exc}") from exc
        for year, (total, quote) in sorted(years.items()):
            period = date(year, 1, 1)
            if period < since or period > today:
                continue
            out.append(
                Observation(
                    key=entry.key,
                    period=period,
                    value=float(total // step * step),
                    raw_value=f"{total:.0f}",
                    source_url=doc.page_url or doc.url,
                    method="table",
                    confidence=1.0,
                    evidence={
                        "doc_key": spec.key,
                        "document_sha256": doc.sha256,
                        "document_id": doc.db_id,
                        "edition": doc.edition,
                        "extractor": "xlsx_sections",
                        "file_url": doc.url,
                        "table": title,
                        "quote": f"{section}: {quote}",
                    },
                )
            )
    return out
