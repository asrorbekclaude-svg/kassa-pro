const { test, expect } = require('@playwright/test');
const { loginViaUI } = require('../support/uiHelpers');

const VIEWS = [
  { view: 'dashboard', panel: '#view-dashboard' },
  { view: 'documents', panel: '#view-documents' },
  { view: 'data', panel: '#view-data' },
  { view: 'reports', panel: '#view-reports' },
  { view: 'settings', panel: '#view-settings' },
];

test.describe('Main navigation', () => {
  test.beforeEach(async ({ page }) => {
    await loginViaUI(page);
  });

  for (const { view, panel } of VIEWS) {
    test(`clicking the "${view}" nav item shows ${panel}`, async ({ page }) => {
      await page.click(`.nav-item[data-view="${view}"]`);
      await expect(page.locator(panel)).toHaveClass(/active/);
      await expect(page.locator(`.nav-item[data-view="${view}"]`)).toHaveClass(/active/);
    });
  }
});
