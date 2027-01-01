# Database Schema — מצב האומה

Reference doc for all Supabase tables. Covers what each table stores, where its data comes from, which fields matter, and how tables relate to each other. Read alongside [ProjectOverview.md](./ProjectOverview.md).

---

## Overview

The schema is split into these logical groups:

| Group | Tables | Status |
|-------|--------|--------|
| **Knesset** | `people` · `knessets` · `knesset_factions` · `knesset_memberships` | Live — powers the Knesset page |
| **Committees** | `knesset_committees` · `knesset_committee_memberships` · `knesset_committee_sessions` · `knesset_committee_session_items` · `knesset_committee_session_documents` · `knesset_committee_session_transcripts` · `knesset_committee_transcript_parts` · `knesset_committee_session_attendance` | Live — ingest + `/knesset/committees` |
| **Government** | `governments` · `offices` · `minister_appointments` | Seeded — powers the Government page |
| **KPI data** | `indexes` · `index_data` | Live — `/government/dashboard` |
| **Elections** | `elections` · `election_parties` · `election_candidates` · `raw_candidate_lists` · `dream_cabinet_picks` | Live — `/elections`, party detail, lists game, dream government, edit |
| **Polls** | `polls` · `poll_results` · `poll_aggregates` · `poll_party_aliases` · `party_lineage` · `raw_poll_rows` · `pipeline_sync_state` · `pipeline_runs` · `pollster_house_effects` · `poll_publishers` · `pollsters` | Live — `/elections/polls`, `/piplines` |
| **Site** | `site_updates` | Live — homepage news strip |

All data is populated and kept current by Python scripts in `Layer 1 - Gathering Data/` using `SUPABASE_SERVICE_KEY` (bypasses RLS). The public site reads via the anon key (SELECT only). The password-gated editor at `/elections/edit` writes through Next Route Handlers (`/api/elections/update-candidate`, `/api/elections/delete-candidate`, `/api/elections/unlink-candidate-person`, `/api/elections/update-party`) that use the service key server-side and require `x-elections-edit-secret` / `x-pipeline-edit-secret` — not through anon UPDATE. `/knesset/edit` writes the same way through `/api/knesset/update-member`, `/api/knesset/upload-member-image`, and `/api/knesset/update-faction`, authorized by server-only `KNESSET_EDIT_SECRET` (`x-knesset-edit-secret`). Dream-government pick upserts use a **public** service-role API (`/api/elections/dream-government/submit`) with an anonymous `client_id` (no edit secret).

---

## Entity Relationship Summary

```
people ──────────────────┬── knesset_memberships ── knessets
        │                │         └── knesset_factions
        │                │
        ├── knesset_committee_memberships ── knesset_committees ── knessets
        │         │                              └── knesset_committee_sessions
        │         │                                        ├── agenda items
        │         │                                        ├── documents
        │         │                                        ├── transcripts ── transcript_parts
        │         │                                        └── attendance
        │         └── (transcript_parts.person_id)
        │
        ├── minister_appointments ── governments ── knessets
        │         └── offices
        │
        └── election_candidates ── election_parties ── elections
                                          └── knesset_factions (post-election)

dream_cabinet_picks ── elections / election_candidates / people / election_parties

raw_candidate_lists ──► election_candidates  (via pipeline)

polls ── poll_results ── election_parties
poll_aggregates ── election_parties
raw_poll_rows ──► polls  (via pipeline)
poll_party_aliases ── election_parties
party_lineage ── election_parties

offices ── indexes ── index_data
```

---

## Knesset Group

### `people`

The central person record. Every MK, minister, and election candidate across all Knessets resolves to a row here.

| Column | Type | Description |
|--------|------|-------------|
| `id` | bigint | Primary key |
| `full_name` | text | Full Hebrew name — "FirstName LastName" format |
| `knesset_person_id` | integer | Official ID from the Knesset OData API (`KNS_Person.PersonID`). UNIQUE. Used as the stable cross-reference key. |
| `birth_date` | date | May be null — not all persons have it in the Knesset API |
| `gender` | text | `"זכר"` or `"נקבה"` — sourced directly from `KNS_Person.GenderDesc` |
| `image_url` | text | Photo URL. Static KM Images sync writes a GitHub raw URL. A photo uploaded on `/knesset/edit` is a public `mk-images` Storage URL. The site renders this column as-is. |
| `email` | text | From Knesset OData |
| `twitter_handle` | text | Manual / Wikidata enrichment |
| `wikipedia_url` | text | `fetch_candidate_wiki_urls.py` (Stage 6) / manual |
| `wikidata_id` | text | Wikidata Q-id (e.g. `Q12345`) — UNIQUE when set. Filled by `enrich_wikidata.py` (Stage 2) when null; never overwritten. |
| `is_current` | boolean | Whether the person is a current MK — from `KNS_Person.IsCurrent` (OData mirror). Public pages do **not** rely on this; they use membership/appointment date ranges. |
| `manual_fields` | text[] | Columns edited on `/knesset/edit`. The person sync leaves those columns unchanged. `image_url` in the list is also skipped by the static KM Images matcher. Migration: `knesset/schema_knesset_member_edits.sql`. |
| `created_at` | timestamptz | Row creation timestamp |

**Data source:** `load_all_knesset_data.py` → Knesset OData `KNS_Person`. Enriched by `enrich_wikidata.py` for election candidates (including `wikidata_id`). Upserted on `knesset_person_id`. A new OData `PersonID` is attached to an existing election-candidate row when the normalized name is unique across `people`, that row has no `knesset_person_id`, and gender/birth date do not conflict. Token / middle-name matches are not auto-linked. Two different `knesset_person_id` values are never treated as the same person. The link update and the later upsert omit null OData fields, so a stored `image_url`, `manual_fields` value, `birth_date`, `gender`, `email`, or `full_name` is not cleared. The person sync does not send `image_url` or `manual_fields`.

**Notes:**
- `knesset_person_id` is null for persons created by the election pipeline (new candidates never in a Knesset). These rows are created by `resolve_candidates.py` with only `full_name` set. Replacement MKs who were already on the 2026 list are linked onto that row instead of inserting a second `people` row. Existing duplicate pairs are merged by reviewed SQL (`merge_duplicate_people_k26.sql`, `merge_duplicate_people_k26_replacements.sql`); the loader does not delete `people` rows.
- `wikidata_id` is the stable external person key when no Knesset ID exists; format CHECK `^Q[0-9]+$`.
- `gender` uses Hebrew labels directly — never mapped from a numeric ID. The Knesset API's `GenderID` values (250, 251, 252) are not meaningful; use `GenderDesc`.

---

### `knessets`

One row per Knesset term (הכנסת ה-1 through the current Knesset).

| Column | Type | Description |
|--------|------|-------------|
| `id` | bigint | Primary key |
| `knesset_number` | integer | Knesset number (1–25+). UNIQUE. |
| `knesset_name` | text | Hebrew name, e.g. `"כנסת ה-25"` |
| `start_date` | date | Start of the Knesset term |
| `end_date` | date | End of term — null if active |
| `is_active` | boolean | True for the current Knesset |
| `created_at` | timestamptz | Row creation timestamp |

**Data source:** `load_all_knesset_data.py` → Knesset OData `KNS_KnessetDates`. That entity stores individual plenum sessions (multiple rows per Knesset), so the sync script aggregates: `start_date = MIN(PlenumStart)`, `end_date = MAX(PlenumFinish)`, grouped by `KnessetNum`. The entity `KNS_Knesset` does not exist in the live API.

