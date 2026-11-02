const { test, expect } = require('@playwright/test');
const { loginContext, Registry } = require('../support/apiHelpers');
const { uniqueTag } = require('../support/testTag');

// Builds its own currency -> company -> branch -> region -> cash-register
// chain so it never depends on (or corrupts) pre-existing dev data, then
// exercises the Kirim/Chiqim (cash-transactions) document CRUD on top of it.
test.describe.configure({ mode: 'serial' });

// Grants/restores the admin user's cash-register assignments. Admin still has
// requireDocPermission bypass, but isCashRegisterAllowedForUser() is a
// separate check with no admin bypass: if user_cash_registers has ANY rows
// for a user, they're restricted to exactly those registers. The local admin
// account is pre-assigned to the seed cash registers, so a freshly-created
// test register must be granted explicitly before it can be transacted on.
function buildUserPayload(user, cashRegisterIds) {
  return {
    displayName: user.display_name,
    companyId: user.company_id,
    branchId: user.branch_id,
    regionId: user.region_id,
    warehouseId: user.warehouse_id,
    cashRegisterIds,
    isAdmin: user.is_admin,
    canCreateDocuments: user.can_create_documents,
    canEditDocuments: user.can_edit_documents,
    canDeleteDocuments: user.can_delete_documents,
  };
}

test.describe('Org hierarchy + cash transactions', () => {
  let api;
  let registry;
  let tag;
  let adminUser;
  let originalCashRegisterIds;
  const ids = {};

  test.beforeAll(async ({ playwright, baseURL }) => {
    api = await loginContext(playwright, baseURL);
    registry = new Registry(api);
    tag = uniqueTag();

    const users = await (await api.get('/api/users')).json();
    adminUser = users.find((u) => u.login === 'admin');
    originalCashRegisterIds = (adminUser.cash_registers || []).map((c) => c.id);
  });

  test.afterAll(async () => {
    if (adminUser) {
      await api.put(`/api/users/${adminUser.id}`, { data: buildUserPayload(adminUser, originalCashRegisterIds) });
    }
    await registry.cleanup();
    await api.dispose();
  });

  test('build org hierarchy: currency -> branch -> region under my own company (company creation is forbidden)', async () => {
    const currencyRes = await api.post('/api/currencies', { data: { name: `${tag}_UZS` } });
    expect(currencyRes.status(), await currencyRes.text()).toBe(201);
    ids.currencyId = registry.track('currencies', (await currencyRes.json()).id);

    // A company-bound admin may no longer create companies: they could never
    // see or clean up what they created (GET is scoped to their own company),
    // so every attempt just left orphaned rows behind. Companies are now
    // created only by a platform operator, or by the sign-up flow. See
    // registerLookupResource orgScope 'companySelf' in server.js.
    const companyRes = await api.post('/api/companies', { data: { name: `${tag}_Company`, parentId: ids.currencyId } });
    expect(companyRes.status(), await companyRes.text()).toBe(403);

    // Branch/region for the rest of this suite are built under the admin's
    // OWN company, so every later create/read/update/delete stays within its
    // isolation scope.
    const branchRes = await api.post('/api/branches', { data: { name: `${tag}_Branch`, parentId: adminUser.company_id } });
    expect(branchRes.status(), await branchRes.text()).toBe(201);
    ids.branchId = registry.track('branches', (await branchRes.json()).id);

    const regionRes = await api.post('/api/regions', { data: { name: `${tag}_Region`, parentId: ids.branchId } });
    expect(regionRes.status(), await regionRes.text()).toBe(201);
    ids.regionId = registry.track('regions', (await regionRes.json()).id);
  });

  test('create a cash register on top of the hierarchy', async () => {
    const typeRes = await api.post('/api/cash-register-types', { data: { name: `${tag}_CRType` } });
    expect(typeRes.status(), await typeRes.text()).toBe(201);
    ids.cashRegisterTypeId = registry.track('cash-register-types', (await typeRes.json()).id);

    const crRes = await api.post('/api/cash-registers', {
      data: { name: `${tag}_Register`, currencyId: ids.currencyId, cashRegisterTypeId: ids.cashRegisterTypeId, openingBalance: 0 },
    });
    expect(crRes.status(), await crRes.text()).toBe(201);
    ids.cashRegisterId = registry.track('cash-registers', (await crRes.json()).id);

    const grantRes = await api.put(`/api/users/${adminUser.id}`, {
      data: buildUserPayload(adminUser, [...originalCashRegisterIds, ids.cashRegisterId]),
    });
    expect(grantRes.status(), await grantRes.text()).toBe(200);
  });

  test('rejects an invalid transaction payload', async () => {
    const res = await api.post('/api/cash-transactions', { data: { docType: 'kirim' } });
    expect(res.status()).toBe(400);
  });

  test('create, list, update, delete a kirim (income) transaction', async () => {
    const today = new Date().toISOString().slice(0, 10);

    const createRes = await api.post('/api/cash-transactions', {
      data: {
        docType: 'kirim',
        transactionDate: today,
        cashRegisterId: ids.cashRegisterId,
        regionId: ids.regionId,
        amount: 150000,
        note: `${tag}_income`,
      },
    });
    expect(createRes.status(), await createRes.text()).toBe(201);
    const txId = (await createRes.json()).id;

    const rows = await (await api.get('/api/cash-transactions')).json();
    const created = rows.find((r) => r.id === txId);
    expect(created).toBeTruthy();
    expect(Number(created.amount)).toBe(150000);

    const updateRes = await api.put(`/api/cash-transactions/${txId}`, {
      data: {
        docType: 'kirim',
        transactionDate: today,
        cashRegisterId: ids.cashRegisterId,
        regionId: ids.regionId,
        amount: 200000,
        note: `${tag}_income_updated`,
      },
    });
    expect(updateRes.status(), await updateRes.text()).toBe(200);

    const rowsAfterUpdate = await (await api.get('/api/cash-transactions')).json();
    const updated = rowsAfterUpdate.find((r) => r.id === txId);
    expect(Number(updated.amount)).toBe(200000);
    expect(updated.note).toBe(`${tag}_income_updated`);

    const deleteRes = await api.delete(`/api/cash-transactions/${txId}`);
    expect(deleteRes.status()).toBe(200);

    const rowsAfterDelete = await (await api.get('/api/cash-transactions')).json();
    expect(rowsAfterDelete.some((r) => r.id === txId)).toBe(false);
  });

  test('a chiqim (expense-cash) transaction reduces the cash register balance', async () => {
    const before = (await (await api.get('/api/cash-registers')).json()).find((r) => r.id === ids.cashRegisterId);
    expect(before).toBeTruthy();

    const createRes = await api.post('/api/cash-transactions', {
      data: {
        docType: 'chiqim',
        transactionDate: new Date().toISOString().slice(0, 10),
        cashRegisterId: ids.cashRegisterId,
        regionId: ids.regionId,
        amount: 50000,
        note: `${tag}_expense`,
      },
    });
    expect(createRes.status(), await createRes.text()).toBe(201);
    registry.track('cash-transactions', (await createRes.json()).id);

    const after = (await (await api.get('/api/cash-registers')).json()).find((r) => r.id === ids.cashRegisterId);
    expect(Number(after.current_balance)).toBe(Number(before.current_balance) - 50000);
  });
});
