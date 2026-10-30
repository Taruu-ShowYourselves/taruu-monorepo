-- The print fixture, part 4: the towns' ballots.
--
-- Eight open ballots in six towns, three of them the member's, and eight
-- closed ones that cover every state the record prints: decided, tallied,
-- tied and unanswered, inside the map's thirty days and one before them.
-- Each ballot asks בעד or נגד, the two answers the consensus figures count;
-- its participant count is the sum of its tallies. The listening desk's
-- engagement rides on `vote_sources`, and three open ballots carry card art
-- from the site's own plates, so no image leaves the build's origin.

INSERT INTO public.votes (id, creator_id, title, description, municipality_id, status, category,
                          start_date, opened_at, end_date, participant_count, resolution_status, resolved_at, created_at, updated_at)
SELECT ('f19a0100-0000-4000-8000-0000000000' || v.n)::uuid,
       ('f19a0000-0000-4000-8000-0000000000' || v.creator)::uuid,
       v.title, v.description, v.town, v.status::public.vote_status, v.category,
       pg_temp.at(v.opens::interval), pg_temp.at(v.opens::interval), pg_temp.at(v.closes::interval),
       v.yes + v.no, v.resolution, CASE WHEN v.resolution = 'resolved' THEN pg_temp.at(v.closes::interval + interval '1 day') END,
       pg_temp.at(v.opens::interval), pg_temp.at(v.opens::interval)
FROM (VALUES
  ('01', '02', 'רעננה',        'active',   'green_space',    '-6 days',  '8 days',   151, 61,  NULL,       'הצללה בגן השעשועים ברחוב אחוזה',            'סככות הצללה מעל מתקני המשחק ומקומות הישיבה בגן, לפני הקיץ הבא.'),
  ('02', '03', 'רעננה',        'active',   'education',      '-3 days',  '11 days',  70,  26,  NULL,       'הארכת שעות הספרייה העירונית עד עשר בערב',   'פתיחת הספרייה בערבים בימי חול, עם עמדת השאלה עצמית ופינת לימוד שקטה.'),
  ('03', '01', 'רעננה',        'active',   'traffic',        '-1 day',   '13 days',  22,  19,  NULL,       'שביל אופניים רציף לאורך דרך הפארק',          'סימון שביל אופניים מופרד מהמדרכה מצומת אחוזה ועד הכניסה לפארק.'),
  ('04', '07', 'תל אביב-יפו',  'active',   'infrastructure', '-5 days',  '9 days',   301, 87,  NULL,       'החלפת תאורת הרחוב בשדרות נורדאו',            'פנסי לד חדשים לאורך השדרה, עם תאורה נמוכה בשבילי ההליכה.'),
  ('05', '08', 'חיפה',         'active',   'sanitation',     '-4 days',  '10 days',  99,  58,  NULL,       'פינוי אשפה לילי בשכונת הדר',                 'העברת פינוי האשפה בשכונה לשעות הלילה כדי לפנות את הרחובות בבוקר.'),
  ('06', '10', 'באר שבע',      'active',   'budget',         '-2 days',  '12 days',  40,  33,  NULL,       'תקציב השתתפותי לשכונה ד׳',                    'חלוקת חלק מתקציב הפיתוח של השכונה לפי הצבעת התושבים.'),
  ('07', '12', 'קריית טבעון',  'active',   'culture',        '-7 days',  '7 days',   25,  3,   NULL,       'פסטיבל קיץ בפארק העירוני',                    'שלושה ערבי מוזיקה ותיאטרון רחוב בפארק בחודש יולי.'),
  ('08', '11', 'כפר סבא',      'active',   'safety',         '-1 day',   '6 days',   58,  6,   NULL,       'מעבר חצייה מוגבה ליד בית הספר',              'מעבר חצייה מוגבה ותאורה מהבהבת בכניסה לבית הספר היסודי.'),
  ('11', '05', 'רעננה',        'resolved', 'culture',        '-19 days', '-5 days',  104, 76,  'resolved', 'פתיחת המתנ״ס בשבתות',                        'פתיחת המתנ״ס השכונתי בשבתות לחוגים ולספרייה, בהיקף מצומצם.'),
  ('12', '06', 'רעננה',        'ended',    'traffic',        '-26 days', '-12 days', 59,  74,  NULL,       'הסדרת החניה ברחוב ויצמן',                    'הפיכת צד אחד של הרחוב לחניית תושבים בלבד בשעות הערב.'),
  ('13', '07', 'תל אביב-יפו',  'resolved', 'infrastructure', '-23 days', '-9 days',  290, 122, 'resolved', 'הרחבת המדרכות ברחוב דיזנגוף',                'הרחבת המדרכות על חשבון נתיב חניה בקטע שבין הכיכר לרחוב גורדון.'),
  ('14', '08', 'חיפה',         'ended',    'traffic',        '-34 days', '-20 days', 160, 45,  NULL,       'שאטל עירוני לחוף בת גלים',                    'קו שאטל בסופי שבוע מהכרמל ומהדר אל חוף בת גלים.'),
  ('15', '11', 'כפר סבא',      'resolved', 'green_space',    '-40 days', '-26 days', 81,  9,   'resolved', 'גינה קהילתית ברחוב רוטשילד',                  'הפיכת המגרש הריק בפינת הרחוב לגינה קהילתית שהתושבים מטפחים.'),
  ('16', '10', 'באר שבע',      'ended',    'infrastructure', '-55 days', '-41 days', 120, 20,  NULL,       'הצללה בתחנות האוטובוס',                       'גגונים בתחנות האוטובוס הפתוחות לאורך השדרה המרכזית.'),
  ('17', '09', 'ירושלים',      'ended',    'budget',         '-29 days', '-15 days', 25,  25,  NULL,       'שוק איכרים בימי שישי',                        'שוק איכרים קבוע בכיכר השכונה בימי שישי בבוקר.'),
  ('18', '12', 'קריית טבעון',  'ended',    'culture',        '-17 days', '-3 days',  0,   0,   NULL,       'שינוי שעות הפתיחה של הבריכה',                'פתיחת הבריכה העירונית עד שמונה בערב בימי חול.')
) AS v (n, creator, town, status, category, opens, closes, yes, no, resolution, title, description)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.vote_options (id, vote_id, text, votes, created_at)
SELECT ('f19a0101-0000-4000-80' || o.k || '-0000000000' || o.n)::uuid,
       ('f19a0100-0000-4000-8000-0000000000' || o.n)::uuid,
       o.text, o.votes, v.created_at