**Used by:** `knesset_memberships`, `knesset_factions`, `governments`. Frontend Knesset picker dropdown.

---

### `knesset_factions`

Parliamentary factions within a specific Knesset session. A faction is the post-election grouping of MKs — it may differ from the ballot party that ran in the election.

| Column | Type | Description |
|--------|------|-------------|
| `id` | bigint | Primary key |
| `knesset_faction_id` | integer | Official ID from `KNS_Faction.FactionID`. UNIQUE. |
| `knesset_id` | bigint | FK → `knessets.id` |
| `name` | text | Full faction name in Hebrew |
| `short_name` | text | Short display name — manually set, not from OData |
| `start_date` | date | When the faction formed |
| `end_date` | date | When it dissolved — null if current |
| `is_current` | boolean | OData `IsCurrent` mirror — UI prefers `end_date IS NULL` when it needs “open faction” |
| `is_coalition` | boolean | True if part of the governing coalition — **manually maintained** (edit page / curated) |
| `color` | text | Hex color for UI — manually set (faction branding; separate from ballot `election_parties.color`) |
| `logo_url` | text | Party logo URL — manually set (faction branding; separate from ballot `election_parties.logo_url`) |
| `created_at` | timestamptz | Row creation timestamp |

**Data source:** `load_all_knesset_data.py` → Knesset OData `KNS_Faction`. Upserted on `knesset_faction_id`. Fields NOT provided by the OData API and never overwritten by the sync: `color`, `logo_url`, `short_name`, `is_coalition`.

**Notes:**
- The sync script uses `FinishDate` (not `EndDate`) from the OData API.
- `is_coalition` must be maintained manually when government changes occur.
- Post-2026 election: linked to `election_parties` via `election_parties.knesset_faction_id`.

---

### `knesset_memberships`

Records each person's membership as an MK in a specific Knesset, within a specific faction.

| Column | Type | Description |
|--------|------|-------------|
| `id` | bigint | Primary key |
| `knesset_position_id` | integer | `KNS_PersonToPosition.PersonToPositionID`. UNIQUE. The OData primary key for this position record. |
| `person_id` | bigint | FK → `people.id` |
| `knesset_id` | bigint | FK → `knessets.id` |
| `faction_id` | bigint | FK → `knesset_factions.id`. Official OData `FactionID` when present. When OData leaves it null, the sync may fill it from the election list and set `faction_id_provisional`. |
| `faction_id_provisional` | boolean | Default `false`. `true` only for an election-list fallback. Cleared when OData provides a `FactionID`. A `false` value is never overwritten by the fallback. Migration: `knesset/schema_knesset_membership_faction_provisional.sql`. |
| `faction_id_manual` | boolean | Default `false`. Set by `/knesset/edit` when Amir picks a faction (including a deliberate null). The election-list fallback and the Open Knesset faction apply skip the row. A published OData `FactionID` overwrites `faction_id` and clears the flag. Migration: `knesset/schema_knesset_member_edits.sql`. |
| `start_date` | date | When this membership started |
| `end_date` | date | When it ended — null if current |
| `duty_desc` | text | Role description from OData |
| `committee_role` | text | Committee role — rarely populated |
| `created_at` | timestamptz | Row creation timestamp |

**Data source:** `load_all_knesset_data.py` → Knesset OData `KNS_PersonToPosition`, filtered to `PositionID IN (43, 61)`:
- `43` = חבר הכנסת (male MK) — confirmed from live `KNS_Position` table
- `61` = חברת הכנסת (female MK) — confirmed from live `KNS_Position` table

**Used by:** Frontend Knesset hemicycle. Also used by the election pipeline to determine "new MK" status — a candidate with no row here has never served.

**Notes:**
- `end_date` comes from `KNS_PersonToPosition.FinishDate` (not `EndDate`) in the OData API.
- Coalition status is **not** stored on memberships — use `knesset_factions.is_coalition` (joined via `faction_id`).
- “Current MK” for a term snapshot is derived from date ranges (`end_date` null / overlapping ref date), not from a membership boolean.
- Do **not** use `committee_role` for the committees product — seat membership lives in `knesset_committee_memberships`.

---

## Committees Group

Schema file: `Layer 1 - Gathering Data/knesset/schema_knesset_committees.sql` (apply in Supabase SQL Editor). Product vision: [KnessetCommitteesPage.md](./KnessetCommitteesPage.md).

**Scope:** The scheduled ingest targets the **current Knesset** (OData `IsCurrent`, else `knessets.is_active`). Tables are term-scoped via `knesset_id`, so older terms stay in place. `--knesset <number>` backfills one term without becoming the default.

**Source split (important):**
| Data | Source | Notes |
|------|--------|-------|
| Committees, sessions | Knesset OData `ParliamentInfo.svc` (`curl_cffi`; Hasadna CSV if WAF-blocked) | `KNS_Committee`, `KNS_CommitteeSession` |
| Agenda items (סעיפי סדר יום) | Knesset OData `KNS_CmtSessionItem`, **current Knesset only** — filtered by that term's `CommitteeSessionID`s. No Hasadna fallback | `ItemID` + `ItemTypeID` kept for a future bills link. Names from `KNS_ItemType` / `KNS_Status`. Per-MK votes are not in the API |
| Protocol file URLs | **Session-scoped** Knesset OData `KNS_DocumentCommitteeSession` (`GroupTypeID=23`, `.doc`/`.docx`); optional Hasadna CSV via `--use-hasadna` | Never full-scan the entity |
| Committee seat membership + roles | Frozen last sync / optional Hasadna `mk_individual_committees.csv` (`--use-hasadna`) | Live OData `CommitteeID` / committee PositionIDs are **empty** for K20–25 |
| Full transcript text + speaker parts | **DOC self-parse** from `file_url` (`committee_protocol_parse.py` + `antiword`) → `source=parsed_file`; optional Hasadna parts only with `--use-hasadna` when no DOC | Default daily path is Knesset-only |
| Attendance | Protocol `נכחו` + `חברי הכנסת` parts (parsed into `knesset_committee_session_attendance`; includes guest MKs) | Not in OData; filled on transcript sync / `--table attendance` |

**RLS:** anon SELECT on all committees tables; writes via `SUPABASE_SERVICE_KEY` only.

### `knesset_committees`

One parliamentary committee (ועדה) in a Knesset term.

| Column | Type | Description |
|--------|------|-------------|
| `id` | bigint | Primary key |
| `knesset_committee_id` | integer | OData `KNS_Committee.CommitteeID`. UNIQUE. |
| `knesset_id` | bigint | FK → `knessets.id` |
| `name` | text | Committee name |
| `committee_type_id` / `committee_type_desc` | integer / text | e.g. ראשית / מיוחדת / משנה |
| `additional_type_id` / `additional_type_desc` | integer / text | e.g. קבועה / מיוחדת |
| `parent_committee_id` | integer | OData parent CommitteeID (no FK initially) |
| `start_date` / `end_date` | date | Term of the committee |
| `is_current` | boolean | OData `IsCurrent` |
| `email` | text | Optional contact |
| `created_at` / `updated_at` | timestamptz | |

**Upsert key:** `knesset_committee_id`.

### `knesset_committee_memberships`

Who sits on a committee — drives the hollow-table seat layout (chair at head).

