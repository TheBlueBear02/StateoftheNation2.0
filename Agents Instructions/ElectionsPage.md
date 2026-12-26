# ElectionsPage

> See [ProjectOverview.md](./ProjectOverview.md), [DesignLanguage.md](./DesignLanguage.md), and [Database.md](./Database.md) for shared conventions and schema details.

Frontend module for the 2026 elections. It has a party index at `/elections`, a party detail page at `/elections/[partyId]`, a list rating game at `/elections/lists`, a dream-government builder at `/elections/dream-government`, a government-borders tool at `/elections/government-borders`, and a password-gated candidate editor at `/elections/edit`.

## Routes

| Route | Component | Purpose |
|-------|-----------|---------|
| `/elections` | `src/views/ElectionsPage.tsx` | Cards for confirmed parties (`party_status = 'confirmed'`) |
| `/elections/polls` | `src/views/ElectionsPollsPage.tsx` | Weighted poll averages, trend chart, poll table |
| `/elections/lists` | `src/views/ElectionListsGamePage.tsx` | Client-only list rating game (green / orange / red) with fit score and share image |
| `/elections/dream-government` | `src/views/DreamGovernmentPage.tsx` | Dream cabinet builder (PM + 6 offices), clipboard PNG share, site-wide pick % badges |
| `/elections/dream-government/dashboard` | `src/views/DreamGovernmentDashboardPage.tsx` | Password-gated ops dashboard: unique voters, daily activity, per-office leaderboards |
| `/elections/government-borders` | `src/views/GovernmentBordersPage.tsx` | Contiguous government band on a fixed party axis from a channel’s latest poll; share poster |
| `/elections/edit` | `src/views/ElectionCandidatesEditPage.tsx` | Password-gated editor for existing candidate + person fields |
| `/elections/[partyId]` | `src/views/ElectionPartyPage.tsx` | Detail page for one party, keyed by `election_parties.id` |

App Router uses static segments (`edit`, `lists`, `polls`, `dream-government`, `government-borders`) under `src/app/elections/`; the dynamic party detail is `src/app/elections/[partyId]/page.tsx`. Public `page.tsx` wrappers own metadata, server-fetch Supabase data for SEO HTML, attach JSON-LD, and pass `initial*` props into the views in `src/views/…`.

The homepage hero button **בחירות 2026** links to `/elections`. The homepage project sections **משחק הרשימות** and **ממשלת החלומות** link to `/elections/lists` and `/elections/dream-government`. The `/elections` hero also links to polls, lists, dream-government, and government-borders. See [GovernmentBordersPage.md](./GovernmentBordersPage.md).

## Files

