-- The print fixture, part 5: the national edition.
--
-- An invented Knesset: ten members in four invented factions, the offices the
-- government page prints (a prime minister, ministers, the speaker, the
-- opposition leader), and four plenum sittings. The newest sitting is ahead of
-- the epoch with three open items; the three before it are closed, two items
-- each, with the house's roll calls and every member's stance, so the matched
-- record has both agreement and disagreement. Nothing here is a real member,
-- faction, bill or roll call; links go to the reserved `.test` domain.

INSERT INTO public.votes (id, creator_id, title, description, municipality_id, status, category,
                          start_date, opened_at, end_date, participant_count, resolution_status, resolved_at, created_at, updated_at)
SELECT ('f19a0100-0000-4000-8000-0000000000' || v.n)::uuid,
       'f19a0000-0000-4000-8000-000000000009'::uuid,
       v.title, v.description, 'כנסת ישראל', v.status::public.vote_status, v.category,
       pg_temp.at(v.opens::interval), pg_temp.at(v.opens::interval), pg_temp.at(v.closes::interval),
       v.yes + v.no, v.resolution, CASE WHEN v.resolution = 'resolved' THEN pg_temp.at(v.closes::interval + interval '1 day') END,
       pg_temp.at(v.opens::interval), pg_temp.at(v.opens::interval)
FROM (VALUES
  ('21', 'active',   'housing',   '-5 days',  '1 day 9 hours',    840, 512, NULL,       'חוק הדיור הציבורי (תיקון), הקצאת דירות למשפחות צעירות', 'הצעה להקצות חמישית מהדירות הציבוריות החדשות למשפחות צעירות בפריפריה.'),
  ('22', 'active',   'education', '-4 days',  '1 day 9 hours',    610, 388, NULL,       'הצעה לסדר היום: המחסור במורים בפריפריה',              'דיון במליאה על משרות הוראה פנויות בבתי ספר מחוץ למרכז.'),
  ('23', 'active',   'traffic',   '-3 days',  '1 day 9 hours',    455, 470, NULL,       'חוק התחבורה הציבורית (תיקון), נסיעה חינם לבני נוער',   'נסיעה ללא תשלום בתחבורה הציבורית לתלמידים עד גיל שמונה עשרה.'),
  ('31', 'ended',    'budget',    '-12 days', '-6 days 4 hours',  720, 301, NULL,       'חוק שקיפות התקציב העירוני',                             'חובה לפרסם את תקציב הרשות המקומית ואת ביצועו בכל רבעון.'),
  ('32', 'ended',    'other',     '-11 days', '-6 days 4 hours',  905, 120, NULL,       'הצעת חוק הארכת חופשת הלידה',                            'הארכת חופשת הלידה בתשלום בשלושה שבועות.'),
  ('33', 'ended',    'budget',    '-19 days', '-13 days 4 hours', 640, 233, NULL,       'חוק הגנת הצרכן (תיקון), ביטול עמלות',                  'ביטול עמלות הפקדה ומשיכה בחשבונות בנק בסיסיים.'),
  ('34', 'resolved', 'traffic',   '-18 days', '-13 days 4 hours', 330, 290, 'resolved', 'הצעה לסדר היום: מצוקת החניה בערים',                    'דיון במליאה על מחסור בחניה ברחובות המגורים.'),
  ('35', 'ended',    'other',     '-26 days', '-20 days 4 hours', 280, 510, NULL,       'חוק המים (תיקון), תעריף מדורג',                         'תעריף מים מדורג לפי מספר הנפשות במשק הבית.'),
  ('36', 'ended',    'governance','-25 days', '-20 days 4 hours', 512, 498, NULL,       'חוק הבחירות לרשויות המקומיות (תיקון)',                  'הקדמת מועד פרסום רשימות המועמדים בבחירות המקומיות.')
) AS v (n, status, category, opens, closes, yes, no, resolution, title, description)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.vote_options (id, vote_id, text, votes, created_at)
SELECT ('f19a0101-0000-4000-80' || o.k || '-0000000000' || o.n)::uuid,
       ('f19a0100-0000-4000-8000-0000000000' || o.n)::uuid,
       o.text, o.votes, v.created_at
