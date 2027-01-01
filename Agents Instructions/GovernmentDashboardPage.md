# GovernmentDashboardPage

> See [ProjectOverview.md](./ProjectOverview.md) for repo structure and [Database.md](./Database.md) for `indexes` / `index_data`.

Office KPI/policy dashboard (**מדדי הממשלה**), rebuilt in the new site design (Dec 2026): office tabs, an index tile rail, one large mechanic-C chart with key figures and a minister/PM band, and an average-per-minister list. The previous view (`OfficeDashboardPage`, bubbles + icon strip + `IndexTrendChart`) is no longer routed; its chart pieces still power the homepage carousel. No RSS news feed. The original four ministries keep their full KPI sets. The other current ministries have a **תקציב** index from Open Budget 2025 ביצוע בפועל. Transport תקציב is `0040` + `0079`.

Route: `/government/dashboard`  
Ops / review: `/government/dashboard/edit` (pipeline password; linked from `/piplines` card `office-kpis`). Shows **pending** rows from `index_data_candidates` only — months the extractor never staged (no PDF, or dropped quotes) do not appear. Approving publishes to `index_data` and writes a homepage `site_updates` headline.
Coverage board: `/piplines/government-dashboard` (same password; green/red border = freshness vs release window, green/red tag = automated pipeline for `cbs_price`/`cbs_series`/`obudget`/`worldbank`/`datagov`/`boi_sdmx`/`curated` plus wired `document` keys `shabak_monthly` / `police_yearbook`; equal-height cards link to the dashboard graph)
Shareable chart deep links: `/government/dashboard?office=<officeId>&index=<indexId>` (updates as you switch office/index; **העתק קישור** copies the absolute URL).

## Page Structure

```
┌─────────────────────────────────────────────────────────┐
│  Top strip + HomeHeader (new design)                    │
├─────────────────────────────────────────────────────────┤
│  h1 מדדי הממשלה (no subtitle, no breadcrumb)                     │
│  Office tabs: 4 slots + "משרדים נוספים" (popover /         │
│    phone sheet, always last). Picking from the list     │
│    brings that office into the slot beside it and       │
│    slides every tab one slot right (view transition);   │
│    the rightmost drops into the list. Unchosen tabs are compact   │
│    (small photo, short name); the chosen tab is wider   │
│    with a big photo, full name (`fullOfficeName`),      │
│    minister and index count. No selected-office row.    │
│  Body (≥1021px two columns; below, stacked):            │
│    ├─ Index rail: tiles grouped מדדי ביצוע / מדדי מדיניות  │
│    │    (always shown, even for a one-index office)     │
│    │    (sticky column on desktop, swipe row on phones) │
│    └─ Main column                                       │
│         ├─ Chart panel: kicker + title, source/share/   │
│         │    expand, bar (שרים/ראשי ממשלה switch + range │
│         │    chips), chart, minister band (no caption)  │
│         └─ הממוצע בתקופת כל שר / ראש ממשלה (bar list)    │
├─────────────────────────────────────────────────────────┤
│  SiteFooter                                             │
└─────────────────────────────────────────────────────────┘
```

## Files