| File | Role |
|------|------|
| `src/views/ElectionsPage.tsx` / `.css` | Party index page, party-card grid, and all-parties residence map |
| `src/views/ElectionPartyPage.tsx` / `.css` | Party detail layout and section styles |
| `src/views/ElectionListsGamePage.tsx` / `.css` | List rating game: pick party → rate candidates → fit report + share PNG |
| `src/views/DreamGovernmentPage.tsx` / `.css` | Dream cabinet: pick PM + 6 ministers, share PNG, show site-wide pick % badges |
| `src/views/DreamGovernmentDashboardPage.tsx` / `.css` | Password-gated dashboard: unique voters, 30-day activity chart, per-office leaderboards |
| `src/views/GovernmentBordersPage.tsx` / `.css` | Government-borders tool (bloc+size party order + range picker + share) |
| `src/views/ElectionCandidatesEditPage.tsx` / `.css` | Password gate, party picker, per-candidate edit forms, and party pipeline panel |
| `src/components/elections/lists/ListPartyPicker.tsx` | Confirmed-party picker with full-bleed list-leader photo cards |
| `src/components/elections/lists/ListRatingStep.tsx` | Tinder-style one-card rating deck with progress and action buttons |
| `src/components/elections/lists/CandidateRateCard.tsx` | Full-bleed candidate swipe card (overlay details + pointer swipe) |
| `src/components/elections/lists/ListFitReport.tsx` | Fit score report + download/share actions |
| `src/components/elections/lists/ShareableListReport.tsx` | Fixed-size offscreen card for PNG export via `exportNodeToPng` |
| `src/components/elections/dream/DreamOfficeSquare.tsx` | Empty (+) or filled office/PM square; circular bottom-left % badge colored by popularity band |
| `src/components/elections/dream/DreamOfficePickerModal.tsx` | 2-step modal: pick party → pick person from `useElectionCandidates` |
| `src/components/elections/dream/ShareableGovernment.tsx` | Fixed-size offscreen cabinet card for clipboard PNG export (includes circular % badges on filled seats) |
| `src/components/elections/dream/DreamLeadersPoster.tsx` | Dashboard poster: top-3 leaders per office with % badges (share-card visual language) |
| `src/components/elections/dream/DreamActivityChart.tsx` | SVG bar chart of unique daily sharers for the dream-gov dashboard |
| `src/lib/dreamGovernmentOffices.ts` | PM + 6 minister office ids, neutral/male/female Hebrew labels, `getDreamOfficeLabel` |
| `src/lib/dreamGovClientId.ts` | Anonymous UUID in `localStorage` (`dream-gov-client-id`) for share upserts |
| `src/lib/dreamGovPicksCookie.ts` | Persist user’s cabinet picks in cookie `dream-gov-picks` (office/candidate/party ids; 180 days) |
| `src/lib/fetchDreamCabinetStats.ts` | Stats GET + submit POST helpers; `getDreamPickPercentage` |
| `src/lib/fetchDreamCabinetDashboard.ts` | Dev dashboard payload builder + GET helper (leaderboards, unique voters, daily activity) |
| `src/hooks/useDreamCabinetStats.ts` | Loads / refetches dream pick aggregates |
| `src/hooks/useDreamCabinetDashboard.ts` | Loads / refetches dream-gov dashboard aggregates (dev only) |
| `src/app/api/elections/dream-government/submit/route.ts` | Public upsert of filled seats (service role; no edit secret) |
| `src/app/api/elections/dream-government/stats/route.ts` | Public aggregate GET via `get_dream_cabinet_pick_stats` RPC |
| `src/app/api/elections/dream-government/dashboard/route.ts` | Password-gated dashboard GET (service role + pipeline secret; unique voters + activity + leaderboards) |
| `src/lib/inlineImagesForExport.ts` | Clones the share card off-DOM, inlines `<img>` sources as data URLs, then `toPng` (avoids React resetting remote src mid-export) |
| `src/lib/sharePngImage.ts` | Share helper: Android/Samsung prefer Web Share (skip unreliable image clipboard); iOS/desktop use Safari-safe `ClipboardItem(Promise)`; fallback open-image / download |
| `src/app/api/image-proxy/route.ts` | Same-origin image proxy for share-export CORS. Allows **any** public http(s) image host (candidate photos live on many domains: Wikimedia, `raw.githubusercontent.com`, `fs.knesset.gov.il`, campaign sites, etc.) with an SSRF guard that blocks localhost and private/internal IPs (incl. DNS resolution) |
| `src/lib/listFitScore.ts` | Position-weighted fit score and `realisticSeatBand` helpers |
| `src/components/elections/PartyPipelinePanel.tsx` | Dev-only full pipeline UI for parties with 0–3 candidates |
| `src/components/elections/EditablePartyPanel.tsx` | Collapsible party metadata editor on `/elections/edit` |
| `src/lib/updateElectionCandidate.ts` | Calls `/api/elections/update-candidate` (service key server-side) with list-position conflict checks |
| `src/lib/deleteElectionCandidate.ts` | Calls `/api/elections/delete-candidate` to remove an `election_candidates` row (scoped by candidate + party) |
| `src/lib/unlinkElectionCandidatePerson.ts` | Calls `/api/elections/unlink-candidate-person` to detach a wrong Knesset person match and create a fresh `people` row |
| `src/lib/updateElectionParty.ts` | Updates to `election_parties` (name, short name, color, logo, ballot letter, description) |
| `src/lib/enrichElectionCandidate.ts` | Dev-only client for per-card pipeline preview (`/api/elections/enrich-candidate`) |
| `src/lib/runElectionPartyPipeline.ts` | Dev-only client for party-level pipeline (`/api/elections/pipeline/*`) |
| `src/lib/geocodeElectionMap.ts` | Dev-only client for party-scoped map geocode (`/api/elections/geocode-map`) |
| `src/app/api/elections/[...path]/route.ts` | Next.js App Router handlers: `update-candidate`, `delete-candidate`, `unlink-candidate-person`, `update-party`, party pipeline, and geocode-map (pipeline gated by `assertPipelineEnabled`) |
| `src/app/elections/**/page.tsx` | App Router wrappers + metadata; public index/polls/`[partyId]` also SSR-fetch data + JSON-LD |
| `src/lib/supabaseServer.ts` | Shared anon server Supabase client |
| `src/lib/fetchElectionParties.ts` | Shared parties fetch |
| `src/lib/loadElectionPartyPage.ts` | Cached server loader for metadata + party page body |
| `src/lib/fetchElectionCandidates.ts` | Shared candidates fetch + stats / map-pin builders |
| `src/server/apiCommon.ts` | Shared pipeline API helpers (auth, Python spawn, JSON responses) |
| `src/components/elections/PartyCard.tsx` | Clickable portrait card (same UI as the lists-game party picker): full-bleed leader photo/initials, bottom gradient overlay with name + leader line, party logo pinned top-start |
| `src/components/elections/SeatsTrend.tsx` | Party-hero last-5-polls average + sparkline from `polls` / `poll_results` |
| `src/components/elections/StatsBar.tsx` | Average age, % new MKs, and % women stat blocks |
| `src/components/elections/ListsGamePromo.tsx` | Homepage-style lists-game teaser linking to `/elections/lists`; reused on `/elections/[partyId]` |
| `src/components/elections/DreamGovernmentPromo.tsx` | Homepage / elections teaser linking to `/elections/dream-government`; media from `public/dream-government-homepage.png` |
| `src/components/elections/CandidateMap.tsx` | Public Israel map SVG with one projected dot per geocoded candidate |
| `src/components/elections/ElectionsOverviewMap.tsx` | All-parties map on `/elections` with per-party color pins and checkbox filter (default: all parties) |
| `src/components/elections/CandidateMapTooltip.tsx` | Fixed-position map tooltip matching the Knesset page style; lists all candidates in the hovered city (party name on overview map) |
| `src/lib/candidateMapProjection.ts` | Shared Israel map projection and pin offset logic for `CandidateMap` and `ElectionsOverviewMap` |
| `src/hooks/useElectionParties.ts` | Thin hook over `fetchElectionParties`; accepts optional `{ election, parties }` initial data |
| `src/hooks/useElectionCandidates.ts` | Thin hook over `fetchElectionCandidates`; accepts optional `initialCandidates` |
| `src/hooks/useAllElectionMapPins.ts` | Fetches geocoded candidates across all parties for the `/elections` overview map (still client-only) |

## Data Flow

`/elections` and `/elections/[partyId]` Server Components call `fetchElectionParties` / `loadElectionPartyPage` (anon key) and pass results into the client views so party cards, descriptions, and candidate lists appear in the first HTML. Hooks skip the browser refetch when initial data is provided. `useAllElectionMapPins` on the index remains client-fetched after parties hydrate.

Both public party routes set `export const revalidate = 60` (ISR) so leader photos and candidate lists do not stay frozen after a deploy. Successful `/api/elections/update-candidate`, `update-party`, and `delete-candidate` calls also run `revalidatePath` on `/elections`, `/elections/lists`, and `/elections/[partyId]` so edits from `/elections/edit` refresh the party-card grid immediately (the index card uses `people.image_url` of `list_position = 1`, same field as the candidate list).

