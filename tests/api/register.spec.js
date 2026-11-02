const { test, expect } = require('@playwright/test');
const { uniqueTag } = require('../support/testTag');
const pool = require('../../db');

// Ochiq ro'yxatdan o'tish (POST /api/register). Boshqa endpoint'lardan farqi -
// bu sessiyasiz chaqiriladi va bitta so'rov bilan BUTUN kompaniya quriladi:
// Kompaniya -> Filial -> Hudud -> Ombor + birinchi Admin foydalanuvchi.
// Shuning uchun asosiy tekshiruv "201 qaytdimi" emas, balki yangi hisob
// haqiqatan ISHLAY oladimi: o'z tashkiliy zanjiriga biriktirilganmi, Kassa
// yaratish uchun kerakli kassa turlari bormi va boshqa kompaniyaning
// ma'lumotini ko'rmayaptimi.
//
// Diqqat: registerLimiter faqat MUVAFFAQIYATLI ro'yxatdan o'tishlarni
// sanaydi (skipFailedRequests) va sukut bo'yicha soatiga 5 ta. Shu sababli
// bu faylda ataylab bitta muvaffaqiyatli chaqiruv bor (beforeAll'da), qolgan
// testlar xato holatlarini sinaydi - ular chegaraga ta'sir qilmaydi.

const PASSWORD = 'Parol12345x';

// Ro'yxatdan o'tgan kompaniyani API orqali o'chirib bo'lmaydi (bunga faqat
// platforma operatori qodir, testlar esa oddiy hisob bilan ishlaydi) -
// shuning uchun tozalash to'g'ridan-to'g'ri SQL bilan, bog'liqlik tartibida.
async function dropTenant(profile) {
  if (!profile) return;
  await pool.query('DELETE FROM users WHERE id = $1', [profile.id]);
  await pool.query('DELETE FROM warehouses WHERE region_id = $1', [profile.region_id]);
  await pool.query('DELETE FROM regions WHERE branch_id = $1', [profile.branch_id]);
  await pool.query('DELETE FROM branches WHERE company_id = $1', [profile.company_id]);
  await pool.query('DELETE FROM cash_register_types WHERE company_id = $1', [profile.company_id]);
  await pool.query('DELETE FROM companies WHERE id = $1', [profile.company_id]);
}

