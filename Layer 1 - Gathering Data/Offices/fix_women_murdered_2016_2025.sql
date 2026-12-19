-- רצח נשים (index 5): replace the series with the police yearbook table
-- "קורבנות רצח נשים - כללי" (all women murdered in the year, any motive), 2016-2025.
-- Apply in the Supabase SQL Editor. One DO statement, so it is all-or-nothing: if a
-- live value is not what this file expects, it raises an error and nothing changes.
-- Running it again after success is harmless.
--
--   2022  20 -> 23    2023  27 -> 32    2024  36 -> 35    2025  (missing) -> 46
--   2016-2021 stay the same.
--   2010-2015 are DELETED: they came from another source and the yearbooks we have do
--   not cover them. Old values, to restore them if needed:
--   2010=18, 2011=18, 2012=13, 2013=15, 2014=12, 2015=11.

do $fix$
declare
  f record;
  live numeric;
begin
  if not exists (
    select 1 from public.indexes i where i.id = 5 and i.name = 'רצח נשים'
  ) then
    raise exception 'index 5 is not רצח נשים';
  end if;

  if exists (
    select 1 from public.index_data d
    where d.index_id = 5
      and d.recorded_at < date '2016-01-01'
      and (extract(year from d.recorded_at)::int, d.value) not in
          ((2010, 18), (2011, 18), (2012, 13), (2013, 15), (2014, 12), (2015, 11))
  ) then
    raise exception 'a value before 2016 changed since review';
  end if;

  delete from public.index_data d
  where d.index_id = 5 and d.recorded_at < date '2016-01-01';

  for f in
    select *
    from (values
      (date '2016-01-01', '2016'::text, 28::numeric, 28::numeric, 'שנתון 2022, לוח 1.48, עמ'' 47'::text),
      (date '2017-01-01', '2017'::text, 21::numeric, 21::numeric, 'שנתון 2023, לוח 1.48, עמ'' 47'::text),
      (date '2018-01-01', '2018'::text, 29::numeric, 29::numeric, 'שנתון 2024, לוח 1.52, עמ'' 50'::text),
      (date '2019-01-01', '2019'::text, 17::numeric, 17::numeric, 'שנתון 2025, לוח 1.52, עמ'' 48'::text),
      (date '2020-01-01', '2020'::text, 29::numeric, 29::numeric, 'שנתון 2025, לוח 1.52, עמ'' 48'::text),
      (date '2021-01-01', '2021'::text, 27::numeric, 27::numeric, 'שנתון 2025, לוח 1.52, עמ'' 48'::text),
      (date '2022-01-01', '2022'::text, 20::numeric, 23::numeric, 'שנתון 2025, לוח 1.52, עמ'' 48'::text),
      (date '2023-01-01', '2023'::text, 27::numeric, 32::numeric, 'שנתון 2025, לוח 1.52, עמ'' 48'::text),
      (date '2024-01-01', '2024'::text, 36::numeric, 35::numeric, 'שנתון 2025, לוח 1.52, עמ'' 48'::text),
      (date '2025-01-01', '2025'::text, null::numeric, 46::numeric, 'שנתון 2025, לוח 1.52, עמ'' 48'::text)
    ) as t(rec, lbl, old_value, new_value, evidence)
  loop
    live := (
      select d.value from public.index_data d
      where d.index_id = 5 and d.recorded_at = f.rec
    );
    if live is distinct from f.old_value and live is distinct from f.new_value then
      raise exception 'live value changed since review: % = %', f.lbl, live;
    end if;

    update public.index_data_candidates c
    set status = 'superseded'
    where c.index_id = 5
      and c.recorded_at = f.rec
      and c.value <> f.new_value
      and c.status in ('pending', 'approved', 'published');

    insert into public.index_data_candidates as c
      (index_id, recorded_at, label, value, raw_value, method, evidence,
       kind, previous_value, status, reviewed_by, reviewed_at)
    values
      (5, f.rec, f.lbl, f.new_value, f.new_value::text, 'manual',
       jsonb_build_object('quote', f.evidence),
       case
         when f.old_value is null then 'new'
         when f.old_value = f.new_value then 'same'
         else 'revision'
       end,
       f.old_value, 'published', 'fix_women_murdered_2016_2025.sql', now())
    on conflict (index_id, recorded_at, value, method) do update
    set status = 'published',
        reviewed_by = excluded.reviewed_by,
        reviewed_at = excluded.reviewed_at
    where c.status <> 'published';

    insert into public.index_data (index_id, recorded_at, label, value)
    values (5, f.rec, f.lbl, f.new_value)
    on conflict (index_id, recorded_at) do update
    set value = excluded.value, label = excluded.label;
  end loop;

  update public.indexes
  set info = 'מספר הנשים שנרצחו בשנה, מכל מניע',
      source = 'https://www.gov.il/he/departments/publications/reports/police_statistical_2025'
  where id = 5;
end
$fix$;

-- Result check: expect 10 rows, 2016-2025: 28, 21, 29, 17, 29, 27, 23, 32, 35, 46.
select d.label, d.value
from public.index_data d
where d.index_id = 5
order by d.recorded_at;
