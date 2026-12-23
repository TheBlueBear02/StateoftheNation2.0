"""Adapter contract + shared HTTP helper.

An adapter receives every due task for its family in ONE call (so a source is
fetched once per night) and returns Observations for any periods >= task.since.
It must not decide labels, publish, or validate — that happens downstream.
"""

from __future__ import annotations

import logging
import time
from dataclasses import dataclass
from datetime import date
from typing import Any, Protocol

import requests

from models import Observation
from registry import Entry

log = logging.getLogger(__name__)

USER_AGENT = "StateOfTheNationKpiBot/1.0 (+https://www.stateofthenation.co.il)"


@dataclass
class FetchTask:
    entry: Entry
    since: date            # earliest period the caller cares about (target minus revision lookback)


class AdapterError(RuntimeError):
    pass


class Adapter(Protocol):
    family: str
    method: str

    def fetch(self, tasks: list[FetchTask], today: date) -> list[Observation]: ...


# Backoff between attempts, in seconds. CBS's API drops connections for a few minutes at
# a time (the 2026-12-21 nightly run failed after 3 quick attempts), so the last waits
# are long. A client error (4xx except 429) is not retried: it won't fix itself.
RETRY_WAITS = (5, 15, 45, 90)


def get_json(url: str, params: dict[str, Any] | None = None, *, retries: int = 5, timeout: int = 30) -> Any:
    last: Exception | None = None
    for attempt in range(1, retries + 1):
        try:
            r = requests.get(url, params=params, timeout=timeout, headers={"User-Agent": USER_AGENT})
            r.raise_for_status()
            return r.json()
        except (requests.RequestException, ValueError) as exc:
            last = exc
            log.warning("GET %s failed (attempt %d/%d): %s", url, attempt, retries, exc)
            status = getattr(getattr(exc, "response", None), "status_code", None)
            if status is not None and 400 <= status < 500 and status != 429:
                break
            if attempt < retries:
                time.sleep(RETRY_WAITS[min(attempt - 1, len(RETRY_WAITS) - 1)])
    raise AdapterError(f"GET {url} failed after {retries} attempts: {last}")