| Column | Type | Description |
|--------|------|-------------|
| `id` | bigint | Primary key |
| `committee_id` | bigint | FK → `knesset_committees.id` ON DELETE CASCADE |
| `person_id` | bigint | FK → `people.id` |
| `knesset_position_id` | integer | Position catalog: 41 יו״ר · 42/66 חבר · 67 ממלא מקום · 663 משקיף |
| `role_desc` | text | Hebrew position name from source |
| `seat_role` | text | Normalized UI role: `chair` \| `member` \| `alternate` \| `observer` |
| `start_date` / `end_date` | date | Membership stretch |
| `created_at` / `updated_at` | timestamptz | |

**Natural key:** unique `(committee_id, person_id, start_date)` with `NULLS NOT DISTINCT`.

**Notes:** Legal counsel (יועמ״ש) is UI-only — no membership row / no photo. Prefer this table over unused `knesset_memberships.committee_role`.

### `knesset_committee_sessions`

One committee meeting (ישיבה).

| Column | Type | Description |
|--------|------|-------------|
| `id` | bigint | Primary key |
| `knesset_session_id` | integer | OData `CommitteeSessionID`. UNIQUE. |
| `committee_id` | bigint | FK → `knesset_committees.id` ON DELETE CASCADE |
| `session_number` | integer | Session ordinal when present |
| `session_type_id` / `session_type_desc` | integer / text | 161 פתוחה · 160 חסויה |
| `status_id` / `status_desc` | integer / text | e.g. פעילה / מבוטלת |
| `location` | text | |
| `session_url` / `broadcast_url` | text | |
| `note` | text | |
| `start_at` / `finish_at` | timestamptz | Meeting window |
| `created_at` / `updated_at` | timestamptz | |

**Upsert key:** `knesset_session_id`.

### `knesset_committee_session_items`

One agenda line on a committee session (סעיף סדר יום). Schema file: `Layer 1 - Gathering Data/knesset/schema_knesset_committee_session_items.sql` (apply in the Supabase SQL Editor before the first sync). The daily ingest loads the **current Knesset only**. `KNS_CmtSessionItem` has no Knesset number, so the sync asks OData for that term's `CommitteeSessionID`s and then for items on those sessions. K25 (about 13,600 items as of December 2026) is never requested. On 16 Dec 2026 K26 had 100 committee sessions and 148 agenda items (72 `ItemTypeID` 2 הצעת חוק, 46 `6000` פעולה על פי חוק, 30 `11`). `ItemTypeID` 11 is used by the API and is absent from `KNS_ItemType`, so `item_type_desc` stays null for those rows and the id is kept.

| Column | Type | Description |
|--------|------|-------------|
| `id` | bigint | Primary key |
| `knesset_cmt_session_item_id` | integer | OData `CmtSessionItemID`. UNIQUE. |
| `session_id` | bigint | FK → `knesset_committee_sessions.id` ON DELETE CASCADE |
| `knesset_item_id` | integer | OData `ItemID`. Bill, law action, or other row. **Not a foreign key** — there is no bills table yet |
| `item_type_id` / `item_type_desc` | integer / text | `ItemTypeID` plus `KNS_ItemType.Desc` when the lookup has that id |
| `ordinal` | integer | Order on the session agenda. Null allowed; when set, `>= 0` |
| `status_id` / `status_desc` | integer / text | `StatusID` plus `KNS_Status.Desc` when the lookup has that id |
| `name` | text | Agenda line text |
| `created_at` / `updated_at` | timestamptz | |

**Upsert key:** `knesset_cmt_session_item_id`. The same `knesset_item_id` can appear on more than one session.

**Watermark:** `pipeline_sync_state` row `pipeline='knesset-committees'`, `resource='committee_session_item'`. Incremental runs request `LastUpdatedDate` after that watermark minus 6 hours, still limited to the current term's sessions. No watermark, Friday in Asia/Jerusalem, `--full`, or `--backfill` reads every current-term item. An item whose session is not in `knesset_committee_sessions` is logged and skipped, and the watermark is not moved, so the next run retries it. The sync does not delete rows.

**Not in the API:** per-MK votes on these items. Do not invent a votes table from this feed.

### `knesset_committee_session_documents`

Attached session files (protocols and related).

| Column | Type | Description |
|--------|------|-------------|
| `id` | bigint | Primary key |
| `knesset_document_id` | bigint | OData `DocumentCommitteeSessionID`. UNIQUE. |
| `session_id` | bigint | FK → `knesset_committee_sessions.id` ON DELETE CASCADE |
| `group_type_id` / `group_type_desc` | integer / text | **23** = פרוטוקול ועדה |
| `application_desc` | text | DOC / PDF / … |
| `file_url` | text | Official `FilePath` on fs.knesset.gov.il |
| `sha256` / `storage_path` | text | Optional mirror into Supabase Storage |
| `fetched_at` | timestamptz | When the file was last fetched |
| `created_at` | timestamptz | |

### `knesset_committee_session_transcripts`

One normalized full-text transcript per session.

| Column | Type | Description |
|--------|------|-------------|
| `id` | bigint | Primary key |
| `session_id` | bigint | FK → sessions. UNIQUE (one transcript per session). |
| `document_id` | bigint | FK → documents ON DELETE SET NULL |
| `full_text` | text | Entire protocol text |
| `source` | text | `hasadna` (pre-parsed dump) \| `parsed_file` (local DOC/DOCX self-parse) \| `manual` |
| `parse_status` | text | `pending` \| `ready` \| `failed` \| `partial` |
| `parsed_at` | timestamptz | |
| `error` | text | Failure detail when `failed` / `partial` |
| `ai_summary` | text | Cached Hebrew AI session summary (null until first generate) |
| `ai_summary_at` | timestamptz | When `ai_summary` was written |
| `ai_summary_model` | text | Model id used for the cached summary |
| `created_at` / `updated_at` | timestamptz | |

### `knesset_committee_transcript_parts`

Ordered speaker turns — Play UI, per-MK filter, keyword search.

| Column | Type | Description |
|--------|------|-------------|
| `id` | bigint | Primary key |
| `transcript_id` | bigint | FK → transcripts ON DELETE CASCADE |
| `session_id` | bigint | FK → sessions (denormalized for simpler queries) |
| `ordinal` | integer | Playback order (≥ 0). UNIQUE with `transcript_id`. |
| `speaker_header` | text | Raw protocol speaker line |
| `person_id` | bigint | FK → `people.id` ON DELETE SET NULL — null for staff / unmatched |
| `body` | text | Spoken / attributed text |
| `start_offset_ms` | integer | Reserved for timed Play; null until a timing source exists |
| `created_at` | timestamptz | |

**Indexes:** `(session_id, ordinal)`, `(session_id, person_id)`, GIN `to_tsvector('simple', speaker_header || body)` for keyword search.

### `knesset_committee_session_attendance`

Per-session presence of MKs, parsed from protocol transcript parts with `speaker_header` in (`נכחו`, `חברי הכנסת`, …). Includes committee members and **guest MKs** who attended but are not on the committee roster. Written by `load_knesset_committees.py` during transcript sync and via `--table attendance` backfill. `source` is typically `protocol_nochachu`.

| Column | Type | Description |
|--------|------|-------------|
| `id` | bigint | Primary key |
| `session_id` | bigint | FK → sessions ON DELETE CASCADE |
| `person_id` | bigint | FK → `people.id` ON DELETE CASCADE |
| `attended` | boolean | True when listed as present |
| `source` | text | Provenance label (`protocol_nochachu`) |
| `created_at` | timestamptz | |

**Natural key:** UNIQUE `(session_id, person_id)`.

---

## Government Group

### `governments`

One row per Israeli government (ממשלה).

