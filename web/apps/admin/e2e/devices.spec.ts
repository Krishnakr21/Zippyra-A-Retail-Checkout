import { test, expect } from '@playwright/test';
import { checkA11y } from '../../../e2e-a11y-helper';

test.describe('Admin Platform Device Provisioning E2E Flow', () => {
  test('Provision device -> credential modal appears -> confirm -> device listed with PROVISIONING status', async ({ page }) => {
    const devices: any[] = [];
    await page.route('**/v1/device-mgmt/devices*', async (route) => {
      if (route.request().method() === 'POST') {
        const body = JSON.parse(route.request().postData() || '{}');
        devices.push({ id: 'dev-e2e-1', chain_id: 'chain-1', status: 'PROVISIONING', last_heartbeat_at: new Date().toISOString(), ...body });
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ cert_pem: 'E2E_CERT', private_key_pem: 'E2E_KEY', root_ca_pem: 'E2E_CA', device_jwt: 'e2e.jwt' }),
        });
        return;
      }
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ devices }) });
    });

    await page.goto('http://localhost:3011/dashboard/stores/store-001/devices');
    await checkA11y(page);

    await expect(page.locator('text=Store Hardware Provisioning')).toBeVisible();

    // Click Provision New Device button
    await page.click('[data-testid="provision-device-btn"]');

    // Fill form
    await page.fill('[data-testid="gate-id-input"]', 'GATE_E2E_01');
    await page.fill('[data-testid="device-label-input"]', 'E2E Test Gate');
    await page.click('[data-testid="submit-provision-btn"]');

    // Verify Credential Download Modal appears
    await expect(page.locator('text=CRITICAL: One-Time Credential Access')).toBeVisible();
    await expect(page.locator('[data-testid="download-bundle-btn"]')).toBeVisible();

    // Done button disabled until checkbox checked
    const doneBtn = page.locator('[data-testid="close-credential-modal-btn"]');
    await expect(doneBtn).toBeDisabled();

    // Check confirmation checkbox
    await page.click('[data-testid="confirm-download-checkbox"]');
    await expect(doneBtn).toBeEnabled();
    await doneBtn.click();

    // Modal dismissed, device appears in table
    await expect(page.locator('text=CRITICAL: One-Time Credential Access')).not.toBeVisible();
    await expect(page.locator('text=E2E Test Gate')).toBeVisible();
  });
});
