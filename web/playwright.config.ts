import { defineConfig, devices } from '@playwright/test';

const apps = [
  {
    name: 'retailer',
    port: 3010,
    cookie: 'staff_session',
    saved: {
      retailer_access_token: 'e2e',
      retailer_staff: { id: 's1', name: 'E2E Manager', phone: '+919876500000', role: 'MANAGER', store_id: 'store-001', chain_id: 'chain-001' },
    },
  },
  {
    name: 'admin',
    port: 3011,
    cookie: 'admin_session',
    saved: { admin_token: 'e2e', admin_user: { id: 'a1', name: 'E2E Admin', email: 'e2e@zippyra.com', role: 'SUPER_ADMIN' } },
  },
  {
    name: 'hq',
    port: 3012,
    cookie: 'hq_session',
    saved: { hq_access_token: 'e2e', hq_user: { id: 'u1', chain_id: 'chain-001', name: 'E2E Owner', role: 'OWNER' } },
  },
];

// Every test starts signed in to all three apps, with what a real login leaves in the browser.
const signedIn = {
  cookies: apps.map(({ cookie }) => ({
    name: cookie, value: '1', domain: 'localhost', path: '/', expires: -1, httpOnly: false, secure: false, sameSite: 'Lax' as const,
  })),
  origins: apps.map(({ port, saved }) => ({
    origin: `http://localhost:${port}`,
    localStorage: Object.entries(saved).map(([name, value]) => ({
      name,
      value: typeof value === 'string' ? value : JSON.stringify(value),
    })),
  })),
};

// Runs against the production build, so run `pnpm build` first.
export default defineConfig({
  testDir: './apps',
  workers: 2,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  use: { ...devices['Desktop Chrome'], trace: 'retain-on-failure', storageState: signedIn },
  projects: apps.map((app) => ({
    name: app.name,
    testMatch: `${app.name}/e2e/**/*.spec.ts`,
  })),
  webServer: apps.map(({ name, port }) => ({
    command: `pnpm --filter "./apps/${name}" start`,
    url: `http://localhost:${port}/login`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  })),
});
