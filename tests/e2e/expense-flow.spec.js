const { test, expect } = require('@playwright/test');
const { loginViaUI, expandDocGroupAndClick } = require('../support/uiHelpers');
const { uniqueTag } = require('../support/testTag');

// Picks the first real (non-placeholder) option of a <select> and selects it -
// used for org-cascade dropdowns (Kompaniya/Filial/Hudud) and Kassa/Xarajat
// turi, so this test works against whatever seed data the local dev DB has.
async function selectFirstRealOption(page, selector) {
  const option = page.locator(`${selector} option:not([value=""])`).first();
  await option.waitFor({ state: 'attached' });
  const value = await option.getAttribute('value');
  await page.selectOption(selector, value);
  return value;
}

test.describe('Hujjatlar: Xarajat (expense) document flow', () => {
  test.beforeEach(async ({ page }) => {
    await loginViaUI(page);
    await page.click('.nav-item[data-view="documents"]');
  });

  test('create, edit and delete an expense document end-to-end', async ({ page }) => {
    const tag = uniqueTag();

    await expandDocGroupAndClick(page, 'Kassa', 'expense');
    await expect(page.locator('#doc-panel-title')).toHaveText('Xarajat');

    await page.click('#doc-add-btn');
    await expect(page.locator('#data-modal-overlay')).toBeVisible();

    await selectFirstRealOption(page, '#doc-field-company');
    await selectFirstRealOption(page, '#doc-field-branch');
    await selectFirstRealOption(page, '#doc-field-region');
    await selectFirstRealOption(page, '#doc-field-cash');
    await selectFirstRealOption(page, '#doc-field-expense-type');

    await page.fill('#doc-field-amount', '12345');
    await page.fill('#doc-field-note', `${tag}_note`);

    await page.click('#data-form-submit');
    await expect(page.locator('#data-modal-overlay')).toBeHidden();

    const row = page.locator('#doc-list li', { hasText: `${tag}_note` });
    await expect(row).toBeVisible();

    // edit: change the note, verify the row reflects it
    await row.locator('[data-doc-action="edit"]').click();
    await expect(page.locator('#data-modal-overlay')).toBeVisible();
    await page.fill('#doc-field-note', `${tag}_note_updated`);
    await page.click('#data-form-submit');
    await expect(page.locator('#data-modal-overlay')).toBeHidden();

    await expect(page.locator('#doc-list li', { hasText: `${tag}_note` }).first()).toContainText(`${tag}_note_updated`);

    // delete: confirm modal, then the row disappears
    const updatedRow = page.locator('#doc-list li', { hasText: `${tag}_note_updated` });
    await updatedRow.locator('[data-doc-action="delete"]').click();
    await expect(page.locator('#confirm-modal-overlay')).toBeVisible();
    await page.click('#confirm-modal-ok');
    await expect(page.locator('#doc-list li', { hasText: `${tag}_note_updated` })).toHaveCount(0);
  });

  test('canceling the add form discards changes', async ({ page }) => {
    const tag = uniqueTag();
    await expandDocGroupAndClick(page, 'Kassa', 'expense');
    await page.click('#doc-add-btn');
    await page.fill('#doc-field-note', `${tag}_cancelled`);
    await page.click('#data-form-cancel');
    await expect(page.locator('#data-modal-overlay')).toBeHidden();
    await expect(page.locator('#doc-list li', { hasText: `${tag}_cancelled` })).toHaveCount(0);
  });
});
