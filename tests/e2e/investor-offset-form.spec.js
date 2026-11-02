const { test, expect } = require('@playwright/test');
const { loginViaUI, expandDocGroupAndClick } = require('../support/uiHelpers');
const { uniqueTag } = require('../support/testTag');

// Org-kaskad va katalog select'lari uchun: mavjud seed ma'lumotidan birinchi
// haqiqiy (bo'sh bo'lmagan) variantni tanlaydi.
async function selectFirstRealOption(page, selector) {
  const option = page.locator(`${selector} option:not([value=""])`).first();
  await option.waitFor({ state: 'attached' });
  const value = await option.getAttribute('value');
  await page.selectOption(selector, value);
  return value;
}

// "Investor o'zaro hisobi" formasi: kassa maydoni umuman yo'q (pul harakat
// qilmaydi), o'rniga Yo'nalish tanlanadi va summa DOIM musbat kiritiladi -
// ishorani serverga forma o'zi qo'yadi. Hech qanday hujjat saqlanmaydi -
// faqat ro'yxat ochilishi va forma mantig'i tekshiriladi.
test.describe("Hujjatlar: Investor o'zaro hisobi formasi", () => {
  test.beforeEach(async ({ page }) => {
    await loginViaUI(page);
    await page.click('.nav-item[data-view="documents"]');
    await expandDocGroupAndClick(page, 'Kassa', 'investor-offset');
  });

  test("ro'yxat ochiladi va sarlavha hujjat turiga mos keladi", async ({ page }) => {
    await expect(page.locator('#doc-panel-title')).toHaveText("Investor o‘zaro hisobi");
    // Ro'yxat yuklandi: bo'sh holat yoki qatorlar - lekin xato emas.
    await expect(page.locator('#doc-list, #doc-empty').first()).toBeVisible();
  });

  test("formada Yo'nalish tanlanadi, Kassa maydoni esa umuman yo'q", async ({ page }) => {
    await page.click('#doc-add-btn');
    await expect(page.locator('#data-modal-overlay')).toBeVisible();

    await expect(page.locator('#doc-field-investor')).toBeVisible();
    await expect(page.locator('#doc-field-currency')).toBeVisible();
    await expect(page.locator('#doc-field-offset-direction')).toHaveValue('debt_to_capital');
    // Pul harakat qilmaydi - shuning uchun kassa tanlanmaydi.
    await expect(page.locator('#doc-field-cash')).toHaveCount(0);

    const options = await page.locator('#doc-field-offset-direction option').allTextContents();
    expect(options).toHaveLength(2);
  });

  test("hujjat yaratiladi, ro'yxatda yo'nalishi bilan ko'rinadi va o'chiriladi", async ({ page }) => {
    const tag = uniqueTag();

    await page.click('#doc-add-btn');
    await expect(page.locator('#data-modal-overlay')).toBeVisible();

    await selectFirstRealOption(page, '#doc-field-company');
    await selectFirstRealOption(page, '#doc-field-branch');
    await selectFirstRealOption(page, '#doc-field-region');
    await selectFirstRealOption(page, '#doc-field-investor');
    await selectFirstRealOption(page, '#doc-field-currency');
    await page.fill('#doc-field-amount', '7500');
    await page.fill('#doc-field-note', `${tag}_offset`);

    await page.click('#data-form-submit');
    await expect(page.locator('#data-modal-overlay')).toBeHidden();

    // Musbat summa - kapital ortadi, ya'ni qator "Qarz → Kapital" bo'lib
    // ko'rinadi (ishora hujjat qatorida ham ko'rinib turishi kerak).
    const row = page.locator('#doc-list li', { hasText: `${tag}_offset` });
    await expect(row).toBeVisible();
    await expect(row).toContainText('Qarz → Kapital');
    await expect(row).toContainText('7 500');

    // Yo'nalishni teskarisiga o'zgartirsak, qator ham o'zgaradi.
    await row.locator('[data-doc-action="edit"]').click();
    await expect(page.locator('#data-modal-overlay')).toBeVisible();
    await page.selectOption('#doc-field-offset-direction', 'capital_to_debt');
    await page.click('#data-form-submit');
    await expect(page.locator('#data-modal-overlay')).toBeHidden();
    await expect(page.locator('#doc-list li', { hasText: `${tag}_offset` })).toContainText('Kapital → Qarz');

    const updatedRow = page.locator('#doc-list li', { hasText: `${tag}_offset` });
    await updatedRow.locator('[data-doc-action="delete"]').click();
    await expect(page.locator('#confirm-modal-overlay')).toBeVisible();
    await page.click('#confirm-modal-ok');
    await expect(page.locator('#doc-list li', { hasText: `${tag}_offset` })).toHaveCount(0);
  });

  test('summa maskasi ishlaydi va minus qabul qilinmaydi', async ({ page }) => {
    await page.click('#doc-add-btn');
    await expect(page.locator('#data-modal-overlay')).toBeVisible();

    await page.fill('#doc-field-amount', '1000000');
    await expect(page.locator('#doc-field-amount')).toHaveValue('1 000 000');

    // Yo'nalish alohida maydon bo'lgani uchun summaga minus yozish shart emas
    // (va maska uni baribir olib tashlaydi).
    await page.fill('#doc-field-amount', '-500');
    await expect(page.locator('#doc-field-amount')).toHaveValue('500');
  });
});
