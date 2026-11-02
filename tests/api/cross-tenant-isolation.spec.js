const { test, expect } = require('@playwright/test');
const { loginContext } = require('../support/apiHelpers');
const { uniqueTag } = require('../support/testTag');
const pool = require('../../db');

// Kompaniyalararo izolyatsiya. Tahdid modeli: A kompaniyaning qonuniy
// sessiyasi bor odam so'rov tanasida B kompaniyaning id'sini yuborib, o'z
// hujjatini begona kompaniyaning kassasiga/kontragentiga bog'lab qo'yishga
// urinadi. Bu shunchaki "ko'rinmasin" masalasi emas: cash-ledger hisoboti
// faqat cash_register_id bo'yicha filtrlagani uchun, begona kassaga yozilgan
// tranzaksiya B kompaniyaning hisobotida ko'rinib qolardi.
//
// "Hujumchi" ataylab kassasi BIRIKTIRILMAGAN foydalanuvchi: kassa biriktiruvi
// bo'lmagan foydalanuvchi isCashRegisterAllowedForUser bo'yicha "cheklovsiz"
// hisoblanadi (getAllowedCashRegisterIds bo'sh -> hammasiga ruxsat), ya'ni
// aynan shunday foydalanuvchida kompaniya tekshiruvi yagona to'siq bo'lib
// qoladi. Kassalari biriktirilgan admin bilan sinash himoyani yolg'on
// "yashil" ko'rsatardi - 403 kompaniya tekshiruvidan emas, kassa
// biriktiruvidan kelgan bo'lardi.
//
// "Begona" kompaniya fiksturasi to'g'ridan-to'g'ri SQL bilan quriladi:
// kompaniyaga biriktirilgan foydalanuvchi API orqali boshqa kompaniya ichida
// yozuv yarata olmaydi (aynan shu himoyani sinayapmiz), shuning uchun
// fiksturani HTTP orqali qurishning iloji yo'q.
async function createForeignTenant(tag) {
  const currency = await pool.query('SELECT id FROM currencies ORDER BY id LIMIT 1');
  const currencyId = currency.rows[0].id;

  const company = await pool.query('INSERT INTO companies (name) VALUES ($1) RETURNING id', [`${tag}_B_company`]);
  const companyId = company.rows[0].id;

  const type = await pool.query('INSERT INTO cash_register_types (name, company_id) VALUES ($1, $2) RETURNING id', [
    `${tag}_B_type`,
    companyId,
  ]);
  const cashRegister = await pool.query(
    `INSERT INTO cash_registers (name, currency_id, cash_register_type_id, opening_balance, company_id)
     VALUES ($1, $2, $3, 0, $4) RETURNING id`,
    [`${tag}_B_kassa`, currencyId, type.rows[0].id, companyId]
  );
  const supplier = await pool.query('INSERT INTO suppliers (name, company_id) VALUES ($1, $2) RETURNING id', [
    `${tag}_B_supplier`,
    companyId,
  ]);
  // B kompaniyaning O'Z valyutasi (tizim valyutasi emas).
  const ownCurrency = await pool.query('INSERT INTO currencies (name, company_id) VALUES ($1, $2) RETURNING id', [
    `${tag}_B_valyuta`,
    companyId,
  ]);
  // Tizim valyutasi uchun ALOHIDA fikstura (company_id IS NULL). Ataylab
  // haqiqiy "So'm (UZS)" ishlatilmaydi: bu test uni o'zgartirishga urinadi va
  // himoya buzilgan paytda (masalan tuzatish qaytarilsa) haqiqiy valyuta nomi
  // buzilib qolardi.
  const systemCurrency = await pool.query('INSERT INTO currencies (name, company_id) VALUES ($1, NULL) RETURNING id', [
    `${tag}_tizim_valyuta`,
  ]);

  return {
    companyId,
    currencyId,
    cashRegisterTypeId: type.rows[0].id,
    cashRegisterId: cashRegister.rows[0].id,
    supplierId: supplier.rows[0].id,
    ownCurrencyId: ownCurrency.rows[0].id,
    systemCurrencyId: systemCurrency.rows[0].id,
  };
}

async function dropForeignTenant(tenant) {
  if (!tenant) return;
  await pool.query('DELETE FROM currencies WHERE id = ANY($1::int[])', [[tenant.ownCurrencyId, tenant.systemCurrencyId]]);
  await pool.query('DELETE FROM suppliers WHERE id = $1', [tenant.supplierId]);
  await pool.query('DELETE FROM cash_registers WHERE id = $1', [tenant.cashRegisterId]);
  await pool.query('DELETE FROM cash_register_types WHERE id = $1', [tenant.cashRegisterTypeId]);
  await pool.query('DELETE FROM companies WHERE id = $1', [tenant.companyId]);
}

