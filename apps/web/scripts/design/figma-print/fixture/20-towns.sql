-- The print fixture, part 2: the towns and what the desk has heard in them.
--
-- The towns are the repository's own (its migrations seed them from the CBS
-- census); their migration-time stamps are pinned to the epoch. One town is
-- added: the treasury desk opens on the first authority of MUNICIPALITIES
-- (packages/shared/src/constants), which the migrations do not seed.
--
-- `discovery` holds what the listening desk heard (fixture/boundary). The
-- site names a town by its `municipality` source, so each town has one, and
-- the heard topics, sources and groups below are invented.

UPDATE public.municipalities SET
  created_at = pg_temp.at('-365 days'),
  profile_updated_at = pg_temp.at('-365 days'),
  population_updated_at = CASE WHEN official_population IS NULL THEN NULL ELSE pg_temp.at('-365 days') END;

INSERT INTO public.municipalities (code, name_he, slug_he, kind, council_id, created_at, profile_updated_at) VALUES
  ('אבו בסמה', 'אבו בסמה', 'אבו-בסמה', 'regional_council', 'f19a0300-0000-4000-8000-000000000001', pg_temp.at('-365 days'), pg_temp.at('-365 days'))
ON CONFLICT (code) DO NOTHING;

INSERT INTO discovery.municipalities (slug, name_he, name_en, district, created_at, updated_at) VALUES
  ('raanana',       'רעננה',        'Raanana',       'מרכז',  pg_temp.at('-200 days'), pg_temp.at('-200 days')),
  ('tel-aviv-yafo', 'תל אביב-יפו',  'Tel Aviv-Yafo', 'תל אביב', pg_temp.at('-200 days'), pg_temp.at('-200 days')),
  ('jerusalem',     'ירושלים',      'Jerusalem',     'ירושלים', pg_temp.at('-200 days'), pg_temp.at('-200 days')),
  ('haifa',         'חיפה',         'Haifa',         'חיפה',  pg_temp.at('-200 days'), pg_temp.at('-200 days')),
  ('beer-sheva',    'באר שבע',      'Beer Sheva',    'דרום',  pg_temp.at('-200 days'), pg_temp.at('-200 days')),
  ('kiryat-tivon',  'קריית טבעון',  'Kiryat Tivon',  'חיפה',  pg_temp.at('-200 days'), pg_temp.at('-200 days')),
  ('kfar-saba',     'כפר סבא',      'Kfar Saba',     'מרכז',  pg_temp.at('-200 days'), pg_temp.at('-200 days'))
ON CONFLICT (slug) DO NOTHING;

-- One `municipality` source per town names it for the site; three listened
-- groups make the watched-sources count.
INSERT INTO discovery.sources (id, municipality_slug, type, url, name, enabled, status, last_run_at, created_at, updated_at) VALUES
  ('f19a0200-0000-4000-8000-000000000001', 'raanana',       'municipality',   'https://town.figma-print.test/raanana',       'רעננה',       true, 'ok', pg_temp.at('-1 day'), pg_temp.at('-200 days'), pg_temp.at('-1 day')),
  ('f19a0200-0000-4000-8000-000000000002', 'tel-aviv-yafo', 'municipality',   'https://town.figma-print.test/tel-aviv-yafo', 'תל אביב-יפו', true, 'ok', pg_temp.at('-1 day'), pg_temp.at('-200 days'), pg_temp.at('-1 day')),
  ('f19a0200-0000-4000-8000-000000000003', 'jerusalem',     'municipality',   'https://town.figma-print.test/jerusalem',     'ירושלים',     true, 'ok', pg_temp.at('-1 day'), pg_temp.at('-200 days'), pg_temp.at('-1 day')),
  ('f19a0200-0000-4000-8000-000000000004', 'haifa',         'municipality',   'https://town.figma-print.test/haifa',         'חיפה',        true, 'ok', pg_temp.at('-1 day'), pg_temp.at('-200 days'), pg_temp.at('-1 day')),
  ('f19a0200-0000-4000-8000-000000000005', 'beer-sheva',    'municipality',   'https://town.figma-print.test/beer-sheva',    'באר שבע',     true, 'ok', pg_temp.at('-1 day'), pg_temp.at('-200 days'), pg_temp.at('-1 day')),
  ('f19a0200-0000-4000-8000-000000000006', 'kiryat-tivon',  'municipality',   'https://town.figma-print.test/kiryat-tivon',  'קריית טבעון', true, 'ok', pg_temp.at('-1 day'), pg_temp.at('-200 days'), pg_temp.at('-1 day')),
  ('f19a0200-0000-4000-8000-000000000007', 'kfar-saba',     'municipality',   'https://town.figma-print.test/kfar-saba',     'כפר סבא',     true, 'ok', pg_temp.at('-1 day'), pg_temp.at('-200 days'), pg_temp.at('-1 day')),
  ('f19a0200-0000-4000-8000-000000000011', 'raanana',       'facebook_group', 'https://group.figma-print.test/raanana-1',    'שכנים ברעננה',  true, 'ok', pg_temp.at('-1 day'), pg_temp.at('-120 days'), pg_temp.at('-1 day')),
  ('f19a0200-0000-4000-8000-000000000012', 'haifa',         'facebook_group', 'https://group.figma-print.test/haifa-1',      'הדר מדברת',     true, 'ok', pg_temp.at('-2 days'), pg_temp.at('-120 days'), pg_temp.at('-2 days')),
  ('f19a0200-0000-4000-8000-000000000013', 'tel-aviv-yafo', 'facebook_group', 'https://group.figma-print.test/tel-aviv-1',   'לב העיר',       true, 'ok', pg_temp.at('-1 day'), pg_temp.at('-120 days'), pg_temp.at('-1 day'))
