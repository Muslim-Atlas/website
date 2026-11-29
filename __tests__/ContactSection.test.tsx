import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';

const { mockSendContactEmail, mockToastSuccess, mockToastError } = vi.hoisted(() => ({
  mockSendContactEmail: vi.fn(),
  mockToastSuccess: vi.fn(),
  mockToastError: vi.fn(),
}));

vi.mock('@/app/actions/sendContactEmail', () => ({
  sendContactEmail: mockSendContactEmail,
}));

vi.mock('sonner', () => ({
  toast: {
    success: mockToastSuccess,
    error: mockToastError,
  },
}));

vi.mock('framer-motion', () => ({
  motion: {
    div: ({
      children,
      ...props
    }: React.HTMLAttributes<HTMLDivElement> & {
      initial?: unknown;
      animate?: unknown;
      whileInView?: unknown;
      viewport?: unknown;
      transition?: unknown;
    }) => {
      const { initial: _i, animate: _a, whileInView: _w, viewport: _v, transition: _t, ...rest } = props;
      return <div {...rest}>{children}</div>;
    },
  },
}));

import { ContactSection } from '@/components/ContactSection';

describe('ContactSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows error toast and skips submission when fields are blank or whitespace-only', () => {
    render(<ContactSection />);

    const form = screen.getByRole('button', { name: /send message/i }).closest('form');
    expect(form).not.toBeNull();

    fireEvent.submit(form!);

    expect(mockToastError).toHaveBeenCalledWith('Please fill in all fields.');
    expect(mockSendContactEmail).not.toHaveBeenCalled();
  });

  it('shows loading spinner and disabled fields while sending, then displays confirmation and allows reset', async () => {
    const user = userEvent.setup();
    let resolveAction!: (value: { success: boolean }) => void;
    mockSendContactEmail.mockReturnValue(
      new Promise((resolve) => {
        resolveAction = resolve;
      })
    );

    render(<ContactSection />);

    const nameInput = screen.getByLabelText('Name');
    const emailInput = screen.getByLabelText('Email Address');
    const messageInput = screen.getByLabelText('Message');
    const submitBtn = screen.getByRole('button', { name: /send message/i });

    await user.type(nameInput, '  Yusuf  ');
    await user.type(emailInput, '  yusuf@example.com  ');
    await user.type(messageInput, '  Assalamu alaikum!  ');
    await user.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText('Sending...')).toBeInTheDocument();
      expect(nameInput).toBeDisabled();
      expect(emailInput).toBeDisabled();
      expect(messageInput).toBeDisabled();
      expect(submitBtn).toBeDisabled();
    });

    const submittedFormData = mockSendContactEmail.mock.calls[0][0] as FormData;
    expect(submittedFormData.get('name')).toBe('Yusuf');
    expect(submittedFormData.get('email')).toBe('yusuf@example.com');
    expect(submittedFormData.get('message')).toBe('Assalamu alaikum!');

    resolveAction({ success: true });

    await waitFor(() => {
      expect(screen.getByText('Message Received!')).toBeInTheDocument();
    });
    expect(mockToastSuccess).toHaveBeenCalledWith('Message sent successfully!', {
      description: 'JazakAllah khair. We will review your message shortly.',
    });

    await user.click(screen.getByRole('button', { name: 'Send another message' }));
    expect(screen.getByLabelText('Name')).toHaveValue('');
    expect(screen.getByLabelText('Email Address')).toHaveValue('');
    expect(screen.getByLabelText('Message')).toHaveValue('');
  });

  it('shows error toast on server action error response and fallback message when empty', async () => {
    const user = userEvent.setup();
    mockSendContactEmail.mockResolvedValueOnce({ error: 'SMTP rejected payload' });

    render(<ContactSection />);

    await user.type(screen.getByLabelText('Name'), 'Bilal');
    await user.type(screen.getByLabelText('Email Address'), 'bilal@example.com');
    await user.type(screen.getByLabelText('Message'), 'Hello team');
    await user.click(screen.getByRole('button', { name: /send message/i }));

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith('SMTP rejected payload');
    });

    mockSendContactEmail.mockResolvedValueOnce({});
    await user.click(screen.getByRole('button', { name: /send message/i }));

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith('Unable to send message. Please retry.');
    });
  });
});
