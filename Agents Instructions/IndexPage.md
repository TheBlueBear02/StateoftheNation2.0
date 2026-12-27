# IndexPage

> See [GovernmentDashboardPage.md](./GovernmentDashboardPage.md) for the chart, the averages and the index data.

One office index on its own address, for search engines and shared links: latest value, chart, average per minister,
source, and the office's other indexes.

Route: `/government/indexes/<index id>`

## Which indexes have a page

Shown indexes with data, in a shown office, whose name does not start with `תקציב` (budget lines are on the office
page). Everything else is a 404. `hasIndexPage` and `listIndexPages` hold the rule; the sitemap uses the same list.

## Files

| File | Role |
|------|------|
| `src/app/government/indexes/[indexId]/page.tsx` | Metadata, JSON-LD (`WebPage`, `Dataset`), data load, `revalidate = 300` |
| `.../opengraph-image.tsx`, `twitter-image.tsx` | The link preview picture |
| `src/server/indexOgImage.tsx` | Draws that picture (1200×630) with `next/og` from the share card's model, without the minister row |
| `src/lib/visualHebrew.ts` (+ test) | Puts Hebrew words in screen order, since `next/og` draws left to right |
| `src/lib/queries/indexPage.ts` | `fetchIndexPage`, `listIndexPages`, `officeIndexNames` |
| `src/lib/indexPageMeta.ts` (+ test) | Links, search descriptions, the budget rule |
| `src/views/IndexPage.tsx` | The page; reuses `DashboardChartPanel` and `DashboardEraAverages` |
| `src/components/government/index-page.css` | Its own styles only (`ix-*`) |

## Notes

- The page says that an average during a term does not prove the minister caused it. Keep that line.
- The picture's font is Heebo from Google Fonts, asked for with only the letters needed. If that fails, the site's
  general preview picture is sent instead.
- Units come from `UNIT_BY_INDEX` in `src/lib/queries/officeIndicators.ts`. A percent index needs `%` there, or its
  change is told in percent instead of percentage points.
- The dashboard links to the page under the averages ("לעמוד המלא של המדד").
