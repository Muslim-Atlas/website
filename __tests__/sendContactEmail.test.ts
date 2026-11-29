import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { mockEmailsSend } = vi.hoisted(() => ({
  mockEmailsSend: vi.fn(),
}));

vi.mock('resend', () => {
  class MockResend {
    emails = { send: mockEmailsSend };
  }
  return { Resend: MockResend };
});

import { sendContactEmail } from '@/app/actions/sendContactEmail';

describe('sendContactEmail', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...originalEnv };
    delete process.env.WAITLIST_EMAIL_TO;
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.restoreAllMocks();
  });

  it('rejects missing or whitespace-only name', async () => {
    const formData = new FormData();
    formData.set('name', '   ');
    formData.set('email', 'user@example.com');
    formData.set('message', 'Hello!');

    const result = await sendContactEmail(formData);

    expect(result).toEqual({ error: 'Please enter your name.' });
    expect(mockEmailsSend).not.toHaveBeenCalled();
  });

  it('rejects invalid email address', async () => {
    const formData = new FormData();
    formData.set('name', 'Amina');
    formData.set('email', 'not-an-email');
    formData.set('message', 'Hello!');

    const result = await sendContactEmail(formData);

    expect(result).toEqual({ error: 'Please enter a valid email address.' });
    expect(mockEmailsSend).not.toHaveBeenCalled();
  });

  it('rejects empty or whitespace-only message', async () => {
    const formData = new FormData();
    formData.set('name', 'Amina');
    formData.set('email', 'amina@example.com');
    formData.set('message', '   ');

    const result = await sendContactEmail(formData);

    expect(result).toEqual({ error: 'Please write a message.' });
    expect(mockEmailsSend).not.toHaveBeenCalled();
  });

  it('sends escaped contact email payload via Resend and returns success', async () => {
    process.env.WAITLIST_EMAIL_TO = 'support@muslimatlas.app';
    mockEmailsSend.mockResolvedValue({ data: { id: 'msg-1' }, error: null });

    const formData = new FormData();
    formData.set('name', '  Amina & <Omar>  ');
    formData.set('email', '  amina@example.com  ');
    formData.set('message', '  "Great app!" <script>alert(1)</script>  ');

    const result = await sendContactEmail(formData);

    expect(result).toEqual({ success: true });
    expect(mockEmailsSend).toHaveBeenCalledWith({
      from: 'Muslim Atlas Contact <noreply@notifications.yqwebstudio.com>',
      to: 'support@muslimatlas.app',
      subject: 'New Contact Form Submission from Amina &amp; &lt;Omar&gt;',
      html: expect.stringContaining('&quot;Great app!&quot; &lt;script&gt;alert(1)&lt;/script&gt;'),
    });
  });

  it('falls back to default email recipient and surfaces Resend API errors', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockEmailsSend.mockResolvedValue({
      data: null,
      error: { message: 'Rate limit reached' },
    });

    const formData = new FormData();
    formData.set('name', 'Tariq');
    formData.set('email', 'tariq@example.com');
    formData.set('message', 'Feature request');

    const result = await sendContactEmail(formData);

    expect(result).toEqual({ error: 'Rate limit reached' });
    expect(mockEmailsSend).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'hello@muslimatlas.app' })
    );
    expect(errorSpy).toHaveBeenCalled();
  });

  it('handles unexpected thrown exceptions gracefully', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockEmailsSend.mockRejectedValue(new Error('Socket timeout'));

    const formData = new FormData();
    formData.set('name', 'Tariq');
    formData.set('email', 'tariq@example.com');
    formData.set('message', 'Feature request');

    const result = await sendContactEmail(formData);

    expect(result).toEqual({ error: 'Failed to send message. Please try again later.' });
    expect(errorSpy).toHaveBeenCalled();
  });
});
