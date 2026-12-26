"""PDF page text helpers: pdfplumber extract, Hebrew RTL repair, anchor windowing."""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass

log = logging.getLogger(__name__)

HEBREW_RE = re.compile(r"[\u0590-\u05FF]")


@dataclass
class PdfPage:
    number: int  # 1-based
    text: str


def _hebrew_ratio(text: str) -> float:
    letters = [c for c in text if c.isalpha() or HEBREW_RE.match(c)]
    if not letters:
        return 0.0
    heb = sum(1 for c in letters if HEBREW_RE.match(c))
    return heb / len(letters)


# Common yearbook words as emitted by pdfplumber when the whole token is reversed.
_REVERSED_MARKERS = (
    "תוריבע",  # עבירות
    "שוכר",  # רכוש
    "הבינג",  # גניבה
    "בכר",  # רכב
    "םיקית",  # תיקים
    "ןותנשה",  # השנתון
    "תרטשמ",  # משטרת
)


def _token_looks_reversed(token: str) -> bool:
    """Heuristic: Hebrew word that is more plausible when reversed."""
    if len(token) < 3 or not HEBREW_RE.search(token):
        return False
    bare = re.sub(r"[^\u0590-\u05FF]", "", token)
    if bare in _REVERSED_MARKERS:
        return True
    # Short words like רכב↔בכר are too ambiguous for the proclitic test.
    if len(bare) < 4:
        return False
    flipped = bare[::-1]
    return bool(flipped) and flipped[0] in "ובכלמש" and bare[0] not in "ובכלמש"


def maybe_fix_hebrew_rtl(text: str) -> str:
    """If a large share of Hebrew tokens look reversed, flip each Hebrew run."""
    if _hebrew_ratio(text) < 0.15:
        return text
    tokens = re.findall(r"\S+|\s+", text)
    hebrew_tokens = [t for t in tokens if HEBREW_RE.search(t) and t.strip()]
    if not hebrew_tokens:
        return text
    reversed_share = sum(1 for t in hebrew_tokens if _token_looks_reversed(t)) / len(hebrew_tokens)
    # Also trigger when several known reversed markers appear (table-heavy pages).
    marker_hits = sum(1 for m in _REVERSED_MARKERS if m in text)
    if reversed_share < 0.25 and marker_hits < 3:
        return text
    out: list[str] = []
    for t in tokens:
        if HEBREW_RE.search(t) and t.strip():
            # Flip contiguous Hebrew letters inside the token; keep digits/punct.
            out.append(re.sub(r"[\u0590-\u05FF]+", lambda m: m.group(0)[::-1], t))
        else:
            out.append(t)
    return "".join(out)


CHART_HEADER = "[Chart values by year column, read from positions on the page]"
_YEAR_RE = re.compile(r"(19|20)\d{2}")
_NUM_RE = re.compile(r"-?\d{1,3}(,\d{3})+(\.\d+)?|-?\d+(\.\d+)?%?")


def _xc(w: dict) -> float:
    return (float(w["x0"]) + float(w["x1"])) / 2


