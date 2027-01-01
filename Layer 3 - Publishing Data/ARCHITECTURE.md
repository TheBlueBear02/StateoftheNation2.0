# Layer 3: publishing the data (architecture plan)

Status, 27 Dec 2026: the share card, `social_posts`, the admin calendar and the drafter are built. The automatic
publisher is not: posts are published by hand and marked as published in the admin.
Sources: the Notion page "Layer 3 – Publishing the data" (Red Flags checklist, Post Types database,
the approved "Knesset Committee Summary" post type) and the current code.

## Goal

Every time Layer 1 puts new data on the site, Layer 3 turns it into a ready social post (text + chart
image) that waits as a draft. Amir reviews it in a new admin calendar page, edits, schedules or rejects it.
Only an approved, scheduled post is ever published.

## The flow

```
Layer 1 pipelines (GitHub Actions, nightly / on demand)
   │  already write: pipeline_runs  +  site_updates (event_type, payload, href, dedupe_key)
   ▼
[1] Trigger      social-drafts workflow (runs after each pipeline workflow + hourly fallback)
   │             reads site_updates newer than its watermark, plus type specific sources
   │             (e.g. committee transcripts with parse_status = ready)
   ▼
[2] Post types   registry: which updates become which post, for which platform, how often
   ▼
[3] Drafter      builds facts from Supabase → text (template or LLM) → Red Flags linter
   ▼
[4] Renderer     opens the site's share render page in headless Chromium → PNG per format
   │             → Supabase Storage bucket "social"
   ▼
[5] social_posts row, status = draft
   ▼
[6] Admin /admin/social   calendar + drafts tray + editor → approve + schedule
   ▼
[7] Publisher    every 15 min: approved posts with scheduled_at <= now → X API → published
```

## 1. Connecting to Layer 1 (no pipeline changes)

Layer 1 already has a change feed: every pipeline (knesset, committees, polls, elections, office KPIs)
calls `emit_pipeline_site_update()` when a run produced new data, writing a `site_updates` row with
`event_type`, a structured `payload` (e.g. `updated_indexes`, `published`), `href`, `pipeline_run_id`
and a unique `dedupe_key`. Layer 3 reads that table; the pipelines and their workflows stay untouched.

- **Trigger:** a new workflow `.github/workflows/social-drafts.yml` with
  `on: workflow_run` (completed) for `knesset-pipeline`, `office-kpi-pipeline`, `polls-pipeline`,
  plus an hourly `schedule` as a safety net and `workflow_dispatch` for manual runs.
- **Watermark:** the drafter only looks at `site_updates.id` greater than the last one it handled
  (kept in a small `social_watermarks` row, or as the max `source_update_id` in `social_posts`).
- **Idempotency:** `social_posts.dedupe_key = <post_type>:<site_updates.dedupe_key>:<platform>`, unique.
  Rerunning the drafter never makes a second draft.
- **Published data only:** office KPI values that wait for review (`index_data_candidates` pending) are
  not posted. The drafter reads the value as the site shows it (the same server queries the pages use),
  so a post never shows a number the site does not show.
- **Type specific sources:** some post types need more than `site_updates`. The committee summary reads
  `knesset_committee_session_transcripts` (parse_status = ready) and its related tables, as the Notion
  spec describes.

## 2. Post types registry

The Notion "Post Types" database is the editorial spec; the code mirrors the types that reach
"Ready to Automate" in one file, `src/content/socialPostTypes.ts`:

```ts
{
  key: 'office_index_update',
  trigger: { kind: 'site_update', eventType: 'office_kpi' },   // or 'transcript_ready', 'schedule', 'manual'
  platforms: ['x'],
  visual: { template: 'chart-single', formats: ['x'] },
  text: { mode: 'llm', prompt: 'officeIndexUpdate' },            // or 'template'
  limits: { perDay: 2, minHoursBetween: 4 },                     // avoid a flood after a big run
  defaultSlot: 'next-free',                                      // where the draft lands on the calendar
}
```

First candidates: office index update (data update), committee summary (approved text in Notion),
new poll average (data update), weekly digest (scheduled, several charts).

## 3. Drafter

**Changed from the first plan:** the drafter runs in the site's Next.js server, in TypeScript, not in
Python here. It reads the numbers through the same server query and display rules the dashboard uses
(`fetchOfficeDashboard`, `siteSeries`, `buildShareCardModel`), so a post's text, its card and the site
always show the same value, unit and change. The Red Flags check is the same module the admin editor
runs. No new GitHub workflow (README: no workflow changes without approval).

**Built, post type `office_index_update`** (registry: `src/content/socialPostTypes.ts`, which links
each type to its page in the Notion "Post Types" database):

