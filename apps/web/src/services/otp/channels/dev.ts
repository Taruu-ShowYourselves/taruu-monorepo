/**
 * Development channel - prints the code to the server log.
 *
 * The last resort in the registry, and hard-refuses to configure itself in
 * production: an OTP that is written to a log is not an OTP. Its existence is
 * what lets the client-side "503 means just let them through" bypass be deleted
 * outright - local work has a real code to type, so nothing has to be faked.
 */

import {
  maskPhone,
  otpMessageText,
  type DeliveryTarget,
  type OtpChannel,
} from './types';

export const devChannel: OtpChannel = {
  id: 'dev',
  kind: 'dev',
  provesPhoneOwnership: false,

  isConfigured() {
    return process.env.NODE_ENV !== 'production';
  },

  async send(target, code) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('The dev OTP channel must never run in production');
    }
    console.warn(`[otp:dev] ${target.phone} -> ${otpMessageText(code)}`);
  },

  describeTarget(target: DeliveryTarget) {
    return maskPhone(target.phone);
  },
};
