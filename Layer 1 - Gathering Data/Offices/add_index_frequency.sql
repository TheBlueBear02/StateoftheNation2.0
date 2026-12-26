-- Index frequency field + titles without "בכל שנה" / "בכל חודש".
--
-- 1. New column indexes.frequency: how often the index gets a value, 'year' or 'month'.
--    The site shows it next to the title (e.g. "נתון שנתי") instead of the title saying it.
--    Set from the data as it is today: indexes 1, 4, 16, 37 and 42 have monthly labels
--    (dd.mm.yyyy), every other index has yearly ones.
-- 2. The 46 titles (indexes.info) that say "בכל שנה" / "בכל חודש" lose those words.
--    Titles where "בשנה" / "בחודש" is part of the sentence (e.g. "מספר הדירות שהחלה בנייתן
--    בשנה") are left as they are.
--
-- The Layer 1 scripts that write titles (upsert_office_budget_indexes.py,
-- update_national_security_budget.py, add_nirtzachim_index.py) and the local source
-- knesset/office_dashboard_source.db (read by seed_office_dashboard.py) use the new titles too.
--
-- Run once in the Supabase SQL editor. Each title update checks the old text, so a title that
-- was edited since is left alone.

begin;

alter table public.indexes
  add column if not exists frequency text not null default 'year'
  check (frequency in ('year', 'month'));

comment on column public.indexes.frequency is
  'How often the index gets a new value: year or month. Shown next to the title on the site.';

update public.indexes set frequency = 'month' where id in (1, 4, 16, 37, 42);

update public.indexes set info = 'מספר מקרי הרצח בחברה הערבית' where id = 2 and trim(info) = 'מספר מקרי הרצח בחברה הערבית בכל שנה';
update public.indexes set info = 'תקציב המשרד לביטחון לאומי בפועל' where id = 9 and trim(info) = 'תקציב המשרד לביטחון לאומי בפועל בכל שנה';
update public.indexes set info = 'תקציב משרד התחבורה והבטיחות בדרכים בפועל' where id = 10 and trim(info) = 'תקציב משרד התחבורה והבטיחות בדרכים בפועל בכל שנה';
update public.indexes set info = 'תקציב משרד החינוך בפועל' where id = 11 and trim(info) = 'תקציב משרד החינוך בפועל בכל שנה';
update public.indexes set info = 'מספר תאונות הדרכים' where id = 12 and trim(info) = 'מספר תאונות הדרכים בכל שנה';
update public.indexes set info = 'תקציב התחבורה הציבורית בפועל' where id = 13 and trim(info) = 'תקציב התחבורה הציבורית בפועל בכל שנה';
update public.indexes set info = 'מספר הנוסעים בנתב"ג' where id = 16 and trim(info) = 'מספר הנוסעים בנתב"ג בכל חודש';
update public.indexes set info = 'תקציב הבטיחות בדרכים בפועל' where id = 19 and trim(info) = 'תקציב הבטיחות בדרכים בפועל בכל שנה';
update public.indexes set info = 'מספר הנוסעים ברכבת' where id = 20 and trim(info) = 'מספר הנוסעים ברכבת בכל שנה';
update public.indexes set info = 'אחוז הזכאים לתעודת בגרות' where id = 21 and trim(info) = 'אחוז הזכאים לתעודת בגרות בכל שנה';
update public.indexes set info = 'תקציב תשתיות הכבישים בפועל במיליארדים' where id = 23 and trim(info) = 'תקציב תשתיות הכבישים בפועל בכל שנה במיליארדים';
update public.indexes set info = 'סה"כ המעצרים הפליליים' where id = 25 and trim(info) = 'סה"כ המעצרים הפליליים בכל שנה';
update public.indexes set info = 'מספר המתנדבים למשטרה' where id = 26 and trim(info) = 'מספר המתנדבים למשטרה בכל שנה';
update public.indexes set info = 'עלות ממוצעת לתלמיד' where id = 28 and trim(info) = 'עלות ממוצעת לתלמיד בכל שנה';
update public.indexes set info = 'מספר התלמידים בישראל בסך הכל' where id = 29 and trim(info) = 'מספר התלמידים בישראל בסך הכל כל שנה';
update public.indexes set info = 'מספר בוגרי תואר ראשון' where id = 30 and trim(info) = 'מספר בוגרי תואר ראשון בכל שנה';
update public.indexes set info = 'מספר בוגרי תואר שלישי' where id = 31 and trim(info) = 'מספר בוגרי תואר שלישי בכל שנה';
update public.indexes set info = 'תקציב משרד האוצר בפועל' where id = 36 and trim(info) = 'תקציב משרד האוצר בפועל בכל שנה';
update public.indexes set info = 'עודף/גירעון חודשי כאחוז מהתוצר' where id = 37 and trim(info) = 'עודף/גירעון חודשי כאחוז מהתוצר בכל חודש';
update public.indexes set info = 'הצמיחה הריאלית כאחוז מהתוצר' where id = 40 and trim(info) = 'הצמיחה הריאלית בכל שנה כאחוז מהתוצר';
update public.indexes set info = 'סך החוב הממשלתי בשקלים' where id = 41 and trim(info) = 'סך החוב הממשלתי בשקלים בכל שנה';
update public.indexes set info = 'מדד מחירי הדירות' where id = 42 and trim(info) = 'מדד מחירי הדירות בכל חודש';
update public.indexes set info = 'תקציב המדינה בפועל' where id = 45 and trim(info) = 'תקציב המדינה בפועל בכל שנה';
update public.indexes set info = 'אחוז האבטלה במדינת ישראל' where id = 46 and trim(info) = 'אחוז האבטלה במדינת ישראל בכל שנה';
update public.indexes set info = 'התוצר המקומי הגולמי לנפש בדולרים ($)' where id = 47 and trim(info) = 'התוצר המקומי הגולמי לנפש בדולרים ($) בכל שנה';
update public.indexes set info = 'מספר קורבנות רצח פלילי בישראל' where id = 49 and trim(info) = 'מספר קורבנות רצח פלילי בישראל בכל שנה';
update public.indexes set info = 'תקציב משרד ראש הממשלה בפועל' where id = 56 and trim(info) = 'תקציב משרד ראש הממשלה בפועל בכל שנה';
update public.indexes set info = 'תקציב משרד האנרגיה והתשתיות בפועל' where id = 57 and trim(info) = 'תקציב משרד האנרגיה והתשתיות בפועל בכל שנה';
update public.indexes set info = 'תקציב משרד הכלכלה והתעשייה בפועל' where id = 58 and trim(info) = 'תקציב משרד הכלכלה והתעשייה בפועל בכל שנה';
update public.indexes set info = 'תקציב משרד המורשת, החוסן הלאומי והלכידות החברתית בפועל' where id = 59 and trim(info) = 'תקציב משרד המורשת, החוסן הלאומי והלכידות החברתית בפועל בכל שנה';
update public.indexes set info = 'תקציב משרד החדשנות, המדע והטכנולוגיה בפועל' where id = 60 and trim(info) = 'תקציב משרד החדשנות, המדע והטכנולוגיה בפועל בכל שנה';
update public.indexes set info = 'תקציב משרד החקלאות וביטחון המזון בפועל' where id = 61 and trim(info) = 'תקציב משרד החקלאות וביטחון המזון בפועל בכל שנה';
update public.indexes set info = 'תקציב משרד המנהלות וההתיישבות בפועל' where id = 62 and trim(info) = 'תקציב משרד המנהלות וההתיישבות בפועל בכל שנה';
update public.indexes set info = 'תקציב משרד הבריאות בפועל' where id = 63 and trim(info) = 'תקציב משרד הבריאות בפועל בכל שנה';
update public.indexes set info = 'תקציב משרד הביטחון בפועל' where id = 64 and trim(info) = 'תקציב משרד הביטחון בפועל בכל שנה';
update public.indexes set info = 'תקציב משרד המשפטים בפועל' where id = 65 and trim(info) = 'תקציב משרד המשפטים בפועל בכל שנה';
update public.indexes set info = 'תקציב משרד העלייה, הקליטה והתפוצות בפועל' where id = 66 and trim(info) = 'תקציב משרד העלייה, הקליטה והתפוצות בפועל בכל שנה';
update public.indexes set info = 'תקציב משרד החוץ בפועל' where id = 67 and trim(info) = 'תקציב משרד החוץ בפועל בכל שנה';
update public.indexes set info = 'תקציב משרד התיירות בפועל' where id = 68 and trim(info) = 'תקציב משרד התיירות בפועל בכל שנה';
update public.indexes set info = 'תקציב המשרד להגנת הסביבה בפועל' where id = 69 and trim(info) = 'תקציב המשרד להגנת הסביבה בפועל בכל שנה';
update public.indexes set info = 'תקציב משרד העבודה והרווחה בפועל' where id = 70 and trim(info) = 'תקציב משרד העבודה והרווחה בפועל בכל שנה';
update public.indexes set info = 'תקציב משרד התרבות והספורט בפועל' where id = 71 and trim(info) = 'תקציב משרד התרבות והספורט בפועל בכל שנה';
update public.indexes set info = 'תקציב משרד התקשורת בפועל' where id = 72 and trim(info) = 'תקציב משרד התקשורת בפועל בכל שנה';
update public.indexes set info = 'תקציב משרד הבינוי והשיכון בפועל' where id = 73 and trim(info) = 'תקציב משרד הבינוי והשיכון בפועל בכל שנה';
update public.indexes set info = 'תקציב משרד הפנים בפועל' where id = 74 and trim(info) = 'תקציב משרד הפנים בפועל בכל שנה';
update public.indexes set info = 'תקציב המשרד לשירותי דת בפועל' where id = 75 and trim(info) = 'תקציב המשרד לשירותי דת בפועל בכל שנה';

commit;