FROM (VALUES
  ('21', '01', 'בעד', 840), ('21', '02', 'נגד', 512),
  ('22', '01', 'בעד', 610), ('22', '02', 'נגד', 388),
  ('23', '01', 'בעד', 455), ('23', '02', 'נגד', 470),
  ('31', '01', 'בעד', 720), ('31', '02', 'נגד', 301),
  ('32', '01', 'בעד', 905), ('32', '02', 'נגד', 120),
  ('33', '01', 'בעד', 640), ('33', '02', 'נגד', 233),
  ('34', '01', 'בעד', 330), ('34', '02', 'נגד', 290),
  ('35', '01', 'בעד', 280), ('35', '02', 'נגד', 510),
  ('36', '01', 'בעד', 512), ('36', '02', 'נגד', 498)
) AS o (n, k, text, votes)
JOIN public.votes AS v ON v.id = ('f19a0100-0000-4000-8000-0000000000' || o.n)::uuid
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.vote_sources (id, vote_id, post_count, comments_count, reactions, source_url, fetched_at, created_at, updated_at)
SELECT ('f19a0102-0000-4000-8000-0000000000' || s.n)::uuid,
       v.id, s.posts, s.comments, s.reactions::jsonb,
       'https://group.figma-print.test/post/' || s.n,
       pg_temp.at('-1 day'), v.created_at, pg_temp.at('-1 day')
FROM (VALUES
  ('21', 11, 240, '{"like": 410, "angry": 52}'),
  ('22', 6,  118, '{"like": 175}'),
  ('23', 9,  201, '{"like": 330, "love": 41}')
) AS s (n, posts, comments, reactions)
JOIN public.votes AS v ON v.id = ('f19a0100-0000-4000-8000-0000000000' || s.n)::uuid
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.vote_card_art (id, vote_id, image_url, prompt, model, attempted_at, generated_at, created_at, updated_at) VALUES
  ('f19a0104-0000-4000-8000-000000000021', 'f19a0100-0000-4000-8000-000000000021', '/press/routes/route-knesset.webp', 'figma-print fixture plate', 'figma-print-fixture',
   pg_temp.at('-1 day'), pg_temp.at('-1 day'), pg_temp.at('-1 day'), pg_temp.at('-1 day'))
ON CONFLICT (id) DO NOTHING;

-- The plenum's agenda: one item per national ballot, in four sittings.
INSERT INTO public.knesset_items (id, vote_id, item_id, plenum_session_id, session_date, session_number, knesset_num, item_type, ordinal,
                                  is_discussion, summary, summary_model, summarized_at, fetched_at, created_at, updated_at)
SELECT ('f19a0110-0000-4000-8000-0000000000' || i.n)::uuid,
       ('f19a0100-0000-4000-8000-0000000000' || i.n)::uuid,
       9930000 + i.n::int, i.sitting, pg_temp.at(i.sat::interval), i.session_number, 25, i.item_type, i.ordinal,
       i.discussion, i.summary, 'figma-print-fixture', pg_temp.at(i.sat::interval - interval '2 days'),
       pg_temp.at(i.sat::interval - interval '2 days'), pg_temp.at(i.sat::interval - interval '2 days'), pg_temp.at(i.sat::interval - interval '2 days')
FROM (VALUES
  ('21', 9940004, '1 day',    143, 'הצעת חוק',        1, false, 'הקצאת חמישית מהדירות הציבוריות החדשות למשפחות צעירות.'),
  ('22', 9940004, '1 day',    143, 'הצעה לסדר היום',  2, true,  'דיון על משרות הוראה פנויות מחוץ למרכז.'),
  ('23', 9940004, '1 day',    143, 'הצעת חוק',        3, false, 'נסיעה חינם בתחבורה הציבורית לתלמידים.'),
  ('31', 9940003, '-6 days',  142, 'הצעת חוק',        1, false, 'פרסום רבעוני של תקציב הרשות וביצועו.'),
  ('32', 9940003, '-6 days',  142, 'הצעת חוק',        2, false, 'שלושה שבועות נוספים של חופשת לידה בתשלום.'),
  ('33', 9940002, '-13 days', 141, 'הצעת חוק',        1, false, 'ביטול עמלות בחשבונות בנק בסיסיים.'),
  ('34', 9940002, '-13 days', 141, 'הצעה לסדר היום',  2, true,  'דיון על מחסור בחניה ברחובות המגורים.'),
  ('35', 9940001, '-20 days', 140, 'הצעת חוק',        1, false, 'תעריף מים מדורג לפי גודל משק הבית.'),
  ('36', 9940001, '-20 days', 140, 'הצעת חוק',        2, false, 'הקדמת פרסום רשימות המועמדים בבחירות המקומיות.')
) AS i (n, sitting, sat, session_number, item_type, ordinal, discussion, summary)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.knesset_rankings (id, vote_id, hotness, relevance, media, stakes, headline, rationale, media_refs, media_evidence, model, ranked_at, created_at, updated_at)
SELECT ('f19a0111-0000-4000-8000-0000000000' || r.n)::uuid,
       ('f19a0100-0000-4000-8000-0000000000' || r.n)::uuid,
       r.hotness, r.relevance, r.media, r.stakes, r.headline, r.rationale, '[]'::jsonb, '{}'::jsonb, 'figma-print-fixture',
       pg_temp.at('-1 day'), pg_temp.at('-1 day'), pg_temp.at('-1 day')
