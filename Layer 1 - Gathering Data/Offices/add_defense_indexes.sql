-- Adds six indexes to משרד הביטחון (office 2005), with their history and a source per value.
-- Every index has at least 9 years with no missing year. Series start in 2009 or later, like the site.
-- Registry keys 120-125 in kpi_sources.yaml.
-- Apply in the Supabase SQL Editor. One DO statement, so it is all-or-nothing.
-- Running it again after success changes nothing: existing indexes and points are kept.
-- Notes:
--   2023 trust is the regular June survey, not the October / December wartime surveys.
--   IDF counts are revised later: 2023-2025 are the figures in the IDF's own 2026 summary.
--   Suspected suicides 2024: official answers vary (20 / 21 / 23); 21 is the IDF's published figure.

do $add$
declare
  ix record;
  p record;
  new_id bigint;
  added int;
begin
  if not exists (select 1 from public.offices where id = 2005 and name = 'משרד הביטחון' and is_shown) then
    raise exception 'office 2005 is not the shown משרד הביטחון this file expects';
  end if;

  for ix in
    select * from (values
    (2005::bigint, 'חללי צה"ל', 'מספר חיילי צה"ל שמתו בשנה במהלך שירותם, מכל הסיבות: פעילות מבצעית, תאונות, מחלות וחשד לאובדנות',
     '/images/offices/משרד הביטחון/חללי צהל.svg', true, false, 'bar',
     'https://www.mako.co.il/news-military/2027_q1/Article-e211b993f6ec2a1034.htm'),
    (2005::bigint, 'אובדנות בצה"ל', 'מספר החיילים בשירות פעיל (חובה, קבע ומילואים) שמתו בשנה בחשד לאובדנות. לא כולל מי שמתו אחרי השחרור',
     '/images/offices/משרד הביטחון/אובדנות בצהל.svg', true, false, 'bar',
     'https://www.ha-makom.co.il/idf-suicides-2026/'),
    (2005::bigint, 'אמון בצה"ל', 'שיעור היהודים בישראל שנותנים אמון בצה"ל (די הרבה או הרבה מאוד) במדד הדמוקרטיה, באחוזים',
     '/images/offices/משרד הביטחון/אמון בצהל.svg', true, true, 'line',
     'https://www.idi.org.il/media/33724/the-israeli-democracy-index-2026-full-hebrew-version.pdf'),
    (2005::bigint, 'הוצאה ביטחונית מהתוצר', 'ההוצאה הביטחונית של ישראל כאחוז מהתוצר המקומי הגולמי, לפי נתוני SIPRI',
     '/images/offices/משרד הביטחון/הוצאה ביטחונית מהתוצר.svg', false, true, 'line',
     'https://data.worldbank.org/indicator/MS.MIL.XPND.GD.ZS?locations=IL'),
    (2005::bigint, 'יצוא ביטחוני', 'היקף עסקאות היצוא הביטחוני של ישראל בשנה, במיליוני דולרים',
     '/images/offices/משרד הביטחון/יצוא ביטחוני.svg', true, true, 'bar',
     'https://www.enikos.gr/wp-content/uploads/2026/06/Israel-MOD-Defense-Exports-Update-2025.pdf'),
    (2005::bigint, 'קבילות חיילים', 'מספר הקבילות שהתקבלו בשנה אצל נציב קבילות החיילים',
     '/images/offices/משרד הביטחון/קבילות חיילים.svg', true, false, 'bar',
     'https://mod.gov.il/media/n2npnvbw/%D7%93%D7%95%D7%97-%D7%A0%D7%A6%D7%99%D7%91-%D7%A7%D7%91%D7%99%D7%9C%D7%95%D7%AA-%D7%94%D7%97%D7%99%D7%99%D7%9C%D7%99%D7%9D-53.pdf')
    ) as t(office_id, name, info, icon, is_kpi, higher_is_better, chart_type, source)
  loop
    new_id := (select i.id from public.indexes i where i.office_id = ix.office_id and i.name = ix.name);
    if new_id is null then
      insert into public.indexes
        (office_id, name, info, icon, is_kpi, alert, higher_is_better, chart_type, source, is_shown)
      values
        (ix.office_id, ix.name, ix.info, ix.icon, ix.is_kpi, false, ix.higher_is_better, ix.chart_type,
         ix.source, true)
      returning id into new_id;
    end if;

    for p in
      select * from (values
    ('חללי צה"ל', 2016, 41, 'אכ"א, סיכום 2016: 41 חללים, מהם 15 בהתאבדות', 'https://www.ynetnews.com/article/4904716'),
    ('חללי צה"ל', 2017, 55, 'אכ"א, סיכום 2019: 27 חללים ב-2019, 43 ב-2018, 55 ב-2017', 'https://news.walla.co.il/item/3336422'),
    ('חללי צה"ל', 2018, 43, 'אכ"א, סיכום 2019: 27 חללים ב-2019, 43 ב-2018, 55 ב-2017', 'https://news.walla.co.il/item/3336422'),
    ('חללי צה"ל', 2019, 27, 'אכ"א, סיכום 2019: 27 חללים ב-2019, 43 ב-2018, 55 ב-2017', 'https://news.walla.co.il/item/3336422'),
    ('חללי צה"ל', 2020, 28, 'אכ"א, סיכום 2020: 28 חיילים נפטרו', 'https://www.kan.org.il/item/?itemId=97522'),
    ('חללי צה"ל', 2021, 31, 'אכ"א, סיכום 2021: 31 חללים', 'https://ch10.co.il/news/715187/'),
    ('חללי צה"ל', 2022, 44, 'צה"ל, סיכום 2026: 44 ב-2022, 562 ב-2023, 368 ב-2024, 152 ב-2025, 113 ב-2026', 'https://www.mako.co.il/news-military/2027_q1/Article-e211b993f6ec2a1034.htm'),
    ('חללי צה"ל', 2023, 562, 'צה"ל, סיכום 2026: 44 ב-2022, 562 ב-2023, 368 ב-2024, 152 ב-2025, 113 ב-2026', 'https://www.mako.co.il/news-military/2027_q1/Article-e211b993f6ec2a1034.htm'),
    ('חללי צה"ל', 2024, 368, 'צה"ל, סיכום 2026: 44 ב-2022, 562 ב-2023, 368 ב-2024, 152 ב-2025, 113 ב-2026', 'https://www.mako.co.il/news-military/2027_q1/Article-e211b993f6ec2a1034.htm'),
    ('חללי צה"ל', 2025, 152, 'צה"ל, סיכום 2026: 44 ב-2022, 562 ב-2023, 368 ב-2024, 152 ב-2025, 113 ב-2026', 'https://www.mako.co.il/news-military/2027_q1/Article-e211b993f6ec2a1034.htm'),
    ('חללי צה"ל', 2026, 113, 'צה"ל, סיכום 2026: 44 ב-2022, 562 ב-2023, 368 ב-2024, 152 ב-2025, 113 ב-2026', 'https://www.mako.co.il/news-military/2027_q1/Article-e211b993f6ec2a1034.htm'),
    ('אובדנות בצה"ל', 2016, 15, 'אכ"א, סיכום 2016: 15 חיילים התאבדו', 'https://www.ynetnews.com/article/4904716'),
    ('אובדנות בצה"ל', 2017, 16, 'מרכז המחקר והמידע של הכנסת, 26.10.2025, תרשים 1, עמ׳ 3 (14 חובה, 1 קבע, 1 מילואים)', 'https://fs.knesset.gov.il/globaldocs/MMM/f4d5ad9b-b767-f011-a85f-005056aa9911/2_f4d5ad9b-b767-f011-a85f-005056aa9911_11_21086.pdf'),
    ('אובדנות בצה"ל', 2018, 9, 'מרכז המחקר והמידע של הכנסת, 26.10.2025, תרשים 1, עמ׳ 3 (8 חובה, 1 מילואים)', 'https://fs.knesset.gov.il/globaldocs/MMM/f4d5ad9b-b767-f011-a85f-005056aa9911/2_f4d5ad9b-b767-f011-a85f-005056aa9911_11_21086.pdf'),
    ('אובדנות בצה"ל', 2019, 12, 'מרכז המחקר והמידע של הכנסת, 26.10.2025, תרשים 1, עמ׳ 3 (10 חובה, 2 קבע)', 'https://fs.knesset.gov.il/globaldocs/MMM/f4d5ad9b-b767-f011-a85f-005056aa9911/2_f4d5ad9b-b767-f011-a85f-005056aa9911_11_21086.pdf'),
    ('אובדנות בצה"ל', 2020, 9, 'גרף צה"ל בסיכום 2026: 9, 11, 14, 17, 21, 22, 26 בשנים 2020-2026', 'https://www.ha-makom.co.il/idf-suicides-2026/'),
    ('אובדנות בצה"ל', 2021, 11, 'גרף צה"ל בסיכום 2026: 9, 11, 14, 17, 21, 22, 26 בשנים 2020-2026', 'https://www.ha-makom.co.il/idf-suicides-2026/'),
    ('אובדנות בצה"ל', 2022, 14, 'גרף צה"ל בסיכום 2026: 9, 11, 14, 17, 21, 22, 26 בשנים 2020-2026', 'https://www.ha-makom.co.il/idf-suicides-2026/'),
    ('אובדנות בצה"ל', 2023, 17, 'גרף צה"ל בסיכום 2026: 9, 11, 14, 17, 21, 22, 26 בשנים 2020-2026', 'https://www.ha-makom.co.il/idf-suicides-2026/'),
    ('אובדנות בצה"ל', 2024, 21, 'גרף צה"ל בסיכום 2026: 9, 11, 14, 17, 21, 22, 26 בשנים 2020-2026', 'https://www.ha-makom.co.il/idf-suicides-2026/'),
    ('אובדנות בצה"ל', 2025, 22, 'גרף צה"ל בסיכום 2026: 9, 11, 14, 17, 21, 22, 26 בשנים 2020-2026', 'https://www.ha-makom.co.il/idf-suicides-2026/'),
    ('אובדנות בצה"ל', 2026, 26, 'גרף צה"ל בסיכום 2026: 9, 11, 14, 17, 21, 22, 26 בשנים 2020-2026', 'https://www.ha-makom.co.il/idf-suicides-2026/'),
    ('אמון בצה"ל', 2009, 88, 'מדד הדמוקרטיה 2024, נספח, שאלה 25, יהודים, עמ׳ 222', 'https://idi.org.il/media/26719/israeli-democracy-index-2024-hebrew.pdf'),
    ('אמון בצה"ל', 2010, 89, 'מדד הדמוקרטיה 2024, נספח, שאלה 25, יהודים, עמ׳ 222', 'https://idi.org.il/media/26719/israeli-democracy-index-2024-hebrew.pdf'),
    ('אמון בצה"ל', 2011, 94, 'מדד הדמוקרטיה 2024, נספח, שאלה 25, יהודים, עמ׳ 222', 'https://idi.org.il/media/26719/israeli-democracy-index-2024-hebrew.pdf'),
    ('אמון בצה"ל', 2012, 94, 'מדד הדמוקרטיה 2024, נספח, שאלה 25, יהודים, עמ׳ 222', 'https://idi.org.il/media/26719/israeli-democracy-index-2024-hebrew.pdf'),
    ('אמון בצה"ל', 2013, 91, 'מדד הדמוקרטיה 2024, נספח, שאלה 25, יהודים, עמ׳ 222', 'https://idi.org.il/media/26719/israeli-democracy-index-2024-hebrew.pdf'),
    ('אמון בצה"ל', 2014, 88, 'מדד הדמוקרטיה 2024, נספח, שאלה 25, יהודים, עמ׳ 222', 'https://idi.org.il/media/26719/israeli-democracy-index-2024-hebrew.pdf'),
    ('אמון בצה"ל', 2015, 93, 'מדד הדמוקרטיה 2024, נספח, שאלה 25, יהודים, עמ׳ 222', 'https://idi.org.il/media/26719/israeli-democracy-index-2024-hebrew.pdf'),
    ('אמון בצה"ל', 2016, 90, 'מדד הדמוקרטיה 2024, נספח, שאלה 25, יהודים, עמ׳ 222', 'https://idi.org.il/media/26719/israeli-democracy-index-2024-hebrew.pdf'),
    ('אמון בצה"ל', 2017, 88, 'מדד הדמוקרטיה 2024, נספח, שאלה 25, יהודים, עמ׳ 222', 'https://idi.org.il/media/26719/israeli-democracy-index-2024-hebrew.pdf'),
    ('אמון בצה"ל', 2018, 89, 'מדד הדמוקרטיה 2024, נספח, שאלה 25, יהודים, עמ׳ 222', 'https://idi.org.il/media/26719/israeli-democracy-index-2024-hebrew.pdf'),
    ('אמון בצה"ל', 2019, 90, 'מדד הדמוקרטיה 2024, נספח, שאלה 25, יהודים, עמ׳ 222', 'https://idi.org.il/media/26719/israeli-democracy-index-2024-hebrew.pdf'),
    ('אמון בצה"ל', 2020, 82, 'מדד הדמוקרטיה 2024, נספח, שאלה 25, יהודים, עמ׳ 222', 'https://idi.org.il/media/26719/israeli-democracy-index-2024-hebrew.pdf'),
    ('אמון בצה"ל', 2021, 90, 'מדד הדמוקרטיה 2024, נספח, שאלה 25, יהודים, עמ׳ 222', 'https://idi.org.il/media/26719/israeli-democracy-index-2024-hebrew.pdf'),
    ('אמון בצה"ל', 2022, 85, 'מדד הדמוקרטיה 2024, נספח, שאלה 25, יהודים, עמ׳ 222', 'https://idi.org.il/media/26719/israeli-democracy-index-2024-hebrew.pdf'),
    ('אמון בצה"ל', 2023, 86, 'מדד הדמוקרטיה 2024, נספח, שאלה 25, יהודים, עמ׳ 222 (סקר יוני 2023)', 'https://idi.org.il/media/26719/israeli-democracy-index-2024-hebrew.pdf'),
    ('אמון בצה"ל', 2024, 77, 'מדד הדמוקרטיה 2026, תרשים 2.5, יהודים, עמ׳ 62', 'https://www.idi.org.il/media/33724/the-israeli-democracy-index-2026-full-hebrew-version.pdf'),
    ('אמון בצה"ל', 2025, 83.5, 'מדד הדמוקרטיה 2026, תרשים 2.5, יהודים, עמ׳ 62', 'https://www.idi.org.il/media/33724/the-israeli-democracy-index-2026-full-hebrew-version.pdf'),
    ('אמון בצה"ל', 2026, 83, 'מדד הדמוקרטיה 2026, תרשים 2.5, יהודים, עמ׳ 62', 'https://www.idi.org.il/media/33724/the-israeli-democracy-index-2026-full-hebrew-version.pdf'),
    ('הוצאה ביטחונית מהתוצר', 2009, 5.92, 'World Bank / SIPRI, MS.MIL.XPND.GD.ZS', 'https://data.worldbank.org/indicator/MS.MIL.XPND.GD.ZS?locations=IL'),
    ('הוצאה ביטחונית מהתוצר', 2010, 5.71, 'World Bank / SIPRI, MS.MIL.XPND.GD.ZS', 'https://data.worldbank.org/indicator/MS.MIL.XPND.GD.ZS?locations=IL'),
    ('הוצאה ביטחונית מהתוצר', 2011, 5.43, 'World Bank / SIPRI, MS.MIL.XPND.GD.ZS', 'https://data.worldbank.org/indicator/MS.MIL.XPND.GD.ZS?locations=IL'),
    ('הוצאה ביטחונית מהתוצר', 2012, 5.31, 'World Bank / SIPRI, MS.MIL.XPND.GD.ZS', 'https://data.worldbank.org/indicator/MS.MIL.XPND.GD.ZS?locations=IL'),
    ('הוצאה ביטחונית מהתוצר', 2013, 5.28, 'World Bank / SIPRI, MS.MIL.XPND.GD.ZS', 'https://data.worldbank.org/indicator/MS.MIL.XPND.GD.ZS?locations=IL'),
    ('הוצאה ביטחונית מהתוצר', 2014, 5.46, 'World Bank / SIPRI, MS.MIL.XPND.GD.ZS', 'https://data.worldbank.org/indicator/MS.MIL.XPND.GD.ZS?locations=IL'),
    ('הוצאה ביטחונית מהתוצר', 2015, 5.28, 'World Bank / SIPRI, MS.MIL.XPND.GD.ZS', 'https://data.worldbank.org/indicator/MS.MIL.XPND.GD.ZS?locations=IL'),
    ('הוצאה ביטחונית מהתוצר', 2016, 5.17, 'World Bank / SIPRI, MS.MIL.XPND.GD.ZS', 'https://data.worldbank.org/indicator/MS.MIL.XPND.GD.ZS?locations=IL'),
    ('הוצאה ביטחונית מהתוצר', 2017, 5.27, 'World Bank / SIPRI, MS.MIL.XPND.GD.ZS', 'https://data.worldbank.org/indicator/MS.MIL.XPND.GD.ZS?locations=IL'),
    ('הוצאה ביטחונית מהתוצר', 2018, 5.13, 'World Bank / SIPRI, MS.MIL.XPND.GD.ZS', 'https://data.worldbank.org/indicator/MS.MIL.XPND.GD.ZS?locations=IL'),
    ('הוצאה ביטחונית מהתוצר', 2019, 4.96, 'World Bank / SIPRI, MS.MIL.XPND.GD.ZS', 'https://data.worldbank.org/indicator/MS.MIL.XPND.GD.ZS?locations=IL'),
    ('הוצאה ביטחונית מהתוצר', 2020, 5.12, 'World Bank / SIPRI, MS.MIL.XPND.GD.ZS', 'https://data.worldbank.org/indicator/MS.MIL.XPND.GD.ZS?locations=IL'),
    ('הוצאה ביטחונית מהתוצר', 2021, 4.81, 'World Bank / SIPRI, MS.MIL.XPND.GD.ZS', 'https://data.worldbank.org/indicator/MS.MIL.XPND.GD.ZS?locations=IL'),
    ('הוצאה ביטחונית מהתוצר', 2022, 4.34, 'World Bank / SIPRI, MS.MIL.XPND.GD.ZS', 'https://data.worldbank.org/indicator/MS.MIL.XPND.GD.ZS?locations=IL'),
    ('הוצאה ביטחונית מהתוצר', 2023, 5.28, 'World Bank / SIPRI, MS.MIL.XPND.GD.ZS', 'https://data.worldbank.org/indicator/MS.MIL.XPND.GD.ZS?locations=IL'),
    ('הוצאה ביטחונית מהתוצר', 2024, 8.47, 'World Bank / SIPRI, MS.MIL.XPND.GD.ZS', 'https://data.worldbank.org/indicator/MS.MIL.XPND.GD.ZS?locations=IL'),
    ('הוצאה ביטחונית מהתוצר', 2025, 7.81, 'World Bank / SIPRI, MS.MIL.XPND.GD.ZS', 'https://data.worldbank.org/indicator/MS.MIL.XPND.GD.ZS?locations=IL'),
    ('יצוא ביטחוני', 2015, 5761, 'משרד הביטחון (סיב"ט), סיכום יצוא 2025, תרשים 2015-2025, מיליוני דולרים', 'https://www.enikos.gr/wp-content/uploads/2026/06/Israel-MOD-Defense-Exports-Update-2025.pdf'),
    ('יצוא ביטחוני', 2016, 6552, 'משרד הביטחון (סיב"ט), סיכום יצוא 2025, תרשים 2015-2025, מיליוני דולרים', 'https://www.enikos.gr/wp-content/uploads/2026/06/Israel-MOD-Defense-Exports-Update-2025.pdf'),
    ('יצוא ביטחוני', 2017, 9374, 'משרד הביטחון (סיב"ט), סיכום יצוא 2025, תרשים 2015-2025, מיליוני דולרים', 'https://www.enikos.gr/wp-content/uploads/2026/06/Israel-MOD-Defense-Exports-Update-2025.pdf'),
    ('יצוא ביטחוני', 2018, 7596, 'משרד הביטחון (סיב"ט), סיכום יצוא 2025, תרשים 2015-2025, מיליוני דולרים', 'https://www.enikos.gr/wp-content/uploads/2026/06/Israel-MOD-Defense-Exports-Update-2025.pdf'),
    ('יצוא ביטחוני', 2019, 7299, 'משרד הביטחון (סיב"ט), סיכום יצוא 2025, תרשים 2015-2025, מיליוני דולרים', 'https://www.enikos.gr/wp-content/uploads/2026/06/Israel-MOD-Defense-Exports-Update-2025.pdf'),
    ('יצוא ביטחוני', 2020, 8552, 'משרד הביטחון (סיב"ט), סיכום יצוא 2025, תרשים 2015-2025, מיליוני דולרים', 'https://www.enikos.gr/wp-content/uploads/2026/06/Israel-MOD-Defense-Exports-Update-2025.pdf'),
    ('יצוא ביטחוני', 2021, 11433, 'משרד הביטחון (סיב"ט), סיכום יצוא 2025, תרשים 2015-2025, מיליוני דולרים', 'https://www.enikos.gr/wp-content/uploads/2026/06/Israel-MOD-Defense-Exports-Update-2025.pdf'),
    ('יצוא ביטחוני', 2022, 12546, 'משרד הביטחון (סיב"ט), סיכום יצוא 2025, תרשים 2015-2025, מיליוני דולרים', 'https://www.enikos.gr/wp-content/uploads/2026/06/Israel-MOD-Defense-Exports-Update-2025.pdf'),
    ('יצוא ביטחוני', 2023, 13073, 'משרד הביטחון (סיב"ט), סיכום יצוא 2025, תרשים 2015-2025, מיליוני דולרים', 'https://www.enikos.gr/wp-content/uploads/2026/06/Israel-MOD-Defense-Exports-Update-2025.pdf'),
    ('יצוא ביטחוני', 2024, 14795, 'משרד הביטחון (סיב"ט), סיכום יצוא 2025, תרשים 2015-2025, מיליוני דולרים', 'https://www.enikos.gr/wp-content/uploads/2026/06/Israel-MOD-Defense-Exports-Update-2025.pdf'),
    ('יצוא ביטחוני', 2025, 19222, 'משרד הביטחון (סיב"ט), סיכום יצוא 2025, תרשים 2015-2025, מיליוני דולרים', 'https://www.enikos.gr/wp-content/uploads/2026/06/Israel-MOD-Defense-Exports-Update-2025.pdf'),
    ('קבילות חיילים', 2014, 6711, 'דוח נציב קבילות החיילים 53, השוואה רב שנתית, עמ׳ 18', 'https://mod.gov.il/media/n2npnvbw/%D7%93%D7%95%D7%97-%D7%A0%D7%A6%D7%99%D7%91-%D7%A7%D7%91%D7%99%D7%9C%D7%95%D7%AA-%D7%94%D7%97%D7%99%D7%99%D7%9C%D7%99%D7%9D-53.pdf'),
    ('קבילות חיילים', 2015, 6371, 'דוח נציב קבילות החיילים 53, השוואה רב שנתית, עמ׳ 18', 'https://mod.gov.il/media/n2npnvbw/%D7%93%D7%95%D7%97-%D7%A0%D7%A6%D7%99%D7%91-%D7%A7%D7%91%D7%99%D7%9C%D7%95%D7%AA-%D7%94%D7%97%D7%99%D7%99%D7%9C%D7%99%D7%9D-53.pdf'),
    ('קבילות חיילים', 2016, 6758, 'דוח נציב קבילות החיילים 53, השוואה רב שנתית, עמ׳ 18', 'https://mod.gov.il/media/n2npnvbw/%D7%93%D7%95%D7%97-%D7%A0%D7%A6%D7%99%D7%91-%D7%A7%D7%91%D7%99%D7%9C%D7%95%D7%AA-%D7%94%D7%97%D7%99%D7%99%D7%9C%D7%99%D7%9D-53.pdf'),
    ('קבילות חיילים', 2017, 7002, 'דוח נציב קבילות החיילים 53, השוואה רב שנתית, עמ׳ 18', 'https://mod.gov.il/media/n2npnvbw/%D7%93%D7%95%D7%97-%D7%A0%D7%A6%D7%99%D7%91-%D7%A7%D7%91%D7%99%D7%9C%D7%95%D7%AA-%D7%94%D7%97%D7%99%D7%99%D7%9C%D7%99%D7%9D-53.pdf'),
    ('קבילות חיילים', 2018, 6749, 'דוח נציב קבילות החיילים 53, השוואה רב שנתית, עמ׳ 18', 'https://mod.gov.il/media/n2npnvbw/%D7%93%D7%95%D7%97-%D7%A0%D7%A6%D7%99%D7%91-%D7%A7%D7%91%D7%99%D7%9C%D7%95%D7%AA-%D7%94%D7%97%D7%99%D7%99%D7%9C%D7%99%D7%9D-53.pdf'),
    ('קבילות חיילים', 2019, 6114, 'דוח נציב קבילות החיילים 53, השוואה רב שנתית, עמ׳ 18', 'https://mod.gov.il/media/n2npnvbw/%D7%93%D7%95%D7%97-%D7%A0%D7%A6%D7%99%D7%91-%D7%A7%D7%91%D7%99%D7%9C%D7%95%D7%AA-%D7%94%D7%97%D7%99%D7%99%D7%9C%D7%99%D7%9D-53.pdf'),
    ('קבילות חיילים', 2020, 5706, 'דוח נציב קבילות החיילים 53, השוואה רב שנתית, עמ׳ 18', 'https://mod.gov.il/media/n2npnvbw/%D7%93%D7%95%D7%97-%D7%A0%D7%A6%D7%99%D7%91-%D7%A7%D7%91%D7%99%D7%9C%D7%95%D7%AA-%D7%94%D7%97%D7%99%D7%99%D7%9C%D7%99%D7%9D-53.pdf'),
    ('קבילות חיילים', 2021, 6222, 'דוח נציב קבילות החיילים 53, השוואה רב שנתית, עמ׳ 18', 'https://mod.gov.il/media/n2npnvbw/%D7%93%D7%95%D7%97-%D7%A0%D7%A6%D7%99%D7%91-%D7%A7%D7%91%D7%99%D7%9C%D7%95%D7%AA-%D7%94%D7%97%D7%99%D7%99%D7%9C%D7%99%D7%9D-53.pdf'),
    ('קבילות חיילים', 2022, 6075, 'דוח נציב קבילות החיילים 53, השוואה רב שנתית, עמ׳ 18', 'https://mod.gov.il/media/n2npnvbw/%D7%93%D7%95%D7%97-%D7%A0%D7%A6%D7%99%D7%91-%D7%A7%D7%91%D7%99%D7%9C%D7%95%D7%AA-%D7%94%D7%97%D7%99%D7%99%D7%9C%D7%99%D7%9D-53.pdf'),
    ('קבילות חיילים', 2023, 5749, 'דוח נציב קבילות החיילים 53, השוואה רב שנתית, עמ׳ 18', 'https://mod.gov.il/media/n2npnvbw/%D7%93%D7%95%D7%97-%D7%A0%D7%A6%D7%99%D7%91-%D7%A7%D7%91%D7%99%D7%9C%D7%95%D7%AA-%D7%94%D7%97%D7%99%D7%99%D7%9C%D7%99%D7%9D-53.pdf'),
    ('קבילות חיילים', 2024, 6777, 'דוח נציב קבילות החיילים 53, השוואה רב שנתית, עמ׳ 18', 'https://mod.gov.il/media/n2npnvbw/%D7%93%D7%95%D7%97-%D7%A0%D7%A6%D7%99%D7%91-%D7%A7%D7%91%D7%99%D7%9C%D7%95%D7%AA-%D7%94%D7%97%D7%99%D7%99%D7%9C%D7%99%D7%9D-53.pdf'),
    ('קבילות חיילים', 2025, 6621, 'דוח נציבת קבילות החיילים לשנת 2025: הוגשו 6,621 קבילות', 'https://www.maariv.co.il/news/military/article-1287885')
      ) as v(index_name, year, value, quote, source_url)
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
          (new_id, make_date(p.year, 1, 1), p.year::text, p.value, p.value::text, 'manual',
           jsonb_build_object('quote', p.quote, 'source_url', p.source_url), 'new', 'published',
           'add_defense_indexes.sql', now())
        on conflict (index_id, recorded_at, value, method) do nothing;
      end if;
    end loop;
  end loop;
end
$add$;

-- Result check: expect 6 rows. Points: חללי צה"ל 11, אובדנות בצה"ל 11, אמון בצה"ל 18, הוצאה ביטחונית מהתוצר 17, יצוא ביטחוני 11, קבילות חיילים 12.
select i.id, i.name, count(*) as points, min(d.label) as first_year, max(d.label) as last_year,
       (array_agg(d.value order by d.recorded_at desc))[1] as latest
from public.indexes i
join public.index_data d on d.index_id = i.id
where i.office_id = 2005
  and i.name in ('חללי צה"ל', 'אובדנות בצה"ל', 'אמון בצה"ל', 'הוצאה ביטחונית מהתוצר', 'יצוא ביטחוני', 'קבילות חיילים')
group by i.id, i.name
order by i.id;
