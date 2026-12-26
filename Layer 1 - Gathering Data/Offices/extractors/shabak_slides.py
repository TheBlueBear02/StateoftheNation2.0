"""Read the Shabak monthly deck by its layout, without the LLM.

Two slides defeat text-only extraction:
  - The arrests slide («מעצרי פעילי טרור») draws its title as artwork, so its text is a
    bare total plus a regional split, easily taken for the attacks total.
  - The casualties slide shows killed and wounded for three months; only colour (red =
    killed) and position (rightmost bar = the report's month) tell the numbers apart.

Each reader returns None unless its slide looks exactly as expected; the caller then
falls back to the LLM. Values stay pending for review either way (method="table").
"""

from __future__ import annotations

import logging
import re
from datetime import date
from typing import Any

import pdfplumber

from discover import HEBREW_MONTHS
from doc_cache import CachedDocument
from documents_registry import DocSpec
from models import Observation
from registry import Entry

log = logging.getLogger(__name__)

ATTACKS_LABEL = "משמעותיים"
CASUALTY_LABELS = ("פצוע", "הרוג")
_MONTH_WORDS = set(HEBREW_MONTHS) | {m[::-1] for m in HEBREW_MONTHS}


def _has(text: str, label: str) -> bool:
    return label in text or label[::-1] in text


def _is_red(color: Any) -> bool:
    if not isinstance(color, (tuple, list)) or len(color) != 3:
        return False
    r, g, b = color
    return r > 0.6 and g < 0.5 and b < 0.5


def read_attacks_total(words: list[dict], text: str) -> int | None:
    """Headline of the terror-map slide; accepted only if the attack types add up to it."""
    if not _has(text, ATTACKS_LABEL):
        return None
    nums = [
        (float(w["bottom"]) - float(w["top"]), int(w["text"]))
        for w in words
        if re.fullmatch(r"\d{1,4}", w["text"]) and not re.fullmatch(r"20\d{2}", w["text"])
    ]
    if len(nums) < 2:
        return None
    nums.sort(reverse=True)
    headline = nums[0][1]
    return headline if sum(n for _, n in nums[1:]) == headline else None


def read_killed(words: list[dict], text: str) -> int | None:
    """Red value of the rightmost bar pair on the casualties slide.

    Month names are used only to find the axis: the April 2026 deck kept March's labels,
    but its rightmost bars were April's.
    """
    if not any(_has(text, label) for label in CASUALTY_LABELS):
        return None
    months = [w for w in words if w["text"] in _MONTH_WORDS]
    if len(months) < 3:
        return None
    axis_top = max(float(w["top"]) for w in months)
    axis = [w for w in months if abs(float(w["top"]) - axis_top) < 4]
    if len(axis) != 3:
        return None
    left = min(float(w["x0"]) for w in axis) - 40
    chart = [
        w
        for w in words
        if re.fullmatch(r"\d{1,3}", w["text"])
        and float(w["top"]) < axis_top
        and float(w["x0"]) > left
    ]
    red = [w for w in chart if _is_red(w.get("non_stroking_color"))]
    if len(red) != 3 or len(chart) != 6:
        return None
    last_axis = max(axis, key=lambda w: float(w["x0"]))
    last = max(red, key=lambda w: float(w["x0"]))
    if abs(float(last["x0"]) - float(last_axis["x0"])) > 80:
        return None
    return int(last["text"])


READERS = {
    "attacks_total": (read_attacks_total, "פיגועים משמעותיים וטרור עממי"),
    "killed": (read_killed, "הרוגים"),
}


def extract_shabak_slides(
    spec: DocSpec, doc: CachedDocument, entries: list[Entry], *, month: date
) -> list[Observation]:
    """Observations for the fields that could be read for sure (maybe none)."""
    fields = {e.key: (spec.indexes.get(e.key) or {}).get("field") for e in entries}
    found: dict[str, tuple[int, int]] = {}  # field → (page, value)
    try:
        with pdfplumber.open(doc.path) as pdf:
            for page in pdf.pages:
                text = page.extract_text() or ""
                words = page.extract_words(extra_attrs=["non_stroking_color"])
                for field, (reader, _) in READERS.items():
                    if field not in found:
                        value = reader(words, text)
                        if value is not None:
                            found[field] = (page.page_number, value)
    except Exception as exc:  # noqa: BLE001 — the LLM is the fallback
        log.warning("shabak_slides: could not read %s: %s", doc.path.name, exc)
        return []

    out: list[Observation] = []
    for key, field in fields.items():
        if field not in found:
            log.info("shabak_slides[%s]: %s not readable by layout", doc.edition, field)
            continue
        page_number, value = found[field]
        out.append(
            Observation(
                key=key,
                period=month,
                value=float(value),
                raw_value=str(value),
                source_url=doc.url,
                method="table",
                confidence=1.0,
                evidence={
                    "doc_key": spec.key,
                    "document_sha256": doc.sha256,
                    "document_id": doc.db_id,
                    "edition": doc.edition,
                    "page": page_number,
                    "quote": f"{READERS[field][1]} {value}",
                    "extractor": "shabak_slides",
                },
            )
        )
    return out
