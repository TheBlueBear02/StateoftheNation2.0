# Knesset Committees Page

> See [ProjectOverview.md](./ProjectOverview.md) for repo structure and [Database.md](./Database.md) for the Committees group schema.

Visualization of committee sittings: pick a committee and session from a WhatsApp-style group list, see MKs around a hollow committee table, and play the transcript as a chat beside the table. The page title (**ועדות הכנסת ה־N** ▾, `CommitteeKnessetTitlePicker`) opens the list of terms and chooses the Knesset. Options are terms that have rows in `knesset_committees` (joined to `knessets`), newest first, including a term whose committees have no sessions yet. Default is the current Knesset when it has committees, otherwise the newest term that does.

Route: `/knesset/committees`  
Shareable deep links: `/knesset/committees?knesset=<number>` (that term's committees), `/knesset/committees?knesset=<number>&committee=<id>` (sessions list), `/knesset/committees?knesset=<number>&committee=<id>&session=<id>` (transcript + table), and the same with `&message=<partId>` (jumps to that speech bubble). `knesset` is `knessets.knesset_number`. Committee, session, and message ids are the internal Supabase PKs. Browser back/forward follows the query. Open Graph / Twitter metadata is generated from those query params (committee name, session number/date, agenda when available), and `og:url` keeps the full deep link so WhatsApp/Facebook do not strip `session` / `message`. The transcript chat header has a **share** button for the session; each MK speech bubble has a small **message share** button (native share sheet, else copy URL).

Status: **frontend MVP live** (schema + ingest + page). Full membership roster around the table; when protocol attendance exists, absentees render gray. Keyword search not built yet.

Homepage section: `CommitteesSection` (`src/components/home/CommitteesSection.tsx`) links here. See [HomePage.md](./HomePage.md).

## Page structure

```
┌──────────────────────────────────────────────────────────────┐
│  Title picker: ועדות הכנסת ה־N ▾  (new-design hero)          │
├────────────────────────────┬─────────────────────────────────┤
│  CommitteeTable            │  Chat panel (one of):           │
│  (always on desktop;       │  1) committee group list        │
│   empty until session)     │  2) session list (+ back)       │
│                            │  3) transcript chat (+ back)    │
└────────────────────────────┴─────────────────────────────────┘
Desktop: title + empty table left + chat/list right always; seats appear when a session is open.
Mobile: compact title, then chat/list right under it (no gap), above the table; chat is full-bleed (no side padding) and `70dvh` tall. Compact blue chat header (tighter padding, single-line title/subtitle with ellipsis). Table section is full width with auto height (hidden until a session is selected; scroll below chat when open). Committee names wrap fully (last-session date moves under the title).
```

`DataFreshness` (`src/components/DataFreshness.tsx`) under the title shows when the pipeline last finished a successful sync (`pipeline_runs`, action `sync*`), for the current Knesset only. The server sends the date; the browser turns it into "עודכן לפני 5 שעות".

## Files

| File | Role |
|------|------|
| `src/app/knesset/committees/page.tsx` | Dynamic metadata + view (OG/Twitter share image: `public/images/Knesset Committees/knesset-commiettees-thumbnail.png`) |
| `public/images/Knesset Committees/knesset-commiettees-thumbnail.png` | Link-preview thumbnail for `/knesset/committees` |
| `src/views/KnessetCommitteesPage.tsx` | Shell, chat nav, Play state, MK selection |
| `src/views/KnessetCommitteesPage.css` | Page + table + chat + picker styles |
| `src/components/knesset/CommitteeTable.tsx` | SVG table + seats |
| `src/components/knesset/CommitteeChatPicker.tsx` | WhatsApp-style committee / session lists |
| `src/components/knesset/CommitteeTranscriptChat.tsx` | Full transcript as chat messages + play controls + AI summary + session share |
| `src/app/api/knesset/committee-session-summary/route.ts` | OpenAI short session summary (agenda + discussion + votes) |
| `src/lib/committeeShare.ts` | Deep-link path builder + `sharePageLink` (native share / clipboard) |
| `src/lib/loadCommitteeShareMeta.ts` | Server metadata for committee/session share URLs |
| `src/lib/committeeTypes.ts` | Shared TS types |
| `src/lib/committeeTableLayout.ts` | Seat placement around the table |
| `src/lib/committeeSpeakerMatch.ts` | Match parts → seated MKs by person_id / header |
| `src/hooks/useCommitteeSessionKnessets.ts` | Knessets that have committees, for the title picker |
| `src/lib/committeeKnessetOptions.ts` | Distinct knessets from committee rows, default term |
| `src/hooks/useKnessetCommittees.ts` | Every committee of the selected Knesset, with ready-transcript counts when any exist |
| `src/hooks/useCommitteeSessions.ts` | Sessions (+ transcript filter) |
| `src/hooks/useCommitteeMemberships.ts` | Active members for session date |
| `src/hooks/useCommitteeAttendance.ts` | Session attendees from `נכחו` parse |
| `src/hooks/usePersonFactions.ts` | Person → faction name as of session date |
| `src/hooks/usePersonTenures.ts` | Person → days/years in Knesset for seat tooltips |
| `src/hooks/useCommitteeTranscript.ts` | Transcript + ordered parts |
| `src/components/knesset/Tooltip.tsx` | Shared MK hover card (photo, name, party, tenure) |

Linked from the homepage committees section, its fast facts and the 404 page. Sitemap includes `/knesset/committees`. Share previews (Open Graph / Twitter) use `knesset-commiettees-thumbnail.png` (1060×739). New design shell (same as `/knesset`): `.hm .hm-gov-page` wrapper, `HomeHeader`, a `hm-gov-hero` whose H1 is the Knesset title picker (`hm-gov-pick` styles), and `SiteFooter`. No breadcrumb and no subtitle.

## Behavior

### Chat navigation (WhatsApp groups)
- **Committees list** (default): every `knesset_committees` row for the selected Knesset, including committees with no sessions or transcripts. Sorted **ועדה ראשית first**, then other types; within a type by **latest ready-transcript session** (newest first; committees with none sort last, then by Hebrew name). Each row shows:
  - top-left: blue circle badge with ready-transcript **session count** (white number)
  - under title: **ישיבה אחרונה:** + date only when a ready transcript exists; otherwise **אין עדיין פרוטוקולים**. The count badge is hidden at zero.
  - avatar: **chair photo** when available (else committee initials); no יו״ר name line
  - committee type (**ועדה ראשית** / **משנית**) sits beside the committee name
- Click committee → **sessions list** for that committee (ready transcripts only), with header **back** to committees. URL updates to `?committee=<id>`. If that list is empty, the panel says **אין עדיין פרוטוקולים לוועדה זו** and, when memberships exist, lists the current members (chair marked יו״ר).
  - Session row title = **סדר היום** when available (up to 2 lines, then ellipsis); otherwise **ישיבה N**. Datetime (**day · time · date**) under the title; **message count** (transcript parts) as a muted badge at the bottom-left of the row. Avatar still shows the session number.
- Click session → **transcript chat** + committee table; chat header has **back** to sessions and a **share** button for the session deep link. URL updates to `?committee=<id>&session=<id>`.
- Opening a shared URL restores the matching committee list / sessions list / transcript view once data loads. Session deep links stay on the transcript shell while sessions load (do not flash the picker). `useCommitteeSessions` reports `loading` until data for the requested committee arrives — avoids a race that used to strip `session` from the URL when `sessions=[]` and `loading=false` on the first render after selecting a committee.
- Chat header subtitle on desktop: **day · time · date · פרוטוקול ישיבה N** (RTL — datetime on the right). On mobile: **day · time · date** only.
- The **title picker** above the stage picks the term (`?knesset=<number>`); it is disabled when only one term has committees. Changing it clears the committee, session, and message. There is no ועדה/ישיבה dropdown; those stay in the chat lists.

### Table
- Always visible on desktop (empty wood ring when no session is selected, with hint above: בחרו ישיבת וועדה על מנת להראות את המשתתפים מסביב לשולחן). Table is vertically centered with the chat box, then nudged slightly up (`translateY(-28px)`) so the **ועוד N חברי ועדה…** overflow note still sits within the chat column height. Hint is absolutely positioned above the ring so selecting a session does not shift the table. On mobile, shown only while a session transcript is open.
- Vertical (portrait) **hollow racetrack** — thick polished dark-brown wood ring with straighter long sides and rounded ends (less elliptical), open center.
- **Chair** at the head (top); **מנהל/ת הוועדה** (left) and **יועמ״ש** (right) staff seats flank them on the MK orbit (same seat size, photo radius ~28, solid grey ring — no dashed outline). Circles show the role labels **מנהל/ת** / **יועמ״ש** (not name initials). Names come from the protocol **מנהל(ת) הוועדה** / **ייעוץ משפטי** blocks: **click selects them**, highlights their chat bubbles (same as MKs), and the seat lights up during Play.
- **Full membership roster** around the table. All MK seats use a **grey ring**; when `knesset_committee_session_attendance` has rows for the session (parsed from protocol `נכחו` + `חברי הכנסת`), members not listed as present keep their seat with a **gray photo**; **guest MKs** listed under `חברי הכנסת` who are not committee members are still added in color. Without attendance data, everyone renders normally.
- Remaining members distributed around the oval rim (cap ~22; overflow note), clockwise from the top-right (just past יועמ״ש) ordered by **session message count** (most speeches first). Ties break by committee membership (חברי ועדה before guest MKs), then attendance (present before absent), then seat role, then Hebrew name. Quiet / unmatched speakers end up toward the left side near מנהל/ת.
- Seat photo circles mount only after memberships + attendance + transcript are ready (final orbit order), then **pop in** once with a short scale+fade staggered **clockwise from the chair** (by seat angle, not array order). Enter class clears on `animationend`; new session remounts via `enterKey`. Honors `prefers-reduced-motion`.
- Click MK → selects them (blue-dark ring), highlights their chat messages, jumps chat to their first message. Click again clears selection.
- Hover MK seat → blue ring (no scale); tooltip appears centered **above** the seat photo with name, party, committee role (if any), and Knesset tenure (days/years + first elected year when known).
- Speaker attribution only uses `person_id` when that person is on the session roster (membership + attendance guests). Global ingest matches for people who were not at the sitting are ignored; the chat falls back to the protocol `speaker_header` text.
- Consecutive Hasadna parts whose `speaker_header` is not a credible speaker turn (sentence fragments like "ואני אומר לבנימין נתניהו", tiny OCR stubs of 1–2 letters) are **merged** into the previous speech bubble so one oration stays one message. Credible headers include role-prefixed speakers, seated MKs, multi-word Hebrew names, and **single first names** (e.g. guest "דובי") of 3–14 Hebrew letters — those stay as their own bubbles.
- During **Play**, the currently speaking MK’s seat gets a **blue** ring.

### Transcript chat
- Preamble / staff / **סדר** / **סדר היום** / **סדר-היום** blocks use WhatsApp **protocol notice** cards: centered pale-yellow rounded rectangles with lower opacity (**not clickable**). Detection normalizes bidi/niqqud and matches any header starting with סדר (also מסדר היום).
- **נכחו**, **חברי הכנסת**, **ייעוץ משפטי**, and **מנהל/ת הוועדה** roster cards are **omitted** from the chat (presence / staff seats are shown on the table). Named speech turns by those staff still appear and link to the seats.
- **Play** keeps yellow protocol/meta cards visible from the start, then **pops** real speech messages from the first MK part onward every **3s**. **Pause** then **Play** resumes from the same message; restart from the first speech only after the run finishes.
- Transcript thread is **virtualized** (`@tanstack/react-virtual`) so long sittings (3000+ parts) only mount visible rows; Play/jump use `scrollToIndex`. Meta detection uses a precomputed first-speech index (no O(n²) scans).
- Bottom composer floats over the WhatsApp wallpaper (transparent footer): white rounded pill with **session word search** + match count, **prev / play / next** on the visual-left of the pill, and a blue circular **AI** button to the left of the pill. Clicking AI calls `POST /api/knesset/committee-session-summary` (OpenAI, needs `OPENAI_API_KEY` + `SUPABASE_SERVICE_KEY` to persist). If `knesset_committee_session_transcripts.ai_summary` already exists for the session, that cached text is returned (`cached: true`) with no new model call; otherwise a short Hebrew paragraph is generated starting with **בישיבה זו** (no date/time/session-number preamble), covering סדר היום + main discussion points + votes when present, saved on the transcript row, and shown in a card titled **סיכום הישיבה בAI**. Long transcripts are capped at ~55k chars by keeping the **start + end** (middle dropped) so late **votes** still reach the model. Search highlights matching text and dims non-matches.
- Header uses site blue with **back**, title = committee name, subtitle = **day · time · date · פרוטוקול ישיבה N** (mobile: datetime only).
- The leading untitled protocol preamble card is omitted from the chat.
- Active speech bubble gets a blue ring only after Play / bubble click / prev-next (nothing highlighted on session load, except message deep links). Clicking an MK speech bubble jumps Play to that ordinal (protocol notice cards do not).
- Each MK bubble has a small share control (visible on bubble hover) that builds `?committee=&session=&message=<part.id>`; opening that URL restores the session and scrolls/highlights that bubble once parts load. Protocol notice cards are not shareable.
- Each MK bubble shows **name + faction/party** on one row.
- With an MK / יועמ״ש / מנהל/ת selected: their bubbles stay emphasized, others dim; footer **prev/next** jump only among that speaker’s messages; clear filter with the **X** on the filter bar.

## Data queries

1. The Knesset title picker reads distinct `knessets` joined from `knesset_committees` (not from sessions). The committee list is every `knesset_committees` row for that `knesset_id`. Ready transcripts still supply the session **count** and **latest `start_at`**; committees with none stay in the list with count 0. Current **chair** (name + photo) comes from memberships (`seat_role = chair`) for every listed committee. Sort **ועדה ראשית** first, then by latest session descending. If the selected term has no committee rows, the list says `אין ועדות לכנסת זו`.
2. Sessions for `committee_id`; mark `hasTranscript` via ready transcripts for those session ids (chunked `.in`). Fetch first `סדר היום` part body per session for the sessions list subtitle, and exact `knesset_committee_transcript_parts` counts per session for the message badge.
3. Memberships for committee, filtered to session date; join `people`. Enrich with factions (`usePersonFactions` — when several memberships cover the session date, the highest Knesset number wins) and tenure (`usePersonTenures` from `knesset_memberships`).
4. Attendance for `session_id` (when present, absentees are grayed; guests may be added).
5. Transcript by `session_id` + parts ordered by `ordinal`, join `people`. Parts are **paged** in chunks of 1000 (PostgREST default cap) so long sittings keep the full protocol through `הישיבה ננעלה`, not only the first ~1000 turns. Session-list message badges use an exact DB count, which previously looked higher than the chat until paging was added.

## Ingest

**Script:** `Layer 1 - Gathering Data/knesset/load_knesset_committees.py`  
**Self-parse helper:** `Layer 1 - Gathering Data/knesset/committee_protocol_parse.py`  
**Schema:** `Layer 1 - Gathering Data/knesset/schema_knesset_committees.sql`  
**Agenda items:** `Layer 1 - Gathering Data/knesset/schema_knesset_committee_session_items.sql` (apply in the SQL editor before the first item sync; the workflow does not apply it)  
Daily via `.github/workflows/knesset-pipeline.yml` (50 newest missing transcripts/run; installs `antiword`; passes `OPENAI_API_KEY`). **Default path is Knesset-only** (Hasadna dumps are stale for committees) and targets the current Knesset: OData `IsCurrent`, else `knessets.is_active`. Pass `--knesset <number>` only for a one-off backfill. After a committees sync of the current term, `is_current` is cleared on committees that belong to any other Knesset. After a successful run that inserted new committees, sessions, transcripts, or agenda items, `emit_committees_run_update` writes a homepage ticker row linking to `/knesset/committees`. The workflow then runs `check_knesset_consistency.py`, which records a `pipeline_runs` row (`action=consistency-check`) and fails the job if OData's current Knesset, current committees, the current government number, an active government with no open ministers, or current-Knesset agenda items for sessions already stored disagree with the DB. A missing `knesset_committee_session_items` table also fails the job (apply `schema_knesset_committee_session_items.sql` first). Null `faction_id` on the current Knesset is a warning while `knessets.start_date` is less than 14 days ago (`NULL_FACTION_GRACE_DAYS`), and while `NULL_FACTION_WARN_ONLY` is true; after that it fails the job again. Missing `is_coalition` flags on the active Knesset while a government is active are always a non-fatal warning (manual after sync). Warnings are still logged and stored on the run row.

**Default ingest (Knesset-first):**
1. OData `KNS_Committee` / `KNS_CommitteeSession` via `odata_client.py` (`curl_cffi` Chrome impersonation). If GitHub Actions IPs are WAF-blocked, falls back to Hasadna CSV mirrors for those entities (cached per run).
2. **Session-scoped** OData `KNS_DocumentCommitteeSession` (`CommitteeSessionID eq … and GroupTypeID eq 23`) for protocol FilePaths on sittings still missing a DOC/DOCX — capped by `--odata-doc-session-cap` (default **400**). Never full-scan the entity. Same WAF → Hasadna dataservice CSV fallback.
3. Download DOC/DOCX from `fs.knesset.gov.il` and self-parse speakers (`source=parsed_file`, needs `antiword` for `.doc`).
4. Sessions without a protocol DOC URL are skipped until Knesset publishes one (often days/weeks after the sitting).
5. **Memberships are skipped** unless `--use-hasadna` — OData `CommitteeID` is empty for K20–25. Existing roster rows stay as last synced; UI attendance still updates from protocol `נכחו` / `חברי הכנסת`.
6. **Agenda items** (`KNS_CmtSessionItem`) for the current Knesset only, after the other steps. The entity has no Knesset number, so the sync loads that term's `CommitteeSessionID`s and requests items for those sessions in batches. `ItemID` and `ItemTypeID` are stored as-is (no bills table yet), with type and status names from `KNS_ItemType` and `KNS_Status` when the lookup has the id. Incremental via `pipeline_sync_state` resource `committee_session_item` (watermark minus 6 hours). A full re-read runs when there is no watermark, on Friday in Asia/Jerusalem, with `--full`, or with `--backfill`. `--full` does not ignore the session checkpoint. An item whose session is not in the database is logged and skipped, and the item watermark stays put. Older terms are not loaded, including a `--backfill --knesset 25` run. `--dry-run` prints OData counts and does not connect to the database. Per-MK votes on these items are not in the API. The page still shows סדר היום from the protocol text; these rows are the structured OData agenda and are not rendered yet.

**Legacy:** `--use-hasadna` also pulls Hasadna pre-parsed protocol text/parts when no DOC exists. Job timeout is **180** minutes.

### Targeted fetch (committee + day)

To pull all sittings for a committee on a calendar day without waiting for the daily newest-50 batch:

```bash
cd "Layer 1 - Gathering Data/knesset"
python load_knesset_committees.py --committee "ועדת הכספים" --date 2024-03-12
```

- `--committee` — Hebrew name (exact, else unique case-insensitive substring) **or** numeric `knesset_committee_id`
- `--date YYYY-MM-DD` — sitting day in **Asia/Jerusalem** (matches `start_at` on that calendar day). **All** sessions that day are fetched.
- `--session-oid` — optional: pin a single Knesset `CommitteeSessionID` instead of every sitting that day
- With `--table all` (default) + both flags: runs **sessions → documents → transcripts** only (skips committees/memberships refresh). `--transcripts-limit` is ignored.
- Transcript-only if metadata already synced: `--table transcripts --committee … --date …`
- Default `--transcripts-mode missing` skips sittings that already have a ready transcript; use `--transcripts-mode all` to re-parse.
- `--table memberships` requires `--use-hasadna` (no Knesset OData seat source).
- Needs `SUPABASE_URL` + `SUPABASE_SERVICE_KEY` in `.env`, and `antiword` (or WSL) for `.doc` self-parse.

Attendance is extracted from transcript parts with headers `נכחו` (committee members) and `חברי הכנסת` (guest MKs who are not committee members) whenever transcripts are synced, and can be backfilled with:

```bash
python load_knesset_committees.py --table attendance
```

The UI merges those attendance rows onto the table even when the person is not in `knesset_committee_memberships`.

## Out of scope (later)

- Keyword search (FTS on parts already indexed)
- Timed audio sync (`start_offset_ms`)
- Rendering `knesset_committee_session_items` on the session list (the chat still uses the protocol סדר היום text)
- Per-MK committee votes — not published by the OData API
