-- social_posts — Layer 3 social media drafts, schedule and publish log (/admin/social)
-- Apply manually in Supabase SQL editor.
--
-- Lifecycle:
--   draft      made by the drafter (created_by = 'auto') or by hand in the admin ('manual')
--   scheduled  Amir approved it and picked a time: this is the command to publish this one post
--   publishing the publisher took it (lock, so two runs never post it twice)
--   published  posted; external_id / external_url point at the post
--   failed     the publisher tried and got an error (see error); can be rescheduled
--   rejected   kept for history, never posted

create table if not exists social_posts (
  id bigint generated always as identity primary key,
  post_type text not null,                 -- key in src/content/socialPostTypes.ts, or 'manual'
  platform text not null default 'x'
    check (platform in ('x', 'instagram', 'facebook')),
  status text not null default 'draft'
    check (status in ('draft', 'scheduled', 'publishing', 'published', 'failed', 'rejected')),
  title text not null,                     -- short internal label for the calendar chip
  body text not null default '',           -- the post text as it will be published
  facts jsonb,                             -- verified facts the text may use
  visual jsonb,                            -- { template, indexKey, range, format }
  image_paths text[] not null default '{}',-- paths in the "social" Storage bucket
  red_flags jsonb,                         -- last linter result
  source_update_id bigint references site_updates (id) on delete set null,
  source_ref jsonb,                        -- other source ids (e.g. committee session)
  scheduled_at timestamptz,
  approved_at timestamptz,
  published_at timestamptz,
  external_id text,
  external_url text,
  error text,
  notes text,
  created_by text not null default 'auto' check (created_by in ('auto', 'manual')),
  dedupe_key text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint social_posts_scheduled_has_time
    check (status not in ('scheduled', 'publishing') or scheduled_at is not null)
);

create index if not exists social_posts_scheduled_at_idx
  on social_posts (scheduled_at);

create index if not exists social_posts_status_idx
  on social_posts (status, scheduled_at);

create or replace function social_posts_touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists social_posts_touch_updated_at on social_posts;
create trigger social_posts_touch_updated_at
  before update on social_posts
  for each row execute function social_posts_touch_updated_at();

-- Drafts are private: RLS on and no policy at all, so anon / authenticated read nothing.
-- Reads and writes: service role only, from /api/social and the Layer 3 workflows.
alter table social_posts enable row level security;

-- social_dismissed: automatic drafts Amir deleted ("דחייה" in the admin). The post itself is gone;
-- its dedupe key stays here so the drafter never makes the same draft again.
-- Safe to run on its own if social_posts was already applied.
create table if not exists social_dismissed (
  dedupe_key text primary key,
  post_type text not null,
  title text not null,
  dismissed_at timestamptz not null default now()
);

alter table social_dismissed enable row level security;

-- Storage: private bucket for rendered post images (posts/<post id>/<format>.png).
-- The admin sees them through short-lived signed URLs made on the server.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('social', 'social', false, 5242880, array['image/png', 'image/jpeg'])
on conflict (id) do nothing;
