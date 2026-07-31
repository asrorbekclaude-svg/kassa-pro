const { test, expect } = require('@playwright/test');
const { ADMIN_CREDENTIALS } = require('../support/apiHelpers');

test.describe('Auth', () => {
  test('unauthenticated session check reports authenticated:false', async ({ request }) => {
    const res = await request.get('/api/session');
    expect(res.status()).toBe(200);
    expect((await res.json()).authenticated).toBe(false);
  });

  test('wrong password is rejected with 401', async ({ request }) => {
    const res = await request.post('/api/login', { data: { login: 'admin', password: 'wrong-password-xyz' } });
    expect(res.status()).toBe(401);
    expect((await res.json()).error).toBeTruthy();
  });

  test('missing credentials are rejected with 400', async ({ request }) => {
    const res = await request.post('/api/login', { data: { login: 'admin' } });
    expect(res.status()).toBe(400);
  });

  test('protected endpoint requires auth', async ({ request }) => {
    const res = await request.get('/api/cash-transactions');
    expect(res.status()).toBe(401);
  });

  test('admin-only endpoint requires auth too', async ({ request }) => {
    const res = await request.get('/api/users');
    expect(res.status()).toBe(401);
  });

  test('valid admin login persists a session cookie until logout', async ({ request }) => {
    const loginRes = await request.post('/api/login', { data: ADMIN_CREDENTIALS });
    expect(loginRes.status()).toBe(200);
    const loginBody = await loginRes.json();
    expect(loginBody.displayName).toBeTruthy();
    expect(loginBody.profile).toBeTruthy();

    const sessionRes = await request.get('/api/session');
    const sessionBody = await sessionRes.json();
    expect(sessionBody.authenticated).toBe(true);
    expect(sessionBody.displayName).toBe(loginBody.displayName);

    const protectedRes = await request.get('/api/cash-transactions');
    expect(protectedRes.status()).toBe(200);

    const logoutRes = await request.post('/api/logout');
    expect(logoutRes.status()).toBe(200);
    expect((await logoutRes.json()).ok).toBe(true);

    const afterLogoutSession = await request.get('/api/session');
    expect((await afterLogoutSession.json()).authenticated).toBe(false);

    const afterLogoutProtected = await request.get('/api/cash-transactions');
    expect(afterLogoutProtected.status()).toBe(401);
  });
});
