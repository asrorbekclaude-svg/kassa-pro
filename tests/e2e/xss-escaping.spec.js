// Saqlangan XSS (stored XSS) himoyasining regressiya testi.
//
// Ilova ro'yxatlarni innerHTML orqali chizadi, nomlar esa foydalanuvchilar
// kiritadigan ma'lumot. Agar nom ekranlanmasa, hujjat yaratish huquqiga ega
// oddiy xodim nomga skript yozib qo'yishi va u boshqa hamma, jumladan
// adminning brauzerida ishga tushishi mumkin edi (u yerdan /api/users orqali
// o'ziga admin huquqi berish bir qadam). app.js dagi html`` shabloni buni
// oldini oladi - shu test aynan o'sha himoyani qo'riqlaydi.
const { test, expect } = require('@playwright/test');
const { loginContext, Registry } = require('../support/apiHelpers');
const { loginViaUI } = require('../support/uiHelpers');
const { uniqueTag } = require('../support/testTag');

// Ikkita klassik vektor: teg sifatida talqin qilinishi va atributdan
// "chiqib ketish" (qo'shtirnoqni yopib, onerror qo'shish).
const TAG_PAYLOAD = '<img src=x onerror="window.__xssFired=true">';
const ATTR_PAYLOAD = '"><script>window.__xssFired=true</script>';

test.describe('XSS: nomlar HTML sifatida talqin qilinmaydi', () => {
  let api;
  let registry;
  let supplierName;

  test.beforeAll(async ({ playwright, baseURL }) => {
    api = await loginContext(playwright, baseURL);
    registry = new Registry(api);

    supplierName = `${uniqueTag()}_${TAG_PAYLOAD}${ATTR_PAYLOAD}`;
    const res = await api.post('/api/suppliers', { data: { name: supplierName } });
    expect(res.ok()).toBeTruthy();
    registry.track('suppliers', (await res.json()).id);
  });

  test.afterAll(async () => {
    await registry.cleanup();
    await api.dispose();
  });

  test('zararli nomli kontragent matn sifatida chiziladi, skript ishga tushmaydi', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));

    await loginViaUI(page);
    await page.click('.nav-item[data-view="data"]');
    // "Ta'minotchi" tugmasi yig'ilgan <details> guruhi ichida - avval ochamiz.
    await page
      .locator('#data-subtabs .doc-type-group', { has: page.getByText('Kontragentlar', { exact: true }) })
      .locator('summary')
      .click();
    await page.click('#data-subtabs .doc-type-card[data-resource="suppliers"]');

    const row = page.locator('#data-list li', { hasText: supplierName });
    await expect(row).toBeVisible();

    // Nom aynan kiritilganidek, matn sifatida ko'rinadi.
    await expect(row).toContainText(supplierName);

    // Skript ishga tushmagan va payload'dan haqiqiy element yasalmagan.
    expect(await page.evaluate(() => window.__xssFired)).toBeUndefined();
    await expect(page.locator('#data-list img[src="x"]')).toHaveCount(0);
    await expect(page.locator('#data-list script')).toHaveCount(0);
    expect(pageErrors).toEqual([]);
  });
});