`fetchElectionParties` first tries to load `elections.year = 2026` for page title/date metadata. All party queries filter `party_status = 'confirmed'` so historical and polled_only rows (seeded for the polls pipeline) never appear on `/elections`. Confirmed parties include ישר, הרשימה המשותפת (replacing separate חד״ש־תע״ל / בל״ד cards), עמך ישראל, and המילואימניקים; יש עתיד, כחול לבן, חד״ש־תע״ל, בל״ד, and נועם stay `polled_only` (still in polls, not shown on the elections index). `ElectionsPage.tsx` uses `elections.date` for the hero eyebrow: countdown (`עוד X יום לבחירות`) before election day, then **הבחירות התקיימו** afterward. Public metadata/descriptions use post-election archival phrasing (**בחירות 2026** / **מבחירות 2026**), not pre-election **לקראת**. The hero has no subtitle; under the election date it links to `/elections/polls` (**לצפייה בסקרי המנדטים לבחירות 2026**), `/elections/lists` (list rating game), `/elections/dream-government` (dream cabinet), and `/elections/government-borders`. A `DreamGovernmentPromo` section also appears on `/elections` (above the overview map) and as the first project teaser on the homepage (before `ListsGamePromo`).

`fetchElectionCandidates(client, partyId)` / `useElectionCandidates(partyId)` load ordered `election_candidates` joined to `people` (including `knesset_person_id`). They then query `knesset_memberships` for those `person_id`s with `start_date` and `end_date`, merge overlapping terms with `computeMemberTenureStats`, and attach `knessetPersonId`, `totalDaysInKnesset` / `totalYearsInKnesset` to each candidate and map pin:

`useAllElectionMapPins(parties)` loads all geocoded candidates for the supplied party ids in one query (`city`, `latitude`, and `longitude` all non-null), joins MK tenure the same way, and attaches `partyId`, `partyName`, and `partyColor` for multi-party map rendering on `/elections`.

- A candidate is a **new MK** when no membership row exists for their `person_id`.
- Former/current MKs show tenure in the candidate list and map tooltip as years only (e.g. `3.4 שנים בכנסת`), using `formatTenureYears`.
- Average age is computed only from non-null `people.birth_date`.
- % women is computed from non-null `people.gender` rows where `gender === 'נקבה'`.
- Map pins use only candidates with non-null `city`, `latitude`, and `longitude`.

Null source data is displayed honestly with coverage labels or empty states; the frontend does not guess missing demographic or coordinate values.

The election data pipeline runs six stages: resolve candidates, general Wikidata enrichment, generate descriptions, geocode cities, `fetch_candidate_birthdates.py` for any remaining null `people.birth_date` values, then `fetch_candidate_wiki_urls.py` for any remaining null `people.wikipedia_url` values. Those final two stages update only their target field on `people`, so frontend age coverage and **קרא עוד** links improve without changing candidate descriptions, cities, map coordinates, gender, or images.

After a successful non-dry-run that created new candidates, orchestrators call `emit_elections_run_update` so the homepage news strip can link to `/elections` (see [PiplinesPage.md](./PiplinesPage.md)).

The frontend uses `NEXT_PUBLIC_SUPABASE_ANON_KEY` (legacy `VITE_SUPABASE_ANON_KEY` still mapped in `next.config`), not the service key. If service-role scripts can see parties but `/elections` shows an empty list, check public `select` policies for `elections`, `election_parties`, and `election_candidates` (see [Database.md](./Database.md)).

## List Rating Game (`/elections/lists`)

Client-only game (no DB writes). Flow: **pick party → rate every candidate → fit report**. Ratings live in React state for the session; choosing another party resets them. There is no multi-party comparison board.

1. **Party picker** — confirmed parties from `useElectionParties`. Parties without a list leader (no `list_position = 1`) are disabled. Each card is a full-bleed list-leader portrait with a black bottom gradient, white party name + leader name overlaid at the bottom, and the party logo pinned to the top corner. Breadcrumb is `בחירות 2026 / משחק הרשימות` (both linked: `/elections` and `/elections/lists`). After a party is chosen, the breadcrumb becomes `בחירות 2026 / משחק הרשימות / {party}`; clicking **משחק הרשימות** returns to the picker.
2. **Rating deck (Tinder-style)** — one candidate at a time from `useElectionCandidates`, in list order. The portrait fills the card down to a black action strip; name, age, chips, and description are overlaid on the image bottom with a gradient for legibility. List-position badge (top-right), Wikipedia link when available. Gender is not shown on the card. Candidates in the realistic seats band show a “בטווח המנדטים הריאלי” badge. Below the card, a gesture hint explains swiping right, left, or up.
3. **Rating actions** — three circular buttons in a black bottom strip on the card (Tinder-style): green ♥ (רוצה לראות בכנסת), orange ? (לא יודע / לא אכפת), red ✕ (לא רוצה לראות בכנסת). Dark fill, colored border; the strip and buttons move with the card on swipe/fly-out.
4. **Mobile swipe** — pointer drag on the card: right = green, left = red, up = orange (physical screen directions). Drag tints the card border to the choice color; releasing past the threshold flies the card out.
5. **Progress** — after the last rating the game advances automatically to the fit report (no on-card counter).
6. **Realistic seats band** — `E = round(seatsAvg)` from the last 5 regular polls. Positions `E−1`, `E`, and `E+1` (clamped to `1…N`) mark the realistic zone on cards with a badge. No separate band summary text is shown above the deck.
7. **Fit score** — position-weighted: green=1, orange=0.5, red=0; weight for position `p` is `N − p + 1`. Score = `round(100 × Σ(rating×weight) / Σ(weight))`.
8. **Report / share** — single dark-blue card (`#0a1628`): white share icon (top-left) exports/shares a PNG via `sharePngImage` + `exportNodeToPng` (same CORS-safe path as dream government: clone off-DOM, proxy/inline remote portraits through `/api/image-proxy`, then `toPng` on the fixed-size `ShareableListReport` card); white site logo top-right; fit score and rating counts centered in white at the top; candidates in list order as small portrait cards (same 3∶4.2 ratio as the swipe cards) with green/orange/red borders, a list-position badge on each card, and no names. The portrait grid uses `direction: ltr` so place 1 starts on the left and continues left-to-right (rows wrap naturally). Below the card: centered **בחר מפלגה אחרת** and a Hebrew note explaining the weighted score (green=1, orange=0.5, red=0; higher list positions weigh more; 0–100).

