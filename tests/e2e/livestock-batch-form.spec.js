const { test, expect } = require('@playwright/test');
const { loginViaUI, expandDocGroupAndClick } = require('../support/uiHelpers');

// Partiya formasida "Bosh narxi" va "Summasi" ikki tomonlama bog'langan:
// qaysi biriga yozilsa, ikkinchisi bosh soniga qarab qayta hisoblanadi.
// Hech qanday hujjat saqlanmaydi - faqat forma mantig'i tekshiriladi.
test.describe('Hujjatlar: Partiya form price <-> amount', () => {
  test.beforeEach(async ({ page }) => {
    await loginViaUI(page);
    await page.click('.nav-item[data-view="documents"]');
    await expandDocGroupAndClick(page, 'Chorvachilik', 'livestock-batch');
    await page.click('#doc-add-btn');
    await expect(page.locator('#data-modal-overlay')).toBeVisible();
  });

  test('typing Summasi fills Bosh narxi, and back', async ({ page }) => {
    await page.fill('#doc-field-head-count', '3');
    await page.fill('#doc-field-purchase-amount', '10000000');
    await expect(page.locator('#doc-field-purchase-price')).toHaveValue('3 333 333.33');

    await page.fill('#doc-field-purchase-price', '200000');
    await expect(page.locator('#doc-field-purchase-amount')).toHaveValue('600 000');
  });

  test('changing Bosh soni recalculates Summasi from the price', async ({ page }) => {
    await page.fill('#doc-field-head-count', '4');
    await page.fill('#doc-field-purchase-price', '150000');
    await expect(page.locator('#doc-field-purchase-amount')).toHaveValue('600 000');

    await page.fill('#doc-field-head-count', '10');
    await expect(page.locator('#doc-field-purchase-amount')).toHaveValue('1 500 000');
  });
});
