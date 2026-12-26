-- Adds five housing indexes to משרד הבינוי והשיכון (office 2015), with their history from the CBS APIs.
-- Registry keys 96-100 in kpi_sources.yaml; the nightly pipeline keeps them current.
-- Apply in the Supabase SQL Editor. One DO statement, so it is all-or-nothing.
-- Running it again after success changes nothing: existing indexes and points are kept.

do $add$
declare
  ix record;
  p record;
  new_id bigint;
  added int;
begin
  if not exists (select 1 from public.offices where id = 2015 and name = 'משרד הבינוי והשיכון' and is_shown) then
    raise exception 'office 2015 is not the shown משרד הבינוי והשיכון this file expects';
  end if;

  for ix in
    select * from (values
    (96, 'עליית שכר הדירה', 'השינוי בשכר הדירה במשך השנה באחוזים (%), מדצמבר לדצמבר', '/images/offices/משרד הבינוי והשיכון/עליית שכר הדירה.svg', true, false, 'bar', 'https://www.cbs.gov.il/he/subjects/Pages/%D7%9E%D7%93%D7%93-%D7%94%D7%9E%D7%97%D7%99%D7%A8%D7%99%D7%9D-%D7%9C%D7%A6%D7%A8%D7%9B%D7%9F.aspx'),
    (97, 'התחלות בנייה', 'מספר הדירות שהחלה בנייתן בשנה', '/images/offices/משרד הבינוי והשיכון/התחלות בנייה.svg', true, true, 'bar', 'https://www.cbs.gov.il/he/subjects/Pages/%D7%94%D7%AA%D7%97%D7%9C%D7%95%D7%AA-%D7%91%D7%A0%D7%99%D7%99%D7%94-%D7%95%D7%92%D7%9E%D7%A8-%D7%91%D7%A0%D7%99%D7%99%D7%94.aspx'),
    (98, 'גמר בנייה', 'מספר הדירות שבנייתן הסתיימה בשנה', '/images/offices/משרד הבינוי והשיכון/גמר בנייה.svg', true, true, 'bar', 'https://www.cbs.gov.il/he/subjects/Pages/%D7%94%D7%AA%D7%97%D7%9C%D7%95%D7%AA-%D7%91%D7%A0%D7%99%D7%99%D7%94-%D7%95%D7%92%D7%9E%D7%A8-%D7%91%D7%A0%D7%99%D7%99%D7%94.aspx'),
    (99, 'חודשי היצע', 'כמה חודשים יידרשו למכור את כל הדירות החדשות שטרם נמכרו, בקצב המכירות הנוכחי. ממוצע השנה', '/images/offices/משרד הבינוי והשיכון/חודשי היצע.svg', false, false, 'line', 'https://www.cbs.gov.il/he/subjects/Pages/%D7%9E%D7%9B%D7%99%D7%A8%D7%AA-%D7%93%D7%99%D7%A8%D7%95%D7%AA-%D7%97%D7%93%D7%A9%D7%95%D7%AA.aspx'),
    (100, 'משך בניית דירה', 'מספר החודשים הממוצע מתחילת הבנייה ועד סיומה של בניין מגורים', '/images/offices/משרד הבינוי והשיכון/משך בניית דירה.svg', true, false, 'line', 'https://www.cbs.gov.il/he/subjects/Pages/%D7%94%D7%AA%D7%97%D7%9C%D7%95%D7%AA-%D7%91%D7%A0%D7%99%D7%99%D7%94-%D7%95%D7%92%D7%9E%D7%A8-%D7%91%D7%A0%D7%99%D7%99%D7%94.aspx')
    ) as t(reg_key, name, info, icon, is_kpi, higher_is_better, chart_type, source)
  loop
    new_id := (select i.id from public.indexes i where i.office_id = 2015 and i.name = ix.name);
    if new_id is null then
      insert into public.indexes
        (office_id, name, info, icon, is_kpi, alert, higher_is_better, chart_type, source, is_shown)
      values
        (2015, ix.name, ix.info, ix.icon, ix.is_kpi, false, ix.higher_is_better, ix.chart_type, ix.source, true)
      returning id into new_id;
    end if;

    for p in
      select * from (values
    ('עליית שכר הדירה', 2009, 5.9, 'CBS API index/data/price id 120460, December percentYear'),
    ('עליית שכר הדירה', 2010, 4.0, 'CBS API index/data/price id 120460, December percentYear'),
    ('עליית שכר הדירה', 2011, 4.3, 'CBS API index/data/price id 120460, December percentYear'),
    ('עליית שכר הדירה', 2012, 2.8, 'CBS API index/data/price id 120460, December percentYear'),
    ('עליית שכר הדירה', 2013, 2.0, 'CBS API index/data/price id 120460, December percentYear'),
    ('עליית שכר הדירה', 2014, 1.7, 'CBS API index/data/price id 120460, December percentYear'),
    ('עליית שכר הדירה', 2015, 1.5, 'CBS API index/data/price id 120460, December percentYear'),
    ('עליית שכר הדירה', 2016, 1.3, 'CBS API index/data/price id 120460, December percentYear'),
    ('עליית שכר הדירה', 2017, 1.5, 'CBS API index/data/price id 120460, December percentYear'),
    ('עליית שכר הדירה', 2018, 1.6, 'CBS API index/data/price id 120460, December percentYear'),
    ('עליית שכר הדירה', 2019, 1.5, 'CBS API index/data/price id 120460, December percentYear'),
    ('עליית שכר הדירה', 2020, 0.6, 'CBS API index/data/price id 120460, December percentYear'),
    ('עליית שכר הדירה', 2021, 1.1, 'CBS API index/data/price id 120460, December percentYear'),
    ('עליית שכר הדירה', 2022, 4.6, 'CBS API index/data/price id 120460, December percentYear'),
    ('עליית שכר הדירה', 2023, 5.5, 'CBS API index/data/price id 120460, December percentYear'),
    ('עליית שכר הדירה', 2024, 3.5, 'CBS API index/data/price id 120460, December percentYear'),
    ('עליית שכר הדירה', 2025, 3.4, 'CBS API index/data/price id 120460, December percentYear'),
    ('התחלות בנייה', 2009, 34979, 'CBS API series 674272'),
    ('התחלות בנייה', 2010, 40413, 'CBS API series 674272'),
    ('התחלות בנייה', 2011, 46559, 'CBS API series 674272'),
    ('התחלות בנייה', 2012, 43526, 'CBS API series 674272'),
    ('התחלות בנייה', 2013, 47829, 'CBS API series 674272'),
    ('התחלות בנייה', 2014, 47688, 'CBS API series 674272'),
    ('התחלות בנייה', 2015, 53709, 'CBS API series 674272'),
    ('התחלות בנייה', 2016, 56923, 'CBS API series 674272'),
    ('התחלות בנייה', 2017, 55898, 'CBS API series 674272'),
    ('התחלות בנייה', 2018, 55943, 'CBS API series 674272'),
    ('התחלות בנייה', 2019, 56429, 'CBS API series 674272'),
    ('התחלות בנייה', 2020, 56676, 'CBS API series 674272'),
    ('התחלות בנייה', 2021, 64615, 'CBS API series 674272'),
    ('התחלות בנייה', 2022, 69570, 'CBS API series 674272'),
    ('התחלות בנייה', 2023, 65487, 'CBS API series 674272'),
    ('התחלות בנייה', 2024, 71155, 'CBS API series 674272'),
    ('התחלות בנייה', 2025, 80834, 'CBS API series 674272'),
    ('גמר בנייה', 2009, 32694, 'CBS API series 674280'),
    ('גמר בנייה', 2010, 33368, 'CBS API series 674280'),
    ('גמר בנייה', 2011, 34358, 'CBS API series 674280'),
    ('גמר בנייה', 2012, 37545, 'CBS API series 674280'),
    ('גמר בנייה', 2013, 42603, 'CBS API series 674280'),
    ('גמר בנייה', 2014, 44772, 'CBS API series 674280'),
    ('גמר בנייה', 2015, 44758, 'CBS API series 674280'),
    ('גמר בנייה', 2016, 46627, 'CBS API series 674280'),
    ('גמר בנייה', 2017, 50131, 'CBS API series 674280'),
    ('גמר בנייה', 2018, 52758, 'CBS API series 674280'),
    ('גמר בנייה', 2019, 53282, 'CBS API series 674280'),
    ('גמר בנייה', 2020, 50414, 'CBS API series 674280'),
    ('גמר בנייה', 2021, 47136, 'CBS API series 674280'),
    ('גמר בנייה', 2022, 53375, 'CBS API series 674280'),
    ('גמר בנייה', 2023, 61008, 'CBS API series 674280'),
    ('גמר בנייה', 2024, 54518, 'CBS API series 674280'),
    ('גמר בנייה', 2025, 60468, 'CBS API series 674280'),
    ('חודשי היצע', 2019, 14.9, 'CBS API series 574500, average of 12 months'),
    ('חודשי היצע', 2020, 13.6, 'CBS API series 574500, average of 12 months'),
    ('חודשי היצע', 2021, 9.9, 'CBS API series 574500, average of 12 months'),
    ('חודשי היצע', 2022, 15.1, 'CBS API series 574500, average of 12 months'),
    ('חודשי היצע', 2023, 22.5, 'CBS API series 574500, average of 12 months'),
    ('חודשי היצע', 2024, 19.3, 'CBS API series 574500, average of 12 months'),
    ('חודשי היצע', 2025, 28.6, 'CBS API series 574500, average of 12 months'),
    ('משך בניית דירה', 2009, 26.6, 'CBS API series 574032'),
    ('משך בניית דירה', 2010, 26.3, 'CBS API series 574032'),
    ('משך בניית דירה', 2011, 24.8, 'CBS API series 574032'),
    ('משך בניית דירה', 2012, 25.4, 'CBS API series 574032'),
    ('משך בניית דירה', 2013, 25.6, 'CBS API series 574032'),
    ('משך בניית דירה', 2014, 27.3, 'CBS API series 574032'),
    ('משך בניית דירה', 2015, 27.9, 'CBS API series 574032'),
    ('משך בניית דירה', 2016, 28.0, 'CBS API series 574032'),
    ('משך בניית דירה', 2017, 28.6, 'CBS API series 574032'),
    ('משך בניית דירה', 2018, 29.3, 'CBS API series 574032'),
    ('משך בניית דירה', 2019, 29.2, 'CBS API series 574032'),
    ('משך בניית דירה', 2020, 31.2, 'CBS API series 574032'),
    ('משך בניית דירה', 2021, 31.0, 'CBS API series 574032'),
    ('משך בניית דירה', 2022, 33.0, 'CBS API series 574032'),
    ('משך בניית דירה', 2023, 32.8, 'CBS API series 574032'),
    ('משך בניית דירה', 2024, 34.3, 'CBS API series 574032'),
    ('משך בניית דירה', 2025, 37.8, 'CBS API series 574032')
      ) as v(index_name, year, value, quote)
      where v.index_name = ix.name
    loop
      insert into public.index_data (index_id, recorded_at, label, value)
      values (new_id, make_date(p.year, 1, 1), p.year::text, p.value)
      on conflict (index_id, recorded_at) do nothing;
      get diagnostics added = row_count;

      if added = 1 then
        insert into public.index_data_candidates
          (index_id, recorded_at, label, value, raw_value, method, evidence,
           kind, status, reviewed_by, reviewed_at)
        values
          (new_id, make_date(p.year, 1, 1), p.year::text, p.value, p.value::text, 'api',
           jsonb_build_object('quote', p.quote), 'new', 'published',
           'add_housing_indexes.sql', now())
        on conflict (index_id, recorded_at, value, method) do nothing;
      end if;
    end loop;
  end loop;
end
$add$;

-- Result check: expect 5 rows ending in 2025. Points: 17 each, 7 for חודשי היצע.
select i.id, i.name, count(*) as points,
       min(d.label) as first_year, max(d.label) as last_year,
       (array_agg(d.value order by d.recorded_at desc))[1] as latest
from public.indexes i
join public.index_data d on d.index_id = i.id
where i.office_id = 2015
  and i.name in ('עליית שכר הדירה', 'התחלות בנייה', 'גמר בנייה', 'חודשי היצע', 'משך בניית דירה')
group by i.id, i.name
order by i.id;