| File | Role |
|------|------|
| `src/app/government/dashboard/page.tsx` | Metadata + JSON-LD + view |
| `src/app/government/dashboard/edit/page.tsx` | Password-gated KPI pipeline review UI |
| `src/app/piplines/government-dashboard/page.tsx` | Password-gated coverage board (freshness + automation) |
| `src/views/OfficeKpiEditPage.tsx` / `.css` | Run summary, candidate approve/reject, freshness table |
| `src/views/GovernmentDashboardPipelinePage.tsx` / `.css` | Coverage board UI by office |
| `src/app/api/office-kpis/[...path]/route.ts` | status / candidates / freshness / board / review (service role) |
| `src/lib/officeKpiPipeline.ts` | Client fetch helpers for the edit page + board |
| `src/content/officeKpiRegistry.ts` | Registry mirror (`automated` + release windows) |
| `src/content/pipelines/officeKpis.ts` | `/piplines` card + docs |
| `src/views/GovernmentDashboardPage.tsx` | **Live view.** Shell: URL sync (`?office=&index=`), rail + main layout, skeleton, era mode, per-era averages |
| `src/components/government/dashboard/dashboardModel.ts` | `buildDashboardOffices` (offices with charted indexes, `featured` = more than one index, `UNIT_BY_INDEX` units), `shortOfficeName`, `fullOfficeName`, `dashboardQuery` |
| `src/components/government/dashboard/dashboardStats.ts` (+ `.test.ts`) | Pure stats: `seriesStats`, `eraAverages` (yearly: years served ≥ half; monthly: point dates), `termChange`, `changeTone` |
| `src/components/government/dashboard/DashboardOfficeNav.tsx` / `office-nav.css` | Office tabs (compact unchosen; wide chosen tab with full name, minister, count) + "משרדים נוספים" popover (desktop) / bottom sheet (≤640px) |
| `src/components/government/dashboard/DashboardIndexTiles.tsx` / `index-tiles.css` | Index tiles (icon, value, change by tone, period, sparkline); sticky rail ≥1021px, snap row below |
| `src/components/government/dashboard/DashboardChartPanel.tsx` / `chart-panel.css` | `ChartFrame` + `TimeSeriesChart`; era switch + range chips in a bar above the chart (under it in the popup), `MinisterBand`, popup table, link share |
| `src/components/government/dashboard/DashboardEraAverages.tsx` / `era-averages.css` | Average per minister / PM, newest first, delta vs previous era, best tag |
| `src/components/government/dashboard/dashboard-page.css` | Page frame, layout, skeleton; `--good` / `--bad` |
| `src/lib/hotOfficeIndexes.ts` | Curated homepage hot-index names + picker |
| `src/hooks/useOfficeDashboard.ts` | Client fetch wrapper |
| `src/lib/fetchOfficeDashboard.ts` | Supabase queries + shaping + icon URL resolve + `ministerHistory` + shared `primeMinisterHistory` |
| `src/lib/officeIndexIconMap.ts` | Name→icon fallback map from source DB |
| `public/images/offices/` | Index icon SVGs/PNGs |
| `Layer 1 - Gathering Data/knesset/seed_office_dashboard.py` | Seed from old sn.db |
| `Layer 1 - Gathering Data/knesset/office_dashboard_source.db` | Source SQLite copy |
| `Layer 1 - Gathering Data/schema_office_dashboard.sql` | Anon RLS + unique `(index_id, recorded_at)` |

## Data Layer

### Tables

