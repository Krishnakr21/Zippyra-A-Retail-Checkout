import { test, expect, type Page } from '@playwright/test';

// Start signed out: the project signs every other admin test in with a cookie.
test.use({ storageState: { cookies: [], origins: [] } });

const LOGIN = 'http://localhost:3011/login';
const token = `h.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')}.s`;
const admin = { id: 'a1', email: 'asha@zippyra.com', name: 'Asha Rao', role: 'SUPER_ADMIN' };

/** Answers admin-auth-service calls and records the token each one carried. */
async function mockAuth(page: Page, replies: Record<string, { status?: number; body: object }>) {
  const seen: Record<string, string | undefined> = {};
  await page.route('**/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace('/v1/admin-auth', '');
    seen[path] = route.request().headers()['authorization'];
    const reply = replies[path] ?? { status: 404, body: {} };
    await route.fulfill({ status: reply.status ?? 200, contentType: 'application/json', body: JSON.stringify(reply.body) });
  });
  return seen;
}

async function enterEmail(page: Page) {
  await page.goto(LOGIN);
  await page.getByLabel(/work email/i).fill('asha@zippyra.com');
  await page.getByRole('button', { name: 'Continue without Google' }).click();
}

test('returning admin signs in with an authenticator code and gets a real token', async ({ page }) => {
  const seen = await mockAuth(page, {
    '/login/google': { body: { totp_required: true, verify_token: 'verify-token' } },
    '/totp/verify': { body: { access_token: token, admin } },
  });
  await enterEmail(page);
  await page.getByLabel(/6-digit code/i).fill('123456');
  await page.getByRole('button', { name: 'Verify & Sign In' }).click();

  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText('Asha Rao')).toBeVisible();
  expect(seen['/totp/verify']).toBe('Bearer verify-token');
  await expect.poll(() => seen['/v1/admin-store/stores']).toBe(`Bearer ${token}`);
});

test('first login shows the authenticator key before asking for a code', async ({ page }) => {
  const seen = await mockAuth(page, {
    '/login/google': { body: { setup_required: true, setup_token: 'setup-token' } },
    '/totp/setup': { body: { otpauth_uri: 'otpauth://totp/x?secret=ABC', secret_display: 'ABCD EFGH' } },
    '/totp/confirm': { body: { access_token: token, admin } },
  });
  await enterEmail(page);
  await expect(page.getByTestId('totp-secret')).toHaveText('ABCD EFGH');
  await page.getByLabel(/6-digit code/i).fill('123456');
  await page.getByRole('button', { name: 'Verify & Sign In' }).click();

  await expect(page).toHaveURL(/\/dashboard$/);
  expect(seen['/totp/setup']).toBe('Bearer setup-token');
  expect(seen['/totp/confirm']).toBe('Bearer setup-token');
});

test('a refused account or code never opens the dashboard', async ({ page }) => {
  await mockAuth(page, {
    '/login/google': { status: 403, body: { error: { code: 'ADMIN_NOT_REGISTERED', message: 'Account is not registered or is inactive' } } },
  });
  await enterEmail(page);
  await expect(page.getByText('Account is not registered or is inactive')).toBeVisible();

  await page.goto('http://localhost:3011/dashboard');
  await expect(page).toHaveURL(/\/login$/);
});
