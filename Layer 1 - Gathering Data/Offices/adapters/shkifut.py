"""Ministry of Education transparency site — shkifut.education.gov.il/api/data

The site is an Angular app; its backend answers plain GETs with JSON. It is not a
documented API, so every response is checked for the fields we read and a missing
field fails loudly instead of returning nothing.

Year convention: ``SHANA_LOAZITH`` / bagrut ``Year`` is the calendar year in which
the school year ends (2025 = תשפ"ה, 2024/25). That is the year stored on the site.

params (per registry entry):
  metric: one of METRICS below
  sector: for avg_class_size / pupil_share, the TEUR_SUG_PIKOH value
          (ממלכתי, ממלכתי דתי, חרדי)
  index_id: for bagrut_index, the Id in nationalEduPic (e.g. ACHUZ_MATEM_5YL)
  decimals: round half-up to this many decimals (default: none)
  round_to: round to a multiple of this integer (e.g. 10)

A year that is not out yet answers 200 with ``artziKlali: null``; it is skipped.
"""

from __future__ import annotations

import logging
from datetime import date
from typing import Any

from adapters.base import AdapterError, FetchTask, get_json
from models import Observation
from rounding import round_value

log = logging.getLogger(__name__)

BASE = "https://shkifut.education.gov.il/api/data"
FIRST_YEAR = 2014  # the site has nothing earlier

# metric → (endpoint kind, field)
METRICS: dict[str, tuple[str, str]] = {
    "avg_class_size": ("history_sector", "mispar_talmidim_bekita_arzi"),
    "pupil_share": ("history_sector", "Achuz_talmidim_arzi"),
    "total_students": ("national", "TALMIDIM"),
    "cost_per_student": ("national", "ALUT_TALMID"),
    "bagrut_index": ("edupic", "IndexValue"),
}

PUBLIC_PAGES = {
    "history_sector": "https://shkifut.education.gov.il/home",
    "national": "https://shkifut.education.gov.il/home",
    "edupic": "https://shkifut.education.gov.il/home/educationPicture?bagrut=true",
}


def _require(row: dict[str, Any], field: str, where: str) -> Any:
    if field not in row:
        raise AdapterError(f"shkifut: field {field!r} missing in {where} (layout changed?)")
    return row[field]


def history_by_sector(payload: dict[str, Any], sector: str, field: str) -> dict[int, float]:
    rows = payload.get("arziPikuch")
    if not isinstance(rows, list) or not rows:
        raise AdapterError("shkifut: NationalHistory has no arziPikuch rows")
    out: dict[int, float] = {}
    for row in rows:
        if row.get("TEUR_SUG_PIKOH") != sector:
            continue
        value = _require(row, field, "arziPikuch")
        if value is not None:
            out[int(_require(row, "SHANA_LOAZITH", "arziPikuch"))] = float(value)
    if not out:
        raise AdapterError(f"shkifut: no arziPikuch rows for sector {sector!r}")
    return out


def national_value(payload: dict[str, Any], field: str) -> tuple[int, float] | None:
    national = payload.get("national") or {}
    row = national.get("artziKlali")
    if not row:
        return None  # year not released yet
    value = _require(row, field, "artziKlali")
    if value is None:
        return None
    return int(_require(row, "SHANA_LOAZITH", "artziKlali")), float(value)


def edupic_history(payload: dict[str, Any], index_id: str) -> dict[int, float]:
    for group in payload.get("groups") or []:
        for cls in group.get("Classes") or []:
            for idx in cls.get("Indexes") or []:
                if idx.get("Id") == index_id:
                    return {
                        int(h["Year"]): float(h["IndexValue"])
                        for h in idx.get("History") or []
                        if h.get("IndexValue") is not None
                    }
    raise AdapterError(f"shkifut: bagrut index {index_id!r} not found in nationalEduPic")


class ShkifutAdapter:
    family = "shkifut"
    method = "api_unofficial"

    def __init__(self) -> None:
        self._cache: dict[str, Any] = {}

    def _get(self, path: str, params: dict[str, Any] | None = None) -> Any:
        key = path + repr(sorted((params or {}).items()))
        if key not in self._cache:
            self._cache[key] = get_json(f"{BASE}/{path}", params, timeout=60)
        return self._cache[key]

    def _series(self, entry_params: dict[str, Any], today: date, since: date) -> tuple[dict[int, float], str]:
        metric = str(entry_params.get("metric"))
        if metric not in METRICS:
            raise AdapterError(f"shkifut: unknown metric {metric!r}")
        kind, field = METRICS[metric]
        if kind == "history_sector":
            sector = str(entry_params.get("sector") or "")
            if not sector:
                raise AdapterError(f"shkifut: metric {metric} needs a sector")
            return history_by_sector(self._get("NationalHistory"), sector, field), f"{BASE}/NationalHistory"
        if kind == "edupic":
            index_id = str(entry_params.get("index_id") or "")
            return edupic_history(self._get("nationalEduPic"), index_id), f"{BASE}/nationalEduPic"
        # national: one call per school year, from the first wanted year to the current one
        out: dict[int, float] = {}
        for year in range(max(FIRST_YEAR, since.year), today.year + 1):
            got = national_value(self._get("national/", {"year": year}), field)
            if got is not None:
                out[got[0]] = got[1]
        return out, f"{BASE}/national/?year=YYYY"

    def fetch(self, tasks: list[FetchTask], today: date) -> list[Observation]:
        out: list[Observation] = []
        for t in tasks:
            p = t.entry.params
            series, api_url = self._series(p, today, t.since)
            kind = METRICS[str(p["metric"])][0]
            decimals = p.get("decimals")
            round_to = p.get("round_to")
            for year, raw in sorted(series.items()):
                period = date(year, 1, 1)
                if period < t.since or year > today.year:
                    continue
                value = round_value(
                    raw,
                    decimals=int(decimals) if decimals is not None else None,
                    round_to=int(round_to) if round_to else None,
                )
                out.append(
                    Observation(
                        key=t.entry.key,
                        period=period,
                        value=value,
                        raw_value=str(raw),
                        source_url=PUBLIC_PAGES[kind],
                        method=self.method,
                        evidence={"api": api_url, "metric": p["metric"], "school_year_end": year},
                    )
                )
        return out
