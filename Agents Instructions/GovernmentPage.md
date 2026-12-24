# GovernmentPage

> See [ProjectOverview.md](./ProjectOverview.md) for repo structure, tech stack, and data model.

Government structure page for a selected government term. The route uses the **redesigned homepage shell** (`.hm` layout, `HomeHeader`, `SiteFooter`, `home.css` tokens) — not `SiteLayout` / `SiteHeader`. `HomeHeader` includes **שאלות ותשובות**, which opens `/#qa` on the homepage.

Route: `/government`

## Page Structure

```
┌─────────────────────────────────────────────────────────┐
│  hm-topbar + HomeHeader                                 │
├─────────────────────────────────────────────────────────┤
│  Title picker + תקופת כהונה                             │
│  Stats (legend strip) + member portrait                 │
├─────────────────────────────────────────────────────────┤
│  OfficeBlocks — lead portrait, office, people + roles   │
├─────────────────────────────────────────────────────────┤
│  OfficeTreemapBoard                                     │
│    Budget treemap (name + budget only, blue shades)     │
│    Click opens /government/{officeId}                   │
├─────────────────────────────────────────────────────────┤
│  GovernmentHistoryChart                                 │
│    One index at a time: offices, people, or women %     │
├─────────────────────────────────────────────────────────┤
│  SiteFooter                                             │
└─────────────────────────────────────────────────────────┘
```

## Files

| File | Role |
|------|------|
| `src/views/GovernmentPage.tsx` | Page shell |
| `src/components/government/government-home.css` | Page styles |
| `src/components/government/OfficeBlocks.tsx` | Office cards: lead minister portrait, office name, up to 2 ministers/deputies with roles |
| `src/components/government/OfficeTreemapBoard.tsx` | Budget treemap; a block opens that office page |
| `src/components/government/GovernmentHistoryChart.tsx` | Cross-government chart with buttons for one index at a time |
| `src/components/government/GovernmentHistoryPlot.tsx` | The three indexes, passed to the shared line plot |
| `src/components/charts/ChartActions.tsx` | The source / share / expand buttons shared by every chart on the homepage, Knesset, government and office pages. Share is a visual only for now |
| `src/components/government/HistoryLinePlot.tsx` | Line plot with couple-year labels and an always-labeled newest value |
| `src/lib/governmentHistory.ts` | End-of-term figures for every government |
| `src/lib/governmentSnapshot.ts` | Shared end-of-term appointment snapshot |
| `src/hooks/useGovernmentHistory.ts` | Loads appointments and genders for the history chart |
| `src/lib/governmentOfficeBudget.ts` | Name matching, budget labels, treemap weights |
| `src/lib/fetchOfficeBudgetSnapshots.ts` | Loads latest תקציב index per KPI office |
| `src/hooks/useOfficeBudgets.ts` | Budget hook |
| Shared: `GovernmentStatsPanel`, `GovernmentLeadPanel`, `layoutSeatTreemap` |

## Office cards

`OfficeBlocks` lists every office in the selected government, including offices with no budget index. Each card is a light tile: the lead minister’s portrait (first minister by role, else first deputy; initials if there is no photo) in a tall 3:4 white tile, the office name, and up to **2** of its ministers and deputy ministers with their role (the office page lists everyone). The office’s own minister is always first and gives the card its portrait; extra ministers (שר נוסף, שר במשרד, בלי תיק, ממלא מקום) follow, then deputies. Cards are ordered by how many ministers and deputies the office has, most first; ties keep the default office order. Desktop is 3 columns, tablet 2, phone 1. The grid starts with the first **9** offices, or **6** on phones (640px and under). **הצג עוד** reveals the next 9 (6 on phones). Once every office is shown, that button is replaced by **הצג פחות**, which returns the grid to the first page and scrolls back to the section title. Changing the government resets the grid to the first page. Each card with an office id links to `/government/{officeId}` ([GovernmentOfficePage.md](./GovernmentOfficePage.md)). The budget treemap sits under the cards.

## Office board (Finviz-style heatmap)

