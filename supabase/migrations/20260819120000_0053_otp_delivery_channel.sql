-- OTP delivery channel
--
-- Purpose: record HOW a one-time code reached the user, and stop treating every
-- successful code entry as proof of phone ownership.
--
-- Background: phone verification was built against a single SMS transport. With
-- no SMS provider contracted, the app now delivers codes over a registry of
-- channels (see apps/web/src/services/otp/channels/). One of them - email to
-- the account address - reaches the person but says nothing about the handset:
-- the user already proved that inbox at Google sign-in. Marking such a phone
-- `verified` would record a proof that was never obtained, and Sybil resistance
-- is exactly the thing that claim is load-bearing for.
--
-- So the grade of the proof is stored with the attempt:
--   channel                 - which adapter delivered the code
--   phone_ownership_proven  - true only for handset-grade channels (sms/whatsapp)
--
-- `users.phone_verified` from here on means "we sent a code to this handset and
-- they read it". A phone recorded over the email channel is *claimed*: it is
-- kept on `users.phone` for contact, with `phone_verified` left false, and can
-- be upgraded later by re-running the step once SMS is live.

-- =============================================================================
-- PHONE_VERIFICATIONS COLUMNS
-- =============================================================================

ALTER TABLE phone_verifications
ADD COLUMN IF NOT EXISTS channel TEXT;

ALTER TABLE phone_verifications
ADD COLUMN IF NOT EXISTS phone_ownership_proven BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN phone_verifications.channel IS
  'Adapter that delivered the last code: twilio | http-sms | email | dev. See services/otp/channels.';
COMMENT ON COLUMN phone_verifications.phone_ownership_proven IS
  'True only when the delivering channel evidences control of the number itself (SMS/WhatsApp). Email-delivered codes leave this false.';

-- Rows written before this migration all predate the email channel: every code
-- went out over SMS, so a verified row was handset-grade by construction.
UPDATE phone_verifications
SET phone_ownership_proven = true,
    channel = COALESCE(channel, 'http-sms')
WHERE verified = true
  AND phone_ownership_proven = false;

-- Finding the claimed-but-unproven population (who to re-prompt once SMS lands).
CREATE INDEX IF NOT EXISTS idx_phone_verifications_unproven
ON phone_verifications(user_id)
WHERE verified = true AND phone_ownership_proven = false;

-- =============================================================================
-- MARK VERIFIED - now channel-aware
-- =============================================================================
-- Records the phone either way; only a handset-grade channel flips
-- users.phone_verified. The two new arguments default to the old SMS-grade
-- behaviour, so a two-argument call still means what it used to.

-- Dropped rather than replaced: adding defaulted arguments creates a NEW
-- overload, and a two-argument call would then be ambiguous ("function is not
-- unique"). No application code calls these RPCs today - the routes write the
-- tables directly - so replacing the signature outright is safe.
DROP FUNCTION IF EXISTS mark_phone_verified(UUID, TEXT);

CREATE OR REPLACE FUNCTION mark_phone_verified(
  p_user_id UUID,
  p_phone TEXT,
  p_channel TEXT DEFAULT 'http-sms',
  p_ownership_proven BOOLEAN DEFAULT true
)
RETURNS void AS $$
BEGIN
  UPDATE phone_verifications
  SET
    verified = true,
    verified_at = NOW(),
    channel = p_channel,
    phone_ownership_proven = p_ownership_proven,
    updated_at = NOW()
  WHERE user_id = p_user_id;

  -- The number is stored regardless: it is how we reach the resident. Only the
  -- verification claim is withheld when the proof was not handset-grade.
  UPDATE users
  SET
    phone = p_phone,
    phone_verified = CASE WHEN p_ownership_proven THEN true ELSE phone_verified END,
    phone_verified_at = CASE WHEN p_ownership_proven THEN NOW() ELSE phone_verified_at END,
    updated_at = NOW()
  WHERE id = p_user_id;
END;
$$ LANGUAGE plpgsql;

GRANT EXECUTE ON FUNCTION mark_phone_verified(UUID, TEXT, TEXT, BOOLEAN) TO service_role;

-- =============================================================================
-- RECORD SEND - carries the channel forward
-- =============================================================================

DROP FUNCTION IF EXISTS record_phone_verification_send(UUID, TEXT);

CREATE OR REPLACE FUNCTION record_phone_verification_send(
  p_user_id UUID,
  p_phone TEXT,
  p_channel TEXT DEFAULT NULL
)
RETURNS void AS $$
BEGIN
  INSERT INTO phone_verifications (user_id, phone, send_attempts, last_send_at, channel)
  VALUES (p_user_id, p_phone, 1, NOW(), p_channel)
  ON CONFLICT (user_id)
  DO UPDATE SET
    phone = p_phone,
    send_attempts = phone_verifications.send_attempts + 1,
    last_send_at = NOW(),
    channel = COALESCE(p_channel, phone_verifications.channel),
    -- Reset verification state when sending a new code.
    attempts = 0,
    verified = false,
    verified_at = NULL,
    phone_ownership_proven = false,
    updated_at = NOW();
END;
$$ LANGUAGE plpgsql;

GRANT EXECUTE ON FUNCTION record_phone_verification_send(UUID, TEXT, TEXT) TO service_role;
