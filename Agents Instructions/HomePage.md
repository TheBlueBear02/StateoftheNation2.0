# HomePage

> See [ProjectOverview.md](./ProjectOverview.md) for repo structure, tech stack, and shared conventions.

> **`/` on this branch** is the redesigned homepage: `src/app/page.tsx` renders `src/components/home/HomePage.tsx` (prototype r7). The numbered sections further down describe the previous teaser homepage and are not what `/` renders. The Knesset block on the redesigned page is documented in the next section.

Redesigned `/` order: navbar, hero, fast facts, government, quote, Knesset seats, committees, **שאלות ותשובות** (`#qa`), footer.

## Redesigned homepage — fast facts

`src/components/home/FastFacts.tsx` is the blue **עובדות בקצרה** band under the hero. One fact shows at a time; the previous and next facts sit faded above and below. From 641px up, the previous/next controls are a stacked pair of white circles on the inline-start side, with up/down arrows. From 641px to 1020px, each circle is sized so the pair, including the 4px gap, matches two lines of the fact text (`--fs` × 1.22 × 2). From 1021px up, each circle is **54px**, and the pair sits **8px** below the top of the current fact. The fact column starts after that circle width. At **640px and below**, those controls move to the bottom of the band as a horizontal pair of 48px circles with left/right arrows (previous on the physical left, next on the physical right). The fact text then uses the full content width.

## Redesigned homepage — hero chart

`src/components/home/HeroIndexChart.tsx` is the main chart in the hero. It auto-advances through the hot indexes every **4s**. Instagram-style story lines sit above the chart (`direction: ltr`); the active segment fills, then the next index loads.

A small pause/resume toggle sits on the **visual left** of those story lines. **השהה** holds the current slide and freezes the fill. **המשך** restarts auto-advance, including after the reader has scrubbed or stepped through the data (that interaction otherwise stops auto-advance). On desktop, hover, focus inside the chart, and the expand popup hold the fill; focusing the toggle itself does not, so resume actually starts playback. At **640px and below**, hover does not hold auto-advance, so the charts keep swapping while the pointer is over the chart. Focus, the popup, scrubbing, and the pause toggle still hold. `prefers-reduced-motion: reduce` disables auto-advance and hides the toggle. The loading skeleton reserves the same toggle space so the story lines do not jump.

## Redesigned homepage — government

`src/components/home/GovernmentSection.tsx` uses the same party strip and member portrait as `/government`:

- `GovernmentStatsPanel` with `partyLabels="legend"` — proportional color bar; wrapping `■ name count` chips underneath (no colliding in-column labels).
- Strip segments expand on hover and update the portrait on click (`activePersonId` / `onSelectMember`).
- Portrait **auto-rotates every 3s** through `summary.members` (pauses under `prefers-reduced-motion`; a click jumps to that member and restarts the timer).
- Layout (desktop, RTL): party strip on the right with the CTA on its left; tallies under the strip; member card under the CTA. Card (photo **and** caption) is absolutely filled to the tallies row so it starts on the stats top rule and ends on the bottom rule with no overflow. Mobile stacks strip → tallies → centered square card (CTA hidden; title link remains).

## Redesigned homepage — quote

`src/components/home/QuoteSection.tsx`, between the government and Knesset sections. Static: the quote, author and role are in the `QUOTE` constant. Large quote on the right, the podium bear on the left, standing on the Knesset section's top rule; at 640px and below the bear goes under the quote. The image is `public/home/podium-bear.webp`, a cropped, compressed copy of `public/homepage podium bear no-bg.png`.

## Redesigned homepage — Q&A

`src/components/home/FaqSection.tsx` sits at the bottom of `/`, after the committees section and before the footer. The section id is `qa`. Copy lives in `src/lib/homeFaq.ts` (`HOME_FAQS`): what the site is, what it shows, sources, no political line, who built it (with a link to `/about`), funding, and how to report a wrong figure. The first four answers use the author's homepage wording; the last three stay as the shorter About/Terms lines. FAQ JSON-LD uses the same answer text and appends each answer's link label.

Each question is a native `<details>` / `<summary>` accordion. Every question starts closed. Opening a question closes any other open one. Clicking the open question closes it, so every question can be closed. The questions list keeps the height of the tallest single-open state, so the section height does not jump when a question opens or closes. The title sits above the questions. An ink rule runs only above the questions column. From 1021px the questions sit on the right in a slightly narrower column and the podium bear (`/home/podium-bear.webp`) sits on the left, a bit larger and slightly lower than the rule. Below that they stack: title, rule, questions, then the bear. There is no subtitle. The homepage `WebSite` JSON-LD is joined by a `FAQPage` block built from the same answers.

