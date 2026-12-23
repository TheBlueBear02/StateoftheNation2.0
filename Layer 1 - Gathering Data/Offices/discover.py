"""Find document edition URL(s) for a document key.

Order of attempts (per OfficeKpiPipeline.md §4.7):
  1. BlobFolder / URL templates with year substituted
  2. Plain requests against a listing page + link_regex
  3. Playwright (optional) when the page is JS-rendered / bot-blocked

CBS yearbooks are different: the page is filled by JavaScript from a SharePoint folder,
so we list that folder and find the table by its title (its number changes every year).

Yearly docs (police yearbook): ``discover()`` returns the newest edition.
Monthly one-period-per-file docs (Shabak): ``discover_all()`` returns every
month PDF found; the adapter downloads each missing month separately.
"""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass
from datetime import date
from typing import Any
from urllib.parse import quote, unquote, urljoin, urlparse

import requests

from documents_registry import DocSpec

log = logging.getLogger(__name__)

USER_AGENT = "StateOfTheNationKpiBot/1.0 (+https://www.stateofthenation.co.il)"


class DiscoverError(RuntimeError):
    """Raised when no document URL can be found."""


# Keep the name AdapterError so callers that catch adapter failures still work.
AdapterError = DiscoverError

SESSION = requests.Session()
SESSION.headers.update(
    {
        "User-Agent": USER_AGENT,
        "Accept": "text/html,application/xhtml+xml,application/pdf,*/*;q=0.8",
        "Accept-Language": "he,en;q=0.8",
    }
)

HEBREW_MONTHS: dict[str, int] = {
    "ינואר": 1,
    "פברואר": 2,
    "מרץ": 3,
    "אפריל": 4,
    "מאי": 5,
    "יוני": 6,
    "יולי": 7,
    "אוגוסט": 8,
    "ספטמבר": 9,
    "אוקטובר": 10,
    "נובמבר": 11,
    "דצמבר": 12,
}


@dataclass(frozen=True)
class DiscoveredDoc:
    url: str
    edition: str | None
    method: str  # blob_template | page_scrape | playwright | seed | sharepoint
    page_url: str | None = None  # public page that lists the file, when known

    @property
    def period(self) -> date | None:
        """Canonical period start if edition is YYYY or YYYY-MM."""
        if not self.edition:
            return None
        m = re.fullmatch(r"(20\d{2})(?:-(\d{1,2}))?", self.edition.strip())
        if not m:
            return None
        year = int(m.group(1))
        month = int(m.group(2) or 1)
        if not 1 <= month <= 12:
            return None
        return date(year, month, 1)

    @property
    def rank(self) -> int:
        p = self.period
        if not p:
            return 0
        return p.year * 12 + p.month


def _years(today: date, years_back: int) -> list[int]:
    return list(range(today.year, today.year - years_back - 1, -1))


def parse_edition(url: str, how: str, link_text: str = "") -> str | None:
    """Normalize an edition label: yearly ``YYYY`` or monthly ``YYYY-MM``."""
    blob = " ".join(x for x in (link_text, unquote(url)) if x)
    if how in ("link_text", "hebrew_month", "hebrew_month_year"):
        year_m = re.search(r"(20\d{2})", blob)
        # Longest match wins (avoids rare substring collisions across month names).
        month_hits = [(name, num) for name, num in HEBREW_MONTHS.items() if name in blob]
        month = max(month_hits, key=lambda t: len(t[0]))[1] if month_hits else None
        if year_m and month:
            return f"{year_m.group(1)}-{month:02d}"
        # Filename sometimes uses Latin month fragments or YYYY-MM
        m2 = re.search(r"(20\d{2})[-_./](\d{1,2})", blob)
        if m2 and 1 <= int(m2.group(2)) <= 12:
            return f"{m2.group(1)}-{int(m2.group(2)):02d}"
        if year_m:
            return year_m.group(1)
        return None
    if how == "url_year":
        path = urlparse(url).path
        name = unquote(path.rsplit("/", 1)[-1])
        m = re.search(r"(20\d{2})", name) or re.search(r"(20\d{2})", unquote(path))
        return m.group(1) if m else None
    if how == "page_date":
        return None
    # default: try monthly hebrew then year
    return parse_edition(url, "hebrew_month_year", link_text) or parse_edition(
        url, "url_year", link_text
    )


