const { test, expect } = require('@playwright/test');
const { ADMIN_CREDENTIALS } = require('../support/apiHelpers');
const { uniqueTag } = require('../support/testTag');

// suppliers/customers/individuals share the same shape (name required,
// region + direction optional) and also expose a tg_accounts array used by
// the Telegram bot integration.
const SIMPLE_COUNTERPARTIES = ['suppliers', 'customers', 'individuals'];

test.describe('Counterparties CRUD', () => {
  test.beforeEach(async ({ request }) => {
    const res = await request.post('/api/login', { data: ADMIN_CREDENTIALS });
    expect(res.ok()).toBeTruthy();
  });

  for (const route of SIMPLE_COUNTERPARTIES) {
    test(`${route}: create, list, update, delete round-trip (no parent required)`, async ({ request }) => {
      const tag = uniqueTag();
      const createRes = await request.post(`/api/${route}`, { data: { name: `${tag}_name` } });
      expect(createRes.status(), await createRes.text()).toBe(201);
      const { id } = await createRes.json();

      const list = await (await request.get(`/api/${route}`)).json();
      const created = list.find((r) => r.id === id);
      expect(created).toBeTruthy();
      expect(Array.isArray(created.tg_accounts)).toBe(true);

      const updateRes = await request.put(`/api/${route}/${id}`, { data: { name: `${tag}_updated` } });
      expect(updateRes.status(), await updateRes.text()).toBe(200);

      const updatedList = await (await request.get(`/api/${route}`)).json();
      expect(updatedList.some((r) => r.id === id && r.name === `${tag}_updated`)).toBe(true);

      const deleteRes = await request.delete(`/api/${route}/${id}`);
      expect(deleteRes.status()).toBe(200);

      const finalList = await (await request.get(`/api/${route}`)).json();
      expect(finalList.some((r) => r.id === id)).toBe(false);
    });
  }

  test('investors: sharePercent is required and must be within 0-100', async ({ request }) => {
    const tag = uniqueTag();

    const missingShare = await request.post('/api/investors', { data: { name: `${tag}_inv` } });
    expect(missingShare.status()).toBe(400);

    const outOfRange = await request.post('/api/investors', { data: { name: `${tag}_inv`, sharePercent: 150 } });
    expect(outOfRange.status()).toBe(400);

    const createRes = await request.post('/api/investors', { data: { name: `${tag}_inv`, sharePercent: 25 } });
    expect(createRes.status(), await createRes.text()).toBe(201);
    const { id } = await createRes.json();

    const updateRes = await request.put(`/api/investors/${id}`, { data: { name: `${tag}_inv_updated`, sharePercent: 40 } });
    expect(updateRes.status()).toBe(200);

    const list = await (await request.get('/api/investors')).json();
    const updated = list.find((r) => r.id === id);
    expect(Number(updated.share_percent)).toBe(40);

    const deleteRes = await request.delete(`/api/investors/${id}`);
    expect(deleteRes.status()).toBe(200);
  });
});
