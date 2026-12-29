-- Merge the two Knesset 26 replacement-MK people rows created on 18 Dec 2026
-- onto the 2026 election-candidate rows that already existed for the same names.
--
-- Run in the Supabase SQL editor (postgres role). Do not run as the anon key.
--
-- The file is one transaction that ends in ROLLBACK. The first run is a preview.
-- The Supabase SQL editor shows one result grid: the last statement that
-- returned rows. ROLLBACK returns no rows, so that preview SELECT stays
-- visible. Earlier statements in this file do not appear as extra grids.
-- Run the whole file, read that one grid, then change the final ROLLBACK to
-- COMMIT and run it again. A second COMMIT is a no-op once the candidate
-- rows are gone. A guard exception shows an error and no grid.
--
-- Pairs (keep the MK row, copy enrichment off the candidate, then delete the
-- candidate row):
--   רון ברקאי   MK 6360 (knesset_person_id 31004) ← candidate 5983
--   אמיר סטרוגו MK 6361 (knesset_person_id 31005) ← candidate 5995
--
-- Follows merge_duplicate_people_k26.sql: copy birth_date, gender, image_url,
-- email, twitter_handle, wikipedia_url, and wikidata_id onto the MK row only
-- where the MK value is null. Repoint every foreign key to people, then delete
-- the candidate row. Two different knesset_person_id values are never merged
-- (אלי כהן). Official FactionID already stored on the membership is left alone;
-- a null faction_id may be filled provisionally from the 2026 list.
--
-- Committee speaker matching and other code that stores people.id without a
-- foreign key are covered by the same repoint: attendance, transcript parts,
-- election_candidates, and dream_cabinet_picks.

BEGIN;

CREATE TEMP TABLE merge_pairs (
  mk_person_id bigint NOT NULL,
  candidate_person_id bigint NOT NULL,
  expected_knesset_person_id integer NOT NULL,
  expected_name text NOT NULL
);

INSERT INTO merge_pairs VALUES
  (6360, 5983, 31004, 'רון ברקאי'),
  (6361, 5995, 31005, 'אמיר סטרוגו');

CREATE TEMP TABLE k26 AS
SELECT id
FROM public.knessets
WHERE knesset_number = 26;

CREATE TEMP TABLE election_2026 AS
SELECT id
FROM public.elections
WHERE knesset_number = 26
ORDER BY year DESC NULLS LAST, date DESC NULLS LAST
LIMIT 1;

-- Already merged: candidate ids gone, list rows sit on the MK ids.
CREATE TEMP TABLE already_merged AS
SELECT pair.mk_person_id, pair.candidate_person_id, pair.expected_name
FROM merge_pairs pair
WHERE NOT EXISTS (
        SELECT 1 FROM public.people WHERE id = pair.candidate_person_id
      )
  AND EXISTS (
        SELECT 1
        FROM public.people mk
        WHERE mk.id = pair.mk_person_id
          AND mk.knesset_person_id = pair.expected_knesset_person_id
      );

DO $$
DECLARE
  pair record;
BEGIN
  IF (SELECT count(*) FROM k26) <> 1 THEN
    RAISE EXCEPTION 'Knesset 26 row is missing.';
  END IF;
  IF (SELECT count(*) FROM election_2026) <> 1 THEN
    RAISE EXCEPTION '2026 election row for Knesset 26 is missing.';
  END IF;

  FOR pair IN SELECT * FROM merge_pairs LOOP
    IF EXISTS (
      SELECT 1 FROM already_merged done
      WHERE done.mk_person_id = pair.mk_person_id
    ) THEN
      CONTINUE;
    END IF;

    IF NOT EXISTS (
      SELECT 1
      FROM public.people mk
      JOIN public.knesset_memberships membership ON membership.person_id = mk.id
      JOIN k26 ON k26.id = membership.knesset_id
      WHERE mk.id = pair.mk_person_id
        AND mk.knesset_person_id = pair.expected_knesset_person_id
        AND mk.full_name = pair.expected_name
    ) THEN
      RAISE EXCEPTION
        'MK people.id % must be named % with knesset_person_id % and a Knesset 26 membership.',
        pair.mk_person_id, pair.expected_name, pair.expected_knesset_person_id;
    END IF;

    IF NOT EXISTS (
      SELECT 1
      FROM public.people cand
      JOIN public.election_candidates listed ON listed.person_id = cand.id
      JOIN election_2026 ON election_2026.id = listed.election_id
      WHERE cand.id = pair.candidate_person_id
        AND cand.knesset_person_id IS NULL
        AND cand.full_name = pair.expected_name
    ) THEN
      RAISE EXCEPTION
        'Candidate people.id % must be named %, have no knesset_person_id, and sit on the 2026 list.',
        pair.candidate_person_id, pair.expected_name;
    END IF;

    IF EXISTS (
      SELECT 1
      FROM public.people other
      WHERE other.id NOT IN (pair.mk_person_id, pair.candidate_person_id)
        AND other.full_name = pair.expected_name
    ) THEN
      RAISE EXCEPTION
        'Another people row is also named %. Refusing to merge (namesake guard).',
        pair.expected_name;
    END IF;
  END LOOP;
