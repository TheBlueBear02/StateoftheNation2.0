# KnessetPage

> See [ProjectOverview.md](./ProjectOverview.md) for repo structure, tech stack, and data model.

Knesset members for any selected term. The route uses the **redesigned homepage shell** (`.hm` layout, `HomeHeader`, `SiteFooter`, `home.css` tokens), the same as [GovernmentPage.md](./GovernmentPage.md) — not `SiteLayout` / `SiteHeader`. The hemicycle is **not shown** on this page any more; its components (`KnessetHemicycle`, `MKDot`, `CenterCounter`) and the grid layout below are kept in the repo but unused here.

Route: `/knesset`

## Page Structure

```
┌─────────────────────────────────────────────────────────┐
│  hm-topbar + HomeHeader                                 │
├─────────────────────────────────────────────────────────┤
│  KnessetTitlePicker + תקופת כהונה                        │
├─────────────────────────────────────────────────────────┤
│  KnessetSeats (homepage charts, no heading):            │
│    seat arc + bloc toggle + party treemap               │
├─────────────────────────────────────────────────────────┤
│  חברי הכנסת ה-{n} + sort selector (default: by party)   │
│  FactionList (party cards: name + seats + MK photos)    │
│  Error message instead of the list (if fetch fails)     │
├─────────────────────────────────────────────────────────┤
│  SiteFooter                                             │
└─────────────────────────────────────────────────────────┘
│  Tooltip (desktop only, HTML overlay)                   │
└─────────────────────────────────────────────────────────┘
```

## Files

| File | Role |
|------|------|
| `src/views/KnessetPage.tsx` | Page shell (`.hm` + `HomeHeader` + `SiteFooter`), title picker, term period, members section, error state |
| `src/views/KnessetPage.css` | Members section, sort select, faction list, tooltip; a small block at the top adapts the `.hm` hero for this page |
| `src/components/knesset/KnessetTitlePicker.tsx` | Clickable title that opens the term list; reuses the government page's `hm-gov-pick` styles |
| `src/components/government/government-home.css` | Shared hero, title picker and `hm-gov-board` section styles (loaded by this page too) |
| `src/components/home/home.css` | Homepage shell tokens and header |
| `src/components/knesset/Tooltip.tsx` | Desktop-only floating tooltip |
| `src/components/knesset/FactionList.tsx` | Member list with sort modes (party groups, flat sorted, bloc groups) |
| `src/components/knesset/KnessetHemicycle.tsx`, `MKDot.tsx`, `CenterCounter.tsx` | Hemicycle (not rendered on this page) |
| `src/hooks/useKnessetList.ts` | Loads all Knesset terms for the picker |
| `src/hooks/useKnessetMembers.ts` | Supabase fetch for selected term + derived counts + `factionGroups` |
| `src/lib/hemicycle.ts` | Seat positions, bloc/faction layout, `factionColorFromId`, colors and initials used by `FactionList` |
| `src/lib/memberRoles.ts` | Formats minister appointments and membership `duty_desc` into display roles |
| `src/lib/memberSort.ts` | `MemberSortMode` type and Hebrew sort option labels |
| `src/lib/governmentTermFormat.ts` | `formatGovernmentDate` (also used for the Knesset term dates) |
| `src/lib/supabase.ts` | Supabase client + types (`KnessetOption`, etc.) |
| `src/hooks/useCurrentTermLabel.ts` | Client fetch of `governments.is_active` + `knessets.is_active` for the header line |
| `src/lib/termLabel.ts` | `ממשלת ישראל ה{n} \| הכנסת ה{n}` formatter |
| `Layer 1 - Gathering Data/knesset/fix_faction_links_all.py` | Backfill for `faction_id` links across Knessets |

## Knesset Picker

