-- Public link of an uploaded source file. Run once in the Supabase SQL Editor (safe to repeat).
-- The file stays in the private bucket; this is the page or PDF readers can open.
-- When a value read from the file is approved, indexes.source is set to this link.
alter table public.kpi_documents add column if not exists public_url text;

-- Make the new column visible to the API right away.
notify pgrst, 'reload schema';
