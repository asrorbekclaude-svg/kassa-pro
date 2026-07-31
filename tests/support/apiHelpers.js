// Demo admin account documented in index.html's login screen.
const ADMIN_CREDENTIALS = { login: 'admin', password: '1234' };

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
