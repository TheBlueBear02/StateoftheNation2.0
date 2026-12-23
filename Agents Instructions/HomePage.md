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

## Files

The pre-redesign homepage (`src/App.tsx`, the hot-indexes carousel and the project teasers) was removed; it is in git history.

| File | Role |
|------|------|
| `src/app/page.tsx` | Route, metadata, WebSite + FAQ JSON-LD; `revalidate = 300` and `prefetchHomePage()` so the HTML holds the data (see ProjectOverview → Data layer) |
| `src/app/layout.tsx` | RTL (`lang="he"` `dir="rtl"`), Heebo via `next/font`, root metadata, Vercel Analytics |
| `src/components/home/HomePage.tsx` | Page body: loads data through the hooks below and lays out the sections |
| `src/components/home/HomeHeader.tsx` | Navbar, Hebrew + Gregorian date, current term line |
| `src/components/home/HeroIndexChart.tsx`, `MinisterBand.tsx`, `homeIndexes.ts` | Hero story-line chart with the minister photo band |
| `src/components/home/IndexLedger.tsx` | Government index boxes (latest value, change, sparkline) |
| `src/components/home/HomeUpdates.tsx` | Latest updates card (desktop) / news strip (mobile) from `site_updates` |
| `src/components/home/FastFacts.tsx`, `CountUp.tsx` | Blue fast-facts band |
| `src/components/home/KnessetSeats.tsx` | 120-seat Knesset chart with all / coalition / opposition / party filters (also used on `/knesset`) |
| `src/components/home/GovernmentSection.tsx` | Government section: party legend, tallies, portraits |
| `src/components/home/CommitteesSection.tsx`, `CommitteeMeetings.tsx` | Knesset committees: image, meetings panel, chair cards |
| `src/components/home/QuoteSection.tsx`, `FaqSection.tsx` | Closing quote and Q&A (`src/lib/homeFaq.ts`) |
| `src/components/home/HomeSkeletons.tsx` | Loading skeletons for the chart and index boxes |
| `src/components/home/useMediaQuery.ts`, `useReveal.ts` | Small client hooks (minister genders now come with the ministers query) |
| `src/components/home/home.css` | Homepage shell tokens and section styles (shared by the redesigned pages) |
| `src/lib/homeKnesset.ts`, `homeGovernment.ts`, `hotOfficeIndexes.ts` | Pure data shaping for the sections above (unit-tested) |
| `src/components/SiteFooter.tsx` | Shared footer; legal links to `/about` and `/terms` |

## Verification

```bash
npm run check   # typecheck + lint + tests
npm run build
```
