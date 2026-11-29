import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { mockContactsCreate, mockEmailsSend } = vi.hoisted(() => ({
  mockContactsCreate: vi.fn(),
  mockEmailsSend: vi.fn(),
}));

vi.mock('resend', () => {
  class MockResend {
    contacts = { create: mockContactsCreate };
    emails = { send: mockEmailsSend };
  }
  return { Resend: MockResend };
});

import { sendWaitlistEmail } from '@/app/actions/sendWaitlistEmail';

describe('sendWaitlistEmail', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...originalEnv };
    delete process.env.WAITLIST_EMAIL_TO;
    delete process.env.RESEND_AUDIENCE_ID;
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.restoreAllMocks();
  });

  it('rejects empty or missing email input', async () => {
    const formData = new FormData();
    const result = await sendWaitlistEmail(formData);

    expect(result).toEqual({ error: 'Please enter a valid email address.' });
    expect(mockContactsCreate).not.toHaveBeenCalled();
    expect(mockEmailsSend).not.toHaveBeenCalled();
  });

  it('rejects invalid email without @ symbol', async () => {
    const formData = new FormData();
    formData.set('email', 'invalid-email-address');
    const result = await sendWaitlistEmail(formData);

    expect(result).toEqual({ error: 'Please enter a valid email address.' });
    expect(mockContactsCreate).not.toHaveBeenCalled();
    expect(mockEmailsSend).not.toHaveBeenCalled();
  });

  it('adds contact to Resend audience and sends owner + subscriber emails on valid input', async () => {
    process.env.WAITLIST_EMAIL_TO = 'owner@muslimatlas.app';
    process.env.RESEND_AUDIENCE_ID = 'aud-test-123';

    mockContactsCreate.mockResolvedValue({ data: { id: 'contact-1' }, error: null });
    mockEmailsSend.mockResolvedValue({ data: { id: 'email-1' }, error: null });

    const formData = new FormData();
    formData.set('email', '  user@example.com  ');

    const result = await sendWaitlistEmail(formData);

    expect(result).toEqual({ success: true });
    expect(mockContactsCreate).toHaveBeenCalledWith({
      email: 'user@example.com',
      unsubscribed: false,
      audienceId: 'aud-test-123',
    });

    expect(mockEmailsSend).toHaveBeenCalledTimes(2);
    expect(mockEmailsSend).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        from: 'Muslim Atlas <noreply@notifications.yqwebstudio.com>',
        to: 'owner@muslimatlas.app',
        subject: 'New Waitlist Sign-up: user@example.com',
        html: expect.stringContaining('user@example.com'),
      })
    );
    expect(mockEmailsSend).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        from: 'Muslim Atlas <noreply@notifications.yqwebstudio.com>',
        to: 'user@example.com',
        subject: "You're on the Muslim Atlas waitlist 🕌",
        html: expect.stringContaining(
          `https://muslimatlas.app/unsubscribe?email=${encodeURIComponent('user@example.com')}`
        ),
      })
    );
  });

  it('escapes HTML special characters in email payload', async () => {
    mockContactsCreate.mockResolvedValue({ data: { id: 'contact-2' }, error: null });
    mockEmailsSend.mockResolvedValue({ data: { id: 'email-2' }, error: null });

    const formData = new FormData();
    formData.set('email', '<script>"test\'&@example.com');

    const result = await sendWaitlistEmail(formData);

    expect(result).toEqual({ success: true });
    expect(mockEmailsSend).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        to: 'hello@muslimatlas.app',
        subject: 'New Waitlist Sign-up: &lt;script&gt;&quot;test&#039;&amp;@example.com',
      })
    );
  });

  it('continues sending emails even if Resend audience contact creation throws', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    mockContactsCreate.mockRejectedValue(new Error('Audience quota exceeded'));
    mockEmailsSend.mockResolvedValue({ data: { id: 'email-3' }, error: null });

    const formData = new FormData();
    formData.set('email', 'resilient@example.com');

    const result = await sendWaitlistEmail(formData);

    expect(result).toEqual({ success: true });
    expect(warnSpy).toHaveBeenCalledWith(
      'Could not record contact to Resend audience:',
      expect.any(Error)
    );
    expect(mockEmailsSend).toHaveBeenCalledTimes(2);
  });

  it('returns error when owner notification email fails via Resend error response', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockContactsCreate.mockResolvedValue({ data: { id: 'contact-4' }, error: null });
    mockEmailsSend.mockResolvedValueOnce({
      data: null,
      error: { message: 'Domain not verified' },
    });

    const formData = new FormData();
    formData.set('email', 'user@example.com');

    const result = await sendWaitlistEmail(formData);

    expect(result).toEqual({ error: 'Domain not verified' });
    expect(errorSpy).toHaveBeenCalled();
    expect(mockEmailsSend).toHaveBeenCalledTimes(1);
  });

  it('handles unexpected thrown errors gracefully', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockContactsCreate.mockResolvedValue({ data: { id: 'contact-5' }, error: null });
    mockEmailsSend.mockRejectedValue(new Error('Network down'));

    const formData = new FormData();
    formData.set('email', 'user@example.com');

    const result = await sendWaitlistEmail(formData);

    expect(result).toEqual({ error: 'Failed to join waitlist. Please try again later.' });
    expect(errorSpy).toHaveBeenCalled();
  });
});
