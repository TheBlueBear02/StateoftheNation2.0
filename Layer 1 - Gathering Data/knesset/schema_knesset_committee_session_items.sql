-- Committee agenda items (סעיפי סדר יום) for sessions already in
-- knesset_committee_sessions.
-- Apply manually in the Supabase SQL Editor (idempotent). Do not run this
-- from the daily workflow. Prerequisite: public.knesset_committee_sessions.
--
-- Source: OData ParliamentInfo.svc KNS_CmtSessionItem, current Knesset only.
-- ItemID + ItemTypeID are the raw Knesset keys (a bill, law action, etc.).
-- There is no bills table yet, so they are not foreign keys. Type and status
-- names come from KNS_ItemType and KNS_Status when those lookups have the id.
-- Upsert key: knesset_cmt_session_item_id (OData CmtSessionItemID).

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.knesset_committee_session_items (
  id bigint generated always as identity primary key,
  knesset_cmt_session_item_id integer not null,
  session_id bigint not null
    references public.knesset_committee_sessions (id) on delete cascade,
  knesset_item_id integer not null,
  item_type_id integer not null,
  item_type_desc text,
  ordinal integer,
  status_id integer,
  status_desc text,
  name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint knesset_committee_session_items_odata_id_key
    unique (knesset_cmt_session_item_id),
  constraint knesset_committee_session_items_ordinal_nonneg_check
    check (ordinal is null or ordinal >= 0)
);

comment on table public.knesset_committee_session_items is
  'Agenda items for a committee session (KNS_CmtSessionItem). Current Knesset only.';

comment on column public.knesset_committee_session_items.knesset_cmt_session_item_id is
  'OData KNS_CmtSessionItem.CmtSessionItemID. Upsert key.';

comment on column public.knesset_committee_session_items.knesset_item_id is
  'OData ItemID. The bill, query, agenda motion, or other row this item points at. Not a foreign key; there is no bills table yet. Interpret with item_type_id.';

comment on column public.knesset_committee_session_items.item_type_id is
  'OData ItemTypeID. item_type_desc is KNS_ItemType.Desc when that lookup contains the id.';

comment on column public.knesset_committee_session_items.status_id is
  'OData StatusID. status_desc is KNS_Status.Desc when that lookup contains the id.';

-- Leading session_id covers the FK join and ON DELETE CASCADE.
create index if not exists knesset_committee_session_items_session_ordinal_idx
  on public.knesset_committee_session_items (session_id, ordinal);

create index if not exists knesset_committee_session_items_item_idx
  on public.knesset_committee_session_items (item_type_id, knesset_item_id);

drop trigger if exists set_updated_at_knesset_committee_session_items
  on public.knesset_committee_session_items;
create trigger set_updated_at_knesset_committee_session_items
  before update on public.knesset_committee_session_items
  for each row
  execute function public.set_updated_at();

alter table public.knesset_committee_session_items enable row level security;

grant select on public.knesset_committee_session_items to anon;

drop policy if exists "Public read knesset committee session items"
  on public.knesset_committee_session_items;
create policy "Public read knesset committee session items"
  on public.knesset_committee_session_items for select to anon using (true);
