"""Yearly statistical Excel tables, read without an LLM (tier B).

Built for the CBS statistical abstract (שנתון סטטיסטי) and used the same way for the
Bank of Israel statistical appendix and the National Insurance poverty-report tables.

Each table has its own layout, named in documents.yaml under ``table.layout``. Every
reader checks the table against itself (a total equals its parts, a percentage equals
its count ÷ base), and raises instead of guessing when the layout moved.

Layouts
  year_rows       one row per year inside a block (bagrut eligibility, table 4.10/4.19).
                  ``block`` = first-cell text that opens the block; ``value_col`` /
                  ``count_col`` / ``base_col`` = positions among the row's numbers.
  degree_columns  rows per degree, columns per academic year (degrees awarded, 4.36/4.79).
                  ``row`` = first-cell label; years come from the "2024/25" header cells.
  single_year     one academic year per edition (dropouts, 4.15x/4.27x). The year is read
                  from the "IN 2024/25" title; ``row`` + ``value_col`` pick the value.
  year_columns    a row per series, a column per year (BOI debt table ו-נ-18, BTL poverty
                  appendix 5, CBS road accidents 19.10). ``row`` = row label (regex),
                  ``occurrence`` = which match (1 = first), ``scale`` multiplies.
                  ``sheet_regex`` picks the sheet (default: the first one).
  Per index, ``first_year`` drops older years (another method or vintage than the site).
  staff_columns   senior academic staff by year and institution type (4.44x). Each sheet
                  holds four years; ``column`` = institution header (Universities).

Academic years are stored the way the site always stored them: the yearbook tables
for bagrut, degrees and dropouts use the year the school year ends (2024/25 → 2025);
staff uses the year it starts (2022/23 → 2022), set per index with ``year_of``.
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
from rounding import round_value

ACADEMIC = re.compile(r"(?<!\d)(20\d{2})/(\d{2})(?!\d)")


def _text(cell: Any) -> str:
    return re.sub(r"\s+", " ", str(cell)).strip() if cell is not None else ""


def _label(row: tuple) -> str:
    """The row's label: its first text cell among the first two (some rows start blank
    or with a line number such as "3")."""
    for cell in row[:2]:
        if isinstance(cell, str) and cell.strip() and not cell.strip().isdigit():
            return _text(cell)
    return ""


def _plain_year(cell: Any) -> int | None:
    """A header cell that is only a year: 2025, "2025", "2024(3)" or a 2025-12-31 date."""
    if hasattr(cell, "year") and hasattr(cell, "month"):
        return int(cell.year)
    if isinstance(cell, (int, float)) and not isinstance(cell, bool):
        return int(cell) if float(cell).is_integer() and 1990 <= cell <= 2100 else None
    m = re.fullmatch(r"(19\d{2}|20\d{2})(?:\.0)?", re.sub(r"\(\d+\)", "", _text(cell)).strip())
    return int(m[1]) if m else None


def _num(cell: Any) -> float | None:
    if isinstance(cell, bool):
        return None
    if isinstance(cell, (int, float)):
        return float(cell)
    return None


def _numbers(row: tuple) -> list[float]:
    return [v for v in (_num(c) for c in row) if v is not None]


def _row_year(row: tuple) -> int | None:
    """2024, "2024 - TOTAL" or "2023(3)" in the first cell."""
    m = re.match(r"\s*(20\d{2})(?:\.0)?\b", re.sub(r"\(\d+\)", "", _text(row[0]))) if row else None
    return int(m[1]) if m else None


def _end_year(start: int, short: str) -> int:
    end = (start // 100) * 100 + int(short)
    return end if end > start else end + 100


def _academic(cell: Any, year_of: str) -> int | None:
    m = ACADEMIC.fullmatch(re.sub(r"\(\d+\)", "", _text(cell)).strip())
    if not m:
        return None
    start = int(m[1])
    return start if year_of == "start" else _end_year(start, m[2])


def _sheets(doc: CachedDocument) -> dict[str, list[tuple]]:
    wb = _open_workbook(doc.path)
    try:
        return {name: list(wb[name].iter_rows(values_only=True)) for name in wb.sheetnames}
    finally:
        wb.close()


def _close(a: float, b: float, tol: float) -> bool:
    return abs(a - b) <= tol


def read_year_rows(rows: list[tuple], cfg: dict[str, Any]) -> dict[int, tuple[float, str]]:
    block = str(cfg["block"])
    start = next((i for i, r in enumerate(rows) if r and _label(r) == block), None)
    if start is None:
        raise AdapterError(f"block {block!r} not found")
    vcol, ccol, bcol = int(cfg["value_col"]), cfg.get("count_col"), cfg.get("base_col")
    out: dict[int, tuple[float, str]] = {}
    for row in rows[start + 1 :]:
        year = _row_year(row)
        if year is None:
            break  # the next block
        nums = _numbers(row[1:])  # the first cell is the year (a number in some editions)
        if len(nums) <= vcol:
            raise AdapterError(f"{year}: row has {len(nums)} numbers")
        value = nums[vcol]
        if ccol is not None and bcol is not None:
            count, base = nums[int(ccol)], nums[int(bcol)]
            if not base or not _close(count / base * 100, value, 0.06):
                raise AdapterError(f"{year}: {count:.0f}/{base:.0f} is not {value}%")
        out[year] = (value, " | ".join(_text(c) for c in row if c is not None))
    if not out:
        raise AdapterError(f"block {block!r} has no years")
    return out


def _year_columns(rows: list[tuple], year_of: str) -> dict[int, int]:
    """Column → year from the header cells written like 2024/25 (first header that has them)."""
    for row in rows[:20]:
        cols = {j: y for j, c in enumerate(row) if (y := _academic(c, year_of)) is not None}
        if len(cols) >= 2:
            return cols
    raise AdapterError("no academic-year header (2024/25) found")


def read_degree_columns(rows: list[tuple], cfg: dict[str, Any], label: str, year_of: str) -> dict[int, tuple[float, str]]:
    cols = _year_columns(rows, year_of)
    total_label = str(cfg.get("total_row") or "GRAND TOTAL")
    check_sum = bool(cfg.get("check_sum", True))
    start = next((i for i, r in enumerate(rows) if r and _label(r) == total_label), None)
    if start is None:
        raise AdapterError(f"row {total_label!r} not found")
    block: dict[str, tuple] = {}
    for row in rows[start + 1 :]:
        name = _label(row) if row else ""
        if not name or name in block or not _numbers(row[1:]):
            break  # the first block ends at a heading, a blank label or a repeated one
        block[name] = row
    if label not in block:
        raise AdapterError(f"row {label!r} not in the {total_label} block")
    out: dict[int, tuple[float, str]] = {}
    for j, year in cols.items():
        value = _num(block[label][j])
        if value is None:
            continue
        if check_sum:  # the block's rows (one per degree) must add up to its total
            total = _num(rows[start][j])
            got = sum(_num(r[j]) or 0 for r in block.values())
            if total is None or not _close(got, total, 1):
                raise AdapterError(f"{year}: degrees add up to {got:.0f}, total says {total}")
        out[year] = (value, f"{label} {year}: {value:.0f}")
    return out


def read_single_year(rows: list[tuple], cfg: dict[str, Any], year_of: str) -> dict[int, tuple[float, str]]:
    title = " ".join(_text(c) for r in rows[:4] for c in r if c is not None)
    m = ACADEMIC.search(title)
    if not m:
        raise AdapterError("no academic year in the table title")
    start = int(m[1])
    year = start if year_of == "start" else _end_year(start, m[2])
    label = str(cfg["row"])
    row = next((r for r in rows if r and _label(r) == label), None)
    if row is None:
        raise AdapterError(f"row {label!r} not found")
    nums = _numbers(row)
    value = nums[int(cfg["value_col"])]
    check = cfg.get("sum_cols")  # value = sum of these columns
    if check and not _close(sum(nums[int(i)] for i in check), value, 1):
        raise AdapterError(f"{year}: {label} parts don't add up to {value:.0f}")
    return {year: (value, " | ".join(_text(c) for c in row if c is not None))}


def read_year_columns(rows: list[tuple], cfg: dict[str, Any]) -> dict[int, tuple[float, str]]:
    header = None
    for row in rows[:20]:
        cols = {j: y for j, c in enumerate(row) if (y := _plain_year(c)) is not None}
        if len(cols) >= 3:
            header = cols
            break
    if header is None:
        raise AdapterError("no header row with years")
    pattern = re.compile(str(cfg["row"]))
    occurrence = int(cfg.get("occurrence") or 1)
    hits = [r for r in rows if r and pattern.search(_label(r))]
    if len(hits) < occurrence:
        raise AdapterError(f"row {cfg['row']!r} #{occurrence} not found ({len(hits)} matches)")
    row = hits[occurrence - 1]
    scale = float(cfg.get("scale") or 1)
    out: dict[int, tuple[float, str]] = {}
    for j, year in header.items():
        value = _num(row[j]) if j < len(row) else None
        if value is None and j < len(row) and isinstance(row[j], str):
            try:
                value = float(row[j].replace(",", ""))
            except ValueError:
                value = None
        if value is not None:
            out[year] = (value * scale, f"{_label(row)} {year}: {row[j]}")
    if not out:
        raise AdapterError(f"row {cfg['row']!r} has no yearly values")
    return out


def read_staff_columns(sheets: dict[str, list[tuple]], cfg: dict[str, Any], year_of: str) -> dict[int, tuple[float, str]]:
    column = str(cfg["column"])
    section = str(cfg.get("section") or "SENIOR STAFF - TOTAL")
    out: dict[int, tuple[float, str]] = {}
    for name, rows in sheets.items():
        try:
            cols = _year_columns(rows, year_of)
        except AdapterError:
            continue
        header = next((r for r in rows[:20] if sum(_text(c) == column for c in r) == len(cols)), None)
        if header is None:
            raise AdapterError(f"{name}: no {column!r} header for each year")
        sec = next((i for i, r in enumerate(rows) if r and _label(r) == section), None)
        if sec is None or sec + 1 >= len(rows) or "ABSOLUTE" not in _text(rows[sec + 1][0]).upper():
            raise AdapterError(f"{name}: {section!r} absolute-number row not found")
        values = rows[sec + 1]
        # Each year header sits over its block of institution columns; the year's
        # column is the matching header cell nearest to its right (Hebrew layout).
        inst_cols = [j for j, c in enumerate(header) if _text(c) == column]
        for (j, year), inst in zip(sorted(cols.items()), sorted(inst_cols)):
            value = _num(values[inst])
            if value is not None:
                out[year] = (value, f"{name} {column} {year}: {value:.0f}")
    if not out:
        raise AdapterError("no sheet with academic-year columns")
    return out


def population_by_year(series_id: int) -> dict[int, float]:
    """CBS yearly series as {year: value}, e.g. 3700 = population at end of year (thousands)."""
    from adapters.cbs_series import fetch_series, parse_obs

    _, points = parse_obs(fetch_series(series_id, 60))
    return {int(p["time_period"][:4]): float(p["value"]) for p in points}


def per_capita(years: dict[int, tuple[float, str]], cfg: dict[str, Any], population=None) -> dict[int, tuple[float, str]]:
    """Turn counts into a rate: count ÷ (population × unit) × per. Years without population are left out."""
    population = population or population_by_year  # looked up at call time (tests patch it)
    pop = population(int(cfg["cbs_series"]))
    unit, per = float(cfg.get("unit", 1000)), float(cfg.get("per", 100000))
    out: dict[int, tuple[float, str]] = {}
    for year, (count, quote) in years.items():
        if year in pop and pop[year]:
            out[year] = (count / (pop[year] * unit) * per, f"{quote}; population {pop[year]:g}k (CBS series {cfg['cbs_series']})")
    return out


def extract_yearbook_xlsx(
    spec: DocSpec,
    doc: CachedDocument,
    entries: list[Entry],
    *,
    since: date,
    today: date,
) -> list[Observation]:
    cfg = spec.table
    sheets = _sheets(doc)
    sheet_re = cfg.get("sheet_regex")
    names = [n for n in sheets if not sheet_re or re.search(str(sheet_re), n)]
    if not names:
        raise AdapterError(f"yearbook_xlsx[{spec.key}] {doc.edition}: no sheet matches {sheet_re!r}")
    first = sheets[names[0]]
    title_re = cfg.get("title_regex")
    if title_re and not any(re.search(str(title_re), _text(c)) for r in first[:6] for c in r):
        raise AdapterError(f"yearbook_xlsx[{spec.key}] {doc.edition}: this is another table")
    layout = str(cfg.get("layout"))
    out: list[Observation] = []
    for entry in entries:
        icfg = {**cfg, **spec.indexes[entry.key]}
        year_of = str(icfg.get("year_of") or "end")
        try:
            if layout == "year_rows":
                years = read_year_rows(first, icfg)
            elif layout == "degree_columns":
                years = read_degree_columns(first, icfg, str(icfg["row"]), year_of)
            elif layout == "single_year":
                years = read_single_year(first, icfg, year_of)
            elif layout == "year_columns":
                years = read_year_columns(first, icfg)
            elif layout == "staff_columns":
                years = read_staff_columns(sheets, icfg, year_of)
            else:
                raise AdapterError(f"unknown layout {layout!r}")
        except AdapterError as exc:
            raise AdapterError(f"yearbook_xlsx[{spec.key}] {doc.edition}: {exc}") from exc
        if icfg.get("per_capita"):
            years = per_capita(years, icfg["per_capita"])
        decimals = icfg.get("decimals")
        step = int(icfg.get("round_to") or 0)
        # Older years in these tables use other methods or vintages than the site's
        # series, so each index says where its comparable series starts.
        first_year = int(icfg.get("first_year") or 0)
        for year, (value, quote) in sorted(years.items()):
            period = date(year, 1, 1)
            if period < since or period > today or year < first_year:
                continue
            shown = round_value(value, decimals=decimals, round_to=step or None)
            out.append(
                Observation(
                    key=entry.key,
                    period=period,
                    value=float(shown),
                    raw_value=str(value),
                    source_url=doc.page_url or doc.url,
                    method="table",
                    confidence=1.0,
                    evidence={
                        "doc_key": spec.key,
                        "document_sha256": doc.sha256,
                        "document_id": doc.db_id,
                        "edition": doc.edition,
                        "extractor": "yearbook_xlsx",
                        "layout": layout,
                        "file_url": doc.url,
                        "quote": quote,
                    },
                )
            )
    return out