END;
$$;

-- Capture the preview before writes. The editor will show only the final SELECT.
CREATE TEMP TABLE preview_pairs AS
SELECT pair.mk_person_id,
       mk.full_name AS mk_name,
       mk.knesset_person_id,
       pair.candidate_person_id,
       cand.full_name AS candidate_name,
       concat_ws(
         ', ',
         CASE WHEN mk.birth_date IS NULL AND cand.birth_date IS NOT NULL THEN 'birth_date' END,
         CASE WHEN mk.gender IS NULL AND cand.gender IS NOT NULL THEN 'gender' END,
         CASE WHEN mk.image_url IS NULL AND cand.image_url IS NOT NULL THEN 'image_url' END,
         CASE WHEN mk.email IS NULL AND cand.email IS NOT NULL THEN 'email' END,
         CASE WHEN mk.twitter_handle IS NULL AND cand.twitter_handle IS NOT NULL THEN 'twitter_handle' END,
         CASE WHEN mk.wikipedia_url IS NULL AND cand.wikipedia_url IS NOT NULL THEN 'wikipedia_url' END,
         CASE WHEN mk.wikidata_id IS NULL AND cand.wikidata_id IS NOT NULL THEN 'wikidata_id' END
       ) AS copy_onto_mk,
       mk.image_url AS mk_image_url,
       cand.image_url AS candidate_image_url,
       mk.birth_date AS mk_birth_date,
       cand.birth_date AS candidate_birth_date,
       mk.wikidata_id AS mk_wikidata_id,
       cand.wikidata_id AS candidate_wikidata_id
FROM merge_pairs pair
JOIN public.people mk ON mk.id = pair.mk_person_id
JOIN public.people cand ON cand.id = pair.candidate_person_id
WHERE NOT EXISTS (
  SELECT 1 FROM already_merged done WHERE done.mk_person_id = pair.mk_person_id
);

CREATE TEMP TABLE preview_fks AS
SELECT pair.candidate_person_id,
       pair.mk_person_id,
       (SELECT count(*) FROM public.knesset_memberships WHERE person_id = pair.candidate_person_id) AS memberships,
       (SELECT count(*) FROM public.minister_appointments WHERE person_id = pair.candidate_person_id) AS appointments,
       (SELECT count(*) FROM public.election_candidates WHERE person_id = pair.candidate_person_id) AS election_candidates,
       (SELECT count(*) FROM public.knesset_committee_memberships WHERE person_id = pair.candidate_person_id) AS committee_memberships,
       (SELECT count(*) FROM public.knesset_committee_transcript_parts WHERE person_id = pair.candidate_person_id) AS transcript_parts,
       (SELECT count(*) FROM public.knesset_committee_session_attendance WHERE person_id = pair.candidate_person_id) AS attendance,
       (SELECT count(*) FROM public.dream_cabinet_picks WHERE person_id = pair.candidate_person_id) AS dream_cabinet_picks
FROM merge_pairs pair
WHERE NOT EXISTS (
  SELECT 1 FROM already_merged done WHERE done.mk_person_id = pair.mk_person_id
);

-- Stop before any delete if production has a people foreign key this script
-- does not repoint. Composite keys are unexpected and also stop the script.
DO $$
DECLARE
  extra text;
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
    AND con.confrelid = 'public.people'::regclass
    AND (
      array_length(con.conkey, 1) IS DISTINCT FROM 1
      OR format('%s.%s', rel.relname, att.attname) NOT IN (
        'knesset_memberships.person_id',
        'minister_appointments.person_id',
        'knesset_committee_memberships.person_id',
        'knesset_committee_transcript_parts.person_id',
        'knesset_committee_session_attendance.person_id',
        'election_candidates.person_id',
        'dream_cabinet_picks.person_id'
      )
    );
  IF extra IS NOT NULL THEN
    RAISE EXCEPTION
      'Unhandled foreign key to people (%). Add it to this script before deleting a row.',
      extra;
  END IF;
END;
$$;

DO $$
DECLARE
  pair record;
  wikidata text;
  faction bigint;