## Dream Government (`/elections/dream-government`)

Interactive dream cabinet builder. Users pick PM + 6 ministers from confirmed parties' candidate lists, copy a share PNG to the clipboard, and (on successful share) upsert those picks into site-wide stats.

**Link share preview (OG / Twitter):** `src/app/elections/dream-government/page.tsx` sets page `title` / `description` plus `openGraph` and `twitter` with image `public/dream-governemnt-og-image.jpeg` (1280×1600 JPEG; absolute URL via `getSiteUrl()`). This is separate from the in-app clipboard PNG export of the user's cabinet.

1. **Layout** — page header with title `בחרו את ממשלת החלומות שלכם`, subtitle `אם יכולתם לבחור את השרים בבחירות ישירות איך הייתה נראת הממשלה שלכם? לאחר שתבחרו תוכלו לראות כמה אנשים בחרו כמוכם.`, breadcrumb `בחירות 2026 / ממשלת החלומות`. The interactive cabinet lives inside a dark report card (`#040a14`, 12px radius) with a soft topographic contour-line background (`public/dream-government-bg.png` — dense organic dark-on-dark waves pre-composited at ~30% over `#040a14`, shown at full opacity with a light `brightness(1.45) contrast(1.1)` lift so the lines read a bit clearer; on-page and share PNG stay matched): white site logo top-right, share icon top-left, centered card heading (`ממשלת החלומות שלי` only — no `בחירות 2026` subtitle), then a PM portrait (same size as ministers) above a responsive grid of 6 minister portraits. On-page slots use the same face ratio / crop / type hierarchy as the share card (`--dream-face-ratio: 278 / 270`, `object-position: center 18%`, larger party labels, wider `--dream-slot-max: 186px`) so the live board previews the exported image. The offscreen share card uses the same background art.
2. **Offices** — defined in `src/lib/dreamGovernmentOffices.ts`: neutral empty-slot labels `ראש/ת הממשלה`, then `שר/ת הביטחון`, `שר/ת החוץ`, `שר/ת האוצר`, `שר/ת המשפטים`, `שר/ת החינוך`, `השר/ה לביטחון לאומי`. After a pick, `getDreamOfficeLabel` switches from `people.gender`: `זכר` → `שר הביטחון` / `ראש הממשלה` / `השר לביטחון לאומי`, `נקבה` → `שרת הביטחון` / `ראשת הממשלה` / `השרה לביטחון לאומי` (unknown gender keeps the slash form). PM is fully selectable (7 picks total). Titles update on the board and on the share PNG.
3. **Empty / filled portraits** — slots use the share-matched near-square face ratio (`278 / 270`) with rounded 12px frames. Empty slots are dashed with a muted `+`. After a pick, the slot shows the candidate photo (or initials) with no party logo, plus a small pencil edit badge in the **top-right** of the portrait (whole slot stays clickable to reopen the picker). The office title sits **above** the portrait; the person name and party short name (fallback: full name) sit under it. Clicking a filled slot reopens the picker. The same person may be chosen for multiple offices (no dedup). Picks are saved to cookie `dream-gov-picks` (compact `{ officeId, candidateId, partyId }` JSON, `SameSite=Lax`, 180-day max-age) and restored on refresh by reloading those candidates from Supabase once the party list is ready.
4. **Pick stats (site-wide %)** — percentages stay hidden until the user successfully shares (clipboard copy or download fallback). After that share, `dream-gov-has-shared` is set in `localStorage` and a circular `%` badge appears on the **physical bottom-left** of each filled portrait (`DreamOfficeSquare` + `.dream-office__pct-badge`). Value = `round(100 × candidatePicks / officeTotal)` for the selected `election_candidates.id` (sample size stays in the accessible `aria-label` only). Badge uses a dark semi-transparent fill with popularity-colored text and a matching dashed circular border via `getDreamPickPopularity`: **low** `<25%` (gold), **mid** `25–49%` (orange), **high** `50–74%` (brand blue), **top** `≥75%` (purple). One anonymous browser (`client_id`) contributes **one current vote per office** — re-sharing upserts and replaces that browser’s previous picks (so a single tester always sees `100%` until another browser shares). On share, picks are merged into local stats immediately (`applyLocalPicks`) so badges appear even before submit/refetch finishes. If an office still has no aggregate votes, no badge is shown (do not invent `100%`). A single browser that is the only voter for a seat correctly sees `100%` until others share. Stats load via `useDreamCabinetStats` → `GET /api/elections/dream-government/stats` (aggregates from RPC `get_dream_cabinet_pick_stats`). Badges are also rendered on the offscreen share PNG (`ShareableGovernment` + `.dream-share-slot__pct`, same popularity colors). Local picks are applied with `flushSync` before export so the image includes up-to-date percentages. **TEMP mock:** `USE_DREAM_GOV_MOCK_STATS` in `src/lib/dreamGovMockStats.ts` (currently `false`) ignores real aggregates when enabled, unlocks badges immediately, and assigns a random 0–100% per office on each full page reload — keep `false` in production.
5. **Picker modal** — 2 steps: (a) party grid from `useElectionParties` (parties without a list leader disabled, same visual language as the lists-game picker); (b) person grid from `useElectionCandidates(partyId)` — 3 full-bleed portrait tiles per row (image covers the card; list position badge + name overlaid), matching the party-tile look. Escape / backdrop / close button dismiss; back returns to the party step.
6. **Share + persist** — top-left white share icon on the dark card **and** a primary button under the card (`שתפו את ממשלת החלומות שלכם`); both call the same export handler (disabled until at least one office is filled). On successful **clipboard** copy, both controls briefly show **`הועתק ללוח`** instead of their usual content for ~2.5s (icon expands to a pill; bottom button label swaps). Export uses `sharePngImage` (`src/lib/sharePngImage.ts`) + `exportNodeToPng` with `backgroundColor: '#040a14'` so the PNG matches the on-page card (same topographic bg art + `--dream-report-art-opacity`). Mobile Web Share `text` appends the absolute page URL (`/elections/dream-government`). **Mobile Safari / WebKit:** when clipboard is used, `clipboard.write` must start in the same user-gesture turn — the helper passes a `Promise<Blob>` into `ClipboardItem` (export runs inside that promise) instead of awaiting export before `write`. **Android / Samsung Internet:** image clipboard is unreliable and trying it first can burn the user gesture so `navigator.share` never opens — on these browsers the helper **skips clipboard** and prefers the native share sheet; if share is blocked after the async export, it opens the PNG in a new tab for long-press share/save, then `<a download>`. Desktop fallback order: clipboard → Web Share → download. Export clones the offscreen card, routes **every** cross-origin portrait through `/api/image-proxy` (no client-side host allowlist; keeps jpeg/png/webp data URLs as-is; rasterizes the SVG logo to PNG with explicit size), embeds Heebo via `getFontEmbedCSS`, retries `toPng` at `pixelRatio` 2 then 1. After a successful export (copy, share, or download), the page best-effort `POST`s filled seats to `/api/elections/dream-government/submit` with anonymous `clientId` from `localStorage` key `dream-gov-client-id` (`getOrCreateDreamGovClientId`), then refetches stats. Upsert is unique on `(election_id, client_id, office_id)` so re-sharing updates that browser’s votes rather than adding new ones. Submit failure is logged only — it does not block the share flash. Share card is fixed **1080×1350 (Instagram 4∶5)** with wide portrait slots (`--dream-share-slot: 278px`, face ~278×252) so the 3-column grid fills most of the canvas width; office titles are slightly larger than the original export (`27px`) with a little space above the faces. Bottom padding stays ≥40px and the CTA uses `margin-top: auto` so the footer + URL stay pinned and visible when the board is dense. Layout uses `justify-content: flex-start` with tight fixed gaps (not `space-between`) so vertical rhythm stays even. Footer on the image reads `הרכיבו גם את ממשלת החלומות שלכם באתר מצב האומה` with `www.stateofthenation.co.il` on the next line. Notes: same-origin/localhost URLs are **not** upgraded http→https (otherwise the dev logo would be misrouted to the proxy); images already inlined as data URLs are never dropped even if `decode()` times out.

