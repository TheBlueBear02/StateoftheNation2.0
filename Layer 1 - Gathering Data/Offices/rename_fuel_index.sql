-- Fuel price index (id 18): a shorter title. The share card puts the year in it:
-- "מחיר ליטר דלק בתחילת 2025". The unit (₪) is shown next to the number, so the title
-- no longer says "בשקלים".
-- Run once in the Supabase SQL editor.

update public.indexes
set info = 'מחיר ליטר דלק בתחילת השנה'
where id = 18 and trim(info) = 'מחיר ליטר דלק בתחילת כל שנה בשקלים';
