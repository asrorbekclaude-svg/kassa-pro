const { test, expect } = require('@playwright/test');
const { loginContext, Registry } = require('../support/apiHelpers');
const { uniqueTag } = require('../support/testTag');

// "Investor o'zaro hisobi" - investorning KAPITALI va unga bo'lgan QARZIMIZ
// bir-birini yeydigan hujjat. Naqd pul umuman harakat qilmaydi, shuning uchun
// kassa yozuvi ham yo'q: hujjat faqat ikkita qarama-qarshi oyoq yozadi -
// kapital deltasi (investor_offsets jadvalining o'zi) va unga TESKARI
// counterparty_debts yozuvi.
//
// Eng muhim tekshiruv - buxgalteriya tengligi: Passivning bir qatori qancha
// oshsa, ikkinchisi (yoki Aktiv) shuncha kamayishi kerak, ya'ni
// "Aktiv - Passiv" farqi hujjatdan keyin ham QIMIRLAMASLIGI shart. Agar
// bog'langan qarz yozuvi Ustavning "Ochilish qoldig'i" qatoriga ham tushib
// ketsa (ya'ni ikki marta hisoblansa), aynan shu farq buziladi.
test.describe.configure({ mode: 'serial' });

const num = (value) => Number(value) || 0;

test.describe("Investor o'zaro hisobi (kapital <-> qarz)", () => {
  let api;
  let registry;
  let tag;
  let regionId;
  let investorId;
  let currencyId;
  const today = new Date().toISOString().slice(0, 10);

  // Investorning SHU HUDUDdagi kapitali va qarz balansi (musbat = investor
  // bizga qarzdor, manfiy = biz unga qarzdormiz).
  async function balances() {
    const res = await api.get(`/api/counterparty-balance?type=investor&id=${investorId}&regionId=${regionId}`);
    expect(res.status(), await res.text()).toBe(200);
    const body = await res.json();
    const pick = (rows) => num((rows || []).find((r) => String(r.currency_id) === String(currencyId))?.balance);
    return { capital: pick(body.capital), debt: pick(body.debts) };
  }

  // Balansning ikkala tarafi, shu hudud va shu valyuta bo'yicha. Ustavning
  // BARCHA qismlari (Ochilish qoldig'i ham) qo'shiladi - shundagina
  // "Aktiv = Passiv" tengligi to'liq tekshiriladi.
  async function balanceSides() {
    const res = await api.get(`/api/reports/financial-balance?regionId=${regionId}`);
    expect(res.status(), await res.text()).toBe(200);
    const body = await res.json();
    const sum = (rows, key) =>
      (rows || [])
        .filter((r) => String(r.currency_id) === String(currencyId))
        .reduce((total, r) => total + num(r[key]), 0);
    const main = (body.rows || []).find((r) => String(r.currency_id) === String(currencyId));

    const aktiv = num(main?.cash) + num(main?.stock) + num(main?.receivable) + sum(body.fixedAssetRows, 'fixed_assets');
    const passiv =
      num(main?.payable) +
      sum(body.openingRows, 'opening') +
      sum(body.profitRows, 'profit') +
      sum(body.investorCapitalRows, 'capital');
    return { aktiv, passiv, diff: aktiv - passiv, opening: sum(body.openingRows, 'opening') };
  }

  async function createOffset(data, expectedStatus = 201) {
    const res = await api.post('/api/investor-offsets', {
      data: {
        transactionDate: today,
        regionId,
        investorId,
        currencyId,
        amount: 1000,
        note: `${tag} o'zaro hisob`,
        ...data,
      },
    });
    expect(res.status(), await res.text()).toBe(expectedStatus);
    if (expectedStatus !== 201) return null;
    return registry.track('investor-offsets', (await res.json()).id);
  }

  test.beforeAll(async ({ playwright, baseURL }) => {
    api = await loginContext(playwright, baseURL);
    registry = new Registry(api);
    tag = uniqueTag();

    const companies = await (await api.get('/api/companies')).json();
    const branchRes = await api.post('/api/branches', { data: { name: `${tag}_Branch`, parentId: companies[0].id } });
    expect(branchRes.status(), await branchRes.text()).toBe(201);
    const branchId = registry.track('branches', (await branchRes.json()).id);

    // Butunlay yangi (bo'sh) hudud - shunda balansning ikkala tarafi ham
    // noldan boshlanadi va har bir hujjatning ta'siri aniq o'lchanadi.
    const regionRes = await api.post('/api/regions', { data: { name: `${tag}_Region`, parentId: branchId } });
    expect(regionRes.status(), await regionRes.text()).toBe(201);
    regionId = registry.track('regions', (await regionRes.json()).id);

    const investorRes = await api.post('/api/investors', {
      data: { name: `${tag}_investor`, sharePercent: 10, regionId },
    });
    expect(investorRes.status(), await investorRes.text()).toBe(201);
    investorId = registry.track('investors', (await investorRes.json()).id);

    const currencies = await (await api.get('/api/currencies')).json();
    expect(currencies.length, 'kamida bitta valyuta kerak').toBeGreaterThan(0);
    currencyId = currencies[0].id;
  });

  test.afterAll(async () => {
    await registry.cleanup();
    await api.dispose();
  });

  test('bo‘sh hududda balansning ikkala tarafi ham nol', async () => {
    const sides = await balanceSides();
    expect(sides.aktiv).toBeCloseTo(0, 2);
    expect(sides.passiv).toBeCloseTo(0, 2);
  });

  test('qarzimiz kapitalga o‘tadi: kapital ortadi, qarz kamayadi, balans farqi 0', async () => {
    // Avval investorga qarzimiz bo'lsin (Foyda taqsimotidan keyingi holatning
    // o'zi: biz unga qarzdormiz).
    const debtRes = await api.post('/api/counterparty-debts', {
      data: {
        counterpartyType: 'investor',
        counterpartyId: investorId,
        currencyId,
        direction: 'we_owe_them',
        amount: 1000,
        regionId,
        transactionDate: today,
        note: `${tag} foyda ulushi`,
      },
    });
    expect(debtRes.status(), await debtRes.text()).toBe(201);
    registry.track('counterparty-debts', (await debtRes.json()).id);

    const before = await balances();
    const sidesBefore = await balanceSides();
    expect(before.debt).toBeCloseTo(-1000, 2);
    expect(sidesBefore.diff).toBeCloseTo(0, 2);

    await createOffset({ amount: 1000 });

    const after = await balances();
    const sidesAfter = await balanceSides();
    expect(after.capital - before.capital).toBeCloseTo(1000, 2);
    // Qarzimiz to'liq yeyildi.
    expect(after.debt).toBeCloseTo(0, 2);
    // Eng muhimi - tenglik buzilmadi.
    expect(sidesAfter.diff).toBeCloseTo(0, 2);
  });

  test('hujjat qarzi Ustavning "Ochilish qoldig‘i" qatoriga tushmaydi', async () => {
    // Bog'langan counterparty_debts yozuvining ikkinchi tarafi Ustav EMAS,
    // "Investorlar kapitali" - shuning uchun u Ochilish qoldig'ini
    // qimirlatmasligi kerak (aks holda ikki marta hisoblanardi).
    const before = await balanceSides();
    await createOffset({ amount: 250 });
    const after = await balanceSides();

    expect(after.opening).toBeCloseTo(before.opening, 2);
    expect(after.diff).toBeCloseTo(0, 2);
  });

  test('kapitaldan qarz yopiladi (manfiy summa): kapital kamayadi, balans farqi 0', async () => {
    const before = await balances();
    const sidesBefore = await balanceSides();

    await createOffset({ amount: -400 });

    const after = await balances();
    const sidesAfter = await balanceSides();
    expect(after.capital - before.capital).toBeCloseTo(-400, 2);
    // Investorning BIZGA qarzi shuncha kamaydi (yoki bizning qarzimiz oshdi).
    expect(after.debt - before.debt).toBeCloseTo(-400, 2);
    expect(sidesAfter.diff).toBeCloseTo(sidesBefore.diff, 2);
    expect(sidesAfter.diff).toBeCloseTo(0, 2);
  });

  test('tahrirlash ikkala oyog‘ini ham qaytadan to‘g‘rilaydi', async () => {
    const id = await createOffset({ amount: 500 });
    const before = await balances();

    const res = await api.put(`/api/investor-offsets/${id}`, {
      data: {
        transactionDate: today,
        regionId,
        investorId,
        currencyId,
        amount: 800,
        note: `${tag} tahrirlandi`,
      },
    });
    expect(res.status(), await res.text()).toBe(200);

    const after = await balances();
    expect(after.capital - before.capital).toBeCloseTo(300, 2);
    expect(after.debt - before.debt).toBeCloseTo(300, 2);
    expect((await balanceSides()).diff).toBeCloseTo(0, 2);
  });

  test('yo‘nalishni teskarisiga tahrirlash mumkin', async () => {
    const id = await createOffset({ amount: 600 });
    const before = await balances();

    const res = await api.put(`/api/investor-offsets/${id}`, {
      data: { transactionDate: today, regionId, investorId, currencyId, amount: -600, note: `${tag} teskari` },
    });
    expect(res.status(), await res.text()).toBe(200);

    const after = await balances();
    expect(after.capital - before.capital).toBeCloseTo(-1200, 2);
    expect(after.debt - before.debt).toBeCloseTo(-1200, 2);
    expect((await balanceSides()).diff).toBeCloseTo(0, 2);
  });

  test('o‘chirilganda kapital ham, qarz oyog‘i ham yo‘qoladi', async () => {
    const before = await balances();
    const debtsBefore = await (await api.get('/api/counterparty-debts')).json();

    const res = await api.post('/api/investor-offsets', {
      data: {
        transactionDate: today,
        regionId,
        investorId,
        currencyId,
        amount: 999,
        note: `${tag} o'chiriladigan`,
      },
    });
    expect(res.status(), await res.text()).toBe(201);
    const id = (await res.json()).id;

    // Qarz oyog'i haqiqatan ham yozildi.
    const debtsAfterCreate = await (await api.get('/api/counterparty-debts')).json();
    expect(debtsAfterCreate.length).toBe(debtsBefore.length + 1);

    const del = await api.delete(`/api/investor-offsets/${id}`);
    expect(del.status(), await del.text()).toBe(200);

    const after = await balances();
    expect(after.capital).toBeCloseTo(before.capital, 2);
    expect(after.debt).toBeCloseTo(before.debt, 2);
    // Osilib qolgan qarz yozuvi qolmaydi.
    const debtsAfterDelete = await (await api.get('/api/counterparty-debts')).json();
    expect(debtsAfterDelete.length).toBe(debtsBefore.length);
    expect((await balanceSides()).diff).toBeCloseTo(0, 2);
  });

  test('nol summa, investorsiz yoki hududsiz hujjat rad etiladi', async () => {
    await createOffset({ amount: 0 }, 400);
    await createOffset({ investorId: null }, 400);
    await createOffset({ regionId: null }, 400);
    await createOffset({ currencyId: null }, 400);
  });
});
