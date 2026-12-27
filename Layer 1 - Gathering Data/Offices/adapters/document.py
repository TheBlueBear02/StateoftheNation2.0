"""Document adapter — discover → download (sha256 dedupe) → extract.

Enabled when OFFICE_KPI_DOCUMENTS=true (or --documents on the CLI), or for chosen
sources only: OFFICE_KPI_DOCUMENTS=iaa_monthly_stats,police_yearbook. Until then the
planner keeps document indexes as no_adapter so the nightly API run stays unchanged.

params on each kpi_sources entry stay small (anchor/field); per-document discovery
and prompts live in documents.yaml.

Yearly docs (police yearbook): download the newest edition once; it also prints the
previous years, so the LLM is asked for every missing year up to the edition year.
Monthly one-period-per-file docs (Shabak): each PDF is only that month → discover all
month links, then download+extract each missing month separately.

Uploaded files (admin dashboard → kpi_documents rows with url "upload://<name>" and a
copy in Storage bucket kpi-sources) win over what discovery finds online: for a yearly
doc the newest uploaded edition is read unless a newer edition was already stored from
the web; for a monthly doc an upload replaces the online file for its month.
"""

from __future__ import annotations

import logging
import os
import re
from collections import defaultdict
from datetime import date
from pathlib import Path
from typing import Any

from adapters.base import AdapterError, FetchTask
from doc_cache import CACHE_ROOT, download, download_local, persist_to_store
from discover import DiscoveredDoc, discover, discover_all
from documents_registry import DocSpec, load_documents
from extractors.fuel_notice import extract_fuel_notice
from extractors.yearbook_xlsx import extract_yearbook_xlsx
from extractors.pdf_llm import extract_pdf_llm
from extractors.pdf_table import extract_pdf_table
from extractors.police_tables import extract_police_tables
from extractors.shabak_slides import extract_shabak_slides
from extractors.xlsx_sections import extract_xlsx_sections
from extractors.xlsx_table import extract_xlsx_table
from models import Observation
from periods import next_period, period_end, release_window

log = logging.getLogger(__name__)

FIXTURE_ENV = "OFFICE_KPI_DOC_FIXTURES"  # dir with {doc_key}.pdf / .xlsx overrides
# Cap LLM cost when backfilling many Shabak months in one night.
MAX_MONTHLY_DOCS = int(os.environ.get("MAX_MONTHLY_DOCS_PER_NIGHT", "6"))


UPLOAD_PREFIX = "upload://"
UPLOAD_DIR = CACHE_ROOT / "uploads"
_MONTH_EDITION = re.compile(r"20\d{2}-(0[1-9]|1[0-2])")
_YEAR_EDITION = re.compile(r"20\d{2}")


def _is_upload(row: dict) -> bool:
    return str(row.get("url") or "").startswith(UPLOAD_PREFIX) and bool(row.get("storage_path"))


def pick_yearly_upload(rows: list[dict]) -> dict | None:
    """Newest uploaded edition, unless a newer edition is already stored from the web.

    Ties on edition go to the upload; ties between uploads go to the latest one.
    """
    uploads = [r for r in rows if _is_upload(r) and _YEAR_EDITION.fullmatch(str(r.get("edition") or ""))]
    if not uploads:
        return None
    best = max(uploads, key=lambda r: (str(r["edition"]), str(r.get("fetched_at") or "")))
    newer_online = any(
        not _is_upload(r) and str(r.get("edition") or "")[:4] > str(best["edition"])
        for r in rows
    )
    return None if newer_online else best


def uploads_by_month(rows: list[dict]) -> dict[date, dict]:
    """Latest upload for each YYYY-MM edition."""
    out: dict[date, dict] = {}
    for r in sorted((r for r in rows if _is_upload(r)), key=lambda r: str(r.get("fetched_at") or "")):
        ed = str(r.get("edition") or "")
        if _MONTH_EDITION.fullmatch(ed):
            out[date(int(ed[:4]), int(ed[5:7]), 1)] = r
    return out


def documents_enabled(flag: bool | None = None) -> bool:
    if flag is not None:
        return flag
    return _documents_setting() in _ON or bool(enabled_doc_keys())


_ON = {"1", "true", "yes"}
_OFF = {"", "0", "false", "no"}


def _documents_setting() -> str:
    return os.environ.get("OFFICE_KPI_DOCUMENTS", "").strip().lower()


def enabled_doc_keys() -> set[str] | None:
    """The doc_keys listed in OFFICE_KPI_DOCUMENTS, or None when it is a plain on/off."""
    raw = _documents_setting()
    if raw in _ON | _OFF:
        return None
    return {k.strip() for k in raw.split(",") if k.strip()}


