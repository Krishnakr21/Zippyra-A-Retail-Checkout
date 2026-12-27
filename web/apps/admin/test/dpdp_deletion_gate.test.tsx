import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import DPDPRequestsPage from '../app/dashboard/compliance/dpdp-requests/page';

describe('DPDP Deletion Action Dual-Gate Enforcement', () => {
  beforeEach(() => {
    global.fetch = vi.fn((url: string | URL | Request, init?: RequestInit) => {
      const urlStr = url.toString();
      if (urlStr.includes('/v1/admin-auth/step-up')) {
        const { code } = JSON.parse(init?.body as string);
        return Promise.resolve(
          code === '123456'
            ? { ok: true, json: async () => ({ access_token: 'stepped-up-token', step_up_at: 1 }) }
            : { ok: false, status: 400, json: async () => ({ error: { message: 'Invalid TOTP code' } }) }
        );
      }
      if (urlStr.includes('/process-deletion')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ status: 'IN_PROGRESS' }),
        });
      }
      if (urlStr.includes('/v1/compliance/requests')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            requests: [
              {
                id: 'req-del-001',
                user_id: 'user-to-delete-123',
                request_type: 'DELETION',
                status: 'RECEIVED',
                sla_due_at: '2026-08-30T00:00:00Z',
                created_at: '2026-08-01T00:00:00Z',
              },
            ],
          }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => ({}) });
    }) as vi.Mock;
  });

  afterEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  const callsTo = (path: string) =>
    (global.fetch as vi.Mock).mock.calls.filter((c) => c[0].includes(path));

  const openStepUp = async () => {
    render(<DPDPRequestsPage />);
    await waitFor(() => {
      expect(screen.getByText('user-to-delete-123')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('process-deletion-btn-req-del-001'));
    expect(screen.getByText('Permanent Irreversible Deletion Warning')).toBeInTheDocument();
    expect(callsTo('/process-deletion')).toHaveLength(0);

    fireEvent.click(screen.getByTestId('confirm-deletion-btn'));
    await waitFor(() => {
      expect(screen.getByText('Step-Up Re-Authentication')).toBeInTheDocument();
    });
    expect(callsTo('/process-deletion')).toHaveLength(0);
  };

  const submitCode = (code: string) => {
    fireEvent.change(screen.getByPlaceholderText('6-digit code'), { target: { value: code } });
    fireEvent.click(screen.getByTestId('step-up-submit-btn'));
  };

  test('Requires BOTH ConfirmDialog AND a server-verified step-up before process-deletion fires', async () => {
    localStorage.setItem('admin_token', 'login-token');
    await openStepUp();
    submitCode('123456');

    await waitFor(() => {
      expect(callsTo('/process-deletion')).toHaveLength(1);
    });
    expect(callsTo('/v1/admin-auth/step-up')[0][1].headers.Authorization).toBe('Bearer login-token');
    // The deletion carries the token the server issued, not a claim made by the browser.
    expect(callsTo('/process-deletion')[0][1].headers.Authorization).toBe('Bearer stepped-up-token');
    expect(callsTo('/process-deletion')[0][1].body).toBeUndefined();
  });

  test('Does not delete when the server rejects the code', async () => {
    localStorage.setItem('admin_token', 'login-token');
    await openStepUp();
    submitCode('000000');

    await waitFor(() => {
      expect(screen.getByText('Invalid TOTP code')).toBeInTheDocument();
    });
    expect(callsTo('/process-deletion')).toHaveLength(0);
  });

  test('Does not delete without an admin access token', async () => {
    await openStepUp();
    submitCode('123456');

    await waitFor(() => {
      expect(screen.getByText(/Please sign in again/)).toBeInTheDocument();
    });
    expect(callsTo('/v1/admin-auth/step-up')).toHaveLength(0);
    expect(callsTo('/process-deletion')).toHaveLength(0);
  });
});
