// Test admin account. Never hard-coded: set TEST_ADMIN_LOGIN/TEST_ADMIN_PASSWORD
// in the environment (or .env) before running the suite, so real credentials
// never live in the repo.
const ADMIN_CREDENTIALS = {
  login: process.env.TEST_ADMIN_LOGIN,
  password: process.env.TEST_ADMIN_PASSWORD,
};

if (!ADMIN_CREDENTIALS.login || !ADMIN_CREDENTIALS.password) {
  throw new Error('TEST_ADMIN_LOGIN va TEST_ADMIN_PASSWORD environment o‘zgaruvchilari o‘rnatilishi shart.');
}

// Logs in as admin using a standalone APIRequestContext (own cookie jar),
// for use in test.beforeAll/afterAll hooks where the per-test `request`
// fixture isn't available.
async function loginContext(playwright, baseURL) {
  const context = await playwright.request.newContext({ baseURL });
  const res = await context.post('/api/login', { data: ADMIN_CREDENTIALS });
  if (!res.ok()) {
    const body = await res.text();
    throw new Error(`Admin login failed (${res.status()}): ${body}`);
  }
  return context;
}

// Tracks {route, id} pairs created during a test file and deletes them
// (best-effort, reverse order) so the local dev DB doesn't accumulate
// leftover PWTEST_ rows across runs.
class Registry {
  constructor(request) {
    this.request = request;
    this.items = [];
  }

  track(route, id) {
    this.items.push({ route, id });
    return id;
  }

  async cleanup() {
    for (const { route, id } of this.items.reverse()) {
      try {
        await this.request.delete(`/api/${route}/${id}`);
      } catch {
        // best-effort cleanup only
      }
    }
    this.items = [];
  }
}

module.exports = { ADMIN_CREDENTIALS, loginContext, Registry };
