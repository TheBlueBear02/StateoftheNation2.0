# Chart mechanic C — implementation spec

Prototype: `index.html` (+ `styles.css`, `charts.js`, `data.js`). Screenshots: `shots-v2/`. Old A/B/D experiments: `old/`.
Decision (Amir): **C = a readable inline chart (touch/hover scrub + fixed readout + range toggle) plus an expand button that opens a popup with the same chart bigger and a data table.** Expand button and popup on desktop too. Time axis stays **left-to-right** (the chart container is `direction:ltr`, text stays RTL). Not applied to the Knesset seat arc.

## 1. Chart types, real sources and what C does for each
| Type | Real chart on the site | Prototype sample (all numbers real) |
|---|---|---|
| Bar | `IndexTrendChart` (chart_type `bar`; 32 indexes) | Murders in the Arab community 2012–2025 (Ministry of National Security) |
| Line | `IndexTrendChart` (chart_type `line`; 17 indexes) | Housing price index, monthly, 01.2010–06.2026 (Ministry of Finance) |
| Pie / donut | `IndexTrendChart` has a `pie` branch (last 8 points as slices) but **no index in the DB uses it today**; closest real part-to-whole: `BlocDistributionBar`, `PartyStackedColumnChart` | **Sample, labelled as such:** seats per party, weighted poll average at 28.10.2026 (`poll_aggregates`, method=weighted), parties under 2 seats grouped as "others" |
| Multi-series | `AggregateHistoryChart` (weighted average per party over time, party picker), `BlocTrendChart` | 5 biggest parties, `poll_aggregates` weighted, one point per 7 data days, 01.07–24.10.2026 |
| Polls | `PartyTrendChart` (seats per party per poll, publisher filter), `LastPollsBarChart` | Last 12 Channel 13 polls (not scenarios), 5 parties, `polls` + `poll_results` |

Shared inline layout (phone, ≤ 899px): title + office/subtitle + 44×44 expand button on one row → **readout row** (fixed height, prev/next 44×44 buttons) → chart (230px tall; 3 y-ticks; x-labels thinned by measured width, the latest always shown) → controls (range chips 44px, legend chips 44px) → source line (12px).
Desktop inline (≥ 900px): same structure, chart 300px, 6 y-ticks, readout items in one row.

Per type:
- **Bar** – no bar is selected until the reader points at one (changed 12.2026; it was the latest bar). Touch/drag/hover/arrow keys move the selection; selected bar = #4890fd, others #bcd3fb; value labels on all bars only when the bar is ≥ 44px wide (phone) or 34px (desktop), otherwise selected + none. Readout: value, unit, period, and % change vs previous period. Range: 5 / 10 / all years. Y axis starts at 0.
- **Line** – scrub shows a dashed vertical guide + dot; readout like bar (monthly period, % vs previous month). Range 5y / 10y / all (months). Y axis auto (not zero based); x-labels = Januaries, thinned.
- **Donut** – tap a slice **or** a legend row (rows are 44px, 2 columns on phones); selected slice is pulled out 7px, centre shows value + name, readout shows name, seats, % of 120. Prev/next buttons and arrow keys cycle slices. No range toggle. Never rely on colour alone: the legend rows and table carry names and numbers (see open issue on palette).
- **Multi-series** – scrub moves one vertical guide; the readout lists **all visible series** at that point in fixed order (name + value, 3 columns on phone, 5 on desktop; hidden series show "—"). Legend chips toggle series (`aria-pressed`, min 1 visible, y-domain re-fits). Range 4 / 8 weeks / all. A series with missing early values (e.g. a party that appeared later) draws from its first value; table shows "—".
- **Polls** – same as multi-series but x = polls (equal spacing, one dot per poll), readout header = date + pollster, range 5 / 8 / all polls. The pollster name is shown LTR as stored.