| Column | Type | Description |
|--------|------|-------------|
| `id` | bigint | Primary key |
| `government_number` | integer | Official government number. UNIQUE. |
| `knesset_id` | bigint | FK → `knessets.id`. Filled from the earliest appointment's Knesset when null; an existing value is kept |
| `start_date` | date | Filled from the earliest ministerial `StartDate` when null; an existing value is kept |
| `end_date` | date | Filled when a government stops being current and the value is null; an existing value is kept |
| `is_active` | boolean | True for the current government |
| `created_at` | timestamptz | Row creation timestamp |

**Data source:** `load_all_knesset_data.py`. There is no `KNS_Government` entity (confirmed in ParliamentInfo `$metadata`). Each government is a distinct `GovernmentNum` on ministerial `KNS_PersonToPosition` rows (`GovernmentNum` and `GovMinistryID` both set). The sync inserts a missing number, sets `is_active` on the highest number that still has an `IsCurrent` position, and clears the previous active row first (partial unique index). A null `end_date` on that previous row is filled from the latest `FinishDate`, or from the new government's earliest `StartDate` when those positions are not closed yet. `knesset_id`, `start_date`, and `end_date` already stored on a row are left as curated; only nulls are filled. On insert, `start_date` is the earliest ministerial `StartDate` and `knesset_id` is the Knesset on that earliest appointment. The Government page still tolerates a missing `end_date` by falling back to the latest appointment date, and resolves minister faction data from each person's latest known-faction Knesset membership before the snapshot date rather than relying only on `governments.knesset_id`.

---

### `offices`

Government ministries (משרדי ממשלה).

| Column | Type | Description |
|--------|------|-------------|
| `id` | bigint | Primary key |
| `knesset_category_id` | integer | `KNS_GovMinistry.GovMinistryID`. UNIQUE. |
| `knesset_category_name` | text | Ministry name mirrored from OData `Name` on every sync |
| `name` | text | Display name — set to OData `Name` on insert only; sync does **not** overwrite curated values |
| `name_en` | text | English name — not available from OData, null |
| `info` | text | Additional info — manually set |
| `logo_url` | text | Ministry logo — manually set |
| `news_feed_id` | text | RSS/news feed ID — manually set |
| `is_active` | boolean | Whether the ministry currently exists |
| `is_shown` | boolean | Whether to show on the dashboard |
| `created_at` | timestamptz | Row creation timestamp |

**Data source:** `load_all_knesset_data.py` → Knesset OData `KNS_GovMinistry`. Sync updates `knesset_category_name` + `is_active` only; `name` is a display override set on insert. Changes to an existing row are `UPDATE`s, not a partial upsert: `name` is `NOT NULL`, and Postgres checks that on the speculative `INSERT` before `ON CONFLICT`. A ministry missing from a non-empty full feed is closed (`is_active` false) the same way. An incremental batch closes only ministries it actually fetched (their own `IsActive`). An empty feed closes nothing. A new ministry with no OData name is skipped. Frontend prefers `knesset_category_name`, then `name`.

---

### `minister_appointments`

Records each person's ministerial appointment in a specific government.

| Column | Type | Description |
|--------|------|-------------|
| `id` | bigint | Primary key |
| `knesset_position_id` | integer | `KNS_PersonToPosition.PersonToPositionID`. UNIQUE. |
| `person_id` | bigint | FK → `people.id` |
| `government_id` | bigint | FK → `governments.id` |
| `office_id` | bigint | FK → `offices.id` |
| `start_date` | date | Appointment start |
| `end_date` | date | Appointment end — null if current |
| `is_current` | boolean | OData `IsCurrent` mirror — government page filters by appointment date ranges, not this flag |
| `is_acting` | boolean | Not in OData. Set false on insert only; sync does not overwrite a curated value |
| `duty_desc` | text | Role description from OData |
| `position_type_id` | integer | OData `PositionID` (`KNS_Position.Id`). 39/57 minister; 40/59/285079/285080 deputy minister. The site uses it to recognise deputies when `duty_desc` is unclear. Added by `schema_minister_appointment_position_type.sql`; the sync skips it until the column exists |
| `created_at` | timestamptz | Row creation timestamp |

**Data source:** `load_all_knesset_data.py` → Knesset OData `KNS_PersonToPosition`, filtered to rows where both `GovernmentNum` and `GovMinistryID` are non-null (ministerial roles).

**Notes:**
- `end_date` comes from `FinishDate` (not `EndDate`) in the OData API.
- `GovernmentNum` (not `GovNum`) is the correct OData field name for the government number.
- The Knesset sometimes reissues the same appointment under a new `PersonToPositionID`. A stored row is retargeted or deleted only on a complete official OData feed, and only when that row's `knesset_position_id` is absent from the feed and a live replacement exists with the same person, government, office, start date, duty, and end date. A missing `position_type_id` can match a known `PositionID`; two known `PositionID` values that differ are never merged. Rows the Knesset still publishes side by side stay, including 2403/2497 (`PersonToPositionID` 30679 `PositionID` 45 and 33485 `PositionID` 39), 5003/5032 (34101 / 39 and 34132 / 45), and 1170/1849 (4562 and 22751, both `PositionID` 39). An incremental batch never treats a missing id as gone. A Hasadna fallback is not treated as a complete feed. Cleanup SQL for the gone 34586 leftover: `cleanup_duplicate_minister_appointment_naim.sql`.

---

## KPI Data Group

### `indexes`

KPI definitions attached to a government office. Each index defines one trackable metric (e.g. unemployment rate, crime statistics).

| Column | Type | Description |
|--------|------|-------------|
| `id` | bigint | Primary key |
| `office_id` | bigint | FK → `offices.id` |
| `name` | text | Metric name in Hebrew |
| `info` | text | Explanation of the metric |
| `icon` | text | Icon URL/path for the UI (optional; dashboard uses CSS bubble fallbacks) |
| `is_kpi` | boolean | Whether to show as a headline KPI |
| `alert` | boolean | Whether to highlight this metric |
| `higher_is_better` | boolean | Polarity for compare colors: `true` = rise is improvement (green), `false` = rise is worsening (red). Default `true`. |
| `chart_type` | text | `'line'` \| `'bar'` \| `'pie'`. Default `"line"`. |
| `source` | text | Data source attribution URL |
| `is_shown` | boolean | Whether to show on the dashboard |
| `created_at` | timestamptz | Row creation timestamp |

**Data source:** Curated. Seeded from the old Flask `sn.db` by `Layer 1 - Gathering Data/knesset/seed_office_dashboard.py` (idempotent upsert by `office_id` + `name`). Definitions are curated; data points are refreshed by the office KPI pipeline.

**Used by:** `/government/dashboard` via `fetchOfficeDashboard.ts`, and the `/government` budget treemap via the shown **תקציב** indexes. Those series are Open Budget `net_executed` through 2025. Transport is sections `0040` + `0079`.

---

### `index_data`

Time-series data points for each index.

| Column | Type | Description |
|--------|------|-------------|
| `id` | bigint | Primary key |
| `index_id` | bigint | FK → `indexes.id` |
| `label` | text | Display label for this data point (often original `DD.MM.YYYY` / `YYYY`) |
| `value` | numeric | The metric value (supports rates/decimals) |
| `recorded_at` | date | Sortable date — seed parses old labels (`DD.MM.YYYY` → that day; `YYYY` → `YYYY-01-01`) |
| `source_url` | text | Public link of this value, opened by clicking it on a chart. Null → the site opens `indexes.source`. Filled by the `index_data_source_url` trigger from the published `index_data_candidates` row (raw API addresses and uploads are skipped); `Offices/add_index_data_source_url.sql` |
| `created_at` | timestamptz | Row creation timestamp |