def chart_year_columns(words: list[dict]) -> list[str]:
    """Read year-axis charts by position: one line per series, `2024=286,983; ...`.

    Line-by-line text loses which number sits over which year. In a line chart the
    labels follow the line, so 2024–2025 can drop to a text line of their own and
    the model pairs them with the wrong years. Here each number above a row of
    years (an x axis) goes to the year whose label is straight below it, and the
    k-th number from the top of every column belongs to series k.

    Value labels sit right over their year (within a point or two in the police
    yearbook), while percent-change labels sit between years and the table number
    ("1.1") sits in the title. So a number must be within a fifth of the year spacing,
    percentages count only on a chart that has no plain numbers, and each line is
    named by the chart title (plus the text beside the chart when it has several series).
    """
    rows: dict[int, list[dict]] = {}
    for w in words:
        if _YEAR_RE.fullmatch(w["text"]):
            rows.setdefault(round(float(w["top"]) / 3), []).append(w)
    axes = []
    for ws in rows.values():
        years = {w["text"]: w for w in ws}
        if len(years) < 3:
            continue
        axis = sorted(years.values(), key=_xc)
        # A real axis: consecutive years in order (either direction), evenly spaced.
        # Year-like numbers in a row (district counts such as 2,021 printed bare) are not.
        steps = {int(b["text"]) - int(a["text"]) for a, b in zip(axis, axis[1:])}
        gaps = [_xc(b) - _xc(a) for a, b in zip(axis, axis[1:])]
        if len(steps) == 1 and steps <= {1, -1} and max(gaps) <= 1.5 * min(gaps):
            axes.append(axis)
    axes.sort(key=lambda a: float(a[0]["top"]))

    out: list[str] = []
    upper = 0.0
    for axis in axes:
        top = min(float(w["top"]) for w in axis)
        centers = [(_xc(w), w["text"]) for w in axis]
        gaps = [b[0] - a[0] for a, b in zip(centers, centers[1:])]
        reach = min(gaps) * 0.2
        lo_x, hi_x = centers[0][0] - min(gaps) / 2, centers[-1][0] + min(gaps) / 2

        upper_band = upper
        band = [w for w in words if upper <= float(w["top"]) and float(w["bottom"]) <= top]
        upper = float(max(w["bottom"] for w in axis))
        nums = [w for w in band if _NUM_RE.fullmatch(w["text"]) and not _YEAR_RE.fullmatch(w["text"])]

        def columns(candidates: list[dict]) -> dict[str, list[dict]]:
            cols: dict[str, list[dict]] = {y: [] for _, y in centers}
            for w in candidates:
                dist, year = min((abs(_xc(w) - c), y) for c, y in centers)
                if dist <= reach:
                    cols[year].append(w)
            return cols

        cols = columns([w for w in nums if not w["text"].endswith("%")])
        if sum(1 for v in cols.values() if v) < 2:
            cols = columns([w for w in nums if w["text"].endswith("%")])

        # A table's year header has its numbers below it, one text line per row,
        # which line-by-line text already keeps in order. Charts have them above.
        below = [w for w in words if upper <= float(w["top"]) <= upper + 150
                 and _NUM_RE.fullmatch(w["text"]) and not _YEAR_RE.fullmatch(w["text"])]
        if sum(map(len, columns(below).values())) > sum(map(len, cols.values())):
            continue

        # Most columns carry one number per series; a stray number (a table id like
        # "1.5" in the title) must not set the count.
        counts = [len(v) for v in cols.values() if v]
        if not counts:
            continue
        n = max(set(counts), key=lambda c: (counts.count(c), c))
        # A column with extra numbers keeps the n nearest the axis (the extra one is
        # usually title text above the chart).
        full = {
            y: sorted(v, key=lambda w: float(w["top"]))[-n:] for y, v in cols.items() if len(v) >= n
        }
        if len(full) < 2:
            continue
        # Several series are told apart only by height. Lines that cross swap ranks
        # (ranking still leaves their bands just touching), so the chart is read only
        # when each series stays in its own band with at least a label's height between.
        bands = [
            (min(float(v[k]["top"]) for v in full.values()), max(float(v[k]["bottom"]) for v in full.values()))
            for k in range(n)
        ]
        label_h = max(float(w["bottom"]) - float(w["top"]) for v in full.values() for w in v)
        if any(bands[k + 1][0] - bands[k][1] < label_h for k in range(n - 1)):
            continue
        def reading(ws: list[dict]) -> str:
            # Rows top to bottom; Hebrew reads right to left, so higher x first.
            return " ".join(w["text"] for w in sorted(ws, key=lambda w: (round(float(w["top"]) / 3), -_xc(w))))

        first = min(float(v[0]["top"]) for v in full.values())
        title = reading([w for w in band if first - 60 <= float(w["top"]) < first - 4])
        side = [w for w in band if re.search(r"[^\W\d_]", w["text"]) and not lo_x <= _xc(w) <= hi_x]
        for k in range(n):
            ys = [float(v[k]["top"]) for v in full.values()]
            near = [w for w in side if min(ys) - 14 <= float(w["top"]) <= max(ys) + 14]
            name = reading(near) or (f"series {k + 1}" if n > 1 else "")
            label = " — ".join(p for p in (title, name) if p) or f"series {k + 1}"
            pairs = "; ".join(f"{y}={full[y][k]['text']}" for _, y in centers if y in full)
            out.append(f"{label}: {pairs}")
    return out