The redesigned navbar (`HomeHeader`, also used on `/government`) includes **שאלות ותשובות**, linking to `/#qa`. On `/` the click scrolls to the section; from another page it opens the homepage at that hash. Arrival with `#qa` re-scrolls briefly while the sections above finish loading.

## Redesigned homepage — scroll reveals

Each block animates once, the first time it scrolls into view. `useReveal` (`src/components/home/useReveal.ts`) is a ref that sets `data-rv="wait"`, then `"in"`; the animations are in the "scroll reveals" block of `home.css`. `CountUp.tsx` counts the government numbers up. With `prefers-reduced-motion`, or without JS, nothing is hidden or animated. Use `translate` / `scale` in new reveals rather than `transform`, and a `backwards` fill, so a block's own styles still apply afterwards.

## Redesigned homepage — Knesset seats

`src/components/home/KnessetSeats.tsx`, fed by `buildSeatParties` in `src/lib/homeKnesset.ts`.

Members come from `useKnessetMembers` for the active Knesset. Each faction's fill is the same color the arc already uses (`knesset_factions.color`, via `resolveFactionColor`). Coalition membership is `knesset_factions.is_coalition` when any faction has it set; otherwise it is derived from the active government's ministers' factions. With neither, the bloc tabs are hidden.

The section is a two-column grid from 1021px up (title, tabs and treemap on the right; the 120-seat arc on the left). Below that it stacks: title, arc, tabs, treemap.

### Treemap

`layoutSeatTreemap` is a squarified treemap, mirrored so the largest faction is the top-right block. Area is that faction's seats out of the total (120 when the Knesset is full). Input order breaks seat ties, which keeps coalition factions ahead of an equal opposition faction because `buildSeatParties` sorts that way.

- Square corners, 2px white gaps (`SEAT_TREEMAP_GAP`), no border, no shadow. The map's own background is white, so the gap stays white over the section decoration.
- Height is **300px** on one column (including 390px) and **260px** from 1021px up, at the full width of the legend column.
- Heebo, same as the page. Each block shows the party name and the seat count. `seatTreemapLabel` returns `stack` (name over count), `row` (one line), or `count` (number only) from the block size, so text does not spill out. The full name is always the button's `aria-label` and `title`.
- Ink is white or `#14171c`, from `seatTreemapInk`, whichever clears WCAG AA (4.5:1) on that fill. `hsl()` fallbacks from `resolveFactionColor` are parsed too.

### Filters

The הכל / קואליציה / אופוזיציה tabs are unchanged. Under קואליציה or אופוזיציה, the other side's blocks stay in place, turn `#eef0f3`, and use muted ink `#4a4f58` (still AA on that gray). The arc dims the same seats.

Clicking a block toggles that faction. The other blocks go gray, the arc highlights that faction's seats, and the bloc tab selection clears the same way the old chips did. Clicking again clears the party filter. Every block is a `<button>` (Tab, Enter, Space) with a two-tone focus ring.

Empty or still-loading data keeps the gray 120-dot arc and an empty map of the same height.

Homepage for **מצב האומה** (State of the Nation). RTL Hebrew layout with project teasers for elections, polls, government dashboard, Knesset committees, government structure, and Knesset.

## Page Structure

```
┌─────────────────────────────────────────────────────────┐
│  Header (white, full-bleed)                             │
│    └─ .container — logo RTL start + date/context block  │
├─────────────────────────────────────────────────────────┤
│  Hero (blue, full-bleed)                                │
│    └─ .container — 2-col grid: text | bear            │
├─────────────────────────────────────────────────────────┤
│  News strip (black, full-bleed) — edge-to-edge ticker   │
├─────────────────────────────────────────────────────────┤
│  Hot indexes carousel (white, full-bleed)               │
│    └─ .container — rounded white box + story progress   │
├─────────────────────────────────────────────────────────┤
│  Project: ועדות הכנסת (white, full-bleed)              │
│    └─ .container — tag + title | media                  │
├─────────────────────────────────────────────────────────┤
│  Project: ממשלת החלומות (white, full-bleed)            │
│    └─ .container — tag + title | media                  │
├─────────────────────────────────────────────────────────┤
│  Project: סקרי מנדטים (white, full-bleed)              │
│    └─ .container — tag + title | media                  │
├─────────────────────────────────────────────────────────┤
│  Project: משחק הרשימות (white, full-bleed)             │
│    └─ .container — tag + title | media                  │
├─────────────────────────────────────────────────────────┤
│  Project: הממשלה + הכנסת (#fafafa) — white side-by-side cards │
│    └─ .container — image above text for each            │
├─────────────────────────────────────────────────────────┤
│  Footer (blue, full-bleed) — logo + social + legal links + copyright│
│    └─ .container — 3-column grid (end column: אודות / תנאי שימוש) │
└─────────────────────────────────────────────────────────┘
```