**Constraints:** `UNIQUE (index_id, recorded_at)` — required for seed upserts (`schema_office_dashboard.sql`).

**Data source:** Same seed script. Upserts on `(index_id, recorded_at)`.
Since 2026-09 also refreshed nightly by the office KPI pipeline (`Layer 1 - Gathering Data/Offices/`, see [OfficeKpiPipeline.md](./OfficeKpiPipeline.md)). New values are staged in `index_data_candidates` (provenance + review status) and planner state lives in `kpi_check_state`; DDL in `Offices/schema_office_kpi_pipeline.sql`.

**RLS:** anon SELECT — see `Layer 1 - Gathering Data/schema_office_dashboard.sql`.

---

## Elections Group

### `elections`

One row per election event. Currently holds a single row for the 2026 election.

| Column | Type | Description |
|--------|------|-------------|
| `id` | bigint | Primary key |
| `year` | integer | Election year. UNIQUE. |
| `date` | date | Election day |
| `name` | text | Display name, e.g. `"בחירות לכנסת ה-26"` |
| `knesset_number` | integer | Which Knesset this election seats — FK → `knessets.knesset_number` |
| `created_at` | timestamptz | Row creation timestamp |

**Data source:** Manually inserted via seed SQL. One row, rarely changes.

---

### `election_parties`

Parties running on the ballot in a given election. Separate from `knesset_factions` — ballot parties can merge or split after the election, so these are tracked independently.

| Column | Type | Description |
|--------|------|-------------|
| `id` | bigint | Primary key |
| `election_id` | bigint | FK → `elections.id` |
| `knesset_faction_id` | bigint | FK → `knesset_factions.id` — **null before the election**, wired post-election by `link_factions.py` |
| `name` | text | Full name, e.g. `"הליכוד בראשות בנימין נתניהו"` |
| `short_name` | text | Short lookup key used by pipeline, e.g. `"הליכוד"` |
| `party_status` | text | `'confirmed'` \| `'polled_only'` \| `'historical'` — default `'confirmed'` |
| `bloc` | text | `'coalition'` \| `'opposition'` \| `'unaligned'` — for poll bloc totals |
| `first_polled_date` | date | First fieldwork date this party appeared in polls |
| `last_polled_date` | date | Most recent fieldwork date |
| `color` | text | Hex color for ballot UI — owned by election party row (not synced from factions) |
| `logo_url` | text | Ballot / elections-page logo — owned by election party row |
| `ballot_letter` | text | Hebrew ballot symbol — null until Elections Committee certifies lists |
| `description` | text | Party description |
| `created_at` | timestamptz | Row creation timestamp |

**Data source:** Manually inserted when parties are confirmed; extended by `seed_parties.py` for polls pipeline. `short_name` is critical — it is what `insert_raw_list.py` and the pipeline use to look up parties. Unique constraint on `(election_id, short_name)` is exact-string only, so Hebrew quote variants (`ש"ס` vs `ש״ס`) are different keys — `seed_parties.py` therefore matches/merges by normalized short_name and must not upsert gershayim stubs alongside elections-import rows.

**Frontend filter:** Public elections pages query only `party_status = 'confirmed'`.

---

### `election_candidates`

Ordered candidate list per party. One row per candidate per party.

| Column | Type | Description |
|--------|------|-------------|
| `id` | bigint | Primary key |
| `election_id` | bigint | FK → `elections.id` |
| `party_id` | bigint | FK → `election_parties.id` |
| `person_id` | bigint | FK → `people.id` |
| `list_position` | integer | Position on the party list (1 = top) |
| `description` | text | One-sentence Hebrew role summary (`[שם] כיהן כ[תפקידים]`) — generated by OpenAI pipeline |
| `city` | text | City of residence — from Wikidata or party publication |
| `latitude` | numeric | Geocoded from `city` via Nominatim |
| `longitude` | numeric | Geocoded from `city` via Nominatim |
| `created_at` | timestamptz | Row creation timestamp |

**Constraints:**
- `UNIQUE (party_id, list_position)` — no duplicate positions within a party
- `UNIQUE (party_id, person_id)` — same person can't appear twice on one list

**Data source:** Written by `resolve_candidates.py` (Stage 1 of the election pipeline). Enriched by `enrich_wikidata.py`, `generate_descriptions.py`, `geocode_cities.py`, `fetch_candidate_birthdates.py` for any remaining null `people.birth_date` values, and `fetch_candidate_wiki_urls.py` for any remaining null `people.wikipedia_url` values. Can also be updated from `/elections/edit` via the service-key API routes.

**Stats computed at query time from this table:**

| Stat | Logic |
|------|-------|
| Average age | `AVG(DATE_PART('year', AGE(p.birth_date)))` joined to `people` |
| % women | `COUNT(*) FILTER (WHERE p.gender = 'נקבה')` / total |
| % new MKs | `COUNT(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM knesset_memberships WHERE person_id = ec.person_id))` / total |
| Map pins | `ec.latitude`, `ec.longitude` |

**Frontend access:**

The elections frontend uses the public anon key for **SELECT only**. `elections`, `election_parties`, and `election_candidates` must be selectable by `anon`; otherwise the service-role pipeline can see rows while `/elections` renders an empty list. Writes from `/elections/edit` go through Next APIs with `SUPABASE_SERVICE_KEY` — do **not** grant anon UPDATE.

```sql
alter table public.elections enable row level security;
alter table public.election_parties enable row level security;
alter table public.election_candidates enable row level security;

grant select on public.elections to anon;
grant select on public.election_parties to anon;
grant select on public.election_candidates to anon;

create policy "Public read elections"
on public.elections
for select
to anon
using (true);

create policy "Public read election parties"
on public.election_parties
for select
to anon
using (true);

create policy "Public read election candidates"
on public.election_candidates
for select
to anon
using (true);

-- Do NOT grant UPDATE to anon. Edit saves use service role via API.
```

---

### `dream_cabinet_picks`

Anonymous per-seat votes from `/elections/dream-government`. One current pick per browser (`client_id`) per office per election. Written on successful share (upsert); read as aggregates for the bottom-left % badges.

| Column | Type | Description |
|--------|------|-------------|
| `id` | bigint | Primary key |
| `election_id` | bigint | FK → `elections.id` |
| `client_id` | uuid | Anonymous browser id (`localStorage` `dream-gov-client-id`) |
| `office_id` | text | Dream seat id: `pm` \| `defense` \| `foreign` \| `finance` \| `justice` \| `education` \| `national_security` |
| `candidate_id` | bigint | FK → `election_candidates.id` |
| `person_id` | bigint | FK → `people.id` (denormalized from candidate) |
| `party_id` | bigint | FK → `election_parties.id` (denormalized from candidate) |
| `updated_at` | timestamp (no tz) | Last upsert time as **Israel local wall-clock** (`Asia/Jerusalem`, DST-aware). Set by DB triggers — not by the API. |

**Unique:** `(election_id, client_id, office_id)` — re-share updates the same browser’s vote for that seat.

**Schema file:** `Layer 1 - Gathering Data/schema_dream_cabinet_picks.sql` (apply in Supabase SQL editor). If the table already exists with `timestamptz`, run the migration block at the bottom of that file (convert via `timezone('Asia/Jerusalem', updated_at)`), then re-apply the INSERT/UPDATE triggers.

