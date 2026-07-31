const { test, expect } = require('@playwright/test');
const { ADMIN_CREDENTIALS } = require('../support/apiHelpers');
const { stubFinancialBalanceIfBroken } = require('../support/uiHelpers');

test.describe('Login screen', () => {
  test('rejects invalid credentials and keeps the app hidden', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#login-overlay')).toBeVisible();
    await expect(page.locator('#app')).toBeHidden();

    await page.fill('#login', 'admin');
    await page.fill('#password', 'wrong-password');
    await page.click('#login-submit');

    await expect(page.locator('#login-error')).not.toBeEmpty();
    await expect(page.locator('#app')).toBeHidden();
    await expect(page.locator('#login-overlay')).toBeVisible();
  });

  test('valid admin login opens the app, and logout returns to the login screen', async ({ page }) => {
    await stubFinancialBalanceIfBroken(page);
    await page.goto('/');
    await page.fill('#login', ADMIN_CREDENTIALS.login);
    await page.fill('#password', ADMIN_CREDENTIALS.password);
    await page.click('#login-submit');

    await expect(page.locator('#app')).toBeVisible();
    await expect(page.locator('#login-overlay')).toBeHidden();
    await expect(page.locator('#view-dashboard')).toBeVisible();

    await page.click('#user-avatar-btn');
    await page.click('#logout-btn');

    await expect(page.locator('#login-overlay')).toBeVisible();
    await expect(page.locator('#app')).toBeHidden();
  });
});