FROM (VALUES
  ('01', '01', 'בעד', 151), ('01', '02', 'נגד', 61),
  ('02', '01', 'בעד', 70),  ('02', '02', 'נגד', 26),
  ('03', '01', 'בעד', 22),  ('03', '02', 'נגד', 19),
  ('04', '01', 'בעד', 301), ('04', '02', 'נגד', 87),
  ('05', '01', 'בעד', 99),  ('05', '02', 'נגד', 58),
  ('06', '01', 'בעד', 40),  ('06', '02', 'נגד', 33),
  ('07', '01', 'בעד', 25),  ('07', '02', 'נגד', 3),
  ('08', '01', 'בעד', 58),  ('08', '02', 'נגד', 6),
  ('11', '01', 'בעד', 104), ('11', '02', 'נגד', 76),
  ('12', '01', 'בעד', 59),  ('12', '02', 'נגד', 74),
  ('13', '01', 'בעד', 290), ('13', '02', 'נגד', 122),
  ('14', '01', 'בעד', 160), ('14', '02', 'נגד', 45),
  ('15', '01', 'בעד', 81),  ('15', '02', 'נגד', 9),
  ('16', '01', 'בעד', 120), ('16', '02', 'נגד', 20),
  ('17', '01', 'בעד', 25),  ('17', '02', 'נגד', 25),
  ('18', '01', 'בעד', 0),   ('18', '02', 'נגד', 0)
) AS o (n, k, text, votes)
JOIN public.votes AS v ON v.id = ('f19a0100-0000-4000-8000-0000000000' || o.n)::uuid
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.vote_sources (id, vote_id, post_count, comments_count, reactions, source_url, fetched_at, created_at, updated_at)
SELECT ('f19a0102-0000-4000-8000-0000000000' || s.n)::uuid,
       v.id, s.posts, s.comments, s.reactions::jsonb,
       'https://group.figma-print.test/post/' || s.n,
       pg_temp.at(s.fetched::interval), v.created_at, pg_temp.at(s.fetched::interval)