**Schema:** apply [`Layer 1 - Gathering Data/schema_dream_cabinet_picks.sql`](../Layer%201%20-%20Gathering%20Data/schema_dream_cabinet_picks.sql) in Supabase (table `dream_cabinet_picks` + RPC). See [Database.md](./Database.md).

| File | Role |
|------|------|
| `src/lib/dreamGovClientId.ts` | Anonymous UUID in `localStorage` |
| `src/lib/dreamGovPicksCookie.ts` | Cookie restore of in-progress cabinet picks |
| `src/lib/fetchDreamCabinetStats.ts` | Stats fetch + submit helpers + % math |
| `src/hooks/useDreamCabinetStats.ts` | Load/refetch site aggregates; `applyLocalPicks` for instant post-share bars |
| `src/app/api/elections/dream-government/submit/route.ts` | Public upsert (service role) |
| `src/app/api/elections/dream-government/stats/route.ts` | Public aggregate GET (service role RPC) |
| `src/app/api/elections/dream-government/dashboard/route.ts` | Password-gated dashboard GET (unique voters, daily activity, enriched leaderboards) |
| `src/views/DreamGovernmentDashboardPage.tsx` | Password-gated UI at `/elections/dream-government/dashboard` (same site secret as `/elections/edit`) |

## Dream Government Dashboard (`/elections/dream-government/dashboard`)

Ops view available in production and local, gated by the shared pipeline/site password (`PipelineUnlockGate` → `PIPELINE_EDIT_SECRET` / `NEXT_PUBLIC_PIPELINE_EDIT_SECRET`, with fallbacks to elections/knesset edit secrets). Unlock is stored in `sessionStorage` under `pipeline-unlocked` (shared with `/elections/edit` and other edit pages). The dashboard API requires the same secret via `X-Pipeline-Edit-Secret` / `X-Elections-Edit-Secret`. `noindex`, excluded from sitemap, disallowed in `robots.ts`.

1. **KPIs** — unique `client_id` count across `dream_cabinet_picks`, plus total active pick rows. Activity rows are loaded via `fetchAllDreamCabinetPickActivity` (paged `.range` past PostgREST’s ~1000-row default); without paging, unique voters under-count (~147 from the first ~1000 seats when most browsers fill ~7 offices). `totalPicks` / leaderboards come from `get_dream_cabinet_pick_stats` (SQL aggregates) and were never capped.
2. **Activity chart** — last 30 Israel-calendar days; bars = unique clients who updated any pick that day (`updated_at`, stored as Israel local wall-clock); tooltip also shows pick-write count. Same paged activity fetch as the unique-voter KPI.
3. **Per-office leaderboards** — top 10 candidates by pick count for each dream office (name, photo, party, %, count), using `get_dream_cabinet_pick_stats` + candidate/person/party joins.
4. **Leaders poster** — bottom visual (`DreamLeadersPoster`) matching the share-card look (dark topographic bg, logo, % popularity badges): PM + 6 minister offices, each showing top 3 candidates in podium order (2nd · 1st · 3rd) with the #1 centered and slightly larger; rank chip, portrait, name, party, and %. Top-left white share icon exports a PNG via `exportNodeToPng` (clipboard copy, download fallback); the button sits outside the export node so it is not in the image. Export pins the clone to the on-screen pixel width so `width: 100%` does not expand to the viewport (avoids empty side gutters).

## Candidate Edit Page (`/elections/edit`)