- `src/lib/socialDrafts.ts` (pure, tested): which indexes a `site_updates` row really published a new
  latest value for, the facts JSON, the text and the draft row.
  - `office-kpis` updates name indexes only (and `תקציב` is the name of 24 indexes), so an index counts
    when its latest point on the site is an `index_data` row added around the update's time. Values
    still waiting for review are not in `index_data`, so they never make a draft.
  - Text: the Notion template of the type, filled from the data only, no LLM:
    1. opening, in plain sentences: `<subject> ב<period> עמד על <value>. זוהי <change> לעומת
       <previous period> (<previous value>).` (`עמדה` for a feminine subject such as עלות).
       Monthly indexes add the year over year comparison. Percent change is whole (with `כ` when
       rounded) from 1% up; a percentage index changes in `נקודות אחוז`.
    2. big picture: a run of rises or falls (`אחרי X ב2023 וY ב2024, זו כבר שנה שנייה ברציפות של
       ירידה.` and the neutral question `האם המגמה הזו תימשך גם ב2026?`), else the highest or lowest
       value since some period, else the value five years before. No question on sensitive topics
       (murder, terror, casualties).
    3. footer: `מקור: <organization>` and `לעוד מידע ומדדים נוספים: stateofthenation.co.il`, always
       the site itself, not the index page (the index link is kept in `facts.indexUrl`).
    When the post is too long for X, the question goes first, then the big picture line.
  - Red Flags (`src/lib/socialRedFlags.ts`): no dashes in the post text, except in links and in the
    `מקור:` line, which names the source as written (Amir, 25.12.2026).
  - Dedupe key `office_index_update:<indexId>:<latestLabel>:x`: one draft per index and data point,
    ever. "דחייה" in the admin deletes the post and its image (`DELETE /api/social/posts/<id>`,
    after a confirm; published posts are kept). An automatic draft's key goes to
    `social_dismissed` (in schema_social_posts.sql), so the drafter never makes it again.
- `src/server/socialDrafter.ts`: looks back 7 days of `office-kpis` updates on every run (so data
  that reached the site late is drafted on the next run), adds at most 5 drafts per run, newest first,
  and reports what it skipped and why.
- Each draft has `scheduled_at` = the time it was made, so it shows on that day in the calendar. Its
  status stays `draft`: nothing is published, and there is no automatic publisher yet. Amir sets
  the real time when approving it.
- The draft stores its card (`visual.card`, the ShareCardModel built with the same numbers as the
  text). Right after a run, the admin page draws each card and saves the PNG
  (`POST /api/social/posts/<id>/image` → `social/posts/<id>/x.png`, then `image_paths`). The editor
  shows the saved image and a button to make it again.
- `POST /api/social/drafts` (same admin password header) runs it; the admin's "טיוטות מעדכוני האתר"
  button calls it.
- **Draft from an index, by hand:** "פוסט חדש" in the admin opens on "מתוך מדד": pick an office and
  an index (`GET /api/social/drafts` lists them) and `POST /api/social/drafts {indexId}` makes a draft
  from its latest value on the site, with the same text and card, whether or not there is new data.
  It is `created_by: 'manual'` with a key of its own (`...:manual:<time>`), so it can be made again.
  The draft opens in the editor while its image is saved. "טקסט חופשי" is the plain manual post.

Not yet: Knesset Committee Summary (in Notion, `automated: false`: needs a protocol summary and the
committee table card), polls, Telegram, LLM text.

## 4. Renderer and the share button (one design, two users)

The share button on the charts does nothing yet (`ChartActions.onShare` is optional; the dashboard panel
only shares a link). The old `exportOfficeChartImage.ts` (removed in 1636e1b) built the frame client side
with `html-to-image`. Plan:

- **One component:** `ShareCard` (`src/components/share/`) renders a chart in the post design language for
  a given format. It takes plain data, so the site and the automation feed it the same way.
- **One render page:** `/share/render/[template]?key=…&range=…&format=x|square|story` renders only the
  `ShareCard`, at the format's exact pixel size, from server data. No header, no fonts loaded late, a
  `data-ready` flag when the chart has drawn.
- **Share button (site visitors):** builds the same `ShareCard` off screen and exports it with
  `html-to-image` + `sharePngImage()` (clipboard on desktop, native share on mobile, download as fallback),
  as the dream government posters already do.
- **Automation:** Playwright in the GitHub Action opens the render page and screenshots the card. A real
  browser renders Hebrew RTL and the existing SVG charts correctly; `next/og` (satori) is not used because
  its RTL support is weak.
- **Storage:** PNGs go to a Supabase Storage bucket `social` (`posts/<post id>/<format>.png`). Watch the
  storage meter already on the admin page.

**Built (version D chosen on the design canvas):**
- `src/components/share/shareCardModel.ts`: the numbers and chart geometry as plain data (tested):
  value labels every 3 years back from the latest (wider for long series), the peak with its month,
  the latest point, year ticks, the change line ("עלייה של 9.6% לעומת 2024", a year back for monthly
  data), source name from the source link, minister columns as on the site's band.
- `src/components/share/ShareCard.tsx`: the card at 1200×675, inline styles only.
- `src/components/share/useShareChartImage.tsx`: the share button flow (off-screen card →
  `exportNodeToPng` → `sharePngImage`). Wired on the dashboard chart and the homepage carousel.
- `src/components/share/portraitCardModel.ts` + `PortraitShareCard.tsx`: the same card in 4:5 (1080×1350) for
  Instagram and Facebook, made from the stored 16:9 card, so older drafts get it too. The post's platform
  picks the size (`cardForPlatform`); saving a new platform redraws a saved image.
