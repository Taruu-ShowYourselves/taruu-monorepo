/**
 * Email channel - the fallback that keeps the funnel honest.
 *
 * Delivers the code to the account's own address via Resend. Deliberately
 * `provesPhoneOwnership: false`: the user already proved that inbox at Google
 * sign-in, so a code read there re-confirms the account, not the number. The
 * phone the user typed is recorded as *claimed* and `users.phone_verified`
 * stays false until an SMS-grade channel is configured.
 *
 * That is the whole point of having it: it unblocks the identity step today
 * without writing a verification into the database that never happened.
 *
 * Env: RESEND_API_KEY (shared with the rest of the transactional mail).
 */

import { emailService } from '@/services/email';
import { getCodeExpirySeconds } from '../expiry';
import { maskEmail, type DeliveryTarget, type OtpChannel } from './types';

export const emailChannel: OtpChannel = {
  id: 'email',
  kind: 'email',
  provesPhoneOwnership: false,

  isConfigured() {
    return Boolean(process.env.RESEND_API_KEY);
  },

  async send(target, code) {
    if (!target.email) {
      throw new Error('Email channel selected but the account has no address');
    }
    await emailService.sendVerificationCodeEmail({
      to: target.email,
      code,
      expiresInMinutes: Math.round(getCodeExpirySeconds() / 60),
    });
  },

  describeTarget(target: DeliveryTarget) {
    return target.email ? maskEmail(target.email) : '';
  },
};
