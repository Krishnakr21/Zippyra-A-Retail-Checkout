import { test, expect } from '@playwright/test';
import { checkA11y } from '../../../e2e-a11y-helper';

test.describe('Chain HQ Platform E2E Flow', () => {
  test('Phone + OTP login flow to Dashboard with Degraded Data Banner', async ({ page }) => {
    const token = `h.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')}.s`;
    const reply = (body: object, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });
    let dashboardAuth: string | undefined;
    await page.route('**/v1/chain-hq/otp/send', (route) => route.fulfill(reply({ status: 'otp_sent' })));
    await page.route('**/v1/chain-hq/otp/verify', (route) =>
      route.request().postDataJSON().otp === '482913'
        ? route.fulfill(reply({ access_token: token, user: { id: 'u1', chain_id: 'chain-001', name: 'Asha Rao', role: 'OWNER' } }))
        : route.fulfill(reply({ error: { message: 'Invalid OTP' } }, 401))
    );
    await page.route('**/v1/chain-hq/dashboard', (route) => {
      dashboardAuth = route.request().headers()['authorization'];
      return route.fulfill(reply({ total_stores: 3, active_stores: 2, degraded_stores: ['store-9'], total_orders: 1 }));
    });

    await page.context().clearCookies(); // this test starts signed out
    await page.goto('http://localhost:3012/login');
    await checkA11y(page);

    // Phone Step
    await page.fill('input[type="text"]', '+91 98765 43210');
    await page.click('button[type="submit"]');

    // OTP Step
    await expect(page.locator('text=Enter 6-Digit OTP')).toBeVisible();
    await page.fill('input[type="text"]', '123456');
    await page.click('button[type="submit"]');
    await expect(page.getByText('Invalid OTP')).toBeVisible();
    await page.fill('input[type="text"]', '482913');
    await page.click('button[type="submit"]');

    // Dashboard Overview
    await expect(page).toHaveURL(/.*\/dashboard/);
    await expect(page.locator('text=Chain Executive Overview')).toBeVisible();
    await expect(page.locator('text=Total Stores')).toBeVisible();

    await expect(page.locator('[data-testid="degraded-stores-banner"]')).toContainText('Incomplete Metrics Notice');
    await expect(page.getByText('Asha Rao')).toBeVisible();
    expect(dashboardAuth).toBe(`Bearer ${token}`);
  });

  test('Bulk Catalog Import Flow with Per-Store Progress Rows', async ({ page }) => {
    await page.route('**/v1/chain-hq/stores', (route) =>
      route.fulfill({ contentType: 'application/json', body: JSON.stringify({ stores: [{ id: 'store-001', name: 'Indiranagar' }] }) })
    );
    await page.route('**/v1/chain-hq/catalog/bulk-import', (route) =>
      route.fulfill({ status: 202, contentType: 'application/json', body: JSON.stringify({ job_id: 'job-1' }) })
    );
    await page.route('**/v1/chain-hq/catalog/bulk-import/job-1/status', (route) =>
      route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({ id: 'job-1', status: 'COMPLETED', per_store_job_ids: { 'store-001': 'COMPLETED' } }),
      })
    );
    await page.goto('http://localhost:3012/dashboard/catalog/bulk-import');

    await expect(page.locator('text=Bulk Catalog CSV Import')).toBeVisible();
    await page.click('text=Select Specific Stores');

    // Initiate import simulation
    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: 'products.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('barcode,name,price_paise\n890123,Test Item,1000'),
    });

    await page.click('button[type="submit"]');

    // Per-store progress rows check
    await expect(page.locator('[data-testid="bulk-import-progress"]')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('text=Per-Store Import Progress')).toBeVisible();
  });
});