def extract_pages(path) -> list[PdfPage]:
    try:
        import pdfplumber
    except ImportError as exc:
        raise RuntimeError(
            "pdfplumber is required for PDF extraction — pip install pdfplumber"
        ) from exc

    pages: list[PdfPage] = []
    with pdfplumber.open(str(path)) as pdf:
        for i, page in enumerate(pdf.pages, start=1):
            raw = page.extract_text() or ""
            # Also pull simple tables as TSV so numbers survive better.
            table_bits: list[str] = []
            try:
                for table in page.extract_tables() or []:
                    for row in table:
                        cells = [str(c).strip() if c is not None else "" for c in row]
                        if any(cells):
                            table_bits.append("\t".join(cells))
            except Exception:  # noqa: BLE001
                pass
            text = raw
            if table_bits:
                text = (raw + "\n" + "\n".join(table_bits)).strip()
            try:
                chart = chart_year_columns(page.extract_words() or [])
            except Exception:  # noqa: BLE001 — positions are a bonus, never block the page
                chart = []
            if chart:
                text = (text + "\n" + CHART_HEADER + "\n" + "\n".join(chart)).strip()
            text = maybe_fix_hebrew_rtl(text)
            pages.append(PdfPage(number=i, text=text))
    if not any(p.text.strip() for p in pages):
        log.warning("PDF %s has no extractable text layer (OCR not enabled in v1)", path)
    return pages


def _anchor_variants(anchor: str) -> list[str]:
    """Match both readable Hebrew and pdfplumber-reversed tokens."""
    if not anchor:
        return []
    variants = [anchor]
    # Reverse contiguous Hebrew runs (mirror of maybe_fix_hebrew_rtl).
    flipped = re.sub(r"[\u0590-\u05FF]+", lambda m: m.group(0)[::-1], anchor)
    if flipped != anchor:
        variants.append(flipped)
    # Also whole-string reverse (some extractors reverse the full phrase).
    whole = anchor[::-1]
    if whole not in variants:
        variants.append(whole)
    return variants


def _history_number_anchors(values: list[float]) -> list[str]:
    out: list[str] = []
    for v in values:
        if abs(v - round(v)) < 1e-9:
            n = int(round(v))
            out.append(str(n))
            out.append(f"{n:,}")
        else:
            out.append(f"{v:g}")
    return out


