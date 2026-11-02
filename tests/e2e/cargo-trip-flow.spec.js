const { test, expect } = require('@playwright/test');
const { loginViaUI, expandDocGroupAndClick } = require('../support/uiHelpers');
const { uniqueTag } = require('../support/testTag');

// Picks the first real (non-placeholder) option of a <select> and selects it -
// used for org-cascade dropdowns (Kompaniya/Filial/Hudud) and Kassa/Xarajat
// turi, so this test works against whatever seed data the local dev DB has.
async function selectFirstRealOption(page, selector) {
  const option = page.locator(`${selector} option:not([value=""])`).first();
  await option.waitFor({ state: 'attached' });
  const value = await option.getAttribute('value');
  await page.selectOption(selector, value);
  return value;
}

test.describe('Hujjatlar: Yuk tashish (Reys / Reys rasxodi) document flow', () => {
  test.beforeEach(async ({ page }) => {
    await loginViaUI(page);
    await page.click('.nav-item[data-view="documents"]');
  });

  test('create a Reys, link a Reys rasxodi to it, then delete both', async ({ page }) => {
    const tag = uniqueTag();

    // --- Reys (kirim) ---
    await expandDocGroupAndClick(page, 'Yuk tashish', 'cargo-trip');
    await expect(page.locator('#doc-panel-title')).toHaveText('Reys');

    await page.click('#doc-add-btn');
    await expect(page.locator('#data-modal-overlay')).toBeVisible();

    await selectFirstRealOption(page, '#doc-field-company');
    await selectFirstRealOption(page, '#doc-field-branch');
    await selectFirstRealOption(page, '#doc-field-region');
    await selectFirstRealOption(page, '#doc-field-cash');
    await page.fill('#doc-field-amount', '500000');
    await page.fill('#doc-field-note', `${tag}_trip`);

    await page.click('#data-form-submit');
    await expect(page.locator('#data-modal-overlay')).toBeHidden();

    const tripRow = page.locator('#doc-list li', { hasText: `${tag}_trip` });
    await expect(tripRow).toBeVisible();
    const tripInvoiceText = await tripRow.locator('.doc-type-badge.invoice').innerText();
    const tripInvoiceNumber = tripInvoiceText.replace('№', '').trim();

    // --- Reys rasxodi (chiqim, bog'langan reysni faktura raqami bo'yicha tanlaydi) ---
    await expandDocGroupAndClick(page, 'Yuk tashish', 'cargo-trip-expense');
    await expect(page.locator('#doc-panel-title')).toHaveText('Reys rasxodi');

    await page.click('#doc-add-btn');
    await expect(page.locator('#data-modal-overlay')).toBeVisible();

    await selectFirstRealOption(page, '#doc-field-company');
    await selectFirstRealOption(page, '#doc-field-branch');
    await selectFirstRealOption(page, '#doc-field-region');
    await selectFirstRealOption(page, '#doc-field-cash');

    // Faqat shu yaratilgan reys tanlanadi - boshqa parallel test/eski
    // ma'lumotlar select'da bo'lsa ham noto'g'ri qatorni tanlab qo'ymaslik uchun.
    const tripOption = page.locator('#doc-field-cargo-trip option', { hasText: `№${tripInvoiceNumber} —` });
    const tripOptionValue = await tripOption.getAttribute('value');
    await page.selectOption('#doc-field-cargo-trip', tripOptionValue);
    await selectFirstRealOption(page, '#doc-field-expense-type');
    await page.fill('#doc-field-amount', '120000');
    await page.fill('#doc-field-note', `${tag}_expense`);

    await page.click('#data-form-submit');
    await expect(page.locator('#data-modal-overlay')).toBeHidden();

    const expenseRow = page.locator('#doc-list li', { hasText: `${tag}_expense` });
    await expect(expenseRow).toBeVisible();
    await expect(expenseRow).toContainText(`Reys №${tripInvoiceNumber}`);

    // --- tozalash: avval rasxod, keyin reys (RESTRICT tartibi) ---
    await expenseRow.locator('[data-doc-action="delete"]').click();
    await expect(page.locator('#confirm-modal-overlay')).toBeVisible();
    await page.click('#confirm-modal-ok');
    await expect(page.locator('#doc-list li', { hasText: `${tag}_expense` })).toHaveCount(0);

    await expandDocGroupAndClick(page, 'Yuk tashish', 'cargo-trip');
    await expect(tripRow).toBeVisible();
    await tripRow.locator('[data-doc-action="delete"]').click();
    await expect(page.locator('#confirm-modal-overlay')).toBeVisible();
    await page.click('#confirm-modal-ok');
    await expect(page.locator('#doc-list li', { hasText: `${tag}_trip` })).toHaveCount(0);
  });
});
