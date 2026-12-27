import { test, expect, type Page } from '@playwright/test';
import { checkA11y } from '../../../e2e-a11y-helper';

const phone = '+919876543210';
const token = `header.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')}.sig`;
const staff = { id: 's1', name: 'Ramesh Kumar', role: 'MANAGER', store_id: 'store-007', chain_id: 'chain-007' };

// These tests start signed out.
test.use({ storageState: { cookies: [], origins: [] } });

async function answerLogin(page: Page, path: string, status: number, body: object) {
  await page.route(`**/v1/retailer-auth/${path}`, (route) => route.fulfill({ status, json: body }));
}

test.describe('Retailer Dashboard Authentication E2E Flow', () => {
  test('visitors without a session are sent to the login page', async ({ page }) => {
    await page.goto('http://localhost:3010/dashboard/staff');
    await expect(page).toHaveURL(/\/login/);
  });

  test('a texted code signs in, and later requests carry the token and the store', async ({ page }) => {
    await answerLogin(page, 'otp/send', 200, { status: 'SENT' });
    await answerLogin(page, 'otp/verify', 200, { access_token: token, staff });
    await page.route('**/v1/store/store-007', (route) => route.fulfill({ json: { id: 'store-007', name: 'Indiranagar' } }));

    await page.goto('http://localhost:3010/login');
    await checkA11y(page);
    await expect(page.locator('text=Zippyra Retailer Dashboard')).toBeVisible();

    await page.getByTestId('identifier-input').fill('+91 98765 43210');
    await page.getByTestId('send-otp-btn').click();
    await page.getByTestId('otp-input').fill('482913');

    const verify = page.waitForRequest('**/v1/retailer-auth/otp/verify');
    const lowStock = page.waitForRequest('**/api/inventory/low-stock?*');
    await page.getByTestId('verify-otp-btn').click();
    expect((await verify).postDataJSON()).toEqual({ phone, otp: '482913', device_id: 'web' });

    const request = await lowStock;
    expect(request.headers().authorization).toBe(`Bearer ${token}`);
    expect(request.url()).toContain('store_id=store-007');
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByText('Ramesh Kumar')).toBeVisible();
    await expect(page.getByText('Indiranagar')).toBeVisible();
  });

  test('a wrong code shows the reason and does not sign in', async ({ page }) => {
    await answerLogin(page, 'otp/send', 200, { status: 'SENT' });
    await answerLogin(page, 'otp/verify', 400, { error: { code: 'OTP_INVALID', message: 'Invalid OTP code' } });

    await page.goto('http://localhost:3010/login');
    await page.getByTestId('identifier-input').fill(phone);
    await page.getByTestId('send-otp-btn').click();
    await page.getByTestId('otp-input').fill('123456');
    await page.getByTestId('verify-otp-btn').click();

    await expect(page.getByTestId('login-error-banner')).toHaveText('Invalid OTP code');
    await expect(page).toHaveURL(/\/login/);
  });

  test('the staff PIN signs in with the phone number', async ({ page }) => {
    await answerLogin(page, 'pin/login', 200, { access_token: token, staff });

    await page.goto('http://localhost:3010/login');
    await page.getByTestId('mode-pin-btn').click();
    await page.getByTestId('identifier-input').fill(phone);
    await page.getByTestId('pin-input').fill('4821');

    const login = page.waitForRequest('**/v1/retailer-auth/pin/login');
    await page.getByTestId('pin-login-btn').click();
    expect((await login).postDataJSON()).toEqual({ phone, pin: '4821', device_id: 'web' });
    await expect(page).toHaveURL(/\/dashboard$/);
  });
});