- `offices` — `is_shown=true` dashboard ministries; curated `info`. Duplicate government rows are collapsed in the client.
- `indexes` — KPI (`is_kpi`) / policy metrics per office; `alert`, `higher_is_better`, `chart_type`, `source`. **כלי רכב חשמליים** info: share of new first-registrations that year (not the whole fleet). **נרצחים** (ביטחון לאומי, alert KPI): annual criminal homicide victims in Israel (`מספר קורבנות רצח פלילי בישראל בכל שנה`), yearly 2010–2025; registry key 63 / `manual_watch`; icon `kpi/מקרי רצח בחברה הערבית.png`. **רצח בחברה הערבית** uses `kpi/יד מדממת.png` (bloody handprint). **תקציב** (ביטחון לאומי, id 22): full ministry section `0007` ביצוע בפועל from [מפתח התקציב](https://next.obudget.org/i/budget/0007/2026), yearly 2009–2025 (not HQ-only `0010`). Transport **תקציב** (Supabase index 10, registry key 24): `0040` + `0079`, yearly through 2025. Other ministries: registry keys 23 and 70–89, same `net_executed` definition.
- `index_data` — time series (`label`, `value`, `recorded_at`)
- `minister_appointments` + `people` — current minister portrait for the active government (plus `partyName` from Knesset membership); full history across governments for the eras bar
- `knesset_memberships` + `knesset_factions` — party/faction name + color per minister term
- `governments` — active government for appointment snapshot

### Display order

Client-side via `OFFICE_DASHBOARD_DISPLAY_ORDER` in `fetchOfficeDashboard.ts` (name substring match): ביטחון לאומי → תחבורה → אוצר → חינוך (National Security first on open / default selection). Display titles prefer `offices.name` over short `knesset_category_name` labels.

### Duplicate ministries

Every new government adds its own `offices` rows (`is_shown` defaults to true) while the indexes stay on the older row. `dropDuplicatePortfolios` keeps one row per portfolio, including renames (ביטחון פנים / ביטחון לאומי): the row with the most indexes, displayed under the newest row's name. The pipeline matches offices by name and prefers the shown row that already owns the index. A minister whose Knesset role has no letters (e.g. `.`) ranks below a titled minister and stays out of the eras timeline.

### Queries

1. `offices` where `is_shown=true`
2. `indexes` for those office ids where `is_shown=true`, ordered `is_kpi desc`
3. `index_data` for those index ids, ordered `recorded_at` — **paged** past PostgREST’s ~1000-row default (there are ~1300 points across shown offices; without paging the newest Ben Gvir–era points were truncated).
4. Active `governments` + `minister_appointments` joined to `people`/`offices` for minister photos. Matching prefers exact `office_id`, then falls back by portfolio name (Knesset OData keeps many duplicate office rows; dashboard indexes and current appointments often sit on different ids).
5. Minister timelines (`ministerHistory`, every shown office, not only the four curated ones): all `offices` rows (paged) → per office, the rows that are the same ministry (`ministerTimelineOfficeIds`, the same rule as the office page: the budget's renamed-office rules, plus older/newer names whose words start one another via `sameMinistryLineage`, e.g. `משרד התחבורה` ↔ `משרד התחבורה והבטיחות בדרכים`; security ministries only by their alias list, the PMO never with the alternate PM's office, and `DIFFERENT_MINISTRIES` blocks unrelated look-alikes such as `משרד הפיתוח` / `הכלכלה והתכנון`), plus, for the four curated portfolios, every row whose name contains the needle or an alias (`משרד התחבורה`, `משרד החינוך והתרבות`, `משרד המשטרה`…) → their `minister_appointments` across governments (paged, in id chunks) → `knesset_memberships`/`knesset_factions`. Built by `buildMinisterTimelineSpans` (in `fetchOfficeDashboard.ts`), the same builder as the office page strip: one head at a time (`buildMinisterTimeline` in `officeMinisterTimeline.ts`), a stand-in (ממלא מקום) counts only while there is no minister and only for runs of 60 days or more (a shorter one is dropped), and one person's runs less than 3 months (92 days) apart merge into one era, also across a dropped stand-in, and time with no known head stays a gap. `endDate` is null while the person serves. Party = the membership in force on the day the person took the ministry, short label, one colour per party name (`partyColorForEra`). `MinisterBand` draws gaps as empty columns so later ministers stay under their years.
6. Shared `primeMinisterHistory`: office ids whose name/category includes `ראש הממשלה` → `minister_appointments` filtered with `classifyGovernmentRole === 'primeMinister'` (excludes deputy / alternate / שר במשרד ראש הממשלה) → `buildMinisterTimelineSpans` with the PMO name. Returned once on `OfficeDashboardResult` (not per office).

Percent change on cards = latest vs previous data point (not minister-term averages from the old site).

## UI Specs

- Design: new site language (`hm` scope from `home.css` + `government-home.css`), flat white, 1.5px ink borders with 6px radius on buttons/chips, hairline `--rule` dividers, tabular numbers, RTL. Change colours: `--good #1a7f4b` / `--bad #d63a2f` on `.gd-page`, picked by `changeTone(change, higher_is_better)`.
- No breadcrumb (removed at Amir's request, Dec 2026): the page opens with h1 **מדדי הממשלה** and one sentence.
- **Offices:** `buildDashboardOffices` drops offices with no charted index. Offices with more than one index are `featured` (today the 4 big KPI ministries) and get a tab; the rest sit in **משרדים נוספים** (desktop popover; ≤640px bottom sheet with backdrop, 62px rows). The more-offices button shows the picked office when it is one of them. Below 1021px the tabs are one swipe row that bleeds to the screen edges.
- **Office header:** name (h2), index count, current minister (photo with party-colour ring, duty · party), **לעמוד המשרד** link to `/government/{id}` of the *current* government's matching office (dashboard indexes can live on an older office row). Phones: the link is plain blue text.
- **Index rail:** groups מדדי ביצוע (`is_kpi`) and מדדי מדיניות. Tile = icon on a blue circle (red when `alert`), name, latest value + unit, change vs previous point (arrow + %, tone colour), period, 5-year sparkline. ≥1021px: 320px sticky column with its own scroll. Below: one horizontal snap row of ~178px cards above the chart. Selecting scrolls only the rail, never the page. Hidden when the office has a single index (chart takes the full width).
- **Chart panel** (`DashboardChartPanel`, remounted per index): kicker (short name, red **מדד התראה** tag for alerts), title (`info`), unit · yearly/monthly · year span. Key figures row: latest value (or the scrubbed point), change vs previous point, change during the latest holder's term (`מאז כניסת …` while serving, else `בתקופת … (years)`; from the last point before the term), best value on record (highest, or lowest when lower is better; **שיא** badge when it is the latest). 4 across on wide panels, 2×2 at ≤620px panel width. Chart: `TimeSeriesChart` (bars ≤60 points, longer series as lines with area), inline 340px / 260px phones; `MinisterBand` under it with the same gutter and window; **שרים / ראשי ממשלה** switch (shared `primeMinisterHistory`); range chips 5 / 10 years / all (only sizes shorter than the series); expand popup with the data table (period, value, % change). Every `TimeSeriesChart` (here, homepage, office budget) shows a tooltip with the year or month and the value, and a click opens that value's source in a new tab (`index_data.source_url`, else `indexes.source`); on touch the first tap selects and a second tap on the same point opens, and Enter opens the selected point. Share copies the deep link (touch devices with Web Share open the share sheet); status **הקישור הועתק**.
- **הממוצע בתקופת כל שר / ראש ממשלה:** follows the era switch (no subtitle). One row per era, newest first: photo, name, party, years, `בתפקיד` tag for the serving one, average + unit, bar scaled to the largest average in party colour, delta vs the previous era (tone colour), **הטוב ביותר** tag with ≥3 eras. 8 rows, then a show-all button. Eras with no data points are left out (so a minister who just took office and has no data yet does not appear, and the term-change figure falls back to the previous holder).
- **Deep links:** `?office=&index=` restore the view; selection writes the URL with `router.replace` (no history entries). A link whose office id is unknown still finds the office that owns the index.
- **Loading:** skeleton of tabs, office header, rail and chart. Error and empty states in the page.
- Dropped from the previous view: PNG image export and the two-era compare badge (replaced by the averages list).

### Previous view (removed)

The pre-redesign dashboard (`OfficeDashboardPage`, `IndexTrendChart`, `OfficeErasBar`, the homepage `HotIndexesCarousel` and the PNG chart export) was deleted in the Dec 2026 cleanup. It is in git history (last present in commit `aceb074`).

## Seeding

```bash
python "Layer 1 - Gathering Data/knesset/seed_office_dashboard.py"
# optional: --dry-run
```

Requires `SUPABASE_URL` + `SUPABASE_SERVICE_KEY`. Idempotent upserts. If anon SELECT fails or `higher_is_better` is missing, apply `schema_office_dashboard.sql` in the Supabase SQL Editor (adds the column and backfills alert metrics as lower-is-better).

## Verification

```bash
npm run lint
npm run build
npm run dev   # visit /government/dashboard and /
```

Ensure `NEXT_PUBLIC_SUPABASE_ANON_KEY` is set.