- Same design as the government page title picker: the `h1`-sized title `הכנסת ה-{n}` (via `formatKnessetTitle()`) is a button with a triangle; clicking it opens a list of all rows from `knessets`, newest first.
- Each list row shows `הכנסת ה-{n}` with the years under it (`{startYear}–{endYear}`, `היום` when `end_date` is null). The selected term is highlighted. Click outside or Escape closes the list. The list is at least 240px wide.
- The hero is `overflow: visible` on this page so the list can drop over the members section.
- Next to the title: **תקופת כהונה** with the start and end dates (`עד היום` for the active term), same markup as the government page.
- No subtitle and no committees link under the title.
- On phones (640px and under) תקופת כהונה stays on the title's row at the left edge, instead of dropping onto its own line as on the government page.
- Default selection: `is_active = true`, else highest `knesset_number`.
- Changing the selection re-fetches members for that term.

## Seat charts

Under the title, the page shows the homepage Knesset charts (`src/components/home/KnessetSeats.tsx`, see [HomePage.md](./HomePage.md)) with `showHeading={false}`, which hides the section title and the **לעמוד הכנסת** link. They follow the selected term: the 120-seat arc, the הכל / קואליציה / אופוזיציה toggle, and the party treemap (click a party to highlight it). Parties come from `buildSeatParties(members, ministerFactionIds)`. When the term has no stored coalition, the homepage fallback (factions of the active government's ministers) is used only for the active Knesset; older terms without coalition data show no bloc toggle. The component is keyed by term id, so the filter resets when the term changes. Hidden when member data fails to load.

## Data Layer

### Tables

- `knessets` — term metadata (`knesset_number`, `start_date`, `end_date`, `is_active`)
- `knesset_memberships` — one row per MK per Knesset term (may include mid-term replacements); optional `duty_desc` for non-generic roles (e.g. יו"ר הכנסת)
- `knesset_factions` — party `name`, optional `short_name`, optional `logo_url`, `color`, `is_coalition`
- `people` — `full_name`, `image_url`
- `minister_appointments` — government roles active at the term snapshot date (ministers, PM, deputies, etc.)
- `offices` — ministry/office names joined from minister appointments

### Queries

**1. Knesset list** (on mount, once)

```ts
supabase
  .from('knessets')
  .select('id, knesset_number, knesset_name, start_date, end_date, is_active')
  .order('knesset_number', { ascending: false })
```

**2. Term snapshot members** (when selected Knesset changes)

Reference date: `refDate = term.endDate ?? today` (ISO `YYYY-MM-DD`).

```ts
supabase
  .from('knesset_memberships')
  .select('id, person_id, faction_id, start_date, duty_desc, person:people(...), faction:knesset_factions(...), knesset:knessets(...)')
  .eq('knesset_id', term.id)
  .lte('start_date', refDate)
  .or(`end_date.is.null,end_date.gte.${refDate}`)
  .order('faction_id')
```

Client-side: dedupe by `person_id`, keeping the row with the latest `start_date` (final-composition snapshot, ~120 seats).

**3. Cumulative tenure rows** (for all `person_id`s from query 2)

```ts
supabase
  .from('knesset_memberships')
  .select('person_id, start_date, end_date, knesset:knessets(knesset_number)')
  .in('person_id', personIds)
```

**4. Active government roles** (parallel with query 3, same `person_id`s, filtered to `refDate`)

```ts
supabase
  .from('minister_appointments')
  .select('person_id, duty_desc, is_acting, office:offices(name, knesset_category_name)')
  .in('person_id', personIds)
  .lte('start_date', refDate)
  .or(`end_date.is.null,end_date.gte.${refDate}`)
```

### Derived client-side

- `factionName` — `short_name` when present, otherwise `name`
- `factionColor` — DB `color` when set (non-empty), else stable hash from `faction_id` via `resolveFactionColor()` / `factionColorFromId()` (HSL); falls back to faction name hash when `faction_id` is null
- `hasCoalitionData` — `true` when any loaded member has `faction.is_coalition === true`
- `coalitionCount` / `oppositionCount` — only meaningful when `hasCoalitionData`
- Layout mode — `buildHemicycleLayout(..., { splitByBloc: hasCoalitionData })`
- Faction sort — coalition-first when `splitByBloc`, else by seat count desc only
- Per-MK tenure stats (`computeMemberTenureStats` in `src/lib/knessetTenure.ts`):
  - `knessetNumber`, `firstElectedYear`, `totalDaysInKnesset`, `totalYearsInKnesset`
- Per-MK `additionalRoles` (`src/lib/memberRoles.ts`):
  - Non-generic `duty_desc` from the membership snapshot (excludes plain "חבר כנסת" / "חברת כנסת")
  - Active minister/government titles from `minister_appointments` at `refDate` (uses `duty_desc`, else office name; prefixes `מ"מ` when `is_acting`)
  - Shown in the desktop tooltip below the faction name, joined with ` · ` when multiple

### Coalition data (future)

Historical terms typically lack `knesset_factions.is_coalition`. Until backfilled:
- Hemicycle uses faction-only layout (no left/right bloc split)
- Center counter shows neutral ring + loaded member count
- `bloc` sort option is hidden in the member list

When coalition flags are added per faction per term, the page auto-detects them and restores the split layout + donut.

## Parliament Grid Layout

### Grid mask (17 × 15)

Fixed `SEAT_GRID` in `src/lib/hemicycle.ts`: 15 rows × 17 columns. Each cell is `'X'` (seat) or `'.'` (empty). Seat pitch is **40×33** px (width × height) so the SVG silhouette is wider than tall. Wing vs arc regions use `LEFT_WING_MAX_COL = 3` and `RIGHT_WING_MIN_COL = GRID_COLS - 4` (outer four columns on each side).

- **Total seats** — 120 (`'X'` cells)

### Bloc assignment (when `hasCoalitionData`)

1. Group MKs by faction
2. Sort factions: coalition first, then by seat count descending; same for opposition
3. Split seats left-to-right: leftmost `coalitionCount` seats = coalition, rest = opposition
4. Fill each side wing-first, bottom-up, keeping factions contiguous

### Faction-only assignment (when `!hasCoalitionData`)

1. Group MKs by faction, sort by seat count descending
2. Split factions into two halves by cumulative seat count (~50/50)
3. Fill left half with the same wing/arc ordering as coalition side; fill right half with opposition-side ordering (identical geometry to the current Knesset layout, without coalition labels)

## Component Specs

### MKDot

- Border: `2.5px solid factionColor` (DB color or hash-derived HSL)
- Interior: clipped `<image>` when `image_url` exists; else initials on 20% tint
- Hover: scales to 1.15× for every dot in the hovered member’s faction (`factionName` match); tooltip still shows the individual member under the cursor
- **Loading / entrance animation:** while the Knesset list or selected-term members are loading, `KnessetHemicycle` shows the standard page skeleton shimmer panel instead of rendering animated placeholder seats. When member data finishes loading, the real SVG mounts and each dot fades/scales in sequentially via CSS (`mk-dot-reveal`, 520ms, stagger 14ms). Reveal order from `SEAT_REVEAL_ORDER` in `hemicycle.ts` — left wing bottom-up (starting bottom-left), then the shared top arc left-to-right, then the right wing top-to-bottom. Respects `prefers-reduced-motion`.

### CenterCounter

- **With coalition data:** white disc with drop shadow; two-tone ring starting at 6 o'clock (coalition `#5C63E3` left arc, opposition `#FFC25E` right arc); fraction-style text — colored `{coalition}/{opposition}` on top (coalition num larger, italic black slash, opposition num slightly smaller), black divider line, large bold total below
- **Without coalition data:** single neutral grey ring, large total count, label **הכנסת**
- **Hemicycle hover:** when the user hovers an MK dot and coalition data exists, a blurred halo behind the white disc glows in the hovered member's bloc color (coalition or opposition); fades out when hover ends
- **Entrance animation:** gently scales/fades in when the top-arc reveal pass begins (`ARC_REVEAL_START_INDEX × SEAT_REVEAL_STAGGER_MS` delay)

### Tooltip

- Desktop only (HTML overlay, not shown on touch)
- Header: photo/initials, name, faction
- When `additionalRoles` is non-empty: role line below faction (e.g. שר האוצר, ראש הממשלה, יו"ר הכנסת)
- Details: cumulative tenure summary, first elected year

### FactionList

- Section title: **חברי הכנסת ה-{n}** via `formatKnessetMembersTitle()` (updates with the title picker). The section sits in an `hm-gov-board` block under the hero; its styles are unchanged from the old page.
- Sort options: `parties`, `tenure`, `name`, `firstElected`; `bloc` only when `hasCoalitionData`
- `tenure` and `firstElected` render a table (photo, name + faction, days, years, first-elected year). At 640px and under each row becomes a card: photo and name on top, then the three figures side by side in grey boxes with small labels (ימים בכנסת, שנים בכנסת, בחירה ראשונה) from `data-label`. The figure the list is sorted by gets a light-blue box (`is-sorted`). The page never scrolls sideways. From 641px up the table keeps its rows: the photo column is 72px, the name and three figure columns share the rest equally (`table-layout: fixed`), and every header and cell is centered.
- Sort select uses the same custom inset arrow and RTL inline-end padding as the header picker.
- If user had `bloc` selected and switches to a term without coalition data, sort resets to `parties`

## State Management

| State | Source |
|-------|--------|
| `knessets` | `useKnessetList` hook |
| `selectedKnesset` | `KnessetPage` local state (defaults to active term) |
| `members`, counts, `hasCoalitionData`, `factionGroups` | `useKnessetMembers(selectedKnesset)` |
| `loadedTermId` | `useKnessetMembers` guard that keeps the selected term in loading state until its own fetch resolves |
| `sortMode` | `KnessetPage` local state (`useState<MemberSortMode>('parties')`) |
| `hoveredMember`, tooltip position | `FactionList` local state |
| Loading | faction skeletons while the Knesset list loads, member data loads, or the selected term does not match `loadedTermId` |
| Error | Hebrew message: `לא ניתן לטעון את נתוני הכנסת` |

## Edit Page (`/knesset/edit`)

Password-gated private tool for running the Knesset OData sync pipeline, editing MK person and faction links, and editing manually curated faction metadata. App Router file order handles `/knesset/edit` vs `/knesset` (static `edit/` segment vs `src/app/knesset/page.tsx`).

### Routes & files

| Route | File | Role |
|-------|------|------|
| `/knesset/edit` | `src/views/KnessetPipelineEditPage.tsx` | Password gate, status panel, pipeline runner, MK editor, faction editor |
| | `src/views/KnessetPipelineEditPage.css` | Status grid, pipeline stage rows, faction edit styles |
| | `src/app/knesset/edit/page.tsx` | App Router wrapper + metadata |
| | `src/components/knesset/KnessetEditGate.tsx` | Password form; checks the typed password on the server |
| | `src/components/knesset/KnessetPipelinePanel.tsx` | Dev-only sync stages 1–6 + post-sync scripts |
| | `src/hooks/useKnessetFactions.ts` | Faction list for selected Knesset term |
| | `src/lib/runKnessetPipeline.ts` | Dev API client for status, stages, faction links, images |
| | `src/lib/knessetEditSession.ts` | Stores the typed password in `sessionStorage` and sends it as a header. Does not read env |
| | `src/components/knesset/KnessetMemberEditor.tsx` | MK list, search, no-faction filter, person + faction form |
| | `src/hooks/useKnessetMembershipEdits.ts` | Memberships + person fields for the selected term |
| | `src/lib/updateKnessetMember.ts` | API client for MK saves and photo upload (dev and production) |
| | `src/lib/updateKnessetFaction.ts` | API client for faction metadata saves (dev and production) |
| | `src/server/knessetEditAuth.ts` | Server-only secret check (`timingSafeEqual` on SHA-256 digests, delay on failure) |
| | `src/app/api/knesset/[...path]/route.ts` | Data edits in every environment; Python handlers in `Layer 1 - Gathering Data/knesset/` stay behind `assertPipelineEnabled` |
| | `src/server/apiCommon.ts` | Shared pipeline API helpers (Python spawn, JSON responses) |
| | `Layer 1 - Gathering Data/knesset/run_knesset_pipeline_api.py` | JSON API for pipeline subcommands |

### Auth

Writes from this page are allowed in production. The password is not compared in the browser and is not read from `NEXT_PUBLIC_*`.

- Server env, first non-empty wins: `KNESSET_EDIT_SECRET`, then `PIPELINE_EDIT_SECRET`, then `ELECTIONS_EDIT_SECRET`, then legacy `VITE_KNESSET_EDIT_SECRET`. Set `KNESSET_EDIT_SECRET` in Vercel Production to the password Amir types. Do not set `NEXT_PUBLIC_KNESSET_EDIT_SECRET` — `next.config.ts` no longer copies the knesset password into the client bundle, and the write check ignores `NEXT_PUBLIC_*`.
- If none of those server-only names are set, every write returns 503 `חסר KNESSET_EDIT_SECRET בשרת`.
- The form posts `POST /api/knesset/verify-edit-access` with header `x-knesset-edit-secret`. A match stores the typed password in `sessionStorage` under `knesset-edit-secret` (not the shared `pipeline-unlocked` flag). Later saves send that same header.
- Comparison hashes both strings with SHA-256 and uses `crypto.timingSafeEqual`. A wrong password waits 500ms before 401 `אין הרשאה לערוך`.
- `SUPABASE_SERVICE_KEY` is read only on the server (`getServiceEnv`). The browser bundle does not receive it.
- Person, photo, and faction-metadata routes (`verify-edit-access`, `update-member`, `upload-member-image`, `update-faction`) skip `assertPipelineEnabled`. Python routes (status, sync stages, site-update, faction link preview/apply, static image sync) still require `pipelineApisEnabled()` (`NODE_ENV=development` or `ENABLE_PIPELINE_API=1`).

### Status panel

On unlock, loads table row counts, `membershipsMissingFaction`, last pipeline run time, and **last run summary** (inserted vs updated per stage/table) via `GET /api/knesset/status`. Summary is persisted in `pipeline_last_run.json` when sync stages, faction-link apply, or image sync complete. **רענן סטטוס** refetches after pipeline runs.

### Pipeline panel (dev only)

When `isDev` is true, the **צינור נתונים** panel runs OData sync:

| Stage | Label | Script step |
|-------|-------|-------------|
| 1 | כנסות | `sync_knessets` |
| 2 | אנשים | `sync_people` |
| 3 | סיעות | `sync_factions` |
| 4 | משרדים | `sync_offices` |
| 5 | ממשלות | `sync_governments` — creates a missing `GovernmentNum`, sets `is_active`, closes the previous row |
| 6 | חברויות ומינויים | `sync_positions` — snapshots diffs into `pending_site_update.json` |
| 7 | יצירת עדכון | `emit_knesset_run_update` from pending diffs → homepage `site_updates` (editable in UI) |

- **התחל סנכרון מלא** runs stages 1–7 sequentially via `POST /api/knesset/pipeline/stage`
- Stage 6 no longer emits the ticker itself in the edit UI — it only records membership/appointment field diffs. Stage 7 generates the Hebrew headline and shows an editable textarea (**שמור כותרת** → `POST /api/knesset/site-update`). CLI / GitHub Actions `load_all_knesset_data.py` (`sync_all`) still emits immediately after positions sync when membership/appointment fields changed (see [PiplinesPage.md](./PiplinesPage.md))
- Production schedule: daily midnight Israel via `.github/workflows/knesset-pipeline.yml` (writes are insert/update-only; unchanged rows skipped; curated faction fields never overwritten). `knessets.is_active` follows OData `IsCurrent` (the previous active row is cleared first because only one active knesset is allowed). `governments.is_active` follows the highest `GovernmentNum` on an `IsCurrent` ministerial position. There is no `KNS_Government` entity. A missing number is inserted (`start_date` = earliest ministerial `StartDate`, `knesset_id` = that appointment's Knesset). An existing `knesset_id`, `start_date`, or `end_date` is not overwritten; a null `end_date` is filled when that government is no longer current. Offices mirror `KNS_GovMinistry` (`name` on insert only; a ministry missing from a non-empty feed is closed). Minister appointments copy official dates and `IsCurrent`; `is_acting` is set only on insert. OData uses `https://knesset.gov.il/Odata/ParliamentInfo.svc` via `odata_client.py` (`curl_cffi` Chrome TLS impersonation to reduce WAF blocks from GitHub Actions IPs). If OData still returns HTML, falls back to matching Hasadna CSV dumps (cached per run)
- Official MK `FactionID` often arrives on faction-member/chair rows (`PositionID` 54 = חבר/ת סיעה, 48 = יו"ר סיעה), not on the MK seat rows (`PositionID` 43 / 61), which may publish `FactionID=null` (verified for Knesset 26: 120 current MKs null on the seat, covered by ~120 current 54/48 rows). `sync_positions` resolves the official OData `FactionID` from the MK seat when present, otherwise from those faction-member/chair rows for the same `PersonID`+`KnessetNum` (prefer `IsCurrent`, else latest `StartDate`). That official value overwrites provisional election-list links and manual `/knesset/edit` factions and clears `faction_id_provisional` / `faction_id_manual`. Incremental runs pass the IsCurrent-merged position feed as the faction lookup so a 54/48 update still refreshes the membership when the MK seat row is absent from the watermark batch.
- When no official `FactionID` is available yet, the sync fills `knesset_memberships.faction_id` for the active Knesset from the election that seats that Knesset (`election_candidates` → `election_parties` → current-Knesset `knesset_factions`) and sets `faction_id_provisional`. Faction titles match across final letters, punctuation (`ישר!`), leadership phrases, and a shared leading name (ש״ס / התאחדות הספרדים). If the membership person is a second `people` row for the same list name, and the list row has no different `knesset_person_id`, that list is used. An official (non-provisional) `faction_id` is never replaced by the fallback. A row with `faction_id_manual` (set from the MK editor) is also left alone by the fallback, including a deliberate null. Apply `schema_knesset_membership_faction_provisional.sql` before the first run that should store the provisional flag, and `schema_knesset_member_edits.sql` before manual MK saves.
- Stage-6 / CLI site-update diffs use `snapshot_knesset_positions` in `emit_site_updates.py`, which paginates `knesset_memberships` and `minister_appointments` past Supabase’s 1000-row default so Government 38 (and multi-term history) diffs are not silently truncated.
- `check_knesset_consistency.py` warns (non-fatal, exit 0) when an active government exists but no faction of the active Knesset has `is_coalition=true`. Coalition status is not in OData and must be marked on `/knesset/edit` after Government 38 syncs.
- While running, the active stage row is highlighted with a spinner; each stage shows its own elapsed time, and the status line also shows total run time (`usePipelineRunProgress`)
- Per-stage **הרץ** buttons run a single stage. Standalone stage 7 needs a prior stage 6 that left pending changes
- Post-sync: **בדוק קישורי סיעות** / **החל קישורי סיעות** (`fix_faction_links_all` logic)
- **עדכן תמונות** runs `km_images` logic for the active Knesset folder `public/images/KM Images/הכנסת ה{n}` (also accepts `הכנסת ה-{n}`). Files match `people.full_name`, and only people with a membership in that Knesset are updated, because names repeat across terms (two different אלי כהן, two ישראל כץ)

Requires `npm run dev` (or `ENABLE_PIPELINE_API=1`), `SUPABASE_SERVICE_KEY`, and a server-only edit secret (`KNESSET_EDIT_SECRET`, or one of the fallbacks above). The pipeline panel is not rendered when `isDev` is false, and its routes stay closed in production.

### MK editor

After unlock, a **חברי כנסת** section lists every membership of the selected Knesset. The picker defaults to the active term (K26 today) and uses the same Hebrew `<select>` as the faction editor. Search matches `full_name`. **ללא סיעה** keeps only rows whose `faction_id` is null.

Each card edits the person (`full_name`, `gender`, `birth_date`, `email`, `twitter_handle`, `wikipedia_url`, `image_url`) and that membership's faction. The faction dropdown is the factions of the selected Knesset, plus **ללא סיעה**. There is no separate bio column on `people`.

A photo can be pasted as a URL or uploaded (JPEG, PNG, or WebP, up to 4MB). Uploads go to the public Supabase Storage bucket `mk-images`. The public site already renders `people.image_url`, so the hemicycle, committees, and government pages use the new URL with no extra preference logic. Static files under `public/images/KM Images` stay the bulk source; **עדכן תמונות** skips a person whose `manual_fields` includes `image_url`.

Saving a faction sets `faction_id`, `faction_id_provisional=false`, and `faction_id_manual=true`. The nightly provisional matcher and **החל קישורי סיעות** leave that row alone, including a deliberate null. When OData later publishes a `FactionID`, that official value overwrites the manual one and clears `faction_id_manual`. Changed person columns are added to `people.manual_fields` so the person sync does not overwrite them. `is_current` still follows OData.

Apply `schema_knesset_member_edits.sql` before the first save or photo upload. Without it the list still loads and the save returns that instruction.

Saves use the same gate as faction edits: password in `KnessetEditGate`, header `x-knesset-edit-secret`, and `POST /api/knesset/update-member` / `upload-member-image` with the service key. These routes run in production as well as `npm run dev`. The client does not refuse them based on `NODE_ENV`. An official OData `FactionID` still overwrites a faction chosen here and clears `faction_id_manual`. `manual_fields` still lists only the person columns this form changed.

### Faction editor

After unlock, pick a Knesset term (same `<select>` as public page). Each faction card edits **manually curated** fields only:

- `short_name`, `color`, `is_coalition`, `logo_url`

OData-synced `name` and dates are display-only. Saves via `POST /api/knesset/update-faction` (service key) in production and in dev, with the same server secret as MK saves. Active term cards highlight missing `color` or `is_coalition`.

## Verification

```bash
npm run lint
npm run build
npm run dev   # visit /knesset — switch Knesset terms in the header dropdown
npm run dev   # visit /knesset/edit — pipeline (dev) + MK and faction editing
npm run build && npm run start
# production server: POST /api/knesset/update-member without x-knesset-edit-secret → 401
# with the secret and a bad body → 400 (or 503 if SUPABASE_SERVICE_KEY is unset), not the dev-only error
```

Ensure `NEXT_PUBLIC_SUPABASE_ANON_KEY` is set in `.env` before testing live data (legacy `VITE_SUPABASE_ANON_KEY` still mapped in `next.config`). For `/knesset/edit`, set server-only `KNESSET_EDIT_SECRET` and `SUPABASE_SERVICE_KEY`. Do not set `NEXT_PUBLIC_KNESSET_EDIT_SECRET`. `SUPABASE_URL` or `NEXT_PUBLIC_SUPABASE_URL` must be set for writes.
