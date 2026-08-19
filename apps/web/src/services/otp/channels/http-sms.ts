/**
 * Generic HTTP SMS gateway channel.
 *
 * The escape hatch for any provider whose send endpoint takes a JSON
 * `{ to, from, text }` body behind a bearer token - which covers most modern
 * REST gateways, including the Israeli ones, once a base URL is supplied.
 * Providers that need a different shape get their own adapter (see
 * `./twilio.ts` for the form-encoded case).
 *
 * Env: SMS_API_URL, SMS_API_KEY, SMS_FROM (optional)
 */

import {
  maskPhone,
  otpMessageText,
  type DeliveryTarget,
  type OtpChannel,
} from './types';

export const httpSmsChannel: OtpChannel = {
  id: 'http-sms',
  kind: 'sms',
  provesPhoneOwnership: true,

  isConfigured() {
    return Boolean(process.env.SMS_API_URL && process.env.SMS_API_KEY);
  },

  async send(target, code) {
    const res = await fetch(process.env.SMS_API_URL as string, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${process.env.SMS_API_KEY as string}`,
      },
      body: JSON.stringify({
        to: target.phone,
        from: process.env.SMS_FROM,
        text: otpMessageText(code),
      }),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error(`SMS gateway responded ${res.status}: ${detail}`);
    }
  },

  describeTarget(target: DeliveryTarget) {
    return maskPhone(target.phone);
  },
};
