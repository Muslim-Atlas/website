import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const { mockSendWaitlistEmail, mockToastSuccess, mockToastError } = vi.hoisted(() => ({
  mockSendWaitlistEmail: vi.fn(),
  mockToastSuccess: vi.fn(),
  mockToastError: vi.fn(),
}));

vi.mock('@/app/actions/sendWaitlistEmail', () => ({
  sendWaitlistEmail: mockSendWaitlistEmail,
}));

vi.mock('sonner', () => ({
  toast: {
    success: mockToastSuccess,
    error: mockToastError,
  },
}));

import { WaitlistForm } from '@/components/WaitlistForm';

describe('WaitlistForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('disables submit button until a valid email is entered (default variant)', async () => {
    const user = userEvent.setup();
    render(<WaitlistForm />);

    const input = screen.getByPlaceholderText('Enter your email address');
    const button = screen.getByRole('button', { name: 'Join Waitlist' });

    expect(button).toBeDisabled();

    await user.type(input, 'invalid-email');
    expect(button).toBeDisabled();

    await user.clear(input);
    await user.type(input, 'valid@example.com');
    expect(button).toBeEnabled();
  });

  it('shows loading spinner and disabled controls while pending, then renders success state and toast', async () => {
    const user = userEvent.setup();
    let resolveAction!: (value: { success: boolean }) => void;
    mockSendWaitlistEmail.mockReturnValue(
      new Promise((resolve) => {
        resolveAction = resolve;
      })
    );

    render(<WaitlistForm />);

    const input = screen.getByPlaceholderText('Enter your email address');
    const button = screen.getByRole('button', { name: 'Join Waitlist' });

    await user.type(input, '  believer@example.com  ');
    await user.click(button);

    await waitFor(() => {
      expect(screen.getByText('Adding...')).toBeInTheDocument();
      expect(input).toBeDisabled();
      expect(button).toBeDisabled();
    });

    const submittedFormData = mockSendWaitlistEmail.mock.calls[0][0] as FormData;
    expect(submittedFormData.get('email')).toBe('believer@example.com');

    resolveAction({ success: true });

    await waitFor(() => {
      expect(screen.getByText('Added to waitlist. JazakAllah khair.')).toBeInTheDocument();
    });
    expect(mockToastSuccess).toHaveBeenCalledWith('Successfully registered!', {
      description: 'We will email you update milestones for Muslim Atlas.',
    });
  });

  it('supports compact variant with Submitting... loading state and error toast', async () => {
    const user = userEvent.setup();
    let resolveAction!: (value: { error: string }) => void;
    mockSendWaitlistEmail.mockReturnValue(
      new Promise((resolve) => {
        resolveAction = resolve;
      })
    );

    render(<WaitlistForm compact />);

    const input = screen.getByPlaceholderText('email@example.com');
    const button = screen.getByRole('button', { name: 'Notify Me' });

    await user.type(input, 'compact@example.com');
    await user.click(button);

    await waitFor(() => {
      expect(screen.getByText('Submitting...')).toBeInTheDocument();
      expect(input).toBeDisabled();
      expect(button).toBeDisabled();
    });

    resolveAction({ error: 'Resend service unavailable' });

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith('Resend service unavailable');
    });
    expect(screen.getByRole('button', { name: 'Notify Me' })).toBeEnabled();
  });

  it('falls back to default error toast when server action omits error message', async () => {
    const user = userEvent.setup();
    mockSendWaitlistEmail.mockResolvedValue({});

    render(<WaitlistForm />);

    await user.type(screen.getByPlaceholderText('Enter your email address'), 'fallback@example.com');
    await user.click(screen.getByRole('button', { name: 'Join Waitlist' }));

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith('Unable to submit email. Please retry.');
    });
  });
});
