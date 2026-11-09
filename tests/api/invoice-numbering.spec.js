const { test, expect } = require('@playwright/test');
const { loginContext } = require('../support/apiHelpers');

// Har bir hujjat turi o'z "Faktura raqami" ketma-ketligidan foydalanadi.
// "Kapital kirim" avval Xarajat bilan bitta ketma-ketlikni baham ko'rar edi:
// bitta Xarajat yozilsa, keyingi Kapital kirim raqami ham surilib ketardi.
test.describe.configure({ mode: 'serial' });

test.describe('Faktura raqami: har bir tur alohida', () => {
  let api;

  test.beforeAll(async ({ playwright, baseURL }) => {
    api = await loginContext(playwright, baseURL);
  });

  test.afterAll(async () => {
    await api.dispose();
  });

  async function nextNumber(docType) {
    const res = await api.get(`/api/next-invoice-number?docType=${docType}`);
    expect(res.status(), await res.text()).toBe(200);
    return (await res.json()).invoiceNumber;
  }

  test('Kapital kirim va Xarajat bir-birining raqamini surmaydi', async () => {
    const expense1 = await nextNumber('expense');
    const capital1 = await nextNumber('capital-contribution');
    const expense2 = await nextNumber('expense');
    const capital2 = await nextNumber('capital-contribution');

    // Oradagi Kapital kirim chaqiruvi Xarajat ketma-ketligiga tegmaydi.
    expect(expense2).toBe(expense1 + 1);
    expect(capital2).toBe(capital1 + 1);
  });

  test('har bir hujjat turi o‘z ketma-ketligiga ega', async () => {
    const docTypes = [
      'payment-supplier',
      'payment-customer',
      'payment-individual',
      'payment-investor',
      'expense',
      'capital-contribution',
      'opening-balance',
      'opening-debt',
      'goods-receipt',
      'sale',
      'livestock-receipt',
      'cash-conversion',
    ];
    // Har bir turdan ketma-ket ikkita raqam olinadi: ikkinchisi birinchisidan
    // aynan 1 ta katta bo'lishi kerak - ya'ni oradagi boshqa turlar uning
    // ketma-ketligiga aralashmaydi.
    const first = {};
    for (const docType of docTypes) first[docType] = await nextNumber(docType);
    for (const docType of docTypes) {
      expect(await nextNumber(docType), `${docType} ketma-ketligi uzilgan`).toBe(first[docType] + 1);
    }
  });
});
