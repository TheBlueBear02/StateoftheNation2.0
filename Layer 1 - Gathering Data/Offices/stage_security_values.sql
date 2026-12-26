-- Two hand-checked values for indexes that have no automatic source, sent to the review
-- queue (status 'pending'), not published. Approve or reject them in the review page.
-- Apply in the Supabase SQL Editor. One DO statement: if an index is not what this file
-- expects, it raises an error and nothing changes. Running it again is harmless.
--
--   אמון במשטרה (index 24)  2025  (missing) -> 35
--     IDI, "המשטרה וביטחון הפנים בראי החברה הישראלית 2025", https://www.idi.org.il/articles/62283
--     "19% בלבד נותנים אמון גבוה, לעומת 35% מהציבור היהודי" (the series is Jewish respondents;
--     the same article's chart has 2009-2022 exactly as the site).
--
--   נרצחים (index 49)  2024  307 -> 282
--     Knesset Research and Information Center, "נתוני נרצחים ערבים בשנים 2024-2023",
--     29.12.2025, p. 1, police data: "מספר קורבנות הרצח הכולל היה 173 ב-2021, 148 ב-2022,
--     300 ב-2023 ו-282 ב-2024". No source for 307 was found; 2021-2023 on the site match.

do $stage$
declare
  f record;
  live numeric;
begin
  if not exists (select 1 from public.indexes i where i.id = 24 and i.name = 'אמון במשטרה') then
    raise exception 'index 24 is not אמון במשטרה';
  end if;
  if not exists (select 1 from public.indexes i where i.id = 49 and i.name = 'נרצחים') then
    raise exception 'index 49 is not נרצחים';
  end if;

  for f in
    select *
    from (values
      (24, date '2025-01-01', '2025'::text, null::numeric, 35::numeric,
       'https://www.idi.org.il/articles/62283'::text,
       '19% בלבד נותנים אמון גבוה, לעומת 35% מהציבור היהודי'::text),
      (49, date '2024-01-01', '2024'::text, 307::numeric, 282::numeric,
       'https://fs.knesset.gov.il/globaldocs/MMM/f13d1671-a6e1-f011-a866-005056aa9911/2_f13d1671-a6e1-f011-a866-005056aa9911_11_21359.pdf'::text,
       'מספר קורבנות הרצח הכולל היה 173 ב-2021, 148 ב-2022, 300 ב-2023 ו-282 ב-2024'::text)
    ) as t(index_id, rec, lbl, old_value, new_value, url, quote)
  loop
    live := (
      select d.value from public.index_data d
      where d.index_id = f.index_id and d.recorded_at = f.rec
    );
    if live is distinct from f.old_value and live is distinct from f.new_value then
      raise exception 'live value changed since review: index % % = %', f.index_id, f.lbl, live;
    end if;
    if live is not distinct from f.new_value then
      continue;  -- already fixed
    end if;

    insert into public.index_data_candidates as c
      (index_id, recorded_at, label, value, raw_value, method, evidence,
       kind, previous_value, status)
    values
      (f.index_id, f.rec, f.lbl, f.new_value, f.new_value::text, 'manual',
       jsonb_build_object('quote', f.quote, 'source_url', f.url,
                          'staged_by', 'stage_security_values.sql'),
       case when f.old_value is null then 'new' else 'revision' end,
       f.old_value, 'pending')
    on conflict (index_id, recorded_at, value, method) do nothing;
  end loop;
end
$stage$;

-- Result check: expect the two pending rows.
select c.index_id, c.label, c.value, c.previous_value, c.kind, c.status
from public.index_data_candidates c
where c.evidence ->> 'staged_by' = 'stage_security_values.sql'
order by c.index_id;
