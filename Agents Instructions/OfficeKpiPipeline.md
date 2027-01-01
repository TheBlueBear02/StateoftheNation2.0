# OfficeKpiPipeline

> Architecture for automatically refreshing the office indexes shown on `/government/dashboard`.
> See [GovernmentDashboardPage.md](./GovernmentDashboardPage.md) for the UI and [Database.md](./Database.md) for `indexes` / `index_data`.
> Code: `Layer 1 - Gathering Data/Offices/` (registry `kpi_sources.yaml`, one entry per index). Short version + to-do: [OfficeKpiPlan.md](./OfficeKpiPlan.md).
> Registry entries use `key` = the index id in `office_dashboard_source.db`; the live Supabase index is resolved at runtime by office + name.

**Scope of v1:** refresh data for the shown office indexes (105 registry keys, including **נרצחים** and the ministry **תקציב** series). The design is built so that a new index is added with a registry entry and no new code, as long as its source type already has an adapter. Live Supabase matching prefers the shown office that already owns an index with that name, then the matching office with the most indexes, so a newer duplicate government row does not hide the curated series.

---

## 1. Current state (as of 2026-09-28)

- Data was hand-curated in the old Flask app, copied to `office_dashboard_source.db`, and pushed to Supabase by `seed_office_dashboard.py`. Nothing updates it automatically ("No automated sync" in Database.md).
- Staleness: most annual series end in **2023**; a few end in 2024; monthly series end around mid-2025. Many sources already have 2024–2025 (and some 2026) figures, so the first run doubles as a **backfill**.
- Values in the source DB are mixed types (`'3.70%'`, `'1,448,420'`, ints, floats). `parse_value()` in the seed script cleans them. The new pipeline must write clean `numeric` only.
- The `recorded_at` convention differs by index, and upserts use `(index_id, recorded_at)`, so an adapter that uses a different day makes **duplicate points**:
  - yearly → `YYYY-01-01`, label `YYYY`
  - Shabak monthly (ids 1, 14) → **last day of month**, label `DD.MM.YYYY`. Note: id 14 has at least one `30.08.2025` point where id 1 has `31.08.2025`.
  - IAA / housing / deficit monthly (ids 30, 56, 51) → **1st of month**, label `01.MM.YYYY`

## 2. Design principles

1. **Registry-driven:** each index's source, adapter, params and label convention sit in one YAML file in git, so changes are reviewable.
2. **Adapters by source type, extractors by document:** one police yearbook feeds 6 indexes, and one Shabak report feeds 2. So we download and parse a document **once**, then map its values to many indexes.
3. **Nothing goes to `index_data` unchecked:** every value lands first in a staging table with provenance (URL, file hash, page, snippet, method). It is published automatically only when it is trustworthy (API + passes validation). Anything else goes to a review queue.
4. **Idempotent and revision-aware:** re-running a job doesn't change anything. If a source revises a past value (CBS does this often), we record it as a *revision* rather than silently overwriting it.
5. **Fits the existing ops stack:** Python in `Layer 1 - Gathering Data/`, GitHub Actions cron, `record_pipeline_run`, `review_queue` → GitHub issue, `emit_site_updates` for the homepage strip, and a card in the `PIPELINES` registry on `/piplines`.

## 3. Source tiers (the 69 indexes)

| Tier | Method | Count | Auto-publish? | Examples |
|------|--------|-------|---------------|----------|
| **A — API** | Official JSON/SQL API, deterministic | obudget ministry budgets plus the earlier API indexes | Yes, if validation passes | obudget budgets, CBS CPI / housing, World Bank GDP per capita, data.gov.il vehicle registry (EV share) |
| **A′ — unofficial JSON** | Internal JSON behind a gov web app (found via the browser network tab) | 5 | Yes, but monitored because it can break silently | shkifut.education.gov.il: class size, total students, Haredi share, cost per student, 5-unit math |
| **B — structured file** | Find the newest XLSX/CSV/table on a publisher page → parse with a fixed column mapping | ~13 | After the first approved run for that file layout | IAA monthly passengers, CBS yearbook tables (bus trips, bagrut, degrees, dropouts, senior faculty, road deaths), BOI statistical appendix (debt), BTL poverty tables (Gini), Energy Ministry fuel notice |
| **C — PDF + LLM** | Find the newest PDF → extract text/tables → LLM structured extraction with evidence | ~8 | **No**, review queue | Police statistical yearbook (7 indexes), Shabak monthly report (2) |
| **D — assisted manual** | Annual/irregular sources from NGOs and surveys. The pipeline only *alerts* when a new edition is likely out and pre-fills a candidate if it can | 5 | No | IDI trust in police, IWN femicide, Abraham Initiatives Arab-society murders, firearms licences, teacher salary (Knesset research) |

The full mapping is in `kpi_sources.yaml`.