**RLS:** enabled with **no** anon/authenticated policies on the base table (hides `client_id`). Writes via service role from `POST /api/elections/dream-government/submit`. Aggregates via security-definer RPC `get_dream_cabinet_pick_stats(p_election_id)` (executable by anon; also used by `GET /api/elections/dream-government/stats` with the service key).

**API:** public Next routes under `src/app/api/elections/dream-government/` for submit + stats (no edit secret). Dev-only dashboard at `GET /api/elections/dream-government/dashboard` (`NODE_ENV=development`) reads the base table via service role for unique voters and daily activity, paging past PostgREST’s ~1000-row default (`fetchAllDreamCabinetPickActivity`) so unique `client_id` counts are not truncated.

---

### `raw_candidate_lists`

Staging table. The only place where data is inserted manually. The election pipeline reads from here and writes to `election_candidates`.

| Column | Type | Description |
|--------|------|-------------|
| `id` | bigint | Primary key |
| `election_id` | bigint | FK → `elections.id` |
| `party_id` | bigint | FK → `election_parties.id` |
| `raw_name` | text | Candidate name exactly as published by the party |
| `list_position` | integer | Position on the list |
| `raw_city` | text | City if the party published it — optional |
| `processed` | boolean | `false` on insert, flipped to `true` by the pipeline after the candidate is committed to `election_candidates` |
| `created_at` | timestamptz | Row creation timestamp |

**Data source:** Written by `insert_raw_list.py` from a `.txt` (plain or numbered lines like `1. name`) or `.csv` file. Re-inserting a party's list deletes existing `processed=false` rows for that party and replaces them. Rows with `processed=true` are never deleted automatically.

**Pipeline trigger:** The pipeline (`run_pipeline.py`) picks up all rows where `processed=false` and processes them through six stages: name resolution → Wikidata enrichment → description generation → geocoding → missing-birthdate retry → missing-Wikipedia-URL retry.

---

## Polls Group

### `pipeline_runs`

Shared run history for the `/piplines` dashboard (all pipelines).

| Column | Type | Description |
|--------|------|-------------|
| `pipeline` | text | e.g. `'polls'`, `'knesset'`, `'elections-candidates'` |
| `action` | text | `'sync-full'`, `'stage-N'`, `'backfill'`, … |
| `status` | text | `'success'` \| `'error'` \| `'warning'` |
| `started_at` | timestamptz | Run start |
| `finished_at` | timestamptz | Run end |
| `message` | text | Short summary |
| `error` | text | Error detail when failed |
| `summary` | jsonb | Optional stage totals |
| `source` | text | `'ui'` \| `'cli'` \| `'github-actions'` |

**RLS:** anon/authenticated SELECT. Writes via service role only.

**Schema file:** `Layer 1 - Gathering Data/schema_pipeline_runs.sql`

### `site_updates`

Homepage news-strip feed. Written by `emit_site_updates.py` at the end of successful pipeline runs (one LLM headline per run with meaningful changes).

| Column | Type | Description |
|--------|------|-------------|
| `id` | bigint | Primary key |
| `event_type` | text | e.g. `'polls_run'`, `'knesset_run'`, `'elections_run'` |
| `headline` | text | Hebrew ticker text (gpt-4o) |
| `href` | text | Site path, e.g. `/elections/polls`, `/knesset`, `/elections` |
| `payload` | jsonb | Structured change facts sent to the model |
| `occurred_at` | timestamptz | Event time |
| `pipeline_run_id` | bigint | Optional link to `pipeline_runs.id` |
| `dedupe_key` | text | UNIQUE — prevents duplicate headlines on re-runs |

**RLS:** anon/authenticated SELECT. Writes via service role only.

**Schema file:** `Layer 1 - Gathering Data/schema_site_updates.sql`

### `pipeline_sync_state`

Revid cache for incremental Wikipedia fetches, and the Knesset OData `LastUpdatedDate` watermark (`pipeline='knesset'` for the main loader, `pipeline='knesset-committees'` / `resource='committee_session'` for current-term committee sessions, and `resource='committee_session_item'` for current-term committee agenda items).

| Column | Type | Description |
|--------|------|-------------|
| `pipeline` | text | Pipeline identifier, e.g. `'polls'` |
| `resource` | text | Wiki page title |
| `last_revid` | bigint | Last successfully parsed revision |
| `last_run_at` | timestamptz | Last run timestamp |
| `last_success_at` | timestamptz | Last successful fetch |
| `watermark` | timestamptz | Knesset OData `LastUpdatedDate` high-water mark for `pipeline='knesset'` (`person`, `faction`, `gov_ministry`, `person_to_position`) and for `pipeline='knesset-committees'` (`committee_session`, `committee_session_item`). Null on polls rows. Apply `knesset/schema_knesset_sync_watermark.sql`. |

---

### `raw_poll_rows`

Staging table for parsed Wikipedia poll rows.

| Column | Type | Description |
|--------|------|-------------|
| `source_page` | text | Wikipedia page title |
| `revid` | bigint | Source revision ID |
| `section` | text | Section heading path |
| `row_index` | integer | Row index within segment |
| `payload` | jsonb | Parsed row including header map and party results |
| `content_hash` | text | SHA-256 of payload |
| `natural_key` | text | SHA-256 of raw fieldwork\|pollster\|publisher\|section |
| `status` | text | `'pending'` \| `'processed'` \| `'superseded'` \| `'rejected'` |
| `error` | text | Rejection / processing error message (nullable) |
| `created_at` | timestamptz | Insert time — no `updated_at` on this table |

**Convention note:** Unlike `raw_candidate_lists.processed` (boolean), this table uses a four-state `status` text column because `superseded` and `rejected` are load-bearing states.

---

### `poll_publishers`

Media channels that publish polls (Kan 11, Channel 13, etc.). Logos maintained manually.

| Column | Type | Description |
|--------|------|-------------|
| `name` | text | Canonical English name — must match `polls.publisher` |
| `name_he` | text | Hebrew display name (optional) |
| `logo_url` | text | Channel logo URL — manually set |

**Data source:** `seed_poll_publishers.sql` seeds rows from distinct `polls.publisher` values. Re-run safe; does not overwrite existing `logo_url`.

**Used by:** `polls.publisher_id` FK (backfilled by seed script).

---

### `pollsters`

Polling firms (Midgam, Lazar, etc.). Parallel to `poll_publishers`.

| Column | Type | Description |
|--------|------|-------------|
| `name` | text | Canonical English name — must match `polls.pollster`. UNIQUE. |
| `name_he` | text | Hebrew display name |

**Data source:** Created/updated by `normalize_polls.py` via `resolve_pollster_id` (and one-shot `schema_modeling_point5.sql` seed). Known Hebrew map lives in `Polls/db.py` (`POLLSTER_HE`).

**Used by:** `polls.pollster_id` FK. Frontend falls back to `pollsters.name_he` when `polls.pollster_he` is blank.

---

### `polls`

Normalized poll header — one row per distinct poll.

| Column | Type | Description |
|--------|------|-------------|
| `election_id` | bigint | FK → `elections.id` |
| `natural_key` | text | Unique poll identity |
| `pollster` | text | Normalized English pollster name — pipeline identity (matches `pollsters.name`) |
| `pollster_he` | text | Hebrew pollster name (denormalized from `pollsters`) |
| `pollster_id` | bigint | FK → `pollsters.id` — resolved at normalize time |
| `publisher` | text | Media outlet English name — pipeline identity string (matches `poll_publishers.name`) |
| `publisher_id` | bigint | FK → `poll_publishers.id` — resolved at normalize time for logos; keep in sync with `publisher` |
| `fieldwork_start` / `fieldwork_end` | date | Fieldwork date range |
| `sample_size` | integer | Sample size |
| `margin_of_error` | numeric | MOE |
| `is_scenario` | boolean | Scenario poll flag |
| `scenario_desc` | text | Scenario section label |
| `source_url` | text | Original publication URL |
| `source_revid` | bigint | Wikipedia revision |

