/**
 * Phone OTP service (Cloudflare-native).
 *
 * Replaces the Twilio Verify managed product: codes are generated, hashed, and
 * verified in-app, with state in Workers KV (see store.ts) and delivery over a
 * registry of channels (see channels/). Exposes the contract the phone routes
 * depend on, so `/api/user/phone/*` keeps its shape:
 *   sendVerificationCode · checkVerificationCode · cancelVerification
 *   hasConfiguredChannel · getCodeExpirySeconds
 *
 * The one addition is the delivery channel, carried through both calls. It is
 * stored with the code rather than re-read from the environment at check time,
 * so a code delivered by email can never be promoted to a verified phone by a
 * later config change.
 */

import type { PHONE_ERROR_MESSAGES } from '@sync/shared';
import { getOtpStore } from './store';
import { CODE_TTL_SECONDS } from './expiry';
import { deliverCode, channelById } from './channels/registry';
import type { DeliveryOutcome, DeliveryTarget } from './channels/types';

const MAX_ATTEMPTS = 5;

export type VerificationStatus = 'pending' | 'approved' | 'canceled' | 'expired';

export interface SendVerificationResult {
  success: boolean;
  status?: VerificationStatus;
  /** How the code was delivered, for the route's response and its DB write. */
  delivery?: DeliveryOutcome;
  error?: keyof typeof PHONE_ERROR_MESSAGES;
  errorMessage?: string;
}

export interface CheckVerificationResult {
  success: boolean;
  verified: boolean;
  status?: VerificationStatus;
  /**
   * True only when the code travelled over a channel that evidences control of
   * the number. False for email-delivered codes: the phone is then *claimed*,
   * and `users.phone_verified` must stay false.
   */
  phoneOwnershipProven?: boolean;
  error?: keyof typeof PHONE_ERROR_MESSAGES;
  errorMessage?: string;
}

/** SHA-256 hex via Web Crypto (available on the Workers runtime and Node). */
async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Cryptographically-random 6-digit code, zero-padded. */
function generateCode(): string {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000;
  return n.toString().padStart(6, '0');
}

/** Constant-time compare of two equal-purpose hex strings. */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Issue a code and deliver it over the first channel that accepts it. Stores
 * only the hash; the plaintext lives only in the message. E.164 phone expected
 * (routes normalise before calling).
 */
export async function sendVerificationCode(
  target: DeliveryTarget
): Promise<SendVerificationResult> {
  const code = generateCode();
  const store = await getOtpStore();

  let delivery: DeliveryOutcome;
  try {
    delivery = await deliverCode(target, code);
  } catch (error: unknown) {
    console.error('Error delivering verification code:', error);
    return {
      success: false,
      error: 'SMS_SEND_FAILED',
      errorMessage: error instanceof Error ? error.message : 'Unknown error',
    };
  }

  // Written only after a channel accepted it: a stored hash with no message in
  // flight would strand the user on a code they never received.
  await store.set(
    target.phone,
    {
      codeHash: await sha256Hex(code),
      attempts: 0,
      createdAt: Date.now(),
      channelId: delivery.channelId,
    },
    CODE_TTL_SECONDS
  );

  return { success: true, status: 'pending', delivery };
}

/**
 * Verify a submitted code. Wrong codes count toward MAX_ATTEMPTS; on success or
 * lockout the record is deleted. Constant-time hash comparison.
 */
export async function checkVerificationCode(
  phone: string,
  code: string
): Promise<CheckVerificationResult> {
  const store = await getOtpStore();
  const record = await store.get(phone);

  if (!record) {
    return {
      success: false,
      verified: false,
      status: 'expired',
      error: 'NO_PENDING_VERIFICATION',
      errorMessage: 'No pending verification found',
    };
  }

  if (record.attempts >= MAX_ATTEMPTS) {
    await store.delete(phone);
    return {
      success: false,
      verified: false,
      status: 'canceled',
      error: 'RATE_LIMITED',
      errorMessage: 'Too many verification attempts',
    };
  }

  const matches = safeEqual(record.codeHash, await sha256Hex(code));
  if (matches) {
    await store.delete(phone);
    // Unknown channel id (record written by an older deploy) is treated as not
    // proving ownership - the conservative reading.
    const channel = channelById(record.channelId);
    return {
      success: true,
      verified: true,
      status: 'approved',
      phoneOwnershipProven: channel?.provesPhoneOwnership ?? false,
    };
  }

  // Wrong code - increment attempts, preserving the remaining TTL window.
  const remaining = Math.max(
    1,
    CODE_TTL_SECONDS - Math.floor((Date.now() - record.createdAt) / 1000)
  );
  await store.set(phone, { ...record, attempts: record.attempts + 1 }, remaining);
  return {
    success: false,
    verified: false,
    status: 'pending',
    error: 'WRONG_CODE',
    errorMessage: 'Incorrect verification code',
  };
}

/** Drop any pending code for a phone (best-effort cleanup). */
export async function cancelVerification(phone: string): Promise<void> {
  try {
    const store = await getOtpStore();
    await store.delete(phone);
  } catch (error) {
    console.error('Error canceling verification:', error);
  }
}
