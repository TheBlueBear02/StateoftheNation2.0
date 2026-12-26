"""Energy Ministry monthly fuel price notice (gov.il PDF), read without an LLM (tier B).

The notice announces next month's maximum price of 95-octane petrol at the pump:

    מחירי הדלק לחודש ינואר 2026 ...
    המחיר המרבי לליטר בנזין 95 ... בשירות עצמי )כולל מע"מ( לא יעלה על 6.85 ש"ח לליטר ...
    המחיר המרבי לליטר בנזין 95 ... בשירות עצמי באילת )ללא מע"מ( לא יעלה על 5.80 ...

We take the first self-service price that is not the Eilat one, and only from a notice
whose title names the month the index wants (``month``, default January). The ministry's
own price API and calculator answer scripts with HTTP 403, so the notice is the source.
"""

from __future__ import annotations

import logging
import re
from datetime import date
from pathlib import Path

from adapters.base import AdapterError
from doc_cache import CachedDocument
from documents_registry import DocSpec
from models import Observation
from registry import Entry

log = logging.getLogger(__name__)

HEBREW_MONTHS = (
    "ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני",
    "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר",
)
_PRICE = re.compile(r"לא\s+יעלה\s+על\s+(\d{1,2}\.\d{2})\s*ש\s*\"?\s*ח")
_SELF_SERVICE = re.compile(r"בשירות\s+עצמי")


def read_text(path: Path, max_pages: int = 2) -> str:
    # pdfium gives the Hebrew in logical order (pdfplumber reverses it).
    import pypdfium2 as pdfium

    pdf = pdfium.PdfDocument(str(path))
    try:
        return "\n".join(
            pdf[i].get_textpage().get_text_range() for i in range(min(len(pdf), max_pages))
        )
    finally:
        pdf.close()


def notice_month(text: str) -> date | None:
    """The month the notice sets prices for, from "מחירי הדלק לחודש ינואר 2026"."""
    m = re.search(r"לחודש\s+(" + "|".join(HEBREW_MONTHS) + r")\s+(20\d{2})", text)
    if not m:
        return None
    return date(int(m[2]), HEBREW_MONTHS.index(m[1]) + 1, 1)


def self_service_price(text: str) -> tuple[float, str]:
    """The national (not Eilat) self-service price, with the sentence it came from."""
    flat = re.sub(r"\s+", " ", text)
    for sentence in re.split(r"(?=המחיר המרבי)", flat):
        if not _SELF_SERVICE.search(sentence) or "באילת" in sentence:
            continue
        m = _PRICE.search(sentence)
        if m:
            return float(m[1]), sentence[: m.end()].strip()
    raise AdapterError("no national self-service price sentence")


def extract_fuel_notice(
    spec: DocSpec,
    doc: CachedDocument,
    entries: list[Entry],
    *,
    since: date,
    today: date,
) -> list[Observation]:
    text = read_text(Path(doc.path))
    month = notice_month(text)
    if month is None:
        raise AdapterError(f"fuel_notice[{spec.key}] {doc.edition}: no 'לחודש <month> <year>' title")
    price, quote = self_service_price(text)
    out: list[Observation] = []
    for entry in entries:
        icfg = spec.indexes.get(entry.key, {})
        want = int(icfg.get("month") or 1)
        if month.month != want:
            log.info("fuel_notice[%s] %s is for %s, index %s wants month %s",
                     spec.key, doc.edition, month, entry.key, want)
            continue
        if month < since or month > date(today.year + 1, 1, 1):
            continue
        out.append(
            Observation(
                key=entry.key,
                period=month,
                value=price,
                raw_value=str(price),
                source_url=doc.page_url or doc.url,
                method="table",
                confidence=1.0,
                evidence={
                    "doc_key": spec.key,
                    "document_sha256": doc.sha256,
                    "document_id": doc.db_id,
                    "edition": doc.edition,
                    "extractor": "fuel_notice",
                    "quote": quote[-300:],
                },
            )
        )
    return out
