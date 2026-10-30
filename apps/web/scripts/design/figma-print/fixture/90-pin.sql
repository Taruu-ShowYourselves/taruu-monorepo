-- The print fixture, last part: the stamps the database's own triggers moved.
--
-- An update stamps `updated_at` with now(), and so does the identity-score
-- trigger every social proof fires on its user. The rows this fixture updated
-- or caused to be updated get their stamps back from their own dates here,
-- with only the stamping trigger held off for the one statement. Users go
-- last: the social-proof update above them touches them again.

ALTER TABLE public.votes DISABLE TRIGGER update_votes_updated_at;
UPDATE public.votes SET updated_at = created_at
WHERE id IN ('22222222-2222-2222-2222-222222222222', '44444444-4444-4444-4444-444444444444');
ALTER TABLE public.votes ENABLE TRIGGER update_votes_updated_at;

ALTER TABLE public.verification_runs DISABLE TRIGGER update_verification_runs_updated_at;
UPDATE public.verification_runs SET updated_at = coalesce(completed_at, started_at)
WHERE id = '66666666-6666-6666-6666-666666666666';
ALTER TABLE public.verification_runs ENABLE TRIGGER update_verification_runs_updated_at;

ALTER TABLE public.payments DISABLE TRIGGER update_payments_updated_at;
UPDATE public.payments SET updated_at = created_at
WHERE id = '77777777-7777-7777-7777-777777777777';
ALTER TABLE public.payments ENABLE TRIGGER update_payments_updated_at;

ALTER TABLE public.social_proofs DISABLE TRIGGER update_social_proofs_updated_at;
UPDATE public.social_proofs SET updated_at = connected_at
WHERE user_id = '11111111-1111-1111-1111-111111111111';
ALTER TABLE public.social_proofs ENABLE TRIGGER update_social_proofs_updated_at;

ALTER TABLE public.users DISABLE TRIGGER update_users_updated_at;
UPDATE public.users SET updated_at = created_at
WHERE id = '11111111-1111-1111-1111-111111111111'
   OR id BETWEEN 'f19a0000-0000-4000-8000-000000000000' AND 'f19a0000-0000-4000-8000-ffffffffffff';
ALTER TABLE public.users ENABLE TRIGGER update_users_updated_at;
