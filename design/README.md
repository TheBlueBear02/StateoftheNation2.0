# State of the Nation – redesign brief

Branch: `redesign` (created from `main` on 15 Dec 2026). `main` runs the live site and must not change.
All redesign PRs target `redesign`. Before the final merge into `main`, tag the current `main` as `v1-classic`.

## Design references (in this folder)
- `prototype-home-r7/` – the approved static homepage prototype. `index.html` is the chosen **white** version; `index-paper.html` is an alternative, not chosen. PNG screenshots show the 1440px desktop and 390px mobile renders.
  Sections: navbar, hero (title, subtitle, auto-advancing story-line main chart with minister photo timeline, five government index boxes), latest updates (card on desktop, news strip on mobile), blue fast-facts band, Knesset 120-seat arc with all/coalition/opposition/party filters, Knesset committees (image, latest committee votes panel, chair cards strip).
- `mobile-charts/` – `SPEC.md` + demo for the chart mechanic every chart uses ("mechanic C"): inline chart with tap/drag scrubbing and a fixed readout, 44px steppers and range toggles, and an expand button on every chart box that opens a popup with the bigger chart and a data table. Desktop gets the popup too (centered modal ~80% width, Esc/click-outside, focus trap). Compact layout for phones in landscape. Time axis left-to-right. Not used for the seat arc.

## Style
- Newsroom Ledger style, white background.
- Primary #4890fd. Use the darker #2f6fd6 for blue text on white.
- Heebo for all text (title in Heebo 600). The real site logo. 6px primary strip at the top of the page.
- Title: "פחות סיסמאות, יותר נתונים" ("מצב האומה" at the end of the subtitle in blue).

## Page list for the new design
Public: Home, Knesset (current and previous MKs and parties), Knesset committees, Government (current and previous governments), a page per government office (general info + KPI charts, new), offices KPI dashboard, About, Terms.
Admin: main admin dashboard (latest pipeline runs + new data that entered the site, new), Knesset pipeline, government offices pipelines, pipeline docs, Knesset edit, government dashboard edit.
Elections pages are out of scope until the next election (leave the existing routes as they are, no nav item).

## Rules
- No database migrations or schema changes without Amir's approval.
- Don't change the Python pipelines or GitHub workflows.
- Use real data through the existing Supabase data layer. Anything without data yet (the latest committee votes panel) stays a clearly labeled example-data placeholder.
- Keep the Hebrew copy as in the prototype.

## Known data gaps (15 Dec 2026)
- No Knesset 26 faction is marked `is_coalition` yet (the prototype derives 55 coalition / 65 opposition from Government 38's ministers).
- Knesset 26 committees have no members/chairs stored yet; only 6 committees have a chair in official Knesset data.
- No index uses the `pie` chart type today.
