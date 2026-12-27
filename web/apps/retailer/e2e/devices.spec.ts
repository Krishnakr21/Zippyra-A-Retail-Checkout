import { test, expect } from '@playwright/test';
import { checkA11y } from '../../../e2e-a11y-helper';

test.describe('Retailer Dashboard Devices & Alerts E2E Flow', () => {
  test('Resolve hardware alert -> alert row disappears from unresolved alerts view', async ({ page }) => {
    await page.route('**/v1/device-mgmt/devices?store_id=store-001', (route) =>
      route.fulfill({
        json: { devices: [{ id: 'dev-103', store_id: 'store-001', chain_id: 'chain-001', device_type: 'SCANNER', label: 'Handheld Scanner 3', status: 'OFFLINE' }] },
      })
    );
    await page.route('**/v1/device-mgmt/alerts?store_id=store-001&resolved=false', (route) =>
      route.fulfill({ json: { alerts: [{ id: 'alt-001', device_id: 'dev-103', store_id: 'store-001', alert_type: 'OFFLINE' }] } })
    );
    await page.route('**/v1/device-mgmt/alerts/alt-001/resolve', (route) => route.fulfill({ json: { status: 'RESOLVED' } }));

    await page.goto('http://localhost:3010/dashboard/devices');
    await checkA11y(page);

    await expect(page.locator('text=Store Hardware Devices')).toBeVisible();

    // Verify unresolved alert section is visible
    await expect(page.locator('[data-testid="unresolved-alerts-section"]')).toBeVisible();
    await expect(page.locator('[data-testid="alert-row-alt-001"]')).toBeVisible();

    // Click Resolve Alert button
    await page.click('[data-testid="resolve-alert-btn-alt-001"]');

    // Verify alert row disappears without reload
    await expect(page.locator('[data-testid="alert-row-alt-001"]')).not.toBeVisible();
  });
});