- Ordered budget treemap via `layoutOfficeBudgetTreemap`. Block area follows the square root of the office’s **תקציב** (`net_executed` / ביצוע בפועל) for the selected government, so a smaller budget gets a smaller card while the smallest offices stay readable. Offices without that index are left off the board. On a wide board, reading order is budget order: largest at the top right, then top to bottom, then the next column to the left. A leftover column narrower than 72px is merged into the column on its right. Columns are then widened to at least 100px, with that width taken from the wider columns. On a narrow board under 560px, offices stack in one column from the largest budget at the top, and each card keeps a minimum height without becoming larger than the office above it.
- The board follows the government picked at the top and shows one budget year for all offices, named in the title (תקציב משרדי הממשלה בשנת {year}). `budgetYearForTerm` picks the latest year inside the term, counting the start and end years. A government newer than the data (government 38, from 10.12.2026) gets the newest year on record. Data covers 2009–2025; a government that ended before 2009 gets a message instead of the map (`hm-gov-of__none`). Offices with no budget in the chosen year stay off the board.
- Earlier ministry names map to today’s budget series through `RENAMED_OFFICES`, only when the scope is the same. Standalone welfare or labor, aliyah without diaspora, and the old industry-trade-employment ministry stay off the board.
- KPI תקציב rows use Open Budget `net_executed` / ביצוע בפועל. The newest executed year is **2025**. Government terms store separate `offices` rows, so `resolveOfficeBudget` matches by office id first, then by name. ביטחון פנים / ביטחון הפנים map onto ביטחון לאומי. Finance, education, transport, and national security stay on their older canonical office rows; the other current ministries keep the budget index on the government-38 office row.
- Map height grows with office count, and on a narrow board it grows with the office stack. Cards shorter than 72px or narrower than 108px use compact padding so the budget label stays inside the card. The minimum card width is 100px before the gutter inset.
- White gutters (`#fff`); blue palette shades by size rank, with the largest offices darkest and the smallest lightest.
- Each block: office name **centered**; the value sits bottom-left (`מיליארד ₪` / `מיליון ₪`). All block text is white. No avatars on the map.
- Click opens `/government/{officeId}` ([GovernmentOfficePage.md](./GovernmentOfficePage.md)). A block with no office id stays on the board without a link.
- On the stacked board (under 560px) only the **6** largest budgets show at first. **הצג עוד** adds 6 at a time, then **הצג פחות** returns to 6 and scrolls back to the title. Changing the government resets it to 6.
- Transport תקציב is the full office total: ordinary section `0040` plus development section `0079` (2025 executed ≈ ₪41.5B). Child sections such as `004053` and `007951` are already inside those parents.
- Prime Minister’s Office is section `0004` minus diaspora, heritage, and settlement sections that have their own tiles. Housing adds development and grants; interior adds local authorities and the population authority; labor and welfare are summed; culture and sport are the culture sections under `0019`, while science uses `001940`. The liaison minister and **המדע והאמנויות** have no dedicated תקציב index, so they stay off the board.

## Stats / member card

Unchanged from prior redesign: legend party strip, clickable segments update the left portrait; mobile stacks card under stats.

## Chart highlight

No shared chart (homepage hero, government history, office budget) highlights a point until the reader points at one. `useChartScrub` owns this: `selected` is null at rest, hovering, touching, an arrow key or a table row sets it, and it clears when the mouse leaves, focus leaves, or the reader presses anywhere else. A touch selection stays after the finger lifts.

## History chart

Under the budget board, `GovernmentHistoryChart` compares every government in the picker, oldest on the left. Each point is the same end-of-term snapshot as the page above: unique offices, each minister or deputy minister once, and the integer share of women among those people. A government whose stored `end_date` runs past the next government's start (government 21 is stored through 2019) is read on the day before that next government began, both here and on the selected-government figures.

The section title is **נתוני הממשלות לאורך השנים (בסיום כהונתן)**. There is no subtitle under it. On a narrow phone the parenthetical stays together, so the title wraps before it. The chart draws one index at a time. A segmented toggle, the same control as the Knesset bloc filter, chooses **מספר משרדים**, **מספר שרים וסגני שרים**, or **אחוז נשים בממשלה**. The default is offices. The source, share and expand buttons sit beside the section title, at the left edge of the page, and drop under the title on a phone. The budget board has the same row without expand. The share button is display only and does nothing yet. The history source is the Knesset's public data page, and the budget board's is Budget Key. The caption that named the chosen index under the toggle is not shown. The toggle and the inline chart share the same width and sit in the center of the page: at most 920px from 900px up, with a 420px plot, and at most 760px below that. The same index buttons stay in the expanded chart, with the range chips. The y-axis refits to the chosen index, and women values are marked with `%`.

The x-axis and the value labels on the line appear every couple of years: the first government whose start year is at least two years after the previous label, plus the first and last government. Those year labels stay the same while the marker moves. A year label that would overlap its neighbour moves to a lower row under the axis. Desktop uses two rows, and a phone uses three. A year is left off only when every row is taken. The newest government's value label is always shown, on every index and while the marker is elsewhere. Any other couple-year value label is dropped when it would cover the newest value, the marker value, or another couple-year value. The government number of a selected point is given only in the expanded chart's table, where its row is highlighted. At every width, the black marker dot, its vertical line, and the marker value appear only while a point is selected (see **Chart highlight** below). Scrubbing the chart moves the marker and does not change the government open at the top of the page. Expand opens the shared chart popup, with a table of all three indexes and range chips for the last 10 governments, the last 20, or all of them.