**Ownership:** `pollster` / `publisher` text are natural identities from Wikipedia. `pollster_id` / `publisher_id` are denormalized FKs set by `normalize_polls.py`. Logos live only on `poll_publishers`.

---

### `poll_results`

Per-party seat projection for one poll.

| Column | Type | Description |
|--------|------|-------------|
| `poll_id` | bigint | FK → `polls.id` |
| `party_id` | bigint | FK → `election_parties.id` |
| `seats` | integer | Projected seats — null if below threshold |
| `vote_share` | numeric | From `(N%)` notation |
| `below_threshold` | boolean | true only from explicit `(N%)`; null = unknown |

---

### `poll_party_aliases`

Time-scoped English Wikipedia label → `election_parties.id` mapping.

| Column | Type | Description |
|--------|------|-------------|
| `raw_label` | text | English party column header |
| `party_id` | bigint | FK → `election_parties.id` |
| `valid_from` / `valid_to` | date | Validity window (null = open-ended) |

Lookup uses poll `fieldwork_end` to select the correct alias window.

---

### `party_lineage`

Merge/split/dissolve events for trend line breaks.

| Column | Type | Description |
|--------|------|-------------|
| `predecessor_id` | bigint | FK → `election_parties.id` |
| `successor_id` | bigint | FK → `election_parties.id` |
| `event_date` | date | Event date |
| `event_type` | text | `'merge'` \| `'split'` \| `'rename'` \| `'dissolve'` \| `'found'` |

---

### `poll_aggregates`

Materialized weighted and last3 averages.

| Column | Type | Description |
|--------|------|-------------|
| `election_id` | bigint | FK → `elections.id` |
| `party_id` | bigint | FK → `election_parties.id` |
| `as_of_date` | date | Aggregation date (Jerusalem) |
| `method` | text | `'last3'` \| `'weighted'` |
| `seats_avg` | numeric | Average seat projection (1 decimal) |
| `poll_count` | integer | Polls contributing to average |

---

### `pollster_house_effects`

Descriptive pollster bias vs cross-pollster average. Display only — not applied to headline numbers.

| Column | Type | Description |
|--------|------|-------------|
| `pollster` | text | Pollster name |
| `party_id` | bigint | FK → `election_parties.id` |
| `as_of_date` | date | Computation date |
| `delta` | numeric | Mean deviation from leave-one-out average |
| `poll_count` | integer | Polls in window (min 5 required) |

**RLS:** `polls`, `poll_results`, `poll_aggregates`, `pollster_house_effects` are anon-readable. Staging/alias/lineage/sync tables are service-role only.

---

## Sync Scripts

| Script | Tables updated | Trigger |
|--------|---------------|---------|
| `load_all_knesset_data.py` | `knessets` · `people` · `knesset_factions` · `knesset_memberships` · `offices` · `governments` · `minister_appointments` | Daily midnight Israel (GitHub Actions: `.github/workflows/knesset-pipeline.yml`). `KNS_Person`, `KNS_Faction`, `KNS_GovMinistry`, and `KNS_PersonToPosition` are incremental: `LastUpdatedDate` greater than the last successful watermark minus 6 hours. No watermark, `--full`, or Friday in Asia/Jerusalem fetches those entities in full. `KNS_KnessetDates` is always full. A row that was not in an incremental batch is left unchanged (offices close for absence only on a full fetch; a government closes only when a complete `IsCurrent` query names a successor). Watermarks live on `pipeline_sync_state.watermark` and are copied onto `pipeline_runs.summary.odata_watermarks`. `knessets.is_active` follows OData `IsCurrent`. `governments.is_active` follows the current `GovernmentNum` on ministerial positions; a new number is inserted and the previous active row is closed. Null `FactionID` on the active Knesset can be filled provisionally from election lists. |
| `load_knesset_committees.py` | `knesset_committees` · `knesset_committee_sessions` · `knesset_committee_session_items` · `knesset_committee_session_documents` · `knesset_committee_session_transcripts` · `knesset_committee_transcript_parts` (+ memberships only with `--use-hasadna`) | Same daily workflow (after main knesset sync). **Current Knesset only** (OData `IsCurrent`, else `knessets.is_active`). Sessions are incremental on `LastUpdatedDate` (checkpoint minus 6 hours), advanced after each OData page so a cancelled run resumes. Agenda items (`KNS_CmtSessionItem`) are also current-Knesset only, on their own watermark (`committee_session_item`). No watermark, Friday in Asia/Jerusalem, `--full`, or `--backfill` re-reads every current-term item. `--full` does not ignore the session checkpoint; `--backfill` does. Items whose session is not stored are skipped and the item watermark stays put. Protocols, ready transcripts, and attendance rows already stored are not downloaded again. No older Knesset unless a manual run passes `--backfill` (workflow input `committees_backfill`, off by default; optional `knesset` only with that flag). Agenda items are not loaded for that older term. **Default source: Knesset OData + DOC self-parse** (no Hasadna). CI installs `antiword`. Newest **50** missing transcripts/run. Targeted CLI: `--committee` + `--date YYYY-MM-DD` (does not refresh agenda items). |
| `check_knesset_consistency.py` | `pipeline_runs` (`pipeline=knesset`, `action=consistency-check`) | Same daily workflow, after committees. Fails the job on: OData current Knesset ≠ DB active knesset; OData current committees missing from the DB; committees marked current or last synced for a non-current Knesset; OData current government ≠ DB active government; active government with no open minister appointments; `knesset_committee_session_items` missing; OData agenda items for stored current-Knesset sessions missing from that table. Items for sessions not in the DB are not a failure (the sync skips them). Extra stored items are not a failure (the sync does not delete). Current-Knesset memberships with null `faction_id` are a warning while `knessets.start_date` is less than `NULL_FACTION_GRACE_DAYS` (14) ago, and while `NULL_FACTION_WARN_ONLY` is true; after the grace they fail the job. The warning is still logged and stored on the run. Provisional faction links are counted in the summary and are not themselves a failure. |
| `seed_office_dashboard.py` | `offices.is_shown` / `info` · `indexes` · `index_data` | Manual — migrate curated KPI data from old sn.db |
| `insert_raw_list.py` | `raw_candidate_lists` | Manual — when a party publishes their list |
| `run_pipeline.py` | `election_candidates` · `people` (enrichment) | Manual — after each `insert_raw_list.py` run |
| `run_polls_pipeline.py` | `polls` · `poll_results` · `poll_aggregates` · `raw_poll_rows` | Daily midnight Israel (GitHub Actions) |
| `link_factions.py` | `election_parties.knesset_faction_id` | Post-election — once per election |

All Knesset OData sync writes insert new keys and update only when synced fields changed (unchanged rows are skipped). The people sync does not delete `people` rows. The appointment sync may delete a stored `minister_appointments` row only on a complete official OData feed, and only when that row's `PersonToPositionID` is gone from the API and a live replacement exists with a compatible `PositionID`. Rows the Knesset still publishes side by side are kept. An incremental run does not delete or retarget from absence. The only other delete path among sync scripts is `insert_raw_list.py`, which removes `processed=false` rows for a party when re-inserting an updated list.

---

## Integrity constraints

Live on Supabase (applied; one-shot migration scripts removed from the repo). Inventory:

