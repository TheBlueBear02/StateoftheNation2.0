-- A public source link for each data point (index_data.source_url).
--
-- Clicking a bar or a point on a chart opens this link. Points without one open the index's
-- main link (indexes.source), so null is normal: most older values were never stored with
-- a link of their own.
--
-- The link comes from the published row in index_data_candidates (the review table, which is
-- not public):
--   1. the public link entered for the stored document (kpi_documents.public_url)
--   2. evidence.source_url
--   3. source_url
-- Raw API addresses (JSON for machines) and uploaded files are skipped.
--
-- A trigger fills it for every value published from now on, by the nightly pipeline or the
-- review page. A script that writes index_data before its candidates row should set
-- source_url itself.
--
-- Prerequisites: schema_office_kpi_pipeline.sql, add_kpi_document_public_url.sql.
-- Run once in the Supabase SQL editor. Safe to run again.

begin;

alter table public.index_data
  add column if not exists source_url text;

alter table public.index_data
  drop constraint if exists index_data_source_url_check;
alter table public.index_data
  add constraint index_data_source_url_check
  check (source_url is null or source_url ~* '^https?://');

comment on column public.index_data.source_url is
  'Public page or file this value was taken from. Null: the site opens indexes.source instead.';

-- ── The public link of a published value, or null ────────────────────────────
create or replace function public.index_data_point_link(
  p_index_id bigint,
  p_recorded_at date,
  p_value numeric
) returns text
language sql
stable
set search_path = public
as $$
  select link.url
  from public.index_data_candidates c
  left join public.kpi_documents doc
    on doc.id::text = coalesce(c.evidence ->> 'document_id', c.document_id::text)
  cross join lateral (
    select replace(btrim(raw.url), ' ', '%20') as url
    from (values
      (1, doc.public_url),
      (2, c.evidence ->> 'source_url'),
      (3, c.source_url)
    ) as raw(priority, url)
    where btrim(raw.url) ~* '^https?://'
      and btrim(raw.url) !~* '^https?://(api|apis|edge)\.'
      and btrim(raw.url) !~* '^https?://[^/]+/api/'
    order by raw.priority
    limit 1
  ) link
  where c.index_id = p_index_id
    and c.recorded_at = p_recorded_at
    and c.value = p_value
    and c.status = 'published'
  order by c.id desc
  limit 1
$$;

-- Only the database itself uses it.
revoke execute on function public.index_data_point_link(bigint, date, numeric)
  from public, anon, authenticated;
grant execute on function public.index_data_point_link(bigint, date, numeric)
  to service_role;

-- ── Fill it when a value is published ────────────────────────────────────────
create or replace function public.set_index_data_source_url()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.source_url is null then
      new.source_url := public.index_data_point_link(new.index_id, new.recorded_at::date, new.value::numeric);
    end if;
  elsif new.value is distinct from old.value
        and new.source_url is not distinct from old.source_url then
    -- The old link belongs to the old value, so it goes even when there is no new one.
    new.source_url := public.index_data_point_link(new.index_id, new.recorded_at::date, new.value::numeric);
  end if;
  return new;
end
$$;

drop trigger if exists index_data_source_url on public.index_data;
create trigger index_data_source_url
  before insert or update on public.index_data
  for each row execute function public.set_index_data_source_url();

-- ── Fill the values already on the site ──────────────────────────────────────
update public.index_data d
set source_url = found.url
from (
  select id, public.index_data_point_link(index_id, recorded_at::date, value::numeric) as url
  from public.index_data
  where source_url is null
) found
where d.id = found.id
  and found.url is not null;

commit;

-- The site reads the column through the API, which has to notice it.
notify pgrst, 'reload schema';

-- Check: points with a link of their own, per index.
select i.id, i.name, count(*) as points, count(d.source_url) as with_own_link
from public.indexes i
join public.index_data d on d.index_id = i.id
group by i.id, i.name
having count(d.source_url) > 0
order by i.id;
