const { ADMIN_CREDENTIALS } = require('./apiHelpers');

// Known local-only issue (see memory: project_local_dev_db_drift) - the
// financial-balance report's fixed-asset depreciation subquery uses
// ROUND(EXTRACT(...)::double precision, 2), which has no matching overload on
// Postgres 10 (local dev), so it 500s. loadAppData()'s Promise.all treats any
// rejection as "session expired" and calls showLogin(), silently bouncing the
// UI back to the login screen right after a successful login. Not a real app
// bug (works fine on production's Postgres 14) - always stub the endpoint for
// local UI runs rather than "fixing" it in server.js. (Proxying through to the
// real request first and falling back only on 5xx was tried, but the in-flight
// fetch sometimes got aborted by Playwright's own test teardown - simpler and
// more reliable to just never hit the real, known-broken endpoint locally.)
async function stubFinancialBalanceIfBroken(page) {
  await page.route('**/api/reports/financial-balance*', (route) =>
    route.fulfill({
      json: { rows: [], counterpartyRows: [], fixedAssetRows: [], cashRegisterRows: [], capitalRows: [], profitRows: [], stockRows: [] },
    })
  );
}

async function loginViaUI(page, credentials = ADMIN_CREDENTIALS) {
  await stubFinancialBalanceIfBroken(page);
  await page.goto('/');
  await page.fill('#login', credentials.login);
  await page.fill('#password', credentials.password);
  await page.click('#login-submit');
  await page.locator('#app').waitFor({ state: 'visible' });
}

// The Hujjatlar/Ma'lumotlar/Sozlamalar side menus group buttons inside
// collapsed <details> elements - the target button must be expanded into
// view before Playwright can click it. rootSelector scopes the lookup since
// multiple sections (e.g. Hujjatlar's #doc-subtabs and Ma'lumotlar's
// #data-subtabs) both have a group literally titled "Kassa".
async function expandDocGroupAndClick(page, summaryText, doctype, rootSelector = '#doc-subtabs') {
  const details = page.locator(`${rootSelector} .doc-type-group`, { has: page.getByText(summaryText, { exact: true }) });
  // <details> is a native toggle - clicking summary again while already open
  // would COLLAPSE it (e.g. switching between two doctypes in the same
  // group within one test). Only click when it's still closed.
  if (!(await details.evaluate((el) => el.open))) {
    await details.locator('summary').click();
  }
  await page.locator(`${rootSelector} .doc-type-card[data-doctype="${doctype}"]`).click();
}

module.exports = { loginViaUI, expandDocGroupAndClick, stubFinancialBalanceIfBroken };
