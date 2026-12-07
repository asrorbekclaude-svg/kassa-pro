require('dotenv').config();

const path = require('path');
const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const pgSession = require('connect-pg-simple')(session);
const bcrypt = require('bcryptjs');
const pool = require('./db');
const { renderPaymentCardPng } = require('./payment-card');

// Sessiya siri bo'lmasa hamma sessiya cookie'sini istalgan odam soxtalashtira
// oladi - shuning uchun serverni umuman ishga tushirmaymiz.
if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
  console.error(
    'SESSION_SECRET .env faylida yo‘q yoki juda qisqa (kamida 32 belgi kerak).\n' +
      'Yangi sir yaratish: node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))"'
  );
  process.exit(1);
}

const isProduction = process.env.NODE_ENV === 'production';

// Cookie'ni faqat HTTPS orqali yuborish. Server HTTPS (reverse proxy) ortida
// bo'lganda .env'da COOKIE_SECURE=true qilib qo'ying - HTTP'da true qilinsa
// brauzer cookie'ni umuman saqlamaydi va tizimga kirib bo'lmaydi.
const cookieSecure = process.env.COOKIE_SECURE === 'true';

const app = express();

// Reverse proxy (Nginx/Caddy) ortida ishlaganda haqiqiy client IP'sini va
// HTTPS holatini bilish uchun - rate limit va secure cookie shunga tayanadi.
if (process.env.TRUST_PROXY) {
  app.set('trust proxy', Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY);
}

app.disable('x-powered-by');

// Xavfsizlik header'lari. Ilova tashqi skript/stil/shrift yuklamaydi, shuning
// uchun CSP qat'iy: hamma narsa faqat o'z domenidan. style-src'da
// 'unsafe-inline' bor, chunki app.js ba'zi elementlarga style="..." atributini
// shablon orqali beradi (masalan diagramma ustunlari balandligi).
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
        fontSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        upgradeInsecureRequests: cookieSecure ? [] : null,
      },
    },
    crossOriginEmbedderPolicy: false,
    hsts: cookieSecure ? { maxAge: 15552000, includeSubDomains: true } : false,
  })
);

// So'rov tanasi hajmini cheklaymiz - katta JSON yuborib xotirani to'ldirishning
// oldini oladi.
app.use(express.json({ limit: '200kb' }));

app.use(
  session({
    store: new pgSession({ pool, tableName: 'user_sessions', createTableIfMissing: true }),
    name: 'kassa.sid',
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
      // 15 kun. `rolling: true` bilan birga bu "15 kun umuman ishlatilmasa
      // chiqib ketadi" degani - har bir so'rov muddatni yangilaydi, shuning
      // uchun kunda bir marta kirib turgan odam hech qachon chiqib qolmaydi.
      // Ilgari 8 soat edi: mobil ilovaga kechqurun kirib ertalab ochgan
      // foydalanuvchi har safar qaytadan login qilishga majbur bo'lardi.
      maxAge: 1000 * 60 * 60 * 24 * 15,
      httpOnly: true,
      secure: cookieSecure,
      sameSite: 'lax',
    },
  })
);

// Login urinishlarini cheklash - parolni tanlab topishning (brute force)
// oldini oladi. Muvaffaqiyatli kirishlar hisobga olinmaydi, faqat
// muvaffaqiyatsizlari.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Juda ko‘p urinish. 15 daqiqadan so‘ng qayta urinib ko‘ring.' },
});

// Ro'yxatdan o'tish - ochiq (sessiyasiz) endpoint va har bir chaqiruv YANGI
// kompaniya yaratadi, shuning uchun chegara login'nikidan ancha qattiq: bitta
// manzildan soatiga 5 ta. Aks holda bitta skript minglab bo'sh kompaniya
// ochib bazani to'ldirib yuborishi mumkin. Muvaffaqiyatsiz urinishlar
// (band login, kuchsiz parol) hisobga olinmaydi - odam bir necha marta
// xato qilishi normal, cheklov faqat haqiqatan yaratilgan kompaniyalarga.
const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: Number(process.env.REGISTER_RATE_LIMIT) || 5,
  skipFailedRequests: true,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Juda ko‘p ro‘yxatdan o‘tish urinishi. Bir soatdan so‘ng qayta urinib ko‘ring.' },
});

// Ochiq ro'yxatdan o'tishni butunlay o'chirib qo'yish uchun kalit (.env'da
// ALLOW_PUBLIC_REGISTRATION=false). Sukut bo'yicha yoqilgan. O'chirilganda
// endpoint 403 qaytaradi va mijozlar (web/mobil) havolani umuman
// ko'rsatmaydi - foydalanuvchilarni faqat admin yaratadi.
const registrationEnabled = process.env.ALLOW_PUBLIC_REGISTRATION !== 'false';

// Butun API uchun umumiy chegara - bitta manzildan haddan tashqari ko'p
// so'rov yuborilishining (DoS) oldini oladi. Chegara ataylab keng olingan:
// ilovaning bitta sahifasi ochilganda o'nlab so'rov ketadi va bir nechta
// xodim bitta ofis IP'si ortidan ishlashi mumkin - oddiy ishlashga
// xalaqit bermasligi kerak. Zarur bo'lsa .env'dagi API_RATE_LIMIT bilan
// o'zgartiriladi.
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: Number(process.env.API_RATE_LIMIT) || 1000,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Juda ko‘p so‘rov. Birozdan so‘ng qayta urinib ko‘ring.' },
});

app.use('/api/', apiLimiter);

// Har bir /api so'rovida (agar sessiya bo'lsa) foydalanuvchining kompaniya
// qamrovini oldindan hisoblab, req.companyId / req.allowedRegionIds /
// req.includeNullRegionDocs orqali beradi - shu bilan pastdagi endpoint'lar
// bir xil naqsh bo'yicha faqat o'z kompaniyasiga tegishli ma'lumotni
// qaytaradi (loadCompanyScope funksiyasining o'zi pastda, getUserProfile
// yonida aniqlangan).
app.use('/api/', loadCompanyScope);

// Har bir hujjat/katalog yozuvining yaratilishi/tahrirlanishi/o'chirilishini
// audit_log jadvaliga yozib boradi - "kim qachon nimani o'zgartirdi" savoliga
// javob berish uchun (moliyaviy tizim uchun zarur iz). Bitta markazlashgan
// middleware'da ishlaydi (auditLog funksiyasi pastda, AUDITABLE_RESOURCES
// yonida aniqlangan) - har bir endpoint'ga alohida qo'lda yozish shart emas.
app.use('/api/', auditLog);

function requireAuth(req, res, next) {
  if (!req.session.userId) {
    res.status(401).json({ error: 'Tizimga kirilmagan.' });
    return;
  }
  next();
}

async function getUserPermissions(userId) {
  const result = await pool.query(
    'SELECT is_admin, is_superadmin, can_create_documents, can_edit_documents, can_delete_documents FROM users WHERE id = $1',
    [userId]
  );
  return result.rows[0] || null;
}

// Administrator (is_superadmin) - eng yuqori huquq, Adminning hamma
// imkoniyatini o'z ichiga oladi (schema.sql'dagi izohga qarang). Shuning
// uchun huquq tekshiruvlarida har doim shu funksiya ishlatiladi, xom
// perms.is_admin emas - aks holda Administrator o'zi ko'rgan ma'lumotni
// tahrirlay olmasdi.
function hasAdminRights(perms) {
  return !!perms && (perms.is_admin || perms.is_superadmin);
}

// Foydalanuvchilarni va ularning huquqlarini faqat Admin boshqara oladi.
async function requireAdmin(req, res, next) {
  const perms = await getUserPermissions(req.session.userId);
  if (!hasAdminRights(perms)) {
    res.status(403).json({ error: 'Bu amal uchun Admin huquqi kerak.' });
    return;
  }
  next();
}

// Faqat Administrator qila oladigan amallar uchun (boshqa Administrator
// tayinlash / uning hisobiga tegish) - oddiy Admin bu yerga o'ta olmaydi.
//
// Kompaniyaga biriktirilmagan "platforma operatori" (company_id IS NULL) ham
// shu darajada hisoblanadi: u allaqachon barcha kompaniyani ko'radi, ya'ni
// unga Administrator huquqini bermaslikning ma'nosi yo'q - aksincha, birinchi
// Administratorni AYNAN u tayinlaydi. Bu ataylab yagona "bootstrap" yo'li:
// oddiy kompaniya admini (shu jumladan ro'yxatdan o'tish orqali kelgan
// istalgan yangi kompaniya egasi) hech qachon o'ziga bu huquqni yoza olmaydi.
async function isSuperadminUser(userId) {
  const result = await pool.query('SELECT is_superadmin, company_id FROM users WHERE id = $1', [userId]);
  const row = result.rows[0];
  return !!row && (!!row.is_superadmin || row.company_id === null);
}

// Hujjat (Kirim/Chiqim, Xarajat, Boshlang'ich qarz/qoldiq) yaratish/tahrirlash/
// o'chirish - Admin har doim ruxsatli, boshqalar uchun users jadvalidagi
// tegishli bayroq tekshiriladi.
function requireDocPermission(action) {
  const column = {
    create: 'can_create_documents',
    edit: 'can_edit_documents',
    delete: 'can_delete_documents',
  }[action];

  return async function (req, res, next) {
    const perms = await getUserPermissions(req.session.userId);
    if (!hasAdminRights(perms) && !(perms && perms[column])) {
      res.status(403).json({ error: 'Bu amal uchun huquqingiz yo‘q.' });
      return;
    }
    next();
  };
}

// Hujjatlar bo'limidagi har bir hujjat turi (Yuk beruvchiga to'lov, Mijoz
// to'lovi, Jismoniy shaxs to'lovi, Investor to'lovi, Xarajat, Kassa qoldig'i,
// Kontragent qarzi, Investor boshlang'ich qoldig'i, Mahsulot kirimi, Sotish)
// o'zining alohida, 1 dan boshlanadigan "Faktura raqami" ketma-ketligiga ega -
// bir vaqtda yozilgan bir nechta hujjat ham bir xil raqam olib qolmasligi
// uchun DB sequence ishlatiladi (sequence'lar schema.sql'da yaratiladi).
function makeInvoiceNumberGetter(sequenceName) {
  return async function getNextInvoiceNumber() {
    const result = await pool.query(`SELECT nextval('${sequenceName}') AS n`);
    return Number(result.rows[0].n);
  };
}

const getNextPaymentSupplierInvoiceNumber = makeInvoiceNumberGetter('payment_supplier_invoice_number_seq');
const getNextPaymentCustomerInvoiceNumber = makeInvoiceNumberGetter('payment_customer_invoice_number_seq');
const getNextPaymentIndividualInvoiceNumber = makeInvoiceNumberGetter('payment_individual_invoice_number_seq');
const getNextPaymentInvestorInvoiceNumber = makeInvoiceNumberGetter('payment_investor_invoice_number_seq');
const getNextExpenseInvoiceNumber = makeInvoiceNumberGetter('expense_invoice_number_seq');
const getNextCapitalContributionInvoiceNumber = makeInvoiceNumberGetter('capital_contribution_invoice_number_seq');
const getNextCashOpeningBalanceInvoiceNumber = makeInvoiceNumberGetter('cash_opening_balance_invoice_number_seq');
const getNextCounterpartyDebtInvoiceNumber = makeInvoiceNumberGetter('counterparty_debt_invoice_number_seq');
const getNextInvestorOpeningBalanceInvoiceNumber = makeInvoiceNumberGetter('investor_opening_balance_invoice_number_seq');
const getNextGoodsReceiptInvoiceNumber = makeInvoiceNumberGetter('goods_receipt_invoice_number_seq');
const getNextSaleInvoiceNumber = makeInvoiceNumberGetter('sale_invoice_number_seq');
const getNextFixedAssetPurchaseInvoiceNumber = makeInvoiceNumberGetter('fixed_asset_purchase_invoice_number_seq');
const getNextFixedAssetOpeningBalanceInvoiceNumber = makeInvoiceNumberGetter('fixed_asset_opening_balance_invoice_number_seq');
const getNextFixedAssetDepreciationInvoiceNumber = makeInvoiceNumberGetter('fixed_asset_depreciation_invoice_number_seq');
// Hayvon kirimi eski Partiya hujjati ketma-ketligini davom ettiradi:
// ko'chirilgan partiyalar o'z raqami bilan kirimga aylangan.
const getNextLivestockReceiptInvoiceNumber = makeInvoiceNumberGetter('livestock_batch_invoice_number_seq');
const getNextLivestockExpenseInvoiceNumber = makeInvoiceNumberGetter('livestock_expense_invoice_number_seq');
const getNextLivestockProductExpenseInvoiceNumber = makeInvoiceNumberGetter('livestock_product_expense_invoice_number_seq');
const getNextLivestockSaleInvoiceNumber = makeInvoiceNumberGetter('livestock_sale_invoice_number_seq');
const getNextCashConversionInvoiceNumber = makeInvoiceNumberGetter('cash_conversion_invoice_number_seq');
const getNextRegionTransferInvoiceNumber = makeInvoiceNumberGetter('region_transfer_invoice_number_seq');
const getNextProfitDistributionInvoiceNumber = makeInvoiceNumberGetter('profit_distribution_invoice_number_seq');
const getNextInvestorOffsetInvoiceNumber = makeInvoiceNumberGetter('investor_offset_invoice_number_seq');
const getNextCargoTripInvoiceNumber = makeInvoiceNumberGetter('cargo_trip_invoice_number_seq');
const getNextCargoTripExpenseInvoiceNumber = makeInvoiceNumberGetter('cargo_trip_expense_invoice_number_seq');

// Kirim/Chiqim (cash_transactions) hujjati "To'lov" (kontragent turi bo'yicha)
// yoki "Xarajat" bo'lishi mumkin - har biri o'z ketma-ketligidan foydalanadi.
const CASH_TRANSACTION_INVOICE_NUMBER_GETTERS = {
  supplier: getNextPaymentSupplierInvoiceNumber,
  customer: getNextPaymentCustomerInvoiceNumber,
  individual: getNextPaymentIndividualInvoiceNumber,
  investor: getNextPaymentInvestorInvoiceNumber,
};

// Kontragentsiz yozuvlardan "Kapital kirim" (kirim + income_category
// 'kapital') ham o'z ketma-ketligiga ega - avval u Xarajat bilan bitta
// ketma-ketlikni baham ko'rar edi va raqamlari aralashib ketardi.
function getNextCashTransactionInvoiceNumber(body) {
  if (body.counterpartyType) {
    const getter = CASH_TRANSACTION_INVOICE_NUMBER_GETTERS[body.counterpartyType];
    if (getter) return getter();
  } else if (body.incomeCategory === 'kapital') {
    return getNextCapitalContributionInvoiceNumber();
  }
  return getNextExpenseInvoiceNumber();
}

// Faktura raqamini hujjat saqlanishidan oldin, forma ochilganda ko'rsatish
// uchun oldindan band qilib beradi. Front-end shu raqamni keyin hujjatni
// saqlashda ham yuboradi, shunda ko'rsatilgan raqam va DB'ga yozilgan raqam
// bir xil bo'ladi.
function isValidInvoiceNumber(value) {
  return Number.isInteger(value) && value > 0;
}

function handleDbError(res, error, options = {}) {
  if (error.code === '23503') {
    res.status(409).json({ error: 'Bu yozuvga boshqa ma’lumotlar bog’langan, avval ularni o‘chiring.' });
    return;
  }
  if (error.code === '23505') {
    res.status(409).json({ error: options.duplicateMessage || 'Bunday nom allaqachon mavjud.' });
    return;
  }
  console.error(error);
  res.status(500).json({ error: 'Server xatosi.' });
}

const COUNTERPARTY_TABLE_BY_TYPE = { supplier: 'suppliers', customer: 'customers', individual: 'individuals', investor: 'investors' };

// Hudud orqali (Hudud -> Filial -> Kompaniya) shu hududga tegishli
// kompaniya nomini topadi - kvitansiya kartasining sarlavhasi uchun. Hudud
// berilmagan/topilmagan holatlarda tizimdagi birinchi kompaniyaga tushadi
// (odatda bitta kompaniya bo'ladi).
async function getCompanyNameForRegion(regionId) {
  if (regionId) {
    const result = await pool.query(
      `SELECT co.name FROM regions r
       JOIN branches br ON br.id = r.branch_id
       JOIN companies co ON co.id = br.company_id
       WHERE r.id = $1`,
      [regionId]
    );
    if (result.rows[0]) return result.rows[0].name;
  }
  const fallback = await pool.query('SELECT name FROM companies ORDER BY id LIMIT 1');
  return fallback.rows[0]?.name || '';
}

async function sendTelegramPhoto(chatId, pngBuffer, caption) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return;
  try {
    const form = new FormData();
    form.append('chat_id', String(chatId));
    if (caption) form.append('caption', caption);
    form.append('photo', new Blob([pngBuffer], { type: 'image/png' }), 'card.png');
    await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, { method: 'POST', body: form });
  } catch (error) {
    console.error('Telegram rasm yuborishda xatolik:', error.message);
  }
}

// Kontragentga (supplier/customer/individual/investor + uning id'si)
// biriktirilgan va hozir Aktiv bo'lgan Tg Account'larga to'lov kartasi
// rasmini yuboradi - masalan shu kontragent bo'yicha yangi Kirim/Chiqim
// kiritilganda.
async function notifyCounterpartyTgAccounts(counterpartyType, counterpartyId, pngBuffer, caption) {
  if (!counterpartyType || !counterpartyId) return;
  const result = await pool.query(
    'SELECT telegram_chat_id FROM tg_accounts WHERE counterparty_type = $1 AND counterparty_id = $2 AND is_active = true',
    [counterpartyType, counterpartyId]
  );
  await Promise.all(result.rows.map((row) => sendTelegramPhoto(row.telegram_chat_id, pngBuffer, caption)));
}

// Bir kontragentga (supplier/customer/individual/investor + uning id'si)
// biriktirilgan Tg Account'lar ro'yxatini kontragent formasidan kelgan
// tgAccounts ([{id, isActive}, ...]) bilan almashtiradi - avval shu
// kontragentga tegishli bo'lgan barcha bog'lanishlar tozalanadi, keyin
// formada qolganlari (qo'shilgan/olib tashlanmagan) qayta o'rnatiladi,
// har biri o'zining Aktiv holati bilan.
async function syncTgAccountLinks(counterpartyType, counterpartyId, tgAccounts) {
  await pool.query('UPDATE tg_accounts SET counterparty_type = NULL, counterparty_id = NULL WHERE counterparty_type = $1 AND counterparty_id = $2', [
    counterpartyType,
    counterpartyId,
  ]);
  for (const entry of tgAccounts || []) {
    const id = Number(entry?.id);
    if (!Number.isInteger(id) || id <= 0) continue;
    await pool.query('UPDATE tg_accounts SET counterparty_type = $1, counterparty_id = $2, is_active = $3 WHERE id = $4', [
      counterpartyType,
      counterpartyId,
      !!entry.isActive,
      id,
    ]);
  }
}

// Registers GET/POST/PUT/DELETE for a simple "name (+ optional single parent
// + optional extra single-value FK fields)" lookup table. table/parent/extra
// identifiers below always come from the fixed config objects in this file,
// never from request input, so the string interpolation into SQL is safe.
// tgAccountType (optional) - kontragent turi bo'lsa ('supplier'/'customer'/
// 'individual'/'investor'), GET javobiga biriktirilgan Tg Account'lar
// ({id, telegram_chat_id, phone_number, is_active}) qo'shiladi va POST/PUT'da
// body.tgAccounts ([{id, isActive}, ...]) bo'yicha bog'lanish yangilanadi.
// orgScope - bu resurs kompaniya bo'yicha qanday izolyatsiya qilinishini
// bildiradi:
//   'company'      - jadvalning o'z company_id ustuni bor (yoki, branches
//                     kabi, parent.column bevosita company_id'ning o'zi).
//   'companySelf'  - jadvalning o'zi kompaniya (companies jadvali) - t.id
//                     req.companyId'ga tenglashtiriladi.
//   'regionSelf'   - jadvalning o'zi hudud (regions) - t.id
//                     req.allowedRegionIds ichida bo'lishi kerak.
//   'regionParent' - jadvalda region_id ustuni bor (warehouses) -
//                     req.allowedRegionIds ichida bo'lishi kerak.
//   'companyShared'- "gibrid" katalog (currencies): company_id IS NULL bo'lgan
//                     yozuvlar TIZIM yozuvlari - hamma ko'radi, lekin faqat
//                     platforma operatori tahrirlay/o'chira oladi; company_id
//                     to'ldirilganlari esa faqat o'z kompaniyasiga ko'rinadi.
// Yozilmasa - kompaniya bo'yicha filtrlanmaydi (umumiy).
function registerLookupResource({ route, table, parent, extraFields, afterSave, tgAccountType, orgScope, passive, beforeDelete, duplicateMessage }) {
  const allExtras = extraFields || [];
  // readOnly maydon faqat GET javobida chiqadi - umumiy POST/PUT uni
  // yozmaydi ham, talab ham qilmaydi (masalan hayvonning ona/otasi:
  // alohida tekshiriladi va afterSave'da yoziladi).
  const extras = allExtras.filter((f) => !f.readOnly);
  const selfIsCompanyColumn = orgScope === 'company' && parent && parent.column === 'company_id';

  // Bitta qatorning SELECT shakli - GET (ro'yxat) va POST (yangi yaratilgan
  // qatorni to'liq qaytarish uchun) ikkalasida ham ishlatiladi. req'ga bog'liq
  // emas (faqat resurs konfiguratsiyasiga), shuning uchun so'rov boshiga emas,
  // shu yerga - bir marta - hisoblanadi.
  const parentSelect = parent ? `, t.${parent.column} AS parent_id, p.name AS parent_name` : '';
  const join = parent ? `LEFT JOIN ${parent.table} p ON p.id = t.${parent.column}` : '';
  // companyShared'da klient tizim yozuvini (company_id IS NULL) o'zinikidan
  // ajrata olishi kerak - tizim yozuvida tahrirlash/o'chirish tugmalari
  // ko'rsatilmaydi, chunki server ularni baribir rad etadi.
  const sharedSelect = orgScope === 'companyShared' ? ', t.company_id' : '';
  // "Passiv" (is_passive) - belgilangan yozuv ro'yxatlarda/eski hujjatlarda
  // ko'rinishda qolaveradi (bu yerda hech qanday filtrlash yo'q - GET har
  // doim hammasini qaytaradi), lekin klient uni YANGI tanlov (select)
  // ro'yxatlarida ko'rsatmaydi (app.js'dagi passiveOptions() ga qarang).
  const passiveSelect = passive ? ', t.is_passive' : '';
  const extraSelect = allExtras
    .map((f) => (f.select ? `, ${f.select} AS ${f.column}` : f.isValue ? `, t.${f.column} AS ${f.column}` : `, t.${f.column} AS ${f.column}, x_${f.column}.name AS ${f.column}_name`))
    .join('');
  const extraJoin = allExtras
    .filter((f) => !f.isValue)
    .map((f) => `LEFT JOIN ${f.table} x_${f.column} ON x_${f.column}.id = t.${f.column}`)
    .join(' ');
  const tgAccountSelect = tgAccountType
    ? `, COALESCE(
         (SELECT json_agg(json_build_object('id', ta.id, 'telegram_chat_id', ta.telegram_chat_id, 'phone_number', ta.phone_number, 'is_active', ta.is_active))
          FROM tg_accounts ta WHERE ta.counterparty_type = '${tgAccountType}' AND ta.counterparty_id = t.id),
         '[]'::json
       ) AS tg_accounts`
    : '';
  const rowSelectSql = `SELECT t.id, t.name${parentSelect}${extraSelect}${sharedSelect}${passiveSelect}${tgAccountSelect} FROM ${table} t ${join} ${extraJoin}`;

  app.get(`/api/${route}`, requireAuth, async (req, res) => {
    let where = '';
    let params = [];
    if (orgScope === 'company' || orgScope === 'companySelf') {
      const column = orgScope === 'companySelf' ? 't.id' : 't.company_id';
      where = `WHERE ($1::int IS NULL OR ${column} = $1)`;
      params = [req.companyId];
      if (selfIsCompanyColumn && req.branchId) {
        where += ' AND t.id = $2';
        params.push(req.branchId);
      }
    } else if (orgScope === 'regionSelf') {
      where = `WHERE ($1::int[] IS NULL OR t.id = ANY($1))`;
      params = [req.allowedRegionIds];
    } else if (orgScope === 'regionParent') {
      where = `WHERE ($1::int[] IS NULL OR t.region_id = ANY($1))`;
      params = [req.allowedRegionIds];
    } else if (orgScope === 'companyShared') {
      where = `WHERE (t.company_id IS NULL OR $1::int IS NULL OR t.company_id = $1)`;
      params = [req.companyId];
    }
    const result = await pool.query(`${rowSelectSql} ${where} ORDER BY t.id`, params);
    res.json(result.rows);
  });

  function validateBody(body) {
    if (!body.name || !body.name.trim()) return 'Nomi kiritilishi shart.';
    if (parent && parent.required !== false && !body.parentId) return `${parent.label} tanlanishi shart.`;
    for (const f of extras) {
      if (f.required !== false && !body[f.bodyKey]) return `${f.label} tanlanishi shart.`;
    }
    return null;
  }

  // Yangi yaratilayotgan/tahrirlanayotgan yozuv boshqa kompaniyaga
  // "sizib chiqmasligi" uchun - parentId (yoki jadvalning o'zi) so'rov
  // yuborayotgan foydalanuvchining kompaniya qamroviga tegishli ekanini
  // tekshiradi. Superadmin (req.companyId === null) uchun tekshiruvsiz.
  async function checkOrgScopeOnWrite(req, body) {
    if (req.companyId === null) return null; // platforma operatori - cheklovsiz
    if (orgScope === 'company') {
      if (selfIsCompanyColumn) {
        if (String(body.parentId) !== String(req.companyId)) return 'Faqat o‘z kompaniyangiz uchun yaratishingiz mumkin.';
      }
      return null;
    }
    if (orgScope === 'regionSelf') {
      // parent.column = branch_id
      const branchId = body.parentId;
      if (branchId && req.branchId && String(branchId) !== String(req.branchId)) {
        return 'Faqat o‘z filialingiz uchun yaratishingiz mumkin.';
      }
      if (branchId) {
        const r = await pool.query('SELECT company_id FROM branches WHERE id = $1', [branchId]);
        if (!r.rows[0] || r.rows[0].company_id !== req.companyId) return 'Bu Filial sizning kompaniyangizga tegishli emas.';
      }
      return null;
    }
    if (orgScope === 'regionParent') {
      // parent.column = region_id
      const regionId = body.parentId;
      if (regionId && !(req.allowedRegionIds || []).some((id) => String(id) === String(regionId))) {
        return 'Bu Hudud sizning kompaniyangizga tegishli emas.';
      }
      return null;
    }
    return null;
  }

  // Mavjud (id bo'yicha) yozuv haqiqatan ham so'rov yuborayotgan
  // foydalanuvchining kompaniya qamroviga tegishli ekanini tekshiradi -
  // PUT/DELETE'da IDOR (boshqa kompaniyaning yozuvini tahrirlash/o'chirish)
  // oldini olish uchun.
  async function checkOrgScopeOnExisting(req, id) {
    if (req.companyId === null) return true;
    if (orgScope === 'company') {
      if (selfIsCompanyColumn && req.branchId && String(id) !== String(req.branchId)) return false;
      const r = await pool.query(`SELECT company_id FROM ${table} WHERE id = $1`, [id]);
      return !!r.rows[0] && r.rows[0].company_id === req.companyId;
    }
    if (orgScope === 'companySelf') {
      return Number(id) === req.companyId;
    }
    if (orgScope === 'companyShared') {
      // Tizim yozuvi (company_id IS NULL) kompaniya foydalanuvchisi uchun
      // faqat o'qishga ochiq - uni tahrirlab/o'chirib bo'lmaydi.
      const r = await pool.query(`SELECT company_id FROM ${table} WHERE id = $1`, [id]);
      return !!r.rows[0] && r.rows[0].company_id === req.companyId;
    }
    if (orgScope === 'regionSelf') {
      return (req.allowedRegionIds || []).some((rid) => String(rid) === String(id));
    }
    if (orgScope === 'regionParent') {
      const r = await pool.query(`SELECT region_id FROM ${table} WHERE id = $1`, [id]);
      if (!r.rows[0]) return false;
      return (req.allowedRegionIds || []).some((rid) => String(rid) === String(r.rows[0].region_id));
    }
    return true;
  }

  app.post(`/api/${route}`, requireAuth, requireDocPermission('create'), async (req, res) => {
    const body = req.body || {};
    const error = validateBody(body);
    if (error) {
      res.status(400).json({ error });
      return;
    }
    const scopeError = await checkOrgScopeOnWrite(req, body);
    if (scopeError) {
      res.status(403).json({ error: scopeError });
      return;
    }
    // Yangi yozuv QAYSI kompaniyaga tegishli bo'lishini req.companyId emas,
    // req.userCompanyId hal qiladi: Administratorda req.companyId ataylab NULL
    // (u hammasini ko'radi), lekin u ham yaratgan yozuvi o'z kompaniyasiga
    // tushishi kerak - aks holda har bir katalog yozuvi "tizim yozuvi" bo'lib
    // qolardi. Haqiqiy platforma operatorida ikkalasi ham NULL, ya'ni bu
    // yerdagi xatti-harakat avvalgidek qoladi.
    if (orgScope === 'company' && !selfIsCompanyColumn && req.userCompanyId === null) {
      res.status(400).json({ error: 'Foydalanuvchi hech qanday kompaniyaga biriktirilmagan.' });
      return;
    }
    // Kompaniyani faqat platforma operatori (va kelgusidagi ro'yxatdan o'tish
    // oqimi) yaratadi - kompaniyaga biriktirilgan foydalanuvchi o'zi ko'ra
    // olmaydigan yangi kompaniyalarni ochib tashlamasligi kerak.
    if (orgScope === 'companySelf' && req.companyId !== null) {
      res.status(403).json({ error: 'Yangi kompaniya yaratish huquqingiz yo‘q.' });
      return;
    }

    try {
      const extraColumns = extras.map((f) => f.column);
      const columns = ['name', ...(parent ? [parent.column] : []), ...extraColumns, ...(passive ? ['is_passive'] : [])];
      const values = [
        body.name.trim(),
        ...(parent ? [body.parentId || null] : []),
        ...extras.map((f) => body[f.bodyKey] || null),
        ...(passive ? [!!body.isPassive] : []),
      ];
      // companyShared'da req.userCompanyId NULL bo'lishi ham to'g'ri: platforma
      // operatori yaratgan yozuv barcha kompaniyalarga ko'rinadigan tizim
      // yozuviga (masalan So'm/Dollar) aylanadi. Kompaniyaga biriktirilgan
      // Administrator esa o'z kompaniyasining yozuvini yaratadi.
      if ((orgScope === 'company' && !selfIsCompanyColumn) || orgScope === 'companyShared') {
        columns.push('company_id');
        values.push(req.userCompanyId);
      }
      const placeholders = values.map((_, i) => `$${i + 1}`).join(', ');
      const result = await pool.query(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders}) RETURNING id`, values);
      const newId = result.rows[0].id;
      if (afterSave) await afterSave(newId, body);
      if (tgAccountType) await syncTgAccountLinks(tgAccountType, newId, body.tgAccounts);
      // {id} emas, to'liq qatorni qaytaramiz (GET ro'yxatidagi bilan bir xil
      // shakl) - mobil ilova (createLookupRaw -> NamedItem.fromJson) yangi
      // yaratilgan yozuvni darhol ro'yxatga/tanlovga qo'shish uchun to'liq
      // maydonlarni (name, parent_id, parent_name, ...) kutadi; oldin faqat
      // {id} qaytgani uchun bu yerda har doim "Server xatosi" chiqardi -
      // yozuv baribir yaratilgan bo'lardi, shuning uchun sahifadan chiqib
      // qayta kirilganda paydo bo'lardi. Web buni e'tiborsiz qoldiradi (u
      // faqat .id o'qib qolganini tashlaydi), shuning uchun bu xavfsiz.
      const createdRow = await pool.query(`${rowSelectSql} WHERE t.id = $1`, [newId]);
      res.status(201).json(createdRow.rows[0] || { id: newId });
    } catch (error) {
      handleDbError(res, error, { duplicateMessage });
    }
  });

  app.put(`/api/${route}/:id`, requireAuth, requireDocPermission('edit'), async (req, res) => {
    const body = req.body || {};
    const error = validateBody(body);
    if (error) {
      res.status(400).json({ error });
      return;
    }
    if (orgScope && !(await checkOrgScopeOnExisting(req, req.params.id))) {
      res.status(404).json({ error: 'Topilmadi.' });
      return;
    }
    const scopeError = await checkOrgScopeOnWrite(req, body);
    if (scopeError) {
      res.status(403).json({ error: scopeError });
      return;
    }

    try {
      const extraColumns = extras.map((f) => f.column);
      const setColumns = ['name', ...(parent ? [parent.column] : []), ...extraColumns, ...(passive ? ['is_passive'] : [])];
      const values = [
        body.name.trim(),
        ...(parent ? [body.parentId || null] : []),
        ...extras.map((f) => body[f.bodyKey] || null),
        ...(passive ? [!!body.isPassive] : []),
      ];
      const setClause = setColumns.map((col, i) => `${col} = $${i + 1}`).join(', ');
      await pool.query(`UPDATE ${table} SET ${setClause} WHERE id = $${values.length + 1}`, [...values, req.params.id]);
      if (afterSave) await afterSave(Number(req.params.id), body);
      if (tgAccountType) await syncTgAccountLinks(tgAccountType, Number(req.params.id), body.tgAccounts);
      res.json({ ok: true });
    } catch (error) {
      handleDbError(res, error, { duplicateMessage });
    }
  });

  app.delete(`/api/${route}/:id`, requireAuth, requireDocPermission('delete'), async (req, res) => {
    if (orgScope && !(await checkOrgScopeOnExisting(req, req.params.id))) {
      res.status(404).json({ error: 'Topilmadi.' });
      return;
    }
    // Kompaniya o'zini o'chira olmasligi kerak: users.company_id ON DELETE
    // SET NULL bo'lgani uchun, o'chirilgan kompaniyaning foydalanuvchilari
    // company_id = NULL bilan qolardi - bu esa loadCompanyScope bo'yicha
    // "platforma operatori", ya'ni BARCHA kompaniyalarni ko'radigan huquq.
    if (orgScope === 'companySelf' && req.companyId !== null) {
      res.status(403).json({ error: 'Kompaniyani o‘chirish huquqingiz yo‘q.' });
      return;
    }
    const deleteError = beforeDelete ? await beforeDelete(req.params.id) : null;
    if (deleteError) {
      res.status(400).json({ error: deleteError });
      return;
    }
    try {
      await pool.query(`DELETE FROM ${table} WHERE id = $1`, [req.params.id]);
      res.json({ ok: true });
    } catch (error) {
      handleDbError(res, error);
    }
  });
}

// Foydalanuvchining tashkiliy joylashuvi (Kompaniya/Filial/Hudud/Ombor) va unga
// biriktirilgan kassalar - login javobida va sessiya tekshiruvida ishlatiladi,
// masalan profil menyusida ko'rsatish yoki Kirim/Chiqim formasida Hududni
// avtomatik tanlash uchun.
async function getUserProfile(userId) {
  const result = await pool.query(
    `SELECT u.id, u.login, u.display_name,
      u.is_admin, u.is_superadmin, u.can_create_documents, u.can_edit_documents, u.can_delete_documents,
      u.company_id, co.name AS company_name,
      -- Kompaniyaning asosiy valyutasi: Balans va Dashboard jamlari aynan shu
      -- valyutada ko'rsatiladi, shuning uchun profil bilan birga yetkaziladi
      -- (klient buning uchun alohida so'rov qilmasin).
      co.base_currency_id, bcur.name AS base_currency_name,
      u.branch_id, br.name AS branch_name,
      u.region_id, rg.name AS region_name,
      u.warehouse_id, wh.name AS warehouse_name,
      COALESCE(
        (SELECT json_agg(json_build_object('id', cr.id, 'name', cr.name, 'is_passive', cr.is_passive) ORDER BY cr.id)
         FROM user_cash_registers ucr
         JOIN cash_registers cr ON cr.id = ucr.cash_register_id
         WHERE ucr.user_id = u.id),
        '[]'::json
      ) AS cash_registers
    FROM users u
    LEFT JOIN companies co ON co.id = u.company_id
    LEFT JOIN currencies bcur ON bcur.id = co.base_currency_id
    LEFT JOIN branches br ON br.id = u.branch_id
    LEFT JOIN regions rg ON rg.id = u.region_id
    LEFT JOIN warehouses wh ON wh.id = u.warehouse_id
    WHERE u.id = $1`,
    [userId]
  );
  return result.rows[0] || null;
}

// ---------- Kompaniya izolyatsiyasi ----------
// Har bir kompaniya faqat o'ziga tegishli ma'lumotni ko'rishi/o'zgartirishi
// kerak (Hudud -> Filial -> Kompaniya zanjiri orqali). company_id NULL
// bo'lgan foydalanuvchi - "platforma operatori" (hech qanday aniq kompaniyaga
// biriktirilmagan) - cheklovsiz, hammasini ko'radi; bu yangi kompaniya
// ochilganda birinchi admin foydalanuvchini yaratish uchun kerak. Amalda
// bugungi barcha oddiy foydalanuvchilar (shu jumladan Admin) muayyan
// kompaniyaga biriktirilgan bo'ladi.

// Tizimdagi eng birinchi (eng eski) kompaniya - eski, hali region_id
// belgilanmagan hujjatlar (backfill qilinmagan) shu kompaniyaga tegishli deb
// hisoblanadi. Ishga tushgandan keyin o'zgarmaydi, shuning uchun keshlanadi.
let cachedDefaultCompanyId;
async function getDefaultCompanyId() {
  if (cachedDefaultCompanyId === undefined) {
    const result = await pool.query('SELECT id FROM companies ORDER BY id LIMIT 1');
    cachedDefaultCompanyId = result.rows[0]?.id ?? null;
  }
  return cachedDefaultCompanyId;
}

async function getCompanyRegionIds(companyId) {
  const result = await pool.query(
    `SELECT r.id FROM regions r JOIN branches b ON b.id = r.branch_id WHERE b.company_id = $1`,
    [companyId]
  );
  return result.rows.map((r) => r.id);
}

async function loadCompanyScope(req, res, next) {
  if (!req.session.userId) {
    next();
    return;
  }
  try {
    const result = await pool.query('SELECT company_id, is_superadmin, is_admin, branch_id FROM users WHERE id = $1', [
      req.session.userId,
    ]);
    const userCompanyId = result.rows[0]?.company_id ?? null;
    // Ikkita ALOHIDA tushuncha, ataylab aralashtirilmaydi:
    //   req.userCompanyId - foydalanuvchi QAYSI kompaniyaga tegishli. Yangi
    //                       yozuv yaratilganda uning company_id'si shundan
    //                       olinadi (Administrator ham o'z kompaniyasida
    //                       yaratadi - aks holda yozuv egasiz qolardi).
    //   req.companyId     - KO'RISH/TAHRIRLASH qamrovi. NULL = cheklovsiz.
    //                       Butun fayl bo'ylab "=== null" tekshiruvlari aynan
    //                       shunga tayanadi, shuning uchun Administratorni
    //                       cheklovsiz qilish uchun bitta shu joy yetarli.
    const unrestricted = userCompanyId === null || !!result.rows[0]?.is_superadmin;
    req.userCompanyId = userCompanyId;
    req.companyId = unrestricted ? null : userCompanyId;
    // req.branchId - admin bo'lmagan va Filialga biriktirilgan foydalanuvchi
    // faqat O'Z filialining ma'lumotini ko'radi: allowedRegionIds shu filial
    // hududlari bilan toraytiriladi. Hujjatlar va hisobotlarning ko'pchiligi
    // allowedRegionIds orqali filtrlangani uchun shu bitta joy yetarli;
    // regionId ixtiyoriy bo'lgan (berilmasa "hammasi") sverkalar esa
    // regionFilterIds() orqali alohida toraytiriladi. Admin kompaniyani
    // to'liq ko'rishda davom etadi.
    const branchId = result.rows[0]?.branch_id ?? null;
    req.branchId = !unrestricted && !result.rows[0]?.is_admin && branchId ? branchId : null;
    if (unrestricted) {
      // Platforma operatori yoki Administrator - hamma kompaniya, shu
      // jumladan hududi biriktirilmagan ("yetim") hujjatlar ham ko'rinadi.
      req.allowedRegionIds = null;
      req.includeNullRegionDocs = true;
    } else {
      req.allowedRegionIds = await getCompanyRegionIds(userCompanyId);
      req.includeNullRegionDocs = userCompanyId === (await getDefaultCompanyId());
      if (req.branchId) {
        const branchRegions = await pool.query('SELECT id FROM regions WHERE branch_id = $1', [req.branchId]);
        const branchRegionIds = new Set(branchRegions.rows.map((r) => r.id));
        req.allowedRegionIds = req.allowedRegionIds.filter((id) => branchRegionIds.has(id));
        // Hududi yo'q eski hujjatlar hech qaysi filialga tegishli emas.
        req.includeNullRegionDocs = false;
      }
    }
    next();
  } catch (error) {
    next(error);
  }
}

// ---------- Audit log ----------
// URL'dagi resurs nomi (kebab-case) -> haqiqiy jadval nomi (snake_case).
// Faqat shu ro'yxatdagi resurslar audit qilinadi - ro'yxatda yo'q yo'llar
// (hisobotlar, /api/session, /api/my/... kabi) e'tiborsiz qoldiriladi.
const AUDITABLE_RESOURCES = {
  companies: 'companies',
  directions: 'directions',
  branches: 'branches',
  regions: 'regions',
  warehouses: 'warehouses',
  currencies: 'currencies',
  'currency-rates': 'currency_rates',
  'cash-register-types': 'cash_register_types',
  'expense-types': 'expense_types',
  'expense-names': 'expense_names',
  suppliers: 'suppliers',
  customers: 'customers',
  individuals: 'individuals',
  'fixed-asset-types': 'fixed_asset_types',
  brands: 'brands',
  units: 'units',
  investors: 'investors',
  'fixed-assets': 'fixed_assets',
  'fixed-asset-purchases': 'fixed_asset_purchases',
  'fixed-asset-opening-balances': 'fixed_asset_opening_balances',
  'product-types': 'product_types',
  products: 'products',
  'cash-registers': 'cash_registers',
  'cash-transactions': 'cash_transactions',
  'cash-conversions': 'cash_conversions',
  'region-transfers': 'region_transfers',
  'counterparty-debts': 'counterparty_debts',
  'cash-opening-balances': 'cash_opening_balances',
  'goods-receipts': 'goods_receipts',
  sales: 'sales',
  'livestock-batches': 'livestock_batches',
  'livestock-receipts': 'livestock_receipts',
  'livestock-expenses': 'livestock_expenses',
  'livestock-product-expenses': 'livestock_product_expenses',
  'livestock-grazing-logs': 'livestock_grazing_logs',
  'livestock-sales': 'livestock_sales',
  'investor-opening-balances': 'investor_opening_balances',
  'profit-distributions': 'profit_distributions',
  'tg-accounts': 'tg_accounts',
  users: 'users',
};

// Markazlashgan audit middleware: /api/<resurs> (POST - yaratish) yoki
// /api/<resurs>/<id> (PUT - tahrirlash, DELETE - o'chirish) shakliga mos
// so'rovlar uchun, agar resurs AUDITABLE_RESOURCES'da bo'lsa, javob
// muvaffaqiyatli (2xx) bo'lgandan keyin audit_log'ga yozadi. Tahrirlash/
// o'chirishdan OLDINGI holat (before_data) handler ishga tushishidan oldin
// o'qib olinadi - handler o'zi yozuvni o'zgartirgandan/o'chirgandan keyin
// buni qilish endi kech bo'lardi.
async function auditLog(req, res, next) {
  const match = req.path.match(/^\/([a-z-]+)(?:\/(\d+))?$/);
  if (!match || !req.session.userId) {
    next();
    return;
  }
  const [, resource, idStr] = match;
  const table = AUDITABLE_RESOURCES[resource];
  if (!table) {
    next();
    return;
  }

  const isCreate = req.method === 'POST' && !idStr;
  const isUpdate = req.method === 'PUT' && idStr;
  const isDelete = req.method === 'DELETE' && idStr;
  if (!isCreate && !isUpdate && !isDelete) {
    next();
    return;
  }

  let beforeData = null;
  if (idStr) {
    try {
      const result = await pool.query(`SELECT * FROM ${table} WHERE id = $1`, [idStr]);
      beforeData = result.rows[0] || null;
    } catch (error) {
      console.error('Audit log (oldingi holatni o‘qishda) xatosi:', error);
    }
  }

  const userId = req.session.userId;
  const userLogin = req.session.login || '';
  const companyId = req.companyId;
  const originalJson = res.json.bind(res);
  res.json = (body) => {
    if (res.statusCode >= 200 && res.statusCode < 300) {
      const recordId = isCreate ? Number(body?.id) : Number(idStr);
      if (Number.isInteger(recordId) && recordId > 0) {
        const action = isCreate ? 'create' : isUpdate ? 'update' : 'delete';
        pool
          .query(
            `INSERT INTO audit_log (user_id, user_login, company_id, action, table_name, record_id, before_data)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [userId, userLogin, companyId, action, table, recordId, beforeData ? JSON.stringify(beforeData) : null]
          )
          .catch((error) => console.error('Audit log yozishda xatolik:', error));
      }
    }
    return originalJson(body);
  };
  next();
}

// GET ro'yxatlarida ustunning nomi region_id (t.region_id) bo'lgan holatlar
// uchun qayta ishlatiladigan SQL bo'lagi + parametrlar. nullable=true bo'lsa,
// region_id IS NULL yozuvlar faqat "standart" (birinchi) kompaniya
// foydalanuvchisiga ko'rinadi (eski, region biriktirilmagan hujjatlar).
function regionScopeSql(req, column, paramOffset, { nullable = false } = {}) {
  const regionParam = `$${paramOffset}`;
  if (!nullable) {
    return { sql: `(${regionParam}::int[] IS NULL OR ${column} = ANY(${regionParam}))`, params: [req.allowedRegionIds] };
  }
  const nullParam = `$${paramOffset + 1}`;
  return {
    sql: `(${regionParam}::int[] IS NULL OR ${column} = ANY(${regionParam}) OR (${column} IS NULL AND ${nullParam}::boolean))`,
    params: [req.allowedRegionIds, req.includeNullRegionDocs],
  };
}

// Yuqoridagiga o'xshash, lekin to'g'ridan-to'g'ri company_id ustuni bor
// jadvallar uchun (katalog jadvallari, currency_rates).
function companyScopeSql(req, column, paramOffset) {
  const param = `$${paramOffset}`;
  return { sql: `(${param}::int IS NULL OR ${column} = ${param})`, params: [req.companyId] };
}

// Mavjud (id bo'yicha) yozuv to'g'ridan-to'g'ri company_id ustuniga ega
// jadvalda so'rov yuborayotgan foydalanuvchining kompaniyasiga tegishli
// ekanini tekshiradi - PUT/DELETE'da IDOR oldini olish uchun (o'z
// kompaniyasi qiyofasida boshqa kompaniyaning yozuvini tahrirlash/o'chirish).
async function recordBelongsToCompany(req, table, id, column = 'company_id') {
  if (req.companyId === null) return true;
  const result = await pool.query(`SELECT ${column} AS company_id FROM ${table} WHERE id = $1`, [id]);
  return !!result.rows[0] && result.rows[0].company_id === req.companyId;
}

// Yuqoridagiga o'xshash, lekin region_id orqali (hujjat jadvallari uchun) -
// mavjud yozuvning hududi so'rov yuborayotgan foydalanuvchining kompaniya
// qamroviga tegishli ekanini tekshiradi.
async function recordRegionInScope(req, table, id, column = 'region_id') {
  if (req.companyId === null) return true;
  const result = await pool.query(`SELECT ${column} AS region_id FROM ${table} WHERE id = $1`, [id]);
  if (!result.rows[0]) return false;
  const regionId = result.rows[0].region_id;
  if (regionId === null || regionId === undefined) return req.includeNullRegionDocs;
  return (req.allowedRegionIds || []).some((rid) => String(rid) === String(regionId));
}

// So'rov (POST/PUT) body'sida yuborilgan regionId qiymati so'rov
// yuborayotgan foydalanuvchining kompaniya qamroviga tegishli ekanini
// tekshiradi - boshqa kompaniyaning hududiga hujjat yozib qo'yishning oldini
// oladi (IDOR).
function regionIdInScope(req, regionId) {
  if (req.companyId === null) return true;
  if (regionId === null || regionId === undefined || regionId === '') return true;
  return (req.allowedRegionIds || []).some((rid) => String(rid) === String(regionId));
}

// regionId ixtiyoriy bo'lgan hisobotlar uchun hudud filtri (int[] parametr):
// regionId berilsa - faqat u; berilmasa - filial foydalanuvchisiga (req.branchId)
// o'z filialining hududlari, qolganlarga null ("cheklovsiz", avvalgidek).
function regionFilterIds(req, regionId) {
  if (regionId) return [regionId];
  return req.branchId ? req.allowedRegionIds || [] : null;
}

// Berilgan id'larning barchasi (masalan hujjat qatorlarida tanlangan
// mahsulotlar) so'rov yuborayotgan foydalanuvchining kompaniyasiga
// tegishli company_id ustuni bor jadvalda ekanini tekshiradi - boshqa
// kompaniyaning katalog elementini (masalan Mahsulot) hujjatga yozib
// qo'yishning oldini oladi.
async function idsBelongToCompanyId(companyId, table, ids) {
  if (companyId === null || companyId === undefined) return true;
  const uniqueIds = [...new Set((ids || []).filter((id) => id !== null && id !== undefined && id !== ''))];
  if (!uniqueIds.length) return true;
  const result = await pool.query(`SELECT count(*)::int AS count FROM ${table} WHERE id = ANY($1::int[]) AND company_id = $2`, [
    uniqueIds,
    companyId,
  ]);
  return result.rows[0].count === uniqueIds.length;
}

async function idsBelongToCompany(req, table, ids) {
  return idsBelongToCompanyId(req.companyId, table, ids);
}

// Hujjatga yozilayotgan kassa so'rov yuborayotgan foydalanuvchining
// kompaniyasiga tegishli ekanini tekshiradi. Buni isCashRegisterAllowedForUser
// bilan almashtirib bo'lmaydi: u faqat foydalanuvchining SHAXSIY kassa
// biriktiruvini tekshiradi va biriktiruv umuman bo'lmasa (odatdagi holat)
// hammasiga ruxsat beradi - ya'ni o'zi begona kompaniyaning kassasiga yozib
// qo'yishdan himoya qilmaydi.
async function cashRegisterInScope(req, cashRegisterId) {
  if (cashRegisterId === null || cashRegisterId === undefined || cashRegisterId === '') return true;
  return recordBelongsToCompany(req, 'cash_registers', cashRegisterId);
}

// Hujjatga biriktirilayotgan kontragent (yuk beruvchi/mijoz/jismoniy shaxs/
// investor) so'rov yuborayotgan foydalanuvchining kompaniyasiga tegishli
// ekanini tekshiradi.
async function counterpartyInScope(req, counterpartyType, counterpartyId) {
  if (!counterpartyType || !counterpartyId) return true;
  const table = COUNTERPARTY_TABLE_BY_TYPE[counterpartyType];
  if (!table) return true;
  return idsBelongToCompany(req, table, [counterpartyId]);
}

// Login mavjud emasligini javob vaqtidan bilib olishning oldini olish uchun -
// foydalanuvchi topilmasa ham bcrypt bir marta baribir ishlatiladi, shunda
// mavjud va mavjud bo'lmagan login uchun javob vaqti bir xil bo'ladi.
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('dummy-password-for-timing-safety', 10);

// ---------- Bir nechta akkaunt (akkaunt almashtirish) ----------
// Bitta brauzerda bir nechta akkauntga (masalan, har bir filialga alohida
// login) kirib olib, ular orasida parolsiz almashish mumkin. Sessiyada
// accountIds - shu brauzerda parol bilan tasdiqlangan foydalanuvchilar
// ro'yxati; userId - hozir faol bo'lgani. Almashtirishga faqat shu
// ro'yxatdagilarga ruxsat beriladi, ya'ni har bir akkaunt kamida bir marta
// o'z paroli bilan kiritilgan bo'lishi shart.
function sessionAccountIds(req) {
  if (Array.isArray(req.session.accountIds)) return req.session.accountIds;
  return req.session.userId ? [req.session.userId] : [];
}

// Sessiyani yangilab (fiksatsiyaning oldini olish uchun - login'dagi kabi)
// berilgan foydalanuvchini faol qiladi. accountIds yangi sessiyaga ko'chiriladi.
function startUserSession(req, user, accountIds) {
  return new Promise((resolve, reject) => {
    req.session.regenerate(async (regenerateError) => {
      if (regenerateError) {
        reject(regenerateError);
        return;
      }
      try {
        req.session.userId = user.id;
        req.session.displayName = user.display_name;
        req.session.login = user.login;
        req.session.accountIds = [...new Set([...accountIds, user.id])];
        const profile = await getUserProfile(user.id);
        req.session.regionId = profile.region_id;
        resolve(profile);
      } catch (error) {
        reject(error);
      }
    });
  });
}

app.post('/api/login', loginLimiter, async (req, res) => {
  const { login, password, addAccount } = req.body || {};

  if (typeof login !== 'string' || typeof password !== 'string' || !login || !password) {
    res.status(400).json({ error: 'Iltimos, login va parolni kiriting.' });
    return;
  }

  try {
    const result = await pool.query('SELECT id, password_hash, display_name FROM users WHERE login = $1', [login]);
    const user = result.rows[0];
    const passwordMatches = await bcrypt.compare(password, user ? user.password_hash : DUMMY_PASSWORD_HASH);

    if (!user || !passwordMatches) {
      res.status(401).json({ error: 'Login yoki parol noto‘g‘ri.' });
      return;
    }

    // Sessiya fiksatsiyasining oldini olish - kirishdan oldin mavjud bo'lgan
    // sessiya identifikatorini yangisiga almashtiramiz. addAccount bo'lsa
    // avval kirilgan akkauntlar saqlanib qoladi (akkaunt qo'shish).
    const keepIds = addAccount ? sessionAccountIds(req) : [];
    const profile = await startUserSession(req, { ...user, login }, keepIds);
    res.json({ displayName: user.display_name, profile });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Server xatosi. Birozdan so‘ng qayta urinib ko‘ring.' });
  }
});

// ---------- Ro'yxatdan o'tish ----------
// Ochiq (sessiyasiz) endpoint: yangi mijoz o'zi kompaniya ochadi va o'sha
// kompaniyaning birinchi Admini bo'ladi. Admin yaratadigan /api/users'dan
// tub farqi - u yerda kompaniya allaqachon bor, bu yerda esa hali yo'q.
// Shuning uchun butun tashkiliy zanjir (Kompaniya -> Filial -> Hudud ->
// Ombor) bitta tranzaksiyada birga yaratiladi: hujjatlar kompaniyaga
// aynan hudud (region_id) orqali bog'lanadi, ya'ni kamida bitta hudud
// bo'lmasa yangi foydalanuvchi umuman hujjat kirita olmaydi.
const REGISTRATION_DEFAULTS = {
  branchName: 'Asosiy filial',
  regionName: 'Asosiy hudud',
  warehouseName: 'Asosiy ombor',
  // Kassa turi kompaniyaga tegishli (company_id NOT NULL) va u bo'sh bo'lsa
  // umuman Kassa yaratib bo'lmaydi - shuning uchun eng keng tarqalgan
  // ikkitasi darhol beriladi. Valyuta esa tizim darajasida (company_id IS
  // NULL - So'm, Dollar) bo'lgani uchun yangi kompaniyaga nusxalash shart
  // emas, u avtomatik ko'rinadi.
  cashRegisterTypes: ['Naqd kassa', 'Plastik karta'],
};

// Login manzil satrida, audit jurnalida va boshqa foydalanuvchilarga
// ko'rinadi - shuning uchun oddiy, bir xil o'qiladigan belgilar bilan
// cheklaymiz (bo'sh joy, kirill "а"/lotin "a" chalkashligi va h.k. yo'q).
function validateLogin(login) {
  if (login.length < 3 || login.length > 50) {
    return 'Login 3 tadan 50 tagacha belgidan iborat bo‘lishi kerak.';
  }
  if (!/^[a-zA-Z0-9._-]+$/.test(login)) {
    return 'Loginda faqat lotin harflari, raqamlar va . _ - belgilari bo‘lishi mumkin.';
  }
  return null;
}

app.post('/api/register', registerLimiter, async (req, res) => {
  if (!registrationEnabled) {
    res.status(403).json({ error: 'Ro‘yxatdan o‘tish yopilgan. Administrator bilan bog‘laning.' });
    return;
  }

  const { companyName, displayName, login, password, baseCurrencyId } = req.body || {};
  const trimmedCompany = typeof companyName === 'string' ? companyName.trim() : '';
  const trimmedName = typeof displayName === 'string' ? displayName.trim() : '';
  const trimmedLogin = typeof login === 'string' ? login.trim() : '';

  if (!trimmedCompany || !trimmedName || !trimmedLogin || typeof password !== 'string' || !password) {
    res.status(400).json({ error: 'Kompaniya nomi, ism, login va parol kiritilishi shart.' });
    return;
  }
  if (trimmedCompany.length > 200 || trimmedName.length > 200) {
    res.status(400).json({ error: 'Kompaniya nomi va ism 200 belgidan oshmasligi kerak.' });
    return;
  }

  const loginError = validateLogin(trimmedLogin);
  if (loginError) {
    res.status(400).json({ error: loginError });
    return;
  }

  const passwordError = validatePassword(password);
  if (passwordError) {
    res.status(400).json({ error: passwordError });
    return;
  }

  // Kompaniyaning asosiy valyutasi. Ro'yxatdan o'tayotgan odam hali tizimga
  // kirmagani uchun faqat TIZIM valyutalari (company_id IS NULL - So'm,
  // Dollar) ichidan tanlaydi; boshqa kompaniyaning o'z valyutasini yozib
  // yuborishning oldi shu tekshiruv bilan olinadi.
  const systemCurrencies = await pool.query('SELECT id FROM currencies WHERE company_id IS NULL');
  const allowedCurrencyIds = systemCurrencies.rows.map((r) => String(r.id));
  const selectedCurrencyId = baseCurrencyId ? String(baseCurrencyId) : '';
  if (!selectedCurrencyId || !allowedCurrencyIds.includes(selectedCurrencyId)) {
    res.status(400).json({ error: 'Kompaniya valyutasi tanlanishi shart.' });
    return;
  }

  const client = await pool.connect();
  let createdUserId = null;
  try {
    await client.query('BEGIN');

    // Login bandligini oldindan tekshiramiz. Bazadagi UNIQUE cheklovga
    // tayanib bo'lmaydi: u registrni farqlaydi, ya'ni "Admin" va "admin"
    // ikkalasi ham o'tib ketardi va keyin kirishda chalkashlik chiqardi.
    const taken = await client.query('SELECT 1 FROM users WHERE lower(login) = lower($1)', [trimmedLogin]);
    if (taken.rows[0]) {
      await client.query('ROLLBACK');
      res.status(409).json({ error: 'Bu login band. Boshqasini tanlang.' });
      return;
    }

    const company = await client.query('INSERT INTO companies (name, base_currency_id) VALUES ($1, $2) RETURNING id', [
      trimmedCompany,
      Number(selectedCurrencyId),
    ]);
    const companyId = company.rows[0].id;
    // Asosiy valyutaning o'ziga "1 = 1" qulflangan kurs yozuvi - qolgan barcha
    // kurslar shunga nisbatan yuritiladi (Ma'lumotlar > Kompaniyalarda valyuta
    // qo'lda o'zgartirilgandagi bilan bir xil xatti-harakat).
    await syncCompanyBaseCurrencyRate(companyId, Number(selectedCurrencyId), client);

    const branch = await client.query('INSERT INTO branches (name, company_id) VALUES ($1, $2) RETURNING id', [
      REGISTRATION_DEFAULTS.branchName,
      companyId,
    ]);
    const branchId = branch.rows[0].id;

    const region = await client.query('INSERT INTO regions (name, branch_id) VALUES ($1, $2) RETURNING id', [
      REGISTRATION_DEFAULTS.regionName,
      branchId,
    ]);
    const regionId = region.rows[0].id;

    const warehouse = await client.query('INSERT INTO warehouses (name, region_id) VALUES ($1, $2) RETURNING id', [
      REGISTRATION_DEFAULTS.warehouseName,
      regionId,
    ]);
    const warehouseId = warehouse.rows[0].id;

    for (const name of REGISTRATION_DEFAULTS.cashRegisterTypes) {
      await client.query('INSERT INTO cash_register_types (name, company_id) VALUES ($1, $2)', [name, companyId]);
    }

    // Birinchi foydalanuvchi - o'z kompaniyasining to'liq huquqli Admini:
    // undan keyingi xodimlarni endi u Sozlamalar > Foydalanuvchilar orqali
    // o'zi qo'shadi (va ularga tor huquq beradi).
    const user = await client.query(
      `INSERT INTO users
        (login, password_hash, display_name, company_id, branch_id, region_id, warehouse_id,
         is_admin, can_create_documents, can_edit_documents, can_delete_documents)
       VALUES ($1, $2, $3, $4, $5, $6, $7, true, true, true, true) RETURNING id`,
      [trimmedLogin, await bcrypt.hash(password, 10), trimmedName, companyId, branchId, regionId, warehouseId]
    );
    createdUserId = user.rows[0].id;

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    handleDbError(res, error, { duplicateMessage: 'Bu login band. Boshqasini tanlang.' });
    return;
  } finally {
    client.release();
  }

  // Ro'yxatdan o'tgan odam darhol ishlay boshlashi kerak - alohida kirishga
  // majburlamaymiz. Sessiya login'dagi kabi yangilanadi (sessiya
  // fiksatsiyasining oldini olish uchun).
  req.session.regenerate(async (regenerateError) => {
    if (regenerateError) {
      console.error('Register session regenerate error:', regenerateError);
      res.status(500).json({ error: 'Hisob yaratildi, lekin tizimga kirib bo‘lmadi. Login va parol bilan kiring.' });
      return;
    }
    try {
      req.session.userId = createdUserId;
      req.session.displayName = trimmedName;
      req.session.login = trimmedLogin;
      const profile = await getUserProfile(createdUserId);
      req.session.regionId = profile.region_id;
      res.status(201).json({ displayName: trimmedName, profile });
    } catch (error) {
      console.error('Register error:', error);
      res.status(500).json({ error: 'Hisob yaratildi, lekin tizimga kirib bo‘lmadi. Login va parol bilan kiring.' });
    }
  });
});

// Shu brauzerda kirilgan akkauntlar - profil menyusidagi almashtirish ro'yxati.
// O'chirilgan foydalanuvchilar so'rovda topilmaydi va ro'yxatdan tushib qoladi.
app.get('/api/accounts', requireAuth, async (req, res) => {
  try {
    const ids = sessionAccountIds(req);
    const result = await pool.query(
      `SELECT u.id, u.login, u.display_name, co.name AS company_name, br.name AS branch_name, rg.name AS region_name
       FROM users u
       LEFT JOIN companies co ON co.id = u.company_id
       LEFT JOIN branches br ON br.id = u.branch_id
       LEFT JOIN regions rg ON rg.id = u.region_id
       WHERE u.id = ANY($1::int[])`,
      [ids]
    );
    const byId = new Map(result.rows.map((r) => [r.id, r]));
    const accounts = ids
      .filter((id) => byId.has(id))
      .map((id) => ({ ...byId.get(id), current: id === req.session.userId }));
    res.json(accounts);
  } catch (error) {
    console.error('Accounts list error:', error);
    res.status(500).json({ error: 'Server xatosi. Birozdan so‘ng qayta urinib ko‘ring.' });
  }
});

app.post('/api/accounts/switch', requireAuth, async (req, res) => {
  const userId = Number(req.body?.userId);
  const ids = sessionAccountIds(req);
  if (!Number.isInteger(userId) || !ids.includes(userId)) {
    res.status(403).json({ error: 'Bu akkauntga avval login va parol bilan kiring.' });
    return;
  }
  try {
    const result = await pool.query('SELECT id, login, display_name FROM users WHERE id = $1', [userId]);
    const user = result.rows[0];
    if (!user) {
      req.session.accountIds = ids.filter((id) => id !== userId);
      res.status(404).json({ error: 'Akkaunt topilmadi (o‘chirilgan bo‘lishi mumkin).' });
      return;
    }
    const profile = await startUserSession(req, user, ids);
    res.json({ displayName: user.display_name, profile });
  } catch (error) {
    console.error('Account switch error:', error);
    res.status(500).json({ error: 'Server xatosi. Birozdan so‘ng qayta urinib ko‘ring.' });
  }
});

// Chiqish faqat joriy akkauntdan chiqaradi: shu brauzerda boshqa akkauntlar
// ham kirilgan bo'lsa, keyingisiga o'tiladi (switched: true). all: true -
// hammasidan chiqish.
app.post('/api/logout', async (req, res) => {
  const remainingIds = sessionAccountIds(req).filter((id) => id !== req.session.userId);
  if (!req.body?.all && remainingIds.length) {
    try {
      const result = await pool.query('SELECT id, login, display_name FROM users WHERE id = ANY($1::int[])', [remainingIds]);
      const next = remainingIds.map((id) => result.rows.find((r) => r.id === id)).find(Boolean);
      if (next) {
        const aliveIds = remainingIds.filter((id) => result.rows.some((r) => r.id === id));
        const profile = await startUserSession(req, next, aliveIds);
        res.json({ ok: true, switched: true, displayName: next.display_name, profile });
        return;
      }
    } catch (error) {
      console.error('Logout switch error:', error);
    }
  }
  req.session.destroy(() => {
    // Sessiya server tomonda o'chirildi - endi brauzerdagi cookie ham
    // olib tashlanadi, aks holda u amal muddati tugaguncha qolib ketadi.
    res.clearCookie('kassa.sid', { httpOnly: true, secure: cookieSecure, sameSite: 'lax' });
    res.json({ ok: true });
  });
});

// registrationEnabled - kirish ekrani "Ro'yxatdan o'tish" havolasini
// ko'rsatish/yashirish uchun. Serverda ochiq ro'yxatdan o'tish o'chirilgan
// bo'lsa (ALLOW_PUBLIC_REGISTRATION=false), mijoz bosib bo'lmaydigan
// havolani umuman chizmasin.
app.get('/api/session', async (req, res) => {
  if (!req.session.userId) {
    // Ro'yxatdan o'tish formasida kompaniya valyutasi tanlanadi, lekin o'sha
    // paytda foydalanuvchi hali tizimga kirmagan - /api/currencies esa auth
    // talab qiladi. Shuning uchun TIZIM valyutalari (company_id IS NULL,
    // hech kimga xos emas) shu yerda beriladi; ro'yxatdan o'tish yopiq
    // bo'lsa umuman yuborilmaydi.
    const currencies = registrationEnabled
      ? (await pool.query('SELECT id, name FROM currencies WHERE company_id IS NULL ORDER BY id')).rows
      : [];
    res.json({ authenticated: false, registrationEnabled, currencies });
    return;
  }
  const profile = await getUserProfile(req.session.userId);
  res.json({ authenticated: true, displayName: req.session.displayName, profile, registrationEnabled });
});

// ---------- Tg Account: Telegram bot orqali ro'yxatdan o'tgan foydalanuvchilar ----------
// Yozuvlar botning ro'yxatdan o'tish oqimi tomonidan yaratiladi - qo'lda
// qo'shish yo'q, admin ism/telefon kabi maydonlarni shu yerda tahrirlay oladi.
// Qaysi kontragentga (Ta'minotchi/Mijoz/Jismoniy shaxs/Investor) tegishli
// ekanligi esa Kontragentning o'z formasidan (checkbox-ro'yxat orqali)
// belgilanadi - shuning uchun bu yerda faqat ko'rish uchun (counterparty_name)
// qaytariladi, o'zgartirish yo'q. Bog'lash mexanizmi syncTgAccountLinks'da.
// Tg Account'lar bitta umumiy Telegram bot orqali kelgani uchun (kompaniya
// bo'yicha alohida bot yo'q), hali hech qanday kontragentga bog'lanmagan
// yozuvlar (counterparty_type IS NULL) - umumiy "kutish" ro'yxati sifatida
// barchaga ko'rinadi (har bir kompaniya o'ziga tegishlisini bog'lab oladi).
// Allaqachon bog'langanlari esa faqat o'sha kontragent tegishli kompaniyaga
// ko'rinadi.
const TG_ACCOUNT_COMPANY_SCOPE_SQL = `(
  $1::int IS NULL
  OR ta.counterparty_type IS NULL
  OR (ta.counterparty_type = 'supplier' AND EXISTS (SELECT 1 FROM suppliers s WHERE s.id = ta.counterparty_id AND s.company_id = $1))
  OR (ta.counterparty_type = 'customer' AND EXISTS (SELECT 1 FROM customers c WHERE c.id = ta.counterparty_id AND c.company_id = $1))
  OR (ta.counterparty_type = 'individual' AND EXISTS (SELECT 1 FROM individuals i WHERE i.id = ta.counterparty_id AND i.company_id = $1))
  OR (ta.counterparty_type = 'investor' AND EXISTS (SELECT 1 FROM investors inv WHERE inv.id = ta.counterparty_id AND inv.company_id = $1))
)`;

async function tgAccountVisibleToCompany(req, id) {
  if (req.companyId === null) return true;
  const result = await pool.query(
    `SELECT 1 AS ok FROM tg_accounts ta WHERE ta.id = $2 AND ${TG_ACCOUNT_COMPANY_SCOPE_SQL}`,
    [req.companyId, id]
  );
  return !!result.rows[0];
}

app.get('/api/tg-accounts', requireAuth, async (req, res) => {
  const result = await pool.query(
    `
    SELECT ta.id, ta.telegram_chat_id, ta.telegram_username, ta.telegram_first_name, ta.telegram_last_name,
      ta.phone_number, ta.created_at, ta.counterparty_type, ta.counterparty_id, ta.is_active,
      CASE ta.counterparty_type
        WHEN 'supplier' THEN (SELECT name FROM suppliers WHERE id = ta.counterparty_id)
        WHEN 'customer' THEN (SELECT name FROM customers WHERE id = ta.counterparty_id)
        WHEN 'individual' THEN (SELECT name FROM individuals WHERE id = ta.counterparty_id)
        WHEN 'investor' THEN (SELECT name FROM investors WHERE id = ta.counterparty_id)
      END AS counterparty_name
    FROM tg_accounts ta
    WHERE ${TG_ACCOUNT_COMPANY_SCOPE_SQL}
    ORDER BY ta.created_at DESC
  `,
    [req.companyId]
  );
  res.json(result.rows);
});

app.put('/api/tg-accounts/:id', requireAuth, requireDocPermission('edit'), async (req, res) => {
  const { telegramFirstName, telegramLastName, telegramUsername, phoneNumber } = req.body || {};
  if (!phoneNumber || !phoneNumber.trim()) {
    res.status(400).json({ error: 'Telefon raqami kiritilishi shart.' });
    return;
  }
  if (!(await tgAccountVisibleToCompany(req, req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  await pool.query(
    `UPDATE tg_accounts SET telegram_first_name = $1, telegram_last_name = $2, telegram_username = $3, phone_number = $4
     WHERE id = $5`,
    [telegramFirstName || null, telegramLastName || null, telegramUsername || null, phoneNumber.trim(), req.params.id]
  );
  res.json({ ok: true });
});

app.delete('/api/tg-accounts/:id', requireAuth, requireDocPermission('delete'), async (req, res) => {
  if (!(await tgAccountVisibleToCompany(req, req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  await pool.query('DELETE FROM tg_accounts WHERE id = $1', [req.params.id]);
  res.json({ ok: true });
});

// ---------- Ma'lumotlar: hierarchical reference data ----------

// Kompaniyaning asosiy valyutasi tanlanganda/o'zgartirilganda, shu valyutaning
// o'zi uchun avtomatik "1 = 1" qulflangan kurs yozuvi yaratiladi (foydalanuvchi
// buni o'chira yoki o'zgartira olmaydi) - qolgan barcha kurslar shu asosiy
// valyutaga nisbatan, kompaniya bo'yicha alohida yuritiladi.
// executor - pool yoki tranzaksiya client'i. Ro'yxatdan o'tishda kompaniya
// hali COMMIT qilinmagan bo'ladi, ya'ni boshqa ulanishga (pool) ko'rinmaydi -
// o'sha yerdan aynan shu tranzaksiyaning client'i uzatiladi.
//
// Har bir kompaniya + asosiy valyuta juftligiga ATIGI BITTA shunday yozuv
// bo'ladi. Avval bu ON CONFLICT (…, rate_date) DO UPDATE bilan yozilardi,
// lekin unikal cheklovga rate_date ham kirgani uchun konflikt faqat O'SHA
// KUNGI yozuvga tegardi: funksiya ertasi kuni chaqirilsa (kompaniya har
// saqlanganda va har deployda chaqiriladi) yangi sanali yana bitta qulflangan
// yozuv qo'shilib, Kurs ro'yxati o'chirib bo'lmaydigan "1 = 1" satrlar bilan
// to'lib ketardi. Endi juftlik bo'yicha mavjudligi tekshiriladi - sana
// muhim emas, chunki bir xil valyutani o'girishda convertCurrencyAmount()
// kursga umuman qaramaydi (darrov o'sha summani qaytaradi).
async function syncCompanyBaseCurrencyRate(companyId, baseCurrencyId, executor = pool) {
  if (!baseCurrencyId) return;
  await executor.query(
    `INSERT INTO currency_rates (name, company_id, currency_id, base_currency_id, rate_date, rate, is_locked)
     SELECT c.name || ' → ' || c.name, $1, $2, $2, CURRENT_DATE, 1, true
     FROM currencies c
     WHERE c.id = $2
       AND NOT EXISTS (
         SELECT 1 FROM currency_rates existing
         WHERE existing.company_id = $1 AND existing.currency_id = $2 AND existing.base_currency_id = $2
       )
     ON CONFLICT (company_id, currency_id, base_currency_id, rate_date) DO NOTHING`,
    [companyId, baseCurrencyId]
  );
}

registerLookupResource({
  route: 'companies',
  table: 'companies',
  parent: { column: 'base_currency_id', table: 'currencies', label: 'Asosiy valyuta', required: false },
  // "Ochilish qoldig'i" (boshlang'ich qoldiq hujjatlarining Ustav tarafidagi
  // qarshi yozuvi) qaysi investorning boshlang'ich kapitali deb hisoblansin -
  // belgilansa, /api/reports/financial-balance uni alohida qator sifatida
  // emas, shu investorning "Investorlar kapitali" qatoriga qo'shib ko'rsatadi
  // (2026-10-20, foydalanuvchi so'rovi).
  extraFields: [
    {
      bodyKey: 'openingBalanceInvestorId',
      column: 'opening_balance_investor_id',
      table: 'investors',
      label: "Ochilish qoldig'i investor",
      required: false,
    },
  ],
  afterSave: async (companyId, body) => {
    if (body.parentId) await syncCompanyBaseCurrencyRate(companyId, Number(body.parentId));
  },
  orgScope: 'companySelf',
});
registerLookupResource({ route: 'directions', table: 'directions', orgScope: 'company' });
registerLookupResource({
  route: 'branches',
  table: 'branches',
  parent: { column: 'company_id', table: 'companies', label: 'Kompaniya' },
  extraFields: [{ bodyKey: 'directionId', column: 'direction_id', table: 'directions', label: 'Yo‘nalish', required: false }],
  orgScope: 'company',
});
registerLookupResource({
  route: 'regions',
  table: 'regions',
  parent: { column: 'branch_id', table: 'branches', label: 'Filial' },
  orgScope: 'regionSelf',
});
registerLookupResource({
  route: 'warehouses',
  table: 'warehouses',
  parent: { column: 'region_id', table: 'regions', label: 'Hudud' },
  extraFields: [{ bodyKey: 'warehouseType', column: 'warehouse_type', isValue: true, label: 'Ombor turi' }],
  orgScope: 'regionParent',
});
registerLookupResource({ route: 'currencies', table: 'currencies', orgScope: 'companyShared' });
// Hayvon kartasi: Maxsus raqami kompaniya ichida takrorlanmaydi va bo'sh
// qoldirilsa dastur o'zi keyingisini beradi. Partiyaga biriktirish va narx -
// Hayvon kirimi hujjati orqali.
// Keyingi raqam: kompaniyadagi eng katta "harf + son" raqamdan bitta keyin,
// prefiks va nollar soni saqlanadi (A0012 -> A0013).
async function nextLivestockAnimalTag(companyId) {
  const result = await pool.query('SELECT tag_number FROM livestock_animals WHERE company_id = $1', [companyId]);
  let best = null;
  for (const { tag_number: tag } of result.rows) {
    const match = /^(\D*)(\d+)$/.exec(tag);
    if (!match) continue;
    const number = Number(match[2]);
    if (!best || number > best.number) best = { prefix: match[1], number, width: match[2].length };
  }
  if (!best) return 'A0001';
  return best.prefix + String(best.number + 1).padStart(best.width, '0');
}

app.get('/api/livestock-animals-next-tag', requireAuth, async (req, res) => {
  if (req.userCompanyId === null) return res.json({ tagNumber: '' });
  res.json({ tagNumber: await nextLivestockAnimalTag(req.userCompanyId) });
});

// ---------- Shajara (2026-11-16) ----------
// Hayvonning ona/otasi: Tug'ish hujjati orqali tug'ilgan bo'lsa - o'sha
// qochirish yozuvidagi qo'y va qo'chqor (kartada o'zgartirilmaydi), aks
// holda kartada qo'lda belgilangan mother_id/father_id (sotib olingan yoki
// tizimdan oldin tug'ilgan qo'zilar uchun). Faqat shajara uchun - tannarxga
// tegmaydi.
const LIVESTOCK_PARENT_LINKS_SQL = `
  SELECT la.id, la.company_id,
    CASE WHEN la.livestock_mating_id IS NOT NULL THEN born.ewe_id ELSE la.mother_id END AS mother_id,
    CASE WHEN la.livestock_mating_id IS NOT NULL THEN born.ram_id ELSE la.father_id END AS father_id
  FROM livestock_animals la
  LEFT JOIN livestock_matings born ON born.id = la.livestock_mating_id`;

const hasBodyKey = (body, key) => Object.prototype.hasOwnProperty.call(body || {}, key);

// '' / null -> null (belgilanmagan), musbat butun son -> id, qolgani -> NaN.
function parseLivestockParentId(value) {
  if (value === null || value === undefined || value === '') return null;
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : NaN;
}

// Qo'lda belgilangan ona/otani tekshiradi - xato matni yoki null.
// animal: {id, company_id} (yangi kartada id = null). Ona - qo'y, ota -
// qo'chqor, ikkalasi ham shu kompaniyadan, hayvonning o'zi yoki uning avlodi
// emas (aks holda shajara aylanib qoladi).
async function livestockParentsError(animal, motherId, fatherId) {
  if (Number.isNaN(motherId) || Number.isNaN(fatherId)) return 'Onasi yoki otasi noto‘g‘ri tanlangan.';
  const ids = [motherId, fatherId].filter((id) => id !== null);
  if (!ids.length) return null;
  if (animal.id !== null && ids.includes(animal.id)) return 'Hayvon o‘ziga ona yoki ota bo‘la olmaydi.';
  const result = await pool.query('SELECT id, sex, company_id FROM livestock_animals WHERE id = ANY($1::int[])', [ids]);
  const byId = new Map(result.rows.map((row) => [row.id, row]));
  const mother = motherId === null ? null : byId.get(motherId);
  const father = fatherId === null ? null : byId.get(fatherId);
  if (motherId !== null && (!mother || mother.company_id !== animal.company_id)) return 'Onasi topilmadi.';
  if (fatherId !== null && (!father || father.company_id !== animal.company_id)) return 'Otasi topilmadi.';
  if (mother && mother.sex !== 'qoy') return 'Onasi qo‘y bo‘lishi kerak.';
  if (father && father.sex !== 'qochqor') return 'Otasi qo‘chqor bo‘lishi kerak.';
  if (animal.id !== null) {
    const cycle = await pool.query(
      `WITH RECURSIVE links AS (${LIVESTOCK_PARENT_LINKS_SQL} WHERE la.company_id = $1),
       descendants AS (
         SELECT id FROM links WHERE mother_id = $2 OR father_id = $2
         UNION
         SELECT l.id FROM links l JOIN descendants d ON l.mother_id = d.id OR l.father_id = d.id
       )
       SELECT EXISTS (SELECT 1 FROM descendants WHERE id = ANY($3::int[])) AS found`,
      [animal.company_id, animal.id, ids]
    );
    if (cycle.rows[0].found) return 'Tanlangan hayvon shu hayvonning avlodi - u ona yoki ota bo‘la olmaydi.';
  }
  return null;
}

// Shajarada ona (yoki qochirishda qo'y) bo'lib turgan hayvon qo'chqorga
// aylansa (va aksincha) bog'lanishlar ma'nosiz bo'lib qoladi.
async function livestockSexChangeError(animal, newSex) {
  if (!newSex || newSex === animal.sex) return null;
  const asMother = animal.sex === 'qoy';
  const result = await pool.query(
    asMother
      ? `SELECT EXISTS (SELECT 1 FROM livestock_animals WHERE mother_id = $1)
           OR EXISTS (SELECT 1 FROM livestock_matings WHERE ewe_id = $1) AS used`
      : `SELECT EXISTS (SELECT 1 FROM livestock_animals WHERE father_id = $1)
           OR EXISTS (SELECT 1 FROM livestock_matings WHERE ram_id = $1) AS used`,
    [animal.id]
  );
  return result.rows[0].used
    ? `Bu hayvon shajarada ${asMother ? 'ona' : 'ota'} bo‘lib turibdi, turini o‘zgartirib bo‘lmaydi.`
    : null;
}

// POST/PUT /api/livestock-animals - umumiy ishlovchidan oldin: ona/otani
// tekshiradi va raqamga keltiradi (yozish - afterSave'da). Kalit umuman
// yuborilmasa (eski mobil ilova) bog'lanish o'zgarmaydi. Tug'ish orqali
// tug'ilgan hayvonda ona/ota qochirish yozuvidan - yuborilganini tashlaymiz.
async function checkLivestockAnimalParents(req, res, next) {
  const body = { ...(req.body || {}) };
  let animal = { id: null, company_id: req.userCompanyId, livestock_mating_id: null };
  if (req.params.id) {
    // Boshqa kompaniyaning kartasi bo'lsa - umumiy ishlovchi 404 qaytaradi.
    if (!(await recordBelongsToCompany(req, 'livestock_animals', req.params.id))) return next();
    const result = await pool.query('SELECT id, company_id, sex, livestock_mating_id FROM livestock_animals WHERE id = $1', [
      req.params.id,
    ]);
    if (!result.rows[0]) return next();
    animal = result.rows[0];
    const sexError = await livestockSexChangeError(animal, body.sex);
    if (sexError) return res.status(400).json({ error: sexError });
  }
  const sendsMother = hasBodyKey(body, 'motherId');
  const sendsFather = hasBodyKey(body, 'fatherId');
  if (animal.livestock_mating_id) {
    delete body.motherId;
    delete body.fatherId;
  } else if (sendsMother || sendsFather) {
    const motherId = sendsMother ? parseLivestockParentId(body.motherId) : null;
    const fatherId = sendsFather ? parseLivestockParentId(body.fatherId) : null;
    const error = await livestockParentsError(animal, motherId, fatherId);
    if (error) return res.status(400).json({ error });
    if (sendsMother) body.motherId = motherId;
    if (sendsFather) body.fatherId = fatherId;
  }
  req.body = body;
  next();
}

app.post(
  '/api/livestock-animals',
  requireAuth,
  async (req, res, next) => {
    const body = req.body || {};
    if (!String(body.tagNumber || '').trim() && req.userCompanyId !== null) {
      req.body = { ...body, tagNumber: await nextLivestockAnimalTag(req.userCompanyId) };
    }
    next();
  },
  checkLivestockAnimalParents
);
app.put('/api/livestock-animals/:id', requireAuth, checkLivestockAnimalParents);

// Kartadagi (yoki Tug'ishdagi) ona/ota - ro'yxat javobida, tahrirlash
// formasi to'ldirilishi uchun. is_born bo'lsa forma ularni o'zgartirmaydi.
const LIVESTOCK_CARD_MOTHER_SQL = `(CASE WHEN t.livestock_mating_id IS NOT NULL
  THEN (SELECT lm.ewe_id FROM livestock_matings lm WHERE lm.id = t.livestock_mating_id) ELSE t.mother_id END)`;
const LIVESTOCK_CARD_FATHER_SQL = `(CASE WHEN t.livestock_mating_id IS NOT NULL
  THEN (SELECT lm.ram_id FROM livestock_matings lm WHERE lm.id = t.livestock_mating_id) ELSE t.father_id END)`;

registerLookupResource({
  route: 'livestock-animals',
  table: 'livestock_animals',
  orgScope: 'company',
  duplicateMessage: 'Bu raqamli hayvon allaqachon bor.',
  extraFields: [
    { bodyKey: 'tagNumber', column: 'tag_number', isValue: true, label: 'Maxsus raqami' },
    { bodyKey: 'sex', column: 'sex', isValue: true, label: 'Turi' },
    { bodyKey: 'breed', column: 'breed', isValue: true, label: 'Zoti', required: false },
    { bodyKey: 'color', column: 'color', isValue: true, label: 'Rangi', required: false },
    {
      bodyKey: 'arrivalDate',
      column: 'arrival_date',
      isValue: true,
      label: 'Qachon kelgani',
      required: false,
      select: "to_char(t.arrival_date, 'YYYY-MM-DD')",
    },
    { bodyKey: 'motherId', column: 'mother_id', isValue: true, readOnly: true, select: LIVESTOCK_CARD_MOTHER_SQL },
    { bodyKey: 'fatherId', column: 'father_id', isValue: true, readOnly: true, select: LIVESTOCK_CARD_FATHER_SQL },
    { bodyKey: 'isBorn', column: 'is_born', isValue: true, readOnly: true, select: '(t.livestock_mating_id IS NOT NULL)' },
  ],
  // Ona/ota checkLivestockAnimalParents'da tekshirilgan; tug'ilgan hayvonga yozilmaydi.
  afterSave: async (id, body) => {
    const sets = [];
    const params = [];
    for (const [key, column] of [
      ['motherId', 'mother_id'],
      ['fatherId', 'father_id'],
    ]) {
      if (!hasBodyKey(body, key)) continue;
      params.push(body[key]);
      sets.push(`${column} = $${params.length}`);
    }
    if (!sets.length) return;
    params.push(id);
    await pool.query(
      `UPDATE livestock_animals SET ${sets.join(', ')} WHERE id = $${params.length} AND livestock_mating_id IS NULL`,
      params
    );
  },
  beforeDelete: async (id) => {
    const result = await pool.query(
      `SELECT la.livestock_batch_id,
         EXISTS (SELECT 1 FROM livestock_animals c WHERE c.mother_id = la.id OR c.father_id = la.id) AS has_children
       FROM livestock_animals la WHERE la.id = $1`,
      [id]
    );
    const row = result.rows[0];
    if (row?.livestock_batch_id) return 'Bu hayvon kirim hujjatida, avval kirimdan oling.';
    if (row?.has_children) return 'Bu hayvon shajarada boshqa hayvonlarning onasi yoki otasi - avval ularning kartasidan olib tashlang.';
    return null;
  },
});

// Shajara kartasidan: faqat ona/otani o'zgartiradi, kartaning boshqa
// maydonlariga tegmaydi.
app.put('/api/livestock-animals/:id/parents', requireAuth, requireDocPermission('edit'), async (req, res) => {
  if (!(await recordBelongsToCompany(req, 'livestock_animals', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  const result = await pool.query('SELECT id, company_id, livestock_mating_id FROM livestock_animals WHERE id = $1', [req.params.id]);
  const animal = result.rows[0];
  if (!animal) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  if (animal.livestock_mating_id) {
    res.status(400).json({ error: 'Bu hayvon Tug‘ish hujjati orqali tug‘ilgan - onasi va otasi o‘sha hujjatdan olinadi.' });
    return;
  }
  const body = req.body || {};
  const motherId = parseLivestockParentId(body.motherId);
  const fatherId = parseLivestockParentId(body.fatherId);
  const error = await livestockParentsError(animal, motherId, fatherId);
  if (error) {
    res.status(400).json({ error });
    return;
  }
  try {
    await pool.query('UPDATE livestock_animals SET mother_id = $1, father_id = $2 WHERE id = $3', [motherId, fatherId, animal.id]);
    res.json({ ok: true });
  } catch (dbError) {
    handleDbError(res, dbError);
  }
});

// Shajara: kompaniyaning barcha hayvonlari ona/otasi bilan - daraxtni klient
// quradi. Kartalar kompaniya bo'yicha (Ma'lumotlar > Hayvonlar kabi), partiya
// nomi esa faqat foydalanuvchi ko'ra oladigan hududdagi partiyaniki: hudud
// sharti JOIN'da, WHERE'da emas - aks holda filial foydalanuvchisining
// shajarasidan boshqa filialdagi ona yoki qo'zilar tushib qolardi.
app.get('/api/livestock-pedigree', requireAuth, async (req, res) => {
  const companyScope = companyScopeSql(req, 'la.company_id', 1);
  const regionScope = regionScopeSql(req, 'lb.region_id', 2);
  const result = await pool.query(
    `SELECT la.id, la.tag_number, la.name, la.sex, la.breed, la.color,
       links.mother_id, links.father_id,
       CASE WHEN la.livestock_mating_id IS NOT NULL THEN 'birth'
            WHEN la.mother_id IS NOT NULL OR la.father_id IS NOT NULL THEN 'manual' END AS parent_source,
       to_char(la.birth_date, 'YYYY-MM-DD') AS birth_date,
       to_char(COALESCE(lr.transaction_date, la.arrival_date), 'YYYY-MM-DD') AS arrived_on,
       lb.id AS livestock_batch_id, lb.animal_name AS batch_name,
       to_char(la.died_at, 'YYYY-MM-DD') AS died_at,
       la.livestock_sale_id IS NOT NULL AS is_sold,
       to_char(ls.transaction_date, 'YYYY-MM-DD') AS sold_on,
       to_char(pregnancy.expected_birth_date, 'YYYY-MM-DD') AS expected_birth_date,
       pregnancy.ram_id AS expected_father_id
     FROM livestock_animals la
     JOIN (${LIVESTOCK_PARENT_LINKS_SQL}) links ON links.id = la.id
     LEFT JOIN livestock_batches lb ON lb.id = la.livestock_batch_id AND ${regionScope.sql}
     LEFT JOIN livestock_receipts lr ON lr.id = la.livestock_receipt_id
     LEFT JOIN livestock_sales ls ON ls.id = la.livestock_sale_id
     LEFT JOIN LATERAL (
       SELECT lm.expected_birth_date, lm.ram_id FROM livestock_matings lm
       WHERE lm.ewe_id = la.id AND lm.status = 'pregnant'
       ORDER BY lm.expected_birth_date, lm.id
       LIMIT 1
     ) pregnancy ON true
     WHERE ${companyScope.sql}
     ORDER BY length(la.tag_number), la.tag_number`,
    [...companyScope.params, ...regionScope.params]
  );
  res.json(result.rows);
});

// Kurs tarixi - ikkita valyuta orasida (currency_id "nimaning kursi",
// base_currency_id "nimaga nisbatan"), sanama-sana. Ikkita alohida FK
// currencies'ga ishora qilgani uchun umumiy registerLookupResource emas,
// maxsus route'lar ishlatiladi.
function validateCurrencyRatePayload(body) {
  const { currencyId, baseCurrencyId, rateDate, rate } = body || {};
  if (!currencyId) return 'Valyuta tanlanishi shart.';
  if (!baseCurrencyId) return 'Nimaga nisbatan ekani tanlanishi shart.';
  if (String(currencyId) === String(baseCurrencyId)) return 'Valyuta va baza valyuta bir xil bo‘lishi mumkin emas.';
  if (!rateDate) return 'Sana kiritilishi shart.';
  if (!rate || Number(rate) <= 0) return 'Kurs noto‘g‘ri kiritildi.';
  return null;
}

app.get('/api/currency-rates', requireAuth, async (req, res) => {
  const profile = await getUserProfile(req.session.userId);
  const result = await pool.query(
    `SELECT cr.id, cr.name, cr.currency_id, c.name AS currency_name,
      cr.base_currency_id, b.name AS base_currency_name,
      cr.rate_date, cr.rate, cr.is_locked
    FROM currency_rates cr
    JOIN currencies c ON c.id = cr.currency_id
    JOIN currencies b ON b.id = cr.base_currency_id
    WHERE cr.company_id = $1
    ORDER BY cr.rate_date DESC, cr.id DESC`,
    [profile.company_id]
  );
  res.json(result.rows);
});

app.post('/api/currency-rates', requireAuth, requireDocPermission('create'), async (req, res) => {
  const body = req.body || {};
  const validationError = validateCurrencyRatePayload(body);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  const profile = await getUserProfile(req.session.userId);
  if (!profile.company_id) {
    res.status(400).json({ error: 'Foydalanuvchi hech qanday kompaniyaga biriktirilmagan.' });
    return;
  }
  try {
    const result = await pool.query(
      `INSERT INTO currency_rates (name, company_id, currency_id, base_currency_id, rate_date, rate)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [body.name || '', profile.company_id, body.currencyId, body.baseCurrencyId, body.rateDate, body.rate]
    );
    res.status(201).json({ id: result.rows[0].id });
  } catch (error) {
    handleDbError(res, error, { duplicateMessage: 'Bu valyuta juftligi uchun shu sanada kurs allaqachon kiritilgan.' });
  }
});

app.put('/api/currency-rates/:id', requireAuth, requireDocPermission('edit'), async (req, res) => {
  const body = req.body || {};
  const validationError = validateCurrencyRatePayload(body);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  if (!(await recordBelongsToCompany(req, 'currency_rates', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  try {
    const existing = await pool.query('SELECT is_locked FROM currency_rates WHERE id = $1', [req.params.id]);
    if (existing.rows[0]?.is_locked) {
      res.status(400).json({ error: 'Bu kurs kompaniyaning asosiy valyutasi uchun avtomatik yaratilgan va o‘zgartirib bo‘lmaydi.' });
      return;
    }
    await pool.query(
      `UPDATE currency_rates SET name = $1, currency_id = $2, base_currency_id = $3, rate_date = $4, rate = $5
       WHERE id = $6`,
      [body.name || '', body.currencyId, body.baseCurrencyId, body.rateDate, body.rate, req.params.id]
    );
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, error, { duplicateMessage: 'Bu valyuta juftligi uchun shu sanada kurs allaqachon kiritilgan.' });
  }
});

app.delete('/api/currency-rates/:id', requireAuth, requireDocPermission('delete'), async (req, res) => {
  if (!(await recordBelongsToCompany(req, 'currency_rates', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  try {
    const existing = await pool.query('SELECT is_locked FROM currency_rates WHERE id = $1', [req.params.id]);
    if (existing.rows[0]?.is_locked) {
      res.status(400).json({ error: 'Bu kurs kompaniyaning asosiy valyutasi uchun avtomatik yaratilgan va o‘chirib bo‘lmaydi.' });
      return;
    }
    await pool.query('DELETE FROM currency_rates WHERE id = $1', [req.params.id]);
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, error);
  }
});

// Dashboard'dagi barcha jami summalar endi tashqi CBU.uz kursidan emas,
// "Kurs" bo'limida (currency_rates jadvali) foydalanuvchi qo'lda kiritgan
// kurslardan hisoblanadi - shu bilan Dashboard va Kurs ro'yxati bir xil
// manbadan foydalanadi va ular orasida farq bo'lmaydi.
// Kompaniyaning asosiy valyutasi - Balans/Dashboard jamlari va valyutasi
// ko'rsatilmagan yozuvlar (masalan Asosiy vosita boshlang'ich qoldig'i) shu
// valyutada hisoblanadi. Bungacha bu joylarda dollar QOTIRIB yozilgan edi
// (izohlarda ham "kompaniyaning asosiy valyutasi (USD)" deb turardi) - bitta
// kompaniya bo'lgani uchun shunday qilingan.
//
// Kompaniyada valyuta tanlanmagan bo'lsa (bu ustun paydo bo'lishidan oldin
// ochilgan kompaniyalar) eski xatti-harakat saqlanadi: nomida "(USD)" bo'lgan
// valyuta olinadi, ya'ni hech narsa buzilmaydi.
async function getBaseCurrency(companyId, currencyRows = null) {
  const rows = currencyRows || (await pool.query('SELECT id, name FROM currencies')).rows;
  if (companyId !== null && companyId !== undefined) {
    const company = await pool.query('SELECT base_currency_id FROM companies WHERE id = $1', [companyId]);
    const baseId = company.rows[0]?.base_currency_id;
    const found = baseId ? rows.find((c) => String(c.id) === String(baseId)) : null;
    if (found) return found;
  }
  return rows.find((c) => /\(USD\)/.test(c.name)) || null;
}

// Hisobotda "qaysi kompaniyaning valyutasi" - odatda foydalanuvchining o'z
// kompaniyasi. Administrator (barcha kompaniyalarni ko'radi) hisobotni
// kompaniya bo'yicha filtrlagan bo'lsa - o'sha tanlangan kompaniyaniki.
function reportCurrencyCompanyId(req, selectedCompanyId = null) {
  return selectedCompanyId ?? req.userCompanyId ?? req.companyId ?? null;
}

app.get('/api/exchange-rates', requireAuth, async (req, res) => {
  try {
    const profile = await getUserProfile(req.session.userId);
    const currencies = await pool.query('SELECT id, name FROM currencies ORDER BY id');
    const baseCurrency = await getBaseCurrency(profile.company_id, currencies.rows);
    const today = new Date().toISOString().slice(0, 10);
    const rows = await Promise.all(
      currencies.rows.map(async (currency) => {
        const codeMatch = currency.name.match(/\(([A-Z]{3})\)/);
        const code = codeMatch ? codeMatch[1] : null;
        if (!baseCurrency) return { id: currency.id, name: currency.name, code, rate: null, date: null };
        if (currency.id === baseCurrency.id) {
          return { id: currency.id, name: currency.name, code, rate: 1, date: null };
        }
        // Kurs qaysi yo'nalishda kiritilgani muhim emas - ikkalasi ham
        // qabul qilinadi. Amaldagi baza shunday: "1 Dollar = 12 000 So'm"
        // (currency_id=Dollar, base_currency_id=So'm). Kompaniya valyutasi
        // So'mga almashtirilsa, o'sha yozuvlarni qayta kiritishga majburlamaslik
        // uchun teskari yo'nalish ham qidiriladi.
        const direct = await pool.query(
          `SELECT rate, rate_date FROM currency_rates
           WHERE currency_id = $1 AND base_currency_id = $2 AND rate_date <= $3
             AND company_id IS NOT DISTINCT FROM $4
           ORDER BY rate_date DESC LIMIT 1`,
          [baseCurrency.id, currency.id, today, profile.company_id]
        );
        // "1 <baza> = rate <valyuta>" -> 1 <valyuta> = 1/rate <baza>
        if (direct.rows[0]) {
          const rate = Number(direct.rows[0].rate);
          return {
            id: currency.id,
            name: currency.name,
            code,
            rate: rate ? 1 / rate : null,
            date: direct.rows[0].rate_date,
          };
        }
        // "1 <valyuta> = rate <baza>" -> to'g'ridan-to'g'ri ishlatiladi.
        const reverse = await pool.query(
          `SELECT rate, rate_date FROM currency_rates
           WHERE currency_id = $1 AND base_currency_id = $2 AND rate_date <= $3
             AND company_id IS NOT DISTINCT FROM $4
           ORDER BY rate_date DESC LIMIT 1`,
          [currency.id, baseCurrency.id, today, profile.company_id]
        );
        const row = reverse.rows[0];
        return { id: currency.id, name: currency.name, code, rate: row ? Number(row.rate) : null, date: row ? row.rate_date : null };
      })
    );
    res.json(rows);
  } catch (error) {
    console.error(error);
    res.status(502).json({ error: 'Valyuta kurslarini olishda xatolik yuz berdi.' });
  }
});
registerLookupResource({ route: 'cash-register-types', table: 'cash_register_types', orgScope: 'company' });
registerLookupResource({
  route: 'expense-types',
  table: 'expense_types',
  extraFields: [{ bodyKey: 'directionId', column: 'direction_id', table: 'directions', label: 'Yo‘nalish', required: false }],
  orgScope: 'company',
});
registerLookupResource({
  route: 'expense-names',
  table: 'expense_names',
  parent: { column: 'expense_type_id', table: 'expense_types', label: 'Xarajat turi' },
  orgScope: 'company',
  passive: true,
});
registerLookupResource({
  route: 'suppliers',
  table: 'suppliers',
  parent: { column: 'region_id', table: 'regions', label: 'Hudud', required: false },
  extraFields: [{ bodyKey: 'directionId', column: 'direction_id', table: 'directions', label: 'Yo‘nalish', required: false }],
  tgAccountType: 'supplier',
  orgScope: 'company',
  passive: true,
});
registerLookupResource({
  route: 'customers',
  table: 'customers',
  parent: { column: 'region_id', table: 'regions', label: 'Hudud', required: false },
  extraFields: [{ bodyKey: 'directionId', column: 'direction_id', table: 'directions', label: 'Yo‘nalish', required: false }],
  tgAccountType: 'customer',
  orgScope: 'company',
  passive: true,
});
registerLookupResource({
  route: 'individuals',
  table: 'individuals',
  parent: { column: 'region_id', table: 'regions', label: 'Hudud', required: false },
  tgAccountType: 'individual',
  orgScope: 'company',
  passive: true,
});

// Investor boshlang'ich qoldig'i (Investor + Hudud + Summa).
function validateInvestorOpeningBalancePayload(body) {
  const { investorId, regionId, currencyId, amount, transactionDate } = body || {};
  if (!investorId) return 'Investor tanlanishi shart.';
  if (!regionId) return 'Hudud tanlanishi shart.';
  if (!currencyId) return 'Valyuta tanlanishi shart.';
  if (!amount || Number(amount) <= 0) return 'Summa noto‘g‘ri kiritildi.';
  if (!transactionDate) return 'Sana kiritilishi shart.';
  return null;
}

app.get('/api/investor-opening-balances', requireAuth, async (req, res) => {
  const scope = regionScopeSql(req, 'iob.region_id', 1);
  const result = await pool.query(
    `
    SELECT iob.id, iob.investor_id, i.name AS investor_name,
      iob.region_id, r.name AS region_name, iobb.company_id,
      iob.currency_id, cur.name AS currency_name,
      iob.amount, iob.note, iob.invoice_number, iob.transaction_date
    FROM investor_opening_balances iob
    JOIN investors i ON i.id = iob.investor_id
    JOIN regions r ON r.id = iob.region_id
    JOIN branches iobb ON iobb.id = r.branch_id
    LEFT JOIN currencies cur ON cur.id = iob.currency_id
    WHERE ${scope.sql}
    ORDER BY iob.id DESC
  `,
    scope.params
  );
  res.json(result.rows);
});

app.post('/api/investor-opening-balances', requireAuth, requireDocPermission('create'), async (req, res) => {
  const body = req.body || {};
  const validationError = validateInvestorOpeningBalancePayload(body);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  if (!regionIdInScope(req, body.regionId)) {
    res.status(403).json({ error: 'Bu Hudud sizning kompaniyangizga tegishli emas.' });
    return;
  }
  try {
    const invoiceNumber = isValidInvoiceNumber(body.invoiceNumber) ? body.invoiceNumber : await getNextInvestorOpeningBalanceInvoiceNumber();
    const result = await pool.query(
      `INSERT INTO investor_opening_balances (investor_id, region_id, currency_id, amount, note, invoice_number, transaction_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [body.investorId, body.regionId, body.currencyId, body.amount, body.note || null, invoiceNumber, body.transactionDate]
    );
    res.status(201).json({ id: result.rows[0].id });
  } catch (error) {
    handleDbError(res, error);
  }
});

app.put('/api/investor-opening-balances/:id', requireAuth, requireDocPermission('edit'), async (req, res) => {
  const body = req.body || {};
  const validationError = validateInvestorOpeningBalancePayload(body);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  if (!(await recordRegionInScope(req, 'investor_opening_balances', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  if (!regionIdInScope(req, body.regionId)) {
    res.status(403).json({ error: 'Bu Hudud sizning kompaniyangizga tegishli emas.' });
    return;
  }
  try {
    await pool.query(
      `UPDATE investor_opening_balances SET investor_id = $1, region_id = $2, currency_id = $3, amount = $4, note = $5, transaction_date = $6 WHERE id = $7`,
      [body.investorId, body.regionId, body.currencyId, body.amount, body.note || null, body.transactionDate, req.params.id]
    );
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, error);
  }
});

app.delete('/api/investor-opening-balances/:id', requireAuth, requireDocPermission('delete'), async (req, res) => {
  if (!(await recordRegionInScope(req, 'investor_opening_balances', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  try {
    await pool.query('DELETE FROM investor_opening_balances WHERE id = $1', [req.params.id]);
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, error);
  }
});

// Investorlar: Nomi, Ulush foizi, Qaysi hududga tegishliligi.
function validateInvestorPayload(body) {
  const { name, sharePercent } = body || {};
  if (!name || !name.trim()) return 'Nomi kiritilishi shart.';
  if (sharePercent == null || Number(sharePercent) < 0 || Number(sharePercent) > 100) {
    return 'Ulush foizi 0 dan 100 gacha bo‘lishi kerak.';
  }
  return null;
}

app.get('/api/investors', requireAuth, async (req, res) => {
  const scope = companyScopeSql(req, 'i.company_id', 1);
  const result = await pool.query(
    `
    SELECT i.id, i.name, i.share_percent, i.region_id AS parent_id, r.name AS parent_name, i.is_passive,
      COALESCE(
        (SELECT json_agg(json_build_object('id', ta.id, 'telegram_chat_id', ta.telegram_chat_id, 'phone_number', ta.phone_number, 'is_active', ta.is_active))
         FROM tg_accounts ta WHERE ta.counterparty_type = 'investor' AND ta.counterparty_id = i.id),
        '[]'::json
      ) AS tg_accounts
    FROM investors i
    LEFT JOIN regions r ON r.id = i.region_id
    WHERE ${scope.sql}
    ORDER BY i.id
  `,
    scope.params
  );
  res.json(result.rows);
});

app.post('/api/investors', requireAuth, requireDocPermission('create'), async (req, res) => {
  const body = req.body || {};
  const validationError = validateInvestorPayload(body);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  if (req.companyId === null) {
    res.status(400).json({ error: 'Foydalanuvchi hech qanday kompaniyaga biriktirilmagan.' });
    return;
  }
  try {
    const result = await pool.query(
      'INSERT INTO investors (name, share_percent, region_id, company_id, is_passive) VALUES ($1, $2, $3, $4, $5) RETURNING id',
      [body.name.trim(), body.sharePercent, body.parentId || null, req.companyId, !!body.isPassive]
    );
    const newId = result.rows[0].id;
    await syncTgAccountLinks('investor', newId, body.tgAccounts);
    // {id} emas, GET /api/investors bilan bir xil to'liq shaklni qaytaramiz -
    // sabab registerLookupResource'dagi xuddi shu tuzatish bilan bir xil (bu
    // resurs generic emas, alohida marshrut, shu sabab bu yerda ham qo'lda
    // qaytarilishi kerak).
    const createdRow = await pool.query(
      `SELECT i.id, i.name, i.share_percent, i.region_id AS parent_id, r.name AS parent_name, i.is_passive,
        COALESCE(
          (SELECT json_agg(json_build_object('id', ta.id, 'telegram_chat_id', ta.telegram_chat_id, 'phone_number', ta.phone_number, 'is_active', ta.is_active))
           FROM tg_accounts ta WHERE ta.counterparty_type = 'investor' AND ta.counterparty_id = i.id),
          '[]'::json
        ) AS tg_accounts
       FROM investors i LEFT JOIN regions r ON r.id = i.region_id WHERE i.id = $1`,
      [newId]
    );
    res.status(201).json(createdRow.rows[0] || { id: newId });
  } catch (error) {
    handleDbError(res, error);
  }
});

app.put('/api/investors/:id', requireAuth, requireDocPermission('edit'), async (req, res) => {
  const body = req.body || {};
  const validationError = validateInvestorPayload(body);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  if (!(await recordBelongsToCompany(req, 'investors', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  try {
    await pool.query('UPDATE investors SET name = $1, share_percent = $2, region_id = $3, is_passive = $4 WHERE id = $5', [
      body.name.trim(),
      body.sharePercent,
      body.parentId || null,
      !!body.isPassive,
      req.params.id,
    ]);
    await syncTgAccountLinks('investor', Number(req.params.id), body.tgAccounts);
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, error);
  }
});

app.delete('/api/investors/:id', requireAuth, requireDocPermission('delete'), async (req, res) => {
  if (!(await recordBelongsToCompany(req, 'investors', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  try {
    await pool.query('DELETE FROM investors WHERE id = $1', [req.params.id]);
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, error);
  }
});

// ---------- Ma'lumotlar: Asosiy vositalar (fixed assets) ----------

registerLookupResource({ route: 'fixed-asset-types', table: 'fixed_asset_types', orgScope: 'company' });

// Vosita ro'yxati bilan birga eskirishni ham qaytaradi - qiymat/muddat
// "Sotib olish" yoki "Boshlang'ich qoldig'i" hujjatidan (qaysi biri avval
// kiritilgan bo'lsa) olinadi. Avtomatik (to'g'ri chiziqli) formula 2026-10-20
// da o'chirildi (foydalanuvchi so'rovi: "Amortizatsiyani men uzim hisoblay
// qulda") - eskirish endi FAQAT qo'lda kiritilgan "Amortizatsiya"
// hujjatlaridan keladi, useful_life_months faqat ma'lumot sifatida saqlanadi.
app.get('/api/fixed-assets', requireAuth, async (req, res) => {
  const scope = companyScopeSql(req, 'fa.company_id', 1);
  const result = await pool.query(
    `
    SELECT fa.id, fa.name, fa.asset_type_id AS parent_id, fat.name AS parent_name, fa.is_passive,
      basis.amount AS purchase_amount, basis.useful_life_months, basis.transaction_date,
      CASE WHEN basis.amount IS NOT NULL THEN COALESCE(manual.manual_total, 0) END AS accumulated_depreciation,
      CASE WHEN basis.amount IS NOT NULL THEN basis.amount - COALESCE(manual.manual_total, 0) END AS book_value
    FROM fixed_assets fa
    LEFT JOIN fixed_asset_types fat ON fat.id = fa.asset_type_id
    LEFT JOIN LATERAL (
      SELECT amount, useful_life_months, transaction_date FROM (
        SELECT amount, useful_life_months, transaction_date FROM fixed_asset_purchases WHERE fixed_asset_id = fa.id
        UNION ALL
        SELECT amount, useful_life_months, transaction_date FROM fixed_asset_opening_balances WHERE fixed_asset_id = fa.id
      ) src ORDER BY transaction_date ASC LIMIT 1
    ) basis ON true
    LEFT JOIN LATERAL (
      -- Qo'lda kiritilgan "Amortizatsiya" hujjatlari - eskirishning YAGONA manbasi.
      SELECT SUM(amount) AS manual_total FROM fixed_asset_depreciations WHERE fixed_asset_id = fa.id AND transaction_date <= CURRENT_DATE
    ) manual ON true
    WHERE ${scope.sql}
    ORDER BY fa.id
  `,
    scope.params
  );
  res.json(result.rows);
});

app.post('/api/fixed-assets', requireAuth, requireDocPermission('create'), async (req, res) => {
  const { name, parentId, isPassive } = req.body || {};
  if (!name || !name.trim()) {
    res.status(400).json({ error: 'Nomi kiritilishi shart.' });
    return;
  }
  if (req.companyId === null) {
    res.status(400).json({ error: 'Foydalanuvchi hech qanday kompaniyaga biriktirilmagan.' });
    return;
  }
  try {
    const result = await pool.query(
      'INSERT INTO fixed_assets (name, asset_type_id, company_id, is_passive) VALUES ($1, $2, $3, $4) RETURNING id',
      [name.trim(), parentId || null, req.companyId, !!isPassive]
    );
    const newId = result.rows[0].id;
    // {id} emas, to'liq qatorni qaytaramiz - xuddi shu sabab bilan
    // registerLookupResource/investors dagi kabi. Yangi yaratilgan vositada
    // hali xarid/qoldiq yozuvi yo'q, shuning uchun eskirish maydonlari NULL
    // bo'ladi - bu ro'yxatdagi xatti-harakat bilan bir xil.
    const createdRow = await pool.query(
      `SELECT fa.id, fa.name, fa.asset_type_id AS parent_id, fat.name AS parent_name, fa.is_passive
       FROM fixed_assets fa LEFT JOIN fixed_asset_types fat ON fat.id = fa.asset_type_id WHERE fa.id = $1`,
      [newId]
    );
    res.status(201).json(createdRow.rows[0] || { id: newId });
  } catch (error) {
    handleDbError(res, error);
  }
});

app.put('/api/fixed-assets/:id', requireAuth, requireDocPermission('edit'), async (req, res) => {
  const { name, parentId, isPassive } = req.body || {};
  if (!name || !name.trim()) {
    res.status(400).json({ error: 'Nomi kiritilishi shart.' });
    return;
  }
  if (!(await recordBelongsToCompany(req, 'fixed_assets', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  try {
    await pool.query('UPDATE fixed_assets SET name = $1, asset_type_id = $2, is_passive = $3 WHERE id = $4', [
      name.trim(),
      parentId || null,
      !!isPassive,
      req.params.id,
    ]);
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, error);
  }
});

app.delete('/api/fixed-assets/:id', requireAuth, requireDocPermission('delete'), async (req, res) => {
  if (!(await recordBelongsToCompany(req, 'fixed_assets', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  try {
    await pool.query('DELETE FROM fixed_assets WHERE id = $1', [req.params.id]);
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, error);
  }
});

// Asosiy vosita sotib olish - Mahsulot kirimi kabi kassaga bog'liq emas:
// Yuk beruvchi + Valyutada hisobga olinadi, Vosita + Foydalanish muddati
// bilan birga (eskirish shulardan avtomatik hisoblanadi).
function validateFixedAssetPurchasePayload(body) {
  const { fixedAssetId, regionId, counterpartyType, counterpartyId, currencyId, amount, usefulLifeMonths, transactionDate } = body || {};
  if (!fixedAssetId) return 'Vosita tanlanishi shart.';
  if (!regionId) return 'Hudud tanlanishi shart.';
  if (!['supplier', 'customer', 'individual'].includes(counterpartyType)) return 'Kontragent turi noto‘g‘ri.';
  if (!counterpartyId) return 'Kontragent tanlanishi shart.';
  if (!currencyId) return 'Valyuta tanlanishi shart.';
  if (!amount || Number(amount) <= 0) return 'Summa noto‘g‘ri kiritildi.';
  if (!usefulLifeMonths || Number(usefulLifeMonths) <= 0) return 'Foydalanish muddati noto‘g‘ri kiritildi.';
  if (!transactionDate) return 'Sana kiritilishi shart.';
  return null;
}

app.get('/api/fixed-asset-purchases', requireAuth, async (req, res) => {
  const scope = regionScopeSql(req, 'fap.region_id', 1);
  const result = await pool.query(
    `
    SELECT fap.id, fap.fixed_asset_id, fa.name AS fixed_asset_name,
      fap.region_id, r.name AS region_name, fapb.company_id,
      fap.counterparty_type, fap.counterparty_id,
      CASE fap.counterparty_type
        WHEN 'supplier' THEN (SELECT name FROM suppliers WHERE id = fap.counterparty_id)
        WHEN 'customer' THEN (SELECT name FROM customers WHERE id = fap.counterparty_id)
        WHEN 'individual' THEN (SELECT name FROM individuals WHERE id = fap.counterparty_id)
      END AS counterparty_name,
      fap.currency_id, c.name AS currency_name,
      fap.amount, fap.useful_life_months, fap.note, fap.invoice_number, fap.transaction_date
    FROM fixed_asset_purchases fap
    JOIN fixed_assets fa ON fa.id = fap.fixed_asset_id
    JOIN regions r ON r.id = fap.region_id
    JOIN branches fapb ON fapb.id = r.branch_id
    JOIN currencies c ON c.id = fap.currency_id
    WHERE ${scope.sql}
    ORDER BY fap.id DESC
  `,
    scope.params
  );
  res.json(result.rows);
});

app.post('/api/fixed-asset-purchases', requireAuth, requireDocPermission('create'), async (req, res) => {
  const body = req.body || {};
  const validationError = validateFixedAssetPurchasePayload(body);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  if (!regionIdInScope(req, body.regionId)) {
    res.status(403).json({ error: 'Bu Hudud sizning kompaniyangizga tegishli emas.' });
    return;
  }
  try {
    const invoiceNumber = isValidInvoiceNumber(body.invoiceNumber)
      ? body.invoiceNumber
      : await getNextFixedAssetPurchaseInvoiceNumber();
    const result = await pool.query(
      `INSERT INTO fixed_asset_purchases (fixed_asset_id, region_id, counterparty_type, counterparty_id, currency_id, amount, useful_life_months, note, invoice_number, transaction_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
      [
        body.fixedAssetId,
        body.regionId,
        body.counterpartyType,
        body.counterpartyId,
        body.currencyId,
        body.amount,
        body.usefulLifeMonths,
        body.note || null,
        invoiceNumber,
        body.transactionDate,
      ]
    );
    res.status(201).json({ id: result.rows[0].id });
  } catch (error) {
    handleDbError(res, error);
  }
});

app.put('/api/fixed-asset-purchases/:id', requireAuth, requireDocPermission('edit'), async (req, res) => {
  const body = req.body || {};
  const validationError = validateFixedAssetPurchasePayload(body);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  if (!(await recordRegionInScope(req, 'fixed_asset_purchases', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  if (!regionIdInScope(req, body.regionId)) {
    res.status(403).json({ error: 'Bu Hudud sizning kompaniyangizga tegishli emas.' });
    return;
  }
  try {
    await pool.query(
      `UPDATE fixed_asset_purchases SET fixed_asset_id = $1, region_id = $2, counterparty_type = $3, counterparty_id = $4, currency_id = $5, amount = $6, useful_life_months = $7, note = $8, transaction_date = $9 WHERE id = $10`,
      [
        body.fixedAssetId,
        body.regionId,
        body.counterpartyType,
        body.counterpartyId,
        body.currencyId,
        body.amount,
        body.usefulLifeMonths,
        body.note || null,
        body.transactionDate,
        req.params.id,
      ]
    );
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, error);
  }
});

app.delete('/api/fixed-asset-purchases/:id', requireAuth, requireDocPermission('delete'), async (req, res) => {
  if (!(await recordRegionInScope(req, 'fixed_asset_purchases', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  try {
    await pool.query('DELETE FROM fixed_asset_purchases WHERE id = $1', [req.params.id]);
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, error);
  }
});

// "Amortizatsiya" hujjati - eskirishning YAGONA manbasi (avtomatik to'g'ri
// chiziqli formula 2026-10-20 da o'chirildi, foydalanuvchi so'rovi:
// "Amortizatsiyani men uzim hisoblay qulda"). Summa ISHORALI - manfiy
// kiritilsa oldingi yozuvni kamaytiradi/qaytaradi. Har bir hujjat bitta
// Asosiy vositaga bog'lanadi (Balansdagi "necha eskirgani" shu vosita
// bo'yicha to'g'ri ko'rinishda qolishi uchun).
function validateFixedAssetDepreciationPayload(body) {
  const { fixedAssetId, regionId, currencyId, amount, transactionDate } = body || {};
  if (!fixedAssetId) return 'Vosita tanlanishi shart.';
  if (!regionId) return 'Hudud tanlanishi shart.';
  if (!currencyId) return 'Valyuta tanlanishi shart.';
  if (amount === undefined || amount === null || amount === '' || !Number.isFinite(Number(amount)) || Number(amount) === 0)
    return 'Summa noto‘g‘ri kiritildi.';
  if (!transactionDate) return 'Sana kiritilishi shart.';
  return null;
}

app.get('/api/fixed-asset-depreciations', requireAuth, async (req, res) => {
  const scope = regionScopeSql(req, 'fad.region_id', 1);
  const result = await pool.query(
    `
    SELECT fad.id, fad.fixed_asset_id, fa.name AS fixed_asset_name,
      fad.region_id, r.name AS region_name, fadb.company_id,
      fad.currency_id, c.name AS currency_name,
      fad.amount, fad.note, fad.invoice_number, fad.transaction_date
    FROM fixed_asset_depreciations fad
    JOIN fixed_assets fa ON fa.id = fad.fixed_asset_id
    JOIN regions r ON r.id = fad.region_id
    JOIN branches fadb ON fadb.id = r.branch_id
    JOIN currencies c ON c.id = fad.currency_id
    WHERE ${scope.sql}
    ORDER BY fad.id DESC
  `,
    scope.params
  );
  res.json(result.rows);
});

app.post('/api/fixed-asset-depreciations', requireAuth, requireDocPermission('create'), async (req, res) => {
  const body = req.body || {};
  const validationError = validateFixedAssetDepreciationPayload(body);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  if (!regionIdInScope(req, body.regionId)) {
    res.status(403).json({ error: 'Bu Hudud sizning kompaniyangizga tegishli emas.' });
    return;
  }
  try {
    const invoiceNumber = isValidInvoiceNumber(body.invoiceNumber)
      ? body.invoiceNumber
      : await getNextFixedAssetDepreciationInvoiceNumber();
    const result = await pool.query(
      `INSERT INTO fixed_asset_depreciations (fixed_asset_id, region_id, currency_id, amount, note, invoice_number, transaction_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [body.fixedAssetId, body.regionId, body.currencyId, body.amount, body.note || null, invoiceNumber, body.transactionDate]
    );
    res.status(201).json({ id: result.rows[0].id });
  } catch (error) {
    handleDbError(res, error);
  }
});

app.put('/api/fixed-asset-depreciations/:id', requireAuth, requireDocPermission('edit'), async (req, res) => {
  const body = req.body || {};
  const validationError = validateFixedAssetDepreciationPayload(body);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  if (!(await recordRegionInScope(req, 'fixed_asset_depreciations', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  if (!regionIdInScope(req, body.regionId)) {
    res.status(403).json({ error: 'Bu Hudud sizning kompaniyangizga tegishli emas.' });
    return;
  }
  try {
    await pool.query(
      `UPDATE fixed_asset_depreciations SET fixed_asset_id = $1, region_id = $2, currency_id = $3, amount = $4, note = $5, transaction_date = $6 WHERE id = $7`,
      [body.fixedAssetId, body.regionId, body.currencyId, body.amount, body.note || null, body.transactionDate, req.params.id]
    );
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, error);
  }
});

app.delete('/api/fixed-asset-depreciations/:id', requireAuth, requireDocPermission('delete'), async (req, res) => {
  if (!(await recordRegionInScope(req, 'fixed_asset_depreciations', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  try {
    await pool.query('DELETE FROM fixed_asset_depreciations WHERE id = $1', [req.params.id]);
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, error);
  }
});

// Asosiy vosita boshlang'ich qoldig'i (Vosita + Hudud + Summa + Foydalanish muddati).
function validateFixedAssetOpeningBalancePayload(body) {
  const { fixedAssetId, regionId, amount, usefulLifeMonths, transactionDate } = body || {};
  if (!fixedAssetId) return 'Vosita tanlanishi shart.';
  if (!regionId) return 'Hudud tanlanishi shart.';
  if (!amount || Number(amount) <= 0) return 'Summa noto‘g‘ri kiritildi.';
  if (!usefulLifeMonths || Number(usefulLifeMonths) <= 0) return 'Foydalanish muddati noto‘g‘ri kiritildi.';
  if (!transactionDate) return 'Sana kiritilishi shart.';
  return null;
}

app.get('/api/fixed-asset-opening-balances', requireAuth, async (req, res) => {
  const scope = regionScopeSql(req, 'fob.region_id', 1);
  const result = await pool.query(
    `
    SELECT fob.id, fob.fixed_asset_id, fa.name AS fixed_asset_name,
      fob.region_id, r.name AS region_name, fobb.company_id, fob.amount, fob.useful_life_months, fob.note, fob.invoice_number, fob.transaction_date
    FROM fixed_asset_opening_balances fob
    JOIN fixed_assets fa ON fa.id = fob.fixed_asset_id
    JOIN regions r ON r.id = fob.region_id
    JOIN branches fobb ON fobb.id = r.branch_id
    WHERE ${scope.sql}
    ORDER BY fob.id DESC
  `,
    scope.params
  );
  res.json(result.rows);
});

app.post('/api/fixed-asset-opening-balances', requireAuth, requireDocPermission('create'), async (req, res) => {
  const body = req.body || {};
  const validationError = validateFixedAssetOpeningBalancePayload(body);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  if (!regionIdInScope(req, body.regionId)) {
    res.status(403).json({ error: 'Bu Hudud sizning kompaniyangizga tegishli emas.' });
    return;
  }
  try {
    const invoiceNumber = isValidInvoiceNumber(body.invoiceNumber)
      ? body.invoiceNumber
      : await getNextFixedAssetOpeningBalanceInvoiceNumber();
    const result = await pool.query(
      `INSERT INTO fixed_asset_opening_balances (fixed_asset_id, region_id, amount, useful_life_months, note, invoice_number, transaction_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [body.fixedAssetId, body.regionId, body.amount, body.usefulLifeMonths, body.note || null, invoiceNumber, body.transactionDate]
    );
    res.status(201).json({ id: result.rows[0].id });
  } catch (error) {
    handleDbError(res, error);
  }
});

app.put('/api/fixed-asset-opening-balances/:id', requireAuth, requireDocPermission('edit'), async (req, res) => {
  const body = req.body || {};
  const validationError = validateFixedAssetOpeningBalancePayload(body);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  if (!(await recordRegionInScope(req, 'fixed_asset_opening_balances', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  if (!regionIdInScope(req, body.regionId)) {
    res.status(403).json({ error: 'Bu Hudud sizning kompaniyangizga tegishli emas.' });
    return;
  }
  try {
    await pool.query(
      `UPDATE fixed_asset_opening_balances SET fixed_asset_id = $1, region_id = $2, amount = $3, useful_life_months = $4, note = $5, transaction_date = $6 WHERE id = $7`,
      [body.fixedAssetId, body.regionId, body.amount, body.usefulLifeMonths, body.note || null, body.transactionDate, req.params.id]
    );
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, error);
  }
});

app.delete('/api/fixed-asset-opening-balances/:id', requireAuth, requireDocPermission('delete'), async (req, res) => {
  if (!(await recordRegionInScope(req, 'fixed_asset_opening_balances', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  try {
    await pool.query('DELETE FROM fixed_asset_opening_balances WHERE id = $1', [req.params.id]);
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, error);
  }
});

// ---------- Ma'lumotlar: Mahsulotlar (product catalog) ----------

// Bitta Mahsulot turi (yoki Mahsulotning o'zi) bir nechta Yo'nalishda
// ishlatilishi mumkin bo'lgani uchun oddiy direction_id ustuni yetarli emas -
// har bir saqlashda shu jadvaldagi eski bog'lanishlar o'chirilib, yangilari
// qayta yoziladi (to'liq almashtirish, farqni hisoblash shart emas).
async function syncDirectionLinks(client, table, idColumn, id, directionIds) {
  await client.query(`DELETE FROM ${table} WHERE ${idColumn} = $1`, [id]);
  const ids = Array.isArray(directionIds) ? directionIds.filter(Boolean) : [];
  for (const directionId of ids) {
    await client.query(`INSERT INTO ${table} (${idColumn}, direction_id) VALUES ($1, $2)`, [id, directionId]);
  }
}

app.get('/api/product-types', requireAuth, async (req, res) => {
  const scope = companyScopeSql(req, 't.company_id', 1);
  const result = await pool.query(
    `
    SELECT t.id, t.name,
      COALESCE((SELECT array_agg(ptd.direction_id) FROM product_type_directions ptd WHERE ptd.product_type_id = t.id), '{}') AS direction_ids
    FROM product_types t
    WHERE ${scope.sql}
    ORDER BY t.id
  `,
    scope.params
  );
  res.json(result.rows);
});

app.post('/api/product-types', requireAuth, requireDocPermission('create'), async (req, res) => {
  const body = req.body || {};
  if (!body.name || !body.name.trim()) {
    res.status(400).json({ error: 'Nomi kiritilishi shart.' });
    return;
  }
  if (req.companyId === null) {
    res.status(400).json({ error: 'Foydalanuvchi hech qanday kompaniyaga biriktirilmagan.' });
    return;
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query('INSERT INTO product_types (name, company_id) VALUES ($1, $2) RETURNING id', [
      body.name.trim(),
      req.companyId,
    ]);
    await syncDirectionLinks(client, 'product_type_directions', 'product_type_id', result.rows[0].id, body.directionIds);
    await client.query('COMMIT');
    res.status(201).json({ id: result.rows[0].id });
  } catch (error) {
    await client.query('ROLLBACK');
    handleDbError(res, error);
  } finally {
    client.release();
  }
});

app.put('/api/product-types/:id', requireAuth, requireDocPermission('edit'), async (req, res) => {
  const body = req.body || {};
  if (!body.name || !body.name.trim()) {
    res.status(400).json({ error: 'Nomi kiritilishi shart.' });
    return;
  }
  if (!(await recordBelongsToCompany(req, 'product_types', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('UPDATE product_types SET name = $1 WHERE id = $2', [body.name.trim(), req.params.id]);
    await syncDirectionLinks(client, 'product_type_directions', 'product_type_id', req.params.id, body.directionIds);
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (error) {
    await client.query('ROLLBACK');
    handleDbError(res, error);
  } finally {
    client.release();
  }
});

app.delete('/api/product-types/:id', requireAuth, requireDocPermission('delete'), async (req, res) => {
  if (!(await recordBelongsToCompany(req, 'product_types', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  try {
    await pool.query('DELETE FROM product_types WHERE id = $1', [req.params.id]);
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, error);
  }
});

registerLookupResource({ route: 'brands', table: 'brands', orgScope: 'company' });
registerLookupResource({ route: 'units', table: 'units', orgScope: 'company' });

app.get('/api/products', requireAuth, async (req, res) => {
  const scope = companyScopeSql(req, 'p.company_id', 1);
  const result = await pool.query(
    `
    SELECT p.id, p.name, p.model, p.specification, p.artikul, p.is_passive,
      p.product_type_id, pt.name AS product_type_name,
      p.brand_id, b.name AS brand_name,
      p.unit_id, u.name AS unit_name,
      COALESCE((SELECT array_agg(pd.direction_id) FROM product_directions pd WHERE pd.product_id = p.id), '{}') AS direction_ids
    FROM products p
    LEFT JOIN product_types pt ON pt.id = p.product_type_id
    LEFT JOIN brands b ON b.id = p.brand_id
    LEFT JOIN units u ON u.id = p.unit_id
    WHERE ${scope.sql}
    ORDER BY p.id
  `,
    scope.params
  );
  res.json(result.rows);
});

function validateProductPayload(body) {
  const { name, artikul } = body || {};
  if (!name || !name.trim()) return 'Nomi kiritilishi shart.';
  if (!artikul || !artikul.trim()) return 'Artikul kiritilishi shart.';
  return null;
}

app.post('/api/products', requireAuth, requireDocPermission('create'), async (req, res) => {
  const body = req.body || {};
  const validationError = validateProductPayload(body);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  if (req.companyId === null) {
    res.status(400).json({ error: 'Foydalanuvchi hech qanday kompaniyaga biriktirilmagan.' });
    return;
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `INSERT INTO products (name, product_type_id, brand_id, unit_id, model, specification, artikul, company_id, is_passive)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
      [
        body.name.trim(),
        body.productTypeId || null,
        body.brandId || null,
        body.unitId || null,
        body.model ? body.model.trim() : null,
        body.specification ? body.specification.trim() : null,
        body.artikul.trim(),
        req.companyId,
        !!body.isPassive,
      ]
    );
    await syncDirectionLinks(client, 'product_directions', 'product_id', result.rows[0].id, body.directionIds);
    await client.query('COMMIT');
    res.status(201).json({ id: result.rows[0].id });
  } catch (error) {
    await client.query('ROLLBACK');
    handleDbError(res, error, { duplicateMessage: 'Bunday artikul allaqachon mavjud.' });
  } finally {
    client.release();
  }
});

app.put('/api/products/:id', requireAuth, requireDocPermission('edit'), async (req, res) => {
  const body = req.body || {};
  const validationError = validateProductPayload(body);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  if (!(await recordBelongsToCompany(req, 'products', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `UPDATE products SET name = $1, product_type_id = $2, brand_id = $3, unit_id = $4, model = $5, specification = $6, artikul = $7, is_passive = $8
       WHERE id = $9`,
      [
        body.name.trim(),
        body.productTypeId || null,
        body.brandId || null,
        body.unitId || null,
        body.model ? body.model.trim() : null,
        body.specification ? body.specification.trim() : null,
        body.artikul.trim(),
        !!body.isPassive,
        req.params.id,
      ]
    );
    await syncDirectionLinks(client, 'product_directions', 'product_id', req.params.id, body.directionIds);
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (error) {
    await client.query('ROLLBACK');
    handleDbError(res, error, { duplicateMessage: 'Bunday artikul allaqachon mavjud.' });
  } finally {
    client.release();
  }
});

app.delete('/api/products/:id', requireAuth, requireDocPermission('delete'), async (req, res) => {
  if (!(await recordBelongsToCompany(req, 'products', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  try {
    await pool.query('DELETE FROM products WHERE id = $1', [req.params.id]);
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, error);
  }
});

// Kassa has two parents (currency + cash register type) and a running balance,
// so it needs its own routes rather than the generic lookup helper.
app.get('/api/cash-registers', requireAuth, async (req, res) => {
  const scope = companyScopeSql(req, 'cr.company_id', 1);
  // Kassa kompaniya darajasidagi yozuv, lekin harakatlar hududga yoziladi -
  // filial foydalanuvchisiga (req.branchId) qoldiq faqat o'z hududlari
  // bo'yicha ko'rsatiladi. cr.opening_balance hech qaysi hududga bog'lanmagan,
  // shuning uchun unga qo'shilmaydi.
  const regionIds = req.branchId ? req.allowedRegionIds : null;
  const result = await pool.query(
    `
    SELECT cr.id, cr.name, cr.currency_id, c.name AS currency_name, cr.cash_register_type_id, t.name AS type_name,
      cr.opening_balance, cr.is_passive,
      (CASE WHEN $2::int[] IS NULL THEN cr.opening_balance ELSE 0 END)
        + COALESCE((SELECT SUM(amount) FROM cash_opening_balances WHERE cash_register_id = cr.id
            AND ($2::int[] IS NULL OR region_id = ANY($2))), 0)
        + COALESCE((SELECT SUM(amount) FROM cash_transactions WHERE cash_register_id = cr.id AND doc_type = 'kirim'
            AND ($2::int[] IS NULL OR region_id = ANY($2))), 0)
        - COALESCE((SELECT SUM(amount) FROM cash_transactions WHERE cash_register_id = cr.id AND doc_type = 'chiqim'
            AND ($2::int[] IS NULL OR region_id = ANY($2))), 0)
        AS current_balance
    FROM cash_registers cr
    JOIN currencies c ON c.id = cr.currency_id
    JOIN cash_register_types t ON t.id = cr.cash_register_type_id
    WHERE ${scope.sql}
    ORDER BY cr.id
  `,
    [...scope.params, regionIds]
  );
  res.json(result.rows);
});

app.post('/api/cash-registers', requireAuth, requireDocPermission('create'), async (req, res) => {
  const { name, currencyId, cashRegisterTypeId, openingBalance, isPassive } = req.body || {};
  if (!name || !name.trim() || !currencyId || !cashRegisterTypeId) {
    res.status(400).json({ error: 'Nomi, valyuta va kassa turi tanlanishi shart.' });
    return;
  }
  if (req.companyId === null) {
    res.status(400).json({ error: 'Foydalanuvchi hech qanday kompaniyaga biriktirilmagan.' });
    return;
  }
  try {
    const result = await pool.query(
      'INSERT INTO cash_registers (name, currency_id, cash_register_type_id, opening_balance, company_id, is_passive) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
      [name.trim(), currencyId, cashRegisterTypeId, openingBalance || 0, req.companyId, !!isPassive]
    );
    res.status(201).json({ id: result.rows[0].id });
  } catch (error) {
    handleDbError(res, error);
  }
});

app.put('/api/cash-registers/:id', requireAuth, requireDocPermission('edit'), async (req, res) => {
  const { name, currencyId, cashRegisterTypeId, openingBalance, isPassive } = req.body || {};
  if (!name || !name.trim() || !currencyId || !cashRegisterTypeId) {
    res.status(400).json({ error: 'Nomi, valyuta va kassa turi tanlanishi shart.' });
    return;
  }
  if (!(await recordBelongsToCompany(req, 'cash_registers', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  try {
    await pool.query(
      'UPDATE cash_registers SET name = $1, currency_id = $2, cash_register_type_id = $3, opening_balance = $4, is_passive = $5 WHERE id = $6',
      [name.trim(), currencyId, cashRegisterTypeId, openingBalance || 0, !!isPassive, req.params.id]
    );
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, error);
  }
});

app.delete('/api/cash-registers/:id', requireAuth, requireDocPermission('delete'), async (req, res) => {
  if (!(await recordBelongsToCompany(req, 'cash_registers', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  try {
    await pool.query('DELETE FROM cash_registers WHERE id = $1', [req.params.id]);
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, error);
  }
});

// Cash registers the current session user is allowed to transact on. If the
// user has no assignments in user_cash_registers, they're unrestricted within
// their own company (used for the Kassa dropdown on Kirim/Chiqim documents).
app.get('/api/my/cash-registers', requireAuth, async (req, res) => {
  const allowedIds = await getAllowedCashRegisterIds(req.session.userId);
  const companyScope = companyScopeSql(req, 'company_id', allowedIds.length ? 2 : 1);
  const params = allowedIds.length ? [allowedIds, ...companyScope.params] : companyScope.params;
  const result = await pool.query(
    `SELECT id, name, currency_id, is_passive FROM cash_registers WHERE ${allowedIds.length ? 'id = ANY($1::int[]) AND ' : ''}${companyScope.sql} ORDER BY id`,
    params
  );
  res.json(result.rows);
});

// Front-end'dagi Hujjatlar sahifasi (index.html) har bir hujjat turi kartasi
// uchun shu docType qiymatini yuboradi - har biri o'z "Faktura raqami"
// ketma-ketligidan foydalanadi.
const INVOICE_NUMBER_GETTERS = {
  'payment-supplier': getNextPaymentSupplierInvoiceNumber,
  'payment-customer': getNextPaymentCustomerInvoiceNumber,
  'payment-individual': getNextPaymentIndividualInvoiceNumber,
  'payment-investor': getNextPaymentInvestorInvoiceNumber,
  expense: getNextExpenseInvoiceNumber,
  'capital-contribution': getNextCapitalContributionInvoiceNumber,
  'opening-balance': getNextCashOpeningBalanceInvoiceNumber,
  'opening-debt': getNextCounterpartyDebtInvoiceNumber,
  'investor-opening-balance': getNextInvestorOpeningBalanceInvoiceNumber,
  'goods-receipt': getNextGoodsReceiptInvoiceNumber,
  sale: getNextSaleInvoiceNumber,
  'fixed-asset-purchase': getNextFixedAssetPurchaseInvoiceNumber,
  'fixed-asset-opening-balance': getNextFixedAssetOpeningBalanceInvoiceNumber,
  'fixed-asset-depreciation': getNextFixedAssetDepreciationInvoiceNumber,
  'livestock-receipt': getNextLivestockReceiptInvoiceNumber,
  'livestock-expense': getNextLivestockExpenseInvoiceNumber,
  'livestock-product-expense': getNextLivestockProductExpenseInvoiceNumber,
  'livestock-sale': getNextLivestockSaleInvoiceNumber,
  'cash-conversion': getNextCashConversionInvoiceNumber,
  'region-transfer': getNextRegionTransferInvoiceNumber,
  'profit-distribution': getNextProfitDistributionInvoiceNumber,
  'investor-offset': getNextInvestorOffsetInvoiceNumber,
  'cargo-trip': getNextCargoTripInvoiceNumber,
  'cargo-trip-expense': getNextCargoTripExpenseInvoiceNumber,
};

app.get('/api/next-invoice-number', requireAuth, requireDocPermission('create'), async (req, res) => {
  const getter = INVOICE_NUMBER_GETTERS[req.query.docType];
  if (!getter) {
    res.status(400).json({ error: 'Noto‘g‘ri hujjat turi.' });
    return;
  }
  const invoiceNumber = await getter();
  res.json({ invoiceNumber });
});

// ---------- Hujjatlar: Kirim / Chiqim (cash-in / cash-out) documents ----------

function validateTransactionPayload(body) {
  const { docType, transactionDate, cashRegisterId, regionId, counterpartyType, counterpartyId, currencyId, debtAmount, amount, incomeCategory, investorId } =
    body || {};
  if (docType !== 'kirim' && docType !== 'chiqim') return 'Hujjat turi noto‘g‘ri.';
  if (!transactionDate) return 'Sana kiritilishi shart.';
  if (!cashRegisterId) return 'Kassa tanlanishi shart.';
  if (!regionId) return 'Hudud tanlanishi shart.';
  if (!amount || Number(amount) <= 0) return 'To‘lov summa noto‘g‘ri kiritildi.';
  if (counterpartyType && !counterpartyId) return 'Kontragent tanlanishi shart.';
  if (!counterpartyType && counterpartyId) return 'Kontragent turi tanlanishi shart.';
  if (counterpartyType && !currencyId) return 'Valyuta tanlanishi shart.';
  if (counterpartyType && (!debtAmount || Number(debtAmount) <= 0)) return 'Summa (qarz bo‘yicha) noto‘g‘ri kiritildi.';
  // Kapital kiritish - kim kiritganini bilish shart (investor kapital hisobi
  // shu orqali yuritiladi). Bu counterparty_type/counterparty_id emas -
  // qarz/haqdorlik hisob-kitobiga aralashmasligi kerak (schema.sql'dagi izoh).
  if (docType === 'kirim' && !counterpartyType && incomeCategory === 'kapital' && !investorId) return 'Investor tanlanishi shart.';
  return null;
}

// currency_rates: har bir yozuv "1 currency_id = rate dona base_currency_id"
// ma'nosini bildiradi. Ikki valyuta orasida (to'g'ridan-to'g'ri yoki teskari
// yo'nalishda) shu sanaga eng yaqin (undan oldingi yoki teng) kursni topib,
// summani o'giradi. Kurs topilmasa null qaytaradi.
async function convertCurrencyAmount(amount, fromCurrencyId, toCurrencyId, date, companyId) {
  if (String(fromCurrencyId) === String(toCurrencyId)) return Number(amount);

  const direct = await pool.query(
    `SELECT rate FROM currency_rates WHERE currency_id = $1 AND base_currency_id = $2 AND rate_date <= $3 AND company_id IS NOT DISTINCT FROM $4
     ORDER BY rate_date DESC LIMIT 1`,
    [fromCurrencyId, toCurrencyId, date, companyId || null]
  );
  if (direct.rows.length) return Number(amount) * Number(direct.rows[0].rate);

  const inverse = await pool.query(
    `SELECT rate FROM currency_rates WHERE currency_id = $1 AND base_currency_id = $2 AND rate_date <= $3 AND company_id IS NOT DISTINCT FROM $4
     ORDER BY rate_date DESC LIMIT 1`,
    [toCurrencyId, fromCurrencyId, date, companyId || null]
  );
  if (inverse.rows.length) return Number(amount) / Number(inverse.rows[0].rate);

  return null;
}

// "Investor to'lovi" hujjatining to'lov turi 'kapital' bo'lsa - u investorning
// KIRITGAN KAPITALINI qaytaradi, qarz/haqdorlik hisob-kitobiga esa umuman
// tegmaydi (to'liq izoh schema.sql'dagi investor_payment_type ustunida).
// Shuning uchun kontragent balansini hisoblaydigan HAR BIR so'rovda shu shart
// qo'yiladi - aks holda kapital qaytarilishi "investor bizga qarzdor bo'lib
// qoldi" deb ko'rinardi va Balans hisoboti ikki tarafga bo'linib ketardi.
// (IS DISTINCT FROM - chunki investor bo'lmagan barcha yozuvlarda bu ustun
// NULL, oddiy != bilan ular ham tushib qolardi.)
const NOT_CAPITAL_INVESTOR_PAYMENT = "ct.investor_payment_type IS DISTINCT FROM 'kapital'";

// Investorning shu valyutadagi joriy KAPITAL qoldig'i: "Kapital kirim"
// hujjatlari (income_category='kapital') qo'shiladi, 'kapital' turidagi
// "Investor to'lovi" chiqimlari esa ayiriladi (kirimi - qo'shiladi).
// Kapital kirim hujjatida kontragent yo'q, shuning uchun uning summasi
// har doim kassa valyutasida (ct.currency_id NULL); to'lovda esa summa
// kontragent valyutasida (debt_amount) hisoblanadi.
// Uchinchi manba - "Investor o'zaro hisobi": u yerda naqd pul umuman
// harakat qilmaydi (kassa yozuvi yo'q), kapital esa qarz hisobiga o'zgaradi -
// shuning uchun summa to'g'ridan-to'g'ri hujjatning o'zidan olinadi va
// ishorasi allaqachon kapital deltasi ma'nosida (schema.sql'dagi izoh).
const INVESTOR_CAPITAL_DELTAS_SQL = `
  SELECT ct.investor_id AS investor_id, COALESCE(ct.currency_id, cr.currency_id) AS currency_id,
    ct.amount AS value, ct.region_id, ct.transaction_date
  FROM cash_transactions ct
  JOIN cash_registers cr ON cr.id = ct.cash_register_id
  WHERE ct.doc_type = 'kirim' AND ct.income_category = 'kapital' AND ct.investor_id IS NOT NULL
  UNION ALL
  SELECT ct.counterparty_id AS investor_id, COALESCE(ct.currency_id, cr.currency_id) AS currency_id,
    CASE WHEN ct.doc_type = 'chiqim' THEN -COALESCE(ct.debt_amount, ct.amount) ELSE COALESCE(ct.debt_amount, ct.amount) END AS value,
    ct.region_id, ct.transaction_date
  FROM cash_transactions ct
  JOIN cash_registers cr ON cr.id = ct.cash_register_id
  WHERE ct.counterparty_type = 'investor' AND ct.counterparty_id IS NOT NULL
    AND ct.investor_payment_type = 'kapital'
  UNION ALL
  SELECT io.investor_id, io.currency_id, io.amount AS value, io.region_id, io.transaction_date
  FROM investor_offsets io
`;

async function getInvestorCapitalInCurrency(investorId, currencyId) {
  const result = await pool.query(
    `SELECT COALESCE(SUM(value), 0) AS capital FROM (${INVESTOR_CAPITAL_DELTAS_SQL}) t
     WHERE t.investor_id = $1 AND t.currency_id = $2`,
    [investorId, currencyId]
  );
  return Number(result.rows[0].capital) || 0;
}

// Kontragentning (barcha manbalar bo'yicha) shu valyutadagi joriy balansini
// hisoblaydi - hujjat saqlanayotganda "muzlatib" saqlash uchun.
async function getCounterpartyBalanceInCurrency(counterpartyType, counterpartyId, currencyId) {
  const result = await pool.query(
    `
    SELECT COALESCE(SUM(delta), 0) AS balance FROM (
      SELECT CASE WHEN direction = 'they_owe_us' THEN amount ELSE -amount END AS delta
      FROM counterparty_debts
      WHERE counterparty_type = $1 AND counterparty_id = $2 AND currency_id = $3
      UNION ALL
      SELECT CASE WHEN ct.doc_type = 'chiqim' THEN COALESCE(ct.debt_amount, ct.amount) ELSE -COALESCE(ct.debt_amount, ct.amount) END AS delta
      FROM cash_transactions ct
      JOIN cash_registers cr ON cr.id = ct.cash_register_id
      WHERE ct.counterparty_type = $1 AND ct.counterparty_id = $2 AND COALESCE(ct.currency_id, cr.currency_id) = $3
        AND ${NOT_CAPITAL_INVESTOR_PAYMENT}
      UNION ALL
      SELECT -gr.total_amount AS delta
      FROM goods_receipts gr
      WHERE $1 = 'supplier' AND gr.supplier_id = $2 AND gr.currency_id = $3
    ) combined
    `,
    [counterpartyType, counterpartyId, currencyId]
  );
  return Number(result.rows[0].balance);
}

// Kassa summasini (kassa valyutasida) kontragent qarzi valyutasiga o'girib,
// shu hujjatning debt_amount va balans-snapshot ustunlari uchun qiymatlarni
// hisoblab beradi. Kontragentsiz yozuvlarda (currencyId yo'q) hech narsa
// qilmaydi.
async function computeDebtFields(body, companyId) {
  if (!body.counterpartyType || !body.counterpartyId || !body.currencyId) {
    return { currencyId: null, debtAmount: null, balanceSnapshot: null };
  }
  const cashRegister = await pool.query('SELECT currency_id FROM cash_registers WHERE id = $1', [body.cashRegisterId]);
  const cashCurrencyId = cashRegister.rows[0]?.currency_id;
  // "Summa" (Kontragent bilan hisob-kitobga ta'sir qiluvchi qarz valyutasidagi
  // summa) endi front-end'da to'g'ridan-to'g'ri kiritiladigan/tahrirlanadigan
  // maydon - shuning uchun body.debtAmount har doim ustuvor. Kurs va
  // currency_rates faqat shu maydon bo'sh kelgan holatlar (masalan to'g'ridan
  // to'g'ri API chaqiruvi) uchun zaxira sifatida ishlatiladi.
  const debtAmount =
    body.debtAmount && Number(body.debtAmount) > 0
      ? Number(body.debtAmount)
      : body.rate && Number(body.rate) > 0
      ? Number(body.amount) / Number(body.rate)
      : await convertCurrencyAmount(body.amount, cashCurrencyId, body.currencyId, body.transactionDate, companyId);
  if (debtAmount === null) {
    const error = new Error('Valyuta kursi topilmadi - shu sana uchun kurs kiritilmagan.');
    error.isValidation = true;
    throw error;
  }
  // 'kapital' turidagi Investor to'lovi qarzga umuman tegmaydi - shuning uchun
  // "muzlatilgan" balans ham qarz emas, investorning KAPITAL qoldig'i bo'ladi.
  // Ishora ATAYIN teskari olinadi (kapital = biz investorga qarzdormiz),
  // shunda To'lov kartasi va formadagi balans maydoni butun tizimdagi yagona
  // qoidaga ("manfiy = biz qarzdormiz") bo'ysunadi va alohida mantiq kerak emas.
  const balanceSnapshot =
    resolveInvestorPaymentType(body) === 'kapital'
      ? -(await getInvestorCapitalInCurrency(body.counterpartyId, body.currencyId))
      : await getCounterpartyBalanceInCurrency(body.counterpartyType, body.counterpartyId, body.currencyId);
  return { currencyId: body.currencyId, debtAmount, balanceSnapshot };
}

// "Investor to'lovi"ning turi: 'kapital' (investitsiyani qaytarish/qo'shish)
// yoki 'foyda' (foyda ulushi bo'yicha hisob-kitob). Investor bo'lmagan
// to'lovlarda - NULL. Maydon kelmasa 'foyda' olinadi: shu ustun paydo
// bo'lishidan oldingi yagona xatti-harakat aynan shu edi, ya'ni eski
// mijozlar (yangilanmagan mobil ilova) ham avvalgidek ishlayveradi.
function resolveInvestorPaymentType(body) {
  if (body.counterpartyType !== 'investor' || !body.counterpartyId) return null;
  return body.investorPaymentType === 'kapital' ? 'kapital' : 'foyda';
}

// A user with zero rows in user_cash_registers is unrestricted (this is how
// "admin" works without a separate roles system); otherwise they're limited
// to their assigned cash registers.
async function getAllowedCashRegisterIds(userId) {
  const result = await pool.query('SELECT cash_register_id FROM user_cash_registers WHERE user_id = $1', [userId]);
  return result.rows.map((r) => r.cash_register_id);
}

async function isCashRegisterAllowedForUser(userId, cashRegisterId) {
  const allowedIds = await getAllowedCashRegisterIds(userId);
  if (allowedIds.length === 0) return true;
  return allowedIds.some((id) => String(id) === String(cashRegisterId));
}

// Tahrirlash/o'chirishda MAVJUD yozuvning kassasini tekshiradi. Faqat
// so'rovda kelgan yangi cashRegisterId'ni tekshirish yetarli emas edi:
// o'z kassasini ko'rsatgan holda begona kassaning yozuvini o'zgartirib yoki
// o'chirib yuborish mumkin bo'lardi (IDOR). Bu yerdagi jadval/ustun nomlari
// har doim shu fayldagi qat'iy qiymatlardan keladi, so'rovdan emas.
async function isExistingRecordCashRegisterAllowed(userId, table, recordId, column = 'cash_register_id') {
  const allowedIds = await getAllowedCashRegisterIds(userId);
  if (allowedIds.length === 0) return true;
  const result = await pool.query(`SELECT ${column} AS cash_register_id FROM ${table} WHERE id = $1`, [recordId]);
  // Yozuv topilmasa - ruxsat masalasi emas, keyingi bosqich 404/no-op qiladi.
  if (!result.rows[0]) return true;
  return allowedIds.some((id) => String(id) === String(result.rows[0].cash_register_id));
}

// Kassa yozuviga bog'langan hujjatlar (masalan chorvachilik xarajati) uchun -
// bog'langan cash_transactions yozuvining kassasi tekshiriladi.
async function isExistingLinkedTransactionAllowed(userId, table, recordId, column = 'cash_transaction_id') {
  const allowedIds = await getAllowedCashRegisterIds(userId);
  if (allowedIds.length === 0) return true;
  const result = await pool.query(
    `SELECT ct.cash_register_id FROM ${table} t
     LEFT JOIN cash_transactions ct ON ct.id = t.${column}
     WHERE t.id = $1`,
    [recordId]
  );
  const cashRegisterId = result.rows[0]?.cash_register_id;
  if (cashRegisterId === null || cashRegisterId === undefined) return true;
  return allowedIds.some((id) => String(id) === String(cashRegisterId));
}

// Konvertatsiya ikkita bog'liq cash_transactions yozuvi orqali amalga
// oshiriladi - ikkalasining ham kassasi foydalanuvchiga ruxsat etilgan
// bo'lishi kerak.
async function isExistingConversionAllowed(userId, conversionId) {
  const allowedIds = await getAllowedCashRegisterIds(userId);
  if (allowedIds.length === 0) return true;
  const result = await pool.query(
    `SELECT ft.cash_register_id AS from_id, tt.cash_register_id AS to_id
     FROM cash_conversions cc
     LEFT JOIN cash_transactions ft ON ft.id = cc.from_transaction_id
     LEFT JOIN cash_transactions tt ON tt.id = cc.to_transaction_id
     WHERE cc.id = $1`,
    [conversionId]
  );
  if (!result.rows[0]) return true;
  const { from_id: fromId, to_id: toId } = result.rows[0];
  return [fromId, toId]
    .filter((id) => id !== null && id !== undefined)
    .every((id) => allowedIds.some((allowed) => String(allowed) === String(id)));
}

// Boshqa hujjat (Partiya xarajati, Reys, Reys rasxodi) yaratgan kassa yozuvi.
// Bunday yozuv faqat o'z hujjati orqali o'zgaradi - aks holda kassa summasi
// partiyaga taqsimlangan summadan ajralib, Balansda farq chiqaradi.
const LINKED_DOC_TRANSACTION_SQL = `(
  EXISTS (SELECT 1 FROM livestock_expenses le WHERE le.cash_transaction_id = ct.id)
  OR EXISTS (SELECT 1 FROM cargo_trips cgt WHERE cgt.cash_transaction_id = ct.id)
  OR EXISTS (SELECT 1 FROM cargo_trip_expenses cte WHERE cte.cash_transaction_id = ct.id)
)`;

async function isLinkedDocTransaction(id) {
  const result = await pool.query(`SELECT ${LINKED_DOC_TRANSACTION_SQL} AS linked FROM cash_transactions ct WHERE ct.id = $1`, [id]);
  return Boolean(result.rows[0]?.linked);
}

app.get('/api/cash-transactions', requireAuth, async (req, res) => {
  const { type, counterpartyType, incomeCategory, expenseOnly } = req.query;
  const conditions = [];
  const params = [];
  if (type === 'kirim' || type === 'chiqim') {
    params.push(type);
    conditions.push(`ct.doc_type = $${params.length}`);
  }
  if (['supplier', 'customer', 'individual', 'investor'].includes(counterpartyType)) {
    params.push(counterpartyType);
    conditions.push(`ct.counterparty_type = $${params.length}`);
  }
  if (incomeCategory === 'daromad' || incomeCategory === 'kapital') {
    params.push(incomeCategory);
    conditions.push(`ct.income_category = $${params.length}`);
  }
  const regionScope = regionScopeSql(req, 'ct.region_id', params.length + 1, { nullable: true });
  conditions.push(regionScope.sql);
  params.push(...regionScope.params);
  // Ichki o'tkazmaning chiqim/kirim oyoqlari mustaqil hujjat emas - ular
  // "Ichki o'tkazma" ro'yxatida ko'rinadi. Bu yerdan chiqarilmasa, bitta
  // o'tkazma Xarajat ro'yxatida ham, Kirim ro'yxatida ham qo'shimcha satr
  // bo'lib chiqib, foydalanuvchi aytgan "xarajatlar aralashib ketishi"
  // muammosini yana keltirib chiqarardi.
  conditions.push('NOT EXISTS (SELECT 1 FROM region_transfers rt WHERE rt.from_transaction_id = ct.id OR rt.to_transaction_id = ct.id)');
  // Partiya xarajati, Reys va Reys rasxodining kassa yozuvi ham xuddi shunday -
  // o'z hujjati ro'yxatida ko'rinadi, Xarajatlar/Kirimlarga aralashmaydi.
  conditions.push(`NOT ${LINKED_DOC_TRANSACTION_SQL}`);
  // "Faqat xarajat" filtri (?expenseOnly=1) - "Xarajat" ro'yxatiga chiqim
  // hujjatlari ichidan FAQAT haqiqiy xarajatlar chiqishi kerak, quyidagi
  // ikkitasi emas: (1) kontragentga (yuk beruvchi/mijoz/jismoniy shaxs/
  // investor) to'lov - bular o'zining alohida "To'lov" ro'yxatida ko'rinadi;
  // (2) konvertatsiyaning chiqim oyog'i - bu pul sarflanishi emas, o'zining
  // kassalari orasida ko'chishi, "Ichki o'tkazma" kabi alohida ro'yxatda bor.
  if (expenseOnly === '1' || expenseOnly === 'true') {
    conditions.push('ct.counterparty_type IS NULL');
    conditions.push('NOT EXISTS (SELECT 1 FROM cash_conversions cc WHERE cc.from_transaction_id = ct.id OR cc.to_transaction_id = ct.id)');
  }
  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  // Hujjatlar filtri (Kompaniya) region_id orqali emas, to'g'ridan-to'g'ri shu
  // ustundan foydalanadi - region_id bo'lmagan (backfill qilinmagan) eski
  // yozuvlar uchun standart kompaniya qaytariladi (getDefaultCompanyId izohiga qarang).
  params.push(await getDefaultCompanyId());
  const defaultCompanyParam = `$${params.length}`;

  const result = await pool.query(
    `
    SELECT ct.id, ct.doc_type, ct.transaction_date, ct.amount, ct.note, ct.invoice_number,
      ct.cash_register_id, cr.name AS cash_register_name,
      ct.region_id, r.name AS region_name,
      COALESCE(ctb.company_id, ${defaultCompanyParam}) AS company_id,
      ct.counterparty_type, ct.counterparty_id,
      ct.currency_id, cur.name AS currency_name, ct.debt_amount, ct.counterparty_balance_snapshot, ct.income_category,
      ct.investor_payment_type,
      CASE ct.counterparty_type
        WHEN 'supplier' THEN (SELECT name FROM suppliers WHERE id = ct.counterparty_id)
        WHEN 'customer' THEN (SELECT name FROM customers WHERE id = ct.counterparty_id)
        WHEN 'individual' THEN (SELECT name FROM individuals WHERE id = ct.counterparty_id)
        WHEN 'investor' THEN (SELECT name FROM investors WHERE id = ct.counterparty_id)
      END AS counterparty_name,
      ct.expense_type_id, et.name AS expense_type_name,
      ct.expense_name_id, en.name AS expense_name_name,
      ct.investor_id, inv.name AS investor_name
    FROM cash_transactions ct
    JOIN cash_registers cr ON cr.id = ct.cash_register_id
    LEFT JOIN regions r ON r.id = ct.region_id
    LEFT JOIN branches ctb ON ctb.id = r.branch_id
    LEFT JOIN expense_types et ON et.id = ct.expense_type_id
    LEFT JOIN expense_names en ON en.id = ct.expense_name_id
    LEFT JOIN currencies cur ON cur.id = ct.currency_id
    LEFT JOIN investors inv ON inv.id = ct.investor_id
    ${whereClause}
    ORDER BY ct.transaction_date DESC, ct.id DESC
    `,
    params
  );
  res.json(result.rows);
});

app.post('/api/cash-transactions', requireAuth, requireDocPermission('create'), async (req, res) => {
  const body = req.body || {};
  const validationError = validateTransactionPayload(body);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  if (!(await isCashRegisterAllowedForUser(req.session.userId, body.cashRegisterId))) {
    res.status(403).json({ error: 'Bu kassadan foydalanish huquqingiz yo‘q.' });
    return;
  }
  if (!regionIdInScope(req, body.regionId)) {
    res.status(403).json({ error: 'Bu Hudud sizning kompaniyangizga tegishli emas.' });
    return;
  }
  if (!(await cashRegisterInScope(req, body.cashRegisterId))) {
    res.status(403).json({ error: 'Bu Kassa sizning kompaniyangizga tegishli emas.' });
    return;
  }
  if (!(await counterpartyInScope(req, body.counterpartyType, body.counterpartyId))) {
    res.status(403).json({ error: 'Bu Kontragent sizning kompaniyangizga tegishli emas.' });
    return;
  }
  const isKapital = body.docType === 'kirim' && !body.counterpartyType && body.incomeCategory === 'kapital';
  const investorId = isKapital ? body.investorId || null : null;
  if (investorId && !(await idsBelongToCompany(req, 'investors', [investorId]))) {
    res.status(403).json({ error: 'Bu Investor sizning kompaniyangizga tegishli emas.' });
    return;
  }

  try {
    const invoiceNumber = isValidInvoiceNumber(body.invoiceNumber) ? body.invoiceNumber : await getNextCashTransactionInvoiceNumber(body);
    const profile = await getUserProfile(req.session.userId);
    const { currencyId, debtAmount, balanceSnapshot } = await computeDebtFields(body, profile.company_id);
    const result = await pool.query(
      `INSERT INTO cash_transactions
        (doc_type, transaction_date, cash_register_id, region_id, counterparty_type, counterparty_id, expense_type_id, expense_name_id, amount, note, invoice_number, currency_id, debt_amount, counterparty_balance_snapshot, income_category, investor_id, investor_payment_type)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17) RETURNING id, invoice_number`,
      [
        body.docType,
        body.transactionDate,
        body.cashRegisterId,
        body.regionId,
        body.counterpartyType || null,
        body.counterpartyId || null,
        body.expenseTypeId || null,
        body.expenseNameId || null,
        body.amount,
        body.note || null,
        invoiceNumber,
        currencyId,
        debtAmount,
        balanceSnapshot,
        body.docType === 'kirim' && !body.counterpartyType ? body.incomeCategory || 'daromad' : null,
        investorId,
        resolveInvestorPaymentType(body),
      ]
    );
    res.status(201).json({ id: result.rows[0].id, invoiceNumber: result.rows[0].invoice_number });

    if (body.counterpartyType && body.counterpartyId) {
      const counterpartyTable = COUNTERPARTY_TABLE_BY_TYPE[body.counterpartyType];
      const [currencyRow, counterpartyRow, companyName] = await Promise.all([
        pool.query('SELECT name FROM currencies WHERE id = $1', [currencyId]),
        counterpartyTable
          ? pool.query(`SELECT name FROM ${counterpartyTable} WHERE id = $1`, [body.counterpartyId])
          : Promise.resolve({ rows: [] }),
        getCompanyNameForRegion(body.regionId),
      ]);
      const currencyName = currencyRow.rows[0]?.name || '';
      const counterpartyName = counterpartyRow.rows[0]?.name || '';
      // balanceSnapshot - shu tranzaksiyadan OLDINGI qarz/haqdorlik holati
      // (computeDebtFields tomonidan insertdan oldin hisoblangan), debtAmount
      // esa shu tranzaksiyaning qarz valyutasidagi miqdori - shulardan yangi
      // holatni qayta so'rovsiz hisoblab chiqarish mumkin.
      const newBalance =
        balanceSnapshot != null && debtAmount != null ? balanceSnapshot + (body.docType === 'chiqim' ? debtAmount : -debtAmount) : null;

      renderPaymentCardPng({
        invoiceNumber: result.rows[0].invoice_number,
        date: body.transactionDate,
        counterpartyName,
        docType: body.docType,
        amount: body.amount,
        currencyName,
        companyName,
        oldBalance: balanceSnapshot,
        newBalance,
        note: body.note,
      })
        .then((png) => notifyCounterpartyTgAccounts(body.counterpartyType, body.counterpartyId, png))
        .catch((error) => console.error("To'lov kartasini chizishda xatolik:", error));
    }
  } catch (error) {
    if (error.isValidation) {
      res.status(400).json({ error: error.message });
      return;
    }
    handleDbError(res, error);
  }
});

app.put('/api/cash-transactions/:id', requireAuth, requireDocPermission('edit'), async (req, res) => {
  const body = req.body || {};
  const validationError = validateTransactionPayload(body);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  if (
    !(await isCashRegisterAllowedForUser(req.session.userId, body.cashRegisterId)) ||
    !(await isExistingRecordCashRegisterAllowed(req.session.userId, 'cash_transactions', req.params.id))
  ) {
    res.status(403).json({ error: 'Bu kassadan foydalanish huquqingiz yo‘q.' });
    return;
  }
  if (!(await recordRegionInScope(req, 'cash_transactions', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  if (!regionIdInScope(req, body.regionId)) {
    res.status(403).json({ error: 'Bu Hudud sizning kompaniyangizga tegishli emas.' });
    return;
  }
  if (!(await cashRegisterInScope(req, body.cashRegisterId))) {
    res.status(403).json({ error: 'Bu Kassa sizning kompaniyangizga tegishli emas.' });
    return;
  }
  if (!(await counterpartyInScope(req, body.counterpartyType, body.counterpartyId))) {
    res.status(403).json({ error: 'Bu Kontragent sizning kompaniyangizga tegishli emas.' });
    return;
  }
  if (await isLinkedDocTransaction(req.params.id)) {
    res.status(400).json({ error: 'Bu yozuv Partiya xarajati yoki Reys hujjatiga tegishli - o‘sha hujjatdan tahrirlang.' });
    return;
  }
  const isKapital = body.docType === 'kirim' && !body.counterpartyType && body.incomeCategory === 'kapital';
  const investorId = isKapital ? body.investorId || null : null;
  if (investorId && !(await idsBelongToCompany(req, 'investors', [investorId]))) {
    res.status(403).json({ error: 'Bu Investor sizning kompaniyangizga tegishli emas.' });
    return;
  }

  try {
    const profile = await getUserProfile(req.session.userId);
    const { currencyId, debtAmount, balanceSnapshot } = await computeDebtFields(body, profile.company_id);
    await pool.query(
      `UPDATE cash_transactions SET
        doc_type = $1, transaction_date = $2, cash_register_id = $3, region_id = $4, counterparty_type = $5, counterparty_id = $6,
        expense_type_id = $7, expense_name_id = $8, amount = $9, note = $10, currency_id = $11, debt_amount = $12, counterparty_balance_snapshot = $13, income_category = $14, investor_id = $15,
        investor_payment_type = $16
       WHERE id = $17`,
      [
        body.docType,
        body.transactionDate,
        body.cashRegisterId,
        body.regionId,
        body.counterpartyType || null,
        body.counterpartyId || null,
        body.expenseTypeId || null,
        body.expenseNameId || null,
        body.amount,
        body.note || null,
        currencyId,
        debtAmount,
        balanceSnapshot,
        body.docType === 'kirim' && !body.counterpartyType ? body.incomeCategory || 'daromad' : null,
        investorId,
        resolveInvestorPaymentType(body),
        req.params.id,
      ]
    );
    res.json({ ok: true });
  } catch (error) {
    if (error.isValidation) {
      res.status(400).json({ error: error.message });
      return;
    }
    handleDbError(res, error);
  }
});

app.delete('/api/cash-transactions/:id', requireAuth, requireDocPermission('delete'), async (req, res) => {
  if (!(await isExistingRecordCashRegisterAllowed(req.session.userId, 'cash_transactions', req.params.id))) {
    res.status(403).json({ error: 'Bu kassadan foydalanish huquqingiz yo‘q.' });
    return;
  }
  if (!(await recordRegionInScope(req, 'cash_transactions', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  if (await isLinkedDocTransaction(req.params.id)) {
    res.status(400).json({ error: 'Bu yozuv Partiya xarajati yoki Reys hujjatiga tegishli - o‘sha hujjatdan o‘chiring.' });
    return;
  }
  try {
    await pool.query('DELETE FROM cash_transactions WHERE id = $1', [req.params.id]);
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, error);
  }
});

// ---------- Hujjatlar: Konvertatsiya (bitta kassadan ikkinchi kassaga o'tkazma) ----------
// Ikkita bog'liq cash_transactions yozuvi (manba kassadan chiqim, maqsad
// kassaga kirim) orqali amalga oshiriladi. Valyutalar har xil bo'lsa va
// maqsad summasi qo'lda kiritilmasa, currency_rates jadvalidan (o'sha
// sanaga) kurs olinadi.
function validateCashConversionPayload(body) {
  const { transactionDate, regionId, fromCashRegisterId, toCashRegisterId, fromAmount } = body || {};
  if (!transactionDate) return 'Sana kiritilishi shart.';
  if (!regionId) return 'Hudud tanlanishi shart.';
  if (!fromCashRegisterId) return 'Qaysi kassadan tanlanishi shart.';
  if (!toCashRegisterId) return 'Qaysi kassaga tanlanishi shart.';
  if (String(fromCashRegisterId) === String(toCashRegisterId)) return 'Ikkala kassa bir xil bo‘lishi mumkin emas.';
  if (!fromAmount || Number(fromAmount) <= 0) return 'Summa noto‘g‘ri kiritildi.';
  return null;
}

app.get('/api/cash-conversions', requireAuth, async (req, res) => {
  const scope = regionScopeSql(req, 'cc.region_id', 1);
  const result = await pool.query(
    `
    SELECT cc.id, cc.invoice_number, cc.transaction_date, cc.note,
      cc.region_id, r.name AS region_name, ccb.company_id,
      cc.from_cash_register_id, fcr.name AS from_cash_register_name, fcr.currency_id AS from_currency_id, fcu.name AS from_currency_name,
      cc.to_cash_register_id, tcr.name AS to_cash_register_name, tcr.currency_id AS to_currency_id, tcu.name AS to_currency_name,
      cc.from_amount, cc.to_amount
    FROM cash_conversions cc
    LEFT JOIN regions r ON r.id = cc.region_id
    LEFT JOIN branches ccb ON ccb.id = r.branch_id
    JOIN cash_registers fcr ON fcr.id = cc.from_cash_register_id
    JOIN cash_registers tcr ON tcr.id = cc.to_cash_register_id
    JOIN currencies fcu ON fcu.id = fcr.currency_id
    JOIN currencies tcu ON tcu.id = tcr.currency_id
    WHERE ${scope.sql}
    ORDER BY cc.transaction_date DESC, cc.id DESC
  `,
    scope.params
  );
  res.json(result.rows);
});

app.post('/api/cash-conversions', requireAuth, requireDocPermission('create'), async (req, res) => {
  const body = req.body || {};
  const validationError = validateCashConversionPayload(body);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  if (
    !(await isCashRegisterAllowedForUser(req.session.userId, body.fromCashRegisterId)) ||
    !(await isCashRegisterAllowedForUser(req.session.userId, body.toCashRegisterId))
  ) {
    res.status(403).json({ error: 'Bu kassadan foydalanish huquqingiz yo‘q.' });
    return;
  }
  if (!regionIdInScope(req, body.regionId)) {
    res.status(403).json({ error: 'Bu Hudud sizning kompaniyangizga tegishli emas.' });
    return;
  }

  if (!(await cashRegisterInScope(req, body.fromCashRegisterId)) || !(await cashRegisterInScope(req, body.toCashRegisterId))) {
    res.status(403).json({ error: 'Bu Kassa sizning kompaniyangizga tegishli emas.' });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const [fromReg, toReg] = await Promise.all([
      client.query('SELECT currency_id FROM cash_registers WHERE id = $1', [body.fromCashRegisterId]),
      client.query('SELECT currency_id FROM cash_registers WHERE id = $1', [body.toCashRegisterId]),
    ]);
    const fromCurrencyId = fromReg.rows[0]?.currency_id;
    const toCurrencyId = toReg.rows[0]?.currency_id;
    const profile = await getUserProfile(req.session.userId);

    let toAmount = body.toAmount && Number(body.toAmount) > 0 ? Number(body.toAmount) : null;
    if (toAmount === null) {
      toAmount = await convertCurrencyAmount(body.fromAmount, fromCurrencyId, toCurrencyId, body.transactionDate, profile.company_id);
      if (toAmount === null) {
        throw Object.assign(new Error('Valyuta kursi topilmadi - shu sana uchun kurs kiritilmagan, maqsad summasini qo‘lda kiriting.'), {
          isValidation: true,
        });
      }
    }

    const invoiceNumber = isValidInvoiceNumber(body.invoiceNumber) ? body.invoiceNumber : await getNextCashConversionInvoiceNumber();

    const fromTx = await client.query(
      `INSERT INTO cash_transactions (doc_type, transaction_date, cash_register_id, region_id, amount, note)
       VALUES ('chiqim', $1, $2, $3, $4, $5) RETURNING id`,
      [body.transactionDate, body.fromCashRegisterId, body.regionId, body.fromAmount, body.note || null]
    );
    const toTx = await client.query(
      `INSERT INTO cash_transactions (doc_type, transaction_date, cash_register_id, region_id, amount, note)
       VALUES ('kirim', $1, $2, $3, $4, $5) RETURNING id`,
      [body.transactionDate, body.toCashRegisterId, body.regionId, toAmount, body.note || null]
    );

    const result = await client.query(
      `INSERT INTO cash_conversions
        (invoice_number, transaction_date, region_id, from_cash_register_id, to_cash_register_id, from_amount, to_amount, from_transaction_id, to_transaction_id, note)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
      [
        invoiceNumber,
        body.transactionDate,
        body.regionId,
        body.fromCashRegisterId,
        body.toCashRegisterId,
        body.fromAmount,
        toAmount,
        fromTx.rows[0].id,
        toTx.rows[0].id,
        body.note || null,
      ]
    );
    await client.query('COMMIT');
    res.status(201).json({ id: result.rows[0].id, invoiceNumber, toAmount });
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.isValidation) {
      res.status(400).json({ error: error.message });
      return;
    }
    handleDbError(res, error);
  } finally {
    client.release();
  }
});

app.put('/api/cash-conversions/:id', requireAuth, requireDocPermission('edit'), async (req, res) => {
  const body = req.body || {};
  const validationError = validateCashConversionPayload(body);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  if (
    !(await isCashRegisterAllowedForUser(req.session.userId, body.fromCashRegisterId)) ||
    !(await isCashRegisterAllowedForUser(req.session.userId, body.toCashRegisterId)) ||
    !(await isExistingConversionAllowed(req.session.userId, req.params.id))
  ) {
    res.status(403).json({ error: 'Bu kassadan foydalanish huquqingiz yo‘q.' });
    return;
  }
  if (!(await recordRegionInScope(req, 'cash_conversions', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  if (!regionIdInScope(req, body.regionId)) {
    res.status(403).json({ error: 'Bu Hudud sizning kompaniyangizga tegishli emas.' });
    return;
  }
  if (!(await cashRegisterInScope(req, body.fromCashRegisterId)) || !(await cashRegisterInScope(req, body.toCashRegisterId))) {
    res.status(403).json({ error: 'Bu Kassa sizning kompaniyangizga tegishli emas.' });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query('SELECT from_transaction_id, to_transaction_id FROM cash_conversions WHERE id = $1', [
      req.params.id,
    ]);
    if (!existing.rows.length) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'Topilmadi.' });
      return;
    }

    const [fromReg, toReg] = await Promise.all([
      client.query('SELECT currency_id FROM cash_registers WHERE id = $1', [body.fromCashRegisterId]),
      client.query('SELECT currency_id FROM cash_registers WHERE id = $1', [body.toCashRegisterId]),
    ]);
    const fromCurrencyId = fromReg.rows[0]?.currency_id;
    const toCurrencyId = toReg.rows[0]?.currency_id;
    const profile = await getUserProfile(req.session.userId);

    let toAmount = body.toAmount && Number(body.toAmount) > 0 ? Number(body.toAmount) : null;
    if (toAmount === null) {
      toAmount = await convertCurrencyAmount(body.fromAmount, fromCurrencyId, toCurrencyId, body.transactionDate, profile.company_id);
      if (toAmount === null) {
        throw Object.assign(new Error('Valyuta kursi topilmadi - shu sana uchun kurs kiritilmagan, maqsad summasini qo‘lda kiriting.'), {
          isValidation: true,
        });
      }
    }

    await client.query(
      `UPDATE cash_transactions SET transaction_date = $1, cash_register_id = $2, region_id = $3, amount = $4, note = $5 WHERE id = $6`,
      [body.transactionDate, body.fromCashRegisterId, body.regionId, body.fromAmount, body.note || null, existing.rows[0].from_transaction_id]
    );
    await client.query(
      `UPDATE cash_transactions SET transaction_date = $1, cash_register_id = $2, region_id = $3, amount = $4, note = $5 WHERE id = $6`,
      [body.transactionDate, body.toCashRegisterId, body.regionId, toAmount, body.note || null, existing.rows[0].to_transaction_id]
    );
    await client.query(
      `UPDATE cash_conversions SET
        transaction_date = $1, region_id = $2, from_cash_register_id = $3, to_cash_register_id = $4, from_amount = $5, to_amount = $6, note = $7
       WHERE id = $8`,
      [body.transactionDate, body.regionId, body.fromCashRegisterId, body.toCashRegisterId, body.fromAmount, toAmount, body.note || null, req.params.id]
    );
    await client.query('COMMIT');
    res.json({ ok: true, toAmount });
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.isValidation) {
      res.status(400).json({ error: error.message });
      return;
    }
    handleDbError(res, error);
  } finally {
    client.release();
  }
});

app.delete('/api/cash-conversions/:id', requireAuth, requireDocPermission('delete'), async (req, res) => {
  if (!(await isExistingConversionAllowed(req.session.userId, req.params.id))) {
    res.status(403).json({ error: 'Bu kassadan foydalanish huquqingiz yo‘q.' });
    return;
  }
  if (!(await recordRegionInScope(req, 'cash_conversions', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query('SELECT from_transaction_id, to_transaction_id FROM cash_conversions WHERE id = $1', [
      req.params.id,
    ]);
    await client.query('DELETE FROM cash_conversions WHERE id = $1', [req.params.id]);
    if (existing.rows.length) {
      await client.query('DELETE FROM cash_transactions WHERE id = ANY($1::int[])', [
        [existing.rows[0].from_transaction_id, existing.rows[0].to_transaction_id].filter(Boolean),
      ]);
    }
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (error) {
    await client.query('ROLLBACK');
    handleDbError(res, error);
  } finally {
    client.release();
  }
});

// ---------- Hujjatlar: Ichki o'tkazma (hududdan hududga pul o'tkazish) ----------
// Konvertatsiya bilan bir xil qolipda ishlaydi (ikkita bog'liq
// cash_transactions: manbadan chiqim, maqsadga kirim), farqi:
//   - VALYUTA emas, HUDUD o'zgaradi, shuning uchun summa bitta va ikkala
//     kassa ham bir xil valyutada bo'lishi shart (kurs kerak emas);
//   - ikkala kassa BIR XIL bo'lishi mumkin - ko'p hollarda pul jismonan
//     o'sha kassada qoladi, faqat qaysi hududga tegishli ekani o'zgaradi.
// Ma'nosi: A hududning puli B hudud ehtiyoji uchun ishlatilganda, xarajatni
// "noto'g'ri" hududga yozish o'rniga avval pul rasman B ga o'tkaziladi.
function validateRegionTransferPayload(body) {
  const { transactionDate, fromRegionId, toRegionId, fromCashRegisterId, toCashRegisterId, amount, investorId } = body || {};
  if (!transactionDate) return 'Sana kiritilishi shart.';
  if (!fromRegionId) return 'Qaysi hududdan tanlanishi shart.';
  if (!toRegionId) return 'Qaysi hududga tanlanishi shart.';
  if (String(fromRegionId) === String(toRegionId)) return 'Ikkala hudud bir xil bo‘lishi mumkin emas.';
  if (!fromCashRegisterId) return 'Qaysi kassadan tanlanishi shart.';
  if (!toCashRegisterId) return 'Qaysi kassaga tanlanishi shart.';
  // Investor MAJBURIY: pul bilan birga uning kapitali ham ko'chadi, aks holda
  // hududlar kesimidagi Balansda Aktiv siljib, Passiv joyida qolib ketardi.
  if (!investorId) return 'Investor tanlanishi shart - kapital ham shu investor bo‘yicha ko‘chadi.';
  if (!amount || Number(amount) <= 0) return 'Summa noto‘g‘ri kiritildi.';
  return null;
}

// Summa bitta bo'lgani uchun ikkala kassaning valyutasi ham bir xil bo'lishi
// shart - aks holda "1 000" manbadan chiqib, maqsadga boshqa valyutada
// "1 000" bo'lib tushardi. Valyuta ham o'zgarishi kerak bo'lsa - Konvertatsiya
// hujjati ishlatiladi.
async function assertSameCurrencyRegisters(client, fromCashRegisterId, toCashRegisterId) {
  const result = await client.query('SELECT id, currency_id FROM cash_registers WHERE id = ANY($1::int[])', [
    [...new Set([Number(fromCashRegisterId), Number(toCashRegisterId)])],
  ]);
  const currencies = new Set(result.rows.map((r) => String(r.currency_id)));
  if (currencies.size > 1) {
    throw Object.assign(
      new Error('Ikkala kassaning valyutasi bir xil bo‘lishi kerak - valyuta ham o‘zgarsa Konvertatsiya hujjatidan foydalaning.'),
      { isValidation: true }
    );
  }
  // Oyoqlarga aniq yozib qo'yiladi: kapital hisobi COALESCE(ct.currency_id,
  // cr.currency_id) bo'yicha ishlaydi, ustun to'ldirilgani aniqroq.
  return result.rows[0]?.currency_id ?? null;
}

// O'tkazmaning ikkala oyog'i ATAYIN oddiy kirim/chiqim emas, balki kapital
// harakati sifatida yoziladi - shunda pul bilan birga investorning kapitali
// ham hududdan hududga ko'chadi va har bir hududda Aktiv ham, Passiv ham
// baravar siljiydi:
//   chiqim - "Investor to'lovi (kapital)" ko'rinishida: manba hududda kapital
//            kamayadi. Qarzga tegmaydi (NOT_CAPITAL_INVESTOR_PAYMENT uni
//            qarz hisob-kitoblaridan chiqarib tashlaydi) va Xarajat hisobiga
//            ham tushmaydi (u yerda counterparty_id IS NULL sharti bor).
//   kirim  - "Kapital kirim" ko'rinishida: maqsad hududda kapital ortadi.
//            Daromadga tushmaydi (income_category = 'kapital' chiqarilgan).
async function insertRegionTransferLegs(client, body, currencyId) {
  const fromTx = await client.query(
    `INSERT INTO cash_transactions
      (doc_type, transaction_date, cash_register_id, region_id, amount, note, counterparty_type, counterparty_id, currency_id, investor_payment_type)
     VALUES ('chiqim', $1, $2, $3, $4, $5, 'investor', $6, $7, 'kapital') RETURNING id`,
    [body.transactionDate, body.fromCashRegisterId, body.fromRegionId, body.amount, body.note || null, body.investorId, currencyId]
  );
  const toTx = await client.query(
    `INSERT INTO cash_transactions
      (doc_type, transaction_date, cash_register_id, region_id, amount, note, income_category, investor_id, currency_id)
     VALUES ('kirim', $1, $2, $3, $4, $5, 'kapital', $6, $7) RETURNING id`,
    [body.transactionDate, body.toCashRegisterId, body.toRegionId, body.amount, body.note || null, body.investorId, currencyId]
  );
  return { fromTransactionId: fromTx.rows[0].id, toTransactionId: toTx.rows[0].id };
}

// Konvertatsiyadagi kabi - o'tkazmaning ikkala oyog'i ham foydalanuvchiga
// ruxsat etilgan kassada bo'lishi kerak.
async function isExistingRegionTransferAllowed(userId, transferId) {
  const allowedIds = await getAllowedCashRegisterIds(userId);
  if (allowedIds.length === 0) return true;
  const result = await pool.query(
    `SELECT rt.from_cash_register_id AS from_id, rt.to_cash_register_id AS to_id
     FROM region_transfers rt WHERE rt.id = $1`,
    [transferId]
  );
  if (!result.rows[0]) return true;
  const { from_id: fromId, to_id: toId } = result.rows[0];
  return [fromId, toId]
    .filter((id) => id !== null && id !== undefined)
    .every((id) => allowedIds.some((allowed) => String(allowed) === String(id)));
}

// O'tkazma ikkita hududga tegishli - foydalanuvchi ikkalasini ham ko'ra
// olishi kerak, aks holda o'z qamrovidan tashqaridagi hududga pul chiqarib
// yuborishi mumkin bo'lardi.
async function regionTransferInScope(req, transferId) {
  return (
    (await recordRegionInScope(req, 'region_transfers', transferId, 'from_region_id')) &&
    (await recordRegionInScope(req, 'region_transfers', transferId, 'to_region_id'))
  );
}

async function checkRegionTransferAccess(req, body) {
  if (
    !(await isCashRegisterAllowedForUser(req.session.userId, body.fromCashRegisterId)) ||
    !(await isCashRegisterAllowedForUser(req.session.userId, body.toCashRegisterId))
  ) {
    return { status: 403, error: 'Bu kassadan foydalanish huquqingiz yo‘q.' };
  }
  if (!regionIdInScope(req, body.fromRegionId) || !regionIdInScope(req, body.toRegionId)) {
    return { status: 403, error: 'Bu Hudud sizning kompaniyangizga tegishli emas.' };
  }
  if (!(await cashRegisterInScope(req, body.fromCashRegisterId)) || !(await cashRegisterInScope(req, body.toCashRegisterId))) {
    return { status: 403, error: 'Bu Kassa sizning kompaniyangizga tegishli emas.' };
  }
  if (!(await idsBelongToCompany(req, 'investors', [body.investorId]))) {
    return { status: 403, error: 'Bu Investor sizning kompaniyangizga tegishli emas.' };
  }
  return null;
}

app.get('/api/region-transfers', requireAuth, async (req, res) => {
  // Hujjat ikkita hududga tegishli - qamrovida hech bo'lmasa bittasi bo'lsa
  // ko'rinadi (aks holda pul qayerdan kelganini/qayerga ketganini bilmay
  // qolgan bo'lardi).
  const fromScope = regionScopeSql(req, 'rt.from_region_id', 1);
  const toScope = regionScopeSql(req, 'rt.to_region_id', 2);
  const result = await pool.query(
    `
    SELECT rt.id, rt.invoice_number, rt.transaction_date, rt.note, rt.amount,
      rt.from_region_id, fr.name AS from_region_name,
      rt.to_region_id, tr.name AS to_region_name,
      rt.from_cash_register_id, fcr.name AS from_cash_register_name,
      rt.to_cash_register_id, tcr.name AS to_cash_register_name,
      fcr.currency_id, cu.name AS currency_name,
      rt.investor_id, inv.name AS investor_name,
      frb.company_id,
      rt.from_region_id AS region_id, fr.name AS region_name
    FROM region_transfers rt
    JOIN regions fr ON fr.id = rt.from_region_id
    JOIN regions tr ON tr.id = rt.to_region_id
    LEFT JOIN branches frb ON frb.id = fr.branch_id
    JOIN cash_registers fcr ON fcr.id = rt.from_cash_register_id
    JOIN cash_registers tcr ON tcr.id = rt.to_cash_register_id
    JOIN currencies cu ON cu.id = fcr.currency_id
    LEFT JOIN investors inv ON inv.id = rt.investor_id
    WHERE ${fromScope.sql} OR ${toScope.sql}
    ORDER BY rt.transaction_date DESC, rt.id DESC
  `,
    [...fromScope.params, ...toScope.params]
  );
  res.json(result.rows);
});

app.post('/api/region-transfers', requireAuth, requireDocPermission('create'), async (req, res) => {
  const body = req.body || {};
  const validationError = validateRegionTransferPayload(body);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  const accessError = await checkRegionTransferAccess(req, body);
  if (accessError) {
    res.status(accessError.status).json({ error: accessError.error });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const currencyId = await assertSameCurrencyRegisters(client, body.fromCashRegisterId, body.toCashRegisterId);

    const invoiceNumber = isValidInvoiceNumber(body.invoiceNumber) ? body.invoiceNumber : await getNextRegionTransferInvoiceNumber();
    const { fromTransactionId, toTransactionId } = await insertRegionTransferLegs(client, body, currencyId);

    const result = await client.query(
      `INSERT INTO region_transfers
        (invoice_number, transaction_date, from_region_id, to_region_id, from_cash_register_id, to_cash_register_id, amount, investor_id, from_transaction_id, to_transaction_id, note)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
      [
        invoiceNumber,
        body.transactionDate,
        body.fromRegionId,
        body.toRegionId,
        body.fromCashRegisterId,
        body.toCashRegisterId,
        body.amount,
        body.investorId,
        fromTransactionId,
        toTransactionId,
        body.note || null,
      ]
    );
    await client.query('COMMIT');
    res.status(201).json({ id: result.rows[0].id, invoiceNumber });
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.isValidation) {
      res.status(400).json({ error: error.message });
      return;
    }
    handleDbError(res, error);
  } finally {
    client.release();
  }
});

app.put('/api/region-transfers/:id', requireAuth, requireDocPermission('edit'), async (req, res) => {
  const body = req.body || {};
  const validationError = validateRegionTransferPayload(body);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  if (!(await isExistingRegionTransferAllowed(req.session.userId, req.params.id))) {
    res.status(403).json({ error: 'Bu kassadan foydalanish huquqingiz yo‘q.' });
    return;
  }
  if (!(await regionTransferInScope(req, req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  const accessError = await checkRegionTransferAccess(req, body);
  if (accessError) {
    res.status(accessError.status).json({ error: accessError.error });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query('SELECT from_transaction_id, to_transaction_id FROM region_transfers WHERE id = $1', [
      req.params.id,
    ]);
    if (!existing.rows.length) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'Topilmadi.' });
      return;
    }
    const currencyId = await assertSameCurrencyRegisters(client, body.fromCashRegisterId, body.toCashRegisterId);

    // Oyoqlar UPDATE qilinmaydi, balki qaytadan yoziladi. Sababi: ular endi
    // kapital harakati ustunlarini ham (counterparty_type/investor_id/
    // investor_payment_type/income_category) olib yuradi va ularning to'plami
    // oyoqqa qarab har xil. Qayta yozish, qo'shimcha ravishda, investor
    // ustuni paydo bo'lishidan OLDIN yozilgan eski o'tkazmalarni ham
    // tahrirlab saqlash orqali to'g'rilash imkonini beradi.
    await client.query('DELETE FROM cash_transactions WHERE id = ANY($1::int[])', [
      [existing.rows[0].from_transaction_id, existing.rows[0].to_transaction_id].filter(Boolean),
    ]);
    const { fromTransactionId, toTransactionId } = await insertRegionTransferLegs(client, body, currencyId);

    await client.query(
      `UPDATE region_transfers SET
        transaction_date = $1, from_region_id = $2, to_region_id = $3, from_cash_register_id = $4, to_cash_register_id = $5,
        amount = $6, investor_id = $7, from_transaction_id = $8, to_transaction_id = $9, note = $10
       WHERE id = $11`,
      [
        body.transactionDate,
        body.fromRegionId,
        body.toRegionId,
        body.fromCashRegisterId,
        body.toCashRegisterId,
        body.amount,
        body.investorId,
        fromTransactionId,
        toTransactionId,
        body.note || null,
        req.params.id,
      ]
    );
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.isValidation) {
      res.status(400).json({ error: error.message });
      return;
    }
    handleDbError(res, error);
  } finally {
    client.release();
  }
});

app.delete('/api/region-transfers/:id', requireAuth, requireDocPermission('delete'), async (req, res) => {
  if (!(await isExistingRegionTransferAllowed(req.session.userId, req.params.id))) {
    res.status(403).json({ error: 'Bu kassadan foydalanish huquqingiz yo‘q.' });
    return;
  }
  if (!(await regionTransferInScope(req, req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query('SELECT from_transaction_id, to_transaction_id FROM region_transfers WHERE id = $1', [
      req.params.id,
    ]);
    await client.query('DELETE FROM region_transfers WHERE id = $1', [req.params.id]);
    if (existing.rows.length) {
      await client.query('DELETE FROM cash_transactions WHERE id = ANY($1::int[])', [
        [existing.rows[0].from_transaction_id, existing.rows[0].to_transaction_id].filter(Boolean),
      ]);
    }
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (error) {
    await client.query('ROLLBACK');
    handleDbError(res, error);
  } finally {
    client.release();
  }
});

// ---------- Hujjatlar: Boshlang'ich qarz (opening debt per counterparty + currency) ----------

function validateDebtPayload(body) {
  const { counterpartyType, counterpartyId, currencyId, direction, amount, regionId, transactionDate } = body || {};
  if (!['supplier', 'customer', 'individual', 'investor'].includes(counterpartyType)) return 'Kontragent turi tanlanishi shart.';
  if (!counterpartyId) return 'Kontragent tanlanishi shart.';
  if (!currencyId) return 'Valyuta tanlanishi shart.';
  if (!['they_owe_us', 'we_owe_them'].includes(direction)) return 'Qarz yo‘nalishi tanlanishi shart.';
  if (!amount || Number(amount) <= 0) return 'Summa noto‘g‘ri kiritildi.';
  if (!regionId) return 'Hudud tanlanishi shart.';
  if (!transactionDate) return 'Sana kiritilishi shart.';
  return null;
}

app.get('/api/counterparty-debts', requireAuth, async (req, res) => {
  const scope = regionScopeSql(req, 'cd.region_id', 1, { nullable: true });
  const params = [...scope.params, await getDefaultCompanyId()];
  const defaultCompanyParam = `$${params.length}`;
  const result = await pool.query(
    `
    SELECT cd.id, cd.counterparty_type, cd.counterparty_id, cd.currency_id, cd.direction, cd.amount, cd.note,
      cd.region_id, r.name AS region_name,
      COALESCE(cdb.company_id, ${defaultCompanyParam}) AS company_id,
      cd.invoice_number, cd.transaction_date,
      c.name AS currency_name,
      CASE cd.counterparty_type
        WHEN 'supplier' THEN (SELECT name FROM suppliers WHERE id = cd.counterparty_id)
        WHEN 'customer' THEN (SELECT name FROM customers WHERE id = cd.counterparty_id)
        WHEN 'individual' THEN (SELECT name FROM individuals WHERE id = cd.counterparty_id)
        WHEN 'investor' THEN (SELECT name FROM investors WHERE id = cd.counterparty_id)
      END AS counterparty_name
    FROM counterparty_debts cd
    JOIN currencies c ON c.id = cd.currency_id
    LEFT JOIN regions r ON r.id = cd.region_id
    LEFT JOIN branches cdb ON cdb.id = r.branch_id
    WHERE ${scope.sql}
    ORDER BY cd.id DESC
  `,
    params
  );
  res.json(result.rows);
});

app.post('/api/counterparty-debts', requireAuth, requireDocPermission('create'), async (req, res) => {
  const body = req.body || {};
  const validationError = validateDebtPayload(body);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  if (!regionIdInScope(req, body.regionId)) {
    res.status(403).json({ error: 'Bu Hudud sizning kompaniyangizga tegishli emas.' });
    return;
  }
  if (!(await counterpartyInScope(req, body.counterpartyType, body.counterpartyId))) {
    res.status(403).json({ error: 'Bu Kontragent sizning kompaniyangizga tegishli emas.' });
    return;
  }
  try {
    const invoiceNumber = isValidInvoiceNumber(body.invoiceNumber) ? body.invoiceNumber : await getNextCounterpartyDebtInvoiceNumber();
    const result = await pool.query(
      `INSERT INTO counterparty_debts (counterparty_type, counterparty_id, currency_id, direction, amount, note, region_id, invoice_number, transaction_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
      [
        body.counterpartyType,
        body.counterpartyId,
        body.currencyId,
        body.direction,
        body.amount,
        body.note || null,
        body.regionId,
        invoiceNumber,
        body.transactionDate,
      ]
    );
    res.status(201).json({ id: result.rows[0].id });
  } catch (error) {
    handleDbError(res, error);
  }
});

app.put('/api/counterparty-debts/:id', requireAuth, requireDocPermission('edit'), async (req, res) => {
  const body = req.body || {};
  const validationError = validateDebtPayload(body);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  if (!(await recordRegionInScope(req, 'counterparty_debts', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  if (!regionIdInScope(req, body.regionId)) {
    res.status(403).json({ error: 'Bu Hudud sizning kompaniyangizga tegishli emas.' });
    return;
  }
  if (!(await counterpartyInScope(req, body.counterpartyType, body.counterpartyId))) {
    res.status(403).json({ error: 'Bu Kontragent sizning kompaniyangizga tegishli emas.' });
    return;
  }
  try {
    await pool.query(
      `UPDATE counterparty_debts SET
        counterparty_type = $1, counterparty_id = $2, currency_id = $3, direction = $4, amount = $5, note = $6, region_id = $7, transaction_date = $8
       WHERE id = $9`,
      [
        body.counterpartyType,
        body.counterpartyId,
        body.currencyId,
        body.direction,
        body.amount,
        body.note || null,
        body.regionId,
        body.transactionDate,
        req.params.id,
      ]
    );
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, error);
  }
});

app.delete('/api/counterparty-debts/:id', requireAuth, requireDocPermission('delete'), async (req, res) => {
  if (!(await recordRegionInScope(req, 'counterparty_debts', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  try {
    await pool.query('DELETE FROM counterparty_debts WHERE id = $1', [req.params.id]);
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, error);
  }
});

// ---------- Ustav (equity) tarkibi - BITTA umumiy hisob-kitob ----------
//
// Balansdagi "Ustav" qatori ham, "Foyda taqsimoti" hujjati ham aynan shu
// funksiyadan foydalanadi, shuning uchun ikkalasi hech qachon bir-biriga
// zid raqam ko'rsatmaydi.
//
// Buxgalteriya tengligi: Aktiv = Majburiyatlar + Ustav. Ustav to'rt qismdan:
//   1. Ochilish qoldig'i     - "Boshlang'ich qoldiq" hujjatlari (kassa, asosiy
//      vosita, kontragent qarzi, investor qoldig'i). Ular balansning faqat
//      BITTA tarafiga yoziladi, ikkinchi tarafi - shu qator. Boshqa hujjatlar
//      yaratgan counterparty_debts yozuvlari (Foyda taqsimoti, Investor
//      o'zaro hisobi) esa bu yerga KIRMAYDI - ularning ikkinchi tarafi Ustav
//      emas: birinchisiniki "taqsimlangan foyda", ikkinchisiniki "Investorlar
//      kapitali" qatori. Aks holda ular ikki marta hisoblanardi.
//   2. Kapital kirim         - investor kiritgan pul (income_category='kapital').
//   3. Taqsimlanmagan foyda  - faoliyatning haqiqiy SOF natijasi (quyida).
//   4. Investorga taqsimlangan - "Foyda taqsimoti" hujjatlari (ayiriladi).
//
// (3) tarkibiga Aktivga ta'sir qiladigan, lekin kontragent qarziga ham,
// yuqoridagi qatorlarga ham yozilmaydigan HAR BIR operatsiya kirishi SHART -
// aks holda "Aktiv = Passiv" tengligi buziladi va farq "Balans farqi"da
// osilib qoladi:
//   + Savdo foydasi         sales.total_profit (FIFO)
//   + Chorva sotuvi foydasi sotuv summasi - sotilgan boshlarning tannarxi
//   + Boshqa daromadlar     kassaga kirim: kontragentsiz, "Kapital kirim" emas,
//                           Konvertatsiyaning ikkinchi oyog'i emas
//   - Xarajatlar            kassadan chiqim: kontragentsiz, Konvertatsiya emas
//                           va Partiya xarajati EMAS (u partiya tannarxiga
//                           kapitallashadi - aks holda ikki marta hisoblanardi)
//   - Amortizatsiya         asosiy vositalarning eskirgan qismi (Aktiv tarafida
//                           allaqachon ayirilgan, shuning uchun bu yerda ham)
//
// Ilgari (3) faqat sales.total_profit edi - xarajatlar hech qayerda
// ayirilmasdi, (1) esa umuman yo'q edi. Oqibatda savdosiz, faqat xarajat
// qilingan oyda ham "Foyda taqsimoti" hujjati foyda taklif qilardi.
// sinceDate/asOfDate - FAQAT "Foyda taqsimoti"ning yangi "davr bo'yicha"
// hisoblashi uchun (oxirgi taqsimotdan tanlangan sanagacha). Ikkalasi ham
// null bo'lsa (Balans hisoboti chaqirganda doim shunday) - xatti-harakat
// oldingidek, hech qanday sana filtri qo'llanilmaydi. sinceDate berilganda
// STRICT (>) - o'sha kunning o'zi oldingi davrga tegishli deb hisoblanadi;
// asOfDate INCLUSIVE (<=).
// Har bir hayvon bo'yicha tannarx. Partiya "hayvon bo'yicha" hisoblanadi, agar
// uning har bir boshi hayvon kartasi bo'lsa (eski partiyadan raqamsiz bosh
// qolmagan bo'lsa); aks holda eski formula (partiya tannarxi / bosh soni).
function livestockPerAnimalSql(batchAlias) {
  return `((SELECT COUNT(*) FROM livestock_animals pa WHERE pa.livestock_batch_id = ${batchAlias}.id) = ${batchAlias}.head_count)`;
}

// Rasxod ulushi saqlanmaydi, har safar hisoblanadi: rasxod sanasida partiyada
// bo'lgan (kirim qilingan va sotilmagan) hayvonlarga teng bo'linadi (shu kuni
// sotilgani ham kiradi). Hech kim bo'lmasa, summa yo'qolmasligi uchun
// barchasiga bo'linadi.
// received_on - kirim yoki tug'ilgan sana; left_on - sotilgan yoki nobud
// bo'lgan sana (shu kundan keyin partiyada emas).
const LIVESTOCK_ANIMAL_DATES_SQL = `
  SELECT la.id, la.livestock_batch_id, la.purchase_cost, la.livestock_sale_id, ls.transaction_date AS sold_on,
    COALESCE(lr.transaction_date, la.birth_date) AS received_on, LEAST(ls.transaction_date, la.died_at) AS left_on
  FROM livestock_animals la
  LEFT JOIN livestock_sales ls ON ls.id = la.livestock_sale_id
  LEFT JOIN livestock_receipts lr ON lr.id = la.livestock_receipt_id`;

const LIVESTOCK_ANIMAL_SHARES_SQL = `
  SELECT animal.id AS animal_id, animal.livestock_batch_id AS batch_id, animal.livestock_sale_id, alloc.expense_date,
    alloc.amount / NULLIF(CASE WHEN counts.alive > 0 THEN counts.alive ELSE counts.total END, 0) AS share
  FROM (
    SELECT lea.livestock_batch_id, lea.amount, le.transaction_date AS expense_date
    FROM livestock_expense_allocations lea
    JOIN livestock_expenses le ON le.id = lea.livestock_expense_id
    UNION ALL
    SELECT lpea.livestock_batch_id, lpea.amount, lpe.transaction_date AS expense_date
    FROM livestock_product_expense_allocations lpea
    JOIN livestock_product_expenses lpe ON lpe.id = lpea.livestock_product_expense_id
  ) alloc
  CROSS JOIN LATERAL (
    SELECT COUNT(*) AS total, COUNT(*) FILTER (
      WHERE (d.left_on IS NULL OR d.left_on >= alloc.expense_date) AND (d.received_on IS NULL OR d.received_on <= alloc.expense_date)
    ) AS alive
    FROM (${LIVESTOCK_ANIMAL_DATES_SQL}) d
    WHERE d.livestock_batch_id = alloc.livestock_batch_id
  ) counts
  JOIN (${LIVESTOCK_ANIMAL_DATES_SQL}) animal ON animal.livestock_batch_id = alloc.livestock_batch_id
    AND (counts.alive = 0 OR (
      (animal.left_on IS NULL OR animal.left_on >= alloc.expense_date)
      AND (animal.received_on IS NULL OR animal.received_on <= alloc.expense_date)
    ))`;

// Balans: partiyaning berilgan sanadagi ombor qiymati (lb aliasli qator uchun).
function livestockStockValueSql(dateParam) {
  const asOf = `COALESCE(${dateParam}::date, CURRENT_DATE)`;
  return `CASE WHEN ${livestockPerAnimalSql('lb')} THEN
    COALESCE((
      SELECT SUM(d.purchase_cost) FROM (${LIVESTOCK_ANIMAL_DATES_SQL}) d
      WHERE d.livestock_batch_id = lb.id AND (d.left_on IS NULL OR d.left_on > ${asOf})
        AND (d.received_on IS NULL OR d.received_on <= ${asOf})
    ), 0)
    + COALESCE((
      SELECT SUM(sh.share) FROM (${LIVESTOCK_ANIMAL_SHARES_SQL}) sh
      JOIN (${LIVESTOCK_ANIMAL_DATES_SQL}) d ON d.id = sh.animal_id
      WHERE sh.batch_id = lb.id AND sh.expense_date <= ${asOf} AND (d.left_on IS NULL OR d.left_on > ${asOf})
        AND (d.received_on IS NULL OR d.received_on <= ${asOf})
    ), 0)
  ELSE
    GREATEST(0, lb.head_count - COALESCE((
      SELECT SUM(ls.head_count) FROM livestock_sales ls
      WHERE ls.livestock_batch_id = lb.id AND ls.transaction_date <= ${asOf}
    ), 0))
    * (lb.purchase_amount
      + COALESCE((
          SELECT SUM(lea.amount) FROM livestock_expense_allocations lea
          JOIN livestock_expenses le ON le.id = lea.livestock_expense_id
          WHERE lea.livestock_batch_id = lb.id AND le.transaction_date <= ${asOf}
        ), 0)
      + COALESCE((
          SELECT SUM(lpea.amount) FROM livestock_product_expense_allocations lpea
          JOIN livestock_product_expenses lpe2 ON lpe2.id = lpea.livestock_product_expense_id
          WHERE lpea.livestock_batch_id = lb.id AND lpe2.transaction_date <= ${asOf}
        ), 0)
    ) / NULLIF(lb.head_count, 0)
  END`;
}

async function computeEquityComponents({
  allowedRegionIds = null,
  usdCurrencyId = null,
  includeOpeningBalance = false,
  companyId = null,
  sinceDate = null,
  asOfDate = null,
} = {}) {
  const regionParams = [allowedRegionIds];
  const dateParams = [allowedRegionIds, sinceDate, asOfDate];
  const dateFilter = (col) => `($2::date IS NULL OR ${col} > $2::date) AND ($3::date IS NULL OR ${col} <= $3::date)`;

  const [salesRows, livestockRows, cargoRows, incomeRows, expenseRows, openingRows, distributedRows, conversionRows] =
    await Promise.all([
      pool.query(
        `SELECT s.currency_id, SUM(s.total_profit) AS value
         FROM sales s
         WHERE ($1::int[] IS NULL OR s.region_id = ANY($1)) AND ${dateFilter('s.transaction_date')}
         GROUP BY 1`,
        dateParams
      ),
      pool.query(
        `SELECT currency_id, SUM(value) AS value FROM (
         SELECT lb.currency_id,
           SUM(ls.sale_amount - CASE WHEN ${livestockPerAnimalSql('lb')} THEN
             COALESCE((SELECT SUM(la.purchase_cost) FROM livestock_animals la WHERE la.livestock_sale_id = ls.id), 0)
             + COALESCE((SELECT SUM(sh.share) FROM (${LIVESTOCK_ANIMAL_SHARES_SQL}) sh WHERE sh.livestock_sale_id = ls.id), 0)
           ELSE ls.head_count * (lb.purchase_amount + COALESCE(exp.total, 0) + COALESCE(pexp.total, 0)) / NULLIF(lb.head_count, 0) END) AS value
         FROM livestock_sales ls
         JOIN livestock_batches lb ON lb.id = ls.livestock_batch_id
         LEFT JOIN (SELECT livestock_batch_id, SUM(amount) AS total FROM livestock_expense_allocations GROUP BY 1) exp
           ON exp.livestock_batch_id = lb.id
         LEFT JOIN (SELECT livestock_batch_id, SUM(amount) AS total FROM livestock_product_expense_allocations GROUP BY 1) pexp
           ON pexp.livestock_batch_id = lb.id
         WHERE ($1::int[] IS NULL OR ls.region_id = ANY($1)) AND ${dateFilter('ls.transaction_date')}
         GROUP BY 1
         UNION ALL
         SELECT lb.currency_id,
           -SUM(la.purchase_cost + COALESCE((SELECT SUM(sh.share) FROM (${LIVESTOCK_ANIMAL_SHARES_SQL}) sh WHERE sh.animal_id = la.id), 0)) AS value
         FROM livestock_animals la
         JOIN livestock_batches lb ON lb.id = la.livestock_batch_id
         WHERE la.died_at IS NOT NULL AND ($1::int[] IS NULL OR lb.region_id = ANY($1)) AND ${dateFilter('la.died_at')}
         GROUP BY 1
         ) livestock GROUP BY 1`,
        dateParams
      ),
      // Yuk tashish (Reys): sof foyda = reys kirimi - unga faktura raqami
      // orqali bog'langan Reys rasxodlari yig'indisi. livestockRows bilan bir
      // xil mantiq - davr filtri reysning (kirimning) sanasi bo'yicha, rasxod
      // sanasi bo'yicha emas.
      pool.query(
        `SELECT cr.currency_id,
           SUM(cgt.amount - COALESCE(exp.total, 0)) AS value
         FROM cargo_trips cgt
         JOIN cash_registers cr ON cr.id = cgt.cash_register_id
         LEFT JOIN (SELECT cargo_trip_id, SUM(amount) AS total FROM cargo_trip_expenses GROUP BY 1) exp
           ON exp.cargo_trip_id = cgt.id
         WHERE ($1::int[] IS NULL OR cgt.region_id = ANY($1)) AND ${dateFilter('cgt.transaction_date')}
         GROUP BY 1`,
        dateParams
      ),
      pool.query(
        `SELECT COALESCE(ct.currency_id, cr.currency_id) AS currency_id, SUM(ct.amount) AS value
         FROM cash_transactions ct
         JOIN cash_registers cr ON cr.id = ct.cash_register_id
         WHERE ct.doc_type = 'kirim'
           AND ct.counterparty_id IS NULL
           AND ct.income_category IS DISTINCT FROM 'kapital'
           AND NOT EXISTS (SELECT 1 FROM cash_conversions cc WHERE cc.to_transaction_id = ct.id)
           AND NOT EXISTS (SELECT 1 FROM region_transfers rt WHERE rt.to_transaction_id = ct.id)
           AND NOT EXISTS (SELECT 1 FROM cargo_trips cgt WHERE cgt.cash_transaction_id = ct.id)
           AND ($1::int[] IS NULL OR ct.region_id = ANY($1)) AND ${dateFilter('ct.transaction_date')}
         GROUP BY 1`,
        dateParams
      ),
      pool.query(
        `SELECT COALESCE(ct.currency_id, cr.currency_id) AS currency_id, SUM(ct.amount) AS value
         FROM cash_transactions ct
         JOIN cash_registers cr ON cr.id = ct.cash_register_id
         WHERE ct.doc_type = 'chiqim'
           AND ct.counterparty_id IS NULL
           AND NOT EXISTS (SELECT 1 FROM cash_conversions cc WHERE cc.from_transaction_id = ct.id)
           AND NOT EXISTS (SELECT 1 FROM region_transfers rt WHERE rt.from_transaction_id = ct.id)
           AND NOT EXISTS (SELECT 1 FROM livestock_expenses le WHERE le.cash_transaction_id = ct.id)
           AND NOT EXISTS (SELECT 1 FROM cargo_trip_expenses cte WHERE cte.cash_transaction_id = ct.id)
           AND ($1::int[] IS NULL OR ct.region_id = ANY($1)) AND ${dateFilter('ct.transaction_date')}
         GROUP BY 1`,
        dateParams
      ),
      // asOfDate - har bir "Boshlang'ich qoldiq" hujjati o'zining
      // transaction_date'iga ega (keyinroq ham kiritilishi mumkin, masalan
      // yangi kontragentning ochilish qarzi sentyabrda kiritilsa). Bu filtr
      // bo'lmasa, Balans hisobotini O'TGAN bir sanaga ("asOfDate") qarab
      // ko'rsa ham, "Ochilish qoldig'i" baribir ENG OXIRGI (hozirgi) holatni
      // ko'rsatardi - boshqa barcha qatorlar (savdo, xarajat va h.k.) o'sha
      // o'tgan sanagacha cheklangani uchun, bu nomuvofiqlik "Balans farqi"ni
      // aynan o'tmishdagi sanalarda soxta chiqarib qo'yardi (2026-10-20 da
      // topildi). sinceDate QO'LLANILMAYDI - bu oqim emas, bir martalik
      // boshlang'ich moslashtirish, har doim BOSHIDAN hisoblanadi.
      pool.query(
        `SELECT currency_id, SUM(value) AS value FROM (
           SELECT cr.currency_id, cob.amount AS value
           FROM cash_opening_balances cob
           JOIN cash_registers cr ON cr.id = cob.cash_register_id
           WHERE ($1::int[] IS NULL OR cob.region_id = ANY($1))
             AND ($4::int IS NULL OR cr.company_id = $4)
             AND cob.transaction_date <= COALESCE($5::date, CURRENT_DATE)
           UNION ALL
           SELECT cr.currency_id, cr.opening_balance AS value
           FROM cash_registers cr
           WHERE $3::boolean AND ($4::int IS NULL OR cr.company_id = $4)
           UNION ALL
           SELECT $2::int AS currency_id, faob.amount AS value
           FROM fixed_asset_opening_balances faob
           WHERE ($1::int[] IS NULL OR faob.region_id = ANY($1))
             AND faob.transaction_date <= COALESCE($5::date, CURRENT_DATE)
           UNION ALL
           SELECT cd.currency_id, CASE WHEN cd.direction = 'they_owe_us' THEN cd.amount ELSE -cd.amount END AS value
           FROM counterparty_debts cd
           WHERE ($1::int[] IS NULL OR cd.region_id = ANY($1))
             AND cd.transaction_date <= COALESCE($5::date, CURRENT_DATE)
             AND NOT EXISTS (SELECT 1 FROM profit_distribution_items pdi WHERE pdi.counterparty_debt_id = cd.id)
             AND NOT EXISTS (SELECT 1 FROM investor_offsets io WHERE io.counterparty_debt_id = cd.id)
           UNION ALL
           SELECT iob.currency_id, -iob.amount AS value
           FROM investor_opening_balances iob
           WHERE ($1::int[] IS NULL OR iob.region_id = ANY($1))
             AND iob.transaction_date <= COALESCE($5::date, CURRENT_DATE)
         ) t
         WHERE currency_id IS NOT NULL
         GROUP BY 1`,
        [allowedRegionIds, usdCurrencyId, includeOpeningBalance, companyId, asOfDate]
      ),
      pool.query(
        `SELECT pd.currency_id, SUM(pd.profit_amount) AS profit
         FROM profit_distributions pd
         WHERE ($1::int[] IS NULL OR pd.region_id = ANY($1)) AND ${dateFilter('pd.transaction_date')}
         GROUP BY 1`,
        dateParams
      ),
      // "Naqd pul almashtirish" hujjatlari (bir valyutadan ikkinchisiga) -
      // xom summalari (from_amount/to_amount) o'zi joriy kursdan farqli
      // bo'lishi mumkin (haqiqiy almashtirish shoxobchasi kursi). Bu farq -
      // haqiqiy realized FX foyda/zarar, lekin quyida chiqim/kirim
      // so'rovlarida bunday hujjatlar ataylab chiqarib tashlanadi (register-
      // to-register o'tkazma soxta "foyda" bo'lib ko'rinmasin deb) - shu
      // sabab bu FX farqi hech qayerda hisoblanmay, Aktiv=Passiv tengligi
      // buzilib qolardi. Xom qatorlar shu yerda olinadi, haqiqiy gain esa
      // pastda convertCurrencyAmount() bilan (joriy kursga solishtirib)
      // hisoblanadi.
      pool.query(
        `SELECT crf.currency_id AS from_currency_id, crt.currency_id AS to_currency_id,
           cc.from_amount, cc.to_amount, cc.transaction_date
         FROM cash_conversions cc
         JOIN cash_registers crf ON crf.id = cc.from_cash_register_id
         JOIN cash_registers crt ON crt.id = cc.to_cash_register_id
         WHERE crf.currency_id != crt.currency_id
           AND ($1::int[] IS NULL OR cc.region_id = ANY($1)) AND ${dateFilter('cc.transaction_date')}`,
        dateParams
      ),
    ]);

  // Har bir kesishuvchi konvertatsiya uchun: "to_amount" joriy kursda qancha
  // bo'lishi kerak edi (from_amount'ni to_currency'ga o'girib) va haqiqatda
  // qancha berilgan - farqi shu konvertatsiyaning realized FX foyda/zarari,
  // "to_currency" hisobiga yoziladi (joriy kurs topilmasa - hisobga
  // olinmaydi, chunki solishtiradigan narsa yo'q).
  const fxGainByCurrency = new Map();
  await Promise.all(
    conversionRows.rows.map(async (row) => {
      const expected = await convertCurrencyAmount(
        Number(row.from_amount),
        row.from_currency_id,
        row.to_currency_id,
        row.transaction_date,
        companyId
      );
      if (expected == null) return;
      const gain = Number(row.to_amount) - expected;
      const key = Number(row.to_currency_id);
      fxGainByCurrency.set(key, (fxGainByCurrency.get(key) || 0) + gain);
    })
  );

  // Asosiy vositalarning ANIQ BIR SANAGA nisbatan to'plangan eskirishi.
  // Davr bo'yicha eskirish = accumulated(asOfDate) - accumulated(sinceDate) -
  // shu orqali "sinceDate...asOfDate" oralig'ida QANCHA eskirgani topiladi.
  // refDate berilmasa (null) - COALESCE bilan CURRENT_DATE olinadi (eski,
  // sana filtrisiz chaqiruvlar uchun - Balans hisoboti doim "hozirgi holat").
  // Avtomatik (to'g'ri chiziqli) formula 2026-10-20 da foydalanuvchi so'rovi
  // bilan O'CHIRILDI ("Amortizatsiyani men uzim hisoblay qulda, avtomatikasi
  // qayerda hisoblangani menga ko'rinmadi"). Endi FAQAT qo'lda kiritilgan
  // "Amortizatsiya" hujjatlari hisobga olinadi.
  async function accumulatedDepreciationAsOf(refDate) {
    const manualResult = await pool.query(
      `SELECT currency_id, SUM(amount) AS value
       FROM fixed_asset_depreciations
       WHERE ($1::int[] IS NULL OR region_id = ANY($1)) AND transaction_date <= COALESCE($2::date, CURRENT_DATE)
       GROUP BY 1`,
      [allowedRegionIds, refDate]
    );
    return new Map(manualResult.rows.map((r) => [Number(r.currency_id), Number(r.value) || 0]));
  }
  // sinceDate berilmaganda "boshidan" degani - undan oldin hech narsa
  // eskirmagan (0), shuning uchun so'rov umuman yuborilmaydi.
  const [depreciationEndMap, depreciationStartMap] = await Promise.all([
    accumulatedDepreciationAsOf(asOfDate),
    sinceDate ? accumulatedDepreciationAsOf(sinceDate) : Promise.resolve(new Map()),
  ]);
  const depreciationCurrencyIds = new Set([...depreciationEndMap.keys(), ...depreciationStartMap.keys()]);
  const depreciationRows = {
    rows: [...depreciationCurrencyIds].map((currency_id) => ({
      currency_id,
      value: (depreciationEndMap.get(currency_id) || 0) - (depreciationStartMap.get(currency_id) || 0),
    })),
  };

  const byCurrency = new Map();
  const entry = (currencyId) => {
    const id = Number(currencyId);
    if (!byCurrency.has(id)) {
      byCurrency.set(id, {
        currency_id: id,
        opening: 0,
        salesProfit: 0,
        livestockProfit: 0,
        cargoProfit: 0,
        otherIncome: 0,
        expenses: 0,
        depreciation: 0,
        fxGain: 0,
        distributedProfit: 0,
      });
    }
    return byCurrency.get(id);
  };
  const apply = (rows, key) => {
    rows.forEach((row) => {
      if (row.currency_id == null) return;
      entry(row.currency_id)[key] = Number(row.value) || 0;
    });
  };
  apply(salesRows.rows, 'salesProfit');
  apply(livestockRows.rows, 'livestockProfit');
  apply(cargoRows.rows, 'cargoProfit');
  apply(incomeRows.rows, 'otherIncome');
  apply(expenseRows.rows, 'expenses');
  apply(depreciationRows.rows, 'depreciation');
  apply(openingRows.rows, 'opening');
  fxGainByCurrency.forEach((value, currencyId) => {
    entry(currencyId).fxGain = value;
  });
  distributedRows.rows.forEach((row) => {
    if (row.currency_id == null) return;
    entry(row.currency_id).distributedProfit = Number(row.profit) || 0;
  });

  return [...byCurrency.values()].map((e) => ({
    ...e,
    // Faoliyatning sof natijasi (hali taqsimlanmagani emas - jami).
    netProfit: e.salesProfit + e.livestockProfit + e.cargoProfit + e.otherIncome + e.fxGain - e.expenses - e.depreciation,
  }));
}

// ---------- Hujjatlar: Foyda taqsimoti (Kapital kirim va Taqsimlanmagan
// foydani ALOHIDA-ALOHIDA investorlarga chiqarish) ----------

function validateProfitDistributionPayload(body) {
  const { regionId, currencyId, items, transactionDate } = body || {};
  if (!regionId) return 'Hudud tanlanishi shart.';
  if (!currencyId) return 'Valyuta tanlanishi shart.';
  if (!transactionDate) return 'Sana kiritilishi shart.';
  if (!Array.isArray(items) || items.length === 0) return 'Kamida bitta investor qatori kerak.';
  for (const item of items) {
    if (!item || !item.investorId) return 'Har bir qatorda investor tanlanishi shart.';
    if (!Number.isFinite(Number(item.profitAmount))) return 'Summa noto‘g‘ri kiritildi.';
  }
  const investorIds = items.map((item) => Number(item.investorId));
  if (new Set(investorIds).size !== investorIds.length) return 'Bitta investor ikki marta kiritilgan.';
  const total = items.reduce((sum, item) => sum + Number(item.profitAmount), 0);
  if (total === 0) return 'Foyda yoki zarar summasi kiritilishi shart.';
  return null;
}

app.get('/api/profit-distributions', requireAuth, async (req, res) => {
  const scope = regionScopeSql(req, 'pd.region_id', 1);
  const result = await pool.query(
    `
    SELECT pd.id, pd.transaction_date, pd.region_id, r.name AS region_name, pd.currency_id, cur.name AS currency_name,
      pd.profit_amount, pd.note, pd.invoice_number,
      COALESCE(items.names, '') AS investor_names, COALESCE(items.investor_count, 0) AS investor_count
    FROM profit_distributions pd
    JOIN currencies cur ON cur.id = pd.currency_id
    LEFT JOIN regions r ON r.id = pd.region_id
    LEFT JOIN (
      SELECT pdi.profit_distribution_id, STRING_AGG(i.name, ', ' ORDER BY i.name) AS names, COUNT(*) AS investor_count
      FROM profit_distribution_items pdi
      JOIN investors i ON i.id = pdi.investor_id
      GROUP BY pdi.profit_distribution_id
    ) items ON items.profit_distribution_id = pd.id
    WHERE ${scope.sql}
    ORDER BY pd.id DESC
  `,
    scope.params
  );
  res.json(result.rows);
});

// Hali investorlarga chiqarilmagan sof foyda/zarar (manfiy bo'lishi mumkin -
// o'sha holda bu ZARAR va investor kompaniyaga qarzdor bo'ladi). Kapital bu
// yerda YO'Q - u endi Kapital kirim vaqtida to'g'ridan-to'g'ri investorga
// bog'lanadi, "keyin taqsimlash" kerak emas.
//
// regionId + asOfDate berilsa (Foyda taqsimoti formasidagi "Yuklash" tugmasi
// orqali) - hisoblash FAQAT shu Hudud uchun va FAQAT shu Hududning oxirgi
// Foyda taqsimoti hujjatidan (bo'lmasa - boshidan) tanlangan sanagacha bo'lgan
// davr uchun amalga oshiriladi. Shuning uchun bu holatda distributedProfit
// AYIRILMAYDI - xom hisoblashning o'zi allaqachon oldingi taqsimotlardan
// keyingi davrga cheklangan (ikki marta ayirib bo'lmaydi).
// Ikkalasi ham berilmasa - eski xatti-harakat: butun ruxsat etilgan qamrov,
// boshidan buyon, Balansdagi "Ustav" qatori bilan bir xil (computeEquityComponents),
// shuning uchun hujjat va hisobot hech qachon zid raqam ko'rsatmaydi.
app.get('/api/profit-distributions/pending', requireAuth, async (req, res) => {
  const regionId = req.query.regionId ? Number(req.query.regionId) : null;
  const asOfDate = req.query.asOfDate || null;

  if (regionId && !regionIdInScope(req, regionId)) {
    res.status(403).json({ error: 'Bu Hudud sizning kompaniyangizga tegishli emas.' });
    return;
  }

  const currencyRows = await pool.query('SELECT id, name FROM currencies');
  const baseCurrency = await getBaseCurrency(reportCurrencyCompanyId(req), currencyRows.rows);
  const nameById = new Map(currencyRows.rows.map((c) => [c.id, c.name]));

  let components;
  let sinceDateByCurrency = new Map();
  if (regionId) {
    // Har bir valyutaning OXIRGI taqsimoti sanasi ALOHIDA olinadi - aks holda
    // bitta valyutada (masalan USD) qilingan taqsimot ikkinchi valyutaning
    // (masalan UZS) hali taqsimlanmagan ESKI foydasini "sinceDate" bilan
    // butunlay yashirib qo'yardi (ikkisi bitta umumiy sinceDate'ni ishlatgani
    // uchun - shu valyutalararo xato taqsimotning asosiy sababi edi).
    const lastDistRows = await pool.query(
      'SELECT currency_id, MAX(transaction_date) AS last_date FROM profit_distributions WHERE region_id = $1 GROUP BY currency_id',
      [regionId]
    );
    sinceDateByCurrency = new Map(lastDistRows.rows.map((r) => [Number(r.currency_id), r.last_date]));

    // Bir xil sinceDate'ga ega valyutalar bitta so'rovda hisoblanadi (odatda
    // 1-2 guruh, valyutalar sonidan qat'i nazar), so'ngra har bir guruhdan
    // FAQAT o'ziga tegishli valyuta(lar) natijasi olinadi.
    const groups = new Map();
    currencyRows.rows.forEach((c) => {
      const since = sinceDateByCurrency.get(c.id) || null;
      const key = since ? new Date(since).toISOString() : '';
      if (!groups.has(key)) groups.set(key, { sinceDate: since, currencyIds: new Set() });
      groups.get(key).currencyIds.add(c.id);
    });

    const componentsByCurrency = new Map();
    for (const { sinceDate, currencyIds } of groups.values()) {
      const groupComponents = await computeEquityComponents({
        allowedRegionIds: [regionId],
        usdCurrencyId: baseCurrency ? baseCurrency.id : null,
        companyId: req.companyId,
        sinceDate,
        asOfDate,
      });
      groupComponents.forEach((e) => {
        if (currencyIds.has(e.currency_id)) componentsByCurrency.set(e.currency_id, e);
      });
    }
    components = [...componentsByCurrency.values()];
  } else {
    components = await computeEquityComponents({
      allowedRegionIds: req.allowedRegionIds,
      usdCurrencyId: baseCurrency ? baseCurrency.id : null,
      companyId: req.companyId,
    });
  }

  const result = components
    .map((e) => ({
      currency_id: e.currency_id,
      currency_name: nameById.get(e.currency_id) || '',
      profitPending: regionId ? e.netProfit : e.netProfit - e.distributedProfit,
      // Foyda qanday chiqqanini formada ko'rsatish uchun (savdo bo'lmasa ham
      // xarajat borligini foydalanuvchi darrov ko'rsin).
      salesProfit: e.salesProfit,
      livestockProfit: e.livestockProfit,
      cargoProfit: e.cargoProfit,
      otherIncome: e.otherIncome,
      fxGain: e.fxGain,
      expenses: e.expenses,
      depreciation: e.depreciation,
      // Klient "Yuklash" tugmasi bosilgach shu davr qaysi sanadan boshlanganini
      // ko'rsatishi uchun (masalan "01.03 dan 31.03 gacha") - har bir
      // valyutaning O'ZINING oxirgi taqsimoti sanasi, boshqa valyutaning emas.
      sinceDate: regionId ? sinceDateByCurrency.get(e.currency_id) || null : null,
    }))
    .filter((e) => e.profitPending !== 0);
  res.json(result);
});

// Bitta hujjatning investor qatorlari (tahrirlash uchun).
app.get('/api/profit-distributions/:id/items', requireAuth, async (req, res) => {
  if (!(await recordRegionInScope(req, 'profit_distributions', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  const result = await pool.query(
    `SELECT pdi.id, pdi.investor_id, i.name AS investor_name, pdi.share_percent, pdi.profit_amount
     FROM profit_distribution_items pdi
     JOIN investors i ON i.id = pdi.investor_id
     WHERE pdi.profit_distribution_id = $1
     ORDER BY pdi.id`,
    [req.params.id]
  );
  res.json(result.rows);
});

// Har bir investor qatoriga bitta counterparty_debts yozuvi to'g'ri keladi -
// investorning foyda ulushi bo'yicha qarz balansi shu orqali yangilanadi
// (keyinchalik mavjud "Investor to'lovi" hujjati bilan naqd olinadi). Kapital
// bu yerga KIRMAYDI - u Kapital kirim vaqtida to'g'ridan-to'g'ri investorga
// bog'langan, qulflangan (qarz emas).
async function insertProfitDistributionItems(client, distributionId, body) {
  for (const item of body.items) {
    const profitAmount = Number(item.profitAmount) || 0;
    let debtId = null;
    if (profitAmount !== 0) {
      const debtInvoiceNumber = await getNextCounterpartyDebtInvoiceNumber();
      const debtResult = await client.query(
        `INSERT INTO counterparty_debts (counterparty_type, counterparty_id, currency_id, direction, amount, note, region_id, invoice_number, transaction_date)
         VALUES ('investor', $1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
        [
          item.investorId,
          body.currencyId,
          profitAmount > 0 ? 'we_owe_them' : 'they_owe_us',
          Math.abs(profitAmount),
          body.note ? `Foyda taqsimoti: ${body.note}` : 'Foyda taqsimoti',
          body.regionId,
          debtInvoiceNumber,
          body.transactionDate,
        ]
      );
      debtId = debtResult.rows[0].id;
    }
    await client.query(
      `INSERT INTO profit_distribution_items (profit_distribution_id, investor_id, share_percent, profit_amount, counterparty_debt_id)
       VALUES ($1, $2, $3, $4, $5)`,
      [distributionId, item.investorId, Number(item.sharePercent) || 0, profitAmount, debtId]
    );
  }
}

// Qatorlar va ularga bog'langan qarz yozuvlarini birga o'chiradi (tahrirlashda
// ham, hujjat o'chirilganda ham ishlatiladi) - qarzlar osilib qolmasligi uchun.
async function deleteProfitDistributionItems(client, distributionId) {
  const existing = await client.query(
    'SELECT counterparty_debt_id FROM profit_distribution_items WHERE profit_distribution_id = $1',
    [distributionId]
  );
  await client.query('DELETE FROM profit_distribution_items WHERE profit_distribution_id = $1', [distributionId]);
  for (const row of existing.rows) {
    if (row.counterparty_debt_id) {
      await client.query('DELETE FROM counterparty_debts WHERE id = $1', [row.counterparty_debt_id]);
    }
  }
}

function profitDistributionTotals(items) {
  return items.reduce((sum, item) => sum + (Number(item.profitAmount) || 0), 0);
}

app.post('/api/profit-distributions', requireAuth, requireDocPermission('create'), async (req, res) => {
  const body = req.body || {};
  const validationError = validateProfitDistributionPayload(body);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  if (!regionIdInScope(req, body.regionId)) {
    res.status(403).json({ error: 'Bu Hudud sizning kompaniyangizga tegishli emas.' });
    return;
  }
  if (!(await idsBelongToCompany(req, 'investors', body.items.map((item) => item.investorId)))) {
    res.status(403).json({ error: 'Bu investor sizning kompaniyangizga tegishli emas.' });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const invoiceNumber = isValidInvoiceNumber(body.invoiceNumber)
      ? body.invoiceNumber
      : await getNextProfitDistributionInvoiceNumber();
    const totalProfit = profitDistributionTotals(body.items);
    const result = await client.query(
      `INSERT INTO profit_distributions (transaction_date, region_id, currency_id, profit_amount, note, invoice_number)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [body.transactionDate, body.regionId, body.currencyId, totalProfit, body.note || null, invoiceNumber]
    );
    await insertProfitDistributionItems(client, result.rows[0].id, body);
    await client.query('COMMIT');
    res.status(201).json({ id: result.rows[0].id });
  } catch (error) {
    await client.query('ROLLBACK');
    handleDbError(res, error);
  } finally {
    client.release();
  }
});

app.put('/api/profit-distributions/:id', requireAuth, requireDocPermission('edit'), async (req, res) => {
  const body = req.body || {};
  const validationError = validateProfitDistributionPayload(body);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  if (!(await recordRegionInScope(req, 'profit_distributions', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  if (!regionIdInScope(req, body.regionId)) {
    res.status(403).json({ error: 'Bu Hudud sizning kompaniyangizga tegishli emas.' });
    return;
  }
  if (!(await idsBelongToCompany(req, 'investors', body.items.map((item) => item.investorId)))) {
    res.status(403).json({ error: 'Bu investor sizning kompaniyangizga tegishli emas.' });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Qatorlar to'liq almashtiriladi (qaysi investor qo'shildi/olib tashlandi
    // degan farqni kuzatishdan ko'ra sodda va xatoga kamroq yo'l qo'yadi).
    await deleteProfitDistributionItems(client, req.params.id);
    const totalProfit = profitDistributionTotals(body.items);
    await client.query(
      `UPDATE profit_distributions
       SET transaction_date = $1, region_id = $2, currency_id = $3, profit_amount = $4, note = $5
       WHERE id = $6`,
      [body.transactionDate, body.regionId, body.currencyId, totalProfit, body.note || null, req.params.id]
    );
    await insertProfitDistributionItems(client, Number(req.params.id), body);
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (error) {
    await client.query('ROLLBACK');
    handleDbError(res, error);
  } finally {
    client.release();
  }
});

app.delete('/api/profit-distributions/:id', requireAuth, requireDocPermission('delete'), async (req, res) => {
  if (!(await recordRegionInScope(req, 'profit_distributions', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await deleteProfitDistributionItems(client, req.params.id);
    await client.query('DELETE FROM profit_distributions WHERE id = $1', [req.params.id]);
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (error) {
    await client.query('ROLLBACK');
    handleDbError(res, error);
  } finally {
    client.release();
  }
});

// ---------- Hujjatlar: Investor o'zaro hisobi (kapital <-> qarz) ----------
//
// Investorning KAPITALI va unga bo'lgan QARZIMIZ bir-birini yeydigan yagona
// hujjat - naqd pul umuman harakat qilmaydi, shuning uchun kassa yozuvi ham
// yo'q. To'liq izoh schema.sql'dagi investor_offsets jadvalida.
//
// Summa ISHORALI va uning ma'nosi - KAPITAL deltasi:
//   amount > 0  qarzimiz kapitalga o'tadi (kapital ortadi, qarzimiz kamayadi);
//   amount < 0  kapitaldan qarz yopiladi (kapital kamayadi, investorning
//               bizga qarzi kamayadi).
function validateInvestorOffsetPayload(body) {
  const { regionId, investorId, currencyId, amount, transactionDate } = body || {};
  if (!regionId) return 'Hudud tanlanishi shart.';
  if (!investorId) return 'Investor tanlanishi shart.';
  if (!currencyId) return 'Valyuta tanlanishi shart.';
  if (!transactionDate) return 'Sana kiritilishi shart.';
  const value = Number(amount);
  if (!Number.isFinite(value) || value === 0) return 'Summa noto‘g‘ri kiritildi.';
  return null;
}

// Hujjatning qarz oyog'i uchun qiymatlar. Kapital qancha OSHSA, investorga
// qarzimiz shuncha KAMAYISHI kerak - shuning uchun yo'nalish summaning
// ishorasidan kelib chiqadi va u kapital deltasiga har doim teskari.
function investorOffsetDebtFields(body) {
  const amount = Number(body.amount);
  return {
    direction: amount > 0 ? 'they_owe_us' : 'we_owe_them',
    amount: Math.abs(amount),
    note: body.note ? `Investor o‘zaro hisobi: ${body.note}` : 'Investor o‘zaro hisobi',
  };
}

async function checkInvestorOffsetAccess(req, body) {
  if (!regionIdInScope(req, body.regionId)) {
    return { status: 403, error: 'Bu Hudud sizning kompaniyangizga tegishli emas.' };
  }
  if (!(await idsBelongToCompany(req, 'investors', [body.investorId]))) {
    return { status: 403, error: 'Bu Investor sizning kompaniyangizga tegishli emas.' };
  }
  return null;
}

app.get('/api/investor-offsets', requireAuth, async (req, res) => {
  const scope = regionScopeSql(req, 'io.region_id', 1);
  const result = await pool.query(
    `
    SELECT io.id, io.invoice_number, io.transaction_date, io.amount, io.note,
      io.region_id, r.name AS region_name, b.company_id,
      io.investor_id, i.name AS investor_name,
      io.currency_id, cur.name AS currency_name
    FROM investor_offsets io
    JOIN investors i ON i.id = io.investor_id
    JOIN currencies cur ON cur.id = io.currency_id
    JOIN regions r ON r.id = io.region_id
    LEFT JOIN branches b ON b.id = r.branch_id
    WHERE ${scope.sql}
    ORDER BY io.id DESC
  `,
    scope.params
  );
  res.json(result.rows);
});

app.post('/api/investor-offsets', requireAuth, requireDocPermission('create'), async (req, res) => {
  const body = req.body || {};
  const validationError = validateInvestorOffsetPayload(body);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  const accessError = await checkInvestorOffsetAccess(req, body);
  if (accessError) {
    res.status(accessError.status).json({ error: accessError.error });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const debt = investorOffsetDebtFields(body);
    const debtResult = await client.query(
      `INSERT INTO counterparty_debts (counterparty_type, counterparty_id, currency_id, direction, amount, note, region_id, invoice_number, transaction_date)
       VALUES ('investor', $1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [
        body.investorId,
        body.currencyId,
        debt.direction,
        debt.amount,
        debt.note,
        body.regionId,
        await getNextCounterpartyDebtInvoiceNumber(),
        body.transactionDate,
      ]
    );
    const invoiceNumber = isValidInvoiceNumber(body.invoiceNumber) ? body.invoiceNumber : await getNextInvestorOffsetInvoiceNumber();
    const result = await client.query(
      `INSERT INTO investor_offsets
        (invoice_number, transaction_date, region_id, investor_id, currency_id, amount, counterparty_debt_id, note)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
      [
        invoiceNumber,
        body.transactionDate,
        body.regionId,
        body.investorId,
        body.currencyId,
        Number(body.amount),
        debtResult.rows[0].id,
        body.note || null,
      ]
    );
    await client.query('COMMIT');
    res.status(201).json({ id: result.rows[0].id, invoiceNumber });
  } catch (error) {
    await client.query('ROLLBACK');
    handleDbError(res, error);
  } finally {
    client.release();
  }
});

app.put('/api/investor-offsets/:id', requireAuth, requireDocPermission('edit'), async (req, res) => {
  const body = req.body || {};
  const validationError = validateInvestorOffsetPayload(body);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  if (!(await recordRegionInScope(req, 'investor_offsets', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  const accessError = await checkInvestorOffsetAccess(req, body);
  if (accessError) {
    res.status(accessError.status).json({ error: accessError.error });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query('SELECT counterparty_debt_id FROM investor_offsets WHERE id = $1', [req.params.id]);
    if (!existing.rows.length) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'Topilmadi.' });
      return;
    }
    // Bog'langan qarz yozuvi qayta yozilmaydi, JOYIDA yangilanadi - shunda
    // uning "Faktura raqami" o'zgarmasdan qoladi (Kontragent qarzi
    // ro'yxatida allaqachon shu raqam bilan ko'rinib turgan bo'lishi mumkin).
    const debt = investorOffsetDebtFields(body);
    let debtId = existing.rows[0].counterparty_debt_id;
    if (debtId) {
      await client.query(
        `UPDATE counterparty_debts SET
          counterparty_id = $1, currency_id = $2, direction = $3, amount = $4, note = $5, region_id = $6, transaction_date = $7
         WHERE id = $8`,
        [body.investorId, body.currencyId, debt.direction, debt.amount, debt.note, body.regionId, body.transactionDate, debtId]
      );
    } else {
      const debtResult = await client.query(
        `INSERT INTO counterparty_debts (counterparty_type, counterparty_id, currency_id, direction, amount, note, region_id, invoice_number, transaction_date)
         VALUES ('investor', $1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
        [
          body.investorId,
          body.currencyId,
          debt.direction,
          debt.amount,
          debt.note,
          body.regionId,
          await getNextCounterpartyDebtInvoiceNumber(),
          body.transactionDate,
        ]
      );
      debtId = debtResult.rows[0].id;
    }

    await client.query(
      `UPDATE investor_offsets SET
        transaction_date = $1, region_id = $2, investor_id = $3, currency_id = $4, amount = $5, counterparty_debt_id = $6, note = $7
       WHERE id = $8`,
      [
        body.transactionDate,
        body.regionId,
        body.investorId,
        body.currencyId,
        Number(body.amount),
        debtId,
        body.note || null,
        req.params.id,
      ]
    );
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (error) {
    await client.query('ROLLBACK');
    handleDbError(res, error);
  } finally {
    client.release();
  }
});

app.delete('/api/investor-offsets/:id', requireAuth, requireDocPermission('delete'), async (req, res) => {
  if (!(await recordRegionInScope(req, 'investor_offsets', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query('SELECT counterparty_debt_id FROM investor_offsets WHERE id = $1', [req.params.id]);
    await client.query('DELETE FROM investor_offsets WHERE id = $1', [req.params.id]);
    // Qarz oyog'i hujjat bilan birga o'chadi - aks holda investorning qarz
    // balansida egasi yo'q yozuv osilib qolardi.
    if (existing.rows[0]?.counterparty_debt_id) {
      await client.query('DELETE FROM counterparty_debts WHERE id = $1', [existing.rows[0].counterparty_debt_id]);
    }
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (error) {
    await client.query('ROLLBACK');
    handleDbError(res, error);
  } finally {
    client.release();
  }
});

// Boshlang'ich qoldiq (opening cash balance) hujjatlari: bitta Kassaning
// boshlang'ich qoldig'i qaysi Hududlardan kelib qo'shilganini yozib boradi.
// Bu faqat "Hudud bo'yicha kassa oqimi" hisobotini boyitadi - Kassaning o'z
// opening_balance ustuni yoki current_balance hisob-kitobiga ta'sir qilmaydi.
function validateOpeningBalancePayload(body) {
  const { cashRegisterId, regionId, amount, transactionDate } = body || {};
  if (!cashRegisterId) return 'Kassa tanlanishi shart.';
  if (!regionId) return 'Hudud tanlanishi shart.';
  if (!amount || Number(amount) <= 0) return 'Summa noto‘g‘ri kiritildi.';
  if (!transactionDate) return 'Sana kiritilishi shart.';
  return null;
}

app.get('/api/cash-opening-balances', requireAuth, async (req, res) => {
  const scope = regionScopeSql(req, 'cob.region_id', 1);
  const result = await pool.query(
    `
    SELECT cob.id, cob.cash_register_id, cr.name AS cash_register_name, cur.name AS currency_name,
      cob.region_id, r.name AS region_name, cobb.company_id, cob.amount, cob.note, cob.invoice_number, cob.transaction_date
    FROM cash_opening_balances cob
    JOIN cash_registers cr ON cr.id = cob.cash_register_id
    JOIN currencies cur ON cur.id = cr.currency_id
    JOIN regions r ON r.id = cob.region_id
    JOIN branches cobb ON cobb.id = r.branch_id
    WHERE ${scope.sql}
    ORDER BY cob.id DESC
  `,
    scope.params
  );
  res.json(result.rows);
});

app.post('/api/cash-opening-balances', requireAuth, requireDocPermission('create'), async (req, res) => {
  const body = req.body || {};
  const validationError = validateOpeningBalancePayload(body);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  if (!regionIdInScope(req, body.regionId)) {
    res.status(403).json({ error: 'Bu Hudud sizning kompaniyangizga tegishli emas.' });
    return;
  }
  if (!(await cashRegisterInScope(req, body.cashRegisterId))) {
    res.status(403).json({ error: 'Bu Kassa sizning kompaniyangizga tegishli emas.' });
    return;
  }
  try {
    const invoiceNumber = isValidInvoiceNumber(body.invoiceNumber) ? body.invoiceNumber : await getNextCashOpeningBalanceInvoiceNumber();
    const result = await pool.query(
      `INSERT INTO cash_opening_balances (cash_register_id, region_id, amount, note, invoice_number, transaction_date)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [body.cashRegisterId, body.regionId, body.amount, body.note || null, invoiceNumber, body.transactionDate]
    );
    res.status(201).json({ id: result.rows[0].id });
  } catch (error) {
    handleDbError(res, error);
  }
});

app.put('/api/cash-opening-balances/:id', requireAuth, requireDocPermission('edit'), async (req, res) => {
  const body = req.body || {};
  const validationError = validateOpeningBalancePayload(body);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  if (!(await recordRegionInScope(req, 'cash_opening_balances', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  if (!regionIdInScope(req, body.regionId)) {
    res.status(403).json({ error: 'Bu Hudud sizning kompaniyangizga tegishli emas.' });
    return;
  }
  if (!(await cashRegisterInScope(req, body.cashRegisterId))) {
    res.status(403).json({ error: 'Bu Kassa sizning kompaniyangizga tegishli emas.' });
    return;
  }
  try {
    await pool.query(
      `UPDATE cash_opening_balances SET cash_register_id = $1, region_id = $2, amount = $3, note = $4, transaction_date = $5 WHERE id = $6`,
      [body.cashRegisterId, body.regionId, body.amount, body.note || null, body.transactionDate, req.params.id]
    );
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, error);
  }
});

app.delete('/api/cash-opening-balances/:id', requireAuth, requireDocPermission('delete'), async (req, res) => {
  if (!(await recordRegionInScope(req, 'cash_opening_balances', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  try {
    await pool.query('DELETE FROM cash_opening_balances WHERE id = $1', [req.params.id]);
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, error);
  }
});

// ---------- Hujjatlar: Mahsulot kirimi (goods receipt from a supplier) ----------

function roundMoney(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

// roundMoney yaxlitlaydi 2 xonagacha (pul); miqdor ustunlari NUMERIC(14,3) -
// FIFO tsiklida miqdorni roundMoney bilan ishlatish 3-xonani buzadi, shuning
// uchun alohida roundQty kerak.
function roundQty(value) {
  return Math.round((Number(value) + Number.EPSILON) * 1000) / 1000;
}

// Berilgan kirim hujjatidan biror qatordan allaqachon sotuv bo'lganmi -
// bo'lsa, hujjatni tahrirlash/o'chirish taqiqlanadi (FIFO audit trailini
// buzmaslik uchun).
async function goodsReceiptHasSoldItems(goodsReceiptId) {
  const result = await pool.query(
    `SELECT 1 FROM goods_receipt_items WHERE goods_receipt_id = $1 AND remaining_quantity < quantity LIMIT 1`,
    [goodsReceiptId]
  );
  return result.rows.length > 0;
}

// FIFO: berilgan mahsulot+ombor bo'yicha eng eski partiyadan boshlab kerakli
// miqdorni "iste'mol qiladi", mos goods_receipt_items.remaining_quantity'ni
// kamaytiradi, qaysi partiyadan qancha va qanday tannarxda olinganini
// qaytaradi. `client` chaqiruvchi tranzaksiyaning client'i bo'lishi SHART
// (pool emas) - FOR UPDATE qulfi shu tranzaksiya davomida ushlab turiladi.
async function consumeFifoForSaleItem(client, { productId, warehouseId, quantity }) {
  const lotsResult = await client.query(
    `SELECT gri.id, gri.remaining_quantity, gri.purchase_price, gr.currency_id
     FROM goods_receipt_items gri
     JOIN goods_receipts gr ON gr.id = gri.goods_receipt_id
     WHERE gri.product_id = $1 AND gr.warehouse_id = $2 AND gri.remaining_quantity > 0
     ORDER BY gr.transaction_date ASC, gri.id ASC
     FOR UPDATE OF gri`,
    [productId, warehouseId]
  );

  let remainingNeeded = roundQty(quantity);
  const consumedLots = [];
  let totalCost = 0;

  for (const row of lotsResult.rows) {
    if (remainingNeeded <= 0) break;
    const take = roundQty(Math.min(Number(row.remaining_quantity), remainingNeeded));
    if (take <= 0) continue;
    const unitCost = Number(row.purchase_price);
    const lineCost = roundMoney(take * unitCost);

    await client.query('UPDATE goods_receipt_items SET remaining_quantity = remaining_quantity - $1 WHERE id = $2', [
      take,
      row.id,
    ]);

    consumedLots.push({ goodsReceiptItemId: row.id, quantityTaken: take, unitCost, lineCost, currencyId: row.currency_id });
    totalCost = roundMoney(totalCost + lineCost);
    remainingNeeded = roundQty(remainingNeeded - take);
  }

  if (remainingNeeded > 0) {
    const availableTotal = roundQty(lotsResult.rows.reduce((sum, row) => sum + Number(row.remaining_quantity), 0));
    const productResult = await client.query('SELECT name FROM products WHERE id = $1', [productId]);
    const productName = productResult.rows[0]?.name || `ID ${productId}`;
    const error = new Error(
      `"${productName}" mahsulotidan yetarli qoldiq yo'q: kerak ${quantity}, ombordagi qoldiq ${availableTotal}.`
    );
    error.insufficientStock = true;
    throw error;
  }

  return { lots: consumedLots, totalCost };
}

// Sotuv PUT/DELETE qilinishidan oldin, o'sha sotuv FIFO orqali "yegan" barcha
// partiyalarning remaining_quantity'sini orqaga qaytaradi. Keyin chaqiruvchi
// yo sotuvni butunlay o'chiradi (DELETE), yo yangi ma'lumotlar bilan FIFO'ni
// qaytadan ishga tushiradi (PUT) - eski/yangi item ro'yxatini solishtirib
// "diff" qilishga urinilmaydi, har doim "tiklab, qaytadan hisobla".
async function restoreStockForSale(client, saleId) {
  const result = await client.query(
    `SELECT sil.goods_receipt_item_id, sil.quantity_taken
     FROM sale_item_lots sil
     JOIN sale_items si ON si.id = sil.sale_item_id
     WHERE si.sale_id = $1`,
    [saleId]
  );
  for (const row of result.rows) {
    await client.query('UPDATE goods_receipt_items SET remaining_quantity = remaining_quantity + $1 WHERE id = $2', [
      row.quantity_taken,
      row.goods_receipt_item_id,
    ]);
  }
}

// restoreStockForSale bilan bir xil mantiq, lekin Partiyaga mahsulot xarajati
// (livestock_product_expenses) uchun - PUT/DELETE'dan oldin FIFO orqali
// "yeb qo'yilgan" ombor qoldig'i orqaga qaytariladi.
async function restoreStockForLivestockProductExpense(client, livestockProductExpenseId) {
  const result = await client.query(
    `SELECT goods_receipt_item_id, quantity_taken FROM livestock_product_expense_lots WHERE livestock_product_expense_id = $1`,
    [livestockProductExpenseId]
  );
  for (const row of result.rows) {
    await client.query('UPDATE goods_receipt_items SET remaining_quantity = remaining_quantity + $1 WHERE id = $2', [
      row.quantity_taken,
      row.goods_receipt_item_id,
    ]);
  }
}

function validateGoodsReceiptPayload(body) {
  const { transactionDate, branchId, regionId, warehouseId, supplierId, currencyId, exchangeRate, items } = body || {};
  if (!transactionDate) return 'Sana kiritilishi shart.';
  if (!branchId) return 'Filial tanlanishi shart.';
  if (!regionId) return 'Hudud tanlanishi shart.';
  if (!warehouseId) return 'Ombor tanlanishi shart.';
  if (!supplierId) return 'Ta‘minotchi tanlanishi shart.';
  if (!currencyId) return 'Valyuta tanlanishi shart.';
  // Kurs ixtiyoriy: yuborilmasa server "Kurs" ro'yxatidan shu sanaga eng
  // yaqinini o'zi topadi (resolveBaseRate). Yuborilgan bo'lsa - musbat bo'lishi
  // shart, aks holda kompaniya valyutasidagi narx nolga aylanib ketardi.
  if (exchangeRate !== undefined && exchangeRate !== null && exchangeRate !== '' && Number(exchangeRate) <= 0) {
    return 'Kurs noto‘g‘ri kiritildi.';
  }
  if (!Array.isArray(items) || items.length === 0) return 'Kamida bitta mahsulot qo‘shilishi kerak.';
  for (const item of items) {
    if (!item.productId) return 'Har bir qatorda mahsulot tanlanishi shart.';
    if (!item.quantity || Number(item.quantity) <= 0) return 'Soni noto‘g‘ri kiritildi.';
    if (item.purchasePrice == null || Number(item.purchasePrice) < 0) return 'Kirim narxi noto‘g‘ri kiritildi.';
    if (item.markupPercent == null || Number(item.markupPercent) < 0) return '% noto‘g‘ri kiritildi.';
  }
  return null;
}

// Sotish narxi = Kirim narxi + Kirim narxi * % / 100 (% - ustama foizi) -
// client yuborgan hisoblangan qiymatlarga ishonilmaydi, hammasi shu yerda
// qayta hisoblanadi.
// baseRate - "1 <hujjat valyutasi> = baseRate <kompaniya valyutasi>". Har bir
// narx/summa ikkala valyutada ham saqlanadi: hujjat valyutasidagisi
// foydalanuvchi kiritgani, kompaniya valyutasidagisi esa shu kurs bo'yicha bir
// marta hisoblanib MUZLATILADI (keyin kurs o'zgarsa ham tarixiy tannarx
// o'zgarmasligi kerak).
function computeGoodsReceiptItems(items, baseRate = 1) {
  const rate = Number(baseRate) > 0 ? Number(baseRate) : 1;
  return items.map((item) => {
    const quantity = Number(item.quantity);
    const purchasePrice = Number(item.purchasePrice);
    const markupPercent = Number(item.markupPercent);
    const purchaseAmount = roundMoney(quantity * purchasePrice);
    const salePrice = roundMoney(purchasePrice + (purchasePrice * markupPercent) / 100);
    const saleAmount = roundMoney(quantity * salePrice);
    return {
      productId: item.productId,
      quantity,
      purchasePrice,
      purchaseAmount,
      markupPercent,
      salePrice,
      saleAmount,
      purchasePriceBase: roundMoney(purchasePrice * rate),
      // Summa narxdan emas, o'z summasidan o'giriladi - aks holda yaxlitlash
      // xatosi soniga ko'paytirilib kattalashib ketardi.
      purchaseAmountBase: roundMoney(purchaseAmount * rate),
      salePriceBase: roundMoney(salePrice * rate),
      saleAmountBase: roundMoney(saleAmount * rate),
    };
  });
}

// Hujjat valyutasidan kompaniya valyutasiga o'tish kursi. Foydalanuvchi
// formada kurs kiritgan bo'lsa - o'shanisi (u yerda ham avtomatik
// to'ldiriladi, lekin qo'lda tuzatish mumkin). Aks holda "Kurs" ro'yxatidan
// shu sanaga eng yaqin (undan oldingi yoki teng) kurs olinadi; u ham bo'lmasa
// 1 qaytadi va valyutalar bir xil deb qaraladi.
async function resolveBaseRate(currencyId, baseCurrency, transactionDate, companyId, providedRate) {
  if (!baseCurrency || String(currencyId) === String(baseCurrency.id)) return 1;
  if (providedRate !== undefined && providedRate !== null && providedRate !== '' && Number(providedRate) > 0) {
    return Number(providedRate);
  }
  const rate = await convertCurrencyAmount(1, currencyId, baseCurrency.id, transactionDate, companyId);
  return rate === null ? 1 : rate;
}

app.get('/api/goods-receipts', requireAuth, async (req, res) => {
  const scope = regionScopeSql(req, 'gr.region_id', 1, { nullable: true });
  const params = [...scope.params, await getDefaultCompanyId()];
  const defaultCompanyParam = `$${params.length}`;
  const result = await pool.query(
    `
    SELECT gr.id, gr.invoice_number, gr.transaction_date, gr.note,
      gr.branch_id, br.name AS branch_name,
      gr.region_id, rg.name AS region_name,
      COALESCE(br.company_id, rgbr.company_id, ${defaultCompanyParam}) AS company_id,
      gr.warehouse_id, wh.name AS warehouse_name,
      gr.supplier_id, s.name AS supplier_name,
      gr.currency_id, c.name AS currency_name,
      gr.exchange_rate, gr.total_amount,
      gr.base_currency_id, bc.name AS base_currency_name, gr.total_amount_base,
      COALESCE(
        (SELECT json_agg(json_build_object(
            'id', gri.id, 'productId', gri.product_id, 'productName', p.name,
            'quantity', gri.quantity, 'purchasePrice', gri.purchase_price, 'purchaseAmount', gri.purchase_amount,
            'markupPercent', gri.markup_percent, 'salePrice', gri.sale_price, 'saleAmount', gri.sale_amount,
            'purchasePriceBase', gri.purchase_price_base, 'purchaseAmountBase', gri.purchase_amount_base,
            'salePriceBase', gri.sale_price_base, 'saleAmountBase', gri.sale_amount_base
          ) ORDER BY gri.id)
         FROM goods_receipt_items gri JOIN products p ON p.id = gri.product_id
         WHERE gri.goods_receipt_id = gr.id),
        '[]'::json
      ) AS items
    FROM goods_receipts gr
    LEFT JOIN branches br ON br.id = gr.branch_id
    LEFT JOIN regions rg ON rg.id = gr.region_id
    LEFT JOIN branches rgbr ON rgbr.id = rg.branch_id
    LEFT JOIN warehouses wh ON wh.id = gr.warehouse_id
    LEFT JOIN suppliers s ON s.id = gr.supplier_id
    LEFT JOIN currencies c ON c.id = gr.currency_id
    LEFT JOIN currencies bc ON bc.id = gr.base_currency_id
    WHERE ${scope.sql}
    ORDER BY gr.transaction_date DESC, gr.id DESC
  `,
    params
  );
  res.json(result.rows);
});

app.post('/api/goods-receipts', requireAuth, requireDocPermission('create'), async (req, res) => {
  const body = req.body || {};
  const validationError = validateGoodsReceiptPayload(body);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  if (!regionIdInScope(req, body.regionId)) {
    res.status(403).json({ error: 'Bu Hudud sizning kompaniyangizga tegishli emas.' });
    return;
  }
  if (!(await idsBelongToCompany(req, 'products', (body.items || []).map((i) => i.productId)))) {
    res.status(403).json({ error: 'Ro‘yxatdagi mahsulotlardan biri sizning kompaniyangizga tegishli emas.' });
    return;
  }

  const baseCurrency = await getBaseCurrency(reportCurrencyCompanyId(req));
  const baseRate = await resolveBaseRate(body.currencyId, baseCurrency, body.transactionDate, req.userCompanyId, body.exchangeRate);
  const computedItems = computeGoodsReceiptItems(body.items, baseRate);
  const totalAmount = roundMoney(computedItems.reduce((sum, item) => sum + item.purchaseAmount, 0));
  const totalAmountBase = roundMoney(computedItems.reduce((sum, item) => sum + item.purchaseAmountBase, 0));

  const client = await pool.connect();
  try {
    const invoiceNumber = isValidInvoiceNumber(body.invoiceNumber)
      ? body.invoiceNumber
      : await getNextGoodsReceiptInvoiceNumber();
    await client.query('BEGIN');
    const result = await client.query(
      `INSERT INTO goods_receipts
        (invoice_number, transaction_date, branch_id, region_id, warehouse_id, supplier_id, currency_id, exchange_rate,
         base_currency_id, total_amount, total_amount_base, note)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
      [
        invoiceNumber,
        body.transactionDate,
        body.branchId,
        body.regionId,
        body.warehouseId,
        body.supplierId,
        body.currencyId,
        baseRate,
        baseCurrency ? baseCurrency.id : null,
        totalAmount,
        totalAmountBase,
        body.note || null,
      ]
    );
    const goodsReceiptId = result.rows[0].id;

    for (const item of computedItems) {
      await client.query(
        `INSERT INTO goods_receipt_items
          (goods_receipt_id, product_id, quantity, purchase_price, purchase_amount, markup_percent, sale_price, sale_amount,
           purchase_price_base, purchase_amount_base, sale_price_base, sale_amount_base, remaining_quantity)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
        [
          goodsReceiptId,
          item.productId,
          item.quantity,
          item.purchasePrice,
          item.purchaseAmount,
          item.markupPercent,
          item.salePrice,
          item.saleAmount,
          item.purchasePriceBase,
          item.purchaseAmountBase,
          item.salePriceBase,
          item.saleAmountBase,
          item.quantity,
        ]
      );
    }

    await client.query('COMMIT');
    res.status(201).json({ id: goodsReceiptId, invoiceNumber });
  } catch (error) {
    await client.query('ROLLBACK');
    handleDbError(res, error);
  } finally {
    client.release();
  }
});

app.put('/api/goods-receipts/:id', requireAuth, requireDocPermission('edit'), async (req, res) => {
  const body = req.body || {};
  const validationError = validateGoodsReceiptPayload(body);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }

  if (await goodsReceiptHasSoldItems(req.params.id)) {
    res.status(400).json({ error: 'Bu kirim hujjatidan mahsulot allaqachon sotilgan, tahrirlab bo‘lmaydi.' });
    return;
  }
  if (!(await recordRegionInScope(req, 'goods_receipts', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  if (!regionIdInScope(req, body.regionId)) {
    res.status(403).json({ error: 'Bu Hudud sizning kompaniyangizga tegishli emas.' });
    return;
  }
  if (!(await idsBelongToCompany(req, 'products', (body.items || []).map((i) => i.productId)))) {
    res.status(403).json({ error: 'Ro‘yxatdagi mahsulotlardan biri sizning kompaniyangizga tegishli emas.' });
    return;
  }

  const baseCurrency = await getBaseCurrency(reportCurrencyCompanyId(req));
  const baseRate = await resolveBaseRate(body.currencyId, baseCurrency, body.transactionDate, req.userCompanyId, body.exchangeRate);
  const computedItems = computeGoodsReceiptItems(body.items, baseRate);
  const totalAmount = roundMoney(computedItems.reduce((sum, item) => sum + item.purchaseAmount, 0));
  const totalAmountBase = roundMoney(computedItems.reduce((sum, item) => sum + item.purchaseAmountBase, 0));

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `UPDATE goods_receipts SET
        transaction_date = $1, branch_id = $2, region_id = $3, warehouse_id = $4, supplier_id = $5,
        currency_id = $6, exchange_rate = $7, base_currency_id = $8, total_amount = $9, total_amount_base = $10, note = $11
       WHERE id = $12`,
      [
        body.transactionDate,
        body.branchId,
        body.regionId,
        body.warehouseId,
        body.supplierId,
        body.currencyId,
        baseRate,
        baseCurrency ? baseCurrency.id : null,
        totalAmount,
        totalAmountBase,
        body.note || null,
        req.params.id,
      ]
    );
    await client.query('DELETE FROM goods_receipt_items WHERE goods_receipt_id = $1', [req.params.id]);
    for (const item of computedItems) {
      await client.query(
        `INSERT INTO goods_receipt_items
          (goods_receipt_id, product_id, quantity, purchase_price, purchase_amount, markup_percent, sale_price, sale_amount,
           purchase_price_base, purchase_amount_base, sale_price_base, sale_amount_base, remaining_quantity)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
        [
          req.params.id,
          item.productId,
          item.quantity,
          item.purchasePrice,
          item.purchaseAmount,
          item.markupPercent,
          item.salePrice,
          item.saleAmount,
          item.purchasePriceBase,
          item.purchaseAmountBase,
          item.salePriceBase,
          item.saleAmountBase,
          item.quantity,
        ]
      );
    }
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (error) {
    await client.query('ROLLBACK');
    handleDbError(res, error);
  } finally {
    client.release();
  }
});

app.delete('/api/goods-receipts/:id', requireAuth, requireDocPermission('delete'), async (req, res) => {
  if (!(await recordRegionInScope(req, 'goods_receipts', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  try {
    if (await goodsReceiptHasSoldItems(req.params.id)) {
      res.status(400).json({ error: 'Bu kirim hujjatidan mahsulot allaqachon sotilgan, o‘chirib bo‘lmaydi.' });
      return;
    }
    await pool.query('DELETE FROM goods_receipts WHERE id = $1', [req.params.id]);
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, error);
  }
});

// ---------- Hujjatlar: Sotish (product sale, FIFO cost/profit) ----------

function validateSalePayload(body) {
  const { transactionDate, branchId, regionId, warehouseId, counterpartyType, counterpartyId, currencyId, items } =
    body || {};
  if (!transactionDate) return 'Sana kiritilishi shart.';
  if (!branchId) return 'Filial tanlanishi shart.';
  if (!regionId) return 'Hudud tanlanishi shart.';
  if (!warehouseId) return 'Ombor tanlanishi shart.';
  if (!currencyId) return 'Valyuta tanlanishi shart.';
  if (counterpartyType && !['customer', 'individual'].includes(counterpartyType)) return 'Mijoz turi noto‘g‘ri.';
  if (counterpartyType && !counterpartyId) return 'Mijoz tanlanishi shart.';
  if (!counterpartyType && counterpartyId) return 'Mijoz turi tanlanishi shart.';
  if (!Array.isArray(items) || items.length === 0) return 'Kamida bitta mahsulot qo‘shilishi kerak.';
  for (const item of items) {
    if (!item.productId) return 'Har bir qatorda mahsulot tanlanishi shart.';
    if (!item.quantity || Number(item.quantity) <= 0) return 'Soni noto‘g‘ri kiritildi.';
    if (item.salePrice == null || Number(item.salePrice) < 0) return 'Sotish narxi noto‘g‘ri kiritildi.';
  }
  return null;
}

app.get('/api/sales', requireAuth, async (req, res) => {
  const scope = regionScopeSql(req, 's.region_id', 1, { nullable: true });
  const params = [...scope.params, await getDefaultCompanyId()];
  const defaultCompanyParam = `$${params.length}`;
  const result = await pool.query(
    `
    SELECT s.id, s.invoice_number, s.transaction_date, s.note,
      s.branch_id, br.name AS branch_name,
      s.region_id, rg.name AS region_name,
      COALESCE(br.company_id, rgbr.company_id, ${defaultCompanyParam}) AS company_id,
      s.warehouse_id, wh.name AS warehouse_name,
      s.counterparty_type, s.counterparty_id,
      CASE s.counterparty_type
        WHEN 'customer' THEN (SELECT name FROM customers WHERE id = s.counterparty_id)
        WHEN 'individual' THEN (SELECT name FROM individuals WHERE id = s.counterparty_id)
      END AS counterparty_name,
      s.currency_id, c.name AS currency_name,
      s.total_amount, s.total_cost, s.total_profit,
      COALESCE(
        (SELECT json_agg(json_build_object(
            'id', si.id, 'productId', si.product_id, 'productName', p.name,
            'quantity', si.quantity, 'salePrice', si.sale_price, 'saleAmount', si.sale_amount,
            'costAmount', si.cost_amount, 'profitAmount', si.profit_amount
          ) ORDER BY si.id)
         FROM sale_items si JOIN products p ON p.id = si.product_id
         WHERE si.sale_id = s.id),
        '[]'::json
      ) AS items
    FROM sales s
    LEFT JOIN branches br ON br.id = s.branch_id
    LEFT JOIN regions rg ON rg.id = s.region_id
    LEFT JOIN branches rgbr ON rgbr.id = rg.branch_id
    LEFT JOIN warehouses wh ON wh.id = s.warehouse_id
    LEFT JOIN currencies c ON c.id = s.currency_id
    WHERE ${scope.sql}
    ORDER BY s.transaction_date DESC, s.id DESC
  `,
    params
  );
  res.json(result.rows);
});

// Berilgan sotuv payload'idagi har bir qator uchun FIFO'ni ishga tushirib,
// item-level (quantity/salePrice/saleAmount/costAmount/profitAmount + qaysi
// partiyalardan olinganini) hisoblab qaytaradi. Xatolik (yetarli qoldiq
// yo'qligi) bo'lsa shu yerdan throw qilinadi - chaqiruvchi ROLLBACK qiladi.
// FIFO'dan qaytgan har bir partiya o'zining kirim hujjati valyutasida (lot.currencyId)
// hisoblangan - lekin Sotuv summasi (saleAmount) sotuvning o'z valyutasida
// (saleCurrencyId). Ikkalasini bevosita ayirib foyda hisoblash, kirim va sotuv
// valyutalari har xil bo'lganda noto'g'ri (masalan Dollarda kirim, So'mda sotuv)
// natija berardi - shu sabab har bir lot tannarxi avval sotuv valyutasiga
// (currency_rates orqali, hujjat sanasidagi kursda) o'giriladi.
async function computeSaleItemsWithFifo(client, items, warehouseId, saleCurrencyId, transactionDate, companyId) {
  let totalAmount = 0;
  let totalCost = 0;
  let totalProfit = 0;
  const itemInserts = [];

  for (const item of items) {
    const quantity = Number(item.quantity);
    const salePrice = Number(item.salePrice);
    const saleAmount = roundMoney(quantity * salePrice);
    const { lots } = await consumeFifoForSaleItem(client, {
      productId: item.productId,
      warehouseId,
      quantity,
    });

    let itemCost = 0;
    for (const lot of lots) {
      const converted = await convertCurrencyAmount(lot.lineCost, lot.currencyId, saleCurrencyId, transactionDate, companyId);
      if (converted === null) {
        const productResult = await client.query('SELECT name FROM products WHERE id = $1', [item.productId]);
        const productName = productResult.rows[0]?.name || `ID ${item.productId}`;
        const error = new Error(
          `"${productName}" mahsulotining kirim valyutasidan sotuv valyutasiga kurs topilmadi (sana: ${transactionDate}). Sozlamalar > Kurs bo'limida kursni kiriting.`
        );
        error.userError = true;
        throw error;
      }
      itemCost = roundMoney(itemCost + converted);
    }

    const profitAmount = roundMoney(saleAmount - itemCost);

    totalAmount = roundMoney(totalAmount + saleAmount);
    totalCost = roundMoney(totalCost + itemCost);
    totalProfit = roundMoney(totalProfit + profitAmount);

    itemInserts.push({
      productId: item.productId,
      quantity,
      salePrice,
      saleAmount,
      costAmount: itemCost,
      profitAmount,
      lots,
    });
  }

  return { itemInserts, totalAmount, totalCost, totalProfit };
}

async function insertSaleItems(client, saleId, itemInserts) {
  for (const item of itemInserts) {
    const itemResult = await client.query(
      `INSERT INTO sale_items (sale_id, product_id, quantity, sale_price, sale_amount, cost_amount, profit_amount)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
      [saleId, item.productId, item.quantity, item.salePrice, item.saleAmount, item.costAmount, item.profitAmount]
    );
    const saleItemId = itemResult.rows[0].id;
    for (const lot of item.lots) {
      await client.query(
        `INSERT INTO sale_item_lots (sale_item_id, goods_receipt_item_id, quantity_taken, unit_cost, line_cost)
         VALUES ($1,$2,$3,$4,$5)`,
        [saleItemId, lot.goodsReceiptItemId, lot.quantityTaken, lot.unitCost, lot.lineCost]
      );
    }
  }
}

app.post('/api/sales', requireAuth, requireDocPermission('create'), async (req, res) => {
  const body = req.body || {};
  const validationError = validateSalePayload(body);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  if (!regionIdInScope(req, body.regionId)) {
    res.status(403).json({ error: 'Bu Hudud sizning kompaniyangizga tegishli emas.' });
    return;
  }
  if (!(await idsBelongToCompany(req, 'products', (body.items || []).map((i) => i.productId)))) {
    res.status(403).json({ error: 'Ro‘yxatdagi mahsulotlardan biri sizning kompaniyangizga tegishli emas.' });
    return;
  }

  const client = await pool.connect();
  try {
    const invoiceNumber = isValidInvoiceNumber(body.invoiceNumber) ? body.invoiceNumber : await getNextSaleInvoiceNumber();
    const profile = await getUserProfile(req.session.userId);
    await client.query('BEGIN');

    const { itemInserts, totalAmount, totalCost, totalProfit } = await computeSaleItemsWithFifo(
      client,
      body.items,
      body.warehouseId,
      body.currencyId,
      body.transactionDate,
      profile.company_id
    );

    const result = await client.query(
      `INSERT INTO sales
        (invoice_number, transaction_date, branch_id, region_id, warehouse_id, counterparty_type, counterparty_id, currency_id, total_amount, total_cost, total_profit, note)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
      [
        invoiceNumber,
        body.transactionDate,
        body.branchId,
        body.regionId,
        body.warehouseId,
        body.counterpartyType || null,
        body.counterpartyId || null,
        body.currencyId,
        totalAmount,
        totalCost,
        totalProfit,
        body.note || null,
      ]
    );
    const saleId = result.rows[0].id;

    await insertSaleItems(client, saleId, itemInserts);

    await client.query('COMMIT');
    res.status(201).json({ id: saleId, invoiceNumber });
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.insufficientStock || error.userError) {
      res.status(400).json({ error: error.message });
      return;
    }
    handleDbError(res, error);
  } finally {
    client.release();
  }
});

app.put('/api/sales/:id', requireAuth, requireDocPermission('edit'), async (req, res) => {
  const body = req.body || {};
  const validationError = validateSalePayload(body);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  if (!(await recordRegionInScope(req, 'sales', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  if (!regionIdInScope(req, body.regionId)) {
    res.status(403).json({ error: 'Bu Hudud sizning kompaniyangizga tegishli emas.' });
    return;
  }
  if (!(await idsBelongToCompany(req, 'products', (body.items || []).map((i) => i.productId)))) {
    res.status(403).json({ error: 'Ro‘yxatdagi mahsulotlardan biri sizning kompaniyangizga tegishli emas.' });
    return;
  }

  const client = await pool.connect();
  try {
    const profile = await getUserProfile(req.session.userId);
    await client.query('BEGIN');
    const lockResult = await client.query('SELECT id FROM sales WHERE id = $1 FOR UPDATE', [req.params.id]);
    if (!lockResult.rows.length) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'Hujjat topilmadi.' });
      return;
    }

    await restoreStockForSale(client, req.params.id);
    await client.query('DELETE FROM sale_items WHERE sale_id = $1', [req.params.id]);

    const { itemInserts, totalAmount, totalCost, totalProfit } = await computeSaleItemsWithFifo(
      client,
      body.items,
      body.warehouseId,
      body.currencyId,
      body.transactionDate,
      profile.company_id
    );

    await client.query(
      `UPDATE sales SET
        transaction_date = $1, branch_id = $2, region_id = $3, warehouse_id = $4,
        counterparty_type = $5, counterparty_id = $6, currency_id = $7,
        total_amount = $8, total_cost = $9, total_profit = $10, note = $11
       WHERE id = $12`,
      [
        body.transactionDate,
        body.branchId,
        body.regionId,
        body.warehouseId,
        body.counterpartyType || null,
        body.counterpartyId || null,
        body.currencyId,
        totalAmount,
        totalCost,
        totalProfit,
        body.note || null,
        req.params.id,
      ]
    );

    await insertSaleItems(client, req.params.id, itemInserts);

    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.insufficientStock || error.userError) {
      res.status(400).json({ error: error.message });
      return;
    }
    handleDbError(res, error);
  } finally {
    client.release();
  }
});

app.delete('/api/sales/:id', requireAuth, requireDocPermission('delete'), async (req, res) => {
  if (!(await recordRegionInScope(req, 'sales', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT id FROM sales WHERE id = $1 FOR UPDATE', [req.params.id]);
    await restoreStockForSale(client, req.params.id);
    await client.query('DELETE FROM sales WHERE id = $1', [req.params.id]);
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (error) {
    await client.query('ROLLBACK');
    handleDbError(res, error);
  } finally {
    client.release();
  }
});

// ============================================================
// Chorvachilik moduli: Partiya (livestock_batches) va bog'liq hujjatlar
// ============================================================

function computeSplitAllocations(totalAmount, batches, splitMethod) {
  const weights =
    splitMethod === 'per_head' ? batches.map((b) => Number(b.remaining_head_count)) : batches.map(() => 1);
  const weightSum = weights.reduce((s, w) => s + w, 0);
  const allocations = batches.map((b, i) => roundMoney((Number(totalAmount) * weights[i]) / weightSum));
  const allocatedSum = allocations.reduce((s, a) => s + a, 0);
  const remainder = roundMoney(Number(totalAmount) - allocatedSum);
  if (remainder !== 0 && allocations.length > 0) allocations[allocations.length - 1] = roundMoney(allocations[allocations.length - 1] + remainder);
  return allocations;
}

// Partiya xarajati kassa valyutasida to'lanadi, lekin partiyaga uning o'z
// valyutasida yoziladi (tannarx partiya valyutasida yuradi). Ilgari summa
// o'girilmasdan yozilardi: dollar kassadan $75 -> partiyaga 75 so'm, va
// Balansda farq chiqardi (2026-11-06).
async function computeBatchCurrencyAllocations(client, totalAmount, cashRegisterId, batches, splitMethod, date, companyId) {
  const register = await client.query('SELECT currency_id FROM cash_registers WHERE id = $1', [cashRegisterId]);
  const cashCurrencyId = register.rows[0]?.currency_id;
  const allocations = computeSplitAllocations(totalAmount, batches, splitMethod);
  return Promise.all(
    allocations.map(async (amount, i) => {
      const converted = await convertCurrencyAmount(amount, cashCurrencyId, batches[i].currency_id, date, companyId);
      if (converted === null) {
        throw Object.assign(new Error('Kassa valyutasidan partiya valyutasiga kurs topilmadi - avval kursni kiriting.'), {
          userError: true,
        });
      }
      return roundMoney(converted);
    })
  );
}

async function loadActiveBatchesForRegion(client, regionId, batchIds) {
  const result = await client.query(
    `SELECT lb.id, lb.head_count, lb.remaining_head_count, lb.currency_id
     FROM livestock_batches lb
     JOIN warehouses w ON w.id = lb.warehouse_id
     WHERE lb.status = 'active' AND w.region_id = $1 AND lb.id = ANY($2::int[])`,
    [regionId, batchIds]
  );
  return result.rows;
}

app.get('/api/livestock-batches', requireAuth, async (req, res) => {
  const { regionId, status } = req.query;
  const conditions = [];
  const params = [];
  if (regionId) {
    params.push(regionId);
    conditions.push(`w.region_id = $${params.length}`);
  }
  if (status) {
    params.push(status);
    conditions.push(`lb.status = $${params.length}`);
  }
  const regionScope = regionScopeSql(req, 'lb.region_id', params.length + 1);
  conditions.push(regionScope.sql);
  params.push(...regionScope.params);
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const result = await pool.query(
    `SELECT lb.*, lb.animal_name AS name, w.name AS warehouse_name, rg.name AS region_name, lbb.company_id,
       c.name AS currency_name, bc.name AS base_currency_name,
       (SELECT string_agg(DISTINCT s.name, ', ') FROM livestock_receipts lr JOIN suppliers s ON s.id = lr.supplier_id
        WHERE lr.livestock_batch_id = lb.id) AS supplier_name,
       (SELECT COUNT(*)::int FROM livestock_receipts lr WHERE lr.livestock_batch_id = lb.id) AS receipt_count
     FROM livestock_batches lb
     JOIN warehouses w ON w.id = lb.warehouse_id
     JOIN regions rg ON rg.id = lb.region_id
     JOIN branches lbb ON lbb.id = rg.branch_id
     JOIN currencies c ON c.id = lb.currency_id
     LEFT JOIN currencies bc ON bc.id = lb.base_currency_id
     ${where}
     ORDER BY lb.transaction_date DESC, lb.id DESC`,
    params
  );
  res.json(result.rows);
});

// Partiya - Ma'lumotlar > Chorvachilik'dagi guruh. Hududi omboridan olinadi.
// Bosh soni, summa va sana kirimlardan yig'iladi (syncLivestockBatchTotals).
async function validateLivestockBatchPayload(req, body) {
  const { warehouseId, currencyId, batchType } = body || {};
  const animalName = String(body?.animalName ?? body?.name ?? '').trim();
  if (!animalName) return { error: 'Nomi kiritilishi shart.' };
  if (!warehouseId) return { error: 'Partiya ombori tanlanishi shart.' };
  if (!currencyId) return { error: 'Valyuta tanlanishi shart.' };
  if (!['yaylov', 'maxsus'].includes(batchType)) return { error: 'Partiya turi tanlanishi shart.' };
  const warehouse = await pool.query('SELECT region_id, warehouse_type FROM warehouses WHERE id = $1', [warehouseId]);
  if (!warehouse.rows[0] || warehouse.rows[0].warehouse_type !== 'partiya') return { error: 'Partiya ombori tanlanishi shart.' };
  if (!regionIdInScope(req, warehouse.rows[0].region_id)) return { error: 'Bu Hudud sizning kompaniyangizga tegishli emas.', status: 403 };
  return { animalName, regionId: warehouse.rows[0].region_id };
}

app.post('/api/livestock-batches', requireAuth, requireDocPermission('create'), async (req, res) => {
  const body = req.body || {};
  const checked = await validateLivestockBatchPayload(req, body);
  if (checked.error) return res.status(checked.status || 400).json({ error: checked.error });
  const baseCurrency = await getBaseCurrency(reportCurrencyCompanyId(req));
  try {
    const result = await pool.query(
      `INSERT INTO livestock_batches
        (warehouse_id, region_id, currency_id, animal_name, head_count, remaining_head_count, purchase_price,
         purchase_amount, batch_type, note, base_currency_id)
       VALUES ($1, $2, $3, $4, 0, 0, 0, 0, $5, $6, $7) RETURNING id`,
      [body.warehouseId, checked.regionId, body.currencyId, checked.animalName, body.batchType, body.note || null, baseCurrency ? baseCurrency.id : null]
    );
    res.status(201).json({ id: result.rows[0].id });
  } catch (error) {
    handleDbError(res, error);
  }
});

app.put('/api/livestock-batches/:id', requireAuth, requireDocPermission('edit'), async (req, res) => {
  const body = req.body || {};
  if (!(await recordRegionInScope(req, 'livestock_batches', req.params.id))) {
    return res.status(404).json({ error: 'Topilmadi.' });
  }
  const checked = await validateLivestockBatchPayload(req, body);
  if (checked.error) return res.status(checked.status || 400).json({ error: checked.error });
  try {
    const existing = await pool.query(
      `SELECT lb.region_id, lb.currency_id,
         EXISTS (SELECT 1 FROM livestock_receipts lr WHERE lr.livestock_batch_id = lb.id) AS has_receipts
       FROM livestock_batches lb WHERE lb.id = $1`,
      [req.params.id]
    );
    const batch = existing.rows[0];
    if (!batch) return res.status(404).json({ error: 'Partiya topilmadi.' });
    if (batch.has_receipts && String(batch.currency_id) !== String(body.currencyId)) {
      return res.status(400).json({ error: 'Partiyada kirim bor, valyutasini o‘zgartirib bo‘lmaydi.' });
    }
    if (batch.has_receipts && String(batch.region_id) !== String(checked.regionId)) {
      return res.status(400).json({ error: 'Partiyada kirim bor, boshqa hududdagi omborga o‘tkazib bo‘lmaydi.' });
    }
    await pool.query(
      `UPDATE livestock_batches SET warehouse_id = $1, region_id = $2, currency_id = $3, animal_name = $4, batch_type = $5, note = $6
       WHERE id = $7`,
      [body.warehouseId, checked.regionId, body.currencyId, checked.animalName, body.batchType, body.note || null, req.params.id]
    );
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, error);
  }
});

app.delete('/api/livestock-batches/:id', requireAuth, requireDocPermission('delete'), async (req, res) => {
  if (!(await recordRegionInScope(req, 'livestock_batches', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  try {
    const used = await pool.query(
      `SELECT EXISTS (SELECT 1 FROM livestock_receipts WHERE livestock_batch_id = $1) AS receipts,
         EXISTS (SELECT 1 FROM livestock_sales WHERE livestock_batch_id = $1) AS sales`,
      [req.params.id]
    );
    if (used.rows[0].receipts) {
      res.status(400).json({ error: 'Bu partiyada kirim hujjati bor, avval o‘shani o‘chiring.' });
      return;
    }
    if (used.rows[0].sales) {
      res.status(400).json({ error: 'Bu partiyadan allaqachon sotuv qilingan, o‘chirib bo‘lmaydi.' });
      return;
    }
    await pool.query('DELETE FROM livestock_batches WHERE id = $1', [req.params.id]);
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, error);
  }
});

app.put('/api/livestock-batches/:id/close', requireAuth, requireDocPermission('edit'), async (req, res) => {
  if (!(await recordRegionInScope(req, 'livestock_batches', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  await pool.query(`UPDATE livestock_batches SET status = 'closed' WHERE id = $1`, [req.params.id]);
  res.json({ ok: true });
});

app.put('/api/livestock-batches/:id/reopen', requireAuth, requireDocPermission('edit'), async (req, res) => {
  if (!(await recordRegionInScope(req, 'livestock_batches', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  await pool.query(`UPDATE livestock_batches SET status = 'active' WHERE id = $1`, [req.params.id]);
  res.json({ ok: true });
});

// Partiyadagi hayvonlar: raqam qo'lda yoziladi (quloq birkasi). Matnda
// vergul/bo'sh joy/yangi qator bilan ajratiladi, "1001-1050" oraliq sifatida
// ochiladi. Yaroqsiz oraliq bo'lsa null qaytaradi.
const MAX_ANIMAL_TAG_RANGE = 5000;

function parseAnimalTags(text) {
  const tags = [];
  for (const token of String(text || '').split(/[\s,;]+/).filter(Boolean)) {
    const range = token.match(/^(\d+)-(\d+)$/);
    if (!range) {
      tags.push(token);
      continue;
    }
    const from = Number(range[1]);
    const to = Number(range[2]);
    if (to < from || to - from >= MAX_ANIMAL_TAG_RANGE) return null;
    for (let n = from; n <= to; n += 1) tags.push(String(n).padStart(range[1].length, '0'));
  }
  return [...new Set(tags)];
}

function normalizeAnimalIds(value) {
  return [...new Set((Array.isArray(value) ? value : []).map(Number).filter(Number.isInteger))];
}

app.get('/api/livestock-batches/:id/animals', requireAuth, async (req, res) => {
  if (!(await recordRegionInScope(req, 'livestock_batches', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  const result = await pool.query(
    `SELECT la.id, la.tag_number, la.name, la.breed, la.color, to_char(la.arrival_date, 'YYYY-MM-DD') AS arrival_date,
       la.sex, la.on_pasture, to_char(la.pasture_released_at, 'YYYY-MM-DD') AS pasture_released_at,
       la.pasture_name, la.herder_name, la.livestock_sale_id, ls.invoice_number AS sale_invoice_number,
       la.purchase_cost, la.sale_price, COALESCE(shares.total, 0) AS expense_cost, la.purchase_cost + COALESCE(shares.total, 0) AS total_cost,
       EXISTS (SELECT 1 FROM livestock_matings lm WHERE lm.ewe_id = la.id AND lm.status = 'pregnant') AS is_pregnant,
       to_char(la.died_at, 'YYYY-MM-DD') AS died_at, la.death_note,
       to_char(la.birth_date, 'YYYY-MM-DD') AS birth_date, la.birth_weight, la.note,
       la.livestock_mating_id IS NOT NULL AS is_lamb, mother.tag_number AS mother_tag, father.tag_number AS father_tag
     FROM livestock_animals la
     LEFT JOIN livestock_sales ls ON ls.id = la.livestock_sale_id
     LEFT JOIN livestock_matings born ON born.id = la.livestock_mating_id
     LEFT JOIN livestock_animals mother ON mother.id = born.ewe_id
     LEFT JOIN livestock_animals father ON father.id = born.ram_id
     LEFT JOIN (
       SELECT sh.animal_id, SUM(sh.share) AS total FROM (${LIVESTOCK_ANIMAL_SHARES_SQL}) sh WHERE sh.batch_id = $1 GROUP BY sh.animal_id
     ) shares ON shares.animal_id = la.id
     WHERE la.livestock_batch_id = $1
     ORDER BY length(la.tag_number), la.tag_number`,
    [req.params.id]
  );
  res.json(result.rows);
});

// ---------- Hayvon kirimi ----------
// Hayvonlar partiyaga faqat shu hujjat orqali kiradi: har qatorda bitta hayvon
// (bosh soni doim 1) va uning narxi. Hujjat valyutasi - partiya valyutasi.
// Yuk beruvchi qarzi total_amount'dan olinadi.

class LivestockUserError extends Error {}

// Partiya jamlari kirimlardan yig'iladi: bosh soni = qatorlar + eski
// partiyadan qolgan raqamsiz boshlar, summa = kirimlar summasi, sana = eng
// birinchi kirim sanasi. Sotilganidan kam bosh qolsa - xato.
async function syncLivestockBatchTotals(client, batchId) {
  const totals = await client.query(
    `SELECT
       (SELECT COUNT(*)::int FROM livestock_animals WHERE livestock_batch_id = $1)
         + COALESCE((SELECT SUM(legacy_head_count)::int FROM livestock_receipts WHERE livestock_batch_id = $1), 0) AS heads,
       COALESCE((SELECT SUM(head_count)::int FROM livestock_sales WHERE livestock_batch_id = $1), 0)
         + (SELECT COUNT(*)::int FROM livestock_animals WHERE livestock_batch_id = $1 AND died_at IS NOT NULL) AS sold,
       COALESCE((SELECT SUM(total_amount) FROM livestock_receipts WHERE livestock_batch_id = $1), 0) AS amount,
       COALESCE((SELECT SUM(total_amount_base) FROM livestock_receipts WHERE livestock_batch_id = $1), 0) AS amount_base,
       (SELECT MIN(transaction_date) FROM livestock_receipts WHERE livestock_batch_id = $1) AS first_date`,
    [batchId]
  );
  const { heads, sold } = totals.rows[0];
  if (heads < sold) throw new LivestockUserError(`Partiyadan ${sold} bosh sotilgan yoki nobud bo'lgan, kirimda bundan kam bosh qolishi mumkin emas.`);
  await client.query(
    `UPDATE livestock_batches SET
       head_count = $2::int, remaining_head_count = $2::int - $3::int, purchase_amount = $4::numeric, purchase_amount_base = $5::numeric,
       purchase_price = CASE WHEN $2::int > 0 THEN ROUND($4::numeric / $2::int, 2) ELSE 0 END,
       purchase_price_base = CASE WHEN $2::int > 0 THEN ROUND($5::numeric / $2::int, 2) ELSE 0 END,
       transaction_date = COALESCE($6::date, transaction_date),
       status = CASE WHEN $2::int - $3::int > 0 THEN 'active' ELSE status END
     WHERE id = $1`,
    [batchId, heads, sold, totals.rows[0].amount, totals.rows[0].amount_base, totals.rows[0].first_date]
  );
}

const LIVESTOCK_RECEIPT_SELECT = `
  SELECT lr.*, lb.animal_name AS batch_name, lb.batch_type, lb.warehouse_id, w.name AS warehouse_name,
    rg.name AS region_name, lrb.company_id, s.name AS supplier_name, c.name AS currency_name, bc.name AS base_currency_name,
    COALESCE((
      SELECT json_agg(json_build_object(
        'animal_id', la.id, 'tag_number', la.tag_number, 'name', la.name, 'sex', la.sex,
        'breed', la.breed, 'color', la.color,
        'price', la.purchase_cost, 'sold', la.livestock_sale_id IS NOT NULL
      ) ORDER BY length(la.tag_number), la.tag_number)
      FROM livestock_animals la WHERE la.livestock_receipt_id = lr.id
    ), '[]'::json) AS lines,
    (SELECT COUNT(*)::int FROM livestock_animals la WHERE la.livestock_receipt_id = lr.id) + lr.legacy_head_count AS head_count
  FROM livestock_receipts lr
  JOIN livestock_batches lb ON lb.id = lr.livestock_batch_id
  JOIN warehouses w ON w.id = lb.warehouse_id
  JOIN regions rg ON rg.id = lr.region_id
  JOIN branches lrb ON lrb.id = rg.branch_id
  JOIN suppliers s ON s.id = lr.supplier_id
  JOIN currencies c ON c.id = lr.currency_id
  LEFT JOIN currencies bc ON bc.id = lr.base_currency_id`;

app.get('/api/livestock-receipts', requireAuth, async (req, res) => {
  const params = [];
  const conditions = [];
  if (req.query.batchId) {
    params.push(req.query.batchId);
    conditions.push(`lr.livestock_batch_id = $${params.length}`);
  }
  const regionScope = regionScopeSql(req, 'lr.region_id', params.length + 1);
  conditions.push(regionScope.sql);
  params.push(...regionScope.params);
  const result = await pool.query(
    `${LIVESTOCK_RECEIPT_SELECT} WHERE ${conditions.join(' AND ')} ORDER BY lr.transaction_date DESC, lr.id DESC`,
    params
  );
  res.json(result.rows);
});

function parseLivestockReceiptLines(body) {
  const lines = Array.isArray(body.lines) ? body.lines : [];
  if (lines.some((l) => !Number.isInteger(Number(l.animalId)) || !(Number(l.price) > 0))) {
    throw new LivestockUserError('Har bir hayvonni tanlab, narxini yozing.');
  }
  const ids = lines.map((l) => Number(l.animalId));
  if (new Set(ids).size !== ids.length) throw new LivestockUserError('Bitta hayvon ikki marta tanlangan.');
  return lines.map((l) => ({ animalId: Number(l.animalId), price: roundMoney(Number(l.price)) }));
}

const RESET_ANIMAL_BATCH_SQL = `livestock_batch_id = NULL, livestock_receipt_id = NULL, purchase_cost = 0,
  on_pasture = false, pasture_released_at = NULL, pasture_name = NULL, herder_name = NULL`;

async function assertAnimalsDetachable(client, animalIds) {
  if (!animalIds.length) return;
  const check = await client.query(
    `SELECT
       EXISTS (SELECT 1 FROM livestock_animals WHERE id = ANY($1::int[]) AND (livestock_sale_id IS NOT NULL OR died_at IS NOT NULL)) AS sold,
       EXISTS (SELECT 1 FROM livestock_matings WHERE ewe_id = ANY($1::int[]) OR ram_id = ANY($1::int[])) AS mated`,
    [animalIds]
  );
  if (check.rows[0].sold) throw new LivestockUserError('Sotilgan yoki nobud bo‘lgan hayvonni kirimdan olib bo‘lmaydi.');
  if (check.rows[0].mated) throw new LivestockUserError('Hayvon qochirish yozuvida bor, avval o‘sha yozuvni o‘chiring.');
}

// POST va PUT uchun umumiy: receiptId null bo'lsa - yangi hujjat.
async function saveLivestockReceipt(req, receiptId) {
  const body = req.body || {};
  if (!body.transactionDate) throw new LivestockUserError('Sana kiritilishi shart.');
  if (!body.livestockBatchId) throw new LivestockUserError('Partiya tanlanishi shart.');
  if (!body.supplierId) throw new LivestockUserError('Yuk beruvchi tanlanishi shart.');
  const lines = parseLivestockReceiptLines(body);
  if (!(await recordRegionInScope(req, 'livestock_batches', body.livestockBatchId))) throw new LivestockUserError('Partiya topilmadi.');
  if (!(await idsBelongToCompany(req, 'suppliers', [body.supplierId]))) throw new LivestockUserError('Yuk beruvchi topilmadi.');
  const baseCurrency = await getBaseCurrency(reportCurrencyCompanyId(req));

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const batchResult = await client.query(
      `SELECT lb.id, lb.region_id, lb.currency_id, b.company_id
       FROM livestock_batches lb JOIN regions r ON r.id = lb.region_id JOIN branches b ON b.id = r.branch_id
       WHERE lb.id = $1 FOR UPDATE OF lb`,
      [body.livestockBatchId]
    );
    const batch = batchResult.rows[0];
    let existing = null;
    if (receiptId) {
      existing = (await client.query('SELECT * FROM livestock_receipts WHERE id = $1 FOR UPDATE', [receiptId])).rows[0];
      if (!existing) throw new LivestockUserError('Kirim topilmadi.');
      if (existing.livestock_batch_id !== batch.id) {
        await client.query('SELECT 1 FROM livestock_batches WHERE id = $1 FOR UPDATE', [existing.livestock_batch_id]);
      }
    }
    const keepLegacy = !!existing && existing.legacy_head_count > 0 && body.keepLegacy !== false;
    if (!lines.length && !keepLegacy) throw new LivestockUserError('Kamida bitta hayvon tanlang.');

    const current = receiptId
      ? (await client.query('SELECT id, livestock_sale_id FROM livestock_animals WHERE livestock_receipt_id = $1 FOR UPDATE', [receiptId])).rows
      : [];
    const newIds = lines.map((l) => l.animalId);
    const picked = (
      await client.query(
        'SELECT id, company_id, livestock_batch_id, livestock_receipt_id FROM livestock_animals WHERE id = ANY($1::int[]) FOR UPDATE',
        [newIds]
      )
    ).rows;
    if (picked.length !== newIds.length) throw new LivestockUserError('Tanlangan hayvon topilmadi.');
    for (const animal of picked) {
      const ownedHere = receiptId && animal.livestock_receipt_id === Number(receiptId);
      if (animal.company_id !== batch.company_id || (!ownedHere && animal.livestock_batch_id !== null)) {
        throw new LivestockUserError('Tanlangan hayvon boshqa partiyada.');
      }
    }
    const removedIds = current.map((a) => a.id).filter((id) => !newIds.includes(id));
    await assertAnimalsDetachable(client, removedIds);
    if (existing && existing.livestock_batch_id !== batch.id && current.some((a) => a.livestock_sale_id)) {
      throw new LivestockUserError('Kirimdagi hayvon sotilgan, partiyasini o‘zgartirib bo‘lmaydi.');
    }

    const rate = await resolveBaseRate(batch.currency_id, baseCurrency, body.transactionDate, req.userCompanyId, body.exchangeRate);
    const linesSum = roundMoney(lines.reduce((sum, l) => sum + l.price, 0));
    const legacy = keepLegacy
      ? { count: existing.legacy_head_count, amount: Number(existing.legacy_amount), base: Number(existing.legacy_amount_base) }
      : { count: 0, amount: 0, base: 0 };
    const values = [
      body.transactionDate,
      batch.id,
      batch.region_id,
      body.supplierId,
      batch.currency_id,
      rate,
      baseCurrency ? baseCurrency.id : null,
      roundMoney(linesSum + legacy.amount),
      roundMoney((baseCurrency ? linesSum * rate : 0) + legacy.base),
      legacy.count,
      legacy.amount,
      legacy.base,
      body.note || null,
    ];
    let id = receiptId;
    let invoiceNumber = existing ? existing.invoice_number : null;
    if (existing) {
      await client.query(
        `UPDATE livestock_receipts SET transaction_date = $1, livestock_batch_id = $2, region_id = $3, supplier_id = $4,
           currency_id = $5, exchange_rate = $6, base_currency_id = $7, total_amount = $8, total_amount_base = $9,
           legacy_head_count = $10, legacy_amount = $11, legacy_amount_base = $12, note = $13
         WHERE id = $14`,
        [...values, receiptId]
      );
    } else {
      invoiceNumber = isValidInvoiceNumber(body.invoiceNumber) ? body.invoiceNumber : await getNextLivestockReceiptInvoiceNumber();
      const inserted = await client.query(
        `INSERT INTO livestock_receipts
           (transaction_date, livestock_batch_id, region_id, supplier_id, currency_id, exchange_rate, base_currency_id,
            total_amount, total_amount_base, legacy_head_count, legacy_amount, legacy_amount_base, note, invoice_number)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING id`,
        [...values, invoiceNumber]
      );
      id = inserted.rows[0].id;
    }
    if (removedIds.length) {
      await client.query(`UPDATE livestock_animals SET ${RESET_ANIMAL_BATCH_SQL} WHERE id = ANY($1::int[])`, [removedIds]);
    }
    for (const line of lines) {
      await client.query(
        'UPDATE livestock_animals SET livestock_batch_id = $1, livestock_receipt_id = $2, purchase_cost = $3 WHERE id = $4',
        [batch.id, id, line.price, line.animalId]
      );
    }
    await syncLivestockBatchTotals(client, batch.id);
    if (existing && existing.livestock_batch_id !== batch.id) await syncLivestockBatchTotals(client, existing.livestock_batch_id);
    await client.query('COMMIT');
    return { id, invoiceNumber };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

function sendLivestockReceiptError(res, error) {
  if (error instanceof LivestockUserError) {
    res.status(400).json({ error: error.message });
    return;
  }
  handleDbError(res, error);
}

app.post('/api/livestock-receipts', requireAuth, requireDocPermission('create'), async (req, res) => {
  try {
    res.status(201).json(await saveLivestockReceipt(req, null));
  } catch (error) {
    sendLivestockReceiptError(res, error);
  }
});

app.put('/api/livestock-receipts/:id', requireAuth, requireDocPermission('edit'), async (req, res) => {
  if (!(await recordRegionInScope(req, 'livestock_receipts', req.params.id))) {
    return res.status(404).json({ error: 'Topilmadi.' });
  }
  try {
    res.json(await saveLivestockReceipt(req, Number(req.params.id)));
  } catch (error) {
    sendLivestockReceiptError(res, error);
  }
});

app.delete('/api/livestock-receipts/:id', requireAuth, requireDocPermission('delete'), async (req, res) => {
  if (!(await recordRegionInScope(req, 'livestock_receipts', req.params.id))) {
    return res.status(404).json({ error: 'Topilmadi.' });
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const receipt = (await client.query('SELECT livestock_batch_id FROM livestock_receipts WHERE id = $1', [req.params.id])).rows[0];
    if (!receipt) throw new LivestockUserError('Kirim topilmadi.');
    await client.query('SELECT 1 FROM livestock_batches WHERE id = $1 FOR UPDATE', [receipt.livestock_batch_id]);
    const animalIds = (
      await client.query('SELECT id FROM livestock_animals WHERE livestock_receipt_id = $1 FOR UPDATE', [req.params.id])
    ).rows.map((r) => r.id);
    await assertAnimalsDetachable(client, animalIds);
    await client.query(`UPDATE livestock_animals SET ${RESET_ANIMAL_BATCH_SQL} WHERE livestock_receipt_id = $1`, [req.params.id]);
    await client.query('DELETE FROM livestock_receipts WHERE id = $1', [req.params.id]);
    await syncLivestockBatchTotals(client, receipt.livestock_batch_id);
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (error) {
    await client.query('ROLLBACK');
    sendLivestockReceiptError(res, error);
  } finally {
    client.release();
  }
});

// Partiyaga biriktirish uchun tanlov: hali hech qaysi partiyada bo'lmagan kartalar.
app.get('/api/livestock-animals-available', requireAuth, async (req, res) => {
  const companyScope = companyScopeSql(req, 'la.company_id', 1);
  const result = await pool.query(
    `SELECT la.id, la.tag_number, la.name, la.sex, la.breed, la.color
     FROM livestock_animals la
     WHERE la.livestock_batch_id IS NULL AND ${companyScope.sql}
     ORDER BY length(la.tag_number), la.tag_number`,
    companyScope.params
  );
  res.json(result.rows);
});

// Yaylovga chiqarish/qaytarish: bir martalik holat, bir nechta hayvonga
// birdan. Sotilgan hayvonlarga tegmaydi.
app.put('/api/livestock-batches/:id/animals/pasture', requireAuth, requireDocPermission('edit'), async (req, res) => {
  const body = req.body || {};
  const animalIds = normalizeAnimalIds(body.animalIds);
  const onPasture = body.onPasture !== false;
  if (!animalIds.length) return res.status(400).json({ error: 'Hayvon tanlanishi shart.' });
  if (onPasture && !body.releaseDate) return res.status(400).json({ error: 'Sana kiritilishi shart.' });
  if (!(await recordRegionInScope(req, 'livestock_batches', req.params.id))) {
    return res.status(404).json({ error: 'Topilmadi.' });
  }
  const batchResult = await pool.query('SELECT batch_type FROM livestock_batches WHERE id = $1', [req.params.id]);
  if (!batchResult.rows[0]) return res.status(404).json({ error: 'Partiya topilmadi.' });
  if (batchResult.rows[0].batch_type !== 'yaylov') {
    return res.status(400).json({ error: 'Bu amal faqat Yaylov turidagi partiyalar uchun.' });
  }
  try {
    const result = await pool.query(
      `UPDATE livestock_animals
       SET on_pasture = $1, pasture_released_at = $2, pasture_name = $3, herder_name = $4
       WHERE livestock_batch_id = $5 AND id = ANY($6::int[]) AND livestock_sale_id IS NULL AND died_at IS NULL`,
      [
        onPasture,
        onPasture ? body.releaseDate : null,
        onPasture ? (body.pastureName || '').trim() || null : null,
        onPasture ? (body.herderName || '').trim() || null : null,
        req.params.id,
        animalIds,
      ]
    );
    res.json({ updated: result.rowCount });
  } catch (error) {
    handleDbError(res, error);
  }
});

// Qochirish uchun tanlov ro'yxati: qo'chqor boshqa partiyadan yoki partiyasiz
// ham bo'lishi mumkin, shuning uchun kompaniyaning barcha sotilmagan qo'chqorlari.
app.get('/api/livestock-rams', requireAuth, async (req, res) => {
  const companyScope = companyScopeSql(req, 'la.company_id', 1);
  const result = await pool.query(
    `SELECT la.id, la.tag_number, la.name AS animal_name
     FROM livestock_animals la
     WHERE la.sex = 'qochqor' AND la.livestock_sale_id IS NULL AND la.died_at IS NULL AND ${companyScope.sql}
     ORDER BY length(la.tag_number), la.tag_number`,
    companyScope.params
  );
  res.json(result.rows);
});

const LIVESTOCK_MATING_SELECT = `
  SELECT lm.id, lm.status, ewe.tag_number AS ewe_tag, ram.tag_number AS ram_tag, ewe.livestock_batch_id,
    to_char(lm.mating_date, 'YYYY-MM-DD') AS mating_date,
    to_char(lm.expected_birth_date, 'YYYY-MM-DD') AS expected_birth_date,
    to_char(lm.birth_date, 'YYYY-MM-DD') AS birth_date,
    COALESCE((SELECT json_agg(json_build_object('id', lamb.id, 'tag_number', lamb.tag_number, 'name', lamb.name, 'sex', lamb.sex,
        'birth_weight', lamb.birth_weight, 'died_at', to_char(lamb.died_at, 'YYYY-MM-DD')) ORDER BY lamb.id)
      FROM livestock_animals lamb WHERE lamb.livestock_mating_id = lm.id), '[]'::json) AS lambs
  FROM livestock_matings lm
  JOIN livestock_animals ewe ON ewe.id = lm.ewe_id
  LEFT JOIN livestock_animals ram ON ram.id = lm.ram_id`;

app.get('/api/livestock-batches/:id/matings', requireAuth, async (req, res) => {
  if (!(await recordRegionInScope(req, 'livestock_batches', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  const result = await pool.query(
    `${LIVESTOCK_MATING_SELECT}
     WHERE ewe.livestock_batch_id = $1
     ORDER BY lm.mating_date DESC, lm.id DESC`,
    [req.params.id]
  );
  res.json(result.rows);
});

// Hujjatlar > Chorvachilik > Qochirish va Tug'ish ro'yxati (status=born -
// faqat tug'ishlar). Har bir qatorda qo'y, qo'chqor, partiya va qo'zilar.
app.get('/api/livestock-matings', requireAuth, async (req, res) => {
  const params = [];
  const conditions = [];
  if (req.query.status) {
    params.push(req.query.status);
    conditions.push(`lm.status = $${params.length}`);
  }
  const regionScope = regionScopeSql(req, 'lb.region_id', params.length + 1);
  conditions.push(regionScope.sql);
  params.push(...regionScope.params);
  const result = await pool.query(
    `SELECT lm.id, lm.status, ewe.id AS ewe_id, ewe.tag_number AS ewe_tag, ewe.name AS ewe_name,
       ram.tag_number AS ram_tag, ram.name AS ram_name, lb.id AS livestock_batch_id, lb.animal_name AS batch_name,
       lb.region_id, lb.warehouse_id, rg.name AS region_name, b.company_id,
       to_char(lm.mating_date, 'YYYY-MM-DD') AS mating_date,
       to_char(lm.expected_birth_date, 'YYYY-MM-DD') AS expected_birth_date,
       to_char(lm.birth_date, 'YYYY-MM-DD') AS birth_date,
       COALESCE(lm.birth_date, lm.mating_date) AS transaction_date,
       COALESCE((SELECT json_agg(json_build_object('id', lamb.id, 'tag_number', lamb.tag_number, 'name', lamb.name, 'sex', lamb.sex,
           'birth_weight', lamb.birth_weight, 'color', lamb.color, 'note', lamb.note, 'died_at', to_char(lamb.died_at, 'YYYY-MM-DD'))
         ORDER BY lamb.id)
         FROM livestock_animals lamb WHERE lamb.livestock_mating_id = lm.id), '[]'::json) AS lambs
     FROM livestock_matings lm
     JOIN livestock_animals ewe ON ewe.id = lm.ewe_id
     LEFT JOIN livestock_animals ram ON ram.id = lm.ram_id
     JOIN livestock_batches lb ON lb.id = ewe.livestock_batch_id
     JOIN regions rg ON rg.id = lb.region_id
     JOIN branches b ON b.id = rg.branch_id
     WHERE ${conditions.join(' AND ')}
     ORDER BY COALESCE(lm.birth_date, lm.mating_date) DESC, lm.id DESC`,
    params
  );
  res.json(result.rows);
});

// Bir nechta qo'y bitta qo'chqorga bir yo'la qo'yilishi mumkin.
app.post('/api/livestock-batches/:id/matings', requireAuth, requireDocPermission('create'), async (req, res) => {
  const body = req.body || {};
  const eweIds = normalizeAnimalIds(body.eweIds);
  const { ramId, matingDate, expectedBirthDate } = body;
  if (!eweIds.length) return res.status(400).json({ error: 'Qo‘y tanlanishi shart.' });
  if (!ramId) return res.status(400).json({ error: 'Qo‘chqor tanlanishi shart.' });
  if (!matingDate) return res.status(400).json({ error: 'Sana kiritilishi shart.' });
  if (!expectedBirthDate) return res.status(400).json({ error: 'Taxminiy tug‘ish sanasi kiritilishi shart.' });
  if (expectedBirthDate <= matingDate) return res.status(400).json({ error: 'Tug‘ish sanasi qo‘yilgan sanadan keyin bo‘lishi kerak.' });
  if (!(await recordRegionInScope(req, 'livestock_batches', req.params.id))) {
    return res.status(404).json({ error: 'Topilmadi.' });
  }
  const ramResult = await pool.query('SELECT sex, livestock_sale_id, died_at, company_id FROM livestock_animals WHERE id = $1', [ramId]);
  const ram = ramResult.rows[0];
  if (!ram || (req.companyId !== null && ram.company_id !== req.companyId) || ram.sex !== 'qochqor' || ram.livestock_sale_id !== null || ram.died_at !== null) {
    return res.status(400).json({ error: 'Qo‘chqor topilmadi.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const ewes = await client.query(
      `SELECT la.id, la.tag_number,
         EXISTS (SELECT 1 FROM livestock_matings lm WHERE lm.ewe_id = la.id AND lm.status = 'pregnant') AS is_pregnant
       FROM livestock_animals la
       WHERE la.id = ANY($1::int[]) AND la.livestock_batch_id = $2 AND la.sex = 'qoy' AND la.livestock_sale_id IS NULL
         AND la.died_at IS NULL
       FOR UPDATE OF la`,
      [eweIds, req.params.id]
    );
    if (ewes.rows.length !== eweIds.length) {
      throw Object.assign(new Error('Tanlanganlar orasida qo‘y bo‘lmagan yoki sotilgan hayvon bor.'), { userError: true });
    }
    const pregnant = ewes.rows.filter((e) => e.is_pregnant).map((e) => e.tag_number);
    if (pregnant.length) {
      throw Object.assign(new Error(`Bu qo‘ylar allaqachon bo‘g‘oz: ${pregnant.slice(0, 10).join(', ')}`), { userError: true });
    }
    await client.query(
      `INSERT INTO livestock_matings (ewe_id, ram_id, mating_date, expected_birth_date)
       SELECT unnest($1::int[]), $2, $3, $4`,
      [eweIds, ramId, matingDate, expectedBirthDate]
    );
    await client.query('COMMIT');
    res.status(201).json({ added: eweIds.length });
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.userError) {
      res.status(400).json({ error: error.message });
      return;
    }
    handleDbError(res, error);
  } finally {
    client.release();
  }
});

async function matingBatchInScope(req, matingId) {
  const result = await pool.query(
    `SELECT ewe.livestock_batch_id, lm.status
     FROM livestock_matings lm JOIN livestock_animals ewe ON ewe.id = lm.ewe_id
     WHERE lm.id = $1`,
    [matingId]
  );
  const row = result.rows[0];
  if (!row || !(await recordRegionInScope(req, 'livestock_batches', row.livestock_batch_id))) return null;
  return row;
}

// Tug'ish: har bir qo'zi hayvon kartasi bo'ladi (onasining partiyasida,
// raqami bo'sh bo'lsa dastur beradi). Onaning xarid narxi ona va qo'zilarga
// teng bo'linadi - jami tannarx o'zgarmaydi, qo'zi tug'ilgan kunidan keyingi
// xarajatlardan o'z ulushini oladi.
async function nextLivestockAnimalTags(client, companyId, count) {
  const first = await nextLivestockAnimalTag(companyId);
  const match = /^(\D*)(\d+)$/.exec(first);
  return Array.from({ length: count }, (_, i) =>
    match ? match[1] + String(Number(match[2]) + i).padStart(match[2].length, '0') : `${first}-${i + 1}`
  );
}

app.put('/api/livestock-matings/:id/birth', requireAuth, requireDocPermission('edit'), async (req, res) => {
  const body = req.body || {};
  const lambs = Array.isArray(body.lambs) ? body.lambs : [];
  if (!body.birthDate) return res.status(400).json({ error: 'Tug‘ilgan sana kiritilishi shart.' });
  if (!lambs.length) return res.status(400).json({ error: 'Kamida bitta qo‘zi kiritilishi shart.' });
  if (lambs.some((l) => !['qoy', 'qochqor'].includes(l.sex))) return res.status(400).json({ error: 'Qo‘zining jinsi tanlanishi shart.' });
  if (lambs.some((l) => l.weight !== undefined && l.weight !== null && l.weight !== '' && !(Number(l.weight) > 0))) {
    return res.status(400).json({ error: 'Vazn noto‘g‘ri.' });
  }
  const mating = await matingBatchInScope(req, req.params.id);
  if (!mating) return res.status(404).json({ error: 'Topilmadi.' });
  if (mating.status !== 'pregnant') return res.status(400).json({ error: 'Bu yozuv allaqachon yakunlangan.' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const motherResult = await client.query(
      `SELECT ewe.id, ewe.tag_number, ewe.company_id, ewe.livestock_batch_id, ewe.purchase_cost, ewe.breed,
         ewe.livestock_sale_id, ewe.died_at
       FROM livestock_matings lm JOIN livestock_animals ewe ON ewe.id = lm.ewe_id
       WHERE lm.id = $1 FOR UPDATE OF lm, ewe`,
      [req.params.id]
    );
    const mother = motherResult.rows[0];
    if (mother.livestock_sale_id || mother.died_at) throw new LivestockUserError('Ona sotilgan yoki nobud bo‘lgan.');
    if (!mother.livestock_batch_id) throw new LivestockUserError('Ona hech qaysi partiyada emas.');
    const autoTags = await nextLivestockAnimalTags(client, mother.company_id, lambs.length);
    let autoIndex = 0;
    const motherCost = Number(mother.purchase_cost);
    const share = roundMoney(motherCost / (lambs.length + 1));
    await client.query(
      `UPDATE livestock_matings SET status = 'born', birth_date = $1, mother_cost_before = $2 WHERE id = $3`,
      [body.birthDate, motherCost, req.params.id]
    );
    await client.query('UPDATE livestock_animals SET purchase_cost = $1 WHERE id = $2', [
      roundMoney(motherCost - share * lambs.length),
      mother.id,
    ]);
    for (const lamb of lambs) {
      const tagNumber = String(lamb.tagNumber || '').trim() || autoTags[autoIndex++];
      await client.query(
        `INSERT INTO livestock_animals
           (company_id, livestock_batch_id, tag_number, name, sex, breed, color, arrival_date, birth_date, birth_weight,
            note, purchase_cost, livestock_mating_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8, $9, $10, $11, $12)`,
        [
          mother.company_id,
          mother.livestock_batch_id,
          tagNumber,
          String(lamb.name || '').trim() || `${mother.tag_number} qo‘zisi`,
          lamb.sex,
          String(lamb.breed || '').trim() || mother.breed,
          String(lamb.color || '').trim() || null,
          body.birthDate,
          lamb.weight ? Number(lamb.weight) : null,
          String(lamb.note || '').trim() || null,
          share,
          req.params.id,
        ]
      );
    }
    await syncLivestockBatchTotals(client, mother.livestock_batch_id);
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.code === '23505') {
      res.status(409).json({ error: 'Bu raqamli hayvon allaqachon bor.' });
      return;
    }
    sendLivestockReceiptError(res, error);
  } finally {
    client.release();
  }
});

// Qo'y bo'g'oz bo'lmay chiqdi yoki homila tushdi - ogohlantirishdan chiqadi.
app.put('/api/livestock-matings/:id/fail', requireAuth, requireDocPermission('edit'), async (req, res) => {
  const mating = await matingBatchInScope(req, req.params.id);
  if (!mating) return res.status(404).json({ error: 'Topilmadi.' });
  if (mating.status !== 'pregnant') return res.status(400).json({ error: 'Bu yozuv allaqachon yakunlangan.' });
  await pool.query(`UPDATE livestock_matings SET status = 'failed' WHERE id = $1`, [req.params.id]);
  res.json({ ok: true });
});

// Tug'ishni bekor qiladi: qo'zilar o'chadi, onaning narxi tiklanadi, yozuv
// yana "bo'g'oz" bo'ladi. Qo'zi sotilgan/nobud/qochirilgan bo'lsa - xato.
async function undoLivestockBirth(client, matingId) {
  const row = (
    await client.query(
      `SELECT lm.status, lm.mother_cost_before, ewe.id AS ewe_id, ewe.livestock_batch_id, ewe.livestock_sale_id, ewe.died_at
       FROM livestock_matings lm JOIN livestock_animals ewe ON ewe.id = lm.ewe_id
       WHERE lm.id = $1 FOR UPDATE OF lm`,
      [matingId]
    )
  ).rows[0];
  if (!row || row.status !== 'born') return row;
  const lambIds = (
    await client.query('SELECT id FROM livestock_animals WHERE livestock_mating_id = $1 FOR UPDATE', [matingId])
  ).rows.map((r) => r.id);
  await assertAnimalsDetachable(client, lambIds);
  if (row.livestock_sale_id || row.died_at) throw new LivestockUserError('Ona sotilgan yoki nobud bo‘lgan, tug‘ishni bekor qilib bo‘lmaydi.');
  // Qo'zi kartasi o'chadi - unga qo'lda bog'langan avlod jim yo'qolmasin.
  const linked = await client.query(
    'SELECT EXISTS (SELECT 1 FROM livestock_animals WHERE mother_id = ANY($1::int[]) OR father_id = ANY($1::int[])) AS linked',
    [lambIds]
  );
  if (linked.rows[0].linked) {
    throw new LivestockUserError('Qo‘zilardan biri shajarada boshqa hayvonning onasi yoki otasi, tug‘ishni bekor qilib bo‘lmaydi.');
  }
  await client.query('DELETE FROM livestock_animals WHERE livestock_mating_id = $1', [matingId]);
  if (row.mother_cost_before !== null) {
    await client.query('UPDATE livestock_animals SET purchase_cost = $1 WHERE id = $2', [row.mother_cost_before, row.ewe_id]);
  }
  await client.query(
    `UPDATE livestock_matings SET status = 'pregnant', birth_date = NULL, mother_cost_before = NULL WHERE id = $1`,
    [matingId]
  );
  if (row.livestock_batch_id) await syncLivestockBatchTotals(client, row.livestock_batch_id);
  return row;
}

app.delete('/api/livestock-matings/:id', requireAuth, requireDocPermission('delete'), async (req, res) => {
  if (!(await matingBatchInScope(req, req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await undoLivestockBirth(client, req.params.id);
    await client.query('DELETE FROM livestock_matings WHERE id = $1', [req.params.id]);
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (error) {
    await client.query('ROLLBACK');
    sendLivestockReceiptError(res, error);
  } finally {
    client.release();
  }
});

// Hujjatlar > Tug'ish o'chirilganda faqat tug'ish bekor bo'ladi, qochirish
// yozuvi (bo'g'oz) qoladi.
app.delete('/api/livestock-matings/:id/birth', requireAuth, requireDocPermission('delete'), async (req, res) => {
  const mating = await matingBatchInScope(req, req.params.id);
  if (!mating) return res.status(404).json({ error: 'Topilmadi.' });
  if (mating.status !== 'born') return res.status(400).json({ error: 'Bu qo‘y hali tug‘magan.' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await undoLivestockBirth(client, req.params.id);
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (error) {
    await client.query('ROLLBACK');
    sendLivestockReceiptError(res, error);
  } finally {
    client.release();
  }
});

// Nobud bo'lish: hayvon partiyada qoladi (tarix uchun), lekin zaxiradan
// chiqadi va tannarxi shu kuni zarar bo'ladi. Faqat hamma boshi hayvon
// kartasi bo'lgan partiyada (eski raqamsiz boshlar bo'lsa tannarx partiya
// bo'yicha, alohida hayvonniki emas).
app.put('/api/livestock-batches/:id/animals/death', requireAuth, requireDocPermission('edit'), async (req, res) => {
  const body = req.body || {};
  const animalIds = normalizeAnimalIds(body.animalIds);
  if (!animalIds.length) return res.status(400).json({ error: 'Hayvon tanlanishi shart.' });
  if (!body.diedAt) return res.status(400).json({ error: 'Sana kiritilishi shart.' });
  if (!(await recordRegionInScope(req, 'livestock_batches', req.params.id))) {
    return res.status(404).json({ error: 'Topilmadi.' });
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const legacy = await client.query(
      'SELECT COALESCE(SUM(legacy_head_count), 0)::int AS heads FROM livestock_receipts WHERE livestock_batch_id = $1',
      [req.params.id]
    );
    if (legacy.rows[0].heads > 0) {
      throw new LivestockUserError('Partiyada eski raqamsiz boshlar bor: avval Hayvon kirimida ularni hayvon bilan almashtiring.');
    }
    const animals = await client.query(
      `SELECT la.id, COALESCE(lr.transaction_date, la.birth_date) AS received_on
       FROM livestock_animals la LEFT JOIN livestock_receipts lr ON lr.id = la.livestock_receipt_id
       WHERE la.id = ANY($1::int[]) AND la.livestock_batch_id = $2 AND la.livestock_sale_id IS NULL AND la.died_at IS NULL
       FOR UPDATE OF la`,
      [animalIds, req.params.id]
    );
    if (animals.rows.length !== animalIds.length) {
      throw new LivestockUserError('Tanlanganlar orasida sotilgan yoki allaqachon nobud bo‘lgan hayvon bor.');
    }
    await client.query(
      `UPDATE livestock_animals SET died_at = $1, death_note = $2, on_pasture = false WHERE id = ANY($3::int[])`,
      [body.diedAt, String(body.note || '').trim() || null, animalIds]
    );
    // Bo'g'oz qo'y nobud bo'lsa, qochirish yozuvi bekor bo'ladi.
    await client.query(`UPDATE livestock_matings SET status = 'failed' WHERE ewe_id = ANY($1::int[]) AND status = 'pregnant'`, [animalIds]);
    await syncLivestockBatchTotals(client, req.params.id);
    await client.query('COMMIT');
    res.json({ updated: animalIds.length });
  } catch (error) {
    await client.query('ROLLBACK');
    sendLivestockReceiptError(res, error);
  } finally {
    client.release();
  }
});

app.delete('/api/livestock-batches/:id/animals/:animalId/death', requireAuth, requireDocPermission('edit'), async (req, res) => {
  if (!(await recordRegionInScope(req, 'livestock_batches', req.params.id))) {
    return res.status(404).json({ error: 'Topilmadi.' });
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `UPDATE livestock_animals SET died_at = NULL, death_note = NULL
       WHERE id = $1 AND livestock_batch_id = $2 AND died_at IS NOT NULL`,
      [req.params.animalId, req.params.id]
    );
    if (!result.rowCount) throw new LivestockUserError('Hayvon topilmadi yoki nobud deb belgilanmagan.');
    await syncLivestockBatchTotals(client, req.params.id);
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (error) {
    await client.query('ROLLBACK');
    sendLivestockReceiptError(res, error);
  } finally {
    client.release();
  }
});

// Hayvonlar hisoboti: har bir hayvonning tannarxi (xarid + xarajat ulushi),
// sotuv va foyda (nobud bo'lsa - zarar), nechta tug'gani va qo'zilari
// (qo'chqor bo'lsa - nechta qo'zi otasi). Summalar partiya valyutasida.
app.get('/api/reports/livestock-animals', requireAuth, async (req, res) => {
  const regionScope = regionScopeSql(req, 'lb.region_id', 1);
  const result = await pool.query(
    `SELECT la.id, la.tag_number, la.name, la.sex, la.breed, la.color,
       lb.id AS livestock_batch_id, lb.animal_name AS batch_name, lb.currency_id, c.name AS currency_name,
       la.livestock_mating_id IS NOT NULL AS is_lamb, mother.tag_number AS mother_tag,
       to_char(COALESCE(lr.transaction_date, la.birth_date, la.arrival_date), 'YYYY-MM-DD') AS arrived_on,
       to_char(la.died_at, 'YYYY-MM-DD') AS died_at, la.livestock_sale_id IS NOT NULL AS is_sold,
       to_char(ls.transaction_date, 'YYYY-MM-DD') AS sold_on,
       la.purchase_cost, COALESCE(shares.total, 0) AS expense_cost,
       la.purchase_cost + COALESCE(shares.total, 0) AS total_cost, la.sale_price,
       CASE
         WHEN la.livestock_sale_id IS NOT NULL THEN la.sale_price - la.purchase_cost - COALESCE(shares.total, 0)
         WHEN la.died_at IS NOT NULL THEN -(la.purchase_cost + COALESCE(shares.total, 0))
       END AS profit,
       (SELECT COUNT(*)::int FROM livestock_matings m WHERE m.ewe_id = la.id AND m.status = 'born') AS birth_count,
       (SELECT COUNT(*)::int FROM livestock_animals lamb JOIN livestock_matings m ON m.id = lamb.livestock_mating_id
        WHERE m.ewe_id = la.id) AS lamb_count,
       (SELECT COUNT(*)::int FROM livestock_animals lamb JOIN livestock_matings m ON m.id = lamb.livestock_mating_id
        WHERE m.ram_id = la.id) AS sired_count,
       EXISTS (SELECT 1 FROM livestock_matings m WHERE m.ewe_id = la.id AND m.status = 'pregnant') AS is_pregnant
     FROM livestock_animals la
     JOIN livestock_batches lb ON lb.id = la.livestock_batch_id
     JOIN currencies c ON c.id = lb.currency_id
     LEFT JOIN livestock_receipts lr ON lr.id = la.livestock_receipt_id
     LEFT JOIN livestock_sales ls ON ls.id = la.livestock_sale_id
     LEFT JOIN livestock_matings born ON born.id = la.livestock_mating_id
     LEFT JOIN livestock_animals mother ON mother.id = born.ewe_id
     LEFT JOIN (
       SELECT sh.animal_id, SUM(sh.share) AS total FROM (${LIVESTOCK_ANIMAL_SHARES_SQL}) sh GROUP BY sh.animal_id
     ) shares ON shares.animal_id = la.id
     WHERE ${regionScope.sql}
     ORDER BY lb.animal_name, length(la.tag_number), la.tag_number`,
    regionScope.params
  );
  res.json(result.rows);
});

// Ko'payish hisoboti: har bir qo'y bo'yicha qochirishlar, tug'ishlar,
// qo'zilar soni, oxirgi qochirish va kutilayotgan tug'ish.
app.get('/api/reports/livestock-breeding', requireAuth, async (req, res) => {
  const regionScope = regionScopeSql(req, 'lb.region_id', 1);
  const result = await pool.query(
    `SELECT ewe.id, ewe.tag_number, ewe.name, ewe.breed, lb.id AS livestock_batch_id, lb.animal_name AS batch_name,
       to_char(ewe.died_at, 'YYYY-MM-DD') AS died_at, ewe.livestock_sale_id IS NOT NULL AS is_sold,
       ewe.livestock_mating_id IS NOT NULL AS is_lamb,
       COUNT(lm.id)::int AS mating_count,
       COUNT(lm.id) FILTER (WHERE lm.status = 'born')::int AS birth_count,
       COUNT(lm.id) FILTER (WHERE lm.status = 'failed')::int AS failed_count,
       (SELECT COUNT(*)::int FROM livestock_animals lamb JOIN livestock_matings m2 ON m2.id = lamb.livestock_mating_id
        WHERE m2.ewe_id = ewe.id) AS lamb_count,
       to_char(MAX(lm.mating_date), 'YYYY-MM-DD') AS last_mating_date,
       to_char(MAX(lm.birth_date), 'YYYY-MM-DD') AS last_birth_date,
       to_char(MIN(lm.expected_birth_date) FILTER (WHERE lm.status = 'pregnant'), 'YYYY-MM-DD') AS expected_birth_date,
       (SELECT ram.tag_number FROM livestock_matings m3 LEFT JOIN livestock_animals ram ON ram.id = m3.ram_id
        WHERE m3.ewe_id = ewe.id ORDER BY m3.mating_date DESC, m3.id DESC LIMIT 1) AS last_ram_tag
     FROM livestock_animals ewe
     JOIN livestock_batches lb ON lb.id = ewe.livestock_batch_id
     LEFT JOIN livestock_matings lm ON lm.ewe_id = ewe.id
     WHERE ewe.sex = 'qoy' AND ${regionScope.sql}
     GROUP BY ewe.id, lb.id
     ORDER BY lb.animal_name, length(ewe.tag_number), ewe.tag_number`,
    regionScope.params
  );
  res.json(result.rows);
});

// Dashboard ogohlantirishi: tug'ishiga 7 kun yoki kamroq qolgan (sanasi
// o'tib ketganlar ham) bo'g'oz qo'ylar.
const LIVESTOCK_BIRTH_ALERT_DAYS = 7;

app.get('/api/livestock-birth-alerts', requireAuth, async (req, res) => {
  const regionScope = regionScopeSql(req, 'lb.region_id', 2);
  const result = await pool.query(
    `SELECT lm.id, ewe.tag_number AS ewe_tag, ram.tag_number AS ram_tag, lb.id AS livestock_batch_id, lb.animal_name,
       to_char(lm.expected_birth_date, 'YYYY-MM-DD') AS expected_birth_date,
       (lm.expected_birth_date - CURRENT_DATE)::int AS days_left
     FROM livestock_matings lm
     JOIN livestock_animals ewe ON ewe.id = lm.ewe_id
     LEFT JOIN livestock_animals ram ON ram.id = lm.ram_id
     JOIN livestock_batches lb ON lb.id = ewe.livestock_batch_id
     WHERE lm.status = 'pregnant' AND ewe.livestock_sale_id IS NULL AND ewe.died_at IS NULL
       AND lm.expected_birth_date <= CURRENT_DATE + $1::int AND ${regionScope.sql}
     ORDER BY lm.expected_birth_date, lm.id`,
    [LIVESTOCK_BIRTH_ALERT_DAYS, ...regionScope.params]
  );
  res.json(result.rows);
});

// Partiya tafsiloti: tannarx tarkibi (xarid + xarajat turlari bo'yicha +
// mahsulot xarajatlari bo'yicha), sotuv jami va bosh boshiga ko'rsatkichlar.
app.get('/api/livestock-batches/:id/summary', requireAuth, async (req, res) => {
  if (!(await recordRegionInScope(req, 'livestock_batches', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  const batchResult = await pool.query(
    `SELECT lb.*, w.name AS warehouse_name, rg.name AS region_name, c.name AS currency_name,
       (SELECT string_agg(DISTINCT rs.name, ', ') FROM livestock_receipts lr JOIN suppliers rs ON rs.id = lr.supplier_id
        WHERE lr.livestock_batch_id = lb.id) AS supplier_name
     FROM livestock_batches lb
     JOIN warehouses w ON w.id = lb.warehouse_id
     JOIN regions rg ON rg.id = lb.region_id
     JOIN currencies c ON c.id = lb.currency_id
     WHERE lb.id = $1`,
    [req.params.id]
  );
  const batch = batchResult.rows[0];
  if (!batch) {
    res.status(404).json({ error: 'Partiya topilmadi.' });
    return;
  }

  const expenseBreakdown = (
    await pool.query(
      `SELECT et.name AS label, SUM(lea.amount) AS amount
       FROM livestock_expense_allocations lea
       JOIN livestock_expenses le ON le.id = lea.livestock_expense_id
       JOIN expense_types et ON et.id = le.expense_type_id
       WHERE lea.livestock_batch_id = $1
       GROUP BY et.name
       ORDER BY et.name`,
      [req.params.id]
    )
  ).rows;

  const productExpenseBreakdown = (
    await pool.query(
      `SELECT p.name AS label, SUM(lpea.amount) AS amount
       FROM livestock_product_expense_allocations lpea
       JOIN livestock_product_expenses lpe ON lpe.id = lpea.livestock_product_expense_id
       JOIN products p ON p.id = lpe.product_id
       WHERE lpea.livestock_batch_id = $1
       GROUP BY p.name
       ORDER BY p.name`,
      [req.params.id]
    )
  ).rows;

  const expenseTotal = expenseBreakdown.reduce((s, r) => s + Number(r.amount), 0);
  const productExpenseTotal = productExpenseBreakdown.reduce((s, r) => s + Number(r.amount), 0);
  const totalExpense = roundMoney(Number(batch.purchase_amount) + expenseTotal + productExpenseTotal);

  const salesResult = await pool.query(
    `SELECT COALESCE(SUM(sale_amount), 0) AS total_sale, COALESCE(SUM(head_count), 0) AS sold_head_count
     FROM livestock_sales WHERE livestock_batch_id = $1`,
    [req.params.id]
  );
  const totalSale = Number(salesResult.rows[0].total_sale);

  let grazingLogs = [];
  if (batch.batch_type === 'yaylov') {
    const logsResult = await pool.query(
      `SELECT lgl.id, lgl.log_date, lgl.session, lgl.hours,
        COALESCE((SELECT json_agg(h.herder_name ORDER BY h.id) FROM livestock_grazing_log_herders h WHERE h.livestock_grazing_log_id = lgl.id), '[]'::json) AS herders
       FROM livestock_grazing_logs lgl
       WHERE lgl.livestock_batch_id = $1
       ORDER BY lgl.log_date DESC, lgl.session`,
      [req.params.id]
    );
    grazingLogs = logsResult.rows;
  }
  const totalHours = grazingLogs.reduce((s, r) => s + Number(r.hours), 0);

  res.json({
    batch,
    animalCost: Number(batch.purchase_amount),
    expenseBreakdown,
    productExpenseBreakdown,
    totalExpense,
    expensePerHead: batch.head_count > 0 ? roundMoney(totalExpense / batch.head_count) : 0,
    totalSale,
    salePerHead: batch.head_count > 0 ? roundMoney(totalSale / batch.head_count) : 0,
    grazingLogs,
    totalGrazingHours: totalHours,
  });
});

// Partiya xarajati (pul): bitta Xarajat turi, bir nechta aktiv partiyaga
// taqsimlanadi (teng yoki bosh soniga proporsional).
app.get('/api/livestock-expenses', requireAuth, async (req, res) => {
  const scope = regionScopeSql(req, 'le.region_id', 1);
  const result = await pool.query(
    `SELECT le.*, et.name AS expense_type_name, en.name AS expense_name_name, rg.name AS region_name, leb.company_id, cr.name AS cash_register_name,
      COALESCE((SELECT json_agg(json_build_object('batchId', lea.livestock_batch_id, 'amount', lea.amount)) FROM livestock_expense_allocations lea WHERE lea.livestock_expense_id = le.id), '[]'::json) AS allocations
     FROM livestock_expenses le
     JOIN expense_types et ON et.id = le.expense_type_id
     LEFT JOIN expense_names en ON en.id = le.expense_name_id
     JOIN regions rg ON rg.id = le.region_id
     JOIN branches leb ON leb.id = rg.branch_id
     LEFT JOIN cash_registers cr ON cr.id = le.cash_register_id
     WHERE ${scope.sql}
     ORDER BY le.transaction_date DESC, le.id DESC`,
    scope.params
  );
  res.json(result.rows);
});

app.post('/api/livestock-expenses', requireAuth, requireDocPermission('create'), async (req, res) => {
  const body = req.body || {};
  const { transactionDate, regionId, expenseTypeId, cashRegisterId, totalAmount, splitMethod, batchIds } = body;
  if (!transactionDate) return res.status(400).json({ error: 'Sana kiritilishi shart.' });
  if (!regionId) return res.status(400).json({ error: 'Hudud tanlanishi shart.' });
  if (!expenseTypeId) return res.status(400).json({ error: 'Xarajat turi tanlanishi shart.' });
  if (!cashRegisterId) return res.status(400).json({ error: 'Kassa tanlanishi shart.' });
  if (!totalAmount || Number(totalAmount) <= 0) return res.status(400).json({ error: 'Summa noto‘g‘ri.' });
  if (!['equal', 'per_head'].includes(splitMethod)) return res.status(400).json({ error: 'Taqsimlash usuli tanlanishi shart.' });
  if (!Array.isArray(batchIds) || batchIds.length === 0) return res.status(400).json({ error: 'Kamida bitta partiya tanlanishi shart.' });
  if (!(await isCashRegisterAllowedForUser(req.session.userId, cashRegisterId))) {
    return res.status(403).json({ error: 'Bu kassadan foydalanish huquqingiz yo‘q.' });
  }
  if (!regionIdInScope(req, regionId)) {
    return res.status(403).json({ error: 'Bu Hudud sizning kompaniyangizga tegishli emas.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const batches = await loadActiveBatchesForRegion(client, regionId, batchIds);
    if (batches.length !== batchIds.length) {
      throw Object.assign(new Error('Tanlangan partiyalardan biri aktiv emas yoki shu Hududga tegishli emas.'), { userError: true });
    }
    const allocations = await computeBatchCurrencyAllocations(client, totalAmount, cashRegisterId, batches, splitMethod, transactionDate, req.userCompanyId);
    const invoiceNumber = isValidInvoiceNumber(body.invoiceNumber) ? body.invoiceNumber : await getNextLivestockExpenseInvoiceNumber();

    const cashTransactionResult = await client.query(
      `INSERT INTO cash_transactions (doc_type, transaction_date, cash_register_id, region_id, expense_type_id, expense_name_id, amount, note, invoice_number)
       VALUES ('chiqim', $1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [transactionDate, cashRegisterId, regionId, expenseTypeId, body.expenseNameId || null, totalAmount, body.note || null, await getNextExpenseInvoiceNumber()]
    );
    const cashTransactionId = cashTransactionResult.rows[0].id;

    const result = await client.query(
      `INSERT INTO livestock_expenses (invoice_number, transaction_date, region_id, expense_type_id, expense_name_id, total_amount, split_method, note, cash_register_id, cash_transaction_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
      [invoiceNumber, transactionDate, regionId, expenseTypeId, body.expenseNameId || null, totalAmount, splitMethod, body.note || null, cashRegisterId, cashTransactionId]
    );
    const livestockExpenseId = result.rows[0].id;
    for (let i = 0; i < batches.length; i += 1) {
      await client.query(
        `INSERT INTO livestock_expense_allocations (livestock_expense_id, livestock_batch_id, amount) VALUES ($1,$2,$3)`,
        [livestockExpenseId, batches[i].id, allocations[i]]
      );
    }
    await client.query('COMMIT');
    res.status(201).json({ id: livestockExpenseId, invoiceNumber });
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.userError) {
      res.status(400).json({ error: error.message });
      return;
    }
    handleDbError(res, error);
  } finally {
    client.release();
  }
});

app.put('/api/livestock-expenses/:id', requireAuth, requireDocPermission('edit'), async (req, res) => {
  const body = req.body || {};
  const { transactionDate, regionId, expenseTypeId, cashRegisterId, totalAmount, splitMethod, batchIds } = body;
  if (!transactionDate) return res.status(400).json({ error: 'Sana kiritilishi shart.' });
  if (!regionId) return res.status(400).json({ error: 'Hudud tanlanishi shart.' });
  if (!expenseTypeId) return res.status(400).json({ error: 'Xarajat turi tanlanishi shart.' });
  if (!cashRegisterId) return res.status(400).json({ error: 'Kassa tanlanishi shart.' });
  if (!totalAmount || Number(totalAmount) <= 0) return res.status(400).json({ error: 'Summa noto‘g‘ri.' });
  if (!['equal', 'per_head'].includes(splitMethod)) return res.status(400).json({ error: 'Taqsimlash usuli tanlanishi shart.' });
  if (!Array.isArray(batchIds) || batchIds.length === 0) return res.status(400).json({ error: 'Kamida bitta partiya tanlanishi shart.' });
  if (
    !(await isCashRegisterAllowedForUser(req.session.userId, cashRegisterId)) ||
    !(await isExistingLinkedTransactionAllowed(req.session.userId, 'livestock_expenses', req.params.id))
  ) {
    return res.status(403).json({ error: 'Bu kassadan foydalanish huquqingiz yo‘q.' });
  }
  if (!(await recordRegionInScope(req, 'livestock_expenses', req.params.id))) {
    return res.status(404).json({ error: 'Topilmadi.' });
  }
  if (!regionIdInScope(req, regionId)) {
    return res.status(403).json({ error: 'Bu Hudud sizning kompaniyangizga tegishli emas.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query('SELECT cash_transaction_id FROM livestock_expenses WHERE id = $1 FOR UPDATE', [
      req.params.id,
    ]);
    if (!existing.rows.length) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'Hujjat topilmadi.' });
      return;
    }
    const batches = await loadActiveBatchesForRegion(client, regionId, batchIds);
    if (batches.length !== batchIds.length) {
      throw Object.assign(new Error('Tanlangan partiyalardan biri aktiv emas yoki shu Hududga tegishli emas.'), { userError: true });
    }
    const allocations = await computeBatchCurrencyAllocations(client, totalAmount, cashRegisterId, batches, splitMethod, transactionDate, req.userCompanyId);

    await client.query(
      `UPDATE livestock_expenses SET
        transaction_date = $1, region_id = $2, expense_type_id = $3, expense_name_id = $4,
        total_amount = $5, split_method = $6, note = $7, cash_register_id = $8
       WHERE id = $9`,
      [transactionDate, regionId, expenseTypeId, body.expenseNameId || null, totalAmount, splitMethod, body.note || null, cashRegisterId, req.params.id]
    );

    const cashTransactionId = existing.rows[0].cash_transaction_id;
    if (cashTransactionId) {
      await client.query(
        `UPDATE cash_transactions SET
          transaction_date = $1, cash_register_id = $2, region_id = $3, expense_type_id = $4, expense_name_id = $5, amount = $6, note = $7
         WHERE id = $8`,
        [transactionDate, cashRegisterId, regionId, expenseTypeId, body.expenseNameId || null, totalAmount, body.note || null, cashTransactionId]
      );
    }

    await client.query('DELETE FROM livestock_expense_allocations WHERE livestock_expense_id = $1', [req.params.id]);
    for (let i = 0; i < batches.length; i += 1) {
      await client.query(
        `INSERT INTO livestock_expense_allocations (livestock_expense_id, livestock_batch_id, amount) VALUES ($1,$2,$3)`,
        [req.params.id, batches[i].id, allocations[i]]
      );
    }
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.userError) {
      res.status(400).json({ error: error.message });
      return;
    }
    handleDbError(res, error);
  } finally {
    client.release();
  }
});

app.delete('/api/livestock-expenses/:id', requireAuth, requireDocPermission('delete'), async (req, res) => {
  if (!(await isExistingLinkedTransactionAllowed(req.session.userId, 'livestock_expenses', req.params.id))) {
    res.status(403).json({ error: 'Bu kassadan foydalanish huquqingiz yo‘q.' });
    return;
  }
  if (!(await recordRegionInScope(req, 'livestock_expenses', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query('SELECT cash_transaction_id FROM livestock_expenses WHERE id = $1', [req.params.id]);
    await client.query('DELETE FROM livestock_expenses WHERE id = $1', [req.params.id]);
    if (existing.rows[0]?.cash_transaction_id) {
      await client.query('DELETE FROM cash_transactions WHERE id = $1', [existing.rows[0].cash_transaction_id]);
    }
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (error) {
    await client.query('ROLLBACK');
    handleDbError(res, error);
  } finally {
    client.release();
  }
});

// ---------- Yuk tashish: Reys (kirim) va Reys rasxodi ----------
// Xuddi Partiya xarajati (livestock_expenses) kabi - har biri o'z
// cash_transactions yozuvini yaratadi va cash_transaction_id orqali unga
// bog'lanadi (computeEquityComponents() shu yozuvlarni umumiy kirim/rasxod
// to'plamlaridan chiqarib, alohida "cargoProfit" to'plami orqali hisoblaydi -
// to'liq izoh shu funksiya ustida). Reys rasxodi mavjud Xarajat hujjatiga
// (cash_transactions/expense_type_id/expense_name_id) TEGMAYDI - faqat
// expense_types/expense_names ro'yxatlaridan reference sifatida foydalanadi.

app.get('/api/cargo-trips', requireAuth, async (req, res) => {
  const scope = regionScopeSql(req, 'cgt.region_id', 1);
  const result = await pool.query(
    `SELECT cgt.id, cgt.invoice_number, cgt.transaction_date, cgt.region_id, r.name AS region_name,
       cgt.cash_register_id, cr.name AS cash_register_name, cur.name AS currency_name, cgtb.company_id,
       cgt.amount, cgt.note,
       COALESCE((SELECT SUM(cte.amount) FROM cargo_trip_expenses cte WHERE cte.cargo_trip_id = cgt.id), 0) AS expense_total
     FROM cargo_trips cgt
     JOIN regions r ON r.id = cgt.region_id
     JOIN branches cgtb ON cgtb.id = r.branch_id
     LEFT JOIN cash_registers cr ON cr.id = cgt.cash_register_id
     LEFT JOIN currencies cur ON cur.id = cr.currency_id
     WHERE ${scope.sql}
     ORDER BY cgt.transaction_date DESC, cgt.id DESC`,
    scope.params
  );
  res.json(result.rows);
});

app.post('/api/cargo-trips', requireAuth, requireDocPermission('create'), async (req, res) => {
  const body = req.body || {};
  const { transactionDate, regionId, cashRegisterId, amount } = body;
  if (!transactionDate) return res.status(400).json({ error: 'Sana kiritilishi shart.' });
  if (!regionId) return res.status(400).json({ error: 'Hudud tanlanishi shart.' });
  if (!cashRegisterId) return res.status(400).json({ error: 'Kassa tanlanishi shart.' });
  if (!amount || Number(amount) <= 0) return res.status(400).json({ error: 'Summa noto‘g‘ri.' });
  if (!(await isCashRegisterAllowedForUser(req.session.userId, cashRegisterId))) {
    return res.status(403).json({ error: 'Bu kassadan foydalanish huquqingiz yo‘q.' });
  }
  if (!regionIdInScope(req, regionId)) {
    return res.status(403).json({ error: 'Bu Hudud sizning kompaniyangizga tegishli emas.' });
  }
  if (!(await cashRegisterInScope(req, cashRegisterId))) {
    return res.status(403).json({ error: 'Bu Kassa sizning kompaniyangizga tegishli emas.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const invoiceNumber = isValidInvoiceNumber(body.invoiceNumber) ? body.invoiceNumber : await getNextCargoTripInvoiceNumber();

    const cashTransactionResult = await client.query(
      `INSERT INTO cash_transactions (doc_type, transaction_date, cash_register_id, region_id, amount, note, invoice_number)
       VALUES ('kirim', $1, $2, $3, $4, $5, $6) RETURNING id`,
      [transactionDate, cashRegisterId, regionId, amount, body.note || null, await getNextExpenseInvoiceNumber()]
    );
    const cashTransactionId = cashTransactionResult.rows[0].id;

    const result = await client.query(
      `INSERT INTO cargo_trips (invoice_number, transaction_date, region_id, cash_register_id, amount, note, cash_transaction_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
      [invoiceNumber, transactionDate, regionId, cashRegisterId, amount, body.note || null, cashTransactionId]
    );
    await client.query('COMMIT');
    res.status(201).json({ id: result.rows[0].id, invoiceNumber });
  } catch (error) {
    await client.query('ROLLBACK');
    handleDbError(res, error);
  } finally {
    client.release();
  }
});

app.put('/api/cargo-trips/:id', requireAuth, requireDocPermission('edit'), async (req, res) => {
  const body = req.body || {};
  const { transactionDate, regionId, cashRegisterId, amount } = body;
  if (!transactionDate) return res.status(400).json({ error: 'Sana kiritilishi shart.' });
  if (!regionId) return res.status(400).json({ error: 'Hudud tanlanishi shart.' });
  if (!cashRegisterId) return res.status(400).json({ error: 'Kassa tanlanishi shart.' });
  if (!amount || Number(amount) <= 0) return res.status(400).json({ error: 'Summa noto‘g‘ri.' });
  if (
    !(await isCashRegisterAllowedForUser(req.session.userId, cashRegisterId)) ||
    !(await isExistingLinkedTransactionAllowed(req.session.userId, 'cargo_trips', req.params.id))
  ) {
    return res.status(403).json({ error: 'Bu kassadan foydalanish huquqingiz yo‘q.' });
  }
  if (!(await recordRegionInScope(req, 'cargo_trips', req.params.id))) {
    return res.status(404).json({ error: 'Topilmadi.' });
  }
  if (!regionIdInScope(req, regionId)) {
    return res.status(403).json({ error: 'Bu Hudud sizning kompaniyangizga tegishli emas.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query('SELECT cash_transaction_id FROM cargo_trips WHERE id = $1 FOR UPDATE', [req.params.id]);
    if (!existing.rows.length) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'Hujjat topilmadi.' });
      return;
    }
    await client.query(
      `UPDATE cargo_trips SET transaction_date = $1, region_id = $2, cash_register_id = $3, amount = $4, note = $5 WHERE id = $6`,
      [transactionDate, regionId, cashRegisterId, amount, body.note || null, req.params.id]
    );
    const cashTransactionId = existing.rows[0].cash_transaction_id;
    if (cashTransactionId) {
      await client.query(
        `UPDATE cash_transactions SET transaction_date = $1, cash_register_id = $2, region_id = $3, amount = $4, note = $5 WHERE id = $6`,
        [transactionDate, cashRegisterId, regionId, amount, body.note || null, cashTransactionId]
      );
    }
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (error) {
    await client.query('ROLLBACK');
    handleDbError(res, error);
  } finally {
    client.release();
  }
});

app.delete('/api/cargo-trips/:id', requireAuth, requireDocPermission('delete'), async (req, res) => {
  if (!(await isExistingLinkedTransactionAllowed(req.session.userId, 'cargo_trips', req.params.id))) {
    res.status(403).json({ error: 'Bu kassadan foydalanish huquqingiz yo‘q.' });
    return;
  }
  if (!(await recordRegionInScope(req, 'cargo_trips', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query('SELECT cash_transaction_id FROM cargo_trips WHERE id = $1', [req.params.id]);
    await client.query('DELETE FROM cargo_trips WHERE id = $1', [req.params.id]);
    if (existing.rows[0]?.cash_transaction_id) {
      await client.query('DELETE FROM cash_transactions WHERE id = $1', [existing.rows[0].cash_transaction_id]);
    }
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (error) {
    await client.query('ROLLBACK');
    // Reysga bog'langan Reys rasxodi(lari) bo'lsa, cargo_trips.id ON DELETE
    // RESTRICT tufayli xato qaytadi - foydalanuvchiga tushunarli xabar.
    if (error.code === '23503') {
      res.status(409).json({ error: 'Bu reysga rasxod(lar) bog\'langan, avval ularni o\'chiring.' });
      return;
    }
    handleDbError(res, error);
  } finally {
    client.release();
  }
});

app.get('/api/cargo-trip-expenses', requireAuth, async (req, res) => {
  const scope = regionScopeSql(req, 'cte.region_id', 1);
  const result = await pool.query(
    `SELECT cte.id, cte.invoice_number, cte.transaction_date, cte.region_id, r.name AS region_name,
       cte.cash_register_id, cr.name AS cash_register_name, cur.name AS currency_name, cteb.company_id,
       cte.cargo_trip_id, cgt.invoice_number AS cargo_trip_invoice_number,
       cte.expense_type_id, et.name AS expense_type_name, cte.expense_name_id, en.name AS expense_name_name,
       cte.amount, cte.note
     FROM cargo_trip_expenses cte
     JOIN regions r ON r.id = cte.region_id
     JOIN branches cteb ON cteb.id = r.branch_id
     JOIN cargo_trips cgt ON cgt.id = cte.cargo_trip_id
     JOIN expense_types et ON et.id = cte.expense_type_id
     LEFT JOIN expense_names en ON en.id = cte.expense_name_id
     LEFT JOIN cash_registers cr ON cr.id = cte.cash_register_id
     LEFT JOIN currencies cur ON cur.id = cr.currency_id
     WHERE ${scope.sql}
     ORDER BY cte.transaction_date DESC, cte.id DESC`,
    scope.params
  );
  res.json(result.rows);
});

app.post('/api/cargo-trip-expenses', requireAuth, requireDocPermission('create'), async (req, res) => {
  const body = req.body || {};
  const { transactionDate, regionId, cargoTripId, expenseTypeId, cashRegisterId, amount } = body;
  if (!transactionDate) return res.status(400).json({ error: 'Sana kiritilishi shart.' });
  if (!regionId) return res.status(400).json({ error: 'Hudud tanlanishi shart.' });
  if (!cargoTripId) return res.status(400).json({ error: 'Reys (Faktura raqami) tanlanishi shart.' });
  if (!expenseTypeId) return res.status(400).json({ error: 'Xarajat turi tanlanishi shart.' });
  if (!cashRegisterId) return res.status(400).json({ error: 'Kassa tanlanishi shart.' });
  if (!amount || Number(amount) <= 0) return res.status(400).json({ error: 'Summa noto‘g‘ri.' });
  if (!(await isCashRegisterAllowedForUser(req.session.userId, cashRegisterId))) {
    return res.status(403).json({ error: 'Bu kassadan foydalanish huquqingiz yo‘q.' });
  }
  if (!regionIdInScope(req, regionId)) {
    return res.status(403).json({ error: 'Bu Hudud sizning kompaniyangizga tegishli emas.' });
  }
  if (!(await cashRegisterInScope(req, cashRegisterId))) {
    return res.status(403).json({ error: 'Bu Kassa sizning kompaniyangizga tegishli emas.' });
  }
  if (!(await recordRegionInScope(req, 'cargo_trips', cargoTripId))) {
    return res.status(403).json({ error: 'Bu Reys sizning kompaniyangizga tegishli emas.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const invoiceNumber = isValidInvoiceNumber(body.invoiceNumber) ? body.invoiceNumber : await getNextCargoTripExpenseInvoiceNumber();

    const cashTransactionResult = await client.query(
      `INSERT INTO cash_transactions (doc_type, transaction_date, cash_register_id, region_id, expense_type_id, expense_name_id, amount, note, invoice_number)
       VALUES ('chiqim', $1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [transactionDate, cashRegisterId, regionId, expenseTypeId, body.expenseNameId || null, amount, body.note || null, await getNextExpenseInvoiceNumber()]
    );
    const cashTransactionId = cashTransactionResult.rows[0].id;

    const result = await client.query(
      `INSERT INTO cargo_trip_expenses (invoice_number, transaction_date, region_id, cargo_trip_id, expense_type_id, expense_name_id, cash_register_id, amount, note, cash_transaction_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
      [invoiceNumber, transactionDate, regionId, cargoTripId, expenseTypeId, body.expenseNameId || null, cashRegisterId, amount, body.note || null, cashTransactionId]
    );
    await client.query('COMMIT');
    res.status(201).json({ id: result.rows[0].id, invoiceNumber });
  } catch (error) {
    await client.query('ROLLBACK');
    handleDbError(res, error);
  } finally {
    client.release();
  }
});

app.put('/api/cargo-trip-expenses/:id', requireAuth, requireDocPermission('edit'), async (req, res) => {
  const body = req.body || {};
  const { transactionDate, regionId, cargoTripId, expenseTypeId, cashRegisterId, amount } = body;
  if (!transactionDate) return res.status(400).json({ error: 'Sana kiritilishi shart.' });
  if (!regionId) return res.status(400).json({ error: 'Hudud tanlanishi shart.' });
  if (!cargoTripId) return res.status(400).json({ error: 'Reys (Faktura raqami) tanlanishi shart.' });
  if (!expenseTypeId) return res.status(400).json({ error: 'Xarajat turi tanlanishi shart.' });
  if (!cashRegisterId) return res.status(400).json({ error: 'Kassa tanlanishi shart.' });
  if (!amount || Number(amount) <= 0) return res.status(400).json({ error: 'Summa noto‘g‘ri.' });
  if (
    !(await isCashRegisterAllowedForUser(req.session.userId, cashRegisterId)) ||
    !(await isExistingLinkedTransactionAllowed(req.session.userId, 'cargo_trip_expenses', req.params.id))
  ) {
    return res.status(403).json({ error: 'Bu kassadan foydalanish huquqingiz yo‘q.' });
  }
  if (!(await recordRegionInScope(req, 'cargo_trip_expenses', req.params.id))) {
    return res.status(404).json({ error: 'Topilmadi.' });
  }
  if (!regionIdInScope(req, regionId)) {
    return res.status(403).json({ error: 'Bu Hudud sizning kompaniyangizga tegishli emas.' });
  }
  if (!(await recordRegionInScope(req, 'cargo_trips', cargoTripId))) {
    return res.status(403).json({ error: 'Bu Reys sizning kompaniyangizga tegishli emas.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query('SELECT cash_transaction_id FROM cargo_trip_expenses WHERE id = $1 FOR UPDATE', [req.params.id]);
    if (!existing.rows.length) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'Hujjat topilmadi.' });
      return;
    }
    await client.query(
      `UPDATE cargo_trip_expenses SET
        transaction_date = $1, region_id = $2, cargo_trip_id = $3, expense_type_id = $4, expense_name_id = $5,
        cash_register_id = $6, amount = $7, note = $8
       WHERE id = $9`,
      [transactionDate, regionId, cargoTripId, expenseTypeId, body.expenseNameId || null, cashRegisterId, amount, body.note || null, req.params.id]
    );
    const cashTransactionId = existing.rows[0].cash_transaction_id;
    if (cashTransactionId) {
      await client.query(
        `UPDATE cash_transactions SET
          transaction_date = $1, cash_register_id = $2, region_id = $3, expense_type_id = $4, expense_name_id = $5, amount = $6, note = $7
         WHERE id = $8`,
        [transactionDate, cashRegisterId, regionId, expenseTypeId, body.expenseNameId || null, amount, body.note || null, cashTransactionId]
      );
    }
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (error) {
    await client.query('ROLLBACK');
    handleDbError(res, error);
  } finally {
    client.release();
  }
});

app.delete('/api/cargo-trip-expenses/:id', requireAuth, requireDocPermission('delete'), async (req, res) => {
  if (!(await isExistingLinkedTransactionAllowed(req.session.userId, 'cargo_trip_expenses', req.params.id))) {
    res.status(403).json({ error: 'Bu kassadan foydalanish huquqingiz yo‘q.' });
    return;
  }
  if (!(await recordRegionInScope(req, 'cargo_trip_expenses', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query('SELECT cash_transaction_id FROM cargo_trip_expenses WHERE id = $1', [req.params.id]);
    await client.query('DELETE FROM cargo_trip_expenses WHERE id = $1', [req.params.id]);
    if (existing.rows[0]?.cash_transaction_id) {
      await client.query('DELETE FROM cash_transactions WHERE id = $1', [existing.rows[0].cash_transaction_id]);
    }
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (error) {
    await client.query('ROLLBACK');
    handleDbError(res, error);
  } finally {
    client.release();
  }
});

// Partiyaga mahsulot xarajati: Tovar omboridan FIFO orqali sarflanadi,
// summasi tanlangan partiyalarga taqsimlanadi.
app.get('/api/livestock-product-expenses', requireAuth, async (req, res) => {
  const scope = regionScopeSql(req, 'lpe.region_id', 1);
  const result = await pool.query(
    `SELECT lpe.*, p.name AS product_name, w.name AS warehouse_name, rg.name AS region_name, lpeb.company_id,
      COALESCE((SELECT json_agg(json_build_object('batchId', lpea.livestock_batch_id, 'amount', lpea.amount)) FROM livestock_product_expense_allocations lpea WHERE lpea.livestock_product_expense_id = lpe.id), '[]'::json) AS allocations
     FROM livestock_product_expenses lpe
     JOIN products p ON p.id = lpe.product_id
     JOIN warehouses w ON w.id = lpe.warehouse_id
     JOIN regions rg ON rg.id = lpe.region_id
     JOIN branches lpeb ON lpeb.id = rg.branch_id
     WHERE ${scope.sql}
     ORDER BY lpe.transaction_date DESC, lpe.id DESC`,
    scope.params
  );
  res.json(result.rows);
});

app.post('/api/livestock-product-expenses', requireAuth, requireDocPermission('create'), async (req, res) => {
  const body = req.body || {};
  const { transactionDate, regionId, warehouseId, productId, quantity, splitMethod, batchIds } = body;
  if (!transactionDate) return res.status(400).json({ error: 'Sana kiritilishi shart.' });
  if (!regionId) return res.status(400).json({ error: 'Hudud tanlanishi shart.' });
  if (!warehouseId) return res.status(400).json({ error: 'Ombor tanlanishi shart.' });
  if (!productId) return res.status(400).json({ error: 'Mahsulot tanlanishi shart.' });
  if (!quantity || Number(quantity) <= 0) return res.status(400).json({ error: 'Miqdor noto‘g‘ri.' });
  if (!['equal', 'per_head'].includes(splitMethod)) return res.status(400).json({ error: 'Taqsimlash usuli tanlanishi shart.' });
  if (!Array.isArray(batchIds) || batchIds.length === 0) return res.status(400).json({ error: 'Kamida bitta partiya tanlanishi shart.' });
  if (!regionIdInScope(req, regionId)) {
    return res.status(403).json({ error: 'Bu Hudud sizning kompaniyangizga tegishli emas.' });
  }
  if (!(await idsBelongToCompany(req, 'products', [productId]))) {
    return res.status(403).json({ error: 'Bu mahsulot sizning kompaniyangizga tegishli emas.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const batches = await loadActiveBatchesForRegion(client, regionId, batchIds);
    if (batches.length !== batchIds.length) {
      throw Object.assign(new Error('Tanlangan partiyalardan biri aktiv emas yoki shu Hududga tegishli emas.'), { userError: true });
    }
    const { lots, totalCost } = await consumeFifoForSaleItem(client, { productId, warehouseId, quantity });
    const unitCost = roundMoney(totalCost / Number(quantity));
    const allocations = computeSplitAllocations(totalCost, batches, splitMethod);
    const invoiceNumber = isValidInvoiceNumber(body.invoiceNumber)
      ? body.invoiceNumber
      : await getNextLivestockProductExpenseInvoiceNumber();
    const result = await client.query(
      `INSERT INTO livestock_product_expenses
        (invoice_number, transaction_date, region_id, warehouse_id, product_id, quantity, unit_cost, total_amount, split_method, note)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
      [invoiceNumber, transactionDate, regionId, warehouseId, productId, quantity, unitCost, totalCost, splitMethod, body.note || null]
    );
    const livestockProductExpenseId = result.rows[0].id;
    for (const lot of lots) {
      await client.query(
        `INSERT INTO livestock_product_expense_lots (livestock_product_expense_id, goods_receipt_item_id, quantity_taken, unit_cost, line_cost)
         VALUES ($1,$2,$3,$4,$5)`,
        [livestockProductExpenseId, lot.goodsReceiptItemId, lot.quantityTaken, lot.unitCost, lot.lineCost]
      );
    }
    for (let i = 0; i < batches.length; i += 1) {
      await client.query(
        `INSERT INTO livestock_product_expense_allocations (livestock_product_expense_id, livestock_batch_id, amount) VALUES ($1,$2,$3)`,
        [livestockProductExpenseId, batches[i].id, allocations[i]]
      );
    }
    await client.query('COMMIT');
    res.status(201).json({ id: livestockProductExpenseId, invoiceNumber });
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.userError) {
      res.status(400).json({ error: error.message });
      return;
    }
    if (error.insufficientStock) {
      res.status(400).json({ error: error.message });
      return;
    }
    handleDbError(res, error);
  } finally {
    client.release();
  }
});

app.put('/api/livestock-product-expenses/:id', requireAuth, requireDocPermission('edit'), async (req, res) => {
  const body = req.body || {};
  const { transactionDate, regionId, warehouseId, productId, quantity, splitMethod, batchIds } = body;
  if (!transactionDate) return res.status(400).json({ error: 'Sana kiritilishi shart.' });
  if (!regionId) return res.status(400).json({ error: 'Hudud tanlanishi shart.' });
  if (!warehouseId) return res.status(400).json({ error: 'Ombor tanlanishi shart.' });
  if (!productId) return res.status(400).json({ error: 'Mahsulot tanlanishi shart.' });
  if (!quantity || Number(quantity) <= 0) return res.status(400).json({ error: 'Miqdor noto‘g‘ri.' });
  if (!['equal', 'per_head'].includes(splitMethod)) return res.status(400).json({ error: 'Taqsimlash usuli tanlanishi shart.' });
  if (!Array.isArray(batchIds) || batchIds.length === 0) return res.status(400).json({ error: 'Kamida bitta partiya tanlanishi shart.' });
  if (!(await recordRegionInScope(req, 'livestock_product_expenses', req.params.id))) {
    return res.status(404).json({ error: 'Topilmadi.' });
  }
  if (!regionIdInScope(req, regionId)) {
    return res.status(403).json({ error: 'Bu Hudud sizning kompaniyangizga tegishli emas.' });
  }
  if (!(await idsBelongToCompany(req, 'products', [productId]))) {
    return res.status(403).json({ error: 'Bu mahsulot sizning kompaniyangizga tegishli emas.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query('SELECT id FROM livestock_product_expenses WHERE id = $1 FOR UPDATE', [req.params.id]);
    if (!existing.rows.length) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'Hujjat topilmadi.' });
      return;
    }
    const batches = await loadActiveBatchesForRegion(client, regionId, batchIds);
    if (batches.length !== batchIds.length) {
      throw Object.assign(new Error('Tanlangan partiyalardan biri aktiv emas yoki shu Hududga tegishli emas.'), { userError: true });
    }

    await restoreStockForLivestockProductExpense(client, req.params.id);
    await client.query('DELETE FROM livestock_product_expense_lots WHERE livestock_product_expense_id = $1', [req.params.id]);

    const { lots, totalCost } = await consumeFifoForSaleItem(client, { productId, warehouseId, quantity });
    const unitCost = roundMoney(totalCost / Number(quantity));
    const allocations = computeSplitAllocations(totalCost, batches, splitMethod);

    await client.query(
      `UPDATE livestock_product_expenses SET
        transaction_date = $1, region_id = $2, warehouse_id = $3, product_id = $4,
        quantity = $5, unit_cost = $6, total_amount = $7, split_method = $8, note = $9
       WHERE id = $10`,
      [transactionDate, regionId, warehouseId, productId, quantity, unitCost, totalCost, splitMethod, body.note || null, req.params.id]
    );

    for (const lot of lots) {
      await client.query(
        `INSERT INTO livestock_product_expense_lots (livestock_product_expense_id, goods_receipt_item_id, quantity_taken, unit_cost, line_cost)
         VALUES ($1,$2,$3,$4,$5)`,
        [req.params.id, lot.goodsReceiptItemId, lot.quantityTaken, lot.unitCost, lot.lineCost]
      );
    }

    await client.query('DELETE FROM livestock_product_expense_allocations WHERE livestock_product_expense_id = $1', [req.params.id]);
    for (let i = 0; i < batches.length; i += 1) {
      await client.query(
        `INSERT INTO livestock_product_expense_allocations (livestock_product_expense_id, livestock_batch_id, amount) VALUES ($1,$2,$3)`,
        [req.params.id, batches[i].id, allocations[i]]
      );
    }

    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.userError) {
      res.status(400).json({ error: error.message });
      return;
    }
    if (error.insufficientStock) {
      res.status(400).json({ error: error.message });
      return;
    }
    handleDbError(res, error);
  } finally {
    client.release();
  }
});

app.delete('/api/livestock-product-expenses/:id', requireAuth, requireDocPermission('delete'), async (req, res) => {
  if (!(await recordRegionInScope(req, 'livestock_product_expenses', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT id FROM livestock_product_expenses WHERE id = $1 FOR UPDATE', [req.params.id]);
    await restoreStockForLivestockProductExpense(client, req.params.id);
    await client.query('DELETE FROM livestock_product_expenses WHERE id = $1', [req.params.id]);
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (error) {
    await client.query('ROLLBACK');
    handleDbError(res, error);
  } finally {
    client.release();
  }
});

// Yaylov kunlik boquv yozuvi - alohida hujjat sifatida (batchId berilmasa -
// barcha yozuvlar, Partiya nomi/Hudud bilan birga), faqat batch_type='yaylov'
// partiyalarga tegishli bo'lishi shart.
app.get('/api/livestock-grazing-logs', requireAuth, async (req, res) => {
  const { batchId } = req.query;
  const conditions = [];
  const params = [];
  if (batchId) {
    params.push(batchId);
    conditions.push(`lgl.livestock_batch_id = $${params.length}`);
  }
  const regionScope = regionScopeSql(req, 'w.region_id', params.length + 1);
  conditions.push(regionScope.sql);
  params.push(...regionScope.params);
  const result = await pool.query(
    `SELECT lgl.id, lgl.log_date, lgl.session, lgl.hours, lgl.livestock_batch_id,
      lb.animal_name, lb.warehouse_id, w.name AS warehouse_name, rg.id AS region_id, rg.name AS region_name, lglb.company_id,
      COALESCE((SELECT json_agg(h.herder_name ORDER BY h.id) FROM livestock_grazing_log_herders h WHERE h.livestock_grazing_log_id = lgl.id), '[]'::json) AS herders
     FROM livestock_grazing_logs lgl
     JOIN livestock_batches lb ON lb.id = lgl.livestock_batch_id
     JOIN warehouses w ON w.id = lb.warehouse_id
     JOIN regions rg ON rg.id = w.region_id
     JOIN branches lglb ON lglb.id = rg.branch_id
     ${conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''}
     ORDER BY lgl.log_date DESC, lgl.session`,
    params
  );
  res.json(result.rows);
});

app.post('/api/livestock-grazing-logs', requireAuth, requireDocPermission('create'), async (req, res) => {
  const body = req.body || {};
  const { batchId, logDate, session, hours, herderNames } = body;
  if (!batchId) return res.status(400).json({ error: 'Partiya tanlanishi shart.' });
  if (!logDate) return res.status(400).json({ error: 'Sana kiritilishi shart.' });
  if (!['ertalab', 'kechqurun'].includes(session)) return res.status(400).json({ error: 'Ertalab/Kechqurun tanlanishi shart.' });
  if (hours === undefined || hours === null || Number(hours) < 0) return res.status(400).json({ error: 'Soat noto‘g‘ri.' });

  const batchResult = await pool.query('SELECT batch_type FROM livestock_batches WHERE id = $1', [batchId]);
  if (!batchResult.rows[0]) return res.status(404).json({ error: 'Partiya topilmadi.' });
  if (batchResult.rows[0].batch_type !== 'yaylov') {
    return res.status(400).json({ error: 'Bu yozuv faqat Yaylov turidagi partiyalar uchun.' });
  }
  if (!(await recordRegionInScope(req, 'livestock_batches', batchId))) {
    return res.status(404).json({ error: 'Topilmadi.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `INSERT INTO livestock_grazing_logs (livestock_batch_id, log_date, session, hours) VALUES ($1,$2,$3,$4) RETURNING id`,
      [batchId, logDate, session, hours]
    );
    const logId = result.rows[0].id;
    for (const herderName of Array.isArray(herderNames) ? herderNames : []) {
      if (herderName && herderName.trim()) {
        await client.query(`INSERT INTO livestock_grazing_log_herders (livestock_grazing_log_id, herder_name) VALUES ($1,$2)`, [
          logId,
          herderName.trim(),
        ]);
      }
    }
    await client.query('COMMIT');
    res.status(201).json({ id: logId });
  } catch (error) {
    await client.query('ROLLBACK');
    handleDbError(res, error);
  } finally {
    client.release();
  }
});

app.delete('/api/livestock-grazing-logs/:id', requireAuth, requireDocPermission('delete'), async (req, res) => {
  const logRow = await pool.query('SELECT livestock_batch_id FROM livestock_grazing_logs WHERE id = $1', [req.params.id]);
  if (!logRow.rows[0] || !(await recordRegionInScope(req, 'livestock_batches', logRow.rows[0].livestock_batch_id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  try {
    await pool.query('DELETE FROM livestock_grazing_logs WHERE id = $1', [req.params.id]);
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, error);
  }
});

// Partiya sotuvi: bittalab yoki butun partiya. remaining_head_count
// kamayadi; 0 ga yetganda partiya avtomatik yopiladi.
app.get('/api/livestock-sales', requireAuth, async (req, res) => {
  const { batchId } = req.query;
  const conditions = [];
  const params = [];
  if (batchId) {
    params.push(batchId);
    conditions.push(`ls.livestock_batch_id = $${params.length}`);
  }
  const regionScope = regionScopeSql(req, 'ls.region_id', params.length + 1);
  conditions.push(regionScope.sql);
  params.push(...regionScope.params);
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const result = await pool.query(
    `SELECT ls.*, lb.animal_name, rg.name AS region_name, lsb.company_id,
       COALESCE((SELECT json_agg(la.tag_number ORDER BY length(la.tag_number), la.tag_number) FROM livestock_animals la WHERE la.livestock_sale_id = ls.id), '[]'::json) AS animal_tags
     FROM livestock_sales ls
     JOIN livestock_batches lb ON lb.id = ls.livestock_batch_id
     JOIN regions rg ON rg.id = ls.region_id
     JOIN branches lsb ON lsb.id = rg.branch_id
     ${where}
     ORDER BY ls.transaction_date DESC, ls.id DESC`,
    params
  );
  res.json(result.rows);
});

app.post('/api/livestock-sales', requireAuth, requireDocPermission('create'), async (req, res) => {
  const body = req.body || {};
  const { livestockBatchId, transactionDate, regionId, counterpartyType, counterpartyId, headCount, saleAmount } = body;
  if (!livestockBatchId) return res.status(400).json({ error: 'Partiya tanlanishi shart.' });
  if (!transactionDate) return res.status(400).json({ error: 'Sana kiritilishi shart.' });
  if (!regionId) return res.status(400).json({ error: 'Hudud tanlanishi shart.' });
  if (!['customer', 'individual'].includes(counterpartyType)) return res.status(400).json({ error: 'Mijoz turi tanlanishi shart.' });
  if (!counterpartyId) return res.status(400).json({ error: 'Mijoz tanlanishi shart.' });
  if (!Number.isInteger(Number(headCount)) || Number(headCount) <= 0) return res.status(400).json({ error: 'Bosh soni noto‘g‘ri.' });
  if (saleAmount === undefined || saleAmount === null || Number(saleAmount) < 0) return res.status(400).json({ error: 'Summa noto‘g‘ri.' });
  if (!regionIdInScope(req, regionId)) {
    return res.status(403).json({ error: 'Bu Hudud sizning kompaniyangizga tegishli emas.' });
  }
  if (!(await recordRegionInScope(req, 'livestock_batches', livestockBatchId))) {
    return res.status(404).json({ error: 'Topilmadi.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const batchResult = await client.query('SELECT remaining_head_count FROM livestock_batches WHERE id = $1 FOR UPDATE', [
      livestockBatchId,
    ]);
    if (!batchResult.rows[0]) throw Object.assign(new Error('Partiya topilmadi.'), { userError: true });
    if (Number(headCount) > Number(batchResult.rows[0].remaining_head_count)) {
      throw Object.assign(
        new Error(`Partiyada faqat ${batchResult.rows[0].remaining_head_count} bosh qoldi.`),
        { userError: true }
      );
    }
    // Raqamlangan hayvonlar sotuvda nomma-nom, har biri o'z narxi bilan
    // tanlanadi va Summa shulardan yig'iladi; raqamlanmagan boshlar faqat
    // eski usulda, hayvon tanlanmagan sotuvda chiqadi.
    const saleAnimals = Array.isArray(body.animals) ? body.animals : [];
    if (saleAnimals.some((a) => !Number.isFinite(Number(a.price)) || Number(a.price) < 0)) {
      throw Object.assign(new Error('Hayvon narxi noto‘g‘ri.'), { userError: true });
    }
    const animalIds = normalizeAnimalIds(saleAnimals.map((a) => a.id));
    const unsoldAnimals = await client.query(
      'SELECT id FROM livestock_animals WHERE livestock_batch_id = $1 AND livestock_sale_id IS NULL AND died_at IS NULL FOR UPDATE',
      [livestockBatchId]
    );
    const unsoldIds = new Set(unsoldAnimals.rows.map((r) => r.id));
    if (animalIds.some((id) => !unsoldIds.has(id))) {
      throw Object.assign(new Error('Tanlangan hayvon bu partiyada yo‘q yoki allaqachon sotilgan.'), { userError: true });
    }
    if (animalIds.length && animalIds.length !== Number(headCount)) {
      throw Object.assign(new Error('Tanlangan hayvonlar soni bosh soniga teng bo‘lishi kerak.'), { userError: true });
    }
    const unnumbered = Number(batchResult.rows[0].remaining_head_count) - unsoldIds.size;
    // remaining_head_count'dan nobud bo'lganlar allaqachon ayirilgan.
    if (Number(headCount) - animalIds.length > unnumbered) {
      throw Object.assign(new Error('Sotilayotgan hayvonlarni raqami bo‘yicha tanlang.'), { userError: true });
    }
    const invoiceNumber = isValidInvoiceNumber(body.invoiceNumber) ? body.invoiceNumber : await getNextLivestockSaleInvoiceNumber();
    const result = await client.query(
      `INSERT INTO livestock_sales (invoice_number, transaction_date, livestock_batch_id, region_id, counterparty_type, counterparty_id, head_count, sale_amount, note)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
      [
        invoiceNumber,
        transactionDate,
        livestockBatchId,
        regionId,
        counterpartyType,
        counterpartyId,
        headCount,
        animalIds.length ? roundMoney(saleAnimals.reduce((sum, a) => sum + Number(a.price), 0)) : saleAmount,
        body.note || null,
      ]
    );
    for (const { id, price } of saleAnimals) {
      await client.query('UPDATE livestock_animals SET livestock_sale_id = $1, sale_price = $2 WHERE id = $3', [
        result.rows[0].id,
        roundMoney(Number(price)),
        id,
      ]);
    }
    const remaining = Number(batchResult.rows[0].remaining_head_count) - Number(headCount);
    await client.query(
      `UPDATE livestock_batches SET remaining_head_count = $1, status = $2 WHERE id = $3`,
      [remaining, remaining === 0 ? 'closed' : 'active', livestockBatchId]
    );
    await client.query('COMMIT');
    res.status(201).json({ id: result.rows[0].id, invoiceNumber });
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.userError) {
      res.status(400).json({ error: error.message });
      return;
    }
    handleDbError(res, error);
  } finally {
    client.release();
  }
});

app.delete('/api/livestock-sales/:id', requireAuth, requireDocPermission('delete'), async (req, res) => {
  if (!(await recordRegionInScope(req, 'livestock_sales', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const saleResult = await client.query('SELECT livestock_batch_id, head_count FROM livestock_sales WHERE id = $1', [req.params.id]);
    if (!saleResult.rows[0]) {
      res.status(404).json({ error: 'Sotuv topilmadi.' });
      await client.query('ROLLBACK');
      return;
    }
    await client.query('DELETE FROM livestock_sales WHERE id = $1', [req.params.id]);
    await client.query(
      `UPDATE livestock_batches SET remaining_head_count = remaining_head_count + $1, status = 'active' WHERE id = $2`,
      [saleResult.rows[0].head_count, saleResult.rows[0].livestock_batch_id]
    );
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (error) {
    await client.query('ROLLBACK');
    handleDbError(res, error);
  } finally {
    client.release();
  }
});

// Berilgan mahsulot + ombor uchun joriy qoldiq (barcha mos partiyalar
// bo'yicha remaining_quantity yig'indisi) - Sotish formasidagi "Mavjud"
// ustuni buni jonli so'raydi. excludeSaleId (ixtiyoriy) - tahrirlanayotgan
// sotuvning o'z partiyalarga "band qilib qo'ygan" miqdorini vaqtincha
// qaytarib qo'shadi, shunda "Mavjud" tahrirlashda ham to'g'ri ko'rsatiladi.
app.get('/api/product-stock', requireAuth, async (req, res) => {
  const { productId, warehouseId, excludeSaleId } = req.query;
  if (!productId || !warehouseId) {
    res.status(400).json({ error: 'productId va warehouseId kerak.' });
    return;
  }
  if (
    req.companyId !== null &&
    !(await pool.query('SELECT 1 FROM warehouses w JOIN regions r ON r.id = w.region_id WHERE w.id = $1 AND r.id = ANY($2::int[])', [
      warehouseId,
      req.allowedRegionIds,
    ])).rows.length
  ) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  const result = await pool.query(
    `SELECT
       COALESCE(SUM(gri.remaining_quantity), 0)
       + COALESCE((
           SELECT SUM(sil.quantity_taken)
           FROM sale_item_lots sil
           JOIN sale_items si ON si.id = sil.sale_item_id
           JOIN goods_receipt_items gri2 ON gri2.id = sil.goods_receipt_item_id
           JOIN goods_receipts gr2 ON gr2.id = gri2.goods_receipt_id
           WHERE si.sale_id = $3 AND si.product_id = $1 AND gr2.warehouse_id = $2
         ), 0) AS available
     FROM goods_receipt_items gri
     JOIN goods_receipts gr ON gr.id = gri.goods_receipt_id
     WHERE gri.product_id = $1 AND gr.warehouse_id = $2`,
    [productId, warehouseId, excludeSaleId || null]
  );
  res.json({ available: Number(result.rows[0].available) });
});

// Hudud bo'yicha kassa oqimi: har bir hudud+valyuta uchun, o'sha hududga
// belgilangan barcha Kirim/Chiqim hujjatlarining jami (kassaning umumiy
// boshlang'ich balansidan mustaqil, sof hudud bo'yicha pul oqimi).
app.get('/api/reports/region-cashflow', requireAuth, async (req, res) => {
  const scope = regionScopeSql(req, 'r.id', 1);
  const result = await pool.query(
    `
    WITH flows AS (
      SELECT cob.region_id, cr.currency_id, 'opening' AS kind, cob.amount
      FROM cash_opening_balances cob
      JOIN cash_registers cr ON cr.id = cob.cash_register_id
      UNION ALL
      SELECT ct.region_id, cr.currency_id, ct.doc_type AS kind, ct.amount
      FROM cash_transactions ct
      JOIN cash_registers cr ON cr.id = ct.cash_register_id
      WHERE ct.region_id IS NOT NULL
    )
    SELECT r.id AS region_id, r.name AS region_name, cur.id AS currency_id, cur.name AS currency_name,
      COALESCE(SUM(CASE WHEN f.kind = 'opening' THEN f.amount ELSE 0 END), 0) AS opening_total,
      COALESCE(SUM(CASE WHEN f.kind = 'kirim' THEN f.amount ELSE 0 END), 0) AS kirim_total,
      COALESCE(SUM(CASE WHEN f.kind = 'chiqim' THEN f.amount ELSE 0 END), 0) AS chiqim_total
    FROM flows f
    JOIN regions r ON r.id = f.region_id
    JOIN currencies cur ON cur.id = f.currency_id
    WHERE ${scope.sql}
    GROUP BY r.id, r.name, cur.id, cur.name
    ORDER BY r.name, cur.name
  `,
    scope.params
  );
  res.json(result.rows);
});

// Dashboard: "Kassalar qoldig'i" jamisi qaysi Filial/Hududda turganini
// ko'rsatish uchun. Kassa registri KOMPANIYA darajasida yaratiladi (u
// Filial/Hududga biriktirilmagan), lekin har bir Kirim/Chiqim hujjati va
// Boshlang'ich qoldiq bitta Hududga bog'lanadi - shuning uchun "pul qaysi
// hududda" degan savolga aynan shu hujjatlar oqimi javob beradi.
//
// Registrning o'z `opening_balance` ustuni (registr yaratilgandagi summa)
// hech qanday Hududga tegishli emas, shuning uchun u ataylab "hududsiz"
// guruhga (region_id = NULL) qo'shiladi. Shu tufayli guruhlarning yig'indisi
// har doim /api/cash-registers dagi umumiy "Jami" bilan bir xil bo'ladi -
// aks holda dashboardda bir-biriga to'g'ri kelmaydigan ikkita raqam chiqardi.
//
// Ichki o'tkazma (region_transfers) oyoqlari bu yerda ATAYLAB chiqarib
// tashlanmaydi: ular haqiqatan ham pulni bir hududdan ikkinchisiga
// ko'chiradi va aynan shu ko'chish ko'rinishi kerak (daromad/xarajat
// hisobotlaridan farqli o'laroq).
app.get('/api/reports/cash-by-region', requireAuth, async (req, res) => {
  const companyScope = companyScopeSql(req, 'cr.company_id', 1);
  // Diqqat: hudud qamrovi WHERE'da EMAS, aynan JOIN shartida tekshiriladi.
  // "Jami" (/api/cash-registers) faqat KASSANING kompaniyasi bo'yicha
  // filtrlanadi, shuning uchun bu yerda hududni WHERE'ga qo'ysak, qamrovdan
  // tashqaridagi hududga yozilgan summa butunlay tushib qolar va ikkita raqam
  // bir-biriga to'g'ri kelmay qolardi. JOIN shartida esa bunday summa
  // yo'qolmaydi - shunchaki hududi ko'rsatilmasdan "Hudud belgilanmagan"
  // guruhiga tushadi (nomi ham oshkor bo'lmaydi).
  const regionScope = regionScopeSql(req, 'f.region_id', 2);
  // Filial foydalanuvchisi (req.branchId) uchun esa boshqa filiallarning
  // summasi "Hudud belgilanmagan" guruhiga ham tushmasligi kerak - u yerda
  // harakatlar WHERE'da kesiladi (hududsiz opening_balance ham).
  // /api/cash-registers ham shu tarzda hisoblaydi, ikki raqam mos qoladi.
  const branchRegionIds = req.branchId ? req.allowedRegionIds : null;
  const result = await pool.query(
    `
    WITH flows AS (
      SELECT cash_register_id, region_id, amount FROM cash_opening_balances
      UNION ALL
      SELECT cash_register_id, region_id,
        CASE WHEN doc_type = 'kirim' THEN amount ELSE -amount END
      FROM cash_transactions
      UNION ALL
      SELECT id, NULL::int AS region_id, opening_balance FROM cash_registers WHERE opening_balance <> 0
    )
    SELECT co.id AS company_id, co.name AS company_name,
      b.id AS branch_id, b.name AS branch_name,
      r.id AS region_id, r.name AS region_name,
      cr.id AS cash_register_id, cr.name AS cash_register_name,
      cr.currency_id, cur.name AS currency_name,
      SUM(f.amount) AS balance
    FROM flows f
    JOIN cash_registers cr ON cr.id = f.cash_register_id
    JOIN currencies cur ON cur.id = cr.currency_id
    LEFT JOIN companies co ON co.id = cr.company_id
    LEFT JOIN regions r ON r.id = f.region_id AND ${regionScope.sql}
    LEFT JOIN branches b ON b.id = r.branch_id
    -- Dashboard - passiv kassa (foydalanishdan olib qo'yilgan) bu yerda
    -- ko'rinmasin (foydalanuvchi talabi: passiv yozuv hech qaerda
    -- chiqmasin). Tarixiy hisobot (Kassa sverkasi) alohida endpoint bo'lgani
    -- uchun bu yerdan ta'sirlanmaydi.
    WHERE ${companyScope.sql} AND cr.is_passive = false
      AND ($3::int[] IS NULL OR f.region_id = ANY($3))
    GROUP BY co.id, co.name, b.id, b.name, r.id, r.name, cr.id, cr.name, cr.currency_id, cur.name
    HAVING SUM(f.amount) <> 0
    ORDER BY b.name NULLS LAST, r.name NULLS LAST, cr.name
  `,
    [...companyScope.params, ...regionScope.params, branchRegionIds]
  );
  res.json(result.rows);
});

// Vaqt bo'yicha (kunlik/oylik) kassa oqimi: Balans hisobotidagi kabi
// Kompaniya (majburiy) -> Filial -> Hudud kaskadi orqali qaysi hududlar
// hisobga olinishini aniqlaydi, so'ng shu hududlarga bog'liq Kirim/Chiqim
// hujjatlarini tanlangan davr (kun/oy) va valyuta kesimida jamlaydi.
// Boshlang'ich qoldiq bu yerda hisobga olinmaydi - u bir martalik summa,
// davr oqimi emas (Hudud bo'yicha kassa oqimi hisobotida bor).
app.get('/api/reports/cash-flow-timeline', requireAuth, async (req, res) => {
  const companyId = req.query.companyId ? Number(req.query.companyId) : null;
  const branchId = req.query.branchId ? Number(req.query.branchId) : null;
  const regionId = req.query.regionId ? Number(req.query.regionId) : null;
  const granularity = req.query.granularity === 'day' ? 'day' : 'month';
  const from = req.query.from || null;
  const to = req.query.to || null;

  if (!companyId) {
    res.status(400).json({ error: 'Kompaniya tanlanishi shart.' });
    return;
  }

  // Kompaniyaga biriktirilgan foydalanuvchi uchun so'rovdagi companyId
  // e'tiborga olinmaydi (IDOR oldini olish) - hudud doirasi doim o'z
  // kompaniyasiga qarab hisoblanadi, regionId/branchId esa faqat shu doira
  // ICHIDA torroq filtr sifatida ishlatiladi. Faqat platforma operatori
  // (req.companyId === null) so'rovdagi companyId'dan erkin foydalanadi.
  let allowedRegionIds;
  if (regionId) {
    allowedRegionIds = regionIdInScope(req, regionId) ? [regionId] : [];
  } else if (branchId) {
    const r = await pool.query('SELECT id FROM regions WHERE branch_id = $1', [branchId]);
    allowedRegionIds = r.rows.map((row) => row.id).filter((id) => regionIdInScope(req, id));
  } else if (req.companyId !== null) {
    allowedRegionIds = req.allowedRegionIds;
  } else {
    const r = await pool.query(
      'SELECT r.id FROM regions r JOIN branches b ON b.id = r.branch_id WHERE b.company_id = $1',
      [companyId]
    );
    allowedRegionIds = r.rows.map((row) => row.id);
  }

  const result = await pool.query(
    `
    SELECT date_trunc($1, ct.transaction_date::timestamp)::date AS period,
      cur.id AS currency_id, cur.name AS currency_name,
      COALESCE(SUM(CASE WHEN ct.doc_type = 'kirim' THEN ct.amount ELSE 0 END), 0) AS kirim_total,
      COALESCE(SUM(CASE WHEN ct.doc_type = 'chiqim' THEN ct.amount ELSE 0 END), 0) AS chiqim_total
    FROM cash_transactions ct
    JOIN cash_registers cr ON cr.id = ct.cash_register_id
    JOIN currencies cur ON cur.id = cr.currency_id
    WHERE ct.region_id = ANY($2)
      AND ($3::date IS NULL OR ct.transaction_date >= $3)
      AND ($4::date IS NULL OR ct.transaction_date <= $4)
    GROUP BY period, cur.id, cur.name
    ORDER BY period, cur.name
    `,
    [granularity, allowedRegionIds, from, to]
  );

  res.json(
    result.rows.map((row) => ({
      period: row.period,
      currencyId: row.currency_id,
      currencyName: row.currency_name,
      kirimTotal: Number(row.kirim_total),
      chiqimTotal: Number(row.chiqim_total),
      netTotal: Number(row.kirim_total) - Number(row.chiqim_total),
    }))
  );
});

// Dashboard "Umumiy ko'rinish": tanlangan davr (va undan oldingi xuddi
// shunday uzunlikdagi davr - o'zgarish foizi uchun) bo'yicha kassa oqimi,
// kirim/chiqim toifalari, savdo va so'nggi operatsiyalar. Summalar KASSA
// valyutasida qaytadi - kompaniya valyutasiga o'girish frontendda
// (/api/exchange-rates), Dashboardning qolgan joylari kabi.
//
// Ichki harakatlar (Ichki o'tkazma oyoqlari va Konvertatsiya oyoqlari)
// ATAYLAB chiqarib tashlanadi - ular pul kelishi/ketishi emas, o'z
// kassalari orasida ko'chishi; aks holda bitta o'tkazma kirimni ham,
// chiqimni ham bir vaqtda shishirib yuborardi. Partiya xarajati / Reys /
// Reys rasxodi esa haqiqiy pul harakati - ular o'z toifasi bilan qoladi.
app.get('/api/dashboard/overview', requireAuth, async (req, res) => {
  const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const { from, to, prevFrom } = req.query;
  if (!isDate(from) || !isDate(to) || !isDate(prevFrom)) {
    res.status(400).json({ error: "Sana noto'g'ri." });
    return;
  }
  const txScope = regionScopeSql(req, 'ct.region_id', 4, { nullable: true });
  const classified = `
    WITH tx AS (
      SELECT ct.id, ct.doc_type, ct.transaction_date, ct.amount, ct.note,
        cr.currency_id, cur.name AS currency_name, cr.name AS cash_register_name,
        CASE ct.counterparty_type
          WHEN 'supplier' THEN (SELECT name FROM suppliers WHERE id = ct.counterparty_id)
          WHEN 'customer' THEN (SELECT name FROM customers WHERE id = ct.counterparty_id)
          WHEN 'individual' THEN (SELECT name FROM individuals WHERE id = ct.counterparty_id)
          WHEN 'investor' THEN (SELECT name FROM investors WHERE id = ct.counterparty_id)
        END AS counterparty_name,
        en.name AS expense_name_name,
        CASE
          WHEN EXISTS (SELECT 1 FROM livestock_expenses le WHERE le.cash_transaction_id = ct.id) THEN 'Chorvachilik xarajati'
          WHEN EXISTS (SELECT 1 FROM cargo_trips cgt WHERE cgt.cash_transaction_id = ct.id) THEN 'Yuk tashish (reys)'
          WHEN EXISTS (SELECT 1 FROM cargo_trip_expenses cte WHERE cte.cash_transaction_id = ct.id) THEN 'Reys rasxodi'
          WHEN ct.counterparty_type = 'supplier' THEN CASE WHEN ct.doc_type = 'chiqim' THEN 'Ta''minotchiga to''lov' ELSE 'Ta''minotchidan kirim' END
          WHEN ct.counterparty_type = 'customer' THEN CASE WHEN ct.doc_type = 'kirim' THEN 'Mijoz to''lovi' ELSE 'Mijozga qaytarish' END
          WHEN ct.counterparty_type = 'individual' THEN CASE WHEN ct.doc_type = 'kirim' THEN 'Jismoniy shaxsdan kirim' ELSE 'Jismoniy shaxsga to''lov' END
          WHEN ct.counterparty_type = 'investor' THEN CASE WHEN ct.doc_type = 'kirim' THEN 'Investordan kirim' ELSE 'Investorga to''lov' END
          WHEN ct.income_category = 'kapital' THEN 'Kapital kirim'
          WHEN ct.doc_type = 'chiqim' THEN COALESCE(et.name, 'Boshqa xarajat')
          ELSE 'Boshqa daromad'
        END AS category
      FROM cash_transactions ct
      JOIN cash_registers cr ON cr.id = ct.cash_register_id
      JOIN currencies cur ON cur.id = cr.currency_id
      LEFT JOIN expense_types et ON et.id = ct.expense_type_id
      LEFT JOIN expense_names en ON en.id = ct.expense_name_id
      WHERE ct.transaction_date >= $1 AND ct.transaction_date <= $2
        AND ${txScope.sql}
        AND NOT EXISTS (SELECT 1 FROM region_transfers rt WHERE rt.from_transaction_id = ct.id OR rt.to_transaction_id = ct.id)
        AND NOT EXISTS (SELECT 1 FROM cash_conversions cc WHERE cc.from_transaction_id = ct.id OR cc.to_transaction_id = ct.id)
    )`;
  const txParams = [prevFrom, to, from, ...txScope.params];

  const salesScope = regionScopeSql(req, 's.region_id', 3, { nullable: true });
  const [daily, categories, recent, sales] = await Promise.all([
    pool.query(
      `${classified}
      SELECT to_char(transaction_date, 'YYYY-MM-DD') AS day, currency_id,
        COALESCE(SUM(CASE WHEN doc_type = 'kirim' THEN amount ELSE 0 END), 0) AS kirim,
        COALESCE(SUM(CASE WHEN doc_type = 'chiqim' THEN amount ELSE 0 END), 0) AS chiqim
      FROM tx WHERE $3::date IS NOT NULL
      GROUP BY transaction_date, currency_id ORDER BY transaction_date`,
      txParams
    ),
    pool.query(
      `${classified}
      SELECT doc_type, category, currency_id, SUM(amount) AS total, COUNT(*)::int AS count
      FROM tx WHERE transaction_date >= $3
      GROUP BY doc_type, category, currency_id`,
      txParams
    ),
    pool.query(
      `${classified}
      SELECT id, doc_type, to_char(transaction_date, 'YYYY-MM-DD') AS day, amount, currency_id, currency_name,
        cash_register_name, counterparty_name, expense_name_name, note, category
      FROM tx WHERE transaction_date >= $3
      ORDER BY transaction_date DESC, id DESC LIMIT 8`,
      txParams
    ),
    pool.query(
      `SELECT to_char(s.transaction_date, 'YYYY-MM-DD') AS day, s.currency_id,
        SUM(s.total_amount) AS amount, SUM(s.total_profit) AS profit, COUNT(*)::int AS count
      FROM sales s
      WHERE s.transaction_date >= $1 AND s.transaction_date <= $2 AND ${salesScope.sql}
      GROUP BY s.transaction_date, s.currency_id ORDER BY s.transaction_date`,
      [prevFrom, to, ...salesScope.params]
    ),
  ]);

  const num = (rows, keys) => rows.map((r) => ({ ...r, ...Object.fromEntries(keys.map((k) => [k, Number(r[k])])) }));
  res.json({
    daily: num(daily.rows, ['kirim', 'chiqim']),
    categories: num(categories.rows, ['total']),
    recent: num(recent.rows, ['amount']),
    sales: num(sales.rows, ['amount', 'profit']),
  });
});

// Hudud bo'yicha kassa sverkasi: yuqoridagi hisobotning kassa kesimidagi
// varianti - har bir hudud ichida, o'sha hududga bog'liq Boshlang'ich
// qoldiq/Kirim/Chiqim hujjatlari bo'lgan har bir Kassa alohida qatorda
// ko'rsatiladi (bitta kassa bir nechta hududda qatnashishi mumkin).
app.get('/api/reports/region-kassa-reconciliation', requireAuth, async (req, res) => {
  const scope = regionScopeSql(req, 'r.id', 1);
  const result = await pool.query(
    `
    WITH flows AS (
      SELECT cob.region_id, cob.cash_register_id, 'opening' AS kind, cob.amount
      FROM cash_opening_balances cob
      UNION ALL
      SELECT ct.region_id, ct.cash_register_id, ct.doc_type AS kind, ct.amount
      FROM cash_transactions ct
      WHERE ct.region_id IS NOT NULL
    )
    SELECT r.id AS region_id, r.name AS region_name,
      cr.id AS cash_register_id, cr.name AS cash_register_name,
      cur.id AS currency_id, cur.name AS currency_name,
      COALESCE(SUM(CASE WHEN f.kind = 'opening' THEN f.amount ELSE 0 END), 0) AS opening_total,
      COALESCE(SUM(CASE WHEN f.kind = 'kirim' THEN f.amount ELSE 0 END), 0) AS kirim_total,
      COALESCE(SUM(CASE WHEN f.kind = 'chiqim' THEN f.amount ELSE 0 END), 0) AS chiqim_total
    FROM flows f
    JOIN regions r ON r.id = f.region_id
    JOIN cash_registers cr ON cr.id = f.cash_register_id
    JOIN currencies cur ON cur.id = cr.currency_id
    WHERE ${scope.sql}
    GROUP BY r.id, r.name, cr.id, cr.name, cur.id, cur.name
    ORDER BY r.name, cr.name
  `,
    scope.params
  );
  res.json(result.rows);
});

// Hudud bo'yicha haqdorlik/qarzdorlik: har bir hudud+valyuta uchun, o'sha
// hududda YARATILGAN barcha hujjatlar (Boshlang'ich qarz + Kirim/Chiqim +
// Mahsulot kirimi) asosidagi balanslar musbat (bizga qarzdor) va manfiy (biz
// qarzdor) qismlarga ajratilib yig'iladi. Hujjatning o'z hududi ishlatiladi
// (masalan boshqa hududdan kiritilgan to'lov o'sha hududga tushadi), agar
// hujjatda hudud ko'rsatilmagan bo'lsa kontragentning o'ziga biriktirilgan
// hududiga zaxira sifatida tushadi.
app.get('/api/reports/region-balances', requireAuth, async (req, res) => {
  const scope = regionScopeSql(req, 'r.id', 1);
  const result = await pool.query(
    `
    WITH counterparty_regions AS (
      SELECT 'supplier' AS counterparty_type, id AS counterparty_id, region_id FROM suppliers
      UNION ALL
      SELECT 'customer', id, region_id FROM customers
      UNION ALL
      SELECT 'individual', id, region_id FROM individuals
    ),
    deltas AS (
      SELECT counterparty_type, counterparty_id, currency_id, region_id,
        CASE WHEN direction = 'they_owe_us' THEN amount ELSE -amount END AS delta
      FROM counterparty_debts
      UNION ALL
      SELECT ct.counterparty_type, ct.counterparty_id, COALESCE(ct.currency_id, cr.currency_id) AS currency_id, ct.region_id,
        CASE WHEN ct.doc_type = 'chiqim' THEN COALESCE(ct.debt_amount, ct.amount) ELSE -COALESCE(ct.debt_amount, ct.amount) END AS delta
      FROM cash_transactions ct
      JOIN cash_registers cr ON cr.id = ct.cash_register_id
      WHERE ct.counterparty_type IS NOT NULL AND ct.counterparty_id IS NOT NULL
        AND ${NOT_CAPITAL_INVESTOR_PAYMENT}
      UNION ALL
      SELECT 'supplier' AS counterparty_type, gr.supplier_id AS counterparty_id, gr.currency_id, wh.region_id,
        -gr.total_amount AS delta
      FROM goods_receipts gr
      LEFT JOIN warehouses wh ON wh.id = gr.warehouse_id
      UNION ALL
      SELECT fap.counterparty_type, fap.counterparty_id, fap.currency_id, fap.region_id,
        -fap.amount AS delta
      FROM fixed_asset_purchases fap
      UNION ALL
      SELECT 'supplier' AS counterparty_type, lr.supplier_id AS counterparty_id, lr.currency_id, lr.region_id,
        -lr.total_amount AS delta
      FROM livestock_receipts lr
      UNION ALL
      SELECT ls.counterparty_type AS counterparty_type, ls.counterparty_id, lb.currency_id, ls.region_id,
        ls.sale_amount AS delta
      FROM livestock_sales ls
      JOIN livestock_batches lb ON lb.id = ls.livestock_batch_id
      UNION ALL
      SELECT s.counterparty_type AS counterparty_type, s.counterparty_id, s.currency_id, s.region_id,
        s.total_amount AS delta
      FROM sales s
      WHERE s.counterparty_type IS NOT NULL AND s.counterparty_id IS NOT NULL
    ),
    deltas_resolved AS (
      SELECT d.counterparty_type, d.counterparty_id, d.currency_id,
        COALESCE(d.region_id, cpr.region_id) AS region_id, d.delta
      FROM deltas d
      LEFT JOIN counterparty_regions cpr
        ON cpr.counterparty_type = d.counterparty_type AND cpr.counterparty_id = d.counterparty_id
    ),
    counterparty_region_balances AS (
      SELECT counterparty_type, counterparty_id, currency_id, region_id, SUM(delta) AS balance
      FROM deltas_resolved
      WHERE region_id IS NOT NULL
      GROUP BY counterparty_type, counterparty_id, currency_id, region_id
      HAVING SUM(delta) != 0
    )
    SELECT r.id AS region_id, r.name AS region_name, cur.id AS currency_id, cur.name AS currency_name,
      COALESCE(SUM(CASE WHEN cb.balance > 0 THEN cb.balance ELSE 0 END), 0) AS receivable,
      COALESCE(SUM(CASE WHEN cb.balance < 0 THEN -cb.balance ELSE 0 END), 0) AS payable
    FROM counterparty_region_balances cb
    JOIN regions r ON r.id = cb.region_id
    JOIN currencies cur ON cur.id = cb.currency_id
    WHERE ${scope.sql}
    GROUP BY r.id, r.name, cur.id, cur.name
    ORDER BY r.name, cur.name
  `,
    scope.params
  );
  res.json(result.rows);
});

// Kontragentlar bo'yicha haqdorlik/qarzdorlik: yuqoridagi hisobotning hudud
// o'rniga har bir kontragentning o'zi kesimidagi varianti - har bir
// kontragent+valyuta+hudud uchun joriy balans (Boshlang'ich qarz + Kirim/Chiqim)
// musbat (bizga qarzdor - haqdorlik) va manfiy (biz qarzdor - qarzdorlik)
// tomonga ajratiladi. Hudud sifatida kontragent yaratilgandagi hudud emas,
// balki har bir qarzdorlik hujjatida (Boshlang'ich qarz/Kirim/Chiqim/Mahsulot
// kirimi) tanlangan hudud olinadi - shu bo'yicha bir kontragent bir nechta
// hududda alohida balansga ega bo'lishi mumkin.
app.get('/api/reports/counterparty-balances', requireAuth, async (req, res) => {
  const scope = regionScopeSql(req, 'cb.region_id', 1, { nullable: true });
  const result = await pool.query(
    `
    WITH counterparty_names AS (
      SELECT 'supplier' AS counterparty_type, id AS counterparty_id, name, region_id FROM suppliers
      UNION ALL
      SELECT 'customer', id, name, region_id FROM customers
      UNION ALL
      SELECT 'individual', id, name, region_id FROM individuals
    ),
    deltas AS (
      SELECT counterparty_type, counterparty_id, currency_id, region_id,
        CASE WHEN direction = 'they_owe_us' THEN amount ELSE -amount END AS delta
      FROM counterparty_debts
      UNION ALL
      SELECT ct.counterparty_type, ct.counterparty_id, COALESCE(ct.currency_id, cr.currency_id) AS currency_id, ct.region_id,
        CASE WHEN ct.doc_type = 'chiqim' THEN COALESCE(ct.debt_amount, ct.amount) ELSE -COALESCE(ct.debt_amount, ct.amount) END AS delta
      FROM cash_transactions ct
      JOIN cash_registers cr ON cr.id = ct.cash_register_id
      WHERE ct.counterparty_type IS NOT NULL AND ct.counterparty_id IS NOT NULL
        AND ${NOT_CAPITAL_INVESTOR_PAYMENT}
      UNION ALL
      SELECT 'supplier' AS counterparty_type, gr.supplier_id AS counterparty_id, gr.currency_id, wh.region_id,
        -gr.total_amount AS delta
      FROM goods_receipts gr
      LEFT JOIN warehouses wh ON wh.id = gr.warehouse_id
      UNION ALL
      SELECT fap.counterparty_type, fap.counterparty_id, fap.currency_id, fap.region_id,
        -fap.amount AS delta
      FROM fixed_asset_purchases fap
      UNION ALL
      SELECT 'supplier' AS counterparty_type, lr.supplier_id AS counterparty_id, lr.currency_id, lr.region_id,
        -lr.total_amount AS delta
      FROM livestock_receipts lr
      UNION ALL
      SELECT ls.counterparty_type AS counterparty_type, ls.counterparty_id, lb.currency_id, ls.region_id,
        ls.sale_amount AS delta
      FROM livestock_sales ls
      JOIN livestock_batches lb ON lb.id = ls.livestock_batch_id
      UNION ALL
      SELECT s.counterparty_type AS counterparty_type, s.counterparty_id, s.currency_id, s.region_id,
        s.total_amount AS delta
      FROM sales s
      WHERE s.counterparty_type IS NOT NULL AND s.counterparty_id IS NOT NULL
    ),
    deltas_resolved AS (
      SELECT d.counterparty_type, d.counterparty_id, d.currency_id,
        COALESCE(d.region_id, cn.region_id) AS region_id, d.delta
      FROM deltas d
      LEFT JOIN counterparty_names cn
        ON cn.counterparty_type = d.counterparty_type AND cn.counterparty_id = d.counterparty_id
    ),
    counterparty_balances AS (
      SELECT counterparty_type, counterparty_id, currency_id, region_id, SUM(delta) AS balance
      FROM deltas_resolved
      GROUP BY counterparty_type, counterparty_id, currency_id, region_id
      HAVING SUM(delta) != 0
    )
    SELECT cb.counterparty_type, cb.counterparty_id, cn.name AS counterparty_name,
      cb.region_id, rg.name AS region_name, b.id AS branch_id, b.name AS branch_name,
      c.id AS company_id, c.name AS company_name,
      cur.id AS currency_id, cur.name AS currency_name,
      CASE WHEN cb.balance > 0 THEN cb.balance ELSE 0 END AS receivable,
      CASE WHEN cb.balance < 0 THEN -cb.balance ELSE 0 END AS payable
    FROM counterparty_balances cb
    JOIN counterparty_names cn ON cn.counterparty_type = cb.counterparty_type AND cn.counterparty_id = cb.counterparty_id
    LEFT JOIN regions rg ON rg.id = cb.region_id
    LEFT JOIN branches b ON b.id = rg.branch_id
    LEFT JOIN companies c ON c.id = b.company_id
    JOIN currencies cur ON cur.id = cb.currency_id
    WHERE ${scope.sql}
    ORDER BY cn.name, cur.name
  `,
    scope.params
  );
  res.json(result.rows);
});

// Mahsulot qoldig'i: har bir mahsulot + ombor bo'yicha, qoldiq partiyalar
// (remaining_quantity > 0) yig'indisi - Sotish (FIFO) uchun kuzatilayotgan
// haqiqiy ombor qoldig'i.
// Har bir qoldiq partiya (goods_receipt_items, remaining_quantity > 0)
// alohida qator sifatida, FIFO tartibida (sana, keyin id) qaytariladi -
// shunda qaysi partiya birinchi sotilishini (eng eski, eng tepada) va uning
// o'z kirim narxini ko'rish mumkin.
app.get('/api/reports/product-stock', requireAuth, async (req, res) => {
  const scope = companyScopeSql(req, 'p.company_id', 1);
  const result = await pool.query(
    `
    SELECT p.id AS product_id, p.name AS product_name, u.name AS unit_name,
      wh.id AS warehouse_id, wh.name AS warehouse_name,
      rg.id AS region_id, rg.name AS region_name,
      gri.id AS lot_id, gr.transaction_date, gr.invoice_number,
      gri.purchase_price, gri.remaining_quantity AS quantity
    FROM goods_receipt_items gri
    JOIN goods_receipts gr ON gr.id = gri.goods_receipt_id
    JOIN products p ON p.id = gri.product_id
    LEFT JOIN units u ON u.id = p.unit_id
    LEFT JOIN warehouses wh ON wh.id = gr.warehouse_id
    LEFT JOIN regions rg ON rg.id = wh.region_id
    WHERE gri.remaining_quantity > 0 AND ${scope.sql}
    ORDER BY p.name, gr.transaction_date ASC, gri.id ASC
  `,
    scope.params
  );
  res.json(result.rows);
});

// Mahsulot sverkasi: tanlangan Mahsulot (+ ixtiyoriy Ombor) bo'yicha barcha
// harakatlar (Mahsulot kirimi / Savdo / Partiyaga mahsulot xarajati) sana
// tartibida, har biri alohida qator sifatida - Hisob-kitob (bank) ko'chirmasi
// kabi. Davr boshiga qoldiq = shu davrgacha bo'lgan barcha harakatlarning
// Kirim-Chiqim yig'indisi; Davr oxiriga qoldiq = boshlang'ich + davr ichidagi
// Kirim - Chiqim. Sana solishtirish butunlay SQL'da (Postgres DATE turi)
// bajariladi - JS'da `new Date(...)` orqali solishtirish soat mintaqasi
// tufayli bir kunga siljib ketishi mumkin edi (masalan UTC+5'da).
app.get('/api/reports/product-ledger', requireAuth, async (req, res) => {
  const productId = req.query.productId ? Number(req.query.productId) : null;
  const warehouseId = req.query.warehouseId ? Number(req.query.warehouseId) : null;
  const from = req.query.from || null;
  const to = req.query.to || null;
  if (!productId) {
    res.status(400).json({ error: 'Mahsulot tanlanishi shart.' });
    return;
  }
  if (!(await idsBelongToCompany(req, 'products', [productId]))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  // Ombor tanlanmasa filial foydalanuvchisiga (req.branchId) faqat o'z
  // hududlaridagi omborlar; tanlangan ombor ham qamrovda bo'lishi shart.
  let warehouseIds = warehouseId ? [warehouseId] : null;
  if (req.branchId) {
    const wh = await pool.query('SELECT id FROM warehouses WHERE region_id = ANY($1::int[])', [req.allowedRegionIds || []]);
    const allowed = wh.rows.map((r) => r.id);
    if (warehouseId && !allowed.includes(warehouseId)) {
      res.status(403).json({ error: 'Bu ombor sizning filialingizga tegishli emas.' });
      return;
    }
    if (!warehouseId) warehouseIds = allowed;
  }

  const result = await pool.query(
    `
    WITH tx AS (
      SELECT 'goods-receipt' AS doc_type, gr.id AS doc_id, gr.invoice_number, gr.transaction_date,
        s.name AS counterparty_name, gri.quantity AS kirim_qty, 0 AS chiqim_qty
      FROM goods_receipt_items gri
      JOIN goods_receipts gr ON gr.id = gri.goods_receipt_id
      LEFT JOIN suppliers s ON s.id = gr.supplier_id
      WHERE gri.product_id = $1 AND ($2::int[] IS NULL OR gr.warehouse_id = ANY($2))

      UNION ALL

      SELECT 'sale' AS doc_type, sa.id, sa.invoice_number, sa.transaction_date,
        CASE sa.counterparty_type
          WHEN 'customer' THEN (SELECT name FROM customers WHERE id = sa.counterparty_id)
          WHEN 'individual' THEN (SELECT name FROM individuals WHERE id = sa.counterparty_id)
        END AS counterparty_name,
        0 AS kirim_qty, si.quantity AS chiqim_qty
      FROM sale_items si
      JOIN sales sa ON sa.id = si.sale_id
      WHERE si.product_id = $1 AND ($2::int[] IS NULL OR sa.warehouse_id = ANY($2))

      UNION ALL

      SELECT 'livestock-product-expense' AS doc_type, lpe.id, lpe.invoice_number, lpe.transaction_date,
        (SELECT string_agg(lb.animal_name, ', ' ORDER BY lb.animal_name)
         FROM livestock_product_expense_allocations lpea
         JOIN livestock_batches lb ON lb.id = lpea.livestock_batch_id
         WHERE lpea.livestock_product_expense_id = lpe.id) AS counterparty_name,
        0 AS kirim_qty, lpe.quantity AS chiqim_qty
      FROM livestock_product_expenses lpe
      WHERE lpe.product_id = $1 AND ($2::int[] IS NULL OR lpe.warehouse_id = ANY($2))
    )
    -- transaction_date XOM (DATE) holda qaytariladi, formatlash frontendda -
    -- avvalgi to_char(..., 'DD.MM.YYYY') SHU NOM bilan qaytarilgani uchun,
    -- pastdagi ORDER BY sananing o'ziga emas, "DD.MM.YYYY" MATNIGA nisbatan
    -- saralanardi (bir xil nomli alias ustun ustiga yozib yuboradi) - oylar
    -- aralash davrda sverka notog'ri tartibda chiqardi (2026-10-21 da
    -- topildi, xuddi shu bug cash-ledger'da ham bor edi, bir vaqtda tuzatildi).
    SELECT doc_type, doc_id, invoice_number, counterparty_name, kirim_qty, chiqim_qty,
      transaction_date,
      ($3::date IS NOT NULL AND transaction_date < $3::date) AS before_period
    FROM tx
    WHERE $4::date IS NULL OR transaction_date <= $4::date
    ORDER BY transaction_date ASC, doc_id ASC
    `,
    [productId, warehouseIds, from, to]
  );

  let openingBalance = 0;
  const periodRows = [];
  result.rows.forEach((row) => {
    const kirim = Number(row.kirim_qty);
    const chiqim = Number(row.chiqim_qty);
    if (row.before_period) {
      openingBalance += kirim - chiqim;
    } else {
      periodRows.push(row);
    }
  });

  const totalKirim = periodRows.reduce((sum, row) => sum + Number(row.kirim_qty), 0);
  const totalChiqim = periodRows.reduce((sum, row) => sum + Number(row.chiqim_qty), 0);
  const closingBalance = openingBalance + totalKirim - totalChiqim;

  res.json({ openingBalance, rows: periodRows, totalKirim, totalChiqim, closingBalance });
});

// Kassa sverkasi (bank ko'chirmasi uslubida): tanlangan Kassaning barcha
// harakatlari (Kassa qoldig'i / Kirim / Chiqim) sana tartibida, Mahsulot
// sverkasi bilan bir xil mantiqda. cash_registers.opening_balance (sanasiz,
// eski statik maydon) har doim "Davr boshiga qoldiq"ning bazasi sifatida
// qo'shiladi, undan keyin cash_opening_balances va cash_transactions
// yozuvlari sanaga qarab davr oldidan/ichidan ajratiladi.
app.get('/api/reports/cash-ledger', requireAuth, async (req, res) => {
  const cashRegisterId = req.query.cashRegisterId ? Number(req.query.cashRegisterId) : null;
  const regionId = req.query.regionId ? Number(req.query.regionId) : null;
  const from = req.query.from || null;
  const to = req.query.to || null;
  if (!cashRegisterId) {
    res.status(400).json({ error: 'Kassa tanlanishi shart.' });
    return;
  }

  const cashRegister = await pool.query(
    `SELECT cr.id, cr.name, cr.opening_balance, c.name AS currency_name
     FROM cash_registers cr JOIN currencies c ON c.id = cr.currency_id
     WHERE cr.id = $1`,
    [cashRegisterId]
  );
  if (!cashRegister.rows.length) {
    res.status(404).json({ error: 'Kassa topilmadi.' });
    return;
  }
  if (!(await recordBelongsToCompany(req, 'cash_registers', cashRegisterId))) {
    res.status(404).json({ error: 'Kassa topilmadi.' });
    return;
  }
  if (!regionIdInScope(req, regionId)) {
    res.status(403).json({ error: 'Bu Hudud sizning kompaniyangizga tegishli emas.' });
    return;
  }

  const result = await pool.query(
    `
    WITH tx AS (
      SELECT 'opening-balance' AS doc_type, cob.id AS doc_id, cob.invoice_number, cob.transaction_date,
        r.name AS counterparty_name, cob.amount AS kirim_amt, 0 AS chiqim_amt
      FROM cash_opening_balances cob
      LEFT JOIN regions r ON r.id = cob.region_id
      WHERE cob.cash_register_id = $1 AND ($2::int[] IS NULL OR cob.region_id = ANY($2))

      UNION ALL

      SELECT ct.doc_type, ct.id, ct.invoice_number, ct.transaction_date,
        COALESCE(
          CASE ct.counterparty_type
            WHEN 'supplier' THEN (SELECT name FROM suppliers WHERE id = ct.counterparty_id)
            WHEN 'customer' THEN (SELECT name FROM customers WHERE id = ct.counterparty_id)
            WHEN 'individual' THEN (SELECT name FROM individuals WHERE id = ct.counterparty_id)
            WHEN 'investor' THEN (SELECT name FROM investors WHERE id = ct.counterparty_id)
          END,
          (SELECT name FROM expense_names WHERE id = ct.expense_name_id),
          (SELECT name FROM expense_types WHERE id = ct.expense_type_id)
        ) AS counterparty_name,
        CASE WHEN ct.doc_type = 'kirim' THEN ct.amount ELSE 0 END AS kirim_amt,
        CASE WHEN ct.doc_type = 'chiqim' THEN ct.amount ELSE 0 END AS chiqim_amt
      FROM cash_transactions ct
      WHERE ct.cash_register_id = $1 AND ($2::int[] IS NULL OR ct.region_id = ANY($2))
    )
    -- transaction_date XOM (DATE) holda qaytariladi, formatlash frontendda
    -- (dateFormatter) - avval bu yerda to_char(..., 'DD.MM.YYYY') bilan
    -- matnga aylantirilib SHU NOM bilan qaytarilgani uchun, pastdagi
    -- ORDER BY aslida sananing o'ziga emas, "DD.MM.YYYY" MATNIGA nisbatan
    -- saralanardi (bir xil nomli alias ustun ustiga yozib yuboradi) - oylar
    -- aralash davrda sverka butunlay notog'ri tartibda chiqardi (2026-10-21
    -- da topildi, masalan "25.01.2026" "03.12.2026"dan KEYIN chiqardi).
    SELECT doc_type, doc_id, invoice_number, counterparty_name, kirim_amt, chiqim_amt,
      transaction_date,
      ($3::date IS NOT NULL AND transaction_date < $3::date) AS before_period
    FROM tx
    WHERE $4::date IS NULL OR transaction_date <= $4::date
    ORDER BY transaction_date ASC, doc_id ASC
    `,
    [cashRegisterId, regionFilterIds(req, regionId), from, to]
  );

  // cr.opening_balance hech qaysi hududga bog'lanmagan - filial
  // foydalanuvchisiga (req.branchId) ko'rsatilmaydi.
  let openingBalance = req.branchId ? 0 : Number(cashRegister.rows[0].opening_balance);
  const periodRows = [];
  result.rows.forEach((row) => {
    const kirim = Number(row.kirim_amt);
    const chiqim = Number(row.chiqim_amt);
    if (row.before_period) {
      openingBalance += kirim - chiqim;
    } else {
      periodRows.push(row);
    }
  });

  const totalKirim = periodRows.reduce((sum, row) => sum + Number(row.kirim_amt), 0);
  const totalChiqim = periodRows.reduce((sum, row) => sum + Number(row.chiqim_amt), 0);
  const closingBalance = openingBalance + totalKirim - totalChiqim;

  res.json({
    cashRegisterName: cashRegister.rows[0].name,
    currencyName: cashRegister.rows[0].currency_name,
    openingBalance,
    rows: periodRows,
    totalKirim,
    totalChiqim,
    closingBalance,
  });
});

// Partiyalar bo'yicha tannarx/xarajat hisoboti: har bir partiya uchun xarid
// summasi + unga taqsimlangan boquv (pul, xarajat turlari kesimida) va
// mahsulot (yem) xarajatlari yig'indisi (= tannarx), bosh boshiga tannarx,
// shuningdek sotuv jami - foyda/zararni ko'rish uchun.
app.get('/api/reports/livestock-batches', requireAuth, async (req, res) => {
  const scope = regionScopeSql(req, 'lb.region_id', 1);
  const result = await pool.query(
    `
    SELECT lb.id, lb.invoice_number, lb.transaction_date, lb.animal_name, lb.batch_type, lb.head_count, lb.remaining_head_count,
      lb.purchase_amount, lb.currency_id, c.name AS currency_name,
      rg.name AS region_name, (SELECT string_agg(DISTINCT rs.name, ', ') FROM livestock_receipts lr JOIN suppliers rs ON rs.id = lr.supplier_id
        WHERE lr.livestock_batch_id = lb.id) AS supplier_name, lb.status,
      COALESCE(exp.total, 0) AS expense_total,
      COALESCE(pexp.total, 0) AS product_expense_total,
      lb.purchase_amount + COALESCE(exp.total, 0) + COALESCE(pexp.total, 0) AS total_cost,
      COALESCE(sale.total, 0) AS total_sale,
      COALESCE(sale.head_count, 0) AS sold_head_count,
      COALESCE(exp.breakdown, '[]'::json) AS expense_breakdown
    FROM livestock_batches lb
    JOIN currencies c ON c.id = lb.currency_id
    JOIN regions rg ON rg.id = lb.region_id
    LEFT JOIN (
      SELECT livestock_batch_id, SUM(amt) AS total,
        json_agg(json_build_object('label', name, 'amount', amt) ORDER BY name) AS breakdown
      FROM (
        SELECT lea.livestock_batch_id, et.name, SUM(lea.amount) AS amt
        FROM livestock_expense_allocations lea
        JOIN livestock_expenses le ON le.id = lea.livestock_expense_id
        JOIN expense_types et ON et.id = le.expense_type_id
        GROUP BY lea.livestock_batch_id, et.name
      ) t
      GROUP BY livestock_batch_id
    ) exp ON exp.livestock_batch_id = lb.id
    LEFT JOIN (SELECT livestock_batch_id, SUM(amount) AS total FROM livestock_product_expense_allocations GROUP BY livestock_batch_id) pexp
      ON pexp.livestock_batch_id = lb.id
    LEFT JOIN (SELECT livestock_batch_id, SUM(sale_amount) AS total, SUM(head_count) AS head_count FROM livestock_sales GROUP BY livestock_batch_id) sale
      ON sale.livestock_batch_id = lb.id
    WHERE ${scope.sql}
    ORDER BY lb.id DESC
  `,
    scope.params
  );
  res.json(result.rows);
});

// Moliyaviy balans (dashboard uchun): butun tashkilot bo'yicha, hududlarga
// ajratmasdan, valyuta kesimida Aktiv (Kassa qoldig'i + Ombor qoldig'i (mahsulot
// kirim narxida + chorvachilik partiyasining qolgan bosh soniga to'g'ri keladigan
// tannarx - xarid summasi + unga taqsimlangan boquv/mahsulot xarajatlari, bosh
// boshiga proporsional) + Debitorlik - bizga qarzdorlar) va Passiv (Kreditorlik -
// biz qarzdor bo'lgan kontragentlar, shu jumladan hali to'lanmagan Mahsulot
// kirimi va Chorvachilik partiyasi summalari - tovar/partiya kelganda ombor
// Aktivga qo'shiladi, shuning uchun unga mos qarz ham Passivga qo'shilishi kerak).
app.get('/api/reports/financial-balance', requireAuth, async (req, res) => {
  // Hisobotlar > Balans ekranida Kompaniya majburiy, Filial va Hudud ixtiyoriy
  // (kaskad) filtrlar. Ularning barchasi oxir-oqibat "qaysi hududlar hisobga
  // olinadi" degan ro'yxatga aylantiriladi (Hudud tanlansa - o'sha bitta hudud,
  // Filial tanlansa - shu filialning barcha hududlari, Kompaniya tanlansa -
  // shu kompaniyaning barcha hududlari, hech narsa tanlanmasa - filtr yo'q).
  // Kassaning "cr.opening_balance" ustuni (registr yaratilgandagi boshlang'ich
  // summa) hech qanday Hududga bog'lanmagani uchun faqat filtr umuman
  // bo'lmaganda hisobga olinadi.
  const companyId = req.query.companyId ? Number(req.query.companyId) : null;
  const branchId = req.query.branchId ? Number(req.query.branchId) : null;
  const regionId = req.query.regionId ? Number(req.query.regionId) : null;

  // Kompaniyaga biriktirilgan foydalanuvchi uchun so'rovdagi companyId
  // e'tiborga olinmaydi (IDOR oldini olish) - hisobot doim o'z kompaniyasi
  // doirasida, branchId/regionId esa shu doira ICHIDA torroq filtr sifatida
  // ishlatiladi. Faqat platforma operatori (req.companyId === null) so'rovdagi
  // companyId'dan erkin foydalanadi (hech narsa tanlanmasa - hammasi ko'rinadi).
  let allowedRegionIds = null;
  let effectiveCompanyId = req.companyId;
  if (regionId) {
    allowedRegionIds = regionIdInScope(req, regionId) ? [regionId] : [];
  } else if (branchId) {
    const r = await pool.query('SELECT id FROM regions WHERE branch_id = $1', [branchId]);
    allowedRegionIds = r.rows.map((row) => row.id).filter((id) => regionIdInScope(req, id));
  } else if (req.companyId !== null) {
    allowedRegionIds = req.allowedRegionIds;
  } else if (companyId) {
    effectiveCompanyId = companyId;
    const r = await pool.query(
      'SELECT r.id FROM regions r JOIN branches b ON b.id = r.branch_id WHERE b.company_id = $1',
      [companyId]
    );
    allowedRegionIds = r.rows.map((row) => row.id);
  }
  // cr.opening_balance (kassa registri yaratilgandagi, hech qanday Hududga
  // bog'lanmagan boshlang'ich summa) faqat regionId/branchId tanlanmagan
  // ("to'liq kompaniya" ko'rinishi) holatda hisobga olinadi.
  const includeOpeningBalance = !branchId && !regionId && !req.branchId;

  // asOfDate berilsa - Balans SHU SANAGA nisbatan hisoblanadi (barcha
  // harakatlar shu sanagacha, inclusive). Berilmasa - COALESCE bilan
  // CURRENT_DATE olinadi, ya'ni eski (hozirgi) xatti-harakat aynan saqlanadi.
  // Ombor qoldig'i ham TARIXIY qayta tiklanadi: har bir kirim partiyasidan
  // (goods_receipt_items) shu sanagacha bo'lgan sotuv (sale_item_lots) va
  // mahsulot xarajati (livestock_product_expense_lots) miqdori ayiriladi;
  // har bir chorva partiyasidan shu sanagacha sotilgan bosh soni (livestock_sales)
  // ayiriladi, tannarxga esa faqat shu sanagacha yozilgan xarajatlar kiradi.
  const asOfDate = req.query.asOfDate || null;

  const result = await pool.query(
    `
    WITH cash_balances AS (
      SELECT cr.currency_id,
        SUM((CASE WHEN $2::boolean THEN cr.opening_balance ELSE 0 END)
          + COALESCE((SELECT SUM(amount) FROM cash_opening_balances WHERE cash_register_id = cr.id AND ($1::int[] IS NULL OR region_id = ANY($1)) AND transaction_date <= COALESCE($4::date, CURRENT_DATE)), 0)
          + COALESCE((SELECT SUM(amount) FROM cash_transactions WHERE cash_register_id = cr.id AND doc_type = 'kirim' AND ($1::int[] IS NULL OR region_id = ANY($1)) AND transaction_date <= COALESCE($4::date, CURRENT_DATE)), 0)
          - COALESCE((SELECT SUM(amount) FROM cash_transactions WHERE cash_register_id = cr.id AND doc_type = 'chiqim' AND ($1::int[] IS NULL OR region_id = ANY($1)) AND transaction_date <= COALESCE($4::date, CURRENT_DATE)), 0)
        ) AS cash
      FROM cash_registers cr
      WHERE $3::int IS NULL OR cr.company_id = $3
      GROUP BY cr.currency_id
    ),
    stock_balances AS (
      SELECT currency_id, SUM(stock) AS stock FROM (
        SELECT gr.currency_id,
          SUM(GREATEST(0,
            gri.quantity
            - COALESCE((
                SELECT SUM(sil.quantity_taken) FROM sale_item_lots sil
                JOIN sale_items si ON si.id = sil.sale_item_id
                JOIN sales s ON s.id = si.sale_id
                WHERE sil.goods_receipt_item_id = gri.id AND s.transaction_date <= COALESCE($4::date, CURRENT_DATE)
              ), 0)
            - COALESCE((
                SELECT SUM(lpel.quantity_taken) FROM livestock_product_expense_lots lpel
                JOIN livestock_product_expenses lpe ON lpe.id = lpel.livestock_product_expense_id
                WHERE lpel.goods_receipt_item_id = gri.id AND lpe.transaction_date <= COALESCE($4::date, CURRENT_DATE)
              ), 0)
          ) * gri.purchase_price) AS stock
        FROM goods_receipt_items gri
        JOIN goods_receipts gr ON gr.id = gri.goods_receipt_id
        WHERE gr.transaction_date <= COALESCE($4::date, CURRENT_DATE)
          AND ($1::int[] IS NULL OR gr.region_id = ANY($1))
        GROUP BY gr.currency_id
        UNION ALL
        SELECT lb.currency_id,
          SUM(${livestockStockValueSql('$4')}) AS stock
        FROM livestock_batches lb
        WHERE lb.transaction_date <= COALESCE($4::date, CURRENT_DATE)
          AND ($1::int[] IS NULL OR lb.region_id = ANY($1))
        GROUP BY lb.currency_id
      ) combined
      GROUP BY currency_id
    ),
    counterparty_deltas AS (
      SELECT counterparty_type, counterparty_id, currency_id,
        CASE WHEN direction = 'they_owe_us' THEN amount ELSE -amount END AS delta
      FROM counterparty_debts
      WHERE ($1::int[] IS NULL OR region_id = ANY($1)) AND transaction_date <= COALESCE($4::date, CURRENT_DATE)
      UNION ALL
      SELECT ct.counterparty_type, ct.counterparty_id, COALESCE(ct.currency_id, cr.currency_id) AS currency_id,
        CASE WHEN ct.doc_type = 'chiqim' THEN COALESCE(ct.debt_amount, ct.amount) ELSE -COALESCE(ct.debt_amount, ct.amount) END AS delta
      FROM cash_transactions ct
      JOIN cash_registers cr ON cr.id = ct.cash_register_id
      WHERE ct.counterparty_type IS NOT NULL AND ct.counterparty_id IS NOT NULL
        AND ($1::int[] IS NULL OR ct.region_id = ANY($1)) AND ct.transaction_date <= COALESCE($4::date, CURRENT_DATE)
        AND ${NOT_CAPITAL_INVESTOR_PAYMENT}
      UNION ALL
      SELECT 'supplier' AS counterparty_type, gr.supplier_id AS counterparty_id, gr.currency_id,
        -gr.total_amount AS delta
      FROM goods_receipts gr
      WHERE ($1::int[] IS NULL OR gr.region_id = ANY($1)) AND gr.transaction_date <= COALESCE($4::date, CURRENT_DATE)
      UNION ALL
      SELECT fap.counterparty_type, fap.counterparty_id, fap.currency_id,
        -fap.amount AS delta
      FROM fixed_asset_purchases fap
      WHERE ($1::int[] IS NULL OR fap.region_id = ANY($1)) AND fap.transaction_date <= COALESCE($4::date, CURRENT_DATE)
      UNION ALL
      SELECT 'investor' AS counterparty_type, iob.investor_id AS counterparty_id, iob.currency_id,
        -iob.amount AS delta
      FROM investor_opening_balances iob
      WHERE ($1::int[] IS NULL OR iob.region_id = ANY($1)) AND iob.transaction_date <= COALESCE($4::date, CURRENT_DATE)
      UNION ALL
      SELECT 'supplier' AS counterparty_type, lr.supplier_id AS counterparty_id, lr.currency_id,
        -lr.total_amount AS delta
      FROM livestock_receipts lr
      WHERE ($1::int[] IS NULL OR lr.region_id = ANY($1)) AND lr.transaction_date <= COALESCE($4::date, CURRENT_DATE)
      UNION ALL
      SELECT ls.counterparty_type, ls.counterparty_id, lb.currency_id,
        ls.sale_amount AS delta
      FROM livestock_sales ls
      JOIN livestock_batches lb ON lb.id = ls.livestock_batch_id
      WHERE ($1::int[] IS NULL OR ls.region_id = ANY($1)) AND ls.transaction_date <= COALESCE($4::date, CURRENT_DATE)
      UNION ALL
      SELECT s.counterparty_type, s.counterparty_id, s.currency_id,
        s.total_amount AS delta
      FROM sales s
      WHERE s.counterparty_type IS NOT NULL AND s.counterparty_id IS NOT NULL
        AND ($1::int[] IS NULL OR s.region_id = ANY($1)) AND s.transaction_date <= COALESCE($4::date, CURRENT_DATE)
    ),
    counterparty_balances AS (
      SELECT counterparty_type, counterparty_id, currency_id, SUM(delta) AS balance
      FROM counterparty_deltas
      GROUP BY counterparty_type, counterparty_id, currency_id
      HAVING SUM(delta) != 0
    ),
    counterparty_totals AS (
      SELECT currency_id,
        COALESCE(SUM(CASE WHEN balance > 0 THEN balance ELSE 0 END), 0) AS receivable,
        COALESCE(SUM(CASE WHEN balance < 0 THEN -balance ELSE 0 END), 0) AS payable
      FROM counterparty_balances
      GROUP BY currency_id
    )
    SELECT cur.id AS currency_id, cur.name AS currency_name,
      COALESCE(cb.cash, 0) AS cash,
      COALESCE(sb.stock, 0) AS stock,
      COALESCE(ct.receivable, 0) AS receivable,
      COALESCE(ct.payable, 0) AS payable
    FROM currencies cur
    LEFT JOIN cash_balances cb ON cb.currency_id = cur.id
    LEFT JOIN stock_balances sb ON sb.currency_id = cur.id
    LEFT JOIN counterparty_totals ct ON ct.currency_id = cur.id
    WHERE COALESCE(cb.cash, 0) != 0 OR COALESCE(sb.stock, 0) != 0
      OR COALESCE(ct.receivable, 0) != 0 OR COALESCE(ct.payable, 0) != 0
    ORDER BY cur.name
  `,
    [allowedRegionIds, includeOpeningBalance, effectiveCompanyId, asOfDate]
  );

  // Debitorlik/Kreditorlik ustiga bosilganda qaysi kontragentda ekanligini
  // ko'rsatish uchun har bir kontragent (id) darajasida (turi + valyuta bilan
  // birga) balans - keyin nomi mos jadvaldan (suppliers/customers/...) olinadi.
  const byCounterparty = await pool.query(
    `
    WITH counterparty_deltas AS (
      SELECT counterparty_type, counterparty_id, currency_id,
        CASE WHEN direction = 'they_owe_us' THEN amount ELSE -amount END AS delta
      FROM counterparty_debts
      WHERE ($1::int[] IS NULL OR region_id = ANY($1)) AND transaction_date <= COALESCE($2::date, CURRENT_DATE)
      UNION ALL
      SELECT ct.counterparty_type, ct.counterparty_id, COALESCE(ct.currency_id, cr.currency_id) AS currency_id,
        CASE WHEN ct.doc_type = 'chiqim' THEN COALESCE(ct.debt_amount, ct.amount) ELSE -COALESCE(ct.debt_amount, ct.amount) END AS delta
      FROM cash_transactions ct
      JOIN cash_registers cr ON cr.id = ct.cash_register_id
      WHERE ct.counterparty_type IS NOT NULL AND ct.counterparty_id IS NOT NULL
        AND ($1::int[] IS NULL OR ct.region_id = ANY($1)) AND ct.transaction_date <= COALESCE($2::date, CURRENT_DATE)
        AND ${NOT_CAPITAL_INVESTOR_PAYMENT}
      UNION ALL
      SELECT 'supplier' AS counterparty_type, gr.supplier_id AS counterparty_id, gr.currency_id,
        -gr.total_amount AS delta
      FROM goods_receipts gr
      WHERE ($1::int[] IS NULL OR gr.region_id = ANY($1)) AND gr.transaction_date <= COALESCE($2::date, CURRENT_DATE)
      UNION ALL
      SELECT fap.counterparty_type, fap.counterparty_id, fap.currency_id,
        -fap.amount AS delta
      FROM fixed_asset_purchases fap
      WHERE ($1::int[] IS NULL OR fap.region_id = ANY($1)) AND fap.transaction_date <= COALESCE($2::date, CURRENT_DATE)
      UNION ALL
      SELECT 'investor' AS counterparty_type, iob.investor_id AS counterparty_id, iob.currency_id,
        -iob.amount AS delta
      FROM investor_opening_balances iob
      WHERE ($1::int[] IS NULL OR iob.region_id = ANY($1)) AND iob.transaction_date <= COALESCE($2::date, CURRENT_DATE)
      UNION ALL
      SELECT 'supplier' AS counterparty_type, lr.supplier_id AS counterparty_id, lr.currency_id,
        -lr.total_amount AS delta
      FROM livestock_receipts lr
      WHERE ($1::int[] IS NULL OR lr.region_id = ANY($1)) AND lr.transaction_date <= COALESCE($2::date, CURRENT_DATE)
      UNION ALL
      SELECT ls.counterparty_type, ls.counterparty_id, lb.currency_id,
        ls.sale_amount AS delta
      FROM livestock_sales ls
      JOIN livestock_batches lb ON lb.id = ls.livestock_batch_id
      WHERE ($1::int[] IS NULL OR ls.region_id = ANY($1)) AND ls.transaction_date <= COALESCE($2::date, CURRENT_DATE)
      UNION ALL
      SELECT s.counterparty_type, s.counterparty_id, s.currency_id,
        s.total_amount AS delta
      FROM sales s
      WHERE s.counterparty_type IS NOT NULL AND s.counterparty_id IS NOT NULL
        AND ($1::int[] IS NULL OR s.region_id = ANY($1)) AND s.transaction_date <= COALESCE($2::date, CURRENT_DATE)
    )
    SELECT counterparty_type, counterparty_id, currency_id, SUM(delta) AS balance
    FROM counterparty_deltas
    GROUP BY counterparty_type, counterparty_id, currency_id
    HAVING SUM(delta) != 0
  `,
    [allowedRegionIds, asOfDate]
  );
  const currencyRows = await pool.query('SELECT id, name FROM currencies');
  const currencyNameById = new Map(currencyRows.rows.map((c) => [c.id, c.name]));
  const [supplierNames, customerNames, individualNames, investorNames] = await Promise.all([
    pool.query('SELECT id, name FROM suppliers WHERE $1::int IS NULL OR company_id = $1', [effectiveCompanyId]),
    pool.query('SELECT id, name FROM customers WHERE $1::int IS NULL OR company_id = $1', [effectiveCompanyId]),
    pool.query('SELECT id, name FROM individuals WHERE $1::int IS NULL OR company_id = $1', [effectiveCompanyId]),
    pool.query('SELECT id, name FROM investors WHERE $1::int IS NULL OR company_id = $1', [effectiveCompanyId]),
  ]);
  const nameMapsByType = {
    supplier: new Map(supplierNames.rows.map((r) => [r.id, r.name])),
    customer: new Map(customerNames.rows.map((r) => [r.id, r.name])),
    individual: new Map(individualNames.rows.map((r) => [r.id, r.name])),
    investor: new Map(investorNames.rows.map((r) => [r.id, r.name])),
  };
  const counterpartyRows = byCounterparty.rows.map((row) => ({
    counterparty_type: row.counterparty_type,
    counterparty_name: nameMapsByType[row.counterparty_type]?.get(row.counterparty_id) || '',
    currency_id: row.currency_id,
    currency_name: currencyNameById.get(row.currency_id) || '',
    balance: row.balance,
  }));

  // "Kassa" ustiga bosilganda qaysi kassa registrida qancha pul borligini
  // ko'rsatish uchun har bir kassa registri darajasidagi balans.
  const cashRegisterRows = (
    await pool.query(
      `
    SELECT cr.id, cr.name, cr.currency_id, cur.name AS currency_name,
      (CASE WHEN $2::boolean THEN cr.opening_balance ELSE 0 END)
        + COALESCE((SELECT SUM(amount) FROM cash_opening_balances WHERE cash_register_id = cr.id AND ($1::int[] IS NULL OR region_id = ANY($1)) AND transaction_date <= COALESCE($4::date, CURRENT_DATE)), 0)
        + COALESCE((SELECT SUM(amount) FROM cash_transactions WHERE cash_register_id = cr.id AND doc_type = 'kirim' AND ($1::int[] IS NULL OR region_id = ANY($1)) AND transaction_date <= COALESCE($4::date, CURRENT_DATE)), 0)
        - COALESCE((SELECT SUM(amount) FROM cash_transactions WHERE cash_register_id = cr.id AND doc_type = 'chiqim' AND ($1::int[] IS NULL OR region_id = ANY($1)) AND transaction_date <= COALESCE($4::date, CURRENT_DATE)), 0)
      AS balance
    FROM cash_registers cr
    JOIN currencies cur ON cur.id = cr.currency_id
    WHERE $3::int IS NULL OR cr.company_id = $3
    ORDER BY cr.name
  `,
      [allowedRegionIds, includeOpeningBalance, effectiveCompanyId, asOfDate]
    )
  ).rows;

  // "Asosiy vositalar" - har bir vositaning qoldiq (kitob) qiymati, "Sotib
  // olish"/"Boshlang'ich qoldig'i" hujjatidan olingan asl summa va qo'lda
  // kiritilgan "Amortizatsiya" hujjatlari ayirilgan holda, valyuta bo'yicha
  // guruhlangan (avtomatik to'g'ri chiziqli formula 2026-10-20 da o'chirildi -
  // quyidagi fixedAssetDetailRows izohiga qarang). Boshlang'ich qoldiqda
  // valyuta yo'q - kompaniyaning asosiy valyutasi deb olinadi (u avval dollar
  // deb qotirib yozilgan edi, endi companies.base_currency_id dan olinadi).
  const usdCurrency = await getBaseCurrency(reportCurrencyCompanyId(req, effectiveCompanyId), currencyRows.rows);
  // "Asosiy vositalar" ustiga bosilganda VALYUTA emas, HAR BIR vositaning
  // o'zi (xarid summasi, muddat va to'plangan eskirish bilan birga)
  // ko'rsatilishi uchun - foydalanuvchi har bir vosita bo'yicha alohida
  // ko'ra oladi, ustidan yig'ilgan valyuta summasiga ishonib o'tirmasdan.
  // Eskirish FAQAT qo'lda kiritilgan "Amortizatsiya" hujjatlaridan keladi
  // (foydalanuvchi so'rovi: "Amortizatsiyani men uzim hisoblay qulda") -
  // useful_life_months/transaction_date shu yerda faqat ma'lumot sifatida
  // ko'rsatiladi, hisoblashda ishlatilmaydi.
  const fixedAssetDetailRows = usdCurrency
    ? (
        await pool.query(
          `
    WITH basis AS (
      SELECT fixed_asset_id, currency_id, amount, useful_life_months, transaction_date, region_id FROM fixed_asset_purchases
      UNION ALL
      SELECT fixed_asset_id, NULL::int AS currency_id, amount, useful_life_months, transaction_date, region_id FROM fixed_asset_opening_balances
    ),
    filtered_basis AS (
      -- asOfDate filtri shart - aks holda Balansni O'TGAN bir sanaga qarab
      -- ko'rsa ham, SHU SANADAN KEYIN sotib olingan vosita baribir to'liq
      -- Aktivga qo'shilib ketardi (uning counterparty_balances'dagi qarshi
      -- yozuvi esa to'g'ri chiqarib tashlanardi), "Balans farqi"ni aynan shu
      -- vosita summasiga teng qilib chiqarardi (2026-10-20 da topildi).
      SELECT * FROM basis
      WHERE ($2::int[] IS NULL OR region_id = ANY($2))
        AND transaction_date <= COALESCE($3::date, CURRENT_DATE)
    ),
    first_basis AS (
      SELECT DISTINCT ON (fixed_asset_id) fixed_asset_id, currency_id, amount, useful_life_months, transaction_date
      FROM filtered_basis
      ORDER BY fixed_asset_id, transaction_date ASC
    )
    SELECT fb.fixed_asset_id, fa.name AS fixed_asset_name,
      COALESCE(fb.currency_id, $1) AS currency_id,
      fb.amount AS purchase_amount, fb.useful_life_months, fb.transaction_date,
      COALESCE(manual.manual_total, 0) AS accumulated_depreciation,
      fb.amount - COALESCE(manual.manual_total, 0) AS book_value
    FROM first_basis fb
    JOIN fixed_assets fa ON fa.id = fb.fixed_asset_id
    LEFT JOIN LATERAL (
      -- Qo'lda kiritilgan "Amortizatsiya" hujjatlari - eskirishning YAGONA manbasi.
      SELECT SUM(fad.amount) AS manual_total
      FROM fixed_asset_depreciations fad
      WHERE fad.fixed_asset_id = fb.fixed_asset_id
        AND ($2::int[] IS NULL OR fad.region_id = ANY($2))
        AND fad.transaction_date <= COALESCE($3::date, CURRENT_DATE)
    ) manual ON true
    ORDER BY fa.name
  `,
          [usdCurrency.id, allowedRegionIds, asOfDate]
        )
      ).rows.map((row) => ({
        fixed_asset_id: row.fixed_asset_id,
        fixed_asset_name: row.fixed_asset_name,
        currency_id: row.currency_id,
        currency_name: currencyNameById.get(row.currency_id) || '',
        purchase_amount: row.purchase_amount,
        useful_life_months: row.useful_life_months,
        transaction_date: row.transaction_date,
        accumulated_depreciation: row.accumulated_depreciation,
        book_value: row.book_value,
      }))
    : [];

  // Ekranning yuqori qismidagi "Asosiy vositalar" jami (valyuta bo'yicha) -
  // yuqoridagi har-bir-vosita ro'yxatidan yig'ib chiqariladi, ikkinchi so'rov
  // shart emas.
  const fixedAssetRows = Object.values(
    fixedAssetDetailRows.reduce((acc, row) => {
      const key = row.currency_id;
      if (!acc[key]) acc[key] = { currency_id: row.currency_id, currency_name: row.currency_name, fixed_assets: 0 };
      acc[key].fixed_assets += Number(row.book_value) || 0;
      return acc;
    }, {})
  ).filter((row) => row.fixed_assets !== 0);

  // "Ustav" (equity) tarkibi - to'liq izoh computeEquityComponents() ustida.
  // Bu yerda faqat ekranga chiqariladigan qatorlarga aylantiriladi. Muhimi:
  // Ustavning barcha to'rt qatori qo'shilganda "Aktiv - Majburiyatlar"ga TENG
  // chiqadi, ya'ni "Balans farqi" nolga tushadi. Agar farq nolga tushmasa -
  // demak Aktivga ta'sir qiladigan yangi hujjat turi qo'shilgan-u, u shu
  // hisob-kitobga kiritilmagan.
  const equityComponents = await computeEquityComponents({
    allowedRegionIds,
    usdCurrencyId: usdCurrency ? usdCurrency.id : null,
    includeOpeningBalance,
    companyId: effectiveCompanyId,
    asOfDate,
  });
  const equityRow = (entry, key, value) => ({
    currency_id: entry.currency_id,
    currency_name: currencyNameById.get(entry.currency_id) || '',
    [key]: value,
  });

  // "Boshlang'ich qoldiq" hujjatlari (kassa/asosiy vosita/kontragent qarzi/
  // investor qoldig'i) balansning faqat bitta tarafiga yoziladi - ikkinchi
  // tarafi shu qator. `let` - agar kompaniyada `opening_balance_investor_id`
  // belgilangan bo'lsa, bu pastda to'liq investorCapitalRows'ga ko'chiriladi
  // va bu qator bo'shatiladi (2026-10-20, foydalanuvchi so'rovi: "Ochilish
  // qoldig'ini investor kapitaliga olib o'tamiz, boshlang'ich qilib").
  let openingRows = equityComponents
    .filter((entry) => entry.opening !== 0)
    .map((entry) => equityRow(entry, 'opening', entry.opening));

  // "Taqsimlanmagan foyda/zarar" - faoliyatning haqiqiy SOF natijasi
  // (xarajatlar va amortizatsiya ayirilgan holda), MINUS "Foyda taqsimoti"
  // orqali investorlarga ALLAQACHON chiqarilgan qism - shuning uchun bu
  // qator har doim HOZIRGI, hali taqsimlanmagan qoldiqni ko'rsatadi. Butun
  // summa taqsimlansa - bu qator 0 ga tushadi (va butunlay ko'rinmay qoladi).
  // Ilgari bu ikkita ALOHIDA qator edi ("Taqsimlanmagan foyda" - to'liq, xom
  // summa - va "Investorlarga taqsimlangan" - uni qisman qoplovchi manfiy
  // qator), lekin bu foydalanuvchiga chalkash edi: masalan butun zarar
  // taqsimlansa, "-2 231 860" va "+2 231 860" ikkita alohida qator sifatida
  // ko'rinib, "hali ham katta zarar bor" degan noto'g'ri taassurot qoldirardi
  // - garchi Ustav jami ikkalasi qo'shilganda 0 chiqsa ham. Ustav JAMIga
  // ta'siri YO'Q - bu faqat ikkita qatorni bittaga birlashtirish.
  const profitRows = equityComponents
    .filter((entry) => entry.netProfit - entry.distributedProfit !== 0)
    .map((entry) => ({
      ...equityRow(entry, 'profit', entry.netProfit - entry.distributedProfit),
      sales_profit: entry.salesProfit,
      livestock_profit: entry.livestockProfit,
      cargo_profit: entry.cargoProfit,
      other_income: entry.otherIncome,
      fx_gain: entry.fxGain,
      expenses: entry.expenses,
      depreciation: entry.depreciation,
    }));

  // "Ombor qoldiqlari" ustiga bosilganda Mahsulot va Partiya (chorvachilik)
  // qoldig'i alohida-alohida (har biri o'z valyutasida) ko'rsatilishi uchun
  // turi bo'yicha ajratilgan qoldiq.
  const stockRows = (
    await pool.query(
      `
    SELECT source_type, currency_id, cur.name AS currency_name, SUM(stock) AS stock FROM (
      SELECT 'mahsulot' AS source_type, gr.currency_id,
        SUM(GREATEST(0,
          gri.quantity
          - COALESCE((
              SELECT SUM(sil.quantity_taken) FROM sale_item_lots sil
              JOIN sale_items si ON si.id = sil.sale_item_id
              JOIN sales s ON s.id = si.sale_id
              WHERE sil.goods_receipt_item_id = gri.id AND s.transaction_date <= COALESCE($2::date, CURRENT_DATE)
            ), 0)
          - COALESCE((
              SELECT SUM(lpel.quantity_taken) FROM livestock_product_expense_lots lpel
              JOIN livestock_product_expenses lpe ON lpe.id = lpel.livestock_product_expense_id
              WHERE lpel.goods_receipt_item_id = gri.id AND lpe.transaction_date <= COALESCE($2::date, CURRENT_DATE)
            ), 0)
        ) * gri.purchase_price) AS stock
      FROM goods_receipt_items gri
      JOIN goods_receipts gr ON gr.id = gri.goods_receipt_id
      WHERE gr.transaction_date <= COALESCE($2::date, CURRENT_DATE)
        AND ($1::int[] IS NULL OR gr.region_id = ANY($1))
      GROUP BY gr.currency_id
      UNION ALL
      SELECT 'partiya' AS source_type, lb.currency_id,
        SUM(${livestockStockValueSql('$2')}) AS stock
      FROM livestock_batches lb
      WHERE lb.transaction_date <= COALESCE($2::date, CURRENT_DATE)
        AND ($1::int[] IS NULL OR lb.region_id = ANY($1))
      GROUP BY lb.currency_id
    ) combined
    JOIN currencies cur ON cur.id = combined.currency_id
    GROUP BY source_type, currency_id, cur.name
    HAVING SUM(stock) != 0
    ORDER BY source_type, cur.name
  `,
      [allowedRegionIds, asOfDate]
    )
  ).rows;

  // Investorlar kiritgan kapital (investitsiya) - Ustavdan ALOHIDA, har bir
  // investor bo'yicha guruhlangan qator (bosilganda kim qancha kiritgani
  // ko'rinishi uchun). Bu summa "Investorlarga qarzimiz" (foyda ulushi
  // bo'yicha) bilan aralashmaydi: uni faqat "Kapital kirim" ko'paytiradi va
  // faqat to'lov turi 'kapital' bo'lgan "Investor to'lovi" kamaytiradi.
  // Kapital qaytarilganda Aktivdagi Kassa ham, shu Passiv qatori ham baravar
  // kamayadi - shuning uchun "Balans farqi" nolligicha qoladi.
  const investorCapitalRows = (
    await pool.query(
      `SELECT t.investor_id, i.name AS investor_name, t.currency_id,
        cur.name AS currency_name, SUM(t.value) AS capital
       FROM (${INVESTOR_CAPITAL_DELTAS_SQL}) t
       JOIN investors i ON i.id = t.investor_id
       JOIN currencies cur ON cur.id = t.currency_id
       WHERE ($1::int[] IS NULL OR t.region_id = ANY($1)) AND t.transaction_date <= COALESCE($2::date, CURRENT_DATE)
       GROUP BY t.investor_id, i.name, t.currency_id, cur.name
       HAVING SUM(t.value) != 0
       ORDER BY i.name`,
      [allowedRegionIds, asOfDate]
    )
  ).rows;

  // Kompaniya "Ochilish qoldig'i"ni bitta investorning boshlang'ich kapitali
  // deb belgilagan bo'lsa (companies.opening_balance_investor_id) - bu summa
  // Ustavdagi alohida, egasiz qatordan chiqib, o'sha investorning
  // "Investorlar kapitali" qatoriga QO'SHILADI (keyinchalik 'kapital' turidagi
  // "Investor to'lovi" bilan qaytarib olinishi mumkin bo'lib qoladi).
  // openingRows shundan so'ng bo'shatiladi - frontendda alohida "Ochilish
  // qoldig'i" qatori butunlay ko'rinmay qoladi.
  if (effectiveCompanyId && openingRows.length) {
    const companyRow = await pool.query('SELECT opening_balance_investor_id FROM companies WHERE id = $1', [effectiveCompanyId]);
    const openingBalanceInvestorId = companyRow.rows[0]?.opening_balance_investor_id || null;
    if (openingBalanceInvestorId) {
      const investorRow = await pool.query('SELECT name FROM investors WHERE id = $1', [openingBalanceInvestorId]);
      const investorName = investorRow.rows[0]?.name || '';
      openingRows.forEach((row) => {
        const existing = investorCapitalRows.find(
          (r) => r.investor_id === openingBalanceInvestorId && r.currency_id === row.currency_id
        );
        if (existing) {
          existing.capital = Number(existing.capital) + Number(row.opening);
        } else {
          investorCapitalRows.push({
            investor_id: openingBalanceInvestorId,
            investor_name: investorName,
            currency_id: row.currency_id,
            currency_name: row.currency_name,
            capital: row.opening,
          });
        }
      });
      openingRows = [];
    }
  }

  res.json({
    rows: result.rows,
    counterpartyRows,
    fixedAssetRows,
    fixedAssetDetailRows,
    cashRegisterRows,
    openingRows,
    profitRows,
    stockRows,
    investorCapitalRows,
  });
});

// Joriy qarz-haqdorlik holati: "Boshlang'ich qarz" yozuvlari + shu kontragentga
// bog'langan barcha Kirim/Chiqim tranzaksiyalari + (agar yetkazib beruvchi
// bo'lsa) uning Mahsulot kirimi summalari asosida hisoblanadi (valyuta bo'yicha).
// Musbat balans = kontragent bizga qarzdor, manfiy balans = biz kontragentga qarzdormiz.
//
// regionId berilsa - butun javob (qarz ham, kapital ham) FAQAT shu hudud
// bo'yicha hisoblanadi. Hujjat formalari uchun shunday kerak: hujjat bitta
// hududga yoziladi, shuning uchun unda ko'rsatiladigan qoldiq ham aynan
// o'sha hududniki bo'lishi shart (aks holda "Investor o'zaro hisobi" bir
// hududdagi qarzni boshqa hududdagi kapital bilan yopishga undab qo'yardi).
// Berilmasa - eski, hudud kesimisiz umumiy holat (To'lov kartasi, kontragent
// spravkasi shu ko'rinishdan foydalanadi).
app.get('/api/counterparty-balance', requireAuth, async (req, res) => {
  const { type, id } = req.query;
  if (!['supplier', 'customer', 'individual', 'investor'].includes(type) || !id) {
    res.status(400).json({ error: 'Kontragent turi va id kerak.' });
    return;
  }
  if (!(await idsBelongToCompany(req, COUNTERPARTY_TABLE_BY_TYPE[type], [id]))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  const regionId = req.query.regionId ? Number(req.query.regionId) : null;
  if (!regionIdInScope(req, regionId)) {
    res.status(403).json({ error: 'Bu Hudud sizning qamrovingizda emas.' });
    return;
  }
  const regionIds = regionFilterIds(req, regionId);
  const result = await pool.query(
    `
    SELECT c.id AS currency_id, c.name AS currency_name, SUM(combined.delta) AS balance
    FROM (
      SELECT currency_id, CASE WHEN direction = 'they_owe_us' THEN amount ELSE -amount END AS delta
      FROM counterparty_debts
      WHERE counterparty_type = $1 AND counterparty_id = $2 AND ($3::int[] IS NULL OR region_id = ANY($3))
      UNION ALL
      SELECT COALESCE(ct.currency_id, cr.currency_id) AS currency_id,
        CASE WHEN ct.doc_type = 'chiqim' THEN COALESCE(ct.debt_amount, ct.amount) ELSE -COALESCE(ct.debt_amount, ct.amount) END AS delta
      FROM cash_transactions ct
      JOIN cash_registers cr ON cr.id = ct.cash_register_id
      WHERE ct.counterparty_type = $1 AND ct.counterparty_id = $2 AND ($3::int[] IS NULL OR ct.region_id = ANY($3))
        AND ${NOT_CAPITAL_INVESTOR_PAYMENT}
      UNION ALL
      SELECT gr.currency_id, -gr.total_amount AS delta
      FROM goods_receipts gr
      WHERE $1 = 'supplier' AND gr.supplier_id = $2 AND ($3::int[] IS NULL OR gr.region_id = ANY($3))
      UNION ALL
      SELECT fap.currency_id, -fap.amount AS delta
      FROM fixed_asset_purchases fap
      WHERE fap.counterparty_type = $1 AND fap.counterparty_id = $2 AND ($3::int[] IS NULL OR fap.region_id = ANY($3))
      UNION ALL
      SELECT lr.currency_id, -lr.total_amount AS delta
      FROM livestock_receipts lr
      WHERE $1 = 'supplier' AND lr.supplier_id = $2 AND ($3::int[] IS NULL OR lr.region_id = ANY($3))
      UNION ALL
      SELECT iob.currency_id, -iob.amount AS delta
      FROM investor_opening_balances iob
      WHERE $1 = 'investor' AND iob.investor_id = $2 AND ($3::int[] IS NULL OR iob.region_id = ANY($3))
      UNION ALL
      SELECT s.currency_id, s.total_amount AS delta
      FROM sales s
      WHERE s.counterparty_type = $1 AND s.counterparty_id = $2 AND ($3::int[] IS NULL OR s.region_id = ANY($3))
    ) combined
    JOIN currencies c ON c.id = combined.currency_id
    GROUP BY c.id, c.name
    HAVING SUM(combined.delta) != 0
    ORDER BY c.name
    `,
    [type, id, regionIds]
  );

  // Investorning kiritgan kapitali (investitsiyasi) - ATAYIN yuqoridagi
  // qarz/haqdorlik hisob-kitobidan butunlay alohida so'rov. Kapitalga faqat
  // ikki narsa ta'sir qiladi: "Kapital kirim" hujjati va to'lov turi
  // 'kapital' bo'lgan "Investor to'lovi" (investitsiyani qaytarish). Oddiy
  // foyda to'lovi bu summaga hech qachon tegmaydi va aksincha - shuning
  // uchun ular hech qachon aralashib ketmaydi.
  //
  // regionId berilsa - kapital FAQAT o'sha hudud bo'yicha hisoblanadi. Bu
  // "Ichki o'tkazma" formasi uchun kerak: u yerda muhimi investorning umumiy
  // kapitali emas, aynan PUL CHIQAYOTGAN hududdagi kapitali (o'sha hududdan
  // qancha ko'chirish mumkinligi shundan bilinadi).
  let capital = [];
  if (type === 'investor') {
    const capitalResult = await pool.query(
      `SELECT cur.id AS currency_id, cur.name AS currency_name, SUM(t.value) AS balance
       FROM (${INVESTOR_CAPITAL_DELTAS_SQL}) t
       JOIN currencies cur ON cur.id = t.currency_id
       WHERE t.investor_id = $1 AND ($2::int[] IS NULL OR t.region_id = ANY($2))
       GROUP BY cur.id, cur.name
       HAVING SUM(t.value) != 0
       ORDER BY cur.name`,
      [id, regionIds]
    );
    capital = capitalResult.rows;
  }

  res.json({ debts: result.rows, capital });
});

// Foydalanuvchilar (login accounts) - custom routes because of password hashing
// and guards against removing the last remaining account or yourself.
// Parol talablari - foydalanuvchi so'rovi bilan (2026-10-23) ataylab
// soddalashtirilgan: faqat kamida 4 belgi. Har bir filialga alohida akkaunt
// ochiladi va murakkab parol qoidasi xalaqit berardi. Tanlab topishdan
// (brute force) himoya endi asosan loginLimiter'ga tayanadi.
const MIN_PASSWORD_LENGTH = 4;

function validatePassword(password) {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    return `Parol kamida ${MIN_PASSWORD_LENGTH} belgidan iborat bo‘lishi kerak.`;
  }
  if (password.length > 200) {
    return 'Parol juda uzun (200 belgidan oshmasin).';
  }
  return null;
}

// Kompaniyaga biriktirilgan admin foydalanuvchini faqat OZ kompaniyasi
// ichida boshqara oladi - boshqa kompaniyaning foydalanuvchilarini ko'ra,
// yarata yoki tahrirlay olmaydi. Platforma operatori (company_id NULL)
// cheklovsiz - yangi kompaniya ochilganda birinchi foydalanuvchini yaratish
// uchun kerak.
async function orgChainBelongsToCompany(companyId, { branchId, regionId, warehouseId }) {
  if (branchId) {
    const r = await pool.query('SELECT company_id FROM branches WHERE id = $1', [branchId]);
    if (!r.rows[0] || r.rows[0].company_id !== companyId) return 'Filial tanlangan kompaniyaga tegishli emas.';
  }
  if (regionId) {
    const r = await pool.query(
      'SELECT b.company_id FROM regions r JOIN branches b ON b.id = r.branch_id WHERE r.id = $1',
      [regionId]
    );
    if (!r.rows[0] || r.rows[0].company_id !== companyId) return 'Hudud tanlangan kompaniyaga tegishli emas.';
  }
  if (warehouseId) {
    const r = await pool.query(
      'SELECT b.company_id FROM warehouses w JOIN regions r ON r.id = w.region_id JOIN branches b ON b.id = r.branch_id WHERE w.id = $1',
      [warehouseId]
    );
    if (!r.rows[0] || r.rows[0].company_id !== companyId) return 'Ombor tanlangan kompaniyaga tegishli emas.';
  }
  return null;
}

app.get('/api/users', requireAuth, requireAdmin, async (req, res) => {
  const scope = companyScopeSql(req, 'u.company_id', 1);
  const result = await pool.query(
    `
    SELECT u.id, u.login, u.display_name,
      u.is_admin, u.is_superadmin, u.can_create_documents, u.can_edit_documents, u.can_delete_documents,
      u.company_id, co.name AS company_name,
      u.branch_id, br.name AS branch_name,
      u.region_id, rg.name AS region_name,
      u.warehouse_id, wh.name AS warehouse_name,
      COALESCE(
        (SELECT json_agg(json_build_object('id', cr.id, 'name', cr.name, 'is_passive', cr.is_passive) ORDER BY cr.id)
         FROM user_cash_registers ucr
         JOIN cash_registers cr ON cr.id = ucr.cash_register_id
         WHERE ucr.user_id = u.id),
        '[]'::json
      ) AS cash_registers
    FROM users u
    LEFT JOIN companies co ON co.id = u.company_id
    LEFT JOIN branches br ON br.id = u.branch_id
    LEFT JOIN regions rg ON rg.id = u.region_id
    LEFT JOIN warehouses wh ON wh.id = u.warehouse_id
    WHERE ${scope.sql}
    ORDER BY u.id
  `,
    scope.params
  );
  res.json(result.rows);
});

app.post('/api/users', requireAuth, requireAdmin, async (req, res) => {
  const {
    login,
    password,
    displayName,
    companyId,
    branchId,
    regionId,
    warehouseId,
    cashRegisterIds,
    isAdmin,
    isSuperadmin,
    canCreateDocuments,
    canEditDocuments,
    canDeleteDocuments,
  } = req.body || {};
  if (!login || !login.trim() || !password || !displayName || !displayName.trim()) {
    res.status(400).json({ error: 'Login, parol va ism kiritilishi shart.' });
    return;
  }

  // Administrator huquqini FAQAT Administratorning o'zi bera oladi - aks
  // holda ixtiyoriy kompaniya admini o'ziga (yoki yangi hisobga) barcha
  // kompaniyalarni ochib oladigan huquq yozib qo'ya olardi.
  const requesterIsSuperadmin = await isSuperadminUser(req.session.userId);
  if (isSuperadmin && !requesterIsSuperadmin) {
    res.status(403).json({ error: 'Administrator huquqini faqat Administrator bera oladi.' });
    return;
  }
  const grantSuperadmin = requesterIsSuperadmin && Boolean(isSuperadmin);

  const passwordError = validatePassword(password);
  if (passwordError) {
    res.status(400).json({ error: passwordError });
    return;
  }

  // Kompaniyaga biriktirilgan admin faqat o'z kompaniyasi uchun foydalanuvchi
  // yarata oladi - so'rovdagi companyId e'tiborga olinmaydi (IDOR oldini
  // olish). Platforma operatori (company_id NULL) so'rovda kelgan
  // companyId'dan foydalanadi (yangi kompaniya uchun birinchi foydalanuvchi).
  const effectiveCompanyId = req.companyId !== null ? req.companyId : companyId || null;
  if (effectiveCompanyId) {
    const chainError = await orgChainBelongsToCompany(effectiveCompanyId, { branchId, regionId, warehouseId });
    if (chainError) {
      res.status(400).json({ error: chainError });
      return;
    }
  }

  if (!(await idsBelongToCompanyId(effectiveCompanyId, 'cash_registers', Array.isArray(cashRegisterIds) ? cashRegisterIds : []))) {
    res.status(400).json({ error: 'Tanlangan Kassalardan biri bu kompaniyaga tegishli emas.' });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const passwordHash = await bcrypt.hash(password, 10);
    const result = await client.query(
      `INSERT INTO users
        (login, password_hash, display_name, company_id, branch_id, region_id, warehouse_id,
         is_admin, is_superadmin, can_create_documents, can_edit_documents, can_delete_documents)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING id`,
      [
        login.trim(),
        passwordHash,
        displayName.trim(),
        effectiveCompanyId,
        branchId || null,
        regionId || null,
        warehouseId || null,
        Boolean(isAdmin),
        grantSuperadmin,
        Boolean(canCreateDocuments),
        Boolean(canEditDocuments),
        Boolean(canDeleteDocuments),
      ]
    );
    const userId = result.rows[0].id;

    for (const cashRegisterId of Array.isArray(cashRegisterIds) ? cashRegisterIds : []) {
      await client.query('INSERT INTO user_cash_registers (user_id, cash_register_id) VALUES ($1, $2)', [userId, cashRegisterId]);
    }

    await client.query('COMMIT');
    res.status(201).json({ id: userId });
  } catch (error) {
    await client.query('ROLLBACK');
    handleDbError(res, error);
  } finally {
    client.release();
  }
});

app.put('/api/users/:id', requireAuth, requireAdmin, async (req, res) => {
  const {
    displayName,
    password,
    companyId,
    branchId,
    regionId,
    warehouseId,
    cashRegisterIds,
    isAdmin,
    canCreateDocuments,
    canEditDocuments,
    canDeleteDocuments,
  } = req.body || {};
  if (!displayName || !displayName.trim()) {
    res.status(400).json({ error: 'Ism kiritilishi shart.' });
    return;
  }
  if (Number(req.params.id) === req.session.userId && !isAdmin) {
    res.status(400).json({ error: 'O‘zingizni Admin huquqidan mahrum qila olmaysiz.' });
    return;
  }
  if (!(await recordBelongsToCompany(req, 'users', req.params.id))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }

  // Administrator hisobiga faqat Administrator tegishi mumkin. Bo'lmasa,
  // uni o'z kompaniyasida ko'rgan oddiy admin uning parolini almashtirib,
  // barcha kompaniyalarga kirib olishi mumkin bo'lardi.
  const requesterIsSuperadmin = await isSuperadminUser(req.session.userId);
  const targetIsSuperadmin = await isSuperadminUser(req.params.id);
  if (targetIsSuperadmin && !requesterIsSuperadmin) {
    res.status(403).json({ error: 'Administrator hisobini faqat Administrator tahrirlay oladi.' });
    return;
  }
  // Maydon umuman yuborilmasa - joriy qiymat saqlanadi. Bu ataylab:
  // eski mijozlar (yangilanmagan mobil ilova) foydalanuvchini saqlaganda
  // Administrator huquqini bilmagan holda o'chirib yubormasligi kerak.
  const superadminRequested = Object.prototype.hasOwnProperty.call(req.body || {}, 'isSuperadmin');
  if (superadminRequested && !requesterIsSuperadmin) {
    res.status(403).json({ error: 'Administrator huquqini faqat Administrator o‘zgartira oladi.' });
    return;
  }
  const nextSuperadmin = superadminRequested ? Boolean(req.body.isSuperadmin) : targetIsSuperadmin;
  if (Number(req.params.id) === req.session.userId && targetIsSuperadmin && !nextSuperadmin) {
    res.status(400).json({ error: 'O‘zingizni Administrator huquqidan mahrum qila olmaysiz.' });
    return;
  }
  // Parol maydoni bo'sh qoldirilsa - o'zgartirilmaydi. Kiritilgan bo'lsa,
  // yangi parol ham talablarga javob berishi kerak.
  if (password) {
    const passwordError = validatePassword(password);
    if (passwordError) {
      res.status(400).json({ error: passwordError });
      return;
    }
  }

  // Kompaniyaga biriktirilgan admin foydalanuvchini boshqa kompaniyaga
  // o'tkaza olmaydi - companyId doim o'zining qamrovida qoladi.
  const effectiveCompanyId = req.companyId !== null ? req.companyId : companyId || null;
  if (effectiveCompanyId) {
    const chainError = await orgChainBelongsToCompany(effectiveCompanyId, { branchId, regionId, warehouseId });
    if (chainError) {
      res.status(400).json({ error: chainError });
      return;
    }
  }

  if (!(await idsBelongToCompanyId(effectiveCompanyId, 'cash_registers', Array.isArray(cashRegisterIds) ? cashRegisterIds : []))) {
    res.status(400).json({ error: 'Tanlangan Kassalardan biri bu kompaniyaga tegishli emas.' });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const orgValues = [effectiveCompanyId, branchId || null, regionId || null, warehouseId || null];
    const permValues = [
      Boolean(isAdmin),
      nextSuperadmin,
      Boolean(canCreateDocuments),
      Boolean(canEditDocuments),
      Boolean(canDeleteDocuments),
    ];

    if (password) {
      const passwordHash = await bcrypt.hash(password, 10);
      await client.query(
        `UPDATE users SET display_name = $1, password_hash = $2, company_id = $3, branch_id = $4, region_id = $5, warehouse_id = $6,
         is_admin = $7, is_superadmin = $8, can_create_documents = $9, can_edit_documents = $10, can_delete_documents = $11
         WHERE id = $12`,
        [displayName.trim(), passwordHash, ...orgValues, ...permValues, req.params.id]
      );
    } else {
      await client.query(
        `UPDATE users SET display_name = $1, company_id = $2, branch_id = $3, region_id = $4, warehouse_id = $5,
         is_admin = $6, is_superadmin = $7, can_create_documents = $8, can_edit_documents = $9, can_delete_documents = $10
         WHERE id = $11`,
        [displayName.trim(), ...orgValues, ...permValues, req.params.id]
      );
    }

    await client.query('DELETE FROM user_cash_registers WHERE user_id = $1', [req.params.id]);
    for (const cashRegisterId of Array.isArray(cashRegisterIds) ? cashRegisterIds : []) {
      await client.query('INSERT INTO user_cash_registers (user_id, cash_register_id) VALUES ($1, $2)', [
        req.params.id,
        cashRegisterId,
      ]);
    }

    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (error) {
    await client.query('ROLLBACK');
    handleDbError(res, error);
  } finally {
    client.release();
  }
});

app.delete('/api/users/:id', requireAuth, requireAdmin, async (req, res) => {
  const targetId = Number(req.params.id);
  if (targetId === req.session.userId) {
    res.status(400).json({ error: 'O‘zingizni o‘chira olmaysiz.' });
    return;
  }
  if (!(await recordBelongsToCompany(req, 'users', targetId))) {
    res.status(404).json({ error: 'Topilmadi.' });
    return;
  }
  // Tahrirlashdagi bilan bir xil qoida: Administrator hisobini faqat
  // Administrator o'chira oladi.
  if ((await isSuperadminUser(targetId)) && !(await isSuperadminUser(req.session.userId))) {
    res.status(403).json({ error: 'Administrator hisobini faqat Administrator o‘chira oladi.' });
    return;
  }

  try {
    const countScope = companyScopeSql(req, 'company_id', 1);
    const countResult = await pool.query(`SELECT count(*)::int AS count FROM users WHERE ${countScope.sql}`, countScope.params);
    if (countResult.rows[0].count <= 1) {
      res.status(400).json({ error: 'Kamida bitta foydalanuvchi qolishi kerak.' });
      return;
    }
    await pool.query('DELETE FROM users WHERE id = $1', [targetId]);
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, error);
  }
});

// Audit iz - kim, qachon, qaysi jadvalda, qaysi yozuvni yaratgan/tahrirlagan/
// o'chirganini ko'rsatadi (auditLog middleware tomonidan yoziladi). Faqat
// Admin ko'ra oladi, va faqat o'z kompaniyasi doirasidagi yozuvlarni (yoki
// hammasini, agar platforma operatori bo'lsa).
app.get('/api/audit-log', requireAuth, requireAdmin, async (req, res) => {
  const scope = companyScopeSql(req, 'company_id', 1);
  const tableFilter = req.query.table && AUDITABLE_RESOURCES[req.query.table] ? AUDITABLE_RESOURCES[req.query.table] : null;
  const params = [...scope.params];
  let extraWhere = '';
  if (tableFilter) {
    params.push(tableFilter);
    extraWhere = ` AND table_name = $${params.length}`;
  }
  const limit = Math.min(Math.max(Number(req.query.limit) || 200, 1), 1000);
  const result = await pool.query(
    `SELECT id, user_id, user_login, company_id, action, table_name, record_id, before_data, created_at
     FROM audit_log
     WHERE ${scope.sql}${extraWhere}
     ORDER BY created_at DESC, id DESC
     LIMIT ${limit}`,
    params
  );
  res.json(result.rows);
});

// DIQQAT: faqat public/ papkasi tarqatiladi. Ilgari bu yerda
// express.static(__dirname) turgan edi va u server.js, schema.sql, db.js,
// package.json, loglar hamda node_modules'ni butun internetga ochib qo'ygandi.
// Yangi front-end fayl qo'shilsa, u ham public/ ichida bo'lishi shart.
app.use(
  express.static(path.join(__dirname, 'public'), {
    dotfiles: 'deny',
    index: 'index.html',
  })
);

// Mavjud bo'lmagan API yo'llari statik fayllarga tushib ketmasligi uchun.
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Bunday manzil topilmadi.' });
});

// Markaziy xato ishlovchisi - Express'ning standart ishlovchisi xato
// stack-trace'ini javobga qo'shib yuboradi, bu esa server ichki tuzilishini
// oshkor qiladi. Bu yerda tafsilotlar faqat log'ga yoziladi.
// eslint-disable-next-line no-unused-vars
app.use((error, req, res, next) => {
  console.error(`[${req.method} ${req.originalUrl}]`, error);
  if (res.headersSent) return;
  res.status(500).json({ error: 'Server xatosi.' });
});

// Ushlanmagan xatolar butun jarayonni jimgina noaniq holatda qoldirmasligi
// uchun log'ga yoziladi.
process.on('unhandledRejection', (reason) => {
  console.error('Ushlanmagan promise xatosi:', reason);
});

// HTTPS reverse proxy (Caddy/Nginx) ortida ishlaganda server FAQAT shu
// mashinaning ichidan ko'rinishi kerak - aks holda tashqaridan to'g'ridan-
// to'g'ri http://<ip>:3000 ga ulanib, HTTPS'ni butunlay chetlab o'tish
// mumkin bo'ladi. Shuning uchun .env'da HOST=127.0.0.1 qilinadi.
// Bo'sh qoldirilsa hamma interfeyslarda tinglaydi (lokal ishlab chiqish).
const port = Number(process.env.PORT) || 3000;
const host = process.env.HOST || '0.0.0.0';
app.listen(port, host, () => {
  console.log(`Kassa Pro server http://${host}:${port} manzilida ishga tushdi`);
  if (!isProduction) {
    console.warn('OGOHLANTIRISH: NODE_ENV=production o‘rnatilmagan.');
  }
  if (!cookieSecure) {
    console.warn(
      'OGOHLANTIRISH: COOKIE_SECURE=true emas - sessiya cookie\'si HTTPS\'siz uzatiladi. ' +
        'HTTPS sozlangach .env\'da COOKIE_SECURE=true va TRUST_PROXY=1 qiling.'
    );
  }
  if (cookieSecure && host === '0.0.0.0') {
    console.warn(
      'OGOHLANTIRISH: server hamma interfeyslarda tinglayapti. Reverse proxy ortida ' +
        `.env'da HOST=127.0.0.1 qiling, aks holda http://<ip>:${port} orqali HTTPS chetlab o'tiladi.`
    );
  }
});