## Files

| File | Role |
|------|------|
| `src/app/page.tsx` | Homepage route + metadata |
| `src/app/layout.tsx` | RTL (`lang="he"` `dir="rtl"`), Heebo via `next/font`, root metadata, Vercel Analytics |
| `src/App.tsx` | Homepage body — section markup and static content arrays |
| `src/hooks/useSiteUpdates.ts` | Loads generated `site_updates` rows for the news strip (no static defaults) |
| `src/hooks/useLatestPollDate.ts` | Loads newest regular-poll `fieldwork_end` for the polls teaser meta line |
| `src/components/SiteHeader.tsx` | Shared header; hidden on homepage mobile (≤900px) |
| `src/components/SiteFooter.tsx` | Shared footer (primary blue); legal links to `/about` and `/terms` only |
| `src/components/SiteLayout.tsx` | Wraps header, page content, and footer on all routes |
| `src/components/elections/DreamGovernmentPromo.tsx` | Dream-government teaser linking to `/elections/dream-government` |
| `src/components/government/HotIndexesCarousel.tsx` | Live “hot indexes” Instagram-style chart carousel |
| `src/components/government/HotIndexesCarousel.css` | Carousel box, progress bars, arrows, swipe shell |
| `src/lib/hotOfficeIndexes.ts` | Curated hot-index name list + picker / fallback |
| `public/dream-government-homepage.png` | Dream-government project section screenshot |
| `public/committees-home-page.png` | Knesset committees project section screenshot |
| `public/government-building-homepage.svg` | Government structure teaser — civic building illustration |
| `public/knesset-building-homepage.svg` | Knesset teaser — Knesset building illustration |
| `src/App.css` | `.container` primitive and section-specific styles |
| `src/index.css` | Global reset, CSS variables |
| `public/header-logo 3.svg` | Header logo (desktop / non-home) |
| `public/while-logo-nobg.svg` | White logo used as homepage hero title |
| `public/white logo.svg` | White footer logo |
| `public/hero-bear-image2.png` | Desktop hero bear illustration (static; replaces former Supabase video) |
| `public/hero-bear-image.svg` | Legacy hero poster (unused while static PNG is active) |

## Layout primitive: `.container`

All section content (except the news ticker) lives inside a shared centered container:

```css
.container {
  width: 100%;
  max-width: var(--container-max);
  margin-inline: auto;
  padding-inline: var(--container-pad);
}
```

- **Full-bleed backgrounds** on sections (`hero`, `site-header`, `project-section`) span the viewport.
- **Centered content** via `margin-inline: auto` guarantees the container is exactly centered.
- **Fluid side padding** via `clamp()` scales gutters with viewport width.

Applied on: `site-header__inner`, `hero__inner`, `project-section` content shell, `site-footer__inner`.

## Design tokens

| Token | Value | Purpose |
|-------|-------|---------|
| `--container-max` | `1120px` | Max width of centered content shell |
| `--container-pad` | `clamp(20px, 6vw, 80px)` | Fluid horizontal inset on both sides |
| `--hero-text-max` | `640px` | Inner cap for hero title/subtitle/buttons |

## Sections

### 1. Header (`site-header`)

