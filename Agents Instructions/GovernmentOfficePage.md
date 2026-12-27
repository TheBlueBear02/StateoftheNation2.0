# GovernmentOfficePage

> See [ProjectOverview.md](./ProjectOverview.md) for repo structure and [GovernmentPage.md](./GovernmentPage.md) for the office cards and budget board that link here.

One ministry in the government that appointed people to that `offices` row. Each office id belongs to a single government. The route uses the same shell as `/government` (`.hm`, `HomeHeader`, `SiteFooter`).

Route: `/government/[officeId]`

`/government/dashboard` stays a separate static route and is not captured by this page.

## Page Structure

```
┌─────────────────────────────────────────────────────────┐
│  hm-topbar + HomeHeader                                 │
├─────────────────────────────────────────────────────────┤
│  Office title picker + government number + תקופת כהונה  │
├───────────────────────────────────────┬─────────────────┤
│  Budget, yearly change, rank          │  Lead minister  │
│  Budget chart                         │  portrait       │
│  שרים וסגני שרים                      │  השרים הקודמים  │
│  סיימו את תפקידם במהלך הכהונה         │  (up to 10)     │
├───────────────────────────────────────┴─────────────────┤
│  מדדי המשרד (only ministries with indicators)           │
├─────────────────────────────────────────────────────────┤
│  SiteFooter                                             │
└─────────────────────────────────────────────────────────┘
```

With no budget for the government's years, the people take the place of the figures and chart. At 1020px and under, the portrait moves above the figures and the previous ministers go after the main column.

## Files

| File | Role |
|------|------|
| `src/app/government/[officeId]/page.tsx` | Metadata, JSON-LD, `notFound` for a non-numeric id |
| `src/views/GovernmentOfficePage.tsx` | Page shell and data wiring |
| `src/components/government/office-page.css` | Page styles; shared pieces stay in `government-home.css` |
| `src/components/government/OfficeTitlePicker.tsx` | Title that opens the other offices of the same government |
| `src/components/government/OfficeBudget.tsx` | Key figures and the budget chart |
| `src/components/government/OfficeMinisterStrip.tsx` | Ministers under the budget chart, in line with its years |
| `src/components/government/OfficePreviousMinisters.tsx` | Up to 10 earlier heads of the ministry, under the portrait |
| `src/hooks/useOfficeMinisterTimeline.ts`, `src/lib/officeMinisterTimeline.ts` | Heads of the ministry across governments. Built by `buildMinisterTimelineSpans` in `src/lib/fetchOfficeDashboard.ts`, shared with the dashboard and homepage minister bands |
| `src/components/charts/TimeSeriesChart.tsx` | The site's shared bar chart, used for the budget |
| `src/components/government/OfficePeople.tsx` | Ministers, deputies, and people who left early |
| `src/components/government/OfficeIndicators.tsx` | Up to four main indicators |
| `src/hooks/useGovernmentOffice.ts` | Office name + government id from that office's appointments |
| `src/hooks/useOfficeTermPeople.ts`, `src/lib/officeTermPeople.ts` | Everyone who served in the office, with dates per role |
| `src/hooks/useOfficeIndicators.ts` | Loads the indicators and cuts them to the government's term |

## Data

- Office name prefers `offices.knesset_category_name`, then `offices.name`.
- The government is the `government_id` on that office's appointments.
- A missing office, or an office with no appointments, shows **המשרד לא נמצא**.

### Budget

- The year follows the same rule as the `/government` board (`budgetYearForTerm`): the latest year on record inside the term. A government newer than the data gets the newest year, and the figure says that year is from before the term.
- Names match through `resolveOfficeBudget`, including the renamed-office aliases.
- Yearly change is nominal and appears only when both years exist. Rank counts the government's offices that have a budget that year; offices sharing one series count once.
- The bar chart shows every year on record in one ₪ scale, shades the government's own years, and always labels the newest value. It is not adjusted for inflation, and says so.

### People

- The people in office at the end of the term come from `useGovernmentMinisters`, in its order. The first is the portrait.
- `useOfficeTermPeople` adds dates and everyone who left earlier. Rows with the same title that touch or overlap become one role, because the source starts a new row at each election. A gap, or a different title, stays a separate line.
- The party is the one the person belonged to on their last day in the office.

### Minister strip

- Sits under the budget chart, inline and in the popup. It and the previous ministers list follow a ministry across governments, and use the same name rules as the budget (`officeBudgetMatchKeys`), so it stops where the budget's own matching stops.
- Shows one head at a time. Deputies, `שר נוסף` and `שר במשרד` rows are left out, a stand-in counts only while there is no minister, and the Prime Minister's Office shows only prime ministers.
- Each person is placed by date: every bar's column is January to December of its year.
- Years with nobody on record stay empty (for example welfare in 2021–2026, when the ministry was split). The line under the strip names who headed the ministry in the year being pointed at, and is empty otherwise.

### Previous ministers

- `previousMinisters` takes the same timeline and lists the 10 tenures before the portrait minister's own, newest first. On an older government's page, that means before that government's minister.
- Each row is one tenure, so a person who returned to the ministry appears again with other years. Stand-ins who filled a vacancy are included.

### Indicators

- Shown only when the matched budget office also has `is_kpi` indexes (finance, transport, education, national security). `alert` indexes come first, up to four.
- A finished government shows the last value known by the end of its term. An index with no value inside that term is left out.
- `indexes` has no unit column, so `UNIT_BY_INDEX` in the hook holds the units that appear only in the description text. Add new percent or currency indexes there.

## Search description

The description names up to three of the office's indexes (`officeDescription`, `officeIndexNames`).

## Cards

Each office card on `/government` links to `/government/{officeId}` when the group has an office id.
