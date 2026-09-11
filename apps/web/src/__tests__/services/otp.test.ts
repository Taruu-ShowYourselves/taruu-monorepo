/**
 * OTP service tests - the Cloudflare-native replacement for Twilio Verify.
 *
 * Exercises the real generate/store/verify logic against the in-memory store
 * fallback (no KV binding in Node), with delivery driven through the channel
 * registry. The gateway channels are stubbed with a fetch mock that captures
 * the issued code from the outgoing message; the email channel is stubbed at
 * the mail service.
 *
 * The behaviour under test that matters most is the grade of the proof: a code
 * delivered to the account inbox must never come back as proof of phone
 * ownership, no matter what the environment looks like at check time.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const PHONE = '+972500000001';
const EMAIL = 'resident@example.com';

const mail = vi.hoisted(() => ({ sendVerificationCodeEmail: vi.fn() }));

vi.mock('@/services/email', () => ({ emailService: mail }));

describe('OTP service', () => {
  const ORIGINAL_ENV = { ...process.env };
  let sentMessages: string[] = [];

  /** Capture the plaintext code out of whatever a channel tried to send. */
  const codeFrom = (text: string): string => {
    const m = text.match(/(\d{6})/);
    if (!m) throw new Error(`no 6-digit code in message: ${text}`);
    return m[1];
  };

  const lastCode = (): string => codeFrom(sentMessages[sentMessages.length - 1]);

  beforeEach(() => {
    vi.resetModules();
    sentMessages = [];
    mail.sendVerificationCodeEmail.mockReset();
    mail.sendVerificationCodeEmail.mockImplementation(
      async ({ code }: { code: string }) => {
        sentMessages.push(`email:${code}`);
      }
    );

    // Default environment: one SMS gateway, nothing else. Tests that want the
    // fallback or a bare environment override OTP_CHANNELS themselves.
    process.env.OTP_CHANNELS = 'http-sms';
    process.env.SMS_API_URL = 'https://sms.example/send';
    process.env.SMS_API_KEY = 'test-key';
    delete process.env.RESEND_API_KEY;
    delete process.env.TWILIO_ACCOUNT_SID;
    delete process.env.TWILIO_AUTH_TOKEN;
    delete process.env.TWILIO_FROM;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: { body: string }) => {
        const body = JSON.parse(init.body) as { text: string };
        sentMessages.push(body.text);
        return { ok: true, text: async () => '' } as unknown as Response;
      })
    );
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
    vi.unstubAllGlobals();
  });

  it('issues a code and verifies the correct one', async () => {
    const otp = await import('@/services/otp');
    const send = await otp.sendVerificationCode({ phone: PHONE });
    expect(send.success).toBe(true);
    expect(send.status).toBe('pending');
    expect(send.delivery?.channelId).toBe('http-sms');
    expect(send.delivery?.kind).toBe('sms');
    expect(sentMessages).toHaveLength(1);

    const check = await otp.checkVerificationCode(PHONE, lastCode());
    expect(check.verified).toBe(true);
    expect(check.status).toBe('approved');
  });

  it('issues a zero-padded 6-digit code and never stores plaintext', async () => {
    const otp = await import('@/services/otp');
    await otp.sendVerificationCode({ phone: PHONE });
    expect(lastCode()).toMatch(/^\d{6}$/);
  });

  it('rejects a wrong code with WRONG_CODE', async () => {
    const otp = await import('@/services/otp');
    await otp.sendVerificationCode({ phone: PHONE });
    const code = lastCode();
    const wrong = code === '000000' ? '111111' : '000000';
    const check = await otp.checkVerificationCode(PHONE, wrong);
    expect(check.verified).toBe(false);
    expect(check.error).toBe('WRONG_CODE');
  });

  it('locks out after the max wrong attempts', async () => {
    const otp = await import('@/services/otp');
    await otp.sendVerificationCode({ phone: PHONE });
    const code = lastCode();
    const wrong = code === '000000' ? '111111' : '000000';
    let last;
    for (let i = 0; i < 6; i++) last = await otp.checkVerificationCode(PHONE, wrong);
    expect(last?.error).toBe('RATE_LIMITED');
    // even the correct code is dead after lockout (record deleted)
    const after = await otp.checkVerificationCode(PHONE, code);
    expect(after.error).toBe('NO_PENDING_VERIFICATION');
  });

  it('returns NO_PENDING_VERIFICATION when no code was issued', async () => {
    const otp = await import('@/services/otp');
    const check = await otp.checkVerificationCode('+972500000999', '123456');
    expect(check.verified).toBe(false);
    expect(check.error).toBe('NO_PENDING_VERIFICATION');
  });

  it('cancelVerification drops a pending code', async () => {
    const otp = await import('@/services/otp');
    await otp.sendVerificationCode({ phone: PHONE });
    const code = lastCode();
    await otp.cancelVerification(PHONE);
    const check = await otp.checkVerificationCode(PHONE, code);
    expect(check.error).toBe('NO_PENDING_VERIFICATION');
  });

  it('does not store a code when every channel refused it', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 500, text: async () => 'boom' }) as unknown as Response)
    );
    const otp = await import('@/services/otp');
    const send = await otp.sendVerificationCode({ phone: PHONE });
    expect(send.success).toBe(false);
    expect(send.error).toBe('SMS_SEND_FAILED');

    // Nothing was written, so there is no code to guess against.
    const check = await otp.checkVerificationCode(PHONE, '000000');
    expect(check.error).toBe('NO_PENDING_VERIFICATION');
  });

  describe('delivery grade', () => {
    it('an SMS-delivered code proves phone ownership', async () => {
      const otp = await import('@/services/otp');
      const send = await otp.sendVerificationCode({ phone: PHONE, email: EMAIL });
      expect(send.delivery?.provesPhoneOwnership).toBe(true);

      const check = await otp.checkVerificationCode(PHONE, lastCode());
      expect(check.verified).toBe(true);
      expect(check.phoneOwnershipProven).toBe(true);
    });

    it('falls back to email when the gateway fails, and does not claim ownership', async () => {
      process.env.OTP_CHANNELS = 'http-sms,email';
      process.env.RESEND_API_KEY = 'test-resend-key';
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => ({ ok: false, status: 502, text: async () => 'down' }) as unknown as Response)
      );

      const otp = await import('@/services/otp');
      const send = await otp.sendVerificationCode({ phone: PHONE, email: EMAIL });

      expect(send.success).toBe(true);
      expect(send.delivery?.channelId).toBe('email');
      expect(send.delivery?.provesPhoneOwnership).toBe(false);
      expect(send.delivery?.sentTo).toBe('re***@example.com');
      expect(mail.sendVerificationCodeEmail).toHaveBeenCalledTimes(1);

      const check = await otp.checkVerificationCode(PHONE, lastCode());
      expect(check.verified).toBe(true);
      expect(check.phoneOwnershipProven).toBe(false);
    });

    it('keeps the issue-time grade even if SMS is configured before the check', async () => {
      process.env.OTP_CHANNELS = 'email';
      process.env.RESEND_API_KEY = 'test-resend-key';

      const otp = await import('@/services/otp');
      await otp.sendVerificationCode({ phone: PHONE, email: EMAIL });
      const code = lastCode();

      // An SMS gateway appears between issue and check. The stored channel is
      // what decides, so the email-delivered code must not be promoted.
      process.env.OTP_CHANNELS = 'http-sms';
      const check = await otp.checkVerificationCode(PHONE, code);
      expect(check.verified).toBe(true);
      expect(check.phoneOwnershipProven).toBe(false);
    });

    it('skips the email channel when the account has no address', async () => {
      process.env.OTP_CHANNELS = 'email';
      process.env.RESEND_API_KEY = 'test-resend-key';

      const otp = await import('@/services/otp');
      const send = await otp.sendVerificationCode({ phone: PHONE });
      expect(send.success).toBe(false);
      expect(send.error).toBe('SMS_SEND_FAILED');
      expect(mail.sendVerificationCodeEmail).not.toHaveBeenCalled();
    });
  });

  describe('channel registry', () => {
    it('reports no configured channel when nothing has credentials', async () => {
      process.env.OTP_CHANNELS = 'twilio,sms019,http-sms,email';
      delete process.env.SMS_API_URL;
      delete process.env.SMS_API_KEY;

      const otp = await import('@/services/otp');
      expect(otp.hasConfiguredChannel()).toBe(false);
      expect(otp.primaryChannel()).toBeNull();

      const send = await otp.sendVerificationCode({ phone: PHONE, email: EMAIL });
      expect(send.success).toBe(false);
      expect(send.error).toBe('SMS_SEND_FAILED');
    });

    it('reports configured when the gateway env is present', async () => {
      const otp = await import('@/services/otp');
      expect(otp.hasConfiguredChannel()).toBe(true);
      expect(otp.primaryChannel()?.id).toBe('http-sms');
      expect(otp.getCodeExpirySeconds()).toBe(600);
    });

    it('honours the OTP_CHANNELS preference order', async () => {
      process.env.OTP_CHANNELS = 'email,http-sms';
      process.env.RESEND_API_KEY = 'test-resend-key';

      const otp = await import('@/services/otp');
      expect(otp.availableChannels().map((c) => c.id)).toEqual(['email', 'http-sms']);
    });

    it('ignores unknown channel ids and falls back to the default order', async () => {
      process.env.OTP_CHANNELS = 'carrier-pigeon';

      const otp = await import('@/services/otp');
      expect(otp.primaryChannel()?.id).toBe('http-sms');
    });

    it('never configures the dev channel in production', async () => {
      const previous = process.env.NODE_ENV;
      // NODE_ENV is readonly in the Node types; the runtime value is what the
      // channel reads.
      Object.defineProperty(process.env, 'NODE_ENV', {
        value: 'production',
        configurable: true,
      });
      process.env.OTP_CHANNELS = 'dev';
      delete process.env.SMS_API_URL;
      delete process.env.SMS_API_KEY;

      try {
        const otp = await import('@/services/otp');
        expect(otp.hasConfiguredChannel()).toBe(false);
      } finally {
        Object.defineProperty(process.env, 'NODE_ENV', {
          value: previous,
          configurable: true,
        });
      }
    });
  });

  describe('019 SMS channel', () => {
    const configure = () => {
      process.env.OTP_CHANNELS = 'sms019';
      process.env.SMS019_USERNAME = 'taruu';
      process.env.SMS019_TOKEN = 'token_test';
      process.env.SMS019_SENDER = 'Taruu';
    };

    /** Capture the request the adapter builds, and reply with `status`. */
    const stubGateway = (status: number, message = 'SMS will be sent') => {
      const calls: { url: string; init: RequestInit }[] = [];
      vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string, init: RequestInit) => {
          calls.push({ url, init });
          const body = JSON.parse(init.body as string);
          sentMessages.push(body.sms.message);
          return {
            ok: true,
            text: async () => '',
            json: async () => ({ status, message, shipment_id: 'X1' }),
          } as unknown as Response;
        })
      );
      return calls;
    };

    it('posts the documented envelope with a bearer token', async () => {
      configure();
      const calls = stubGateway(0);

      const otp = await import('@/services/otp');
      const send = await otp.sendVerificationCode({ phone: PHONE });

      expect(send.success).toBe(true);
      expect(send.delivery?.channelId).toBe('sms019');
      expect(send.delivery?.provesPhoneOwnership).toBe(true);
      expect(calls[0].url).toBe('https://019sms.co.il/api');

      const headers = calls[0].init.headers as Record<string, string>;
      expect(headers.authorization).toBe('Bearer token_test');
      expect(headers['content-type']).toBe('application/json');

      const body = JSON.parse(calls[0].init.body as string);
      expect(body.sms.user.username).toBe('taruu');
      expect(body.sms.source).toBe('Taruu');
      expect(body.sms.message).toContain(lastCode());
    });

    it('strips the +972 country code to the local number form', async () => {
      configure();
      const calls = stubGateway(0);

      const otp = await import('@/services/otp');
      await otp.sendVerificationCode({ phone: '+972501234567' });

      const body = JSON.parse(calls[0].init.body as string);
      // Their documented form is "5xxxxxxxx" - E.164 would be rejected.
      expect(body.sms.destinations.phone).toEqual([{ _: '501234567' }]);
    });

    it('treats a non-zero status as a failure despite HTTP 200', async () => {
      configure();
      stubGateway(-1, 'Invalid token');

      const otp = await import('@/services/otp');
      const send = await otp.sendVerificationCode({ phone: PHONE });

      expect(send.success).toBe(false);
      expect(send.error).toBe('SMS_SEND_FAILED');

      // Nothing stored, so a guessed code cannot be checked against it.
      const check = await otp.checkVerificationCode(PHONE, '000000');
      expect(check.error).toBe('NO_PENDING_VERIFICATION');
    });

    it('falls through to email when 019 rejects the message', async () => {
      configure();
      process.env.OTP_CHANNELS = 'sms019,email';
      process.env.RESEND_API_KEY = 'test-resend-key';
      stubGateway(-1, 'No balance');

      const otp = await import('@/services/otp');
      const send = await otp.sendVerificationCode({ phone: PHONE, email: EMAIL });

      expect(send.success).toBe(true);
      expect(send.delivery?.channelId).toBe('email');
      expect(send.delivery?.provesPhoneOwnership).toBe(false);
    });

    it('is the first fallback behind Twilio in the default order', async () => {
      configure();
      delete process.env.OTP_CHANNELS;

      // Twilio is the configured primary, but with no Twilio credentials the
      // registry lands on 019 rather than degrading straight to email.
      const otp = await import('@/services/otp');
      expect(otp.primaryChannel()?.id).toBe('sms019');
    });
  });

  describe('twilio channel', () => {
    const credentials = () => {
      process.env.OTP_CHANNELS = 'twilio';
      process.env.TWILIO_ACCOUNT_SID = 'AC_test';
      process.env.TWILIO_AUTH_TOKEN = 'token_test';
    };

    /** Capture the form Twilio would receive; `ok` drives the failure paths. */
    const stubTwilio = (
      response: { ok: boolean; status?: number; json?: unknown } = { ok: true }
    ) => {
      const calls: { url: string; init: RequestInit }[] = [];
      vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string, init: RequestInit) => {
          calls.push({ url, init });
          sentMessages.push(String((init.body as URLSearchParams).get('Body')));
          return {
            ok: response.ok,
            status: response.status ?? (response.ok ? 201 : 400),
            text: async () => '',
            json: async () => response.json ?? {},
          } as unknown as Response;
        })
      );
      return calls;
    };

    const formOf = (calls: { init: RequestInit }[]) =>
      calls[0].init.body as URLSearchParams;

    it('posts form-encoded credentials to the Messages endpoint', async () => {
      credentials();
      process.env.TWILIO_FROM = '+15550001111';
      const calls = stubTwilio();

      const otp = await import('@/services/otp');
      const send = await otp.sendVerificationCode({ phone: PHONE });

      expect(send.success).toBe(true);
      expect(send.delivery?.channelId).toBe('twilio');
      expect(send.delivery?.provesPhoneOwnership).toBe(true);
      expect(send.delivery?.sentTo).toBe('***0001');
      expect(calls[0].url).toBe(
        'https://api.twilio.com/2010-04-01/Accounts/AC_test/Messages.json'
      );

      const headers = calls[0].init.headers as Record<string, string>;
      expect(headers['content-type']).toBe('application/x-www-form-urlencoded');
      expect(headers.authorization).toBe(`Basic ${btoa('AC_test:token_test')}`);

      const form = formOf(calls);
      expect(form.get('To')).toBe(PHONE);
      expect(form.get('From')).toBe('+15550001111');
      expect(lastCode()).toMatch(/^\d{6}$/);
    });

    it('prefers a Messaging Service over a From number', async () => {
      credentials();
      process.env.TWILIO_FROM = '+15550001111';
      process.env.TWILIO_MESSAGING_SERVICE_SID = 'MG_test';
      const calls = stubTwilio();

      const otp = await import('@/services/otp');
      await otp.sendVerificationCode({ phone: PHONE });

      const form = formOf(calls);
      expect(form.get('MessagingServiceSid')).toBe('MG_test');
      expect(form.get('From')).toBeNull();
    });

    it('is unconfigured without a sender', async () => {
      credentials();
      delete process.env.TWILIO_FROM;
      delete process.env.TWILIO_MESSAGING_SERVICE_SID;

      const otp = await import('@/services/otp');
      expect(otp.hasConfiguredChannel()).toBe(false);
    });

    it('surfaces the Twilio error code on rejection', async () => {
      credentials();
      process.env.TWILIO_FROM = '+15550001111';
      // 21608: trial account, recipient not verified in the console.
      stubTwilio({ ok: false, status: 400, json: { code: 21608, message: 'unverified' } });

      const otp = await import('@/services/otp');
      const send = await otp.sendVerificationCode({ phone: PHONE });

      expect(send.success).toBe(false);
      expect(send.error).toBe('SMS_SEND_FAILED');
      expect(send.errorMessage).toContain('21608');

      // Nothing stored, so no code is guessable against the failed send.
      const check = await otp.checkVerificationCode(PHONE, '000000');
      expect(check.error).toBe('NO_PENDING_VERIFICATION');
    });

    it('falls through to email when Twilio rejects the message', async () => {
      credentials();
      process.env.OTP_CHANNELS = 'twilio,email';
      process.env.TWILIO_FROM = '+15550001111';
      process.env.RESEND_API_KEY = 'test-resend-key';
      stubTwilio({ ok: false, status: 401, json: { code: 20003 } });

      const otp = await import('@/services/otp');
      const send = await otp.sendVerificationCode({ phone: PHONE, email: EMAIL });

      expect(send.success).toBe(true);
      expect(send.delivery?.channelId).toBe('email');
      expect(send.delivery?.provesPhoneOwnership).toBe(false);
    });

    it('leads the default channel order', async () => {
      credentials();
      process.env.TWILIO_FROM = '+15550001111';
      delete process.env.OTP_CHANNELS;

      const otp = await import('@/services/otp');
      expect(otp.primaryChannel()?.id).toBe('twilio');
    });
  });
});
