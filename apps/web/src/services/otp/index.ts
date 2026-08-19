/**
 * Phone OTP - public surface.
 *
 * Routes import from here and nowhere deeper, so the channel registry and the
 * KV store stay swappable behind one contract.
 */

export {
  sendVerificationCode,
  checkVerificationCode,
  cancelVerification,
  type SendVerificationResult,
  type CheckVerificationResult,
  type VerificationStatus,
} from './otp';

export { getCodeExpirySeconds } from './expiry';

export {
  hasConfiguredChannel,
  primaryChannel,
  availableChannels,
} from './channels/registry';

export type {
  DeliveryOutcome,
  DeliveryTarget,
  OtpChannelId,
  OtpChannelKind,
} from './channels/types';
