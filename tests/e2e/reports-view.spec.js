const { test, expect } = require('@playwright/test');
const { loginViaUI } = require('../support/uiHelpers');

const REPORT_TABS = ['balance', 'cashflow', 'livestock', 'product-ledger', 'cash-ledger', 'other'];

test.describe('Hisobotlar (reports) navigation', () => {
  test.beforeEach(async ({ page }) => {
    await loginViaUI(page);
    await page.click('.nav-item[data-view="reports"]');
  });

  for (const reportTab of REPORT_TABS) {
    test(`"${reportTab}" report subtab activates without a page error`, async ({ page }) => {
      const pageErrors = [];
      page.on('pageerror', (err) => pageErrors.push(err));

      await page.click(`#reports-subtabs [data-report="${reportTab}"]`);
      await expect(page.locator(`#reports-subtabs [data-report="${reportTab}"]`)).toHaveClass(/active/);

      expect(pageErrors, pageErrors.map(String).join('\n')).toHaveLength(0);
    });
  }
});