## 2. Popup
Opens from the expand button; same state object as the inline chart (selection, range, hidden series are shared and synced back on close). Contents: header (title, subtitle, 44×44 close) → readout → chart → controls → **data table** (caption = chart title; newest first for time series; the selected row is highlighted with `aria-current="true"` and kept in view; tapping a row selects that point).
| Context | Layout |
|---|---|
| Phone portrait (< 900px wide) | Full-screen sheet, content scrolls: readout, chart (clamp(300px, 46dvh, 440px)), controls, table. Optional hint line "אפשר גם לסובב את המכשיר לתצוגה רחבה" only on `(pointer:coarse) and (orientation:portrait)`, 12px, not a prompt. |
| Phone landscape (`orientation:landscape` and height ≤ 560px) | Full-screen, 48px slim header (title and subtitle on one line), **chart fills the full height on the right**, 300px side column (scrolls on its own) with readout, controls, table. No rotation is forced or requested. Measured at 844×390: chart 506×329. |
| Desktop / tablet (≥ 900px wide and height ≥ 561px) | Centered modal, **80vw** (max 1280px) × 84vh (max 860px), 1.5px ink border, page behind dimmed (rgba(20,23,28,.45)). Grid: chart + readout + controls in the main column, table in a 380px column (own scroll). Measured at 1440×900: 1152×756 (0.80). |
Close: close button, **Esc**, click on the backdrop (desktop). Do not close on a scrub/drag.
Redraw: the chart is plain SVG sized from its container (a `ResizeObserver` on the host), so rotating or resizing re-lays it out; font sizes are real pixels (no viewBox scaling) so text never goes below 11px.

## 3. Interaction details
- Touch: `touch-action: pan-y` on the chart host, so horizontal drag scrubs and vertical drag still scrolls the page. Use Pointer Events (`pointerdown` + capture, `pointermove`, `pointerup/cancel`). Mouse: hover selects without pressing.
- A touch selection stays after release and clears on a press elsewhere; a mouse selection clears when the pointer leaves the chart (changed 12.2026); the readout is fixed above the chart, so the finger never covers it.
- Prev/next buttons (44×44) in the readout allow precise stepping; chevrons are SVG (text chevrons get mirrored in RTL).
- Range change resets selection to the latest point of the new window.
- Chart numbers use tabular figures (`font-variant-numeric: tabular-nums`).

