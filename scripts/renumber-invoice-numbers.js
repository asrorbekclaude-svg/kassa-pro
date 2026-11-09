// Har bir hujjat turining "Faktura raqami"ni 1 dan boshlab qayta raqamlaydi.
//
// Nima uchun kerak: turlarga alohida ketma-ketlik (sequence) kiritilganda ular
// eski UMUMIY raqamlashning eng katta sonidan davom ettirilgan edi, shuning
// uchun masalan bor-yo'g'i 2 ta "Ta'minotchiga to'lov" hujjati №93 va №94
// raqamlarini olib turgan. Bu skript har bir turni alohida 1..N qilib qayta
// raqamlaydi va tegishli sequence'ni N+1 dan davom etadigan qilib qo'yadi.
//
// Tartib: hujjat id'si bo'yicha (bazaga qaysi biri birinchi yozilgan bo'lsa -
// №1). Faktura raqami hech qayerda qidiruv/bog'lanish uchun ishlatilmaydi
// (faqat ekranda ko'rsatiladi), shuning uchun uni o'zgartirish boshqa
// ma'lumotlarga ta'sir qilmaydi.
//
// Ishlatish:
//   node scripts/renumber-invoice-numbers.js            -> faqat ko'rsatadi (dry-run)
//   node scripts/renumber-invoice-numbers.js --apply    -> haqiqatan yozadi
//
// Hammasi bitta tranzaksiyada bajariladi: biror joyda xato chiqsa, hech narsa
// o'zgarmaydi.
require('dotenv').config();
const { Pool } = require('pg');

const APPLY = process.argv.includes('--apply');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// label       - hisobotda ko'rinadigan nom (UI'dagi hujjat turi)
// table/where - qaysi qatorlar shu turga tegishli
// sequence    - shu tur uchun "keyingi raqam" beruvchi sequence (null bo'lsa
//               tur UI'da yo'q, faqat eski ma'lumot - sequence yangilanmaydi)
const GROUPS = [
  { label: "Ta'minotchiga to'lov", table: 'cash_transactions', where: "counterparty_type = 'supplier'", sequence: 'payment_supplier_invoice_number_seq' },
  { label: "Mijoz to'lovi", table: 'cash_transactions', where: "counterparty_type = 'customer'", sequence: 'payment_customer_invoice_number_seq' },
  { label: "Jismoniy shaxs to'lovi", table: 'cash_transactions', where: "counterparty_type = 'individual'", sequence: 'payment_individual_invoice_number_seq' },
  { label: "Investor to'lovi", table: 'cash_transactions', where: "counterparty_type = 'investor'", sequence: 'payment_investor_invoice_number_seq' },
  {
    label: 'Kapital kirim',
    table: 'cash_transactions',
    where: "counterparty_type IS NULL AND income_category = 'kapital'",
    sequence: 'capital_contribution_invoice_number_seq',
  },
  {
    // Xarajat ro'yxati (?type=chiqim) kontragentsiz BARCHA chiqim yozuvlarini
    // ko'rsatadi - xarajat turi ko'rsatilmagan eskilarini ham, shuning uchun
    // ular bitta ketma-ketlikda raqamlanadi.
    label: 'Xarajat',
    table: 'cash_transactions',
    where: "counterparty_type IS NULL AND doc_type = 'chiqim'",
    sequence: 'expense_invoice_number_seq',
  },
  {
    // Hech qaysi hujjat turi kartasiga tushmaydigan eski kirim yozuvlari -
    // ular UI'da ko'rinmaydi, lekin raqamlari eski umumiy ketma-ketlikdan
    // qolgan. O'z sequence'i yo'q (yangi bunday hujjat yaratilmaydi).
    label: 'Kirim (eski, ro‘yxatlarda ko‘rinmaydi)',
    table: 'cash_transactions',
    where: "counterparty_type IS NULL AND doc_type = 'kirim' AND income_category IS DISTINCT FROM 'kapital'",
    sequence: null,
  },
  { label: "Kassa qoldig'i", table: 'cash_opening_balances', where: 'TRUE', sequence: 'cash_opening_balance_invoice_number_seq' },
  { label: 'Kontragent qarzi', table: 'counterparty_debts', where: 'TRUE', sequence: 'counterparty_debt_invoice_number_seq' },
  { label: "Investor boshlang'ich qoldig'i", table: 'investor_opening_balances', where: 'TRUE', sequence: 'investor_opening_balance_invoice_number_seq' },
  { label: 'Mahsulot kirimi', table: 'goods_receipts', where: 'TRUE', sequence: 'goods_receipt_invoice_number_seq' },
  { label: 'Savdo', table: 'sales', where: 'TRUE', sequence: 'sale_invoice_number_seq' },
  { label: 'Asosiy vosita sotib olish', table: 'fixed_asset_purchases', where: 'TRUE', sequence: 'fixed_asset_purchase_invoice_number_seq' },
  { label: "Asosiy vosita boshlang'ich qoldig'i", table: 'fixed_asset_opening_balances', where: 'TRUE', sequence: 'fixed_asset_opening_balance_invoice_number_seq' },
  { label: 'Hayvon kirimi', table: 'livestock_receipts', where: 'TRUE', sequence: 'livestock_batch_invoice_number_seq' },
  { label: 'Partiya xarajati', table: 'livestock_expenses', where: 'TRUE', sequence: 'livestock_expense_invoice_number_seq' },
  { label: 'Partiyaga mahsulot xarajati', table: 'livestock_product_expenses', where: 'TRUE', sequence: 'livestock_product_expense_invoice_number_seq' },
  { label: 'Partiya sotuvi', table: 'livestock_sales', where: 'TRUE', sequence: 'livestock_sale_invoice_number_seq' },
  { label: 'Konvertatsiya', table: 'cash_conversions', where: 'TRUE', sequence: 'cash_conversion_invoice_number_seq' },
  { label: "Ichki o'tkazma", table: 'region_transfers', where: 'TRUE', sequence: 'region_transfer_invoice_number_seq' },
  { label: 'Foyda taqsimoti', table: 'profit_distributions', where: 'TRUE', sequence: 'profit_distribution_invoice_number_seq' },
];

