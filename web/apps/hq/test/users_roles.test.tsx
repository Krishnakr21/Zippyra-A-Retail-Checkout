import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import ChainUsersPage from '../app/dashboard/users/page';

describe('ChainUsersPage Component Tests', () => {
  beforeEach(() => {
    localStorage.clear();
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        users: [
          { id: 'owner-001', name: 'Chain Owner', phone: '+91******3210', role: 'OWNER', is_active: true },
          { id: 'user-002', name: 'Chain CFO', phone: '+91******3211', role: 'FINANCE', is_active: true },
        ],
      }),
    });
  });

  test('FINANCE role session hides invite button and deactivate controls', async () => {
    const financeUser = {
      id: 'user-002',
      chain_id: 'chain-100',
      phone: '+919876543211',
      name: 'Venkatesh CFO',
      role: 'FINANCE',
    };
    localStorage.setItem('hq_user', JSON.stringify(financeUser));

    render(<ChainUsersPage />);

    expect(await screen.findByText('Chain Owner')).toBeInTheDocument();
    // Invite button should NOT be in DOM for FINANCE role
    expect(screen.queryByTestId('invite-user-btn')).toBeNull();
    expect(screen.queryByTestId('deactivate-btn-owner-001')).toBeNull();
  });

  test('OWNER role session displays invite button and disables self-deactivation', async () => {
    const ownerUser = {
      id: 'owner-001',
      chain_id: 'chain-100',
      phone: '+919876543210',
      name: 'Mukesh Ambani',
      role: 'OWNER',
    };
    localStorage.setItem('hq_user', JSON.stringify(ownerUser));

    render(<ChainUsersPage />);

    // Invite button should be present for OWNER
    expect(await screen.findByTestId('invite-user-btn')).toBeInTheDocument();

    // Owner self-deactivation button should be disabled
    const selfDeactivateBtn = await screen.findByTestId('deactivate-btn-owner-001');
    expect(selfDeactivateBtn).toBeDisabled();
  });

  test('shows the reason instead of made-up people when the service refuses', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 403,
      clone: () => ({ json: async () => ({}) }),
      json: async () => ({ error: { message: 'CHAIN_HQ session required' } }),
    });
    render(<ChainUsersPage />);

    expect(await screen.findByRole('alert')).toHaveTextContent('CHAIN_HQ session required');
    expect(screen.queryByTestId(/deactivate-btn/)).toBeNull();
  });
});