### Verified during design (2026-09-28)
- `next.obudget.org/api/query?query=<SQL>` → the `raw_budget` table has `net_executed` by `code` and `year` through **2025** (2026 has the revised budget only). Works unauthenticated **after a session warm-up** against `https://next.obudget.org/` with browser-like headers; a cold GET returns HTTP 200 with `status: ["Bot detected"]` and empty rows (the adapter handles this). The adapter sums `codes` and can subtract nested `subtract` codes in the same year.
- `api.cbs.gov.il/index/data/price?id=40010&format=json&last=N` → housing price index on the **1993 average base**, the same base as the site's series. The API has data through **06/2026**; the site stops at 06/2025.
- `api.cbs.gov.il/index/data/price?id=120010…` → CPI (2024 base). Monthly `percentYear` is available, so the Dec value = annual inflation.
- `apis.cbs.gov.il/series/data/list?id=…` → CBS statistical series (implemented as `cbs_series`):
  - **64092** GDP quantitative change (yearly %) → index 54 צמיחה
  - **615908** average wage per employee post, total (yearly ₪) → index 58 שכר ממוצע
  - **493549** LFS unemployment rate ages 15+ (yearly %) → index 60 אחוז אבטלה
- `data.gov.il/api/3/action/datastore_search?resource_id=053cea08-…` → private/commercial vehicle registry (~4.2M rows, updated daily, includes `sug_delek_nm` and `moed_aliya_lakvish`).
- Not reachable from WebFetch / sandbox (robots rules or firewall): historically World Bank / BOI SDMX — both are verified from this machine now (`api.worldbank.org`, `edge.boi.gov.il`). Public debt/GDP and government debt stock (indexes **52** / **55**) are **not** in BOI Edge `DEBT_AGG`/`PS` (private-sector aggregates only) — since December 2026 they come from the BOI statistical appendix Excel (table ו-נ-18, `document:boi_public_debt`). Monthly deficit %%GDP (**51**) is derived on BOI SDMX as trailing-12m `OZAR_A5TZM_M` / trailing-4Q `GDP_Q_N`; October–December wait for CBS's first Q4 GDP estimate (mid-February), so its lag is 120 days. Equality/Gini (**57**) comes from the BTL poverty-report Excel tables (`document:btl_poverty_tables`).

### Sources added 2026-12-23
Each was checked against the site's history before it was wired (backtest), and each has a test on the real file in `tests/test_new_sources.py`.

| Key | Index | Source | Method | Matches the site |
|---|---|---|---|---|
| 41 42 43 46 48 | class size, cost per student, total students, Haredi share, 5-unit math | shkifut.education.gov.il JSON (`shkifut`) | api_unofficial | 10/10, 10/10, 2020–2024 exact, 11/12, 12/12 |
| 35 | זכאים לתעודת בגרות | CBS yearbook ch. 4 "תלמידי כיתות יב הנבחנים…" (`cbs_bagrut`) | table | 8/8 |
| 44 45 | first / third degree graduates | CBS yearbook "מקבלי תארים…" (`cbs_degrees`) | table | all overlapping years |
| 62 | נושרים | CBS yearbook dropouts by alternative framework, total, to hundreds (`cbs_dropouts`) | table | whole series 2016–2025 rebuilt on this table (fix_dropouts_gini_2026_12.py) |
| 49 | senior university staff per 100k | CBS yearbook staff table ÷ CBS series 3700 (`cbs_university_staff`) | table | 2016–2018, 2020 (2022 revised by CBS) |
| 52 55 | debt/GDP, government debt | BOI statistical appendix ch. ו, table ו-נ-18 (`boi_public_debt`) | table | 55 within 0.12%; 52 within 0.2pp 2014–2022 |
| 57 | Gini | BTL `luhot{year}.xlsx`, appendix 5, net-income row ×100 (`btl_poverty_tables`) | table | whole series 2012–2024 on this table (fix_dropouts_gini_2026_12.py); old 2009–2011 removed |
| 36 | road deaths | CBS yearbook ch. 19 road accidents table, Killed (absolute) (`cbs_road_accidents`) | table | 2014–2023; 2024 final 439 vs preliminary 436 |
| 32 | fuel price (January) | Energy Ministry monthly gov.il notice PDF, read by regex (`fuel_price_notice`) | table | 2026 (6.85) |
| 28 | vehicles per 1,000 | CBS series 71338 (or its parts) ÷ series 3700 (`cbs_series` `use: ratio`) | api | 2011–2022; 2023–2025 CBS population revision |