Lightweight private tool for editing **existing** candidates (save and delete; no add). Access goes through the shared server-side pipeline login (`PipelineUnlockGate` → `/api/pipeline-session`, secret `PIPELINE_EDIT_SECRET` with `ELECTIONS_EDIT_SECRET` / `VITE_ELECTIONS_EDIT_SECRET` as fallbacks); a correct password sets an httpOnly session cookie. If no secret is set on the server, the page shows a config error instead of opening.

After unlock, pick a party (same square `<select>` pattern as Knesset/Government) and edit one candidate card at a time. Each card is **collapsed by default**, showing list position, photo, full name, computed tenure (`X שנים בכנסת` or `ח״כ חדש`), and a **מקושר לכנסת** hint when `people.knesset_person_id` is set; click the summary row to expand the full edit form. Collapsed rows with empty fields show **חסר:** followed by the missing field labels (e.g. `תיאור · עיר · תמונה`). Unsaved changes show **יש שינויים לא שמורים** on the collapsed row. Each card saves independently via `updateElectionCandidate`. Expanded cards also offer **מחק מהרשימה** (with a confirm step) via `deleteElectionCandidate`, which removes only the `election_candidates` row — the linked `people` row is kept (shared with Knesset and other modules). List positions of remaining candidates are not renumbered.

Expanded cards show a read-only **person link** block: whether the candidate is linked to a person with `knesset_person_id`, computed years in the Knesset from `knesset_memberships` (display-only; not editable), plus `person_id` / `knesset_person_id`. When linked, **נתק קישור** (confirm) calls `unlinkElectionCandidatePerson` → `/api/elections/unlink-candidate-person`: creates a fresh `people` row copying name/photo/birth/gender/wikipedia (no knesset/wikidata ids), re-points `election_candidates.person_id` to it, and keeps the old `people` row. After unlink, tenure shows as new MK (0 years).

Above the candidate list, a collapsible **פרטי מפלגה** panel (`EditablePartyPanel`) edits the selected party row in `election_parties`. It saves independently via `updateElectionParty`.

| UI field | Table | Column |
|----------|-------|--------|
| שם מלא | `election_parties` | `name` |
| שם קצר | `election_parties` | `short_name` |
| צבע (hex) | `election_parties` | `color` |
| קישור לוגו | `election_parties` | `logo_url` |
| אות על גלגלת | `election_parties` | `ballot_letter` |
| תיאור | `election_parties` | `description` |

| UI field | Table | Column |
|----------|-------|--------|
| שם מלא | `people` | `full_name` |
| תיאור | `election_candidates` | `description` |
| עיר | `election_candidates` | `city` |
| תמונה (URL) | `people` | `image_url` |
| תאריך לידה | `people` | `birth_date` |
| מגדר | `people` | `gender` (`זכר` / `נקבה`) |
| ויקיפדיה (URL) | `people` | `wikipedia_url` |
| מיקום ברשימה | `election_candidates` | `list_position` |
| קישור לכנסת (read-only) | `people` | `knesset_person_id` (null = not linked) |
| שנות כנסת (read-only) | computed | from `knesset_memberships` via `computeMemberTenureStats` |

When `city` changes, the save also sets `latitude` / `longitude` to `null` so the public map does not keep a stale pin (re-geocode later via pipeline Stage 4). `list_position` uniqueness is checked client-side against siblings; Supabase unique-constraint errors are surfaced in Hebrew.

### Per-card pipeline enrich (dev only)

Each collapsed card with missing fields shows a **השלם מידע** button (summary row and expanded form). One click runs a **preview** of pipeline stages 2, 3, 5, and 6 for that candidate only — no DB write until **שמור**.

| Stage | Script | Fills (when null) |
|-------|--------|-------------------|
| 2 | `enrich_wikidata.py` | `birth_date`, `gender`, `image_url`, `city`, `people.wikidata_id` |
| 3 | `generate_descriptions.py` | `description` |
| 5 | `fetch_candidate_birthdates.py` | `birth_date` (retry) |
| 6 | `fetch_candidate_wiki_urls.py` | `wikipedia_url` |

Stage 1 (`resolve_candidates`) is skipped — cards already exist. Stage 4 (`geocode_cities`) is skipped — lat/long are not edited on this page; run batch geocoding after city is saved.

Flow:

1. Button calls `POST /api/elections/enrich-candidate` with `{ candidateId }` (local-dev / `ENABLE_PIPELINE_API` only).
2. Middleware spawns `enrich_single_candidate.py --candidate-id N --json` with service-role env vars.
3. Returned JSON is merged into the card draft for **empty fields only**; user reviews, edits, then saves via `updateElectionCandidate`.
4. Name lookups try shortened variants when the DB has middle names (e.g. `יולי יואל אדלשטיין` → `יולי אדלשטיין`) and fall back to Hebrew Wikipedia for missing URLs.
5. In production builds the button is hidden (`isDev` / `NODE_ENV !== 'development'`); static hosting cannot run Python.
6. While running, the card shows a live seconds counter (e.g. `מחפש מידע חסר… 12 שניות`) and a spinner until the preview returns. If nothing is found, a warning message stays visible on the card.

Requires `SUPABASE_SERVICE_KEY` and `OPENAI_API_KEY` in `.env` alongside `ELECTIONS_EDIT_SECRET` / `NEXT_PUBLIC_ELECTIONS_EDIT_SECRET`.

### Party pipeline panel (dev only)

When a selected party has **0–3** rows in `election_candidates`, a **צינור נתונים** panel appears above the candidate list. It runs the full six-stage elections pipeline for importing a new party list from scratch.

| Step | UI | Backend |
|------|-----|---------|
| Paste list | Textarea (txt or CSV) + optional file upload | — |
| Preview | **בדוק רשימה** | `POST /api/elections/pipeline/preview` → `run_party_pipeline_api.py preview` |
| Insert + run | **התחל עיבוד** | `POST /api/elections/pipeline/insert` then sequential `POST /api/elections/pipeline/stage` (stages 1–6) |
| Review queue | **אשר התאמה** / **אדם חדש** per row, then **אשר והמשך** | `GET /api/elections/pipeline/review-queue?partyId=N` + `POST /api/elections/pipeline/resolve-review` |