- White full-bleed background with bottom border (desktop and non-home routes).
- Inner wrapper (`site-header__inner container`): logo at RTL start (top-right), metadata block at the opposite side.
- Logo path: `/header-logo%203.svg` (URL-encoded space in filename).
- Date block: client-side `Intl.DateTimeFormat` using `Asia/Jerusalem`; Gregorian label is `DD.MM.YYYY`, Hebrew label uses `he-IL-u-ca-hebrew` civil-day behavior and formats day/year as Hebrew numerals (for example `י״ח בתמוז תשפ״ו`).
- Context line below the date is loaded in the browser from the active rows: `ממשלת ישראל ה{government_number}` where `governments.is_active`, and `הכנסת ה{knesset_number}` where `knessets.is_active` (`useCurrentTermLabel` / `formatCurrentTermLabel`). The line is omitted until that fetch returns, so a static prerender cannot freeze a term number into the HTML. The knesset sync sets `governments.is_active` from the current OData `GovernmentNum` and inserts a row when a new number appears, so the government half of the label follows that row. A caretaker government keeps its existing number until OData publishes a new one.
- **Homepage mobile (≤900px):** `site-header--home` is hidden so the blue hero is the first surface; brand is carried by the larger hero title logo.

### 2. Hero (`hero`)

- Blue background (`#3083F0`).
- Taller section: `min-height: clamp(460px, 64vh, 600px)` with `48px` vertical padding.
- `.hero__inner.container`: balanced `1fr 1fr` grid. DOM order is content first, visual second — in RTL this places text on the right and bear on the left.
- Text column: `align-items: flex-start` (RTL right-aligned), capped at `--hero-text-max`, `justify-self: end` (faces toward center), nudged up with `translateY(-20px)` (bear column stays put). Column `gap: 16px` between title logo, subtitle, and nav; buttons add `12px` top margin so spacing below the subtitle stays unchanged.
- Bear column: `justify-content: flex-start` (faces toward center).
- **Visual (desktop):** static `<img>` from `/hero-bear-image2.png` (served from the app, not Supabase Storage — avoids Cached Egress). Sized with `width: min(100%, 400px)` and `object-fit: contain` on a hero-blue background. Still hidden on mobile via `.hero__visual` (`display: none` at ≤900px).
- **Title:** `/while-logo-nobg.svg` inside the `h1` (desktop and mobile) — brand mark replaces the text headline; `alt="מצב האומה"`.
- **Subtitle:** הבית של המידע הפוליטי בישראל
- **Nav buttons** (`HERO_BUTTONS` in `App.tsx`): 2×2 grid; each `.hero__button` is `min-height: 56px`, `padding: 12px 24px`, `font-size: 1.125rem`, `border-radius: 14px`. Text column capped at `--hero-text-max` (640px) so buttons read wider.

| Label | Destination |
|-------|--------|
| בחירות 2026 | `/elections` (route) |
| סקרי מנדטים | `/elections/polls` (route) |
| ממשלת החלומות | `/elections/dream-government` (route) |
| מדדי הממשלה | `/government/dashboard` (route) |

**בחירות 2026** links to the live Elections page, **סקרי מנדטים** links to weighted poll averages, **ממשלת החלומות** links to the dream-government builder, and **מדדי הממשלה** links to the office KPI dashboard.

### 3. News strip (`news-strip`)

- Black background, white text, blue dot separators.
- Full-bleed edge-to-edge (no `.container`) — intentional marquee effect.
- Headlines from `site_updates` via `useSiteUpdates` only (written by pipeline finish hooks in `emit_site_updates.py`). No static default / filler headlines. Each item is a `Link` to its `href` (e.g. `/elections/polls`, `/knesset`, `/knesset/committees`).
- Each item shows a Jerusalem local stamp before the headline: `HH:mm | …` for updates from today, otherwise `D.M | …` with no time (e.g. `15:00 | כותרת` / `30.7 | כותרת`).
- Feed: up to **10** latest DB rows (`occurred_at` desc). On query failure, missing Supabase config, or an empty table, the strip is **hidden** (not padded with placeholders).
- The track renders `newsItems` twice for a seamless CSS marquee loop — that is intentional duplication for animation, not a second fetch.
- Dot separators (`.news-strip__item::after`) use equal `margin-inline: 24px` on both sides so each dot sits centered in the gap between two headlines.
- CSS marquee animation (`ticker` keyframes, **55s** per loop); disabled when `prefers-reduced-motion: reduce`.

### 4. Hot indexes carousel (`#hot-indexes`)

