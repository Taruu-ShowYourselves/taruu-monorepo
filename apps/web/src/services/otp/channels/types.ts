/**
 * OTP delivery channels - the transport contract.
 *
 * The OTP lifecycle (generate, hash, store, verify) is owned in-app by
 * `../otp.ts`; a channel is only the delivery leg. Splitting them lets the
 * product ship the identity step before an SMS provider exists, without
 * pretending a code was delivered when it was not.
 *
 * The distinction that matters is {@link OtpChannel.provesPhoneOwnership}. A
 * code read out of an SMS proves control of the number; a code read out of the
 * account's inbox proves only what Google sign-in already proved. Both are
 * honest ways to gate a funnel step - only the first may set
 * `users.phone_verified`.
 */

/** Concrete adapters, one per provider. */
export type OtpChannelId = 'sms019' | 'twilio' | 'http-sms' | 'email' | 'dev';

/** What the recipient experiences, independent of which vendor delivered it. */
export type OtpChannelKind = 'sms' | 'whatsapp' | 'email' | 'dev';

/** Everything a channel may need to reach the user. */
export interface DeliveryTarget {
  /** E.164, already normalised by the route. */
  readonly phone: string;
  /** Account email - the only address we may fall back to. */
  readonly email?: string | null;
}

export interface OtpChannel {
  readonly id: OtpChannelId;
  readonly kind: OtpChannelKind;
  /**
   * True when receiving the code evidences control of {@link DeliveryTarget.phone}.
   * False for channels that reach the person by some other route.
   */
  readonly provesPhoneOwnership: boolean;
  /** Credentials present and usable in this environment. */
  isConfigured(): boolean;
  /** Deliver, or throw. Throwing lets the registry fall through to the next. */
  send(target: DeliveryTarget, code: string): Promise<void>;
  /** Masked hint the UI prints ("s***@gmail.com", "***4567"). Never the full value. */
  describeTarget(target: DeliveryTarget): string;
}

/** What was actually used, carried back to the routes and stored with the code. */
export interface DeliveryOutcome {
  readonly channelId: OtpChannelId;
  readonly kind: OtpChannelKind;
  readonly provesPhoneOwnership: boolean;
  /** Masked destination, safe to render. */
  readonly sentTo: string;
}

/** `+972501234567` -> `***4567`. */
export function maskPhone(phone: string): string {
  return `***${phone.slice(-4)}`;
}

/** `sahar@gmail.com` -> `sa***@gmail.com`. */
export function maskEmail(email: string): string {
  const [local = '', domain = ''] = email.split('@');
  const head = local.slice(0, 2);
  return `${head}***@${domain}`;
}

/** The Hebrew body of the message, shared by every channel. */
export function otpMessageText(code: string): string {
  return `קוד האימות שלך לתַּרְאוּ: ${code}`;
}