FROM (VALUES
  ('21', 88, 81, 64, 77, 'דירה ראשונה למשפחות צעירות',      'הצעה שנוגעת לכל משפחה צעירה בפריפריה.'),
  ('22', 71, 74, 52, 60, 'מי ילמד בפריפריה',                'מחסור שמורגש בכל בית ספר מחוץ למרכז.'),
  ('23', 79, 69, 58, 55, 'אוטובוס חינם לתלמידים',          'שינוי יומיומי לבני נוער ולהורים.'),
  ('31', 62, 70, 41, 58, 'תקציב העירייה בשקיפות מלאה',      'כל תושב יוכל לראות לאן הולך הכסף.'),
  ('32', 84, 77, 66, 72, 'עוד שלושה שבועות עם התינוק',       'הצעה שזכתה לתמיכה רחבה ונפלה במליאה.'),
  ('33', 58, 66, 39, 49, 'בלי עמלות בבנק',                  'חיסכון קטן לכל משק בית.'),
  ('34', 45, 61, 30, 35, 'איפה מחנים',                       'דיון בלי הכרעה על בעיה בכל עיר.'),
  ('35', 51, 63, 35, 52, 'מחיר המים לפי גודל המשפחה',        'השינוי נדחה, כמו שהציבור ביקש.'),
  ('36', 40, 55, 22, 44, 'לוח הזמנים של הבחירות המקומיות',   'תיקון טכני שעבר ברוב קטן.')
) AS r (n, hotness, relevance, media, stakes, headline, rationale)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.knesset_persons (person_id, first_name, last_name, full_name, gender_desc, is_current, slug, knesset_num, faction_name,
                                    source_name, source_url, as_of, fetched_at, created_at, updated_at)
SELECT 9900000 + p.n::int, p.first, p.last, p.first || ' ' || p.last, p.gender, true, 'figma-print-mk-' || p.n, 25, p.faction,
       'figma-print fixture', 'https://knesset.figma-print.test/mk/' || p.n, (pg_temp.at('-30 days'))::date,
       pg_temp.at('-30 days'), pg_temp.at('-30 days'), pg_temp.at('-30 days')
FROM (VALUES
  ('01', 'רונית', 'דפוסי',  'נקבה', 'סיעת הגפן'),
  ('02', 'אלון',  'סדרן',   'זכר',  'סיעת הגפן'),
  ('03', 'מיכל',  'גלופה',  'נקבה', 'סיעת הזית'),
  ('04', 'דניאל', 'שורתי',  'זכר',  'סיעת הזית'),
  ('05', 'שירה',  'עמודי',  'נקבה', 'סיעת התאנה'),
  ('06', 'יונתן', 'כתבן',   'זכר',  'סיעת התאנה'),
  ('07', 'הדס',   'גליוני', 'נקבה', 'סיעת הרימון'),
  ('08', 'עומר',  'מסדר',   'זכר',  'סיעת הרימון'),
  ('09', 'תמר',   'אותיות', 'נקבה', 'סיעת הגפן'),
  ('10', 'איתי',  'הגהה',   'זכר',  'סיעת התאנה')
) AS p (n, first, last, gender, faction)
ON CONFLICT (person_id) DO NOTHING;

