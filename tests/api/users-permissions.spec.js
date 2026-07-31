const { test, expect } = require('@playwright/test');
const { ADMIN_CREDENTIALS, loginContext } = require('../support/apiHelpers');
const { uniqueTag } = require('../support/testTag');

test.describe('Users & permissions', () => {
  test('admin can list users and the seeded admin account is present', async ({ request }) => {
    const loginRes = await request.post('/api/login', { data: ADMIN_CREDENTIALS });
    expect(loginRes.status()).toBe(200);

    const usersRes = await request.get('/api/users');
    expect(usersRes.status()).toBe(200);
    const users = await usersRes.json();
    expect(users.some((u) => u.login === 'admin' && u.is_admin === true)).toBe(true);
  });

  test('a user with no permissions gets 403 on admin routes and on document mutations', async ({ request, playwright, baseURL }) => {
    const tag = uniqueTag();
    const admin = await loginContext(playwright, baseURL);
    let newUserId;

    try {
      const createRes = await admin.post('/api/users', {
        data: {
          login: `${tag}_limited`,
          password: 'TestPass123!',
          displayName: `${tag}_limited`,
          isAdmin: false,
          canCreateDocuments: false,
          canEditDocuments: false,
          canDeleteDocuments: false,
        },
      });
      expect(createRes.status(), await createRes.text()).toBe(201);
      newUserId = (await createRes.json()).id;

      const loginRes = await request.post('/api/login', { data: { login: `${tag}_limited`, password: 'TestPass123!' } });
      expect(loginRes.status()).toBe(200);

      const usersRes = await request.get('/api/users');
      expect(usersRes.status()).toBe(403);

      const createCurrencyRes = await request.post('/api/currencies', { data: { name: `${tag}_shouldfail` } });
      expect(createCurrencyRes.status()).toBe(403);

      // requireAuth-only (read) endpoints should still work for a plain logged-in user.
      const sessionRes = await request.get('/api/session');
      expect((await sessionRes.json()).authenticated).toBe(true);
      const currenciesListRes = await request.get('/api/currencies');
      expect(currenciesListRes.status()).toBe(200);
    } finally {
      if (newUserId) await admin.delete(`/api/users/${newUserId}`);
      await admin.dispose();
    }
  });
});