FROM (VALUES
  ('01', 5, 64,  '{"like": 120, "love": 14}', '-1 day'),
  ('02', 3, 28,  '{"like": 47}',              '-1 day'),
  ('04', 8, 131, '{"like": 210, "angry": 18}', '-1 day'),
  ('05', 6, 77,  '{"like": 96, "sad": 9}',    '-2 days'),
  ('06', 2, 19,  '{"like": 25}',              '-2 days'),
  ('07', 2, 11,  '{"like": 31, "love": 6}',   '-3 days'),
  ('08', 4, 52,  '{"like": 74}',              '-1 day'),
  ('11', 7, 143, '{"like": 188, "angry": 25}', '-6 days'),
  ('12', 4, 96,  '{"like": 101}',             '-13 days'),
  ('13', 9, 187, '{"like": 260, "love": 30}', '-10 days'),
  ('14', 3, 58,  '{"like": 66}',              '-21 days'),
  ('15', 2, 34,  '{"like": 48, "love": 11}',  '-27 days'),
  ('16', 2, 21,  '{"like": 30}',              '-42 days'),
  ('17', 3, 49,  '{"like": 52}',              '-16 days')
) AS s (n, posts, comments, reactions, fetched)
JOIN public.votes AS v ON v.id = ('f19a0100-0000-4000-8000-0000000000' || s.n)::uuid
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.vote_card_art (id, vote_id, image_url, prompt, model, attempted_at, generated_at, created_at, updated_at)
SELECT ('f19a0104-0000-4000-8000-0000000000' || a.n)::uuid,
       ('f19a0100-0000-4000-8000-0000000000' || a.n)::uuid,
       a.image, 'figma-print fixture plate', 'figma-print-fixture',
       pg_temp.at('-1 day'), pg_temp.at('-1 day'), pg_temp.at('-1 day'), pg_temp.at('-1 day')
FROM (VALUES
  ('01', '/press/routes/route-local.webp'),
  ('04', '/press/routes/route-vote.webp'),
  ('05', '/press/routes/route-local.webp')
) AS a (n, image)
ON CONFLICT (id) DO NOTHING;

-- Who voted where: the member in three of רעננה's ballots and one more, the
-- residents in their own towns. Each ballot is cast inside its window.
INSERT INTO public.user_votes (id, user_id, vote_id, option_id, created_at)
SELECT ('f19a0103-0000-4000-80' || b.u || '-0000000000' || b.n)::uuid,
       ('f19a0000-0000-4000-8000-0000000000' || b.u)::uuid,
       ('f19a0100-0000-4000-8000-0000000000' || b.n)::uuid,
       ('f19a0101-0000-4000-80' || b.k || '-0000000000' || b.n)::uuid,
       pg_temp.at(b.cast_at::interval)
FROM (VALUES
  ('01', '01', '01', '-5 days'),  ('01', '02', '01', '-2 days'),  ('01', '11', '01', '-10 days'), ('01', '12', '02', '-20 days'),
  ('02', '01', '01', '-5 days'),  ('03', '01', '02', '-4 days'),  ('04', '01', '01', '-3 days'),  ('06', '01', '01', '-2 days'),
  ('02', '11', '01', '-12 days'), ('03', '11', '02', '-11 days'), ('04', '11', '01', '-9 days'),
  ('02', '12', '02', '-21 days'), ('06', '12', '01', '-19 days'), ('05', '02', '02', '-1 day'),
  ('07', '04', '01', '-4 days'),  ('07', '13', '01', '-15 days'),
  ('08', '05', '02', '-3 days'),  ('08', '14', '01', '-25 days'),
  ('09', '17', '01', '-20 days'),
  ('10', '06', '01', '-1 day'),   ('10', '16', '01', '-45 days'),
  ('11', '08', '01', '-1 day'),   ('11', '15', '01', '-30 days'),
  ('12', '07', '01', '-6 days')
) AS b (u, n, k, cast_at)
ON CONFLICT (id) DO NOTHING;

-- The member's certificates: one sealed on chain, one waiting to be.
INSERT INTO public.vote_nfts (id, vote_id, user_id, type, status, mint_address, mint_tx_hash, minted_at, metadata, created_at, updated_at) VALUES
  ('f19a0105-0000-4000-8000-000000000011', 'f19a0100-0000-4000-8000-000000000011', pg_temp.member(), 'verified_voter', 'minted',
   'FiGmaPrintMint11111111111111111111111111111', 'figma-print-tx-11', pg_temp.at('-4 days'), '{"name": "תעודת מצביע: פתיחת המתנ״ס בשבתות"}', pg_temp.at('-5 days'), pg_temp.at('-4 days')),
  ('f19a0105-0000-4000-8000-000000000012', 'f19a0100-0000-4000-8000-000000000012', pg_temp.member(), 'verified_voter', 'pending',
   NULL, NULL, NULL, '{"name": "תעודת מצביע: הסדרת החניה ברחוב ויצמן"}', pg_temp.at('-12 days'), pg_temp.at('-12 days'))
ON CONFLICT (id) DO NOTHING;
