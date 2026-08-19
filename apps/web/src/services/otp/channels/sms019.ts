/**
 * 019 SMS channel - the Israeli primary.
 *
 * 019 Mobile is an Israeli carrier, so messages terminate locally rather than
 * crossing an international A2P route. That is the whole reason this channel
 * exists: Israel is one of the most expensive international SMS destinations
 * (Twilio lists $0.2575/message), while local termination is roughly two to
 * three agorot - a ~30x difference on a step that carries no identity points.
 *
 * API shape (https://docs.019sms.co.il/sms/send-sms.html):
 *   POST https://019sms.co.il/api          Authorization: Bearer <token>
 *   The JSON is a mechanical mapping of their XML: `$` holds attributes and
 *   `_` holds element text, which is why a recipient is `{ _: "5xxxxxxxx" }`
 *   rather than a bare string. Envelope keys are theirs, not ours.
 *   Response: { status: 0, message, shipment_id } - status 0 is success, and
 *   every other value is an error carried in `message`.
 *
 * Credentials come from the 019 web console (Settings > API Token Management).
 * Tokens have a FIXED expiry and do not renew: when one lapses this channel
 * starts failing and the registry falls through to email, which silently
 * downgrades every verification to `claimed`. Treat token expiry as a dated
 * operational task, not a surprise.
 *
 * `https://019sms.co.il/api/test` validates a request without sending. It is
 * deliberately NOT wired into `send()` - a "successful" test call delivers
 * nothing, and treating that as delivery would mark phones verified on codes
 * no one received. Use it by hand to check credentials:
 *   curl -X POST https://019sms.co.il/api/test \
 *     -H "authorization: Bearer $SMS019_TOKEN" \
 *     -H 'content-type: application/json' -d '{...}'
 *
 * Env: SMS019_USERNAME, SMS019_TOKEN, SMS019_SENDER
 */

import {
  maskPhone,
  otpMessageText,
  type DeliveryTarget,
  type OtpChannel,
} from './types';

const API_URL = 'https://019sms.co.il/api';

/** Their `status` for an accepted shipment. Anything else is a failure. */
const STATUS_OK = 0;

/**
 * E.164 to the local form the gateway expects ("5xxxxxxxx" / "05xxxxxxx").
 * Routes normalise to +972 before we get here, so this only strips the country
 * code; anything else is passed through for the gateway to reject.
 */
function toLocalNumber(phone: string): string {
  return phone.startsWith('+972') ? phone.slice(4) : phone.replace(/^\+/, '');
}

export const sms019Channel: OtpChannel = {
  id: 'sms019',
  kind: 'sms',
  provesPhoneOwnership: true,

  isConfigured() {
    return Boolean(
      process.env.SMS019_USERNAME &&
        process.env.SMS019_TOKEN &&
        process.env.SMS019_SENDER
    );
  },

  async send(target, code) {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${process.env.SMS019_TOKEN as string}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        sms: {
          user: { username: process.env.SMS019_USERNAME as string },
          // Max 11 chars, Latin letters and digits only - their constraint.
          source: process.env.SMS019_SENDER as string,
          destinations: { phone: [{ _: toLocalNumber(target.phone) }] },
          message: otpMessageText(code),
        },
      }),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error(`019 SMS responded ${res.status}: ${detail}`);
    }

    // A 200 with a non-zero `status` is still a rejection (bad token, unknown
    // sender name, no balance), so the HTTP code alone cannot be trusted.
    const body = (await res.json().catch(() => null)) as
      | { status?: number; message?: string }
      | null;

    if (!body || body.status !== STATUS_OK) {
      throw new Error(
        `019 SMS rejected the message (status ${body?.status ?? 'unknown'}): ${
          body?.message ?? 'no message'
        }`
      );
    }
  },

  describeTarget(target: DeliveryTarget) {
    return maskPhone(target.phone);
  },
};
