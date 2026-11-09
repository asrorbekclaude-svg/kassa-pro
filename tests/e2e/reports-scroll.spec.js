const { test, expect } = require('@playwright/test');
const { loginViaUI, stubFinancialBalanceIfBroken } = require('../support/uiHelpers');

// Hisobotlar va Sozlamalar: uzun kontentda butun sahifa emas, faqat o'ng
// panel aylanadi - chap menyu doim joyida qoladi.
const REPORT_TABS = ['balance', 'cashflow', 'livestock', 'breeding', 'animals', 'product-ledger', 'cash-ledger', 'other'];

async function scrollState(page, scrollerSelector) {
  return page.evaluate((selector) => {
    const scroller = document.querySelector(selector);
    const filler = document.createElement('div');
    filler.style.height = '3000px';
    filler.dataset.scrollFiller = '1';
    scroller.appendChild(filler);
    const doc = document.scrollingElement;
    const result = {
      pageScrolls: doc.scrollHeight > doc.clientHeight + 2,
      innerScrolls: scroller.scrollHeight > scroller.clientHeight,
    };
    filler.remove();
    return result;
  }, scrollerSelector);
}

test.describe('Scroll: Hisobotlar va Sozlamalar', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 640 });
    await stubFinancialBalanceIfBroken(page);
    await loginViaUI(page);
  });

  test('every report scrolls inside its panel', async ({ page }) => {
    await page.click('.nav-item[data-view="reports"]');
    for (const tab of REPORT_TABS) {
      await page.click(`#reports-subtabs [data-report="${tab}"]`);
      await expect(page.locator(`#reports-${tab}-panel`)).toBeVisible();
      const state = await scrollState(page, `#reports-${tab}-panel`);
      expect(state, tab).toEqual({ pageScrolls: false, innerScrolls: true });
    }
  });

  test('settings list scrolls inside, not the page', async ({ page }) => {
    await page.click('.nav-item[data-view="settings"]');
    const list = page.locator('#view-settings .documents-main .data-list');
    await expect(list).toBeAttached();
    const state = await scrollState(page, '#view-settings .documents-main .data-list');
    expect(state).toEqual({ pageScrolls: false, innerScrolls: true });
  });
});
