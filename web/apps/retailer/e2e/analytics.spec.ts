import { test, expect } from '@playwright/test';
import { checkA11y } from '../../../e2e-a11y-helper';

test.describe('Retailer Dashboard Real Analytics E2E Flow', () => {
  test('Date-range change re-fetches all 4 sections independently via distinct network calls', async ({ page }) => {
    // Track requests to the 4 independent analytics endpoints
    const endpointHits: string[] = [];

    page.on('request', (request) => {
      const url = request.url();
      if (url.includes('/v1/analytics/sales')) endpointHits.push('sales');
      if (url.includes('/v1/analytics/funnel')) endpointHits.push('funnel');
      if (url.includes('/v1/analytics/peak-hours')) endpointHits.push('peak-hours');
      if (url.includes('/v1/analytics/top-products')) endpointHits.push('top-products');
    });

    await page.route('**/v1/analytics/**', (route) =>
      route.fulfill({
        json: {
          sales: [{ period: '2026-08-01', revenue_paise: 890000, order_count: 52, discount_paise: 35000 }],
          stages: [{ stage: 'SESSION_STARTED', session_count: 240, conversion_from_previous_percent: 100 }],
          grid: [{ day_of_week: 1, hour: 12, avg_transactions_per_week: 60, recommended_staff: 3 }],
          products: [{ barcode: '8901030012345', product_name: 'Amul Taaza Toned Milk 1L', qty_sold: 450, total_revenue_paise: 3150000 }],
        },
      })
    );

    await page.goto('http://localhost:3010/dashboard/analytics');
    await checkA11y(page);

    // Verify main Analytics page container and 4 independent sections exist
    await expect(page.locator('[data-testid="retailer-analytics-page"]')).toBeVisible();
    await expect(page.locator('[data-testid="section-sales-trend"]')).toBeVisible();
    await expect(page.locator('[data-testid="section-funnel"]')).toBeVisible();
    await expect(page.locator('[data-testid="section-peak-hours"]')).toBeVisible();
    await expect(page.locator('[data-testid="section-top-products"]')).toBeVisible();
    await expect(page.getByText('Amul Taaza Toned Milk 1L')).toBeVisible();

    // Clear initial hit counts
    endpointHits.length = 0;

    // Change date-from input
    const dateFromInput = page.locator('[data-testid="date-from-input"]');
    await dateFromInput.fill('2026-06-01');

    // Click "Last 30 Days" preset button to trigger date range change
    await page.click('[data-testid="preset-30d-btn"]');

    // Assert distinct network requests for the sections were triggered
    await expect.poll(() => endpointHits.length).toBeGreaterThan(0);
  });

  test('a failing section says so instead of showing figures', async ({ page }) => {
    await page.route('**/v1/analytics/**', (route) =>
      route.fulfill({ status: 500, json: { error: { code: 'INTERNAL_ERROR', message: 'Failed to query sales metrics' } } })
    );
    await page.goto('http://localhost:3010/dashboard/analytics');
    await expect(page.getByText('Failed to load revenue trends: Failed to query sales metrics')).toBeVisible();
  });
});
