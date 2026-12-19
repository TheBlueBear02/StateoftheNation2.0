-- Police yearbook corrections (editions 2022, 2024 and 2025, checked 2026-12-18).
-- Apply in the Supabase SQL Editor. Everything is one DO statement, so it is
-- all-or-nothing: if a live value is not what this file expects, it raises an
-- error and nothing changes. Running it again after success is harmless.
--
--   index 7   גניבות רכב      2024  (missing) -> 21395   edition 2025, table 1.12b, p. 24
--   index 7   גניבות רכב      2025  (missing) -> 17735   edition 2025, table 1.12b, p. 24
--   index 25  מעצרים פליליים  2020  45816     -> 45916   edition 2022, table 1.6, p. 23 (typo)
--   index 26  מתנדבי המשטרה   2024  42018     -> 36902   edition 2024, p. 13 (people, not positions)
--   index 26  מתנדבי המשטרה   2025  40632     -> 36412   edition 2025, p. 120 (people, not positions)
--
-- Also corrects the car theft description: the series counts police files, not
-- vehicles (2025: 17,735 files, 15,199 vehicles stolen).

do $fix$
declare
  f record;
  live numeric;
begin
  for f in
    select *
    from (values
      (7::bigint,  'גניבות רכב'::text,     date '2024-01-01', '2024'::text, null::numeric, 21395::numeric, '21,395'::text, 'שנתון 2025, לוח 1.12ב, עמ'' 24'::text),
      (7::bigint,  'גניבות רכב'::text,     date '2025-01-01', '2025'::text, null::numeric, 17735::numeric, '17,735'::text, 'שנתון 2025, לוח 1.12ב, עמ'' 24'::text),
      (25::bigint, 'מעצרים פליליים'::text, date '2020-01-01', '2020'::text, 45816::numeric, 45916::numeric, '45,916'::text, 'שנתון 2022, לוח 1.6, עמ'' 23'::text),
      (26::bigint, 'מתנדבי המשטרה'::text,  date '2024-01-01', '2024'::text, 42018::numeric, 36902::numeric, '36,902'::text, 'שנתון 2024, עמ'' 13'::text),
      (26::bigint, 'מתנדבי המשטרה'::text,  date '2025-01-01', '2025'::text, 40632::numeric, 36412::numeric, '36,412'::text, 'שנתון 2025, עמ'' 120'::text)
    ) as t(idx, idx_name, rec, lbl, old_value, new_value, raw, evidence)
  loop
    -- Guard: right index, and the value is as reviewed (or already fixed)
    if not exists (
      select 1 from public.indexes i where i.id = f.idx and i.name = f.idx_name
    ) then
      raise exception 'index id/name mismatch: % %', f.idx, f.idx_name;
    end if;

    live := (
      select d.value from public.index_data d
      where d.index_id = f.idx and d.recorded_at = f.rec
    );
    if live is distinct from f.old_value and live is distinct from f.new_value then
      raise exception 'live value changed since review: % % = %', f.idx_name, f.lbl, live;
    end if;

    -- Review log: retire other candidates for this point, record the fix
    update public.index_data_candidates c
    set status = 'superseded'
    where c.index_id = f.idx
      and c.recorded_at = f.rec
      and c.value <> f.new_value
      and c.status in ('pending', 'approved', 'published');

    insert into public.index_data_candidates as c
      (index_id, recorded_at, label, value, raw_value, method, evidence,
       kind, previous_value, status, reviewed_by, reviewed_at)
    values
      (f.idx, f.rec, f.lbl, f.new_value, f.raw, 'manual',
       jsonb_build_object('quote', f.evidence),
       case when f.old_value is null then 'new' else 'revision' end,
       f.old_value, 'published', 'fix_police_yearbook_2025.sql', now())
    on conflict (index_id, recorded_at, value, method) do update
    set status = 'published',
        reviewed_by = excluded.reviewed_by,
        reviewed_at = excluded.reviewed_at
    where c.status <> 'published';

    -- Live value
    insert into public.index_data (index_id, recorded_at, label, value)
    values (f.idx, f.rec, f.lbl, f.new_value)
    on conflict (index_id, recorded_at) do update
    set value = excluded.value, label = excluded.label;
  end loop;

  update public.indexes
  set info = 'מספר תיקי החקירה שנפתחו בשנה על גניבת רכב או שימוש ברכב ללא רשות'
  where id = 7 and name = 'גניבות רכב';
end
$fix$;

-- Result check: expect 5 rows with 21395, 17735, 45916, 36902, 36412.
select i.name, d.label, d.value
from public.index_data d
join public.indexes i on i.id = d.index_id
where (d.index_id = 7 and d.label in ('2024', '2025'))
   or (d.index_id = 25 and d.label = '2020')
   or (d.index_id = 26 and d.label in ('2024', '2025'))
order by d.index_id, d.label;
