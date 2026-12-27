import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { StepUpPrompt } from '../app/components/StepUpPrompt';
import { adminSession } from '../app/lib/session';

const reply = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status });
const stepUpNeeded = () => reply(403, { error: { code: 'STEP_UP_REQUIRED', message: 'Step-up needed' } });

describe('Step-up prompt', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    localStorage.setItem('admin_token', 'login-token');
    render(<StepUpPrompt />);
  });

  afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
    vi.resetAllMocks();
  });

  const sentTo = (path: string) => fetchMock.mock.calls.filter(([url]) => url === path);

  test('asks for a code when a service requires it, then sends the request again', async () => {
    fetchMock
      .mockResolvedValueOnce(stepUpNeeded())
      .mockResolvedValueOnce(reply(200, { access_token: 'stepped-up-token' }))
      .mockResolvedValueOnce(reply(200));

    const request = adminSession.fetch('/v1/admin-store/chains/c1/status', { method: 'PUT', body: '{}' });
    fireEvent.change(await screen.findByPlaceholderText('6-digit code'), { target: { value: '123456' } });
    fireEvent.click(screen.getByTestId('step-up-submit-btn'));

    let status = 0;
    await act(async () => {
      status = (await request).status;
    });
    expect(status).toBe(200);
    const sent = sentTo('/v1/admin-store/chains/c1/status');
    expect(sent.map(([, init]) => init.headers.Authorization)).toEqual(['Bearer login-token', 'Bearer stepped-up-token']);
    expect(sent[1][1].body).toBe('{}');
  });

  test('gives back the refusal when the admin cancels', async () => {
    fetchMock.mockResolvedValueOnce(stepUpNeeded());

    const request = adminSession.fetch('/v1/x', { method: 'DELETE' });
    fireEvent.click(await screen.findByLabelText('Cancel Step-Up'));

    let status = 0;
    await act(async () => {
      status = (await request).status;
    });
    expect(status).toBe(403);
    expect(sentTo('/v1/x')).toHaveLength(1);
    expect(screen.queryByText('Step-Up Re-Authentication')).not.toBeInTheDocument();
  });
});
