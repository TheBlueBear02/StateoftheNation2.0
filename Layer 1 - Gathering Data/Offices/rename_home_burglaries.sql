-- Renames index 51 from התפרצויות לבתי דירה to פריצות לבתים, in the title and the description.
-- Apply in the Supabase SQL Editor. Running it again changes nothing.

update public.indexes
set name = 'פריצות לבתים',
    info = 'מספר תיקי החקירה שנפתחו בשנה על פריצות לבתים'
where id = 51
  and office_id = 968
  and name = 'התפרצויות לבתי דירה';

-- Result check: expect one row with the new name.
select id, name, info from public.indexes where id = 51;
