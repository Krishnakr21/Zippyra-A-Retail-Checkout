import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import HQERPPage from '../app/dashboard/erp/page';

describe('HQ ERP Page Role Gating & Read-Only Controls', () => {
  beforeEach(() => {
    localStorage.clear();
    // Mock global fetch for connection list
    global.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/v1/integration/connections')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              connections: [
                {
                  id: 'conn-sap-1',
                  chain_id: 'chain-001',
                  erp_type: 'SAP',
                  integration_mode: 'DIRECT',
                  display_name: 'SAP Production Cloud',
                  enabled_outbound_events: ['order.completed'],
                  status: 'ACTIVE',
                  created_at: '2026-08-01T00:00:00Z',
                },
              ],
            }),
        });
      }
      return Promise.reject(new Error('Unknown URL'));
    });
  });

  test('FINANCE/OPERATIONS session sees no New Connection, Pause, or Rotate Secret buttons', async () => {
    localStorage.setItem('hq_user', JSON.stringify({ id: 'u2', chain_id: 'chain-001', name: 'CFO', role: 'FINANCE' }));
    render(<HQERPPage />);

    // Verify connection card and View Details link ARE rendered read-only
    expect(await screen.findByText('SAP Production Cloud')).toBeInTheDocument();
    expect(screen.getByTestId('view-detail-btn-conn-sap-1')).toBeInTheDocument();

    // Verify New Connection button is NOT rendered
    expect(screen.queryByTestId('new-connection-btn')).not.toBeInTheDocument();

    // Verify Pause / Rotate Secret buttons are NOT rendered on connection card
    expect(screen.queryByTestId('toggle-status-btn-conn-sap-1')).not.toBeInTheDocument();
    expect(screen.queryByTestId('rotate-secret-btn-conn-sap-1')).not.toBeInTheDocument();
  });

  test('OWNER session sees them, and requests carry the saved token instead of role headers', async () => {
    localStorage.setItem('hq_user', JSON.stringify({ id: 'u1', chain_id: 'chain-001', name: 'Owner', role: 'OWNER' }));
    localStorage.setItem('hq_access_token', 'real-token');
    render(<HQERPPage />);

    expect(await screen.findByTestId('toggle-status-btn-conn-sap-1')).toBeInTheDocument();
    expect(screen.getByTestId('new-connection-btn')).toBeInTheDocument();
    expect((global.fetch as any).mock.calls[0]).toEqual([
      '/v1/integration/connections?chain_id=chain-001',
      { headers: { Authorization: 'Bearer real-token' } },
    ]);
  });
});