## 4. Accessibility
- Expand button: `<button aria-haspopup="dialog" aria-label="הרחב גרף: {title}">`, 44×44, visible focus ring (3px #4890fd).
- Popup: `role="dialog" aria-modal="true" aria-labelledby={title id}`; background app root gets `inert`; `body` scroll locked; initial focus on the close button; **focus trap** (Tab / Shift+Tab cycle over visible buttons and the focusable chart + table regions); Esc closes; focus returns to the expand button. Verified in Chromium: 25 Tab presses never left the dialog.
- Chart host: `tabindex=0 role="group"` + `aria-label` with instructions; ←/→ (and ↑/↓) move the selection, Home/End jump to first/last. Readout is `aria-live="polite" aria-atomic` (in production throttle updates to ~250ms while dragging, or only announce on key/button input, to avoid chatter).
- Legend toggles and range chips are real buttons with `aria-pressed`; donut legend rows are buttons too (the slices themselves are not the keyboard path).
- The data table is the accessible alternative to the SVG (`<table>`, `<caption>`, `th scope="col"`); the table container is focusable (`role="region"`) so it can be scrolled by keyboard.
- Respect `prefers-reduced-motion` (the prototype has no animation; keep the slice pull-out and any modal transition ≤ 150ms and disabled under reduced motion).
- Targets: every button/chip/legend row/table row on touch is ≥ 44px (measured by script); all text ≥ 11px (SVG axis 11px, body 12–14px).

## 5. Breakpoints
- ≤ 899px: stacked page layout, popup is full-screen. ≥ 900px: two-column grid of boxes, popup is the centered modal.
- Popup landscape rule is height-based (`max-height: 560px` + landscape) so phones in landscape get the compact layout and desktops/tablets with enough height keep the modal.
- Inline chart widths ≥ 560px switch to the wide margins (46px y gutter, 6 ticks, all bar labels at 34px+).

## 6. Existing repo components this would touch (names only, no changes made)
- `src/components/government/IndexTrendChart.tsx` (+ `IndexTrendChart.css`) — bar/line/pie; already has pointer handlers (`onPointPointerUp`), a tooltip (`role="tooltip"`) and layout helpers (`chartUiScaleForWidth`, `chartTallForWidth`, `getChartSeriesEdgeXs`); add the fixed readout, scrub, expand button and popup host here.
- `src/components/government/OfficeErasBar.tsx` (+ `.css`) — the minister-eras band shares the plot X geometry with IndexTrendChart; it must be rendered inside the popup too (not prototyped) and keep sharing the same x insets.
- `src/components/government/HotIndexesCarousel.tsx` (+ `.css`) — homepage host of IndexTrendChart + OfficeErasBar; carousel progress/autoplay must pause while the popup is open; it already has `exportOfficeChartImage` / `sharePngImage` (keep the share/export buttons reachable from the popup).
- `src/components/polls/AggregateHistoryChart.tsx` (multi-series; `usePollAggregates` hook), `PartyTrendChart.tsx` (polls; publisher filter + party picker), `BlocTrendChart.tsx`, `LastPollsBarChart.tsx`, `PartyStackedColumnChart.tsx`, `BlocDistributionBar.tsx` — currently hover-only (`onMouseEnter`/`onMouseMove`), so they need pointer/touch scrub + fixed readout; their existing party/publisher pickers move into the popup controls.
- `src/components/elections/SeatsTrend.tsx` — tiny sparkline on party pages; expand button optional.
- Data helpers reused: `src/lib/pollChartData.ts`, `src/lib/fetchPolls.ts`, `src/lib/fetchOfficeDashboard.ts` (`formatIndexValue`).
- New shared pieces suggested: `ChartFrame` (header + expand button + readout + controls), `ChartPopup` (dialog, focus trap, table slot), `ChartDataTable`, `useChartScrub` (pointer + keyboard selection hook).
- Not touched: `KnessetHemicycle.tsx` (seat arc, out of scope).

## 7. Data sources used in the prototype (read-only)
- Murders series and housing index: values copied from the site's index data (same numbers as the earlier prototype rounds).
- Polls: Supabase tables `poll_aggregates` (weighted, 16 sampled dates: every 7th distinct `as_of_date`, party ids 1, 3, 4, 9, 28), `polls` + `poll_results` (publisher = Channel 13, `is_scenario` false, last 12 by `fieldwork_end`), `election_parties` (names, colours as stored). Latest weighted snapshot: 28.10.2026.
- Nothing is invented or interpolated; "sample" only means the donut dataset was picked to demonstrate a chart type the site does not currently ship.

## 8. Verification (headless Chromium, script-checked)
- 390×844 touch, 844×390 touch, 1440×900: no console errors, no horizontal overflow (page and popup), no text under 11px, no button or touch table row under 44px, popup closes with the button and focus returns to the expand button, desktop Esc and backdrop click close, focus trap holds.

## 9. Open issues
1. **Party colours**: the site's palette has several near-identical blues (הליכוד #1f4e79, ישר #4169E1, ביחד #0066CC, ש"ס #000080) and two reds/pinks; on the donut and the 5 lines they are hard to tell apart. The readout, legend order and table carry the names, but a distinguishable categorical palette (or direct end-of-line labels on desktop) is recommended.
2. The donut has no real site chart yet; decide whether to ship a pie index type or only use it for the poll bloc/party split.
3. Many series (13 parties) in `AggregateHistoryChart`: the popup should keep the party picker; the readout in the prototype is built for ≤ 5 series.
4. Minister-eras band and "share/export image" inside the popup are not prototyped.
5. Very long single-series lines (e.g. 198 monthly points) are fine for scrub, but the table has 198 rows; consider yearly grouping or virtualised rows in production.
6. Screen-reader announcement frequency while dragging needs real-device testing (VoiceOver / TalkBack).