- Controlled by `SHOW_GOVERNMENT_DASHBOARD = true` in `App.tsx`.
- First content section after the hero / news strip (above Dream Government and the other project teasers).
- White rounded card (`border-radius: 28px` / `24px` mobile) with soft drop shadow inside `.container`. Chart uses `compact` mode (`CHART_HEIGHT_COMPACT` = 280) so the box stays shorter than the full dashboard.
- **Story progress:** 5 grey segments centered on top (Instagram-style). The active segment fills over **4s**, then the carousel advances and loops forever. `prefers-reduced-motion: reduce` disables auto-advance (progress stays partial).
- **Slides:** curated picks in `HOT_INDEX_PICKS` (`src/lib/hotOfficeIndexes.ts`) — exact `indexes.name` or numeric `indexes.id` (id **11** for Education **תקציב**, since that name is shared). Current picks: רצח בחברה הערבית · הרוגים בתאונות דרכים · החוב הממשלתי · תקציב (id 11). Missing picks fall back to alert → KPI indexes so the strip still fills to 5.
- Each slide shows the **office name** above the index **description** (`indexes.info`, fallback to `name`) — same hierarchy as the share PNG — plus dashboard-style **share** and **מקור** actions, the live `IndexTrendChart` (bar fills use that office’s `ministerHistory` party colors, including split yearly bars), and `OfficeErasBar` with **`showCompare={false}`** (eras strip only — no compare panel). Title/office copy is forced **RTL right-aligned** (higher-specificity rules beat leftover `.office-dashboard__chart-header` flex styles if that page’s CSS was loaded earlier in the session).
- Clicking anywhere on the card opens `/government/dashboard?office=&index=` for the active slide (title underlines on card hover). Share, מקור, and the side arrows keep their own actions; horizontal swipes change slides without navigating.
- Side arrows (‹ / ›) step slides; on touch, horizontal swipe left = next / right = previous.
- Below the carousel card: text link **לצפייה בכל מדדי משרדי הממשלה כנסו >>** → `/government/dashboard` (`.hot-indexes__cta`, same bold blue underline-on-hover style as elections page text links).
- Data: same `useOfficeDashboard` / Supabase path as `/government/dashboard`. Section hides on fetch error / empty; shows a skeleton while loading.
- Share reuses `exportOfficeChartImage` + `sharePngImage` (capture node uses dashboard chart-header classnames so the PNG decorator still finds the title).

### 5. Knesset committees project (`#knesset-committees`)

- White section directly under the hot-indexes / government dashboard carousel.
- News-block layout: title **ועדות הכנסת: צפו בדיונים ובנוכחות סביב שולחן הוועדה** + category tag **הכנסת**.
- Whole section is a link (`.project-section__link`) to `/knesset/committees`.
- Media (`.project-section__media`): screenshot from `public/committees-home-page.png` (1099×771).

### 6. Dream government project (`#dream-government`)

- Rendered by `src/components/elections/DreamGovernmentPromo.tsx` (also used on `/elections`).
- Project teaser below the committees section (white).
- News-block layout: title **ממשלת החלומות: בחרו שר לכל משרד מבין המועמדים לכנסת** + category tag **בחירות 2026**.
- Whole section is a link to `/elections/dream-government`.
- Media (`.project-section__media`): landscape collage from `public/dream-government-homepage.png` (same full-width media column as the other project teasers).

### 7. Mandate polls project (`#mandate-polls`)

- White section below Dream Government.
- News-block layout: title **סקר הסקרים: סקרי המנדטים של כל הערוצים במקום אחד** + category tag **בחירות 2026** + meta line **עודכן לאחרונה {D.M.YYYY}** from the newest non-scenario poll’s `fieldwork_end` (`useLatestPollDate` / `fetchLatestPollFieldworkEnd`). Meta is omitted while loading or if the query fails/empty.
- Whole section is a link (`.project-section__link`) to `/elections/polls`.
- Media (`.project-section__media`): screenshot from `public/polls-page-homepage.png`.

### 8. Lists game project (`#lists-game`)

- Rendered by shared `src/components/elections/ListsGamePromo.tsx` (also used at the bottom of `/elections/[partyId]`).
- White section (no `alt` prop) below polls.
- News-block layout: title **משחק הרשימות: שחקו וגלו איזו רשימה הכי מתאימה לכם** + category tag **בחירות 2026** below it (no description / meta line).
- Whole section is a link (`.project-section__link`) to `/elections/lists`.
- Media (`.project-section__media`): screenshot from `public/election-game-homepage.png`.

### 9. Government + Knesset pair (`#institutions`)

