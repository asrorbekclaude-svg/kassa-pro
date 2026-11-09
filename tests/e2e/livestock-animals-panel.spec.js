const { test, expect } = require('@playwright/test');
const { loginViaUI, expandDocGroupAndClick } = require('../support/uiHelpers');
const { loginContext, Registry } = require('../support/apiHelpers');
const { uniqueTag } = require('../support/testTag');

// Hayvon kirimi formasi (har qatorda bitta hayvon + narx) -> Ma'lumotlar >
// Partiyalar oynasidagi panel: yaylovga chiqarish -> qo'chqorga qo'yish ->
// Dashboard ogohlantirishi -> tug'ish.
test.describe('Hayvon kirimi va Partiya paneli', () => {
  let api;
  let registry;
  let tag;
  let batchId;
  let supplierId;
  const cards = {};

  test.beforeAll(async ({ playwright, baseURL }) => {
    api = await loginContext(playwright, baseURL);
    registry = new Registry(api);
    tag = uniqueTag();
    const users = await (await api.get('/api/users')).json();
    const adminUser = users.find((u) => u.login === 'admin');
    const create = async (route, data) => {
      const res = await api.post(`/api/${route}`, { data });
      expect(res.status(), await res.text()).toBe(201);
      return registry.track(route, (await res.json()).id);
    };
    const currencyId = await create('currencies', { name: `${tag}_UZS` });
    const branchId = await create('branches', { name: `${tag}_Branch`, parentId: adminUser.company_id });
    const regionId = await create('regions', { name: `${tag}_Region`, parentId: branchId });
    const warehouseId = await create('warehouses', { name: `${tag}_W`, parentId: regionId, warehouseType: 'partiya' });
    supplierId = await create('suppliers', { name: `${tag}_S`, parentId: regionId });
    batchId = await create('livestock-batches', { animalName: `${tag}_Qoy`, warehouseId, currencyId, batchType: 'yaylov' });
    for (const [number, sex] of [['1001', 'qoy'], ['1002', 'qoy'], ['R7', 'qochqor']]) {
      const res = await api.post('/api/livestock-animals', { data: { name: `Nom${number}`, tagNumber: `${tag}-${number}`, sex } });
      expect(res.status(), await res.text()).toBe(201);
      cards[number] = (await res.json()).id;
    }
  });

  test.afterAll(async () => {
    const matings = await (await api.get(`/api/livestock-batches/${batchId}/matings`)).json();
    for (const mating of matings) await api.delete(`/api/livestock-matings/${mating.id}`);
    const receipts = await (await api.get(`/api/livestock-receipts?batchId=${batchId}`)).json();
    for (const receipt of receipts) await api.delete(`/api/livestock-receipts/${receipt.id}`);
    const allCards = await (await api.get('/api/livestock-animals')).json();
    for (const card of allCards.filter((c) => c.tag_number.startsWith(`${tag}-`))) {
      await api.delete(`/api/livestock-animals/${card.id}`);
    }
    await registry.cleanup();
    await api.dispose();
  });

  test('receives animals one by one, then pastures, mates and records a birth', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));

    await loginViaUI(page);
    await page.click('.nav-item[data-view="documents"]');
    await expandDocGroupAndClick(page, 'Chorvachilik', 'livestock-receipt');
    await expect(page.locator('#doc-panel-title')).toHaveText('Hayvon kirimi');
    await page.click('#doc-add-btn');
    await expect(page.locator('#data-modal-overlay')).toBeVisible();

    await page.selectOption('#doc-field-batch', String(batchId));
    await page.selectOption('#doc-field-supplier', String(supplierId));
    const lines = [['1001', '1000'], ['1002', '1000'], ['R7', '2500']];
    for (const [index, [number, price]] of lines.entries()) {
      if (index > 0) await page.click('#doc-field-receipt-add');
      await page.selectOption(`[data-line-animal="${index}"]`, String(cards[number]));
      await page.fill(`[data-line-price="${index}"]`, price);
    }
    await expect(page.locator('#doc-field-head-total')).toHaveValue('3 bosh');
    await expect(page.locator('#doc-field-total')).toHaveValue('4 500');

    // Kirimdan chiqmasdan yangi hayvon: raqamni dastur beradi, karta yangi qatorga tushadi.
    await page.click('#doc-field-receipt-create');
    await expect(page.locator('#inline-create-modal-overlay')).toBeVisible();
    await expect(page.locator('#inline-field-tagNumber')).not.toHaveValue('');
    await page.fill('#inline-field-tagNumber', `${tag}-N9`);
    await page.fill('#inline-field-name', 'NomN9');
    await page.click('#inline-create-form-submit');
    await expect(page.locator('#inline-create-modal-overlay')).toBeHidden();
    await expect(page.locator('[data-line-animal="3"] option:checked')).toContainText(`${tag}-N9`);
    await page.fill('[data-line-price="3"]', '700');
    await expect(page.locator('#doc-field-head-total')).toHaveValue('4 bosh');
    await expect(page.locator('#doc-field-total')).toHaveValue('5 200');
    await page.screenshot({ path: 'test-results/livestock-receipt-form.png' });
    await page.click('.gr-actions button[type="submit"]');
    await expect(page.locator('#data-modal-overlay')).toBeHidden();
    const receiptRow = page.locator('#doc-list li', { hasText: `${tag}_Qoy` });
    await expect(receiptRow).toContainText('4 bosh');
    await expect(receiptRow).toContainText(`${tag}-1001`);

    await page.click('.nav-item[data-view="data"]');
    await page
      .locator('#data-subtabs .doc-type-group', { has: page.getByText('Chorvachilik', { exact: true }) })
      .locator('summary')
      .click();
    await page.click('#data-subtabs .doc-type-card[data-resource="livestock-batches"]');
    const batchRow = page.locator('#data-list li', { hasText: `${tag}_Qoy` });
    await expect(batchRow).toContainText('4/4 bosh');
    await batchRow.locator('[data-action="edit"]').click();
    const panel = page.locator('.livestock-panel');
    await expect(panel.locator('[data-role="animals"]')).toContainText(`${tag}-1001`);
    await expect(panel.locator('[data-role="cost-warning"]')).toHaveText('');

    await panel.locator('li', { hasText: `${tag}-1001` }).locator('input[type="checkbox"]').check();
    await page.fill('#pasture-name', 'Togoldi');
    await panel.locator('[data-action="pasture-on"]').click();
    await expect(panel.locator('li', { hasText: `${tag}-1001` })).toContainText('Togoldi');

    await page.reload();

    // Qochirish hujjati: partiya, qo'chqor, sana; qo'ylar jadvaldan tanlanadi.
    await page.click('.nav-item[data-view="documents"]');
    await expandDocGroupAndClick(page, 'Chorvachilik', 'livestock-mating');
    await expect(page.locator('#doc-panel-title')).toHaveText('Qochirish');
    await page.click('#doc-add-btn');
    await page.selectOption('#doc-field-batch', String(batchId));
    await page.selectOption('#doc-field-ram', String(cards.R7));
    await page.fill('#doc-field-expected', new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10));
    await page.locator('#doc-field-ewes tr', { hasText: `${tag}-1001` }).click();
    await expect(page.locator('#doc-field-ewes-selected')).toHaveText("1 / 3 ta qo'y tanlandi");
    await page.screenshot({ path: 'test-results/livestock-mating-form.png' });
    await page.click('.gr-actions button[type="submit"]');
    await expect(page.locator('#data-modal-overlay')).toBeHidden();
    await expect(page.locator('#doc-list li', { hasText: `${tag}-1001` })).toContainText("Bo'g'oz");

    // Dashboard'dagi "Diqqat talab qiladi" bloki 2026-11-09 da olib tashlandi -
    // tug'ish ogohlantirishi endi to'g'ridan-to'g'ri API orqali tekshiriladi.
    const alerts = await (await page.request.get('/api/livestock-birth-alerts')).json();
    expect(alerts.some((row) => row.ewe_tag === `${tag}-1001`)).toBe(true);

    // Tug'ish hujjati: bo'g'oz qo'y tanlanadi, qo'zilar jadvalga yoziladi.
    await page.click('.nav-item[data-view="documents"]');
    await expandDocGroupAndClick(page, 'Chorvachilik', 'livestock-birth');
    await page.click('#doc-add-btn');
    const matingValue = await page.locator('#doc-field-mating option', { hasText: `${tag}-1001` }).getAttribute('value');
    await page.selectOption('#doc-field-mating', matingValue);
    await page.locator('#doc-field-lambs [data-lamb="tag"]').fill(`${tag}-5001`);
    await page.locator('#doc-field-lambs [data-lamb="weight"]').fill('3.2');
    await page.click('#doc-field-lamb-add');
    await page.locator('#doc-field-lambs tr').nth(1).locator('[data-lamb="sex"]').selectOption('qochqor');
    await page.screenshot({ path: 'test-results/livestock-birth-form.png' });
    await page.click('.gr-actions button[type="submit"]');
    await expect(page.locator('#data-modal-overlay')).toBeHidden();
    const birthRow = page.locator('#doc-list li', { hasText: `${tag}-1001` });
    await expect(birthRow).toContainText("2 ta qo'zi");
    await expect(birthRow).toContainText(`${tag}-5001`);

    await page.click('.nav-item[data-view="data"]');
    const group = page.locator('#data-subtabs .doc-type-group', { has: page.getByText('Chorvachilik', { exact: true }) });
    if (!(await group.evaluate((el) => el.open))) await group.locator('summary').click();
    await page.click('#data-subtabs .doc-type-card[data-resource="livestock-batches"]');
    await page.locator('#data-list li', { hasText: `${tag}_Qoy` }).locator('[data-action="edit"]').click();
    await expect(panel.locator('[data-role="lambs"]')).toContainText(`${tag}-5001`);
    await expect(panel.locator('.livestock-mating')).toContainText(`${tag}-5001`);
    await page.screenshot({ path: 'test-results/livestock-birth.png', fullPage: true });

    expect(pageErrors).toEqual([]);
  });
});
