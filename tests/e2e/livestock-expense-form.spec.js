const { test, expect } = require('@playwright/test');
const { loginViaUI, expandDocGroupAndClick } = require('../support/uiHelpers');
const { loginContext, Registry } = require('../support/apiHelpers');
const { uniqueTag } = require('../support/testTag');

// Partiya xarajati: chapda xarajat, o'ngda partiyalar jadvali; ulush faqat
// belgilangan partiyalarga taqsimlanadi.
test.describe('Hujjatlar: Partiya xarajati form', () => {
  let api;
  let registry;
  let tag;
  const ids = {};

  test.beforeAll(async ({ playwright, baseURL }) => {
    api = await loginContext(playwright, baseURL);
    registry = new Registry(api);
    tag = uniqueTag();
    const users = await (await api.get('/api/users')).json();
    const adminUser = users.find((u) => u.login === 'admin');
    ids.companyId = adminUser.company_id;
    const create = async (route, data) => {
      const res = await api.post(`/api/${route}`, { data });
      expect(res.status(), await res.text()).toBe(201);
      return registry.track(route, (await res.json()).id);
    };
    ids.currencyId = await create('currencies', { name: `${tag}_UZS` });
    ids.branchId = await create('branches', { name: `${tag}_Branch`, parentId: adminUser.company_id });
    ids.regionId = await create('regions', { name: `${tag}_Region`, parentId: ids.branchId });
    const warehouseId = await create('warehouses', { name: `${tag}_W`, parentId: ids.regionId, warehouseType: 'partiya' });
    for (const name of ['A', 'B', 'C']) {
      ids[name] = await create('livestock-batches', {
        animalName: `${tag}_${name}`,
        warehouseId,
        currencyId: ids.currencyId,
        batchType: 'yaylov',
      });
    }
    ids.cashRegisterId = (await (await api.get('/api/my/cash-registers')).json())[0].id;
  });

  test.afterAll(async () => {
    const expenses = await (await api.get('/api/livestock-expenses')).json();
    for (const e of expenses.filter((x) => (x.note || '').startsWith(tag))) await api.delete(`/api/livestock-expenses/${e.id}`);
    await registry.cleanup();
    await api.dispose();
  });

  test('splits the amount only among the checked batches', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await loginViaUI(page);
    await page.click('.nav-item[data-view="documents"]');
    await expandDocGroupAndClick(page, 'Chorvachilik', 'livestock-expense');
    await page.click('#doc-add-btn');
    await expect(page.locator('#data-modal-overlay')).toBeVisible();

    await page.selectOption('#doc-field-company', String(ids.companyId));
    await page.selectOption('#doc-field-branch', String(ids.branchId));
    await page.selectOption('#doc-field-region', String(ids.regionId));
    await page.selectOption('#doc-field-cash', String(ids.cashRegisterId));
    const typeValue = await page.locator('#doc-field-expense-type option:not([value=""])').first().getAttribute('value');
    await page.selectOption('#doc-field-expense-type', typeValue);
    await page.fill('#doc-field-amount', '900');
    await page.fill('#doc-field-note', `${tag}_exp`);

    const rows = page.locator('#doc-field-batches tr');
    await expect(rows).toHaveCount(3);
    await page.locator('#doc-field-batches tr', { hasText: `${tag}_A` }).click();
    await page.locator('#doc-field-batches tr', { hasText: `${tag}_B` }).locator('input').check();
    await expect(page.locator('#doc-field-batches tr', { hasText: `${tag}_A` })).toContainText('450');
    await expect(page.locator('#doc-field-batches tr', { hasText: `${tag}_C` }).locator('.lb-pick-share')).toHaveText('');
    await expect(page.locator('#doc-field-batches-selected')).toHaveText('2 / 3 ta partiya tanlandi');
    await page.screenshot({ path: 'test-results/livestock-expense-form.png' });

    await page.click('.gr-actions button[type="submit"]');
    await expect(page.locator('#data-modal-overlay')).toBeHidden();
    const expense = (await (await api.get('/api/livestock-expenses')).json()).find((e) => e.note === `${tag}_exp`);
    expect(expense.allocations.map((a) => a.batchId).sort()).toEqual([ids.A, ids.B].sort());
    expect(pageErrors).toEqual([]);
  });
});
