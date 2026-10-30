-- The print fixture, part 3: the member and the residents around them.
--
-- The member (`pg_temp.member()`, CONFIG.backend.member) is the one reader who signs in: a
-- verified resident of רעננה with a Google proof and a Facebook proof, a
-- finished residency run, and session_version 1, which the print mints its
-- session for. They have no wallet, so their profile reads no chain. The
-- residents are invented people who make the towns' figures: six of רעננה,
-- so its registered count clears the cohort the site withholds below
-- (MUNICIPALITY_MIN_COHORT), and one or two in each other town.

INSERT INTO auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, is_sso_user, is_anonymous) VALUES
  ('00000000-0000-0000-0000-000000000000', pg_temp.member(), 'authenticated', 'authenticated',
   pg_temp.member_email(), pg_temp.at('-120 days'), '{"provider": "google", "providers": ["google"]}', '{}',
   pg_temp.at('-120 days'), pg_temp.at('-120 days'), false, false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.users (id, email, first_name, last_name, municipality_id, city, did, google_id, verification_status,
                          phone_verified, municipality_rating, municipality_rated_at, session_version, created_at, updated_at) VALUES
  (pg_temp.member(),                       pg_temp.member_email(),         'נועה', 'דפוס',  'רעננה',        'רעננה',        'did:sync:figma-print-reader',      'figma-print-reader',      'verified', false, 4, pg_temp.at('-30 days'), 1, pg_temp.at('-120 days'), pg_temp.at('-120 days')),
  ('f19a0000-0000-4000-8000-000000000002', 'resident-02@figma-print.test', 'אורי', 'בדוי',  'רעננה',        'רעננה',        'did:sync:figma-print-resident-02', 'figma-print-resident-02', 'verified', false, 5, pg_temp.at('-40 days'), 1, pg_temp.at('-150 days'), pg_temp.at('-150 days')),
  ('f19a0000-0000-4000-8000-000000000003', 'resident-03@figma-print.test', 'מיכל', 'בדויה', 'רעננה',        'רעננה',        'did:sync:figma-print-resident-03', 'figma-print-resident-03', 'verified', false, 3, pg_temp.at('-41 days'), 1, pg_temp.at('-140 days'), pg_temp.at('-140 days')),
  ('f19a0000-0000-4000-8000-000000000004', 'resident-04@figma-print.test', 'יעל',  'משל',   'רעננה',        'רעננה',        'did:sync:figma-print-resident-04', 'figma-print-resident-04', 'verified', false, 4, pg_temp.at('-42 days'), 1, pg_temp.at('-130 days'), pg_temp.at('-130 days')),
  ('f19a0000-0000-4000-8000-000000000005', 'resident-05@figma-print.test', 'עידו', 'משל',   'רעננה',        'רעננה',        'did:sync:figma-print-resident-05', 'figma-print-resident-05', 'pending',  false, 2, pg_temp.at('-43 days'), 1, pg_temp.at('-60 days'),  pg_temp.at('-60 days')),
  ('f19a0000-0000-4000-8000-000000000006', 'resident-06@figma-print.test', 'שני',  'דמה',   'רעננה',        'רעננה',        'did:sync:figma-print-resident-06', 'figma-print-resident-06', 'verified', false, 4, pg_temp.at('-44 days'), 1, pg_temp.at('-90 days'),  pg_temp.at('-90 days')),
  ('f19a0000-0000-4000-8000-000000000007', 'resident-07@figma-print.test', 'רועי', 'דמה',   'תל אביב-יפו',  'תל אביב-יפו',  'did:sync:figma-print-resident-07', 'figma-print-resident-07', 'verified', false, 3, pg_temp.at('-45 days'), 1, pg_temp.at('-110 days'), pg_temp.at('-110 days')),
  ('f19a0000-0000-4000-8000-000000000008', 'resident-08@figma-print.test', 'ליאת', 'בדויה', 'חיפה',         'חיפה',         'did:sync:figma-print-resident-08', 'figma-print-resident-08', 'verified', false, 4, pg_temp.at('-46 days'), 1, pg_temp.at('-100 days'), pg_temp.at('-100 days')),
  ('f19a0000-0000-4000-8000-000000000009', 'resident-09@figma-print.test', 'אסף',  'בדוי',  'ירושלים',      'ירושלים',      'did:sync:figma-print-resident-09', 'figma-print-resident-09', 'verified', false, 2, pg_temp.at('-47 days'), 1, pg_temp.at('-95 days'),  pg_temp.at('-95 days')),
  ('f19a0000-0000-4000-8000-000000000010', 'resident-10@figma-print.test', 'דנה',  'משל',   'באר שבע',      'באר שבע',      'did:sync:figma-print-resident-10', 'figma-print-resident-10', 'verified', false, 5, pg_temp.at('-48 days'), 1, pg_temp.at('-85 days'),  pg_temp.at('-85 days')),
  ('f19a0000-0000-4000-8000-000000000011', 'resident-11@figma-print.test', 'גיל',  'דמה',   'כפר סבא',      'כפר סבא',      'did:sync:figma-print-resident-11', 'figma-print-resident-11', 'verified', false, 3, pg_temp.at('-49 days'), 1, pg_temp.at('-80 days'),  pg_temp.at('-80 days')),
  ('f19a0000-0000-4000-8000-000000000012', 'resident-12@figma-print.test', 'טל',   'בדוי',  'קריית טבעון',  'קריית טבעון',  'did:sync:figma-print-resident-12', 'figma-print-resident-12', 'verified', false, 4, pg_temp.at('-50 days'), 1, pg_temp.at('-75 days'),  pg_temp.at('-75 days'))
ON CONFLICT (id) DO NOTHING;

-- A Google proof for everyone (the sign-in), and a Facebook proof for the
-- member, so their route to a ballot prints a social step done.
INSERT INTO public.social_proofs (id, user_id, provider, provider_id, provider_email, provider_name, connected_at, updated_at)
-- Person 01 is the member; the rest are residents, numbered from 02.
SELECT ('f19a0001-0000-4000-8000-0000000000' || n)::uuid,
       u.id,
       'google', 'figma-print-google-' || n, 'google-' || n || '@figma-print.test', NULL,
       u.created_at, u.created_at
FROM (SELECT to_char(g, 'FM00') AS n FROM generate_series(1, 12) AS g) AS ids
JOIN public.users AS u ON u.id = CASE ids.n WHEN '01' THEN pg_temp.member() ELSE ('f19a0000-0000-4000-8000-0000000000' || ids.n)::uuid END
ON CONFLICT (user_id, provider) DO NOTHING;

INSERT INTO public.social_proofs (id, user_id, provider, provider_id, provider_name, connected_at, updated_at) VALUES
  ('f19a0001-0000-4000-8000-000000000101', pg_temp.member(), 'facebook', 'figma-print-facebook-01', 'נועה דפוס', pg_temp.at('-100 days'), pg_temp.at('-100 days'))
ON CONFLICT (user_id, provider) DO NOTHING;

-- The member's residency run: six scheduled check-ins, all made, in רעננה.
INSERT INTO public.verification_runs (id, user_id, municipality_id, status, started_at, completed_at, total_check_ins, completed_check_ins, failed_check_ins, created_at, updated_at) VALUES
  ('f19a0002-0000-4000-8000-000000000001', pg_temp.member(), 'רעננה', 'verified', pg_temp.at('-110 days'), pg_temp.at('-89 days'), 6, 6, 0, pg_temp.at('-110 days'), pg_temp.at('-89 days'))
ON CONFLICT (id) DO NOTHING;