const pad = (text, width) => String(text).padEnd(width);

async function tableExists(client, table) {
  const r = await client.query('SELECT to_regclass($1) AS oid', [`public.${table}`]);
  return r.rows[0].oid !== null;
}

async function sequenceExists(client, sequence) {
  const r = await client.query('SELECT 1 FROM pg_class WHERE relkind = $1 AND relname = $2', ['S', sequence]);
  return r.rows.length > 0;
}

// setval() uchun sequence'da UPDATE huquqi kerak. Ba'zi sequence'lar
// `postgres` superuser nomidan yaratilgan va ilova foydalanuvchisiga faqat
// USAGE (nextval) berilgan - bunday holda setval xato beradi va Postgres
// BUTUN tranzaksiyani bekor qiladi. Shuning uchun urinishdan oldin
// tekshiriladi: huquq bo'lmasa, o'sha sequence o'tkazib yuboriladi (qayta
// raqamlashning o'zi baribir bajariladi).
async function canSetval(client, sequence) {
  const r = await client.query('SELECT has_sequence_privilege(current_user, $1, $2) AS ok', [sequence, 'UPDATE']);
  return r.rows[0].ok === true;
}

(async () => {
  const client = await pool.connect();
  await client.query('BEGIN');
  let changedTotal = 0;
  const skippedSequences = [];
  try {
    console.log(APPLY ? '=== QAYTA RAQAMLASH (yoziladi) ===\n' : '=== QURUQ YURISH - hech narsa yozilmaydi ===\n');
    console.log(`${pad('Hujjat turi', 38)}${pad('Soni', 6)}${pad('Eski raqamlar', 18)}Yangi`);
    console.log('-'.repeat(78));

    for (const group of GROUPS) {
      if (!(await tableExists(client, group.table))) {
        console.log(`${pad(group.label, 38)}(jadval yo'q: ${group.table})`);
        continue;
      }

      const before = await client.query(
        `SELECT count(*)::int AS soni, min(invoice_number) AS eng_kichik, max(invoice_number) AS eng_katta
         FROM ${group.table} WHERE ${group.where}`
      );
      const { soni, eng_kichik: minNo, eng_katta: maxNo } = before.rows[0];

      const updated = await client.query(
        `WITH ordered AS (
           SELECT id, row_number() OVER (ORDER BY id) AS rn
           FROM ${group.table} WHERE ${group.where}
         )
         UPDATE ${group.table} t SET invoice_number = ordered.rn
         FROM ordered
         WHERE t.id = ordered.id AND t.invoice_number IS DISTINCT FROM ordered.rn`
      );
      changedTotal += updated.rowCount;

      const oldRange = soni === 0 ? '-' : `${minNo ?? 'bo‘sh'}..${maxNo ?? 'bo‘sh'}`;
      const newRange = soni === 0 ? '-' : `1..${soni}`;
      console.log(`${pad(group.label, 38)}${pad(soni, 6)}${pad(oldRange, 18)}${newRange}  (${updated.rowCount} ta o'zgardi)`);

      if (!group.sequence) continue;
      if (!(await sequenceExists(client, group.sequence))) {
        console.log(`${pad('', 38)}!! sequence topilmadi: ${group.sequence}`);
        continue;
      }
      if (!(await canSetval(client, group.sequence))) {
        skippedSequences.push(group.sequence);
        console.log(`${pad('', 38)}!! huquq yo'q, sequence o'tkazib yuborildi: ${group.sequence}`);
        continue;
      }
      // Keyingi hujjat N+1 raqamini olsin; bo'sh turda esa 1 dan boshlansin.
      if (soni > 0) await client.query('SELECT setval($1, $2, true)', [group.sequence, soni]);
      else await client.query('SELECT setval($1, 1, false)', [group.sequence]);
    }

    console.log('-'.repeat(78));
    console.log(`Jami o'zgargan yozuvlar: ${changedTotal}`);
    if (skippedSequences.length) {
      console.log('\nQuyidagi sequence\'lar yangilanmadi (UPDATE huquqi yo\'q) - ular eski');
      console.log('holatida qoladi, ya\'ni keyingi hujjat raqami sakrab ketadi. Tuzatish uchun:');
      for (const sequence of skippedSequences) {
        console.log(`  GRANT UPDATE ON SEQUENCE ${sequence} TO kassa_app;   -- postgres nomidan`);
      }
    }

    if (APPLY) {
      await client.query('COMMIT');
      console.log('\nCOMMIT - o‘zgarishlar saqlandi.');
    } else {
      await client.query('ROLLBACK');
      console.log('\nROLLBACK - bu quruq yurish edi. Haqiqatan bajarish uchun: --apply');
    }
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('\nXATO - hech narsa o‘zgartirilmadi:', error.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
})();