Still manual (`manual_watch`, no regular public source): 2 (Abraham Initiatives web post), 3 (firearm licences, FOI answers only), 38 (IDI survey article, chart id changes yearly), 47 (teacher pay, Knesset research), 63 (homicide victims; the police yearbook counts events, not victims), 120 121 (IDF year-end casualty summary), 122 (IDI Democracy Index), 124 (SIBAT export summary), 125 (soldiers' ombudsman report). Keys 120–125 are the משרד הביטחון indexes from `add_defense_indexes.sql`; 123 (defence spending, % of GDP) is automated through `worldbank`. `curated_series.yaml` is no longer used by any index; the adapter stays as a fallback.

## 4. Architecture

```
                    kpi_sources.yaml  (registry: index → adapter + params + label rule)
                           │
      ┌────────────────────┼──────────────────────────────┐
      ▼                    ▼                              ▼
 API adapters        Document discovery            Manual/alert jobs
 (cbs, obudget,      (scrape publisher page →       (edition-watch: page hash
  worldbank, boi,     newest PDF/XLSX link)          changed / date passed)
  datagov, curated,        │
  shkifut)                 ▼
      │             raw_documents (Supabase Storage + table; sha256 dedupe)
      │                    │
      │                    ▼
      │             Extractors: xlsx/table parser  |  pdf text → LLM (JSON schema,
      │                                               page + quote evidence)
      ▼                    ▼
   Normalizer: unit/scale conversion, label + recorded_at per registry rule
                           │
                           ▼
   Validator: type, range vs history, jump detector, duplicate/revision check
                           │
                           ▼
              index_data_candidates  (staging, with provenance + status)
                  │                          │
     auto_publish rule true              needs review
                  ▼                          ▼
           index_data upsert by (index_id, recorded_at);
           also drop same-label orphans with a different recorded_at
           (manual rows sometimes used today as recorded_at)
                  │
                  ▼
   pipeline_runs row · emit_site_updates("עמוד דשבורד הממשלה עודכן…")
```

### 4.1 Folder layout (new)

```
Layer 1 - Gathering Data/Offices/
  kpi_sources.yaml            # registry (source of truth for automation)
  documents.yaml              # per doc_key: discover + extractor + anchors + index map
  run_office_kpi_pipeline.py  # orchestrator: --index 56 --force --dry-run --plan-only --date YYYY-MM-DD --documents
  registry.py                 # load + validate YAML (pydantic-less dataclasses)
  documents_registry.py       # load documents.yaml
  discover.py                 # BlobFolder templates → page scrape → Playwright
  doc_cache.py                # sha256 download cache (.kpi_cache/) + extraction JSON
  planner.py                  # what's due tonight (release windows + kpi_check_state)
  adapters/
    base.py                   # Adapter protocol → list[Observation]
    cbs_price.py              # api.cbs.gov.il/index/data/price
    cbs_series.py             # apis.cbs.gov.il/series (LFS, wages, national accounts)
    obudget.py                # raw_budget SQL
    worldbank.py
    boi_sdmx.py               # plain series + rolling_deficit_gdp_pct (index 51)
    datagov.py                # CKAN datastore_search / datastore_search_sql
    curated.py                # curated_series.yaml (no index uses it since 2026-12; fallback)
    shkifut.py                # unofficial JSON
    document.py               # discover → download → store (B/C); opt-in via OFFICE_KPI_DOCUMENTS / --documents
  curated_series.yaml         # hand-maintained points (fallback only)
  rounding.py                 # half-up rounding shared by adapters and extractors
  extractors/
    pdf_pages.py              # pdfplumber + Hebrew RTL heuristic + anchor windowing
    xlsx_table.py             # fixed mapping per file layout
    xlsx_sections.py          # yearly table in sections (CBS public transport validations)
    pdf_table.py              # summary table read by arithmetic, no LLM (IAA Ben Gurion reports)
    pdf_llm.py                # pdf text → OpenAI structured output (quote evidence)
    yearbook_xlsx.py          # yearly Excel tables: CBS yearbook, BOI appendix, BTL poverty tables
    fuel_notice.py            # Energy Ministry monthly fuel price notice (regex, no LLM)
  prompts/<doc_key>.md        # per-document extraction prompt, e.g. police_yearbook.md
  normalize.py                # labels/recorded_at rules, units, scale
  validate.py
  publish.py                  # candidates → index_data, revisions
  schema_office_kpi_pipeline.sql
  requirements.txt            # requests, pyyaml, pdfplumber, openpyxl, openai, supabase
```

**On/off:** the nightly Action runs every source in `documents.yaml` (`OFFICE_KPI_DOCUMENTS: 'true'` is written in the workflow, so a new source needs no GitHub variable). Locally document indexes stay `no_adapter` until you set `OFFICE_KPI_DOCUMENTS` to `true` or to a list of doc_keys, or pass `--documents`. Local fixture override: `OFFICE_KPI_DOC_FIXTURES=/dir` with `{doc_key}.pdf`. LLM model: `OFFICE_KPI_LLM_MODEL` (default `gpt-4.1-mini`). Budget: `MAX_LLM_CALLS_PER_NIGHT` (default 20).

### 4.2 Core data contract

Every adapter and extractor returns `Observation` objects:

```python
@dataclass
class Observation:
    index_id: int
    period: date            # canonical period start (YYYY-01-01 / YYYY-MM-01)
    value: Decimal
    source_url: str
    method: Literal["api", "api_unofficial", "table", "llm", "manual"]
    confidence: float       # 1.0 for API; LLM self-report × validator score
    evidence: dict | None   # {"doc_id":…, "page": 34, "quote": "…", "table": "…"}
    raw_value: str | None   # the value exactly as it appeared in the source
```

`normalize.py` then applies the index's `label_rule` and turns `period` into the site's `recorded_at` + `label` (e.g. `month_end` → `2025-08-31` / `31.08.2025`). Adapters never produce labels themselves, which keeps the day-of-month rules in one place.

### 4.3 New tables (`schema_office_kpi_pipeline.sql`)

```sql
-- Downloaded source files (B/C). Files themselves go in Storage bucket `kpi-sources`.
create table if not exists kpi_documents (
  id bigint generated always as identity primary key,
  doc_key text not null,            -- e.g. 'police_yearbook', 'shabak_monthly'
  url text not null,
  sha256 text not null unique,      -- dedupe: same file is never parsed twice
  storage_path text,
  edition text,                     -- '2024', '2025-08'
  fetched_at timestamptz not null default now(),
  parse_status text not null default 'new'
    check (parse_status in ('new','parsed','failed','ignored'))
);

-- Staging for every extracted value, with provenance.
create table if not exists index_data_candidates (
  id bigint generated always as identity primary key,
  index_id bigint not null references indexes(id),
  recorded_at date not null,
  label text not null,
  value numeric not null,
  raw_value text,
  method text not null,
  confidence real not null,
  source_url text,
  document_id bigint references kpi_documents(id),
  evidence jsonb,
  validation jsonb,                 -- {"checks": [...], "flags": ["jump_3sd"]}
  kind text not null default 'new'  -- 'new' | 'revision' | 'same'
    check (kind in ('new','revision','same')),
  previous_value numeric,
  status text not null default 'pending'
    check (status in ('pending','approved','rejected','published','superseded')),
  reviewed_by text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (index_id, recorded_at, value, method)
);

-- Automation metadata on existing indexes (curation stays in YAML; this is runtime state).
alter table public.indexes add column if not exists last_checked_at timestamptz;
alter table public.indexes add column if not exists last_new_data_at timestamptz;
alter table public.indexes add column if not exists next_expected_at date;

-- Optional audit: which candidate produced each published point.
alter table public.index_data add column if not exists candidate_id bigint;
alter table public.index_data add column if not exists source_url text;
```

RLS: both new tables are service-role write; `index_data_candidates` gets **no anon read**. The review UI goes through a Next API route that uses `requirePipelineSecret`.

### 4.4 Validation rules (`validate.py`)

| Check | Rule | On fail |
|-------|------|---------|
| Type/unit | numeric, and within the registry's `bounds` (e.g. percent 0–100, Gini 20–60) | reject |
| Period sanity | not in the future; frequency matches the registry | reject |
| Jump detector | Change vs the last point is > `max_jump` (registry, default 3σ of historical diffs, or ±40% YoY for yearly series) | review, even for tier A |
| Revision | same `(index_id, recorded_at)` exists with a different value | `kind='revision'`. Tier A applies it if |Δ| < 2% and flags it in the run summary; anything bigger goes to review |
| Cross-check | when the registry names a `cross_check` source (e.g. unemployment CBS vs BOI) they must agree within tolerance | review |
| LLM evidence | `quote` must literally contain the `raw_value` string, and the page must exist in the document | reject (catches hallucination) |

### 4.5 Auto-publish policy

```
publish automatically if all validations passed and:
    (method in ("api", "api_unofficial")
       or (method == "table" and this doc_key's layout was approved before))   # tier B after first approval
    and (kind == "new" or (kind == "revision" and |Δ| < 2%))
otherwise → pending review
```

Table layouts (`method == "table"`) count as approved once a person has approved one value of that index on the edit page; before that, every value waits for review (`store.approved_tables`).

LLM-extracted values are **never** auto-published in v1. After ~6 months of review history, look at the per-document approval rate and consider auto-publishing a document key that has been ≥ 98% approved.

**Each value has its own link.** `index_data.source_url` is filled by a database trigger when a value is published, from its candidate (`add_index_data_source_url.sql`). A link typed on the review card wins. A SQL file that inserts `index_data` before its candidates must set `source_url` itself.

**Source link follows the approval.** Approving a value in the dashboard also sets `indexes.source` (the מקור link on the site) to that value's source, when the value is the newest point of the index. Approving an older year leaves the link alone. The link is, in order: what the reviewer typed on the review card, `kpi_documents.public_url` (entered with an upload), the address the pipeline downloaded from. Values from APIs never change it, and neither do values that publish automatically or come from `pdf_table` reports, whose link stays on the page that lists every month. Rules: `src/lib/officeKpiSourceLink.ts`; write: `updateIndexSource` in the office-kpis API route.

### 4.6 LLM extraction (tier C)

- Pre-extract with `pdfplumber` (text + tables per page). Hebrew RTL PDFs often come out reversed or garbled. Detect this (e.g. if more than X% of Hebrew tokens are reversed, flip them) and fall back to OCR (`tesseract -l heb`) only when there is no text layer.
- **Narrow the input before calling the model.** Each document key has `anchors` in the registry (for example `"גניבות רכב"`, `"מתנדבים"`). Only the pages containing those anchors, plus their neighbouring pages, are sent to the model. This saves cost and reduces confusion between look-alike tables. Optional `avoid_anchors` (e.g. Shabak `"מעצרי"`) demotes look-alike wrong-series slides so truncation keeps the real target pages first.
- One call per document per *group* of indexes, using OpenAI structured output with a JSON schema: `[{index_key, period, value, raw_value, page, quote, unit}]`. The prompt includes each index's **definition and the last 3 known values**, so the model picks the matching series. For example, "כלי רכב פרטיים שנגנבו" and "כלל כלי הרכב" are different series, and the history shows which one we track.
- **Post-LLM quote gates (per index in `documents.yaml`):** `quote_must_include` / `quote_must_not_include` drop items whose evidence quote is from the wrong series. Shabak index 1 requires פיגוע/מפת טרור wording and rejects מעצר/עצור — so **מעצרי פעילי טרור** counts cannot pass as פיגועים.
- Keep all the model's outputs, including rejected ones, in `evidence` for debugging.

### 4.7 Document discovery (tiers B/C)

Each `doc_key` has a `discover` block in **`documents.yaml`** (not duplicated on every index):

```yaml
police_yearbook:
  extractor: pdf_llm
  discover:
    blob_templates:
      - "https://www.gov.il/BlobFolder/reports/police_statistical_{year}/he/"
    page_templates:
      - "https://www.gov.il/he/departments/publications/reports/police_statistical_{year}"
    link_regex: '(?i)(שנתון|statistical).*\.pdf'
    edition_from: 'url_year'
    years_back: 4
    seed_urls: [...]
  anchors: ["גניבות רכב", "מתנדבים", ...]
  prompt: prompts/police_yearbook.md
  indexes: { 20: {label: "...", definition: "..."}, ... }
```

- gov.il pages are JS-rendered and sometimes protected by bot checks. Handle them in this order: (1) the gov.il `BlobFolder` direct URL pattern with the year substituted, (2) plain `requests`, (3) Playwright (optional dependency) as the last resort. Record which path worked (`DiscoveredDoc.method`).
- A new `sha256` creates a `kpi_documents` row (when writing to Supabase) and a local `.kpi_cache/` entry; LLM extraction JSON is cached per sha so re-runs are cheap.
- **Same nightly pipeline** as API sources; a source added to `documents.yaml` runs the next night, so check it with a fixture and a local `--documents --dry-run` before pushing.
- **Monthly vs yearly documents:** police yearbook = one annual PDF (newest edition). The LLM is asked, per index, for every year from the task's `since` up to the edition year that has no published value (`wanted_years` → `periods=` in the prompt), because the yearbook also prints earlier years: the 2025 edition fills a missing 2024 as well. A cached extraction is reused only if it asked for all of those years. Chart pages also get a position block (`chart_year_columns`: each number paired with the year straight below it), and each index's own pages (per-index `anchors` in documents.yaml, `pages_for_indexes`) go into the prompt before the broad doc-wide matches, so the 60k-char budget no longer stops at page 42 of the yearbook. Shabak = **one PDF per month** with data only for that month — `discover_all` lists every month link, parses Hebrew month+year into `YYYY-MM`, then downloads/extracts each *missing* month (not only the newest), capped by `MAX_MONTHLY_DOCS_PER_NIGHT`. A month is skipped only when **every** index on that doc already has it in `index_data` or pending candidates (so May can re-run for נרצחים even if פיגועים is already pending). `--force` also sets `force_refresh` so stale LLM extraction JSON is re-run. Year-only editions (no month) are ignored so they cannot collapse onto January. The report list is drawn by JavaScript, so the nightly workflow installs Playwright's Chromium. Shabak's bot protection often shows a CAPTCHA instead of the list; discovery then stops (never work around it) and only `seed_urls` and uploaded files are found, so a newly reported missing month needs its PDF link added to `seed_urls` or its file uploaded. A month past its release window that gave no value is recorded in `DocumentAdapter.gaps` and named in the run message (status `warning`), `summary.missing_months`, `kpi_check_state.last_error` and the needs-attention issue. Complete months are not read again, except an uploaded file or `--force`. Both values are read from the slide layout first (`extractors/shabak_slides.py`, `layout:` in documents.yaml): attacks = headline that equals the sum of its attack types, killed = red number of the rightmost month; method `table`, still reviewed. The LLM is the fallback. Zero values are kept (killed counts are often 0); attack quotes without a label are dropped, because the arrests slide has no title in its text.
- **Police yearbook tables:** keys 18 and 90–95 (women murdered, crime rate, home burglaries, officers leaving, extortion, traffic tickets, severe accidents) are read by position from their tables and ten-year charts (`extractors/police_tables.py`; `field:` + `layout_only: true` in documents.yaml), never by the LLM, which once returned the previous year's number for 18. Totals are accepted only when their parts add up, and officers leaving only when the total is printed again below; the crime rate, burglary and extortion readers check the layout only. A table that can't be read gives no value and is listed in the run report as a missing January of that year. An edition older than the newest published year only fills missing years, since police revise earlier ones. These values are `method="table"`, so after one approval per index later ones without flags publish on their own.

- **IAA monthly reports (`iaa_monthly_stats`, index 30):** one PDF per month on a plain HTML page. When a file name has no year, `year_heading_regex` takes it from the section heading above the link. `pdf_table` reads the summary page with pypdfium2 (pdfplumber garbles the digits in some 2026 files) and ignores the Hebrew, which is often unreadable. It accepts a value only if arriving + departing = total in all four columns for both aircraft and passengers, total + domestic = all passengers, and every printed % change matches. A last-year figure more than 3% away from ours lowers the confidence, so the value goes to review. `max_docs_per_run: 24` closes a long gap in one night, and nothing is downloaded when there is no new month. Aug–Oct 2023 are scans without text and can't be read.

- **CBS bus trips (`cbs_public_transport_validations`, index 31):** one Excel table in the yearly statistical abstract (August). The yearbook page is filled by JavaScript, so `discover.sharepoint` lists its public SharePoint folder and picks the file by title, because the table number changes between editions. `xlsx_sections` reads the bus section and checks that the passenger profiles add up to each total. Values are cut to whole thousands like the existing series. `source_url` is the yearbook page, and the file itself is in `evidence.file_url`.

- **IAA monthly reports (`iaa_monthly_stats`, index 30):** one PDF per month on a plain HTML page. When a file name has no year, `year_heading_regex` takes it from the section heading above the link. `pdf_table` reads the summary page with pypdfium2 (pdfplumber garbles the digits in some 2026 files) and ignores the Hebrew, which is often unreadable. It accepts a value only if arriving + departing = total in all four columns for both aircraft and passengers, total + domestic = all passengers, and every printed % change matches. A last-year figure more than 3% away from ours lowers the confidence, so the value goes to review. `max_docs_per_run: 24` closes a long gap in one night, and nothing is downloaded when there is no new month. Aug–Oct 2023 are scans without text and can't be read.

- **CBS bus trips (`cbs_public_transport_validations`, index 31):** one Excel table in the yearly statistical abstract (August). The yearbook page is filled by JavaScript, so `discover.sharepoint` lists its public SharePoint folder and picks the file by title, because the table number changes between editions. `xlsx_sections` reads the bus section and checks that the passenger profiles add up to each total. Values are cut to whole thousands like the existing series. `source_url` is the yearbook page, and the file itself is in `evidence.file_url`.

### 4.8 Scheduling: one nightly workflow + a planner

There is **one** GitHub Action, `office-kpi-pipeline.yml`, which runs every night. The workflow has no scheduling logic of its own. It runs the orchestrator, and the orchestrator's **planner** works out from the registry and the database what is worth checking tonight.

**Why not "monthly KPIs once a month"?** A fixed monthly day can run the night before a release and then miss the data for a whole month. The planner instead **looks for the next missing period only inside the window when it is expected**, retries inside that window until the data shows up, and then stays quiet until the next period's window opens.

#### Planner logic (`planner.py`)

For each index in `kpi_sources.yaml`:

```
latest      = max(recorded_at) in index_data           # e.g. 2025-06 for a monthly series
target      = latest + 1 period                         # the period we're hunting: 2025-07
window      = release window for target (from registry `release`):
                monthly: [end(target) + min_lag_days, end(target) + max_lag_days]
                yearly:  "MM-DD..MM-DD" in year(target)+1   (e.g. obudget 2025 → 2026-03-01..2026-07-31)
state       = kpi_check_state row for (index_id, target) → last_checked_at, attempts

today < window.start                          → SKIP   (not expected yet)
window.start ≤ today ≤ window.end:
      today - last_checked_at ≥ check_every   → CHECK
      else                                    → SKIP   (checked recently)
today > window.end                            → OVERDUE: check weekly + list in the freshness alert
target found (any candidate, even pending)    → move on to target+1; its window decides the next check
```

This works for backlog too. If a series is 2 years behind, `target` is the oldest missing period and its window has already passed, so it's checked tonight. Once found, the next period is checked the following night, and so on. API adapters simply return every missing period in one call, so a 2023→2026 gap closes in a single night.

#### Nightly run order

1. **Plan:** build tonight's due list and log it (`[plan] 7 due · 38 not yet · 3 overdue`).
2. **Group by source:** due indexes that share a document (`police_yearbook`, `shabak_monthly`) or API are grouped, so each source is fetched once.
3. **Execute:** cheapest sources first (APIs → files → PDF+LLM). Each source group is isolated: a failure in one is logged and the run continues. There are guardrails: `MAX_LLM_CALLS_PER_NIGHT` (default 20) and a total time budget (default 40 min). Groups that don't fit are pushed to tomorrow night.
4. **Validate → stage → publish** (4.4–4.5).
5. **Update `kpi_check_state`** (checked_at, attempts, found/not found, error).
6. **Report:** one `pipeline_runs` row with a per-index summary (`changes` includes `source_url` so `/piplines` can link out for fact-checking). `emit_site_updates` runs when candidates were staged (pending) or published. **One** GitHub issue, "Office KPIs: needs attention", is created or updated (never duplicated) when there are pending reviews, overdue indexes, or failing sources.

**Monthly revision sweep:** on the 1st of each month the planner also re-queries API sources for the last 12 periods, to catch revised values (CBS revises past figures). This is the only check that doesn't depend on a missing period.

#### State table

```sql
create table if not exists kpi_check_state (
  index_id bigint not null references indexes(id),
  target_period date not null,          -- the period being hunted
  window_start date, window_end date,
  last_checked_at timestamptz,
  attempts int not null default 0,
  status text not null default 'waiting'
    check (status in ('waiting','checking','found','overdue','error')),
  last_error text,
  primary key (index_id, target_period)
);
```

This replaces the `last_checked_at` / `next_expected_at` columns proposed on `indexes` in 4.3. The freshness table in the review UI reads from this table.

#### Workflow

The live file is `.github/workflows/office-kpi-pipeline.yml`. GitHub rejects a workflow whose `env` block repeats a key, so each name is written once. `OFFICE_KPI_DOCUMENTS: 'true'` turns on every source in `documents.yaml`. Writes stay off until the repo variable `OFFICE_KPI_LIVE` is `true`; otherwise the run step adds `--dry-run`. Merging a fix to `main` does not start a run: the workflow triggers on the nightly cron (`0 23 * * *`, 23:00 UTC) and on **Run workflow**.

```yaml
name: office-kpi-pipeline
on:
  schedule:
    - cron: '0 23 * * *'      # 02:00 Israel (summer) — after most gov sites publish, before morning traffic
  workflow_dispatch:
    inputs:
      index:   { description: 'Only this registry key (ignores release windows)', required: false }
      force:   { description: 'Check every index that has an adapter', type: boolean, default: false }
      dry_run: { description: 'Plan + fetch + validate, write nothing', type: boolean, default: false }
      date:    { description: 'Pretend today is YYYY-MM-DD (use with dry run)', required: false }
concurrency: { group: office-kpi-pipeline, cancel-in-progress: false }
jobs:
  run:
    runs-on: ubuntu-latest
    timeout-minutes: 60
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with: { python-version: '3.13' }
      - run: pip install -r requirements.txt
        working-directory: 'Layer 1 - Gathering Data/Offices'
      - run: python -m playwright install --with-deps chromium   # continue-on-error
        working-directory: 'Layer 1 - Gathering Data/Offices'
      - run: python -m pytest -q tests
        working-directory: 'Layer 1 - Gathering Data/Offices'
      - run: python run_office_kpi_pipeline.py …
        working-directory: 'Layer 1 - Gathering Data/Offices'
        env:
          SUPABASE_URL: ${{ secrets.SUPABASE_URL }}
          SUPABASE_SERVICE_KEY: ${{ secrets.SUPABASE_SERVICE_KEY }}
          OPENAI_API_KEY: ${{ secrets.OPENAI_API_KEY }}
          OFFICE_KPI_DOCUMENTS: 'true'
          PIPELINE_RUN_SOURCE: github-actions
```

For debugging, the same command runs locally: `python run_office_kpi_pipeline.py --plan-only` prints tonight's plan with the reason for each index, and `--date 2026-10-15` simulates the planner on another day.

### 4.9 Ops surface

- `src/content/pipelines/officeKpis.ts` → a new card on `/piplines` with its schedule and docs.
- `/government/dashboard/edit` (same password gate as `/knesset/edit`):
  - **Review queue**: each candidate side by side with a mini chart of the existing series + the new point, the evidence quote/page, and a link to the stored PDF page. Actions: Approve / Edit value / Reject.
    - Review writes are conditional on the status the API just read (`.eq('status', …)`), so a double approve or an approve racing a reject returns **409** instead of applying twice. Approve claims the candidate (`published`) **before** upserting `index_data`; if the upsert fails, the candidate's previous status/value/reviewer are restored. Failing to mark other pending candidates for the same point `superseded` is reported as an error (the value is already published).
  - **Approve all** (`אישור הכול`, side panel in `/admin/pipelines/office-kpis`): publishes every pending value of one index, oldest first, after a confirm click. It keeps values corrected in the cards, skips periods with competing values, stops at the first error, and posts one homepage update (`announce: false` on the rest).
  - **Homepage update on approve:** `נתונים חדשים נוספו למדד <name>`, one `site_updates` row per index per Israel day (dedupe key `office-kpis:publish:<index_id>:<day>`); later approvals that day only move its time. `useSiteUpdates` also collapses the same headline on the same day.
  - **Freshness table**: one row per registry index, showing the latest point, expected next release, last checked time, and status (🟢 fresh / 🟡 due / 🔴 overdue / ⚪ manual).
  - **Manual entry** for tier D. It writes a candidate with `method='manual'` so the same publish path and audit apply.
- `emit_site_updates` is called when the run **staged pending or published** candidates (LLM values included), with facts like `{"page": "דשבורד הממשלה", "updated_indexes": ["פיגועים", …], "pending_review": N}`. Approving on `/government/dashboard/edit` also emits. Dedupe key is `office-kpis:{pipeline_run_id}:{sorted index keys}` so each meaningful run gets its own homepage ticker row. Months with no discovered PDF never create candidates and will not appear on the pending page.

## 5. Data-quality flags found while mapping (curation decisions needed)

1. **ביטחון לאומי › תקציב (id 22)**: resolved — uses obudget section **`0007`** (`net_executed` / ביצוע בפועל) for the **full** ministry budget ([מפתח התקציב](https://next.obudget.org/i/budget/0007/2026)), not HQ-only `0010`/`00105101`. Series is 2009–2025 (2026 has revised allocation only). **תחבורה › תקציב (id 24)** is the full office total: `0040` + `0079` (2025 executed 41,506,074,295). The other ministries use the same 2025 executed definition; keys **23** and **70–89**. Prime Minister’s Office subtracts nested diaspora, heritage, and settlement sections.
2. **כלי רכב חשמליים (id 29)**: values are share of **new first-registrations** (`moed_aliya_lakvish`, fuel=`חשמל`), not of the whole fleet. `indexes.info` and the datagov adapter match that definition; only complete calendar years are published.
3. **תחבורה**: נוסעים בנתב"ג (30) is automated from the IAA monthly PDFs: international passengers only, without domestic flights. נסיעות באוטובוסים (31) is automated from the CBS yearbook's public transport validations table; the site uses CBS from 2019, its first published year (2019–2021 leave out East Jerusalem companies). 2015–2018 stay from an older ministry file, so the series has a small break at 2019. Old 2019–2021 values: 756,513,000, 444,815,000, 605,148,000. Still waiting for an extractor: תאונות דרכים (26) — no CBS/data.gov series matched site history; MOT/police file extractors are the next step. Vehicles/1000 (28) uses CBS series as a ratio, fuel Jan (32) the Energy Ministry notice, road fatalities (36) the CBS yearbook; rail passengers (34) uses CBS monthly series `1617` summed ×1000.
4. **Freshness ≠ last label on site**: a card is green only while the *next* expected period is still inside its release window. Fuel (32) uses `year_offset: -1` and window `12-24..02-15`: the January notice comes out around December 30 of the year before.
3. **שכר ממוצע (id 58)** and **אחוז אבטלה (id 60)** now resolve via `cbs_series` (IDs 615908 / 493549). Update live `indexes.source` URLs to the CBS series endpoints when publishing.
4. **Monthly day convention**: ids 1 and 14 should share the same `recorded_at` per month (one has `30.08.2025`, the other `31.08.2025`). Normalize this in the first migration.
5. **Methodology breaks**: CBS rebases the CPI and the police sometimes change yearbook definitions. The registry has a `notes`/`break_at` field, so the chart can later show a break marker.

## 6. Rollout plan

| Phase | Deliverable | Covers |
|-------|-------------|--------|
| **0 — Foundations** | `schema_office_kpi_pipeline.sql`, registry loader, **planner**, `Observation`/normalize/validate/publish, the single nightly workflow, `--plan-only` / `--dry-run` | – |
| **1 — Quick wins, tier A** | obudget, CBS price, CBS series, World Bank, BOI, data.gov.il adapters, plus the nightly workflow | ~17 indexes; backfills 2024–2026 on day one |
| **2 — Review UI + freshness** | `/government/dashboard/edit` queue + freshness table, and the `/piplines` card | Makes C/D safe |
| **3 — Tier C documents** | Police yearbook (6 indexes in one extractor), Shabak monthly (2), then BTL, Road Safety, MOF deficit | +14 |
| **4 — Tier B + A′** | IAA xlsx, CBS yearbook tables, shkifut JSON spike | +12 |
| **5 — Tier D** | Edition-watch and manual entry | +5 → all 48 automated or tracked |

Then new indexes/offices = new registry entries + (sometimes) one new prompt file.

## 7. Verification

```bash
cd "Layer 1 - Gathering Data/Offices"
python run_office_kpi_pipeline.py --dry-run --offline          # API adapters only by default
python run_office_kpi_pipeline.py --documents --index 20 --force --dry-run --offline
python run_office_kpi_pipeline.py --index 56 --dry-run         # single index
python -m pytest tests/                                        # includes test_documents.py
```

Each adapter has a recorded fixture (a saved JSON/PDF) and a test that replays the existing series. **Regression check:** running the adapter over past periods must reproduce the values already in `index_data` within tolerance. This is how we show that an automated source matches the hand-curated history before we let it write anything.

For documents: drop `{doc_key}.pdf` under `OFFICE_KPI_DOC_FIXTURES`, or let discovery download into `.kpi_cache/`. LLM output is cached under `.kpi_cache/extractions/{sha256}.json`.
