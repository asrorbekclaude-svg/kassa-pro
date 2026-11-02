const { test, expect } = require('@playwright/test');
const { Pool } = require('pg');
const { loginContext, Registry } = require('../support/apiHelpers');
const { uniqueTag } = require('../support/testTag');

// "Administrator" (users.is_superadmin) - barcha kompaniyalarning ma'lumotini
// ko'radigan eng yuqori huquq. Tekshiruvlar ikki tomonlama:
//   1) Administrator haqiqatan ham CHEKLOVSIZ ko'radi (aks holda huquqning
//      ma'nosi yo'q);
//   2) oddiy Admin uni O'ZIGA yoza OLMAYDI va Administrator hisobiga tega
//      olmaydi - aks holda butun kompaniya izolyatsiyasi bitta so'rov bilan
//      chetlab o'tilardi.
//
// Birinchi Administratorni faqat platforma operatori (company_id IS NULL)
// yoki mavjud Administrator tayinlay oladi. Mahalliy bazada bunday hisob
// yo'q, shuning uchun test uni bir marta to'g'ridan-to'g'ri bazada belgilaydi
// - bu real hayotdagi bootstrap qadamining aynan o'zi.
test.describe.configure({ mode: 'serial' });

const PASSWORD = 'Administrator2026';

test.describe('Administrator huquqi (is_superadmin)', () => {
  let api; // oddiy kompaniya admini (seed 'admin' hisobi)
  let pool;
  let registry;
  let tag;
  let adminUser;
  let otherCompanyId;
  let superadminId;
  let plainAdminId;

  async function loginAs(playwright, baseURL, login) {
    const ctx = await playwright.request.newContext({ baseURL });
    const res = await ctx.post('/api/login', { data: { login, password: PASSWORD } });
    expect(res.ok(), await res.text()).toBeTruthy();
    return ctx;
  }

  function userPayload(overrides = {}) {
    return {
      displayName: `${tag} user`,
      companyId: adminUser.company_id,
      cashRegisterIds: [],
      isAdmin: true,
      canCreateDocuments: true,
      canEditDocuments: true,
      canDeleteDocuments: true,
      ...overrides,
    };
  }

  test.beforeAll(async ({ playwright, baseURL }) => {
    api = await loginContext(playwright, baseURL);
    registry = new Registry(api);
    tag = uniqueTag();
    pool = new Pool({ connectionString: process.env.DATABASE_URL });

    const users = await (await api.get('/api/users')).json();
    adminUser = users.find((u) => u.login === 'admin');

    // "Hammasini ko'radi" da'vosini faqat ikkinchi kompaniya mavjud
    // bo'lgandagina isbotlash mumkin. ATAYIN bazadan olinadi, /api/companies
    // dan emas: oddiy admin o'zinikidan boshqasini umuman ko'rmaydi, ya'ni
    // API orqali "boshqa kompaniya" id'sini bilib bo'lmaydi - aynan shu
    // izolyatsiya bu yerda sinovdan o'tkazilmoqda.
    const others = await pool.query('SELECT id FROM companies WHERE id <> $1 ORDER BY id LIMIT 1', [adminUser.company_id]);
    otherCompanyId = others.rows[0]?.id ?? null;
  });

  test.afterAll(async () => {
    // Registry oddiy admin nomidan o'chiradi, u esa Administrator hisobiga
    // TEGA OLMAYDI (aynan shu himoya yuqorida sinovdan o'tkazildi) - shuning
    // uchun tozalashdan OLDIN huquq bazadan olib qo'yiladi. Bo'lmasa har bir
    // ishga tushirish bazada paroli ma'lum, barcha kompaniyaga kira oladigan
    // hisob qoldirib ketardi.
    if (superadminId) await pool.query('UPDATE users SET is_superadmin = false WHERE id = $1', [superadminId]);
    await registry.cleanup();
    await api.dispose();
    await pool.end();
  });

  test('yangi ustun /api/users va /api/session javoblarida qaytadi', async () => {
    const users = await (await api.get('/api/users')).json();
    expect(users[0]).toHaveProperty('is_superadmin');

    const session = await (await api.get('/api/session')).json();
    expect(session.profile).toHaveProperty('is_superadmin');
  });

  test('oddiy Admin o‘ziga ham, boshqaga ham Administrator yoza olmaydi (403)', async ({ playwright, baseURL }) => {
    const createRes = await api.post('/api/users', {
      data: userPayload({ login: `${tag}_plain`, password: PASSWORD, displayName: `${tag} oddiy admin` }),
    });
    expect(createRes.status(), await createRes.text()).toBe(201);
    plainAdminId = registry.track('users', (await createRes.json()).id);

    const plainApi = await loginAs(playwright, baseURL, `${tag}_plain`);

    // O'ziga yozishga urinish.
    const selfRes = await plainApi.put(`/api/users/${plainAdminId}`, {
      data: userPayload({ displayName: `${tag} oddiy admin`, isSuperadmin: true }),
    });
    expect(selfRes.status(), await selfRes.text()).toBe(403);

    // Yangi hisob yaratayotganda ham.
    const sneakyRes = await plainApi.post('/api/users', {
      data: userPayload({ login: `${tag}_sneaky`, password: PASSWORD, isSuperadmin: true }),
    });
    expect(sneakyRes.status(), await sneakyRes.text()).toBe(403);

    // Haqiqatan ham hech narsa yozilmaganini tasdiqlaymiz.
    const users = await (await api.get('/api/users')).json();
    expect(users.find((u) => u.id === plainAdminId).is_superadmin).toBe(false);
    expect(users.some((u) => u.login === `${tag}_sneaky`)).toBe(false);

    await plainApi.dispose();
  });

  test('Administrator BARCHA kompaniyalarni ko‘radi, oddiy Admin esa faqat o‘zinikini', async ({ playwright, baseURL }) => {
    test.skip(otherCompanyId === null, 'Bazada bitta kompaniya bor - izolyatsiyani solishtirib bo‘lmaydi');
    const createRes = await api.post('/api/users', {
      data: userPayload({ login: `${tag}_super`, password: PASSWORD, displayName: `${tag} administrator` }),
    });
    expect(createRes.status(), await createRes.text()).toBe(201);
    superadminId = registry.track('users', (await createRes.json()).id);

    // Bootstrap: birinchi Administrator baza orqali belgilanadi.
    await pool.query('UPDATE users SET is_superadmin = true WHERE id = $1', [superadminId]);

    const superApi = await loginAs(playwright, baseURL, `${tag}_super`);
    const session = await (await superApi.get('/api/session')).json();
    expect(session.profile.is_superadmin).toBe(true);
    // Kompaniyaga BIRIKTIRILGAN holida qoladi - yaratgan yozuvlari egasiz
    // bo'lib qolmasligi uchun.
    expect(session.profile.company_id).toBe(adminUser.company_id);

    const allCompanies = await (await superApi.get('/api/companies')).json();
    const ownCompanies = await (await api.get('/api/companies')).json();
    expect(ownCompanies.some((c) => c.id === otherCompanyId)).toBe(false);
    expect(allCompanies.some((c) => c.id === otherCompanyId)).toBe(true);
    expect(allCompanies.length).toBeGreaterThan(ownCompanies.length);

    await superApi.dispose();
  });

  test('Administrator boshqa kompaniyaning foydalanuvchilarini ham ko‘radi', async ({ playwright, baseURL }) => {
    const superApi = await loginAs(playwright, baseURL, `${tag}_super`);
    const allUsers = await (await superApi.get('/api/users')).json();
    const ownUsers = await (await api.get('/api/users')).json();

    // Aniq bir kompaniya emas, "o'zinikidan boshqasi" tekshiriladi: har bir
    // kompaniyada foydalanuvchi bo'lishi shart emas, muhimi - oddiy admin
    // ro'yxatida BEGONA kompaniya umuman uchramasligi kerak.
    expect(allUsers.length).toBeGreaterThan(ownUsers.length);
    expect(allUsers.some((u) => u.company_id !== adminUser.company_id)).toBe(true);
    expect(ownUsers.every((u) => u.company_id === adminUser.company_id)).toBe(true);

    await superApi.dispose();
  });

  test('Administrator o‘z kompaniyasida katalog yozuvi yarata oladi', async ({ playwright, baseURL }) => {
    const superApi = await loginAs(playwright, baseURL, `${tag}_super`);

    // Administratorning platforma operatoridan asosiy farqi: qamrovi
    // cheklanmagan bo'lsa ham, yaratgan yozuvi O'Z kompaniyasiga tushadi
    // (operatorda "kompaniyaga biriktirilmagan" xatosi chiqardi).
    const res = await superApi.post('/api/suppliers', { data: { name: `${tag}_supplier` } });
    expect(res.status(), await res.text()).toBe(201);
    const supplierId = registry.track('suppliers', (await res.json()).id);

    const mine = await (await api.get('/api/suppliers')).json();
    expect(mine.some((s) => s.id === supplierId)).toBe(true);

    await superApi.dispose();
  });

  test('oddiy Admin Administrator hisobini tahrirlay/o‘chira olmaydi', async ({ playwright, baseURL }) => {
    const plainApi = await loginAs(playwright, baseURL, `${tag}_plain`);

    // Parolini almashtirib, uning nomidan kirib olishga urinish.
    const putRes = await plainApi.put(`/api/users/${superadminId}`, {
      data: userPayload({ displayName: `${tag} administrator`, password: 'Bosqinchi2026' }),
    });
    expect(putRes.status(), await putRes.text()).toBe(403);

    const deleteRes = await plainApi.delete(`/api/users/${superadminId}`);
    expect(deleteRes.status(), await deleteRes.text()).toBe(403);

    // Eski parol hali ham ishlaydi - ya'ni hech narsa o'zgarmagan.
    const stillWorks = await plainApi.post('/api/login', { data: { login: `${tag}_super`, password: PASSWORD } });
    expect(stillWorks.ok()).toBeTruthy();

    await plainApi.dispose();
  });

  test('isSuperadmin yuborilmasa mavjud qiymat saqlanadi (eski mijozlar)', async ({ playwright, baseURL }) => {
    // Yangilanmagan mobil ilova bu maydonni bilmaydi va yubormaydi - shunda
    // Administrator huquqi sukut bo'yicha o'chib ketmasligi kerak.
    const superApi = await loginAs(playwright, baseURL, `${tag}_super`);
    const res = await superApi.put(`/api/users/${superadminId}`, {
      data: userPayload({ displayName: `${tag} administrator (tahrir)` }),
    });
    expect(res.status(), await res.text()).toBe(200);

    const users = await (await superApi.get('/api/users')).json();
    expect(users.find((u) => u.id === superadminId).is_superadmin).toBe(true);

    await superApi.dispose();
  });
});