def select_pages(
    pages: list[PdfPage],
    anchors: list[str],
    *,
    neighbors: int = 1,
    prefer_numbers: list[str] | None = None,
    avoid_anchors: list[str] | None = None,
) -> list[PdfPage]:
    """Keep pages that contain any anchor, plus ±neighbors. Fall back to all pages if none hit.

    ``prefer_numbers`` (e.g. recent history values like ``22,165``) boost pages that also
    contain those digits so the LLM sees the table row that matches our series.
    ``avoid_anchors`` demote pages that match look-alike wrong series (e.g. מעצרים vs פיגועים).
    """
    if not pages:
        return []
    variants: list[str] = []
    for a in anchors:
        variants.extend(_anchor_variants(a))
    prefer_numbers = [n for n in (prefer_numbers or []) if n]
    avoid_variants: list[str] = []
    for a in avoid_anchors or []:
        avoid_variants.extend(_anchor_variants(a))

    if not variants and not prefer_numbers:
        return pages

    hits: set[int] = set()
    preferred: set[int] = set()
    avoided: set[int] = set()
    for p in pages:
        text = p.text
        text_hit = any(a in text for a in variants)
        num_hit = any(n in text for n in prefer_numbers)
        avoid_hit = bool(avoid_variants) and any(a in text for a in avoid_variants)
        if text_hit or num_hit:
            hits.add(p.number)
        if avoid_hit and p.number in hits:
            # Only demote if the page also lacks a strong prefer signal.
            if not (text_hit and num_hit):
                avoided.add(p.number)
        if text_hit and num_hit:
            preferred.add(p.number)
        elif num_hit and prefer_numbers:
            preferred.add(p.number)

    if not hits:
        log.info("no anchor hits — sending all %d pages (truncated later by budget)", len(pages))
        return pages

    keep: set[int] = set()
    seed = preferred or hits
    for n in seed:
        for i in range(n - neighbors, n + neighbors + 1):
            if 1 <= i <= pages[-1].number:
                keep.add(i)
    # Always keep plain text hits too (with neighbors), even if prefer_numbers matched elsewhere.
    for n in hits:
        for i in range(n - neighbors, n + neighbors + 1):
            if 1 <= i <= pages[-1].number:
                keep.add(i)

    selected = [p for p in pages if p.number in keep]

    def _rank(p: PdfPage) -> tuple[int, int, int]:
        # 0 = preferred, 1 = normal hit, 2 = avoided look-alike
        if p.number in preferred:
            tier = 0
        elif p.number in avoided:
            tier = 2
        else:
            tier = 1
        return (tier, p.number)

    selected.sort(key=_rank)
    if preferred or avoided:
        log.info(
            "select_pages: %d pages (preferred=%s avoided=%s)",
            len(selected),
            sorted(preferred),
            sorted(avoided),
        )
    return selected


def pages_for_indexes(
    pages: list[PdfPage],
    anchors_by_key: dict[int, list[str]],
    *,
    per_index: int = 3,
) -> list[PdfPage]:
    """Each index's best pages, taken in turns (1st page of every index, then 2nd, ...).

    Document-wide anchors are broad ("תיקים" is on most yearbook pages), so the
    pages they select run past the prompt budget, which cuts in page order: in the
    police yearbook it stopped at page 42 and road accidents (79), staff (111) and
    volunteers (120) never reached the model. Specific per-index anchors find a
    handful of pages each; these go first so every index fits. A hit inside a chart
    block counts triple, since there the values are already paired with years.
    """
    ranked: dict[int, list[PdfPage]] = {}
    for key, anchors in anchors_by_key.items():
        variants = [v for a in anchors for v in _anchor_variants(a)]
        scored = []
        for p in pages:
            score = sum(p.text.count(v) for v in variants)
            if not score:
                continue
            _, _, chart = p.text.partition(CHART_HEADER)
            score += 2 * sum(chart.count(v) for v in variants)
            scored.append((-score, p.number, p))
        ranked[key] = [p for *_, p in sorted(scored, key=lambda t: (t[0], t[1]))][:per_index]

    out: list[PdfPage] = []
    seen: set[int] = set()
    for i in range(per_index):
        for key in anchors_by_key:
            if i < len(ranked[key]) and ranked[key][i].number not in seen:
                seen.add(ranked[key][i].number)
                out.append(ranked[key][i])
    return out


def pages_as_prompt_blocks(pages: list[PdfPage], *, max_chars: int = 60_000) -> str:
    """Serialize selected pages for the LLM, truncating if needed."""
    blocks: list[str] = []
    used = 0
    for p in pages:
        header = f"\n--- page {p.number} ---\n"
        body = p.text.strip()
        if not body:
            continue
        piece = header + body
        if used + len(piece) > max_chars and blocks:
            blocks.append(f"\n--- truncated after page {p.number - 1} (budget {max_chars} chars) ---")
            break
        blocks.append(piece)
        used += len(piece)
    return "".join(blocks).strip()
