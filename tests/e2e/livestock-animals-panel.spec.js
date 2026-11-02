const { test, expect } = require('@playwright/test');
const { loginViaUI, expandDocGroupAndClick } = require('../support/uiHelpers');
const { loginContext, Registry } = require('../support/apiHelpers');
const { uniqueTag } = require('../support/testTag');

// Partiya oynasidagi hayvonlar paneli: raqam qo'shish -> yaylovga chiqarish ->
// qo'chqorga qo'yish -> Dashboard ogohlantirishi -> tug'ish.
test.describe('Hujjatlar: Partiya animals panel', () => {
  let api;
  let registry;
  let tag;
  let batchId;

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
    const supplierId = await create('suppliers', { name: `${tag}_S`, parentId: regionId });
    const batchRes = await api.post('/api/livestock-batches', {
      data: {
        transactionDate: new Date().toISOString().slice(0, 10),
        warehouseId,
        regionId,
        supplierId,
        currencyId,
        animalName: `${tag}_Qoy`,
        headCount: 5,
        purchaseAmount: 500,
        batchType: 'yaylov',
      },
    });
    expect(batchRes.status(), await batchRes.text()).toBe(201);
    batchId = (await batchRes.json()).id;
    for (const [number, sex] of [['1001', 'qoy'], ['1002', 'qoy'], ['R7', 'qochqor']]) {
      await create('livestock-animals', { name: `Nom${number}`, tagNumber: `${tag}-${number}`, sex });
    }
  });

  test.afterAll(async () => {
    await api.delete(`/api/livestock-batches/${batchId}`);
    await registry.cleanup();
    await api.dispose();
  });

  test('numbers animals, releases to pasture, mates and records a birth', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));

    await loginViaUI(page);
    await page.click('.nav-item[data-view="documents"]');
    await expandDocGroupAndClick(page, 'Chorvachilik', 'livestock-batch');
    await page.locator('li', { hasText: `${tag}_Qoy` }).locator('[data-doc-action="edit"]').click();
    const panel = page.locator('.livestock-panel');
    await expect(panel).toBeVisible();

    for (const number of ['1001', '1002', 'R7']) {
      await page.locator('#animal-pick').selectOption({ label: new RegExp(`${tag}-${number}`) }).catch(async () => {
        const value = await page.locator('#animal-pick option', { hasText: `${tag}-${number}` }).getAttribute('value');
        await page.selectOption('#animal-pick', value);
      });
      await page.fill('#animal-price', '1000');
      await panel.locator('[data-action="add"]').click();
      await expect(panel.locator('[data-role="animals"]')).toContainText(`${tag}-${number}`);
    }

    await panel.locator('[data-price-id]').first().fill('1200');
    await panel.locator('[data-action="save-prices"]').click();
    await expect(panel.locator('[data-role="animals"]')).toContainText('1 200');

    await panel.locator('li', { hasText: `${tag}-1001` }).locator('input[type="checkbox"]').check();
    await page.fill('#pasture-name', 'Togoldi');
    await panel.locator('[data-action="pasture-on"]').click();
    await expect(panel.locator('li', { hasText: `${tag}-1001` })).toContainText('Togoldi');

    await panel.locator('li', { hasText: `${tag}-1001` }).locator('input[type="checkbox"]').check();
    await page.selectOption('#mating-ram', { label: `${tag}-R7 (NomR7)` });
    await page.fill('#mating-expected', new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10));
    await panel.locator('[data-action="mate"]').click();
    await expect(panel.locator('.livestock-mating')).toContainText(`${tag}-1001`);
    await page.screenshot({ path: 'test-results/livestock-panel.png', fullPage: true });

    await page.reload();
    await page.click('.nav-item[data-view="dashboard"]');
    await expect(page.locator('#dashboard-attention-list')).toContainText(`${tag}-1001 · ${tag}_Qoy`);
    await page.screenshot({ path: 'test-results/livestock-dashboard.png' });

    await page.click('.nav-item[data-view="documents"]');
    await expandDocGroupAndClick(page, 'Chorvachilik', 'livestock-batch');
    await page.locator('li', { hasText: `${tag}_Qoy` }).locator('[data-doc-action="edit"]').click();
    await panel.locator('[data-birth]').click();
    await panel.locator('[data-field="female"]').fill('5001');
    await panel.locator('[data-birth-save]').click();
    await expect(panel.locator('.livestock-mating')).toContainText('5001');

    expect(pageErrors).toEqual([]);
  });
});
