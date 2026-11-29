import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';

const { mockContactsRemove, mockEmailsSend } = vi.hoisted(() => ({
  mockContactsRemove: vi.fn(),
  mockEmailsSend: vi.fn(),
}));

vi.mock('resend', () => {
  class MockResend {
    contacts = { remove: mockContactsRemove };
    emails = { send: mockEmailsSend };
  }
  return { Resend: MockResend };
});

import { unsubscribeWaitlist } from '@/app/actions/unsubscribeWaitlist';

describe('unsubscribeWaitlist', () => {
  let tmpDir: string;

  beforeEach(() => {
    vi.clearAllMocks();
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ma-unsub-test-'));
    vi.spyOn(process, 'cwd').mockReturnValue(tmpDir);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('rejects empty or invalid email addresses', async () => {
    expect(await unsubscribeWaitlist('')).toEqual({
      error: 'Please enter a valid email address.',
    });
    expect(await unsubscribeWaitlist('not-valid')).toEqual({
      error: 'Please enter a valid email address.',
    });
    expect(mockContactsRemove).not.toHaveBeenCalled();
    expect(mockEmailsSend).not.toHaveBeenCalled();
  });

  it('removes contact from Resend, persists normalized email to archive, and notifies owner', async () => {
    mockContactsRemove.mockResolvedValue({ data: { deleted: true }, error: null });
    mockEmailsSend.mockResolvedValue({ data: { id: 'unsub-1' }, error: null });

    const result = await unsubscribeWaitlist('  User@Example.COM  ');

    expect(result).toEqual({ success: true });
    expect(mockContactsRemove).toHaveBeenCalledWith({
      email: 'user@example.com',
      audienceId: expect.any(String),
    });

    const unsubPath = path.join(tmpDir, 'data', 'unsubscribed.json');
    expect(fs.existsSync(unsubPath)).toBe(true);
    expect(JSON.parse(fs.readFileSync(unsubPath, 'utf8'))).toEqual(['user@example.com']);

    expect(mockEmailsSend).toHaveBeenCalledWith(
      expect.objectContaining({
        from: 'Muslim Atlas <noreply@notifications.yqwebstudio.com>',
        subject: 'Waitlist Unsubscribe: user@example.com',
        html: expect.stringContaining('user@example.com'),
      })
    );
  });

  it('deduplicates already-unsubscribed email and recovers from corrupt JSON archive', async () => {
    mockContactsRemove.mockResolvedValue({ data: { deleted: true }, error: null });
    mockEmailsSend.mockResolvedValue({ data: { id: 'unsub-2' }, error: null });

    const dataDir = path.join(tmpDir, 'data');
    fs.mkdirSync(dataDir, { recursive: true });
    const unsubPath = path.join(dataDir, 'unsubscribed.json');
    fs.writeFileSync(unsubPath, '{corrupt json', 'utf8');

    await unsubscribeWaitlist('repeat@example.com');
    await unsubscribeWaitlist('REPEAT@example.com');

    expect(JSON.parse(fs.readFileSync(unsubPath, 'utf8'))).toEqual(['repeat@example.com']);
  });

  it('continues gracefully when Resend contact removal or notification email fails', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    mockContactsRemove.mockRejectedValue(new Error('Contact not found'));
    mockEmailsSend.mockRejectedValue(new Error('Transient SMTP error'));

    const result = await unsubscribeWaitlist('graceful@example.com');

    expect(result).toEqual({ success: true });
    expect(warnSpy).toHaveBeenCalled();
  });

  it('returns error when archive persistence throws unexpectedly', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockContactsRemove.mockResolvedValue({ data: { deleted: true }, error: null });
    vi.spyOn(fs, 'writeFileSync').mockImplementation(() => {
      throw new Error('Disk full');
    });

    const result = await unsubscribeWaitlist('diskfail@example.com');

    expect(result).toEqual({
      error: 'Failed to process unsubscribe request. Please try again later.',
    });
    expect(errorSpy).toHaveBeenCalled();
  });
});
