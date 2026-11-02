const { test, expect } = require('@playwright/test');
const { loginViaUI, expandDocGroupAndClick } = require('../support/uiHelpers');

// To'lov hujjatida Kurs maydoni har doim "katta son" tomonida ko'rsatilishi
// kerak: qarz So'mda, kassa Dollarda bo'lganda "1 So'm = 0.0000833 Dollar"
// emas, "1 Dollar = 12000 So'm" chiqadi. Summalar ham shu yo'nalishda
// hisoblanadi. Hujjat saqlanmaydi - faqat forma mantig'i tekshiriladi.
async function selectByLabel(page, selector, labelText) {
  const option = page.locator(`${selector} option`, { hasText: labelText }).first();
  await option.waitFor({ state: 'attached' });
  const value = await option.getAttribute('value');
  await page.selectOption(selector, value);
  return value;
}

async function selectFirstRealOption(page, selector) {
  const option = page.locator(`${selector} option:not([value=""])`).first();
  await option.waitFor({ state: 'attached' });
  const value = await option.getAttribute('value');
  await page.selectOption(selector, value);
  return value;
}

async function openPaymentForm(page, { currency, cash }) {
  await loginViaUI(page);
  await page.click('.nav-item[data-view="documents"]');
  await expandDocGroupAndClick(page, "To'lov hujjatlari", 'payment-supplier');
  await page.click('#doc-add-btn');
  await expect(page.locator('#data-modal-overlay')).toBeVisible();

  await selectFirstRealOption(page, '#doc-field-company');
  await selectFirstRealOption(page, '#doc-field-branch');
  await selectFirstRealOption(page, '#doc-field-region');
  await selectFirstRealOption(page, '#doc-field-counterparty');
  await selectByLabel(page, '#doc-field-currency', currency);
  await selectByLabel(page, '#doc-field-cash', cash);
}

test.describe("Ta'minotchiga to'lov: Kurs yo'nalishi", () => {
  // Qarz So'mda, kassa Dollarda - aynan noqulay kurs chiqadigan holat.
  test.beforeEach(async ({ page }) => {
    await openPaymentForm(page, { currency: "So'm (UZS)", cash: 'Dollor $' });
  });

  test('kurs 12000 ko‘rinishida, teskari kasr emas', async ({ page }) => {
    await expect(page.locator('#doc-field-rate-row')).toBeVisible();
    await expect(page.locator('label[for="doc-field-rate"]')).toHaveText("Kurs (1 Dollar (USD) = ? So'm (UZS))");
    await expect(page.locator('#doc-field-rate')).toHaveValue('12000');
  });

  test('summalar shu yo‘nalishda hisoblanadi', async ({ page }) => {
    // 100 dollar to'lansa - qarzdan 1 200 000 so'm yopiladi.
    await page.fill('#doc-field-amount', '100');
    await expect(page.locator('#doc-field-debt-amount')).toHaveValue('1200000');

    // Teskarisi: Summa yozilsa, To'lov summa dollarda hisoblanadi.
    await page.fill('#doc-field-amount', '');
    await page.fill('#doc-field-debt-amount', '600000');
    await page.locator('#doc-field-debt-amount').blur();
    await expect(page.locator('#doc-field-amount')).toHaveValue('50');
  });
});

// Teskari holat: kurs allaqachon "katta son" tomonida bo'lsa - hech narsa
// o'zgarmasligi kerak (eski xatti-harakat).
test.describe("Ta'minotchiga to'lov: kurs allaqachon to'g'ri tomonda", () => {
  test.beforeEach(async ({ page }) => {
    await openPaymentForm(page, { currency: 'Dollar (USD)', cash: 'Naqd' });
  });

  test('kurs 12000 bo‘lib qoladi, summalar to‘g‘ri', async ({ page }) => {
    await expect(page.locator('label[for="doc-field-rate"]')).toHaveText("Kurs (1 Dollar (USD) = ? So'm (UZS))");
    await expect(page.locator('#doc-field-rate')).toHaveValue('12000');

    // 1 200 000 so'm to'lansa - qarzdan 100 dollar yopiladi.
    await page.fill('#doc-field-amount', '1200000');
    await expect(page.locator('#doc-field-debt-amount')).toHaveValue('100');
  });
});