-- Every member holds the current seat; some hold an office besides.
INSERT INTO public.knesset_positions (position_row_id, person_id, office, title, portfolio, faction_name, knesset_num, start_date, end_date, is_current,
                                      source_name, source_url, as_of, created_at, updated_at)
SELECT p.row_id, 9900000 + p.n::int, p.office, p.title, p.portfolio, k.faction_name, 25, p.since::date, NULL, true,
       'figma-print fixture', 'https://knesset.figma-print.test/positions/' || p.row_id, (pg_temp.at('-30 days'))::date,
       pg_temp.at('-30 days'), pg_temp.at('-30 days')
FROM (VALUES
  (9910001, '01', 'mk', 'חברת הכנסת', NULL, '2022-11-15'),
  (9910002, '02', 'mk', 'חבר הכנסת',  NULL, '2022-11-15'),
  (9910003, '03', 'mk', 'חברת הכנסת', NULL, '2022-11-15'),
  (9910004, '04', 'mk', 'חבר הכנסת',  NULL, '2022-11-15'),
  (9910005, '05', 'mk', 'חברת הכנסת', NULL, '2022-11-15'),
  (9910006, '06', 'mk', 'חבר הכנסת',  NULL, '2022-11-15'),
  (9910007, '07', 'mk', 'חברת הכנסת', NULL, '2022-11-15'),
  (9910008, '08', 'mk', 'חבר הכנסת',  NULL, '2022-11-15'),
  (9910009, '09', 'mk', 'חברת הכנסת', NULL, '2022-11-15'),
  (9910010, '10', 'mk', 'חבר הכנסת',  NULL, '2022-11-15'),
  (9910101, '01', 'pm',                'ראש הממשלה',        NULL,      '2022-12-29'),
  (9910102, '02', 'minister',          'שר האוצר',          'האוצר',   '2022-12-29'),
  (9910103, '03', 'minister',          'שרת החינוך',        'החינוך',  '2022-12-29'),
  (9910104, '04', 'committee_chair',   'יושב ראש ועדת הכספים', 'הכספים', '2023-01-10'),
  (9910105, '05', 'opposition_leader', 'ראשת האופוזיציה',   NULL,      '2022-12-29'),
  (9910107, '07', 'speaker',           'יושבת ראש הכנסת',   NULL,      '2022-12-13'),
  (9910109, '09', 'deputy_minister',   'סגנית שר התחבורה',  'התחבורה', '2023-02-01')
) AS p (row_id, n, office, title, portfolio, since)
JOIN public.knesset_persons AS k ON k.person_id = 9900000 + p.n::int
ON CONFLICT (position_row_id) DO NOTHING;

-- The house's roll calls on the closed bills: one each, on its sitting's day.
INSERT INTO public.knesset_roll_calls (roll_call_id, knesset_num, session_id, sess_item_id, item_description, vote_subject, vote_date,
                                       total_for, total_against, total_abstain, is_accepted, source_name, source_url, as_of, fetched_at, created_at, updated_at)
SELECT 9920000 + c.n::int, 25, c.sitting, 9930000 + c.n::int, v.title, 'קריאה שלישית', pg_temp.at(c.held::interval),
       c.yes, c.no, c.abstain, c.yes > c.no, 'figma-print fixture', 'https://knesset.figma-print.test/votes/' || c.n,
       (pg_temp.at(c.held::interval))::date, pg_temp.at(c.held::interval), pg_temp.at(c.held::interval), pg_temp.at(c.held::interval)
FROM (VALUES
  ('31', 9940003, '-6 days 3 hours',  61, 42, 3),
  ('32', 9940003, '-6 days 2 hours',  48, 55, 2),
  ('33', 9940002, '-13 days 3 hours', 70, 30, 4),
  ('35', 9940001, '-20 days 3 hours', 40, 52, 6),
  ('36', 9940001, '-20 days 2 hours', 58, 50, 1)
) AS c (n, sitting, held, yes, no, abstain)
JOIN public.votes AS v ON v.id = ('f19a0100-0000-4000-8000-0000000000' || c.n)::uuid
ON CONFLICT (roll_call_id) DO NOTHING;