# Back-compat alias used elsewhere
def _edition_from_url(url: str, how: str, link_text: str = "") -> str | None:
    return parse_edition(url, how, link_text)


def _looks_like_file(url: str) -> bool:
    path = urlparse(url).path.lower()
    return path.endswith((".pdf", ".xlsx", ".xls", ".csv", ".pptx"))


def _probe_url(url: str, timeout: int = 20) -> bool:
    try:
        r = SESSION.head(url, timeout=timeout, allow_redirects=True)
        if r.status_code < 400:
            ctype = (r.headers.get("Content-Type") or "").lower()
            # gov.il sometimes returns HTML 200 shells; prefer real files.
            if "text/html" in ctype and not _looks_like_file(url):
                pass
            else:
                return True
    except requests.RequestException as exc:
        # boi.org.il answers HEAD with a redirect loop but serves GET normally.
        log.debug("HEAD %s failed (%s); trying GET", url, exc)
    try:
        # Some gov hosts reject HEAD; try a tiny GET range.
        r = SESSION.get(url, timeout=timeout, stream=True, headers={"Range": "bytes=0-0"})
        ok = r.status_code < 400
        r.close()
        return ok
    except requests.RequestException:
        return False


def _seed_candidate(url: str, edition_from: str) -> DiscoveredDoc:
    """Always keep known seed URLs — probe can be blocked even when GET works."""
    ed = _edition_from_url(url, edition_from)
    return DiscoveredDoc(url=url, edition=ed, method="seed")


def _find_pdfs_in_folder(folder_url: str, link_regex: re.Pattern[str]) -> list[tuple[str, str]]:
    """List PDF hrefs under a BlobFolder / directory-style page."""
    try:
        r = SESSION.get(folder_url, timeout=30)
        r.raise_for_status()
    except requests.RequestException as exc:
        log.debug("folder list failed %s: %s", folder_url, exc)
        return []
    hrefs = re.findall(r'href=["\']([^"\']+)["\']', r.text, flags=re.I)
    out: list[tuple[str, str]] = []
    for href in hrefs:
        abs_url = urljoin(folder_url, href)
        text = href
        if link_regex.search(abs_url) or link_regex.search(text):
            if _looks_like_file(abs_url) or abs_url.lower().endswith(".pdf"):
                out.append((abs_url, text))
    return out


def _add_heading_years(html: str, page_url: str, by_url: dict[str, str], heading: re.Pattern[str]) -> None:
    """Append the year of the nearest heading above a link when its name has none."""
    headings = [(m.start(), m.group(1)) for m in heading.finditer(html)]
    for m in re.finditer(r'href=["\']([^"\']+)["\']', html, flags=re.I):
        url = urljoin(page_url, m.group(1))
        text = by_url.get(url)
        if text is None or re.search(r"20\d{2}", f"{text} {unquote(url.rsplit('/', 1)[-1])}"):
            continue
        above = [year for pos, year in headings if pos < m.start()]
        if above:
            by_url[url] = f"{text} {above[-1]}"


def _scrape_page(
    page_url: str,
    link_regex: re.Pattern[str],
    prefer: re.Pattern[str] | None,
    year_heading: re.Pattern[str] | None = None,
) -> list[tuple[str, str]]:
    try:
        r = SESSION.get(page_url, timeout=30)
        r.raise_for_status()
        html = r.text
    except requests.RequestException as exc:
        log.warning("page scrape failed %s: %s", page_url, exc)
        return []
    # Bot / empty shell / Cloudflare challenge detection
    if (
        len(html) < 400
        or "Bot detected" in html
        or "Just a moment" in html
        or "cf-browser-verification" in html
        or "Performing security verification" in html
    ):
        log.info("page scrape looks blocked/empty: %s", page_url)
        return []
    hrefs = re.findall(r'href=["\']([^"\']+)["\']', html, flags=re.I)
    texts = re.findall(r'<a[^>]+href=["\']([^"\']+)["\'][^>]*>(.*?)</a>', html, flags=re.I | re.S)
    by_url: dict[str, str] = {}
    for href in hrefs:
        abs_url = urljoin(page_url, href)
        if link_regex.search(abs_url) or link_regex.search(href):
            by_url.setdefault(abs_url, href)
    for href, inner in texts:
        abs_url = urljoin(page_url, href)
        clean = re.sub(r"<[^>]+>", " ", inner)
        clean = re.sub(r"\s+", " ", clean).strip()
        if link_regex.search(abs_url) or link_regex.search(clean) or link_regex.search(href):
            by_url[abs_url] = clean or href
    if year_heading:
        _add_heading_years(html, page_url, by_url, year_heading)
    items = list(by_url.items())
    if prefer:
        preferred = [(u, t) for u, t in items if prefer.search(u) or prefer.search(t)]
        if preferred:
            items = preferred
    return items