test.describe.serial('Ro‘yxatdan o‘tish (register)', () => {
  const tag = uniqueTag();
  const login = `${tag}_reg`.toLowerCase();

  let context; // ro'yxatdan o'tgan foydalanuvchining sessiyasi (o'z cookie'si)
  let profile;
  let systemCurrencies;
  let baseCurrencyId;

  test.beforeAll(async ({ playwright, baseURL }) => {
    context = await playwright.request.newContext({ baseURL });

    // Kompaniya valyutasi ro'yxatdan o'tishda MAJBURIY tanlanadi. Foydalanuvchi
    // hali tizimga kirmagani uchun ro'yxat /api/currencies dan emas, sessiya
    // endpoint'idan keladi - klient ham aynan shunday oladi.
    systemCurrencies = (await (await context.get('/api/session')).json()).currencies;
    expect(Array.isArray(systemCurrencies) && systemCurrencies.length, 'tizim valyutalari kerak').toBeTruthy();
    baseCurrencyId = systemCurrencies[0].id;

    const res = await context.post('/api/register', {
      data: {
        companyName: `${tag}_Company`,
        displayName: 'Test Foydalanuvchi',
        login,
        password: PASSWORD,
        baseCurrencyId,
      },
    });
    if (res.status() === 429) {
      throw new Error(
        'Ro‘yxatdan o‘tish chegarasi (soatiga 5 ta) tugagan. Serverni REGISTER_RATE_LIMIT=1000 bilan qayta ishga tushiring.'
      );
    }
    expect(res.status()).toBe(201);
    profile = (await res.json()).profile;
  });

  test.afterAll(async () => {
    await context?.dispose();
    await dropTenant(profile);
  });

  test('yangi hisob to‘liq tashkiliy zanjirga biriktiriladi', () => {
    expect(profile.company_name).toBe(`${tag}_Company`);
    expect(profile.branch_name).toBe('Asosiy filial');
    expect(profile.region_name).toBe('Asosiy hudud');
    expect(profile.warehouse_name).toBe('Asosiy ombor');
    // Hujjatlar kompaniyaga aynan hudud orqali bog'lanadi - u bo'lmasa
    // yangi foydalanuvchi umuman hujjat kirita olmaydi.
    expect(profile.region_id).toEqual(expect.any(Number));
  });

  test('birinchi foydalanuvchi to‘liq huquqli Admin bo‘ladi', () => {
    expect(profile.is_admin).toBe(true);
    expect(profile.can_create_documents).toBe(true);
    expect(profile.can_edit_documents).toBe(true);
    expect(profile.can_delete_documents).toBe(true);
  });

  test('server sessiyani darhol ochib beradi - qayta kirish shart emas', async () => {
    const res = await context.get('/api/session');
    const body = await res.json();
    expect(body.authenticated).toBe(true);
    expect(body.profile.id).toBe(profile.id);
  });

  test('yangi kompaniyada Kassa yaratish uchun kassa turlari tayyor turadi', async () => {
    const res = await context.get('/api/cash-register-types');
    expect(res.status()).toBe(200);
    const names = (await res.json()).map((row) => row.name);
    // Kassa turi kompaniyaga tegishli (company_id NOT NULL) - bo'sh bo'lsa
    // umuman Kassa ocholmaydi, ya'ni ilova ishga yaroqsiz bo'lib qolardi.
    expect(names).toEqual(expect.arrayContaining(['Naqd kassa', 'Plastik karta']));
  });

  test('valyuta tizim darajasidan meros qoladi', async () => {
    const res = await context.get('/api/currencies');
    expect(res.status()).toBe(200);
    expect((await res.json()).length).toBeGreaterThan(0);
  });

  test('tanlangan valyuta kompaniyaning asosiy valyutasi bo‘lib yoziladi', async () => {
    const company = await pool.query('SELECT base_currency_id FROM companies WHERE id = $1', [profile.company_id]);
    expect(company.rows[0].base_currency_id).toBe(baseCurrencyId);

    // Asosiy valyutaning o'ziga "1 = 1" qulflangan kurs ham tayyor turishi
    // kerak - qolgan barcha kurslar shunga nisbatan yuritiladi, u bo'lmasa
    // hisobotlar "Kurs yo'q" deb qolardi.
    const rate = await pool.query(
      `SELECT rate, is_locked FROM currency_rates
       WHERE company_id = $1 AND currency_id = $2 AND base_currency_id = $2`,
      [profile.company_id, baseCurrencyId]
    );
    expect(Number(rate.rows[0]?.rate)).toBe(1);
    expect(rate.rows[0]?.is_locked).toBe(true);
  });

  test('valyutasiz ro‘yxatdan o‘tish rad etiladi', async ({ request }) => {
    const res = await request.post('/api/register', {
      data: { companyName: `${tag}_NoCur`, displayName: 'X', login: `${tag}_nocur`.toLowerCase(), password: PASSWORD },
    });
    expect(res.status()).toBe(400);
    // Yarim qurilgan kompaniya qolmasligi kerak.
    expect((await pool.query('SELECT id FROM companies WHERE name = $1', [`${tag}_NoCur`])).rows).toEqual([]);
  });

  test('tizimga tegishli bo‘lmagan valyuta rad etiladi', async ({ request }) => {
    // Boshqa kompaniyaning o'z valyutasini (yoki umuman mavjud bo'lmagan
    // id'ni) yozib yuborishga yo'l qo'yilmaydi.
    const foreign = await pool.query('SELECT id FROM currencies WHERE company_id IS NOT NULL LIMIT 1');
    const foreignId = foreign.rows[0]?.id ?? 999999;
    const res = await request.post('/api/register', {
      data: {
        companyName: `${tag}_Foreign`,
        displayName: 'X',
        login: `${tag}_foreign`.toLowerCase(),
        password: PASSWORD,
        baseCurrencyId: foreignId,
      },
    });
    expect(res.status()).toBe(400);
  });

  test('yangi kompaniya boshqa kompaniyaning ma’lumotini ko‘rmaydi', async () => {
    // Katalog bo'm-bo'sh boshlanishi kerak: boshqa kompaniyalarda yozuvlar
    // bor, ular bu yerga sizib chiqmasligi shart.
    expect(await (await context.get('/api/suppliers')).json()).toEqual([]);
    expect(await (await context.get('/api/cash-registers')).json()).toEqual([]);

    // Foydalanuvchilar ro'yxatida faqat o'zi ko'rinadi.
    const users = await (await context.get('/api/users')).json();
    expect(users.map((u) => u.login)).toEqual([login]);
  });

  test('band login qaytarilmaydi - registr farqi ham hisobga olinadi', async ({ request }) => {
    const res = await request.post('/api/register', {
      data: {
        companyName: `${tag}_Dubl`,
        displayName: 'Dubl',
        login: login.toUpperCase(),
        password: PASSWORD,
        baseCurrencyId,
      },
    });
    expect(res.status()).toBe(409);
    expect((await res.json()).error).toBeTruthy();
  });

  test('band login urinishi yangi kompaniya qoldirmaydi', async () => {
    // Tranzaksiya orqaga qaytganini tekshiramiz: 409 dan keyin yarim
    // qurilgan kompaniya bazada osilib qolmasligi kerak.
    const leftovers = await pool.query('SELECT id FROM companies WHERE name = $1', [`${tag}_Dubl`]);
    expect(leftovers.rows).toEqual([]);
  });

  test('to‘ldirilmagan maydonlar 400 qaytaradi', async ({ request }) => {
    const res = await request.post('/api/register', { data: { companyName: `${tag}_X` } });
    expect(res.status()).toBe(400);
  });

  test('kuchsiz parol qabul qilinmaydi', async ({ request }) => {
    const res = await request.post('/api/register', {
      data: { companyName: `${tag}_X`, displayName: 'X', login: `${tag}_weak`.toLowerCase(), password: 'qisqa' },
    });
    expect(res.status()).toBe(400);
  });

  test('noto‘g‘ri belgili login qabul qilinmaydi', async ({ request }) => {
    const res = await request.post('/api/register', {
      data: { companyName: `${tag}_X`, displayName: 'X', login: 'bo sh joy', password: PASSWORD },
    });
    expect(res.status()).toBe(400);
  });

  test('sessiya endpoint’i ro‘yxatdan o‘tish yoqilganini bildiradi', async ({ request }) => {
    // Kirish ekrani "Ro'yxatdan o'tish" havolasini shu maydonga qarab
    // ko'rsatadi - u yo'qolib qolsa havola jimgina yo'q bo'ladi.
    const body = await (await request.get('/api/session')).json();
    expect(body.registrationEnabled).toBe(true);
    // Kompaniya valyutasi select'i shu ro'yxatdan to'ldiriladi - u yo'qolsa
    // ro'yxatdan o'tish umuman imkonsiz bo'lib qolardi.
    expect(Array.isArray(body.currencies)).toBe(true);
    expect(body.currencies.length).toBeGreaterThan(0);
  });
});