-- Every member's stance on every roll call, by faction: the coalition (הגפן,
-- הזית) votes the house's way, the opposition against it, one abstains and
-- one is absent on each call.
INSERT INTO public.knesset_roll_call_stances (roll_call_id, member_key, person_id, member_name, faction_name, stance, created_at)
SELECT rc.roll_call_id, p.slug, p.person_id, p.full_name, p.faction_name,
       CASE
         WHEN (p.person_id + rc.roll_call_id) % 10 = 0 THEN 'absent'
         WHEN (p.person_id + rc.roll_call_id) % 10 = 5 THEN 'abstain'
         WHEN (p.faction_name IN ('סיעת הגפן', 'סיעת הזית')) = rc.is_accepted THEN 'for'
         ELSE 'against'
       END,
       rc.created_at
FROM public.knesset_roll_calls AS rc
CROSS JOIN public.knesset_persons AS p
WHERE rc.roll_call_id BETWEEN 9920000 AND 9929999
  AND p.person_id BETWEEN 9900000 AND 9909999
ON CONFLICT (roll_call_id, member_key) DO NOTHING;

-- Citizens' reviews of members: published, by residents of a town.
INSERT INTO public.knesset_member_reviews (id, person_id, user_id, rating, body, status, created_at, updated_at)
SELECT ('f19a0112-0000-4000-8000-0000000000' || r.n)::uuid, 9900000 + r.mk::int, ('f19a0000-0000-4000-8000-0000000000' || r.u)::uuid,
       r.rating, r.body, 'published', pg_temp.at(r.written::interval), pg_temp.at(r.written::interval)
FROM (VALUES
  ('01', '01', '02', 4, 'עונה לפניות של תושבים ומגיעה לשטח.',               '-9 days'),
  ('02', '01', '07', 2, 'מבטיחה הרבה ומקיימת מעט מדי.',                      '-8 days'),
  ('03', '02', '03', 3, 'עבודה סבירה בוועדות, פחות במליאה.',                 '-7 days'),
  ('04', '03', '08', 5, 'הקשיבה למורים בפריפריה ופעלה בעניין.',              '-6 days'),
  ('05', '05', '09', 4, 'אופוזיציה עניינית שמציגה חלופות.',                  '-5 days'),
  ('06', '07', '02', 3, 'מנהלת את הדיונים בהגינות ברוב הזמן.',               '-4 days'),
  ('07', '04', '10', 2, 'לא ראיתי אותו בדיון על תקציב הרשויות.',             '-3 days'),
  ('08', '06', '11', 4, 'מגיע לכל הצבעה ומסביר את עמדתו.',                    '-2 days')
) AS r (n, mk, u, rating, body, written)
ON CONFLICT (id) DO NOTHING;

-- National ballots cast: the member three times, residents across towns.
INSERT INTO public.user_votes (id, user_id, vote_id, option_id, created_at)
SELECT ('f19a0103-0000-4000-80' || b.u || '-0000000000' || b.n)::uuid,
       ('f19a0000-0000-4000-8000-0000000000' || b.u)::uuid,
       ('f19a0100-0000-4000-8000-0000000000' || b.n)::uuid,
       ('f19a0101-0000-4000-80' || b.k || '-0000000000' || b.n)::uuid,
       pg_temp.at(b.cast_at::interval)
FROM (VALUES
  ('01', '21', '01', '-1 day'),  ('01', '31', '02', '-8 days'), ('01', '32', '01', '-9 days'),
  ('07', '21', '01', '-2 days'), ('07', '33', '01', '-15 days'),
  ('08', '22', '02', '-3 days'), ('08', '35', '02', '-22 days'),
  ('09', '31', '01', '-7 days'),
  ('02', '36', '01', '-21 days'),
  ('10', '23', '01', '-2 days')
) AS b (u, n, k, cast_at)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.vote_nfts (id, vote_id, user_id, type, status, mint_address, mint_tx_hash, minted_at, metadata, created_at, updated_at) VALUES
  ('f19a0105-0000-4000-8000-000000000032', 'f19a0100-0000-4000-8000-000000000032', pg_temp.member(), 'civic_patron', 'minted',
   'FiGmaPrintMint32222222222222222222222222222', 'figma-print-tx-32', pg_temp.at('-5 days'), '{"name": "תעודת פטרון: הצעת חוק הארכת חופשת הלידה"}', pg_temp.at('-6 days'), pg_temp.at('-5 days'))
ON CONFLICT (id) DO NOTHING;
