-- Remove the leftover current appointment for ברוריה נעים ארמן (people.id 6230).
--
-- Run in the Supabase SQL editor (postgres role). Do not run as the anon key.
--
-- The file is one transaction that ends in ROLLBACK. The first run is a preview.
-- The Supabase SQL editor shows one result grid: the last statement that
-- returned rows. ROLLBACK returns no rows, so that preview SELECT stays
-- visible. Earlier statements in this file do not appear as extra grids.
-- Run the whole file, read that one grid, then change the final ROLLBACK to
-- COMMIT and run again. A second COMMIT is a no-op once id 5143 is gone.
-- A guard exception shows an error and no grid.
--
-- Cause: on 14 Dec 2026 the pipeline stored KNS_PersonToPosition 34586 as
-- minister_appointments.id 5143 (position_type_id null). On 16 Dec the Knesset
-- published PositionID 285080 (סגנית שרה) and a new PersonToPositionID 34611.
-- The pipeline inserted id 5147 for 34611 and never deleted 5143, because
-- appointment sync upserts on knesset_position_id and does not drop a replaced
-- id. Live OData on 29 Dec 2026 returns 34611 for PersonID 30990 and returns
-- no row for 34586.
--
-- Keep id 5147 (knesset_position_id 34611, position_type_id 285080).
-- Delete id 5143 (knesset_position_id 34586).
-- No foreign key points at minister_appointments. A distinct appointment
-- (other office, start date, duty, or end date) is not deleted.
-- The consistency check only requires the active government to have at least
-- one open appointment, so removing this duplicate still leaves that row.

BEGIN;

CREATE TEMP TABLE duplicate_appointment AS
SELECT 5143 AS drop_id,
       5147 AS keep_id,
       6230 AS person_id,
       77 AS government_id,
       2002 AS office_id,
       DATE '2026-12-10' AS start_date,
       'סגנית שרה במשרד האוצר'::text AS duty_desc,
       34586 AS drop_position_id,
       34611 AS keep_position_id;

DO $$
DECLARE
  extra text;
  drop_row public.minister_appointments%ROWTYPE;
  keep_row public.minister_appointments%ROWTYPE;
  spec duplicate_appointment%ROWTYPE;
BEGIN
  SELECT string_agg(
           format('%I.%I', nsp.nspname || '.' || rel.relname, att.attname),
           ', ' ORDER BY rel.relname, att.attname
         )
    INTO extra
  FROM pg_constraint con
  JOIN pg_class rel ON rel.oid = con.conrelid
  JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
  JOIN LATERAL unnest(con.conkey) AS key(attnum) ON true
  JOIN pg_attribute att
    ON att.attrelid = rel.oid
   AND att.attnum = key.attnum
  WHERE con.contype = 'f'
    AND con.confrelid = 'public.minister_appointments'::regclass;
  IF extra IS NOT NULL THEN
    RAISE EXCEPTION
      'A foreign key now points at minister_appointments (%). Recheck before deleting.',
      extra;
  END IF;

  SELECT * INTO spec FROM duplicate_appointment;

  SELECT * INTO keep_row
  FROM public.minister_appointments
  WHERE id = spec.keep_id;

  IF keep_row.id IS NULL THEN
    RAISE EXCEPTION 'Keep row minister_appointments.id % is missing.', spec.keep_id;
  END IF;

  IF keep_row.person_id IS DISTINCT FROM spec.person_id
     OR keep_row.government_id IS DISTINCT FROM spec.government_id
     OR keep_row.office_id IS DISTINCT FROM spec.office_id
     OR keep_row.start_date IS DISTINCT FROM spec.start_date
     OR keep_row.duty_desc IS DISTINCT FROM spec.duty_desc
     OR keep_row.knesset_position_id IS DISTINCT FROM spec.keep_position_id
     OR keep_row.end_date IS NOT NULL THEN
    RAISE EXCEPTION
      'Keep row % no longer matches the live 34611 appointment. Stop and recheck.',
      spec.keep_id;
  END IF;

  SELECT * INTO drop_row
  FROM public.minister_appointments
  WHERE id = spec.drop_id;

  IF drop_row.id IS NULL THEN
    RETURN;
  END IF;

  IF drop_row.person_id IS DISTINCT FROM spec.person_id
     OR drop_row.government_id IS DISTINCT FROM spec.government_id
     OR drop_row.office_id IS DISTINCT FROM spec.office_id
     OR drop_row.start_date IS DISTINCT FROM spec.start_date
     OR drop_row.duty_desc IS DISTINCT FROM spec.duty_desc
     OR drop_row.knesset_position_id IS DISTINCT FROM spec.drop_position_id
     OR drop_row.end_date IS NOT NULL THEN
    RAISE EXCEPTION
      'Drop row % is not the identical leftover of keep row %. Stop and recheck.',
      spec.drop_id, spec.keep_id;
  END IF;
END;
$$;

CREATE TEMP TABLE preview_keep AS
SELECT appointment.*
FROM public.minister_appointments appointment
JOIN duplicate_appointment spec ON spec.keep_id = appointment.id;

CREATE TEMP TABLE preview_drop AS
SELECT appointment.*
FROM public.minister_appointments appointment
JOIN duplicate_appointment spec ON spec.drop_id = appointment.id;

DELETE FROM public.minister_appointments appointment
USING duplicate_appointment spec
WHERE appointment.id = spec.drop_id
  AND EXISTS (
    SELECT 1
    FROM public.minister_appointments keep_row
    WHERE keep_row.id = spec.keep_id
      AND keep_row.person_id = spec.person_id
      AND keep_row.knesset_position_id = spec.keep_position_id
      AND keep_row.end_date IS NULL
  );

-- One grid for the SQL editor. COMMIT would leave the remaining counts below.
-- The following ROLLBACK does not hide this result.
SELECT
  (SELECT id FROM preview_keep) AS keep_id,
  (SELECT knesset_position_id FROM preview_keep) AS keep_position_id,
  (SELECT position_type_id FROM preview_keep) AS keep_position_type_id,
  (SELECT duty_desc FROM preview_keep) AS keep_duty_desc,
  (SELECT id FROM preview_drop) AS drop_id,
  (SELECT knesset_position_id FROM preview_drop) AS drop_position_id,
  (SELECT position_type_id FROM preview_drop) AS drop_position_type_id,
  (SELECT count(*) FROM public.minister_appointments WHERE id = 5143) AS drop_row_remaining,
  (SELECT count(*) FROM public.minister_appointments WHERE id = 5147 AND end_date IS NULL) AS keep_row_open,
  (
    SELECT count(*)
    FROM public.minister_appointments
    WHERE person_id = 6230
      AND government_id = 77
      AND office_id = 2002
      AND start_date = DATE '2026-12-10'
      AND duty_desc = 'סגנית שרה במשרד האוצר'
      AND end_date IS NULL
  ) AS identical_open_rows_after;

-- Preview run. Change ROLLBACK to COMMIT after the grid looks right.
ROLLBACK;