def _fixture_for(doc_key: str) -> Path | None:
    root = os.environ.get(FIXTURE_ENV, "").strip()
    if not root:
        return None
    base = Path(root)
    for ext in (".pdf", ".xlsx", ".xls", ".csv"):
        p = base / f"{doc_key}{ext}"
        if p.exists():
            return p
    return None


def _months_needed(tasks: list[FetchTask], today: date) -> list[date]:
    """Monthly periods to hunt: from earliest task.since through today (month starts)."""
    since = min(t.since for t in tasks)
    start = date(since.year, since.month, 1)
    end = date(today.year, today.month, 1)
    out: list[date] = []
    cur = start
    while cur <= end:
        out.append(cur)
        cur = next_period(cur, "monthly", 1)
    return out


class DocumentAdapter:
    family = "document"
    method = "llm"  # default; individual observations set table/llm

    def __init__(
        self,
        *,
        store: Any | None = None,
        docs: dict[str, DocSpec] | None = None,
        history_by_key: dict[int, list[tuple[date, float]]] | None = None,
        filled_months_by_key: dict[int, set[date]] | None = None,
        force_refresh: bool = False,
        save_documents: bool = True,
    ) -> None:
        self.store = store
        self.docs = docs if docs is not None else load_documents()
        self.history_by_key = history_by_key or {}
        self.filled_months_by_key = filled_months_by_key or {}
        self.force_refresh = force_refresh
        self.save_documents = save_documents  # False in a dry run: uploads are read, nothing is stored
        # Registry key → months past their release window that this run could not read.
        self.gaps: dict[int, list[date]] = {}

    def fetch(self, tasks: list[FetchTask], today: date) -> list[Observation]:
        by_doc: dict[str, list[FetchTask]] = defaultdict(list)
        for t in tasks:
            doc_key = t.entry.doc_key
            if not doc_key:
                raise AdapterError(f"document adapter got entry without doc_key: {t.entry.adapter}")
            by_doc[doc_key].append(t)

        out: list[Observation] = []
        errors: list[str] = []
        for doc_key, group in by_doc.items():
            try:
                out.extend(self._fetch_doc(doc_key, group, today))
            except Exception as exc:  # isolate one doc_key; others still run
                log.exception("document[%s] failed", doc_key)
                errors.append(f"{doc_key}: {type(exc).__name__}: {exc}")
        if errors and not out:
            raise AdapterError("; ".join(errors))
        if errors:
            log.warning("document adapter partial failure: %s", "; ".join(errors))
        return out

    def _fetch_doc(self, doc_key: str, tasks: list[FetchTask], today: date) -> list[Observation]:
        spec = self.docs.get(doc_key)
        if spec is None:
            raise AdapterError(f"unknown doc_key {doc_key!r} — add it to documents.yaml")

        entries = [t.entry for t in tasks if t.entry.key in spec.indexes]
        if not entries:
            log.info("document[%s]: no overlapping indexes for tonight's tasks", doc_key)
            return []

        fixture = _fixture_for(doc_key)
        if fixture is not None:
            log.info("document[%s]: using fixture %s", doc_key, fixture)
            cached = download_local(fixture, doc_key, edition=None)
            if self.store is not None and self.save_documents:
                cached = persist_to_store(self.store, cached)
            since = min(t.since for t in tasks)
            return self._extract(spec, cached, entries, since=since, today=today)

        rows = self._stored_documents(doc_key)
        if spec.frequency == "monthly":
            return self._fetch_monthly_editions(spec, tasks, entries, today, uploads_by_month(rows))

        upload = pick_yearly_upload(rows)
        if upload is not None:
            log.info("document[%s]: using uploaded file %s (edition %s)", doc_key, upload["url"], upload["edition"])
            try:
                cached = self._load_upload(doc_key, upload)
            except Exception as exc:  # noqa: BLE001 — a broken upload must not block the online source
                log.warning("document[%s]: uploaded file unavailable, searching online: %s", doc_key, exc)
            else:
                since = min(t.since for t in tasks)
                return self._extract(spec, cached, entries, since=since, today=today)
        return self._fetch_single_edition(spec, tasks, entries, today)

    def _stored_documents(self, doc_key: str) -> list[dict]:
        """kpi_documents rows for this doc, when the store can list them (live Supabase only)."""
        lister = getattr(self.store, "list_documents", None)
        if not callable(lister):
            return []
        try:
            return list(lister(doc_key) or [])
        except Exception as exc:  # noqa: BLE001 — uploads are optional; fall back to discovery
            log.warning("document[%s]: could not list stored documents: %s", doc_key, exc)
            return []

    def _load_upload(self, doc_key: str, row: dict):
        """Fetch an uploaded file from Storage into the local cache."""
        data = self.store.download_document(row["storage_path"])
        UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
        ext = Path(row["storage_path"]).suffix.lower() or ".pdf"
        path = UPLOAD_DIR / f"{row['sha256']}{ext}"
        path.write_bytes(data)
        cached = download_local(path, doc_key, url=row["url"], edition=row.get("edition"))
        cached.db_id = row.get("id")
        return cached

    def _fetch_single_edition(
        self,
        spec: DocSpec,
        tasks: list[FetchTask],
        entries: list,
        today: date,
    ) -> list[Observation]:
        since = min(t.since for t in tasks)
        editions = int(spec.raw.get("editions_per_run") or 1)
        if editions <= 1:
            found = discover(spec, today)
            cached = download(found, spec.key)
            if self.store is not None and self.save_documents:
                cached = persist_to_store(self.store, cached)
            return self._extract(spec, cached, entries, since=since, today=today)
        # Tables that print one year per edition (or revise the previous year) need the
        # newest few editions. A newer edition wins a period that two editions both print.
        by_period: dict[tuple[int, date], Observation] = {}
        errors: list[str] = []
        for found in discover_all(spec, today)[:editions]:
            try:
                cached = download(found, spec.key)
                if self.store is not None and self.save_documents:
                    cached = persist_to_store(self.store, cached)
                for obs in self._extract(spec, cached, entries, since=since, today=today):
                    by_period.setdefault((obs.key, obs.period), obs)
            except Exception as exc:  # noqa: BLE001 — an old edition must not hide the new one
                log.warning("document[%s] edition %s failed: %s", spec.key, found.edition, exc)
                errors.append(f"{found.edition}: {exc}")
        if errors and not by_period:
            raise AdapterError("; ".join(errors))
        return sorted(by_period.values(), key=lambda o: (o.key, o.period))

    def _fetch_monthly_editions(
        self,
        spec: DocSpec,
        tasks: list[FetchTask],
        entries: list,
        today: date,
        uploads: dict[date, dict] | None = None,
    ) -> list[Observation]:
        """One Shabak-style PDF per month — download each missing month’s file."""
        uploads = uploads or {}
        needed = _months_needed(tasks, today)
        try:
            catalog = discover_all(spec, today)
        except Exception as exc:  # noqa: BLE001
            if not any(m in uploads for m in needed):
                raise
            log.warning("document[%s]: discovery failed, using uploads only: %s", spec.key, exc)
            catalog = []
        by_period: dict[date, DiscoveredDoc] = {}
        for doc in catalog:
            # Monthly one-PDF-per-month sources need YYYY-MM. A year-only edition
            # would otherwise collapse to January and hide the real month.
            if not doc.edition or not re.fullmatch(r"20\d{2}-\d{2}", doc.edition.strip()):
                continue
            p = doc.period
            if p is None:
                continue
            # Prefer richer discovery method over seed when both exist for a month.
            prev = by_period.get(p)
            if prev is None or (prev.method == "seed" and doc.method != "seed"):
                by_period[p] = doc
            elif prev.method == doc.method:
                by_period[p] = doc

        for month, row in uploads.items():
            # An uploaded month replaces whatever was found online for it.
            by_period[month] = DiscoveredDoc(row["url"], row.get("edition"), "upload")

        selected: list[tuple[date, DiscoveredDoc]] = []
        for month in needed:
            doc = by_period.get(month)
            if doc is not None:
                selected.append((month, doc))

        if not selected:
            self._record_gaps(spec, entries, needed, set(), [], today)
            available = ", ".join(sorted({d.edition or "?" for d in catalog})) or "(none)"
            raise AdapterError(
                f"document[{spec.key}]: no PDF matched needed months "
                f"{needed[0]}..{needed[-1]} (found editions: {available})"
            )

        # Only months not yet complete for every index this doc feeds (May may be
        # pending for פיגועים but still missing for נרצחים). A complete month is read
        # again only for an uploaded file or --force: each deck covers a single month,
        # so re-reading an old one can only add wrong "revisions".
        missing = [(m, d) for m, d in selected if not self._month_complete(m, entries)]
        uploaded = [(m, d) for m, d in selected if d.method == "upload" and (m, d) not in missing]
        cap = int(spec.raw.get("max_docs_per_run") or MAX_MONTHLY_DOCS)
        queue = missing + uploaded
        if self.force_refresh and not missing:
            queue = selected[-cap:]
        queue = queue[:cap]

        log.info(
            "document[%s]: extracting %d monthly PDF(s): %s",
            spec.key,
            len(queue),
            ", ".join(d.edition or "?" for _, d in queue),
        )

        out: list[Observation] = []
        for month, found in queue:
            try:
                if found.method == "upload":
                    cached = self._load_upload(spec.key, uploads[month])
                else:
                    cached = download(found, spec.key)
                    if self.store is not None and self.save_documents:
                        cached = persist_to_store(self.store, cached)
                month_end = period_end(month, "monthly")
                obs = self._extract(
                    spec,
                    cached,
                    entries,
                    since=month,
                    today=min(today, month_end),
                )
                obs = [o for o in obs if o.period == month]
                out.extend(obs)
            except Exception as exc:  # noqa: BLE001
                log.exception("document[%s] month %s failed: %s", spec.key, month, exc)

        # A month that failed (e.g. a new layout) is named in the run report as a gap.
        self._record_gaps(spec, entries, needed, {m for m, _ in missing[cap:]}, out, today)
        return out

    def _has_month(self, key: int, month: date) -> bool:
        known = [d for d, _ in self.history_by_key.get(key) or []]
        known += list(self.filled_months_by_key.get(key) or ())
        return any((d.year, d.month) == (month.year, month.month) for d in known)

    def _month_complete(self, month: date, entries: list) -> bool:
        return all(self._has_month(e.key, month) for e in entries)

    def _record_gaps(
        self,
        spec: DocSpec,
        entries: list,
        needed: list[date],
        postponed: set[date],
        found: list[Observation],
        today: date,
    ) -> None:
        """Remember months that should be out by now but gave no value for an index."""
        got = {(o.key, o.period) for o in found}
        for e in entries:
            gaps = [
                m
                for m in needed
                if m not in postponed  # over tonight's cap; read on the next run
                and not self._has_month(e.key, m)
                and (e.key, m) not in got
                and today > release_window(m, "monthly", e.release)[1]
            ]
            if gaps:
                self.gaps[e.key] = gaps
                log.warning(
                    "document[%s]: key %s has no value for %s",
                    spec.key, e.key, ", ".join(m.isoformat()[:7] for m in gaps),
                )

    def _read_police_tables(
        self, spec: DocSpec, cached, entries: list, *, since: date, today: date
    ) -> list[Observation]:
        """Table values, without an old edition's figures for years already on the site.

        When the newest yearbook can't be reached, discovery falls back to an older one. Police
        revise earlier years, so its figures would undo newer ones.
        """
        read = extract_police_tables(spec, cached, entries, since=since, today=today)
        year = str(cached.edition or "")[:4]
        if not _YEAR_EDITION.fullmatch(year):
            return read
        edition = int(year)
        known = {e.key: {d.year for d, _ in self.history_by_key.get(e.key) or []} for e in entries}
        got = {o.key for o in read}
        for e in entries:
            # Never sent to the LLM, so a table that could not be read is named in the run report.
            if (
                (spec.indexes.get(e.key) or {}).get("layout_only")
                and e.key not in got
                and since <= date(edition, 1, 1) <= today
                and edition not in known[e.key]
            ):
                self.gaps[e.key] = [date(edition, 1, 1)]
        return [
            o
            for o in read
            if edition >= max(known[o.key], default=0) or o.period.year not in known[o.key]
        ]

    def _extract(
        self,
        spec: DocSpec,
        cached,
        entries: list,
        *,
        since: date,
        today: date,
    ) -> list[Observation]:
        if spec.extractor == "pdf_llm":
            read: list[Observation] = []
            if spec.layout == "shabak_slides" and cached.edition:
                read = extract_shabak_slides(spec, cached, entries, month=since)
            elif spec.layout == "police_tables":
                read = self._read_police_tables(spec, cached, entries, since=since, today=today)
            done = {o.key for o in read}
            entries = [
                e
                for e in entries
                if e.key not in done and not (spec.indexes.get(e.key) or {}).get("layout_only")
            ]
            if not entries:
                return read
            try:
                return read + extract_pdf_llm(
                    spec,
                    cached,
                    entries,
                    since=since,
                    today=today,
                    history_by_key=self.history_by_key,
                    force_refresh=self.force_refresh,
                )
            except Exception:
                if not read:
                    raise
                log.exception("document[%s]: LLM failed, keeping layout values", spec.key)
                return read
        if spec.extractor == "pdf_table":
            return extract_pdf_table(
                spec, cached, entries, since=since, today=today, history_by_key=self.history_by_key
            )
        if spec.extractor == "pdf_table":
            return extract_pdf_table(
                spec, cached, entries, since=since, today=today, history_by_key=self.history_by_key
            )
        if spec.extractor == "xlsx_table":
            return extract_xlsx_table(spec, cached, entries, since=since, today=today)
        if spec.extractor == "yearbook_xlsx":
            return extract_yearbook_xlsx(spec, cached, entries, since=since, today=today)
        if spec.extractor == "fuel_notice":
            return extract_fuel_notice(spec, cached, entries, since=since, today=today)
        if spec.extractor == "xlsx_sections":
            return extract_xlsx_sections(spec, cached, entries, since=since, today=today)
        raise AdapterError(f"document[{spec.key}]: unsupported extractor {spec.extractor!r}")
