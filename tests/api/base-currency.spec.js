const { test, expect } = require('@playwright/test');
const { loginContext } = require('../support/apiHelpers');
const { uniqueTag } = require('../support/testTag');
const pool = require('../../db');

// Balans va Dashboard jamlari qaysi valyutada hisoblanishi ilgari DOLLAR deb
// qotirib yozilgan edi (currencies nomida "(USD)" bo'lganini qidirardi).
// Endi u kompaniyaning o'z valyutasi (companies.base_currency_id) - ya'ni
// so'mda ishlaydigan kompaniya jamlarni so'mda ko'radi.
//
// Shuning uchun bu yerda eng muhimi: dollardan BOSHQA valyuta tanlagan
// kompaniya uchun ham hammasi to'g'ri ishlashi. Aks holda xato jimgina
// bo'ladi - raqamlar chiqaveradi, faqat noto'g'ri valyutada.
test.describe.serial('Kompaniya valyutasi (hisobot valyutasi)', () => {
  const tag = uniqueTag();
  const PASSWORD = 'Parol12345x';
  const login = `${tag}_cur`.toLowerCase();

  let adminApi;
  let somContext;
  let somProfile;
  let somCurrency;
  let usdCurrency;

  async function dropTenant(profile) {
    if (!profile) return;
    await pool.query('DELETE FROM currency_rates WHERE company_id = $1', [profile.company_id]);
    await pool.query('DELETE FROM users WHERE id = $1', [profile.id]);
    await pool.query('DELETE FROM warehouses WHERE region_id = $1', [profile.region_id]);
    await pool.query('DELETE FROM regions WHERE branch_id = $1', [profile.branch_id]);
    await pool.query('DELETE FROM branches WHERE company_id = $1', [profile.company_id]);
    await pool.query('DELETE FROM cash_register_types WHERE company_id = $1', [profile.company_id]);
    await pool.query('DELETE FROM companies WHERE id = $1', [profile.company_id]);
  }

  test.beforeAll(async ({ playwright, baseURL }) => {
    adminApi = await loginContext(playwright, baseURL);

    const currencies = (await (await adminApi.get('/api/currencies')).json()).filter((c) => c.company_id == null);
    somCurrency = currencies.find((c) => /\(UZS\)/.test(c.name));
    usdCurrency = currencies.find((c) => /\(USD\)/.test(c.name));
    expect(somCurrency && usdCurrency, 'tizimda So‘m va Dollar bo‘lishi kerak').toBeTruthy();

    // So'mda ishlaydigan yangi kompaniya - dollarga qotirib bog'lanish
    // qolgan bo'lsa aynan shu hisobda ochilib qoladi.
    somContext = await playwright.request.newContext({ baseURL });
    const res = await somContext.post('/api/register', {
      data: {
        companyName: `${tag}_SomCompany`,
        displayName: 'Som Test',
        login,
        password: PASSWORD,
        baseCurrencyId: somCurrency.id,
      },
    });
    expect(res.status(), await res.text()).toBe(201);
    somProfile = (await res.json()).profile;
  });

  test.afterAll(async () => {
    await somContext?.dispose();
    await adminApi?.dispose();
    await dropTenant(somProfile);
  });

  test('profil kompaniyaning valyutasini qaytaradi', async () => {
    // Klient jamlarni shu maydonga qarab formatlaydi ($ / so'm / kod).
    expect(somProfile.base_currency_id).toBe(somCurrency.id);
    expect(somProfile.base_currency_name).toBe(somCurrency.name);
  });

  test('kurslar kompaniyaning valyutasiga nisbatan qaytadi, dollarga emas', async () => {
    const rates = await (await somContext.get('/api/exchange-rates')).json();
    const som = rates.find((r) => r.id === somCurrency.id);
    const usd = rates.find((r) => r.id === usdCurrency.id);

    // So'm - shu kompaniyaning bazasi, ya'ni koeffitsiyenti aynan 1.
    expect(Number(som.rate)).toBe(1);
    // Dollar uchun hali kurs kiritilmagan - null bo'lishi kerak, 1 emas
    // (1 bo'lsa dollarga qotirib bog'lanish qolgan bo'lardi).
    expect(usd.rate).toBeNull();
  });

  test('kurs qaysi yo‘nalishda kiritilganidan qat’i nazar ishlaydi', async () => {
    // Amaldagi baza "1 Dollar = 12 000 So'm" ko'rinishida yuritiladi. Kompaniya
    // valyutasi So'm bo'lsa ham shu yozuv ishlashi kerak - aks holda mavjud
    // kurslarni teskarisiga qayta kiritishga majbur bo'lardik.
    const created = await somContext.post('/api/currency-rates', {
      data: {
        name: 'Dollar → So‘m',
        currencyId: usdCurrency.id,
        baseCurrencyId: somCurrency.id,
        rateDate: new Date().toISOString().slice(0, 10),
        rate: 12000,
      },
    });
    expect(created.status(), await created.text()).toBe(201);

    const rates = await (await somContext.get('/api/exchange-rates')).json();
    const usd = rates.find((r) => r.id === usdCurrency.id);
    // 1 dollar = 12 000 so'm, ya'ni so'mga aylantirish koeffitsiyenti 12 000.
    expect(Number(usd.rate)).toBeCloseTo(12000, 2);
  });

  test('valyutasi belgilanmagan eski kompaniyada eski xatti-harakat saqlanadi', async () => {
    // base_currency_id NULL bo'lsa - avvalgidek dollar olinadi, ya'ni bu
    // ustun paydo bo'lishidan oldingi kompaniyalarda hech narsa buzilmaydi.
    await pool.query('UPDATE companies SET base_currency_id = NULL WHERE id = $1', [somProfile.company_id]);
    const rates = await (await somContext.get('/api/exchange-rates')).json();
    expect(Number(rates.find((r) => r.id === usdCurrency.id).rate)).toBe(1);
    await pool.query('UPDATE companies SET base_currency_id = $1 WHERE id = $2', [somCurrency.id, somProfile.company_id]);
  });
});