Stages run one at a time from the frontend with live progress: the current step is highlighted, each step shows its own elapsed timer, and the status line also shows total run time (`שלב X מתוך 6 … · סה״כ …`). Shared helpers live in `src/hooks/usePipelineRunProgress.ts`. If stage 1 produces fuzzy matches for this party, the UI pauses for review before continuing to stages 2–6.

| Stage | Script | Action |
|-------|--------|--------|
| 1 | `resolve_candidates.py` | Match names → `election_candidates` (all pending raw rows) |
| 2 | `enrich_wikidata.py` | Fill missing `birth_date`, `gender`, `image_url`, `city`, `wikidata_id` |
| 3 | `generate_descriptions.py` | Generate Hebrew descriptions |
| 4 | `geocode_cities.py` | City → lat/long |
| 5 | `fetch_candidate_birthdates.py` | Retry missing birth dates |
| 6 | `fetch_candidate_wiki_urls.py` | Retry missing Wikipedia URLs |

From `/elections/edit`, stages **2–6 are scoped to the selected `partyId`** (and stage 2 only queries people who still have missing enrichable fields). That keeps Wikidata/OpenAI work bounded to the new list instead of reprocessing every 2026 candidate (which previously hit the 2‑minute stage-2 timeout with `הרצת ה-pipeline נמשכה יותר מדי זמן`). Stage timeouts: 2/3 = 10 min, 4 = 15 min, 5/6 = 5 min. CLI `run_pipeline.py` without `--party-id` still processes all parties.

Unlike per-card enrich, this flow **writes directly to the database** (same as CLI `insert_raw_list.py` + `run_pipeline.py`). After completion the panel hides automatically once the party has more than 3 candidates, and the normal edit cards appear.

Requires `npm run dev`, `SUPABASE_SERVICE_KEY`, `OPENAI_API_KEY`, and `ELECTIONS_EDIT_SECRET` / `NEXT_PUBLIC_ELECTIONS_EDIT_SECRET` in `.env`.

### Party map geocode (dev only)

After selecting a party, the toolbar shows **עדכן מפה** when `isDev` is true. One click runs pipeline Stage 4 (`geocode_cities.py`) scoped to that party's candidates with a non-null `city` and null `latitude` — the same rows that appear as pins on `/elections/[partyId]`.

| Step | UI | Backend |
|------|-----|---------|
| Status hint | Count of candidates with city but missing coordinates | — |
| Geocode | **עדכן מפה** | `POST /api/elections/geocode-map` → `run_party_pipeline_api.py geocode-map --party-id N` |

Unlike the full party pipeline, this only geocodes the selected party (not all 2026 candidates). Nominatim rate-limits to ~1 city/second; the UI shows a live seconds counter while running. Timeout: 15 minutes (same as pipeline stage 4).

When a candidate's `city` is edited and saved, `latitude` / `longitude` are cleared so stale pins are not shown; run **עדכן מפה** after saving city changes.

Requires `npm run dev`, `SUPABASE_SERVICE_KEY`, and `ELECTIONS_EDIT_SECRET` / `NEXT_PUBLIC_ELECTIONS_EDIT_SECRET` in `.env`.

**Saves (dev + production):** `/elections/edit` always writes through `/api/elections/update-candidate`, `/api/elections/delete-candidate`, `/api/elections/unlink-candidate-person`, and `/api/elections/update-party` (`src/app/api/elections/[...path]/route.ts`), which use `SUPABASE_SERVICE_KEY` server-side (never exposed to the browser). Auth header: `x-elections-edit-secret` / `x-pipeline-edit-secret`. These data-edit routes are available in production without `ENABLE_PIPELINE_API`; Python pipeline/enrich/geocode routes stay dev-only (or opt-in). Anon has SELECT only on elections tables — no anon UPDATE/DELETE. Hosting must set `SUPABASE_SERVICE_KEY` and the edit secret env vars. After a successful save/delete, the API revalidates `/elections`, `/elections/lists`, and the party detail path so SSR party cards and candidate lists pick up the new `people.image_url` / party fields without waiting for the 60s ISR window.

## Seats Trend (party hero)

`SeatsTrend.tsx` loads recent polls via `usePolls(30)` and derives a per-party snapshot with `computePartyLastNTrend` in `pollChartData.ts`:

- Takes the 5 most recent non-scenario polls with `fieldwork_end` on or before today (Jerusalem), same filter as `/elections/polls`.
- **Average:** mean of that party's seats across polls where it appeared with a non-null seat count (rounded for display).
- **Sparkline:** chronological seat points (oldest → newest) for those same polls; missing results render as `0`. Hovering a point shows a fixed tooltip with seats, fieldwork dates, pollster, publisher, and sample size (same metadata pattern as the polls bloc chart). Larger invisible hit targets make the small dots easy to hover.
- Label under the seat count: **מנדטים בממוצע בN הסקרים האחרונים**; link to `/elections/polls`. Empty / error states show `—` without a chart. There is no separate top label above the seat count.

Rendered as a compact block in the party detail hero (visual left column on desktop).

## Static Israel Map

`CandidateMap.tsx` is dependency-free. It uses:

- `public/images/elections page/israel map.svg` as the base map image,
- a calibrated projection for that slanted asset: latitude maps across the full `598px` height, while x-position uses a longitude/latitude affine calibration so northern, central, and southern points sit on the visible map,
- clamping so outlier geocodes do not escape the map viewBox,
- a small deterministic spread for candidates with identical city coordinates so each candidate still gets a visible dot.

Pins use the party color, render larger than the original static dots, and expose a Knesset-style fixed tooltip on hover/focus: city as the tooltip title, then every geocoded candidate in that city (borderless circular photo or initials, name, MK tenure when available). Co-located pins all highlight together while the city is hovered. When `election_parties.logo_url` is present, a small party logo badge is pinned to the top-left corner of the map section (same placement pattern as the party index cards). The map coverage label beside the SVG reads **מציג X מועמדים מרשימת {party}**, where X is the number of geocoded candidates shown as pins and `{party}` is the party `shortName` (fallback: full `name`).

