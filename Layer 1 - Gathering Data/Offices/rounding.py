"""Half-up rounding shared by adapters and extractors (the site rounds 15.45 to 15.5)."""

from __future__ import annotations

from decimal import ROUND_HALF_UP, Decimal


def round_value(value: float, *, decimals: int | None = None, round_to: int | None = None) -> float:
    """Half-up rounding like the site (15.45 → 15.5; Python's round() gives 15.4)."""
    d = Decimal(str(value))
    if round_to:
        step = Decimal(int(round_to))
        d = (d / step).quantize(Decimal(1), rounding=ROUND_HALF_UP) * step
    if decimals is not None:
        d = d.quantize(Decimal(1).scaleb(-int(decimals)), rounding=ROUND_HALF_UP)
    return float(d)
