/**
 * Twilio Programmable SMS channel - the configured primary.
 *
 * The Messages API, not Verify: code generation and verification stay in-app
 * (see `../otp.ts`), so Twilio is only a wire. That keeps the OTP secret under
 * our control and makes the vendor swappable - `./sms019.ts` is the same
 * contract against an Israeli carrier and needs only a registry reorder.
 *
 * Twilio's endpoint is form-encoded with HTTP Basic auth, which is why it needs
 * a real adapter rather than the generic JSON gateway in `./http-sms.ts`.
 *
 * Sender: set EITHER
 *   TWILIO_MESSAGING_SERVICE_SID - a Messaging Service (preferred). This is how
 *     an alphanumeric sender ID is attached, which Israel offers free where a
 *     local number costs $15/mo. Twilio requires pre-registration of
 *     alphanumeric senders in some countries; confirm Israel's status before
 *     relying on it.
 *   TWILIO_FROM - a purchased number in E.164, the simpler starting point.
 * Messaging Service wins when both are present, matching Twilio's own
 * precedence.
 *
 * Cost note, recorded so it is not rediscovered later: Twilio bills by
 * DESTINATION, not by sender. Israel is $0.2575/message against roughly
 * $0.008-0.015 for US traffic, and a US long code does not change that - the
 * message still terminates on an Israeli carrier. A local carrier route costs
 * about a thirtieth. See `./sms019.ts`.
 *
 * Env: TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN,
 *      TWILIO_MESSAGING_SERVICE_SID | TWILIO_FROM
 */

import {
  maskPhone,
  otpMessageText,
  type DeliveryTarget,
  type OtpChannel,
} from './types';

const API_BASE = 'https://api.twilio.com/2010-04-01';

/** Twilio's JSON error envelope. `code` is the stable, greppable part. */
interface TwilioError {
  code?: number;
  message?: string;
  more_info?: string;
}

/**
 * Which sender parameter to send, if either is configured.
 *
 * Returned as the literal form field so the caller does not re-derive the
 * precedence rule.
 */
function senderField(): { key: 'MessagingServiceSid' | 'From'; value: string } | null {
  const service = process.env.TWILIO_MESSAGING_SERVICE_SID;
  if (service) return { key: 'MessagingServiceSid', value: service };

  const from = process.env.TWILIO_FROM;
  if (from) return { key: 'From', value: from };

  return null;
}

export const twilioChannel: OtpChannel = {
  id: 'twilio',
  kind: 'sms',
  provesPhoneOwnership: true,

  isConfigured() {
    return Boolean(
      process.env.TWILIO_ACCOUNT_SID &&
        process.env.TWILIO_AUTH_TOKEN &&
        senderField()
    );
  },

  async send(target, code) {
    const accountSid = process.env.TWILIO_ACCOUNT_SID as string;
    const authToken = process.env.TWILIO_AUTH_TOKEN as string;
    const sender = senderField();

    // isConfigured() gates this, but the channel must not send a message with
    // no sender if it is ever called directly.
    if (!sender) {
      throw new Error('Twilio channel needs TWILIO_MESSAGING_SERVICE_SID or TWILIO_FROM');
    }

    const body = new URLSearchParams({
      To: target.phone,
      [sender.key]: sender.value,
      Body: otpMessageText(code),
    });

    const res = await fetch(`${API_BASE}/Accounts/${accountSid}/Messages.json`, {
      method: 'POST',
      headers: {
        authorization: `Basic ${btoa(`${accountSid}:${authToken}`)}`,
        'content-type': 'application/x-www-form-urlencoded',
      },
      body,
    });

    // Success is 201 Created; res.ok covers the 2xx range.
    if (!res.ok) {
      // Twilio's error `code` is the actionable part and the thing worth
      // grepping logs for - 20003 bad credentials, 21211 invalid To, 21606
      // sender not usable, 21608 unverified recipient on a trial account,
      // 21612 unreachable route. Never surfaced to the user; the routes map
      // to Hebrew copy.
      const detail = (await res.json().catch(() => null)) as TwilioError | null;
      throw new Error(
        detail?.code
          ? `Twilio ${res.status} (code ${detail.code}): ${detail.message ?? ''}`
          : `Twilio responded ${res.status}`
      );
    }
  },

  describeTarget(target: DeliveryTarget) {
    return maskPhone(target.phone);
  },
};