## All-Parties Overview Map (`/elections`)

Below the party grid, `ElectionsOverviewMap` shows geocoded candidates from every party on the same Israel SVG. Each pin uses its party color. A logo filter (same pattern as the polls party-trend legend) lists only parties that have at least one geocoded candidate; **all such parties are selected by default**. Each control is a party logo button (color swatch fallback if `logo_url` is missing or fails to load); deselected logos render greyed out. Users can toggle individual parties or use **בחר הכל** / **נקה**. The coverage label reads **מציג X מועמדים מ-Y מפלגות** when at least one party is selected. Hovering any pin shows one tooltip for that city listing all currently visible candidates there (name, party, MK tenure when available).

## Styling

The module follows [DesignLanguage.md](./DesignLanguage.md):

- RTL-first layout via `SiteLayout`.
- White cards, subtle borders, no border radius.
- Page and hero backgrounds are flat white (no soft blue gradient washes), per [DesignLanguage.md](./DesignLanguage.md). The election date renders as plain bold text, without a chip background or border.
- The party list section header shows only the title **המפלגות המתמודדות**; it does not include explanatory copy under the title.
- Below the party grid, the overview map uses the same card header as the party detail map (**איפה גרים המועמדים**); on mobile (≤760px) only the blue eyebrow **על המפה** is shown. Party filter controls are logo buttons (polls-style), with a party-color swatch fallback.
- The party index grid matches the lists-game picker: `auto-fill` columns (`minmax(140px, 1fr)`) on desktop, three columns on mobile (≤720px).
- Party cards reuse the lists-game portrait UI: `3 / 4` aspect ratio, full-bleed leader photo (or initials fallback), dark bottom gradient overlay with short name + **בראשות {leader}**, and a small white party-logo badge pinned top-start. Cards have no border; hover lifts with a hard offset shadow.
- Party color is passed through CSS custom property `--party-color` and tints the media background behind initials / missing photos.
- The `/elections/[partyId]` party detail sections are borderless; section separation comes from spacing and white backgrounds rather than boxed outlines or hero side accents. On mobile (≤760px), section headers show only the blue eyebrow labels (**במספרים**, **הרשימה**, **על המפה**); desktop keeps the secondary titles. The party hero uses three desktop columns: logo, party copy, and the seats trend on the visual left. The hero title uses `shortName` (fallback: `name`); the full `name` is shown as a subtitle only when it differs from `shortName`. On mobile (≤760px), the logo and title sit on one row with a compact ~72px logo; when no full-name subtitle is shown, the title is vertically centered with the logo (`party-hero--name-centered`); seats trend spans full width below with the seat count and caption **מנדטים בממוצע בN הסקרים האחרונים** on one row (caption to the visual left of the number in RTL), then a full-width sparkline, then a centered **לכל הסקרים** link under the chart. The hero title is capped at about `4.4rem`, wraps within the middle column (`min-width: 0` + `overflow-wrap: anywhere`), and must not overlap the seats column; the compact seats block keeps an opaque white background and sits above adjacent content when columns are tight. Stats blocks are centered within their cells and have no border; on mobile the three stats stay in one row with tighter padding and smaller type. Below the map, the page includes the homepage lists-game promo (`ListsGamePromo`) linking to `/elections/lists`.
- Candidate list cards use larger borderless full-height portrait/initial columns that sit flush against the card side with no edge padding; the list position number sits as an overlay in the visual top-left corner. Former MKs also show tenure under the city line in smaller muted text (`0.8rem`, e.g. `3.4 שנים בכנסת`). When `election_candidates.city` is null, the city line shows **לא ידוע מקום מגורים**. When `people.wikipedia_url` is set, an external **קרא עוד** link is shown (on desktop under the description). On mobile (≤760px), cards switch to the elections-index portrait style (`3 / 4` aspect, full-bleed photo, bottom gradient): list number top-left, bottom overlay with **name · age**, tenure line, and **קרא עוד**; city/description/new-MK tag are hidden in that layout.
- Mobile layouts collapse to one column.

## Verification

```bash
npm run lint
npm run build
```

Manual checks:

- `/elections` loads all parties and card links, plus the all-parties residence map with party filter.
- `/elections/[partyId]` renders a breadcrumb (`בחירות 2026 / {party}` linking back to `/elections`), the party header, live seats trend from last 5 polls, stats, candidate list, and map.
- Parties without candidate rows show empty candidate/map states.
- `/elections/edit` requires `ELECTIONS_EDIT_SECRET` / `NEXT_PUBLIC_ELECTIONS_EDIT_SECRET` (or shared `PIPELINE_EDIT_SECRET`), unlocks with the password, and can save a candidate field change via `/api/elections/update-candidate` when `SUPABASE_SERVICE_KEY` is set.
- `/elections/edit` can delete a candidate from the selected party list via **מחק מהרשימה** → **אישור מחיקה** (`/api/elections/delete-candidate`); the card disappears after refetch and the `people` row remains.
- `/elections/edit` shows computed tenure and Knesset-person link status; when linked, **נתק קישור** → **אישור ניתוק** (`/api/elections/unlink-candidate-person`) creates a new `people` row and clears the Knesset match (tenure becomes new MK).
- `/elections/edit` party panel can save party name, color, logo, ballot letter, and description for the selected party via `/api/elections/update-party`.
- In dev, **השלם מידע** on a card with missing fields fills the form from pipeline preview; save persists to Supabase.
- In dev, for a party with 0–3 candidates, the party pipeline panel can paste a list, preview it, run all six stages, resolve review-queue items, and load candidate cards.
- In dev, **עדכן מפה** geocodes candidates with city but missing coordinates for the selected party; pins appear on `/elections/[partyId]` after a successful run.
