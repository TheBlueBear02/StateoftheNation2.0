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
│  h1 מדדי הממשלה · sub (no breadcrumb)                     │
│  Office tabs: 4 featured offices (photo, short name,    │
│    index count) + "משרדים נוספים" (popover / phone sheet) │
│  Selected office: name (h2), count, minister, link to   │
│    the current government's office page                 │
│  Body (≥1021px two columns; below, stacked):            │
│    ├─ Index rail: tiles grouped מדדי ביצוע / מדדי מדיניות  │
│    │    (sticky column on desktop, swipe row on phones) │
│    └─ Main column                                       │
│         ├─ Chart panel: kicker + title, source/share/   │
│         │    expand, key figures, chart, minister band  │
│         │    + שרים/ראשי ממשלה switch, range chips       │
│         └─ ממוצע לפי שר / ראש ממשלה (bar list)            │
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
| `src/views/GovernmentDashboardPage.tsx` | **Live view.** Shell: URL sync (`?office=&index=`), office header, rail + main layout, skeleton, era mode, per-era averages, office-page link (matches the current government's office by minister + name words) |
| `src/components/government/dashboard/dashboardModel.ts` | `buildDashboardOffices` (offices with charted indexes, `featured` = more than one index, `UNIT_BY_INDEX` units), `shortOfficeName`, `dashboardQuery` |
| `src/components/government/dashboard/dashboardStats.ts` (+ `.test.ts`) | Pure stats: `seriesStats`, `eraAverages` (yearly: years served ≥ half; monthly: point dates), `termChange`, `changeTone` |
| `src/components/government/dashboard/DashboardOfficeNav.tsx` / `office-nav.css` | Office tabs + "משרדים נוספים" popover (desktop) / bottom sheet (≤640px) |
| `src/components/government/dashboard/DashboardIndexTiles.tsx` / `index-tiles.css` | Index tiles (icon, value, change by tone, period, sparkline); sticky rail ≥1021px, snap row below |
| `src/components/government/dashboard/DashboardChartPanel.tsx` / `chart-panel.css` | Key figures (follow the scrub), `ChartFrame` + `TimeSeriesChart`, `MinisterBand`, era switch, range chips, popup table, link share |
| `src/components/government/dashboard/DashboardEraAverages.tsx` / `era-averages.css` | Average per minister / PM, newest first, delta vs previous era, best tag |
| `src/components/government/dashboard/dashboard-page.css` | Page frame, office header, layout, skeleton; `--good` / `--bad` |
| `src/views/OfficeDashboardPage.tsx` | Previous view (not routed); kept for reference |
| `src/views/OfficeDashboardPage.css` | Layout, bubbles, index strip, panel |
| `src/components/government/IndexTrendChart.tsx` | SVG line/bar/pie chart; exports `CHART_WIDTH` / `CHART_MARGIN` |
| `src/components/government/IndexTrendChart.css` | Chart styles |
| `src/components/government/OfficeErasBar.tsx` | Ministers eras bar under the chart (`showCompare` can hide the detail/compare panel) |
| `src/components/government/OfficeErasBar.css` | Eras bar styles |
| `src/components/government/HotIndexesCarousel.tsx` | Homepage hot-indexes story carousel (reuses chart + eras) |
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
5. All `offices` (id/name) grouped by portfolio needle (+ aliases) → `minister_appointments` across governments for those ids → `knesset_memberships`/`knesset_factions` for faction colors. Built into `ministerHistory` per office (primary ministers only; consecutive same-person terms merged). Party labels prefer `short_name`, else compress Knesset list titles (`הליכוד - …` / `הליכוד בהנהגת …` → `הליכוד`). Memberships with a null `faction_id` (common on current terms) are skipped; resolution falls back to the latest membership that still has a party name. **ביטחון לאומי** aliases: `ביטחון הפנים` / `ביטחון פנים` / `בטחון הפנים` / `בטחון פנים` / `משטרה` so Public Security and National Security ministers render as one chronological eras strip. Era segment colors are keyed by party name (old-site palette + unify within the bar) so the same party keeps one color across different ministers / faction_ids.
6. Shared `primeMinisterHistory`: office ids whose name/category includes `ראש הממשלה` → `minister_appointments` filtered with `classifyGovernmentRole === 'primeMinister'` (excludes deputy / alternate / שר במשרד ראש הממשלה) → same eras builder + faction coloring as office ministers. Returned once on `OfficeDashboardResult` (not per office).

Percent change on cards = latest vs previous data point (not minister-term averages from the old site).

## UI Specs

- Design: new site language (`hm` scope from `home.css` + `government-home.css`), flat white, 1.5px ink borders with 6px radius on buttons/chips, hairline `--rule` dividers, tabular numbers, RTL. Change colours: `--good #1a7f4b` / `--bad #d63a2f` on `.gd-page`, picked by `changeTone(change, higher_is_better)`.
- No breadcrumb (removed at Amir's request, Dec 2026): the page opens with h1 **מדדי הממשלה** and one sentence.
- **Offices:** `buildDashboardOffices` drops offices with no charted index. Offices with more than one index are `featured` (today the 4 big KPI ministries) and get a tab; the rest sit in **משרדים נוספים** (desktop popover; ≤640px bottom sheet with backdrop, 62px rows). The more-offices button shows the picked office when it is one of them. Below 1021px the tabs are one swipe row that bleeds to the screen edges.
- **Office header:** name (h2), index count, current minister (photo with party-colour ring, duty · party), **לעמוד המשרד** link to `/government/{id}` of the *current* government's matching office (dashboard indexes can live on an older office row). Phones: the link is plain blue text.
- **Index rail:** groups מדדי ביצוע (`is_kpi`) and מדדי מדיניות. Tile = icon on a blue circle (red when `alert`), name, latest value + unit, change vs previous point (arrow + %, tone colour), period, 5-year sparkline. ≥1021px: 320px sticky column with its own scroll. Below: one horizontal snap row of ~178px cards above the chart. Selecting scrolls only the rail, never the page. Hidden when the office has a single index (chart takes the full width).
- **Chart panel** (`DashboardChartPanel`, remounted per index): kicker (short name, red **מדד התראה** tag for alerts), title (`info`), unit · yearly/monthly · year span. Key figures row: latest value (or the scrubbed point), change vs previous point, change during the latest holder's term (`מאז כניסת …` while serving, else `בתקופת … (years)`; from the last point before the term), best value on record (highest, or lowest when lower is better; **שיא** badge when it is the latest). 4 across on wide panels, 2×2 at ≤620px panel width. Chart: `TimeSeriesChart` (bars ≤60 points, longer series as lines with area), inline 340px / 260px phones; `MinisterBand` under it with the same gutter and window; **שרים / ראשי ממשלה** switch (shared `primeMinisterHistory`); range chips 5 / 10 years / all (only sizes shorter than the series); expand popup with the data table (period, value, % change). Share copies the deep link (touch devices with Web Share open the share sheet); status **הקישור הועתק**.
- **ממוצע לפי שר / ראש ממשלה:** follows the era switch. One row per era, newest first: photo, name, party, years, `בתפקיד` tag for the serving one, average + unit, bar scaled to the largest average in party colour, delta vs the previous era (tone colour), **הטוב ביותר** tag with ≥3 eras. 8 rows, then a show-all button. Eras with no data points are left out (so a minister who just took office and has no data yet does not appear, and the term-change figure falls back to the previous holder).
- **Deep links:** `?office=&index=` restore the view; selection writes the URL with `router.replace` (no history entries). A link whose office id is unknown still finds the office that owns the index.
- **Loading:** skeleton of tabs, office header, rail and chart. Error and empty states in the page.
- Dropped from the previous view: PNG image export and the two-era compare badge (replaced by the averages list).

### Previous view (not routed)

The notes below describe `OfficeDashboardPage` / `IndexTrendChart` / `OfficeErasBar`, still used by the homepage hot-indexes carousel.

- Design language: flat white, square corners, blue accents, RTL (`DesignLanguage.md`).
- Breadcrumb required: `הממשלה` → `/government` / דשבורד מדדים. Top chrome is compact: small main `padding-block` and inner `gap` so the breadcrumb sits close under the site header and above the office title switcher.
- Bubbles: larger circles (40–56px) with per-index icons from `/images/offices/…` (**white** glyph on blue/red circles; `white_bag.png` fallback); blue = KPI and policy, red = alert; minister avatar centered in each cluster (right-aligned on mobile). Office cards split visually: a short tinted circles zone (~140px / ~128px when compact) ends just under the minister portrait and clips outer KPI/policy circles; office title / minister / counts sit on a white meta block below (selected/hover tint applies only to the circles zone, not the text). **Loading:** skeleton mirrors the top detail panel — office switcher (office name / minister text bars), index-circle strip, chart title/info + chart block + eras bar — not the bottom office cards.
- **No `<dialog>` modals** — detail is an inline full-width panel below the office picker (no bordered panel/chart box; chart is 100% width).
- Charts are the primary content: full width of the page `.container` content area. Desktop SVG aspect is 960×400; under 960px the chart uses a taller 960×500 viewBox so chart+eras still fit a phone screen.
- **Responsive chart (`uiScale`):** `readChartLayoutWidth()` prefers the min of `innerWidth` / `clientWidth` / `visualViewport`, and when Chrome DevTools device mode leaves `screen.width` at the phone size after a spurious ~800px `innerWidth` jump, it keeps the phone width. Viewport width state initializes to the desktop breakpoint and only updates after mount (avoids SSR hydration mismatch on `office-dashboard-page--mobile`). `chartUiScaleForWidth` targets ~14px labels under 960px (capped at 2.35). Y-gutter grows at half the font scale so the plot stays wide enough. Dev console logs `[office-dashboard] layout: MOBILE|DESKTOP`. Page gets `office-dashboard-page--mobile` with compact chrome: smaller switcher, **1-col office cards at 100% width** (`minmax(0,1fr)` + `overflow:hidden`), minister portrait right-aligned, **index circles stay in one horizontally scrollable row** (sliding full-height marker kept), chart share/source actions on the **physical left** of the title row, clipped page overflow.
- **Touch / tap:** chart bars, line dots (with enlarged transparent hit targets), and pie slices toggle a value tooltip on tap; tapping empty chart area clears it. Eras segments also toggle the minister tooltip on tap so narrow color-only segments stay explorable.
- Office switcher above the index strip/chart: full-width row with left/right buttons; the **page main title lives here** — selected office name as `h1`, then a bottom row with minister subtitle `שם · תפקיד · מפלגה` (no מדד/התראה legend), both **center-aligned** in the switcher. Index circles (~52px desktop / ~40px mobile) centered in a scrollable strip with top/bottom rules. Active index is marked by a filled grey bar at full strip height (edge to edge between the borders) that slides horizontally when selection changes (`prefers-reduced-motion` disables the slide). **Office title and index circles both slide** in the same direction when switching offices (`office-dashboard__slide--from-left|from-right`); chart updates without that animation. Chart header actions (`dir=ltr`) keep the **share** control as the physical-left button, with **מקור** to its right, then (on **bar** charts) a round **bar-values switch** (same blue/white pill as the PM switch; `role=switch`; on by default; sliding circle labeled **123**) to toggle white value labels on the bars, then a round **Prime Minister switch** (blue/white pill with sliding circle labeled **PM**; `role=switch`) to the right of that. Off = office `ministerHistory` eras; on = shared `primeMinisterHistory` eras. Toggling resets era selection (via `selectionResetKey`) to the default latest two long eras; PNG export uses whichever eras mode is active and still excludes the action controls.
- Charts are hand-rolled SVG (no Chart.js); supports `line` (stroke + under-area follow minister / PM **party colors** along the series via a horizontal gradient — same eras as the strip; selected-era background bands omitted when colored), `bar` (rounded tops + white side/top stroke that both **scale down with bar width** so dense charts keep a solid fill and avoid pill-shaped tops; no baseline edge; soft SVG side/top drop-shadow (bottom clipped); **white value labels** inside near the top of each bar over a soft **black top→clear gradient scrim** for contrast — **one shared font size** per chart (fits the narrowest / longest label), **hides below ~8px** when bars get too dense, **hides when the formatted value has 6+ digit characters**, and can be toggled off via the chart-header **bar-values switch**), `pie`. **Bar fills follow minister / PM party colors** from the active eras strip (`eras` prop — office `ministerHistory` or shared `primeMinisterHistory` when the PM switch is on). A year that spans a minister switch is painted as one bar with a **left→right linear gradient** split by days in office (gaps with no minister keep the default site blue). Line charts keep the previous low-opacity selected-era background bands only when eras are empty; otherwise the line/area carry party color.
- **Deep links / share:** selection is mirrored to `?office=` + `?index=` (numeric ids). Opening a shared URL restores that office and chart. Chart header has a **share icon** that exports a PNG of title + description + chart + eras + **selected-era detail / compare panel** (`exportOfficeChartImage`: site logo top-left with left-aligned watermark **לעוד מידע חפשו אתר מצב האומה** + blue `stateofthenation.co.il` slightly lower beside it, index circle icon top-right (**blue** for KPI/policy, **red** for alert — same as live chips, not grey) with the **office name on a line above both** the index name/description and the index circle, ~28px side / ~32–24px top–bottom padding with site-blue border (~4px) with thin white outer margin (~10px) composited after capture (SVG filters stripped; clone captured on-screen at near-zero opacity), locked SVG width from the live `viewBox` so taller mobile charts export without distortion, inlined paint + Heebo bold preload/reinforcement for compare text; SVG bar drop-shadows stripped for capture (html-to-image blanks on feDropShadow), minister photos; action controls and tooltips are excluded). Era selection is **lifted** in the detail panel and shared with the offscreen export `OfficeErasBar` (plus chart highlight bands) so the PNG mirrors the live compare picks. Capture always prefers an offscreen `.office-dashboard__chart-block--export` shell rendered at **desktop** proportions (`uiScale=1`, `tall=false`, fixed **960px** width / 960×400 viewBox + desktop eras sizing + side-by-side compare layout) so mobile shares match PC layout. Delivery uses shared `sharePngImage` (same as dream-government poster): **Android / Samsung / mobile** prefer the native Web Share sheet (skip unreliable image clipboard); **iOS / desktop** use Safari-safe `ClipboardItem(Promise)` clipboard write; fallback opens the image tab / `<a download>`. Mobile share `text` is the index description (when present), then `מאתר מצב האומה`, then the absolute chart deep link (`/government/dashboard?office=&index=`) — no office name / “מדדי משרדי הממשלה”.
- **Eras bar** (~68px desktop / ~58px mobile) just under the chart x-axis; chart + eras use the full `.container` content width. Segment left/width are absolute % of the same chart viewBox width as the SVG bars (shared Y-gutter scaled by `uiScale` + bar geometry). Empty left/right gutters (Y-axis pad / right pad) are **white** so only the colored era segments show as the bar. **Click selects up to 2 eras** for comparison (defaults to the **latest two eras longer than 6 months**, walking further back when a recent tenure is shorter; if none qualify, falls back to the latest two; export shell is read-only for selection so it cannot clear the live picks); swapping indexes in the same office **keeps** the chosen eras when they still overlap the chart; second click adds; clicking a selected era deselects it — including clearing the last one so none are selected; a third click while two are selected replaces the earlier pick). Every segment shares the compare-panel design language: a **5px party-color top accent**, soft **party→white gradient wash** at a **bold compare intensity for every era** (selected no longer brighter), **rounded bottom corners (~28px)**, dark name/party text, and photo borders matching the detail avatars. On **line** and **bar** charts, selected-era background bands are omitted when the series is party-colored (line stroke/area or bar fills). Chart era average lines/labels are not drawn (period averages stay in the compare panel only). **Hover / tap** still shows the minister tooltip (photo, name, party, full date range) above the bar; tap toggles it on touch. Year-only bar charts map each date through that year’s bar (Jan 1 → left edge, mid-year → center, Dec 31 → right edge); domain still clips Jan 1 first year → Dec 31 last year. Year-only **era averages** only include years where the minister served at least half the calendar year (short tenures fall back to the longest-overlap year), so a December start does not pull that annual total into the new era. National Security also pulls historical `ביטחון הפנים` / `משטרה` appointments. Short overlaps get a minimum segment width; if nothing overlaps the chart domain, falls back to the ministers' own timeline. Segments colored by **party name**; **photos ~48px desktop / ~40px mobile** (shown when wide enough in CSS px for a perfect circle); **name + party only when both the full minister name and full party name fit** beside the photo (canvas-measured); otherwise photo-only — no mid-name ellipsis. Photo-only and photo+name content are both **centered** in the segment (photo on the **right** of the name/party); within the text column the **name is right-aligned** and the **party name is left-aligned**. Under each minister-switch border, a compact `MM.YYYY` tick (drop labels closer than ~7%). LTR time axis (oldest left). **Below the bar:** compare panel — **older era on the left**, **newer on the right**; each half has minister photo/info on the **outer** edge (name as title with **single-line ellipsis** so a long name cannot grow the row and shift the delta badge; party as muted subtitle, then dates as **end – start** / `היום – start`) and **period average** (number above, ממוצע בתקופה below) toward the **middle**, with a **spread party-color top-down gradient** wash and **rounded bottom corners (44px desktop; square on mobile)** under a **5px** top accent; when two are selected, a centered circular badge (**3px** black border; hard offset shadow matching homepage hero buttons but centered downward `0 6px 0 #000814`; black copy with a much larger red/green delta number (scales via `--delta-chars` with a conservative bold-glyph factor so values like `96.5M` stay inside the circle without left-edge clip; number is `direction:ltr`) and lead/tail text (~0.88rem / ~0.76rem)) straddles both halves with **עלייה/ירידה של X בממוצע בין התקופות**. On mobile the compare stack is vertical (older above, newer below); the newer half’s party-color accent moves to a **bottom** border (**5px**) with a **bottom-up** wash gradient. Badge color follows indexes.higher_is_better: rise is green when higher is better, red when lower is better (and the reverse for a fall).
- Charts: Y-axis left gutter is sized from the longest tick label (not a fixed wide pad) and scaled softly by `uiScale` so the plot stays usable; on mobile the bottom gutter also grows with `uiScale` so x-axis labels sit below the bars instead of overlapping them. X-axis ticks stay `textAnchor=middle` under their bar/point; only when a long label (e.g. `DD.MM.YYYY`) would clip the SVG edge does the first/last tick switch to `start`/`end`. **Y domain:** all-non-negative series floor at **0** (bars sit on the baseline — no floating gap from padding below the data min); all-non-positive series ceiling at 0; mixed series pad both sides. Chart SVG is forced `dir=ltr` so Y labels with `textAnchor=end` stay in the left gutter under page RTL; hover/tap tooltip is anchored above the active bar/point and wraps with a max-width on narrow screens.
- Homepage: `SHOW_GOVERNMENT_DASHBOARD = true` in `App.tsx` mounts the live **hot indexes** carousel (`HotIndexesCarousel` / `HOT_INDEX_NAMES`) that loops five curated charts (office name + description title, share/מקור, chart + eras without compare) — see [HomePage.md](./HomePage.md). There is no separate static dashboard screenshot teaser on the homepage.
- **Eras bar** (`OfficeErasBar`): optional `showCompare={false}` hides the selected-era compare/detail panel while keeping the eras strip (used by the homepage carousel). Circular photos use `object-fit: cover`; a small `ERA_PHOTO_OBJECT_POSITION` map tweaks framing for specific ministers (e.g. נפתלי בנט `center 22%`) so heads are not clipped in the circle / tooltip / compare avatars.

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
