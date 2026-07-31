const { test, expect } = require('@playwright/test');
const { ADMIN_CREDENTIALS } = require('../support/apiHelpers');
const { uniqueTag } = require('../support/testTag');

// Resources registered via registerLookupResource() in server.js that need no
// parent/extra required fields - a plain {name} round-trip fully exercises
// their generic GET/POST/PUT/DELETE handlers.
const SIMPLE_RESOURCES = ['currencies', 'directions', 'brands', 'units', 'fixed-asset-types', 'cash-register-types', 'expense-types'];

test.describe('Lookup resources CRUD (no required parent)', () => {
  test.beforeEach(async ({ request }) => {
    const res = await request.post('/api/login', { data: ADMIN_CREDENTIALS });
    expect(res.ok()).toBeTruthy();
  });

  for (const route of SIMPLE_RESOURCES) {
    test(`${route}: create, list, update, delete round-trip`, async ({ request }) => {
      const tag = uniqueTag();
      const createName = `${tag}_create`;
      const updateName = `${tag}_update`;

      const createRes = await request.post(`/api/${route}`, { data: { name: createName } });
      expect(createRes.status(), await createRes.text()).toBe(201);
      const { id } = await createRes.json();
      expect(id).toBeTruthy();

      const rowsAfterCreate = await (await request.get(`/api/${route}`)).json();
      expect(rowsAfterCreate.some((r) => r.id === id && r.name === createName)).toBe(true);

      const updateRes = await request.put(`/api/${route}/${id}`, { data: { name: updateName } });
      expect(updateRes.status(), await updateRes.text()).toBe(200);

      const rowsAfterUpdate = await (await request.get(`/api/${route}`)).json();
      expect(rowsAfterUpdate.some((r) => r.id === id && r.name === updateName)).toBe(true);

      const deleteRes = await request.delete(`/api/${route}/${id}`);
      expect(deleteRes.status(), await deleteRes.text()).toBe(200);

      const rowsAfterDelete = await (await request.get(`/api/${route}`)).json();
      expect(rowsAfterDelete.some((r) => r.id === id)).toBe(false);
    });
  }

  test('create without a name is rejected with 400', async ({ request }) => {
    const res = await request.post('/api/currencies', { data: {} });
    expect(res.status()).toBe(400);
  });

  test('branches: creating without required parent company is rejected with 400', async ({ request }) => {
    const res = await request.post('/api/branches', { data: { name: uniqueTag() } });
    expect(res.status()).toBe(400);
  });
});
