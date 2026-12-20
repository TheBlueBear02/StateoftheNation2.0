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
│  OfficeBlocks — minister portrait + office name         │
├─────────────────────────────────────────────────────────┤
│  OfficeTreemapBoard                                     │
│    Budget treemap (name + budget only, blue shades)     │
│    Detail panel under map: selected office + ministers  │
├─────────────────────────────────────────────────────────┤
│  SiteFooter                                             │
└─────────────────────────────────────────────────────────┘
```

## Files

| File | Role |
|------|------|
| `src/views/GovernmentPage.tsx` | Page shell |
| `src/components/government/government-home.css` | Page styles |
| `src/components/government/OfficeBlocks.tsx` | Office cards: minister portrait + office name |
| `src/components/government/OfficeTreemapBoard.tsx` | Budget treemap + detail panel |
| `src/lib/governmentOfficeBudget.ts` | Name matching, budget labels, treemap weights |
| `src/lib/fetchOfficeBudgetSnapshots.ts` | Loads latest תקציב index per KPI office |
| `src/hooks/useOfficeBudgets.ts` | Budget hook |
| Shared: `GovernmentStatsPanel`, `GovernmentLeadPanel`, `layoutSeatTreemap` |

## Office cards

`OfficeBlocks` lists every office in the selected government, including offices with no budget index. Each card is a light tile: the lead minister’s portrait (first minister by role, else first deputy; initials if there is no photo) in a white square, the office name, and the minister’s name. Desktop is 3 columns, tablet 2, phone 1. The grid starts with the first **9** offices. **הצג עוד** reveals the next 9. Once every office is shown, that button is replaced by **הצג פחות**, which returns the grid to the first 9 and scrolls back to the section title. Changing the government resets the grid to the first 9. Each card with an office id links to `/government/{officeId}` ([GovernmentOfficePage.md](./GovernmentOfficePage.md)). The budget treemap sits under the cards.

## Office board (Finviz-style heatmap)

- Ordered budget treemap via `layoutOfficeBudgetTreemap`. Block area follows the square root of the latest **תקציב** index (`net_executed` / ביצוע בפועל), so a smaller budget gets a smaller card while the smallest offices stay readable. Offices without that index are left off the board. On a wide board, reading order is budget order: largest at the top right, then top to bottom, then the next column to the left. A leftover column narrower than 72px is merged into the column on its right. Columns are then widened to at least 100px, with that width taken from the wider columns. On a narrow board under 560px, offices stack in one column from the largest budget at the top, and each card keeps a minimum height without becoming larger than the office above it.
- KPI תקציב rows use Open Budget `net_executed` / ביצוע בפועל. The newest executed year is **2025**. Government terms store separate `offices` rows, so `resolveOfficeBudget` matches by office id first, then by name. ביטחון פנים / ביטחון הפנים map onto ביטחון לאומי. Finance, education, transport, and national security stay on their older canonical office rows; the other current ministries keep the budget index on the government-38 office row.
- Map height grows with office count, and on a narrow board it grows with the office stack. Cards shorter than 72px or narrower than 108px use compact padding so the budget label stays inside the card. The minimum card width is 100px before the gutter inset.
- White gutters (`#fff`); blue palette shades by size rank, with the largest offices darkest and the smallest lightest.
- Each block: office name **centered**; the latest value sits bottom-left (`מיליארד ₪` / `מיליון ₪`). All block text is white. No avatars on the map (ministers only in the detail panel).
- Click selects an office. Detail panel below: real budget + year, plus full minister rows.
- Default selection: first office; resets when the government / office set changes.
- Transport תקציב is the full office total: ordinary section `0040` plus development section `0079` (2025 executed ≈ ₪41.5B). Child sections such as `004053` and `007951` are already inside those parents.
- Prime Minister’s Office is section `0004` minus diaspora, heritage, and settlement sections that have their own tiles. Housing adds development and grants; interior adds local authorities and the population authority; labor and welfare are summed; culture and sport are the culture sections under `0019`, while science uses `001940`. The liaison minister and **המדע והאמנויות** have no dedicated תקציב index, so they stay off the board.

## Stats / member card

Unchanged from prior redesign: legend party strip, clickable segments update the left portrait; mobile stacks card under stats.