test.describe('Kompaniyalararo izolyatsiya (cross-tenant)', () => {
  const TODAY = new Date().toISOString().slice(0, 10);
  const ATTACKER_PASSWORD = 'TestPass123!';

  let foreign;
  let admin;
  let attacker;
  let attackerUserId;
  let own;

  test.beforeAll(async ({ playwright, baseURL }) => {
    foreign = await createForeignTenant(uniqueTag());
    admin = await loginContext(playwright, baseURL);

    const login = `${uniqueTag()}_attacker`;
    const createRes = await admin.post('/api/users', {
      data: {
        login,
        password: ATTACKER_PASSWORD,
        displayName: login,
        isAdmin: false,
        canCreateDocuments: true,
        canEditDocuments: true,
        canDeleteDocuments: true,
        // cashRegisterIds ataylab bo'sh - "cheklovsiz" kassa profili.
      },
    });
    expect(createRes.status(), await createRes.text()).toBe(201);
    attackerUserId = (await createRes.json()).id;

    attacker = await playwright.request.newContext({ baseURL });
    const loginRes = await attacker.post('/api/login', { data: { login, password: ATTACKER_PASSWORD } });
    expect(loginRes.status(), await loginRes.text()).toBe(200);

    const regions = await (await attacker.get('/api/regions')).json();
    const cashRegisters = await (await attacker.get('/api/cash-registers')).json();
    expect(regions.length, 'A kompaniyada kamida bitta Hudud bo‘lishi kerak').toBeGreaterThan(0);
    expect(cashRegisters.length, 'A kompaniyada kamida bitta Kassa bo‘lishi kerak').toBeGreaterThan(0);
    own = { regionId: regions[0].id, cashRegisterId: cashRegisters[0].id };
  });

  test.afterAll(async () => {
    if (attacker) await attacker.dispose();
    if (admin) {
      if (attackerUserId) await admin.delete(`/api/users/${attackerUserId}`);
      await admin.dispose();
    }
    await dropForeignTenant(foreign);
  });

  test('begona kompaniyaning kassasi ro‘yxatda ko‘rinmaydi', async () => {
    const cashRegisters = await (await attacker.get('/api/cash-registers')).json();
    expect(cashRegisters.some((r) => r.id === foreign.cashRegisterId)).toBe(false);
  });

  test('Kirim/Chiqim begona kompaniyaning kassasiga yozilmaydi', async () => {
    const res = await attacker.post('/api/cash-transactions', {
      data: {
        docType: 'chiqim',
        transactionDate: TODAY,
        cashRegisterId: foreign.cashRegisterId,
        regionId: own.regionId,
        amount: 1000,
      },
    });
    expect(res.status(), await res.text()).toBe(403);
  });

  test('Kirim/Chiqim begona kompaniyaning kontragentiga bog‘lanmaydi', async () => {
    const res = await attacker.post('/api/cash-transactions', {
      data: {
        docType: 'chiqim',
        transactionDate: TODAY,
        cashRegisterId: own.cashRegisterId,
        regionId: own.regionId,
        amount: 1000,
        counterpartyType: 'supplier',
        counterpartyId: foreign.supplierId,
        currencyId: foreign.currencyId,
        debtAmount: 1000,
      },
    });
    expect(res.status(), await res.text()).toBe(403);
  });

  test('Kassa qoldig‘i begona kompaniyaning kassasiga yozilmaydi', async () => {
    const res = await attacker.post('/api/cash-opening-balances', {
      data: {
        cashRegisterId: foreign.cashRegisterId,
        regionId: own.regionId,
        amount: 1000,
        transactionDate: TODAY,
      },
    });
    expect(res.status(), await res.text()).toBe(403);
  });

  test('Konvertatsiya begona kompaniyaning kassasiga yozilmaydi', async () => {
    const res = await attacker.post('/api/cash-conversions', {
      data: {
        transactionDate: TODAY,
        regionId: own.regionId,
        fromCashRegisterId: own.cashRegisterId,
        toCashRegisterId: foreign.cashRegisterId,
        fromAmount: 1000,
      },
    });
    expect(res.status(), await res.text()).toBe(403);
  });

  test('Kontragent qarzi begona kompaniyaning kontragentiga yozilmaydi', async () => {
    const res = await attacker.post('/api/counterparty-debts', {
      data: {
        counterpartyType: 'supplier',
        counterpartyId: foreign.supplierId,
        currencyId: foreign.currencyId,
        direction: 'we_owe_them',
        amount: 1000,
        regionId: own.regionId,
        transactionDate: TODAY,
      },
    });
    expect(res.status(), await res.text()).toBe(403);
  });

  test('foydalanuvchiga begona kompaniyaning kassasi biriktirilmaydi', async () => {
    const tag = uniqueTag();
    const res = await admin.post('/api/users', {
      data: {
        login: `${tag}_x`,
        password: ATTACKER_PASSWORD,
        displayName: `${tag}_x`,
        cashRegisterIds: [foreign.cashRegisterId],
      },
    });
    expect(res.status(), await res.text()).toBe(400);

    // 400 dan keyin foydalanuvchi yaratilib qolmasligi kerak.
    const users = await (await admin.get('/api/users')).json();
    expect(users.some((u) => u.login === `${tag}_x`)).toBe(false);
  });

  test('begona kompaniyaning valyutasi ro‘yxatda ko‘rinmaydi, tizim valyutasi ko‘rinadi', async () => {
    const currencies = await (await attacker.get('/api/currencies')).json();
    expect(currencies.some((c) => c.id === foreign.ownCurrencyId)).toBe(false);
    expect(currencies.some((c) => c.id === foreign.systemCurrencyId)).toBe(true);
  });

  test('tizim valyutasini kompaniya foydalanuvchisi o‘zgartira/o‘chira olmaydi', async () => {
    const putRes = await attacker.put(`/api/currencies/${foreign.systemCurrencyId}`, { data: { name: 'BUZILGAN' } });
    expect(putRes.status(), await putRes.text()).toBe(404);

    const deleteRes = await attacker.delete(`/api/currencies/${foreign.systemCurrencyId}`);
    expect(deleteRes.status(), await deleteRes.text()).toBe(404);

    // Tizim valyutasi joyida turibdi va nomi o'zgarmagan.
    const row = await pool.query('SELECT name FROM currencies WHERE id = $1', [foreign.systemCurrencyId]);
    expect(row.rows.length).toBe(1);
    expect(row.rows[0].name).not.toBe('BUZILGAN');
  });

  test('begona kompaniyaning valyutasi o‘chirilmaydi', async () => {
    const res = await attacker.delete(`/api/currencies/${foreign.ownCurrencyId}`);
    expect(res.status(), await res.text()).toBe(404);

    const row = await pool.query('SELECT id FROM currencies WHERE id = $1', [foreign.ownCurrencyId]);
    expect(row.rows.length).toBe(1);
  });

  test('kompaniyaga biriktirilgan foydalanuvchi yangi kompaniya yarata olmaydi', async () => {
    const res = await admin.post('/api/companies', { data: { name: `${uniqueTag()}_qalbaki` } });
    expect(res.status(), await res.text()).toBe(403);
  });

  test('kompaniyaga biriktirilgan foydalanuvchi kompaniyani o‘chira olmaydi', async () => {
    // O'z kompaniyasini o'chirish - users.company_id SET NULL orqali
    // "platforma operatori"ga aylanish yo'li edi.
    const session = await (await admin.get('/api/session')).json();
    const ownCompanyId = session.profile.company_id;
    expect(ownCompanyId).toBeTruthy();

    const res = await admin.delete(`/api/companies/${ownCompanyId}`);
    expect(res.status(), await res.text()).toBe(403);

    const row = await pool.query('SELECT id FROM companies WHERE id = $1', [ownCompanyId]);
    expect(row.rows.length).toBe(1);
  });

  // Ijobiy nazorat: yuqoridagi 403'lar "hammasi bloklangani" uchun emas,
  // aynan begona id sababli ekanini isbotlaydi.
  test('o‘z kompaniyasining kassasiga yozish avvalgidek ishlaydi', async () => {
    const res = await attacker.post('/api/cash-transactions', {
      data: {
        docType: 'chiqim',
        transactionDate: TODAY,
        cashRegisterId: own.cashRegisterId,
        regionId: own.regionId,
        amount: 1000,
        note: 'PWTEST cross-tenant positive control',
      },
    });
    expect(res.status(), await res.text()).toBe(201);
    const { id } = await res.json();
    const deleteRes = await attacker.delete(`/api/cash-transactions/${id}`);
    expect(deleteRes.status()).toBe(200);
  });

  test('o‘z kompaniyasiga valyuta qo‘shish ishlaydi va u kompaniyaga biriktiriladi', async () => {
    const name = `${uniqueTag()}_valyuta`;
    const res = await attacker.post('/api/currencies', { data: { name } });
    expect(res.status(), await res.text()).toBe(201);
    const { id } = await res.json();

    try {
      const row = await pool.query('SELECT company_id FROM currencies WHERE id = $1', [id]);
      expect(row.rows[0].company_id, 'yangi valyuta tizim valyutasi emas, kompaniyaniki bo‘lishi kerak').not.toBeNull();

      const currencies = await (await attacker.get('/api/currencies')).json();
      expect(currencies.some((c) => c.id === id)).toBe(true);
    } finally {
      await attacker.delete(`/api/currencies/${id}`);
    }
  });
});