BEGIN
  FOR pair IN
    SELECT merge_pairs.*
    FROM merge_pairs
    WHERE NOT EXISTS (
      SELECT 1 FROM already_merged done
      WHERE done.mk_person_id = merge_pairs.mk_person_id
    )
    ORDER BY mk_person_id
  LOOP
    UPDATE public.people AS canon
    SET birth_date = COALESCE(canon.birth_date, dup.birth_date),
        gender = COALESCE(canon.gender, dup.gender),
        image_url = COALESCE(canon.image_url, dup.image_url),
        email = COALESCE(canon.email, dup.email),
        twitter_handle = COALESCE(canon.twitter_handle, dup.twitter_handle),
        wikipedia_url = COALESCE(canon.wikipedia_url, dup.wikipedia_url),
        updated_at = now()
    FROM public.people AS dup
    WHERE canon.id = pair.mk_person_id
      AND dup.id = pair.candidate_person_id;

    SELECT dup.wikidata_id
      INTO wikidata
    FROM public.people dup
    WHERE dup.id = pair.candidate_person_id;

    IF wikidata IS NOT NULL
       AND EXISTS (
         SELECT 1 FROM public.people canon
         WHERE canon.id = pair.mk_person_id AND canon.wikidata_id IS NULL
       ) THEN
      UPDATE public.people SET wikidata_id = NULL WHERE id = pair.candidate_person_id;
      UPDATE public.people SET wikidata_id = wikidata WHERE id = pair.mk_person_id;
    END IF;

    DELETE FROM public.election_candidates dup_row
    USING public.election_candidates keep_row
    WHERE dup_row.person_id = pair.candidate_person_id
      AND keep_row.person_id = pair.mk_person_id
      AND keep_row.party_id = dup_row.party_id;
    UPDATE public.election_candidates
    SET person_id = pair.mk_person_id
    WHERE person_id = pair.candidate_person_id;

    DELETE FROM public.knesset_committee_memberships dup_row
    USING public.knesset_committee_memberships keep_row
    WHERE dup_row.person_id = pair.candidate_person_id
      AND keep_row.person_id = pair.mk_person_id
      AND keep_row.committee_id = dup_row.committee_id
      AND keep_row.start_date IS NOT DISTINCT FROM dup_row.start_date;
    UPDATE public.knesset_committee_memberships
    SET person_id = pair.mk_person_id
    WHERE person_id = pair.candidate_person_id;

    DELETE FROM public.knesset_committee_session_attendance dup_row
    USING public.knesset_committee_session_attendance keep_row
    WHERE dup_row.person_id = pair.candidate_person_id
      AND keep_row.person_id = pair.mk_person_id
      AND keep_row.session_id = dup_row.session_id;
    UPDATE public.knesset_committee_session_attendance
    SET person_id = pair.mk_person_id
    WHERE person_id = pair.candidate_person_id;

    UPDATE public.knesset_memberships
    SET person_id = pair.mk_person_id
    WHERE person_id = pair.candidate_person_id;

    UPDATE public.minister_appointments
    SET person_id = pair.mk_person_id
    WHERE person_id = pair.candidate_person_id;

    UPDATE public.knesset_committee_transcript_parts
    SET person_id = pair.mk_person_id
    WHERE person_id = pair.candidate_person_id;

    UPDATE public.dream_cabinet_picks
    SET person_id = pair.mk_person_id
    WHERE person_id = pair.candidate_person_id;

    -- Provisional faction only when the membership still has none.
    -- A published official FactionID is never overwritten.
    SELECT party.knesset_faction_id
      INTO faction
    FROM public.election_candidates listed
    JOIN election_2026 ON election_2026.id = listed.election_id
    JOIN public.election_parties party ON party.id = listed.party_id
    WHERE listed.person_id = pair.mk_person_id
    LIMIT 1;

    IF faction IS NOT NULL THEN
      UPDATE public.knesset_memberships membership
      SET faction_id = faction,
          faction_id_provisional = true
      WHERE membership.person_id = pair.mk_person_id
        AND membership.knesset_id IN (SELECT id FROM k26)
        AND membership.faction_id IS NULL;
    END IF;

    DELETE FROM public.people WHERE id = pair.candidate_person_id;
  END LOOP;
END;
$$;

-- One grid for the SQL editor. COMMIT would leave the remaining counts below.
-- The following ROLLBACK does not hide this result.
SELECT
  (SELECT count(*) FROM preview_pairs) AS pairs_to_merge,
  (SELECT count(*) FROM already_merged) AS already_merged,
  (
    SELECT string_agg(
             format(
               '%s %s→%s copy [%s] image mk=%s cand=%s',
               mk_name,
               candidate_person_id,
               mk_person_id,
               coalesce(nullif(copy_onto_mk, ''), 'none'),
               coalesce(mk_image_url, 'null'),
               coalesce(candidate_image_url, 'null')
             ),
             '; ' ORDER BY mk_person_id
           )
    FROM preview_pairs
  ) AS pair_details,
  (
    SELECT string_agg(
             format(
               'cand %s memberships=%s appointments=%s list=%s committees=%s transcripts=%s attendance=%s dream=%s',
               candidate_person_id,
               memberships,
               appointments,
               election_candidates,
               committee_memberships,
               transcript_parts,
               attendance,
               dream_cabinet_picks
             ),
             '; ' ORDER BY mk_person_id
           )
    FROM preview_fks
  ) AS fk_counts,
  (
    SELECT count(*)
    FROM public.people
    WHERE id IN (5983, 5995)
  ) AS candidate_rows_remaining,
  (
    SELECT count(*)
    FROM public.people
    WHERE id IN (6360, 6361)
  ) AS mk_rows_remaining,
  (
    SELECT count(*)
    FROM public.election_candidates listed
    JOIN election_2026 ON election_2026.id = listed.election_id
    WHERE listed.person_id IN (6360, 6361)
  ) AS list_rows_on_mk_ids;

-- Preview run. Change ROLLBACK to COMMIT after the grid looks right.
ROLLBACK;