ON CONFLICT (id) DO NOTHING;

-- Heard topics: most of them this week (the ledger's week), two within the
-- map's 30 days, one older. Summaries carry no contact detail, which the site
-- would refuse to print.
INSERT INTO discovery.topics (id, municipality_slug, title_he, category, urgency, summary, sample_size, discussion_count, post_count, comments_count, reactions, created_at, updated_at) VALUES
  ('f19a0201-0000-4000-8000-000000000001', 'raanana',       'מחסור במקומות חניה ליד תחנת הרכבת',         'traffic',        0.72, 'תושבים מדווחים שהחניון ליד התחנה מתמלא לפני שבע בבוקר ומבקשים חניון נוסף.', 18, 41, 6, 38, '{"like": 52, "love": 4}',   pg_temp.at('-1 day'),   pg_temp.at('-1 day')),
  ('f19a0201-0000-4000-8000-000000000002', 'raanana',       'רעש מעבודות לילה ברחוב אחוזה',              'infrastructure', 0.55, 'העבודות על קו הביוב נמשכות אחרי חצות כבר שבוע, והשכנים מבקשים לוח זמנים.', 11, 23, 4, 19, '{"like": 31}',              pg_temp.at('-2 days'),  pg_temp.at('-2 days')),
  ('f19a0201-0000-4000-8000-000000000003', 'tel-aviv-yafo', 'פחי מחזור עולים על גדותיהם בפלורנטין',      'sanitation',     0.64, 'הפינוי עבר לפעם בשבוע ותושבים מבקשים להחזיר את הפינוי הדו שבועי.', 25, 57, 9, 61, '{"like": 88, "angry": 12}', pg_temp.at('-1 day'),   pg_temp.at('-1 day')),
  ('f19a0201-0000-4000-8000-000000000004', 'jerusalem',     'קווי לילה לשכונות הדרום',                    'traffic',        0.48, 'סטודנטים ועובדי משמרות מבקשים קו לילה שיחבר את הדרום למרכז העיר.', 14, 30, 5, 27, '{"like": 40}',              pg_temp.at('-3 days'),  pg_temp.at('-3 days')),
  ('f19a0201-0000-4000-8000-000000000005', 'haifa',         'תאורה חסרה במדרגות הדר',                     'safety',         0.81, 'בכמה ממסלולי המדרגות התאורה כבויה כבר חודש, והולכי רגל מדווחים על נפילות.', 20, 44, 7, 52, '{"like": 70, "sad": 6}',    pg_temp.at('-2 days'),  pg_temp.at('-2 days')),
  ('f19a0201-0000-4000-8000-000000000006', 'beer-sheva',    'הצללה בגני השעשועים לקראת הקיץ',             'green_space',    0.39, 'הורים מבקשים סככות הצללה בשלושה גנים בשכונה ד׳ לפני עונת החום.', 9, 15, 3, 12, '{"like": 22}',              pg_temp.at('-4 days'),  pg_temp.at('-4 days')),
  ('f19a0201-0000-4000-8000-000000000007', 'kiryat-tivon',  'שעות הפעילות של הבריכה העירונית',           'culture',        0.27, 'הבריכה נסגרת מוקדם בימי חול, ותושבים מבקשים להאריך את השעות עד שמונה בערב.', 7, 10, 2, 8, '{"like": 14}',               pg_temp.at('-5 days'),  pg_temp.at('-5 days')),
  ('f19a0201-0000-4000-8000-000000000008', 'kfar-saba',     'מעבר חצייה מסוכן ליד בית הספר',             'safety',         0.88, 'הורים מתארים נהגים שאינם עוצרים במעבר ומבקשים מעבר מוגבה ופקח בבקרים.', 16, 36, 6, 41, '{"like": 63, "love": 2}',   pg_temp.at('-1 day'),   pg_temp.at('-1 day')),
  ('f19a0201-0000-4000-8000-000000000009', 'raanana',       'פתיחת הספרייה בערבים',                       'education',      0.33, 'סטודנטים מבקשים שהספרייה העירונית תישאר פתוחה עד עשר בערב בתקופת המבחנים.', 8, 12, 2, 10, '{"like": 19}',              pg_temp.at('-6 days'),  pg_temp.at('-6 days')),
  ('f19a0201-0000-4000-8000-000000000010', 'tel-aviv-yafo', 'צל בתחנות האוטובוס בשדרות',                  'infrastructure', 0.42, 'בתחנות לאורך השדרה אין גגון, וממתינים עומדים בשמש בצהריים.', 12, 21, 4, 17, '{"like": 26}',              pg_temp.at('-12 days'), pg_temp.at('-12 days')),
  ('f19a0201-0000-4000-8000-000000000011', 'haifa',         'שאטל לחוף בת גלים בסופי שבוע',               'traffic',        0.36, 'תושבי הכרמל מבקשים שאטל עירוני לחוף בשבתות ובחגים.', 10, 18, 3, 15, '{"like": 21}',              pg_temp.at('-21 days'), pg_temp.at('-21 days')),
  ('f19a0201-0000-4000-8000-000000000012', 'jerusalem',     'שוק איכרים בימי שישי',                       'budget',         0.21, 'רוכלים ותושבים מציעים שוק איכרים קבוע בכיכר השכונה בימי שישי בבוקר.', 6, 9, 2, 7, '{"like": 11}',               pg_temp.at('-45 days'), pg_temp.at('-45 days'))
ON CONFLICT (id) DO NOTHING;