# Ends the wait when the links are there, or when the site shows a CAPTCHA instead.
_LINKS_OR_CAPTCHA_JS = """() => document.querySelector("a[href*='.pdf']") !== null
    || /captcha/i.test(document.title)"""


def _playwright_links(page_url: str, link_regex: re.Pattern[str]) -> list[tuple[str, str]]:
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        log.warning("playwright not installed — skipping JS discovery for %s", page_url)
        return []
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            page = browser.new_page(user_agent=USER_AGENT)
            page.goto(page_url, wait_until="domcontentloaded", timeout=90_000)
            # SPA: wait until PDF links appear (or timeout).
            try:
                page.wait_for_function(_LINKS_OR_CAPTCHA_JS, timeout=45_000)
            except Exception:
                log.warning("no PDF links appeared on %s", page_url)
            if re.search("captcha", page.title(), re.I):
                # The site refuses bots. Respect it: no retries, no disguise. Seeds and
                # uploaded files still work, and the missing months are reported by name.
                log.warning("%s shows a CAPTCHA — its report list cannot be read", page_url)
                browser.close()
                return []
            hrefs = page.eval_on_selector_all(
                "a[href]",
                "els => els.map(e => [e.href, (e.innerText || '').trim()])",
            )
            browser.close()
    except Exception as exc:  # noqa: BLE001 — discovery must not crash the night
        log.warning("playwright discovery failed for %s: %s", page_url, exc)
        return []
    out: list[tuple[str, str]] = []
    for href, text in hrefs or []:
        if link_regex.search(href or "") or link_regex.search(text or ""):
            out.append((href, text or href))
    return out


def _sharepoint_list(site: str, folder: str, what: str) -> list[dict[str, Any]]:
    """Names (and titles) in a public SharePoint folder; [] when the folder doesn't exist."""
    url = f"{site}/_api/web/GetFolderByServerRelativeUrl('{quote(folder)}')/{what}"
    r = SESSION.get(url, timeout=60, headers={"Accept": "application/json;odata=nometadata"})
    if r.status_code == 404:
        return []
    r.raise_for_status()
    return r.json().get("value") or []


def _public_page(template: str | None, year: int) -> str | None:
    """The edition's page, if it is really up (CBS answers 200 for missing pages too)."""
    if not template:
        return None
    url = template.format(year=year, number=year - 1949)  # edition 76 = 2025
    try:
        r = SESSION.get(url, timeout=60)
        title = re.search(r"<title>(.*?)</title>", r.content.decode("utf-8", "replace"), re.S)
        if r.ok and title and str(year) in title[1]:
            return r.url
    except requests.RequestException as exc:
        log.warning("page check failed %s: %s", url, exc)
    return None


def _sharepoint_newest(cfg: dict[str, Any], today: date, years_back: int, every: bool = False) -> list[DiscoveredDoc]:
    """The table's file in the newest yearbook that has it (``every``: in each yearbook)."""
    out: list[DiscoveredDoc] = []
    site = str(cfg["site"]).rstrip("/")
    folder_re = re.compile(str(cfg["folder_regex"]), re.I)
    title_re = re.compile(str(cfg["title_regex"]))
    for year in _years(today, years_back):
        folders = _sharepoint_list(site, str(cfg["root"]).format(year=year), "folders?$top=5000")
        for folder in folders:
            if not folder_re.search(folder["Name"]):
                continue
            files = _sharepoint_list(
                site,
                folder["ServerRelativeUrl"],
                "files?$select=Name,ServerRelativeUrl&$expand=ListItemAllFields",
            )
            hits = [
                f for f in files
                if f["Name"].lower().endswith(".xlsx")
                and title_re.search((f.get("ListItemAllFields") or {}).get("Title") or "")
            ]
            if len(hits) > 1:
                raise DiscoverError(f"{year}: {len(hits)} files match {title_re.pattern!r}")
            if hits:
                out.append(
                    DiscoveredDoc(
                        url=urljoin(site, quote(hits[0]["ServerRelativeUrl"])),
                        edition=str(year),
                        method="sharepoint",
                        page_url=_public_page(cfg.get("page_template"), year),
                    )
                )
                break
        if out and not every:
            return out
    return out


