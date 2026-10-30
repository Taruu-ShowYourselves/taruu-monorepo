-- The print fixture, part 6: the money desks.
--
-- Issue coins on six ballots (the coin market and the trending row), the
-- member's and residents' holdings, and four town treasuries with their
-- ledgers: רעננה (the member's), תל אביב-יפו, חיפה, and the authority the
-- treasury desk opens on. Every mint, wallet and transaction hash is invented.

INSERT INTO public.issue_coins (id, vote_id, token_mint, token_name, token_symbol, total_supply, total_purchased, total_value_ils,
                                trading_enabled, is_frozen, frozen_at, fee_share_configured, created_at, updated_at)
SELECT ('f19a0106-0000-4000-8000-0000000000' || c.n)::uuid,
       ('f19a0100-0000-4000-8000-0000000000' || c.n)::uuid,
       'FiGmaPrintCoin' || c.n || 'xxxxxxxxxxxxxxxxxxxxxxxxxxxx', c.name, c.symbol, '1000000000', c.purchased, c.value_ils,
       c.frozen = false, c.frozen, CASE WHEN c.frozen THEN pg_temp.at(c.opened::interval + interval '14 days') END, true,
       pg_temp.at(c.opened::interval), pg_temp.at(c.opened::interval)
FROM (VALUES
  ('01', 'הצללה באחוזה',      'SHADE', '182000', 18200, false, '-6 days'),
  ('04', 'אור בנורדאו',       'LAMP',  '254000', 25400, false, '-5 days'),
  ('05', 'הדר נקייה',         'HADAR', '97000',  9700,  false, '-4 days'),
  ('21', 'דירה למשפחה',       'HOME',  '411000', 41100, false, '-5 days'),
  ('23', 'אוטובוס לנוער',     'RIDE',  '133000', 13300, false, '-3 days'),
  ('11', 'מתנ״ס בשבת',        'OPEN',  '76000',  7600,  true,  '-19 days')
) AS c (n, name, symbol, purchased, value_ils, frozen, opened)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.issue_coin_holdings (id, issue_coin_id, user_id, token_amount, invested_ils, is_local_resident, nft_minted,
                                        first_purchase_at, last_purchase_at, created_at, updated_at)
SELECT ('f19a0107-0000-4000-80' || h.u || '-0000000000' || h.n)::uuid,
       ('f19a0106-0000-4000-8000-0000000000' || h.n)::uuid,
       ('f19a0000-0000-4000-8000-0000000000' || h.u)::uuid,
       h.tokens, h.invested, h.local, h.local,
       pg_temp.at(h.first::interval), pg_temp.at(h.last::interval), pg_temp.at(h.first::interval), pg_temp.at(h.last::interval)
FROM (VALUES
  ('01', '01', '5000',  50, true,  '-5 days',  '-2 days'),
  ('01', '11', '3000',  30, true,  '-15 days', '-10 days'),
  ('02', '01', '12000', 120, true, '-5 days',  '-5 days'),
  ('03', '01', '2000',  20, true,  '-4 days',  '-4 days'),
  ('07', '04', '20000', 200, true, '-4 days',  '-1 day'),
  ('08', '05', '6000',  60, true,  '-3 days',  '-3 days'),
  ('09', '21', '9000',  90, false, '-4 days',  '-2 days'),
  ('10', '23', '4000',  40, false, '-2 days',  '-2 days')
) AS h (u, n, tokens, invested, local, first, last)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.treasury (id, municipality_id, wallet_address, balance_ils, balance_sol, total_collected_ils, total_withdrawn_ils,
                             total_fees_claimed_sol, active_votes_count, last_sync_at, created_at, updated_at)
SELECT ('f19a0108-0000-4000-8000-0000000000' || t.n)::uuid, t.town, 'FiGmaPrintTreasury' || t.n || 'xxxxxxxxxxxxxxxxxxxxxxxx',
       t.balance, t.sol, t.collected, t.withdrawn, t.fees, t.active, pg_temp.at('-1 hour'), pg_temp.at('-180 days'), pg_temp.at('-1 hour')
FROM (VALUES
  ('01', 'רעננה',        26340, 1.82, 31840, 5500,  0.42, 3),
  ('02', 'תל אביב-יפו',  48120, 3.10, 60120, 12000, 0.95, 2),
  ('03', 'חיפה',         17450, 1.05, 19450, 2000,  0.31, 1),
  ('04', 'אבו בסמה',     3200,  0.20, 3200,  0,     0.04, 0)
) AS t (n, town, balance, sol, collected, withdrawn, fees, active)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.treasury_transactions (id, treasury_id, type, vote_id, user_id, amount_ils, amount_sol, description, bags_tx_hash, status, metadata, created_at)
SELECT ('f19a0109-0000-4000-80' || x.t || '-0000000000' || x.n)::uuid,
       ('f19a0108-0000-4000-8000-0000000000' || x.t)::uuid,
       x.type,
       CASE WHEN x.vote IS NULL THEN NULL ELSE ('f19a0100-0000-4000-8000-0000000000' || x.vote)::uuid END,
       NULL, x.ils, x.sol, x.description, 'figma-print-bags-' || x.t || x.n, 'confirmed', '{}'::jsonb, pg_temp.at(x.at::interval)
FROM (VALUES
  ('01', '01', 'deposit',        '01', 9100,  NULL::numeric, 'עמלות מסחר במטבע הצללה באחוזה', '-2 days'),
  ('01', '02', 'fee_claim',      NULL, NULL,  0.42,          'משיכת עמלות מהבורסה',            '-3 days'),
  ('01', '03', 'deposit',        '11', 7600,  NULL,          'עמלות מסחר במטבע מתנ״ס בשבת',    '-6 days'),
  ('01', '04', 'allocation',     '11', -5500, NULL,          'הקצאה לפתיחת המתנ״ס בשבתות',     '-4 days'),
  ('01', '05', 'deposit',        '02', 3200,  NULL,          'עמלות מסחר בהצבעת הספרייה',      '-1 day'),
  ('02', '01', 'deposit',        '04', 25400, NULL,          'עמלות מסחר במטבע אור בנורדאו',   '-1 day'),
  ('02', '02', 'allocation',     '13', -12000, NULL,         'הקצאה להרחבת המדרכות בדיזנגוף',  '-8 days'),
  ('02', '03', 'fee_claim',      NULL, NULL,  0.95,          'משיכת עמלות מהבורסה',            '-2 days'),
  ('03', '01', 'deposit',        '05', 9700,  NULL,          'עמלות מסחר במטבע הדר נקייה',     '-2 days'),
  ('03', '02', 'allocation',     '14', -2000, NULL,          'הקצאה לשאטל לחוף בת גלים',       '-19 days'),
  ('04', '01', 'deposit',        NULL, 3200,  NULL,          'הפקדה ראשונה לקופה',             '-30 days')
) AS x (t, n, type, vote, ils, sol, description, at)
ON CONFLICT (id) DO NOTHING;
