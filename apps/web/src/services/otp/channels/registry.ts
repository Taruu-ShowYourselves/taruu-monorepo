/**
 * Channel registry - which transport carries the code, and in what order.
 *
 * `OTP_CHANNELS` is a comma-separated preference list of channel ids; unset, it
 * defaults to strongest-first. Only configured channels are considered, and
 * delivery walks the list until one succeeds, so a dead SMS vendor degrades to
 * email rather than to a blank wall. The channel that actually delivered is
 * carried back and stored with the code, because it - not the environment at
 * verification time - decides whether the phone may be marked verified.
 */

import { devChannel } from './dev';
import { emailChannel } from './email';
import { httpSmsChannel } from './http-sms';
import { sms019Channel } from './sms019';
import { twilioChannel } from './twilio';
import type { DeliveryOutcome, DeliveryTarget, OtpChannel, OtpChannelId } from './types';

/** Every adapter that exists, keyed by id. */
const ALL: Readonly<Record<OtpChannelId, OtpChannel>> = {
  sms019: sms019Channel,
  twilio: twilioChannel,
  'http-sms': httpSmsChannel,
  email: emailChannel,
  dev: devChannel,
};

/**
 * Strongest first: real SMS before the account inbox, and the log line last.
 * Email sits above `dev` so a deployed preview reaches a human, not a log.
 *
 * Twilio leads by product decision. `sms019` sits behind it, fully built and
 * tested, because a local Israeli carrier route costs roughly a thirtieth per
 * message ($0.2575 vs ~2-3 agorot) - if that bill ever bites, promoting it is
 * a one-line change here or an `OTP_CHANNELS` value, not a rewrite.
 */
const DEFAULT_ORDER: readonly OtpChannelId[] = [
  'twilio',
  'sms019',
  'http-sms',
  'email',
  'dev',
];

function isChannelId(value: string): value is OtpChannelId {
  return value in ALL;
}

/** The configured preference order, honouring `OTP_CHANNELS` when it parses. */
function preferredOrder(): readonly OtpChannelId[] {
  const raw = process.env.OTP_CHANNELS;
  if (!raw) return DEFAULT_ORDER;

  const parsed = raw
    .split(',')
    .map((part) => part.trim())
    .filter(isChannelId);

  return parsed.length > 0 ? parsed : DEFAULT_ORDER;
}

/** Channels that could deliver right now, in preference order. */
export function availableChannels(): readonly OtpChannel[] {
  return preferredOrder()
    .map((id) => ALL[id])
    .filter((channel) => channel.isConfigured());
}

/** True when at least one channel can deliver. The routes 503 when false. */
export function hasConfiguredChannel(): boolean {
  return availableChannels().length > 0;
}

/**
 * The channel a send would use, without sending. Lets a caller (or a health
 * check) see what the environment resolves to.
 */
export function primaryChannel(): OtpChannel | null {
  return availableChannels()[0] ?? null;
}

/** Look an adapter up by the id stored alongside a code. */
export function channelById(id: OtpChannelId): OtpChannel | null {
  return ALL[id] ?? null;
}

/**
 * Raised when every configured channel refused the message.
 *
 * Carries each vendor's own reason, not just the channel names: when delivery
 * fails the route answers the user in Hebrew and this string is all the server
 * log has to explain why. "All OTP channels failed: twilio" is not a diagnosis;
 * "twilio: Twilio 400 (code 21608)" is.
 */
export class NoChannelDeliveredError extends Error {
  constructor(readonly failures: readonly { id: OtpChannelId; error: unknown }[]) {
    super(
      failures.length === 0
        ? 'No OTP delivery channel is configured'
        : `All OTP channels failed - ${failures
            .map(
              (f) =>
                `${f.id}: ${f.error instanceof Error ? f.error.message : String(f.error)}`
            )
            .join('; ')}`
    );
    this.name = 'NoChannelDeliveredError';
  }
}

/**
 * Deliver `code` to `target` over the first channel that accepts it.
 *
 * A channel that cannot reach this particular target (email channel, account
 * with no address) throws like any other failure and the walk continues.
 */
export async function deliverCode(
  target: DeliveryTarget,
  code: string
): Promise<DeliveryOutcome> {
  const failures: { id: OtpChannelId; error: unknown }[] = [];

  for (const channel of availableChannels()) {
    try {
      await channel.send(target, code);
      return {
        channelId: channel.id,
        kind: channel.kind,
        provesPhoneOwnership: channel.provesPhoneOwnership,
        sentTo: channel.describeTarget(target),
      };
    } catch (error) {
      console.error(`OTP channel ${channel.id} failed:`, error);
      failures.push({ id: channel.id, error });
    }
  }

  throw new NoChannelDeliveredError(failures);
}