def _collect_candidates(spec: DocSpec, today: date) -> list[DiscoveredDoc]:
    """Gather every matching edition URL (deduped by URL, best edition wins)."""
    cfg = spec.discover
    link_re = re.compile(str(cfg.get("link_regex") or r"\.pdf$"), re.I)
    prefer_re = re.compile(str(cfg["prefer_regex"]), re.I) if cfg.get("prefer_regex") else None
    edition_from = str(cfg.get("edition_from") or "url_year")
    years_back = int(cfg.get("years_back") or 3)
    heading_re = re.compile(str(cfg["year_heading_regex"])) if cfg.get("year_heading_regex") else None
    found: list[DiscoveredDoc] = []

    if cfg.get("sharepoint"):
        every = int(spec.raw.get("editions_per_run") or 1) > 1
        found.extend(_sharepoint_newest(cfg["sharepoint"], today, years_back, every=every))

    # 1) BlobFolder / URL templates by year
    for year in _years(today, years_back):
        for tmpl in cfg.get("blob_templates") or []:
            # {next_year}: notices for January come out in late December.
            folder = str(tmpl).format(year=year, next_year=year + 1)
            if not folder.endswith("/"):
                if _probe_url(folder):
                    found.append(
                        DiscoveredDoc(
                            url=folder,
                            edition=_edition_from_url(folder, edition_from) or str(year),
                            method="blob_template",
                        )
                    )
                continue
            for url, text in _find_pdfs_in_folder(folder, link_re):
                found.append(
                    DiscoveredDoc(
                        url=url,
                        edition=_edition_from_url(url, edition_from, text) or str(year),
                        method="blob_template",
                    )
                )

    # 2) Listing page scrape (templates + fixed page)
    pages: list[str] = []
    if cfg.get("page"):
        pages.append(str(cfg["page"]))
    for tmpl in cfg.get("page_templates") or []:
        for year in _years(today, years_back):
            pages.append(str(tmpl).format(year=year))
    seen_pages: set[str] = set()
    for page_url in pages:
        if page_url in seen_pages:
            continue
        seen_pages.add(page_url)
        links = _scrape_page(page_url, link_re, prefer_re, heading_re)
        method = "page_scrape"
        if not links:
            links = _playwright_links(page_url, link_re)
            method = "playwright"
        for url, text in links:
            if not _looks_like_file(url) and not url.lower().endswith(".pdf"):
                continue
            found.append(
                DiscoveredDoc(
                    url=url,
                    edition=_edition_from_url(url, edition_from, text),
                    method=method,
                )
            )

    # 3) Seed URLs
    for seed in cfg.get("seed_urls") or []:
        url = str(seed)
        found.append(_seed_candidate(url, edition_from))

    # Dedupe by URL; keep highest-rank edition metadata if duplicates.
    by_url: dict[str, DiscoveredDoc] = {}
    for doc in found:
        prev = by_url.get(doc.url)
        if prev is None or doc.rank >= prev.rank:
            by_url[doc.url] = doc
    return list(by_url.values())


def discover_all(spec: DocSpec, today: date) -> list[DiscoveredDoc]:
    """All matching editions, newest first. Used for monthly one-PDF-per-month sources."""
    docs = _collect_candidates(spec, today)
    if not docs:
        raise AdapterError(f"discover[{spec.key}]: no document URL found")
    docs.sort(key=lambda d: (d.rank, d.url), reverse=True)
    log.info("discover_all[%s] → %d edition(s)", spec.key, len(docs))
    return docs


def discover(spec: DocSpec, today: date) -> DiscoveredDoc:
    """Return the newest matching document URL for this doc_key (yearly sources)."""
    docs = discover_all(spec, today)
    best = docs[0]
    log.info(
        "discover[%s] → %s (edition=%s, via %s)",
        spec.key,
        best.url,
        best.edition,
        best.method,
    )
    return best


def discover_from_config(discover_cfg: dict[str, Any], today: date, *, doc_key: str = "?") -> DiscoveredDoc:
    """Test helper: run discovery against a raw discover block."""
    spec = DocSpec(
        key=doc_key,
        title=doc_key,
        extractor="pdf_llm",
        frequency="yearly",
        discover=discover_cfg,
        indexes={},
    )
    return discover(spec, today)
