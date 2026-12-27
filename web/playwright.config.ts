import { defineConfig, devices } from '@playwright/test';

const apps = [
  { name: 'retailer', port: 3010 },
  { name: 'admin', port: 3011, sessionCookie: 'admin_session' },
  { name: 'hq', port: 3012, sessionCookie: 'hq_session' },
];

// The admin and HQ middleware redirects to /login unless a session cookie exists.
const signedIn = (cookie?: string) => ({
  cookies: cookie
    ? [{ name: cookie, value: 'e2e', domain: 'localhost', path: '/', expires: -1, httpOnly: false, secure: false, sameSite: 'Lax' as const }]
    : [],
  origins: [],
});

// Runs against the production build, so run `pnpm build` first.
export default defineConfig({
  testDir: './apps',
  workers: 2,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  use: { ...devices['Desktop Chrome'], trace: 'retain-on-failure' },
  projects: apps.map(({ name, sessionCookie }) => ({
    name,
    testMatch: `${name}/e2e/**/*.spec.ts`,
    use: { storageState: signedIn(sessionCookie) },
  })),
  webServer: apps.map(({ name, port }) => ({
    command: `pnpm --filter "./apps/${name}" start`,
    url: `http://localhost:${port}/login`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  })),
});