- One `#fafafa` section (`.project-section--alt`) with two **white** side-by-side cards (`.institutions-pair__card`).
- Each card stacks **image above text** (title + category tag); images are flush to the card edges (no image padding); text keeps side/bottom padding and stays RTL **right-aligned**.
- RTL DOM order: **הממשלה** (`/government`, title **ממשלת ישראל: הרכב ממשלת ישראל כיום ובעבר**) first (visual right), **הכנסת** (`/knesset`, title **כנסת ישראל: הרכב הכנסת כיום ולאורך ההיסטוריה**) second (visual left).
- Media: `government-building-homepage.svg` and `knesset-building-homepage.svg` (blue drawing style; no flags).
- Stays **two columns on mobile** as well (tighter gap/padding and slightly smaller titles).
- Hover/focus: title underline only (no grey background change on the white cards).

### 10. Footer (`site-footer`)

- Blue background (`--color-blue: #4890FD`), white text.
- Full-bleed; inner wrapper (`site-footer__inner container`) uses a 3-column grid: white logo brand (RTL start), centered social links, end column with legal links + copyright (RTL end).
- Footer logo path: `/white%20logo.svg` (URL-encoded space in filename).
- Legal links (`FOOTER_LINKS` in `SiteFooter.tsx`): **אודות** → `/about`, **תנאי שימוש** → `/terms` — footer only (see [LegalPages.md](./LegalPages.md)).
- Social nav (`site-footer__social`): icon links to X, Instagram, and Facebook — icons from `public/icons.svg` (`x-icon`, `instagram-icon`, `facebook-icon`), opened in a new tab.
- URLs are defined in `SOCIAL_LINKS` at the top of `SiteFooter.tsx`.
- Rendered via `SiteLayout` on every page (homepage and Knesset).

## RTL & Typography

- `dir="rtl"` on `.site` via `SiteLayout` and on `<html>` in `src/app/layout.tsx`.
- Font: **Heebo** via `next/font` in `src/app/layout.tsx` (not a Google CSS `@import`).
- Grid columns flow right-to-left; first DOM child lands in the right column.

## State Management

- Homepage project teasers remain static in `App.tsx`.
- News strip loads generated rows from `site_updates` only (`src/hooks/useSiteUpdates.ts`); empty/error → strip hidden. See [PiplinesPage.md](./PiplinesPage.md) for the mandatory pipeline finish-hook.
- Hot indexes carousel (`#hot-indexes`) loads live office dashboard data via `useOfficeDashboard` / `pickHotOfficeIndexes` (curated `HOT_INDEX_PICKS` by name or id). The live dashboard still loads from Supabase on `/government/dashboard`.
- The **בחירות 2026** hero CTA routes to the `/elections` module documented in `Agents Instructions/ElectionsPage.md`.
- Knesset page uses `useKnessetMembers` hook with Supabase (see `Agents Instructions/KnessetPage.md`).

## Routing

- Next.js App Router + `next/link` (`href`), not `react-router-dom`
- `/` → homepage (`src/app/page.tsx` → `App.tsx`)
- `/elections` → Elections 2026 party index
- `/elections/[partyId]` → Elections 2026 party detail page
- `/elections/polls` → Mandate poll averages
- `/elections/lists` → Lists matching game
- `/elections/dream-government` → Dream government builder
- `/government` → Government structure page
- `/government/dashboard` → Office KPI / policy dashboard
- `/knesset` → Knesset hemicycle page
- `/knesset/committees` → Knesset committees page (homepage teaser `#knesset-committees`)
- `/about` → About (footer link only)
- `/terms` → Terms of use (footer link only)

## Responsive Behavior

- **≤900px:** Homepage header is hidden. Hero collapses to a single centered column — bear video is hidden (`display: none` on `.hero__visual`); title logo is enlarged (`clamp(300px, 82vw, 480px)`), and subtitle/button grid are centered. Content capped at `--hero-text-max`. Single-project teasers (committees, dream, polls, lists) switch to **image above / text below** (`column-reverse` on `.project-section__inner`); desktop stays the side-by-side grid. The government + Knesset pair stays **two columns**. Container padding remains fluid via `clamp()`.
- **≤480px:** Hero buttons become single column; header height, logo, and date text scale down (non-home / desktop-style header).

## Future Work

- (none for the government / Knesset homepage teasers — custom building SVGs)

## Verification

```bash
npm run lint
npm run build
```