| Constraint | Purpose |
|------------|---------|
| `election_candidates` UNIQUE `(party_id, list_position)` / `(party_id, person_id)` | No duplicate list slots or people on one list |
| `election_parties` UNIQUE `(election_id, short_name)` | Stable pipeline lookup key |
| `poll_results` UNIQUE `(poll_id, party_id)` + `ON DELETE CASCADE` from `polls` | One result row per party per poll |
| `poll_aggregates` UNIQUE `(election_id, party_id, as_of_date, method)` | Idempotent aggregate upserts |
| `pipeline_sync_state` UNIQUE `(pipeline, resource)` | One revid cache row per resource |
| `raw_poll_rows` UNIQUE `(natural_key, content_hash)` | Dedup staging payloads |
| `dream_cabinet_picks` UNIQUE `(election_id, client_id, office_id)` | One current dream-gov vote per browser per seat |
| `pollster_house_effects` UNIQUE `(pollster, party_id, as_of_date)` | Idempotent house-effect upserts |
| `knesset_committees` UNIQUE `knesset_committee_id`; sessions UNIQUE `knesset_session_id`; agenda items UNIQUE `knesset_cmt_session_item_id`; documents UNIQUE `knesset_document_id` | OData upsert keys |
| `knesset_committee_memberships` UNIQUE `(committee_id, person_id, start_date)` NULLS NOT DISTINCT | One stretch per person/committee/start |
| `knesset_committee_session_transcripts` UNIQUE `session_id` | One transcript per session |
| `knesset_committee_transcript_parts` UNIQUE `(transcript_id, ordinal)` | Ordered speaker turns |
| `knesset_committee_session_attendance` UNIQUE `(session_id, person_id)` | One attendance row per MK per session |
| Partial unique on `knessets.is_active` / `governments.is_active` | At most one active term/government |
| Date-order CHECKs | `end_date >= start_date` (or null end) on terms, memberships, appointments, factions, poll fieldwork, committee memberships; `finish_at >= start_at` on sessions |
| Domain CHECKs | `people.gender`, poll seats `0..120`, `sample_size > 0`, aggregate `method`, `indexes.chart_type`, `list_position >= 1`, committee `seat_role` / transcript `source` / `parse_status`, agenda item `ordinal >= 0` |

---

## Performance indexes

Live on Supabase (applied; one-shot migration scripts removed from the repo). Covers FK join columns and hot filters:

| Area | Indexes |
|------|---------|
| Knesset / government | `knesset_memberships` (person, knesset, faction); `knesset_factions(knesset_id)`; `minister_appointments` (person, government, office); `governments(knesset_id)` |
| Committees | `knesset_committees(knesset_id)`; memberships (committee, person, seat_role); sessions `(committee_id, start_at)`; agenda items `(session_id, ordinal)` and `(item_type_id, knesset_item_id)`; documents by session (+ partial protocol `group_type_id=23`); parts `(session_id, ordinal)` / `(session_id, person_id)`; GIN FTS on parts body |
| Elections | `election_candidates` (election, person); confirmed parties by election; `people(full_name)`; raw list pending/party; `dream_cabinet_picks(election_id, office_id, candidate_id)` |
| Polls | `polls` (election, fieldwork, regular, publisher); `poll_results(party_id)`; aggregates lookup; pending raw rows; aliases; lineage |
| KPI | `indexes(office_id)`; `index_data(index_id, recorded_at)` |

Unique constraints also provide leading-column indexes for several keys (e.g. `election_parties(election_id, short_name)`).

---

## Field ownership (anti-drift)

| Topic | Source of truth | Notes |
|-------|-----------------|-------|
| Coalition | `knesset_factions.is_coalition` | Memberships do **not** store coalition |
| Current MK / minister in UI | Date ranges (`end_date` null / overlapping snapshot) | `people.is_current` / `minister_appointments.is_current` / faction `is_current` are OData mirrors only |
| Active knesset / government | `is_active` (+ partial unique index) | Knesset flag is set from OData `IsCurrent` on each sync (previous active row cleared first). Government flag is the highest `GovernmentNum` that still has an `IsCurrent` ministerial position. There is no `KNS_Government` entity. Curated `knesset_id` / `start_date` / `end_date` on an existing government are not overwritten; a null `end_date` is filled when that government stops being current. |
| MK faction when OData `FactionID` is null | Election list for `elections.knesset_number` = active Knesset, matched onto current-Knesset factions by `election_parties.knesset_faction_id` or by name (final letters, `ישר!`, leadership phrases, and a shared leading title such as ש״ס / התאחדות הספרדים). A membership person with no list row is matched to a list person by normalized name when that pair is unique and the list row has no different `knesset_person_id`. | Stored with `faction_id_provisional=true`. Official `FactionID` overwrites it and clears the flag. |
| Office display name | `offices.name` (curated) vs `knesset_category_name` (OData) | Sync never overwrites existing `name` |
| Poll publisher | `polls.publisher` text identity; `publisher_id` FK for logos | Normalize resolves/creates `poll_publishers` rows |
| Poll pollster | `polls.pollster` text identity; `pollster_id` FK | Normalize resolves/creates `pollsters` rows; Hebrew on `pollsters.name_he` |
| Party color / logo | Ballot: `election_parties`; chamber: `knesset_factions` | Intentional dual branding — do not auto-overwrite either from the other |
| Election → Knesset | `elections.knesset_number` FK → `knessets.knesset_number` | Applied |
| Committee seats | `knesset_committee_memberships` (last Hasadna sync / `--use-hasadna`; not refreshed on default daily run) | Do **not** use `knesset_memberships.committee_role` or empty OData `CommitteeID` |
| Committee protocols | DOC `FilePath` (dataservice/OData) + Hasadna text/parts when present, else local antiword/docx parse | `source` = `hasadna` or `parsed_file` |
| Cross-election party identity | Deferred — use `election_parties` + `party_lineage` | A stable `parties` master table is not needed until multi-election trends are productized |
| Pollsters / Wikidata / KPI numeric | Applied on Supabase | `pollsters`, `people.wikidata_id`, `index_data.value` numeric |

---

## Ops hygiene (`updated_at` + delete rules)

Live on Supabase (applied; one-shot migration script removed from the repo).

**`updated_at`:** column + `BEFORE UPDATE` trigger (`set_updated_at`) on `people`, `election_parties`, `election_candidates`, `knesset_factions`, `offices`, `polls`, `poll_publishers`, `pollsters`, `governments`, `knessets`, `indexes`, `knesset_committees`, `knesset_committee_memberships`, `knesset_committee_sessions`, `knesset_committee_session_transcripts`. Staging tables like `raw_poll_rows` intentionally keep insert-only timestamps.

**ON DELETE:**

| Behavior | Relationships |
|----------|----------------|
| `CASCADE` | `poll_results` ← polls; aggregates/aliases/house effects/lineage ← `election_parties`; `index_data` ← indexes; `raw_candidate_lists` ← party; `dream_cabinet_picks` ← election / candidate / person / party; committee memberships/sessions ← committees; documents/transcripts/parts/attendance/agenda items ← sessions; parts ← transcripts |
| `SET NULL` | `polls.raw_poll_row_id`, `polls.publisher_id`, `polls.pollster_id`, `election_parties.knesset_faction_id`; `knesset_committee_session_transcripts.document_id`; `knesset_committee_transcript_parts.person_id` |
| Restrict (default) | `people` / party / knesset roots — refuse delete while memberships, candidates, appointments, or committee memberships still reference them |