- `/share/render/chart?index=<id>[&from=<year>][&eras=pm][&format=portrait]`: the bare card from server data for
  Playwright (`[data-share-card][data-ready]`), not indexed.

## 5. Design language (built together)

Starting point already agreed in Notion: white margin, 4px `#4890fd` border, site logo, watermark with the
site URL, Heebo, RTL, the site's chart style. To decide together:

| Topic | Options to try |
|---|---|
| Formats | X 16:9 1200×675 first; later 4:5 1080×1350 (Instagram/Facebook) and 9:16 story |
| Templates | single index chart · big number with change · two series compare · committee table (Notion spec) · minister timeline band · weekly digest grid |
| Hierarchy | headline (the fact) → the chart → source and date line → logo and URL |
| Colour | blue for the index, red only for alert indexes (as on the site), grey for context |
| Chart rules | fewer ticks than the site, last value labelled, range that shows the change honestly (no cut axis) |

Way of working: I build each template as a live page with real data in 2 or 3 variants, you pick and
comment, we fix the winner as tokens and components in `ShareCard`, and only then wire the share button.

## 6. Data model (needs approval before any migration)

```sql
create table social_posts (
  id bigint generated always as identity primary key,
  post_type text not null,
  platform text not null check (platform in ('x','instagram','facebook')),
  status text not null default 'draft'
    check (status in ('draft','approved','scheduled','publishing','published','failed','rejected')),
  text text not null,
  facts jsonb,                         -- what the text is allowed to say
  visual jsonb,                        -- template, index key, range, format
  image_paths text[],                  -- Storage paths of rendered PNGs
  red_flags jsonb,                     -- linter result
  source_update_id bigint references site_updates(id),
  source_ref jsonb,                    -- e.g. committee session id
  scheduled_at timestamptz,
  approved_at timestamptz,
  published_at timestamptz,
  external_id text,                    -- tweet id
  external_url text,
  error text,
  created_by text not null default 'auto',  -- 'auto' | 'manual'
  dedupe_key text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- RLS on, no anon access at all (drafts are private). Writes: service role from server routes only.
```

## 7. Admin page `/admin/social`

New item "רשתות חברתיות" in `ADMIN_NAV`.

- **Calendar:** month and week views, a chip per post coloured by status (draft grey, scheduled blue,
  published green, failed red), drag to reschedule.
- **Drafts tray:** unscheduled drafts beside the calendar; drag one onto a day to schedule it.
- **Editor panel:** image preview with format switch and "render again", text editor with live character
  count and Red Flags results, facts JSON for checking numbers, schedule time, buttons: approve and
  schedule, save draft, reject, publish now.
- **Manual post:** "new post" from any chart (pick index, range, template) for posts that no pipeline made.
- **Mark as published (built):** "סימון כפורסם" records a post Amir published by hand, with its link if given
  (`mark_published` in `src/lib/socialPosts.ts`). Nothing is sent. The post is then frozen.
- **History:** published posts with link to the post on X.

All reads and writes go through server route handlers (`src/app/api/social/...`) with the service role
key and a server side password check, like `src/server/knessetEditAuth.ts`. The /admin gate itself now also
checks its password on the server (`/api/pipeline-session`, httpOnly cookie); /api/social keeps its own
`SOCIAL_ADMIN_SECRET` check on top of it.

## 8. Publisher

- Workflow `social-publish.yml`, cron every 15 minutes (plus `workflow_dispatch` for "publish now").
- Takes posts with `status = 'scheduled'` and `scheduled_at <= now()`, sets `publishing` (lock), uploads
  the media and posts through the X API, saves `external_id`/`external_url`, sets `published` or `failed`
  with the error. Records a `pipeline_runs` row (`pipeline = 'social'`) so it shows on the pipelines page.
- Safety switches: a repo variable `SOCIAL_LIVE=true` is needed to post at all (like `OFFICE_KPI_LIVE`);
  the Red Flags linter runs again just before posting; a daily cap.
- Rule from Notion, kept: nothing is posted without Amir's command. Approving and scheduling a post in the
  admin is that command for that one post; auto drafts never skip it.

## Build order

1. **Design language + share button:** `ShareCard`, render page, two or three templates designed together,
   share button live on the site. Useful on its own, and it is the renderer the automation needs.
2. **Data model + admin calendar** with manual posts (after schema approval).
3. **Drafter** from `site_updates`, starting with the office index update and the committee summary.
4. **Publisher** to X, first with "publish now" only, then scheduled.
5. Later: Instagram/Facebook formats and Meta API, weekly digest, post performance back into the admin.

## Open questions

- Is approving + scheduling in the admin the "direct command" for that post, or must each post also be
  confirmed at publish time?
- X API access: which tier/plan the account has (posting with media needs write access and has a cost
  and monthly limits), or use a scheduling service (Buffer, Typefully) instead of the API directly.
- Which post type goes first after the office index update.
- Approval for the `social_posts` table and the `social` Storage bucket.
