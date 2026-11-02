// Kassa Pro Tg Account ro'yxatga olish boti - alohida process (pm2'da
// server.js'dan mustaqil ishga tushiriladi, "npm run bot"). Bu ochiq,
// jamoat uchun mo'ljallangan bot - istalgan kishi /start bosib, telefon
// raqamini ulashib ro'yxatdan o'tadi, ma'lumotlari tg_accounts jadvaliga
// (Ma'lumotlar > Tg Account) yoziladi. Tizim foydalanuvchilari (login/parol)
// bilan hech qanday bog'liqligi yo'q.
require('dotenv').config();

const { TelegramBot } = require('node-telegram-bot-api');
const pool = require('./db');
const { renderBalanceCardPng } = require('./balance-card');

const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token) {
  console.error('TELEGRAM_BOT_TOKEN .env faylida topilmadi. Bot ishga tushmadi.');
  process.exit(1);
}

const bot = new TelegramBot(token, { polling: true });

const CONTACT_KEYBOARD = {
  reply_markup: {
    keyboard: [[{ text: '📱 Telefon raqamni ulashish', request_contact: true }]],
    resize_keyboard: true,
    one_time_keyboard: true,
  },
};

const REMOVE_KEYBOARD = { reply_markup: { remove_keyboard: true } };

async function findAccount(chatId) {
  const result = await pool.query('SELECT * FROM tg_accounts WHERE telegram_chat_id = $1', [chatId]);
  return result.rows[0] || null;
}

const COUNTERPARTY_TABLE_BY_TYPE = { supplier: 'suppliers', customer: 'customers', individual: 'individuals', investor: 'investors' };

// Kontragentning o'z hududi orqali (Hudud -> Filial -> Kompaniya) shu
// kontragentga tegishli kompaniya nomini topadi - "Firma" o'rniga aniq nom
// ko'rsatish uchun. Hudud belgilanmagan/topilmagan holatda tizimdagi
// birinchi kompaniyaga tushadi (odatda bitta kompaniya bo'ladi).
async function getCompanyNameForCounterparty(counterpartyType, counterpartyId) {
  const table = COUNTERPARTY_TABLE_BY_TYPE[counterpartyType];
  if (table) {
    const result = await pool.query(
      `SELECT co.name FROM ${table} t
       JOIN regions r ON r.id = t.region_id
       JOIN branches br ON br.id = r.branch_id
       JOIN companies co ON co.id = br.company_id
       WHERE t.id = $1`,
      [counterpartyId]
    );
    if (result.rows[0]) return result.rows[0].name;
  }
  const fallback = await pool.query('SELECT name FROM companies ORDER BY id LIMIT 1');
  return fallback.rows[0]?.name || 'Firma';
}

bot.onText(/^\/start/, async (msg) => {
  const chatId = msg.chat.id;
  try {
    const existing = await findAccount(chatId);
    if (existing) {
      bot.sendMessage(
        chatId,
        `Siz allaqachon ro'yxatdan o'tgansiz.\nTelefon: ${existing.phone_number}\n\nJoriy qarz/haqdorlikni ko'rish uchun /qoldiq buyrug'ini yuboring.`,
        REMOVE_KEYBOARD
      );
      return;
    }
    bot.sendMessage(
      chatId,
      "Assalomu alaykum!\n\nRo'yxatdan o'tish uchun quyidagi tugma orqali telefon raqamingizni ulashing.",
      CONTACT_KEYBOARD
    );
  } catch (error) {
    console.error('Bot /start xatosi:', error);
    bot.sendMessage(chatId, 'Server xatosi. Birozdan so\'ng qayta urinib ko\'ring.');
  }
});

bot.onText(/^\/help/, (msg) => {
  bot.sendMessage(msg.chat.id, "Ro'yxatdan o'tish uchun /start, joriy qarz/haqdorlikni ko'rish uchun /qoldiq buyrug'ini yuboring.");
});

// Kontragentga (supplier/customer/individual/investor) biriktirilgan
// akkauntning joriy qarz/haqdorlik holati - web ilovadagi
// /api/counterparty-balance bilan bir xil hisob-kitob (barcha manbalar:
// Boshlang'ich qarz, Kirim/Chiqim, Mahsulot kirimi, Asosiy vosita xaridi,
// Chorvachilik partiyasi, Investor boshlang'ich qoldig'i), PNG karta
// ko'rinishida.
bot.onText(/^\/qoldiq/, async (msg) => {
  const chatId = msg.chat.id;
  try {
    const account = await findAccount(chatId);
    if (!account) {
      bot.sendMessage(chatId, "Avval /start orqali ro'yxatdan o'ting.");
      return;
    }
    if (!account.counterparty_type || !account.counterparty_id) {
      bot.sendMessage(chatId, "Siz hali biror kontragentga biriktirilmagansiz. Administratorga murojaat qiling.");
      return;
    }

    const counterpartyTable = COUNTERPARTY_TABLE_BY_TYPE[account.counterparty_type];
    const [balanceResult, nameResult, companyName] = await Promise.all([
      pool.query(
        `
        SELECT cur.name AS currency_name, SUM(delta) AS balance FROM (
          SELECT currency_id, CASE WHEN direction = 'they_owe_us' THEN amount ELSE -amount END AS delta
          FROM counterparty_debts
          WHERE counterparty_type = $1 AND counterparty_id = $2
          UNION ALL
          SELECT COALESCE(ct.currency_id, cr.currency_id) AS currency_id,
            CASE WHEN ct.doc_type = 'chiqim' THEN COALESCE(ct.debt_amount, ct.amount) ELSE -COALESCE(ct.debt_amount, ct.amount) END AS delta
          FROM cash_transactions ct
          JOIN cash_registers cr ON cr.id = ct.cash_register_id
          WHERE ct.counterparty_type = $1 AND ct.counterparty_id = $2
          UNION ALL
          SELECT gr.currency_id, -gr.total_amount AS delta
          FROM goods_receipts gr
          WHERE $1 = 'supplier' AND gr.supplier_id = $2
          UNION ALL
          SELECT fap.currency_id, -fap.amount AS delta
          FROM fixed_asset_purchases fap
          WHERE $1 = 'supplier' AND fap.supplier_id = $2
          UNION ALL
          SELECT lb.currency_id, -lb.purchase_amount AS delta
          FROM livestock_batches lb
          WHERE $1 = 'supplier' AND lb.supplier_id = $2
          UNION ALL
          SELECT iob.currency_id, -iob.amount AS delta
          FROM investor_opening_balances iob
          WHERE $1 = 'investor' AND iob.investor_id = $2
        ) combined
        JOIN currencies cur ON cur.id = combined.currency_id
        GROUP BY cur.name
        HAVING SUM(delta) != 0
        ORDER BY cur.name
        `,
        [account.counterparty_type, account.counterparty_id]
      ),
      counterpartyTable
        ? pool.query(`SELECT name FROM ${counterpartyTable} WHERE id = $1`, [account.counterparty_id])
        : Promise.resolve({ rows: [] }),
      getCompanyNameForCounterparty(account.counterparty_type, account.counterparty_id),
    ]);

    const png = await renderBalanceCardPng({
      companyName,
      counterpartyName: nameResult.rows[0]?.name || '',
      rows: balanceResult.rows.map((row) => ({ balance: Number(row.balance), currencyName: row.currency_name })),
    });
    bot.sendPhoto(chatId, png);
  } catch (error) {
    console.error('Bot /qoldiq xatosi:', error);
    bot.sendMessage(chatId, 'Xatolik yuz berdi. Birozdan so\'ng qayta urinib ko\'ring.');
  }
});

bot.on('message', async (msg) => {
  if (!msg.contact) return;
  const chatId = msg.chat.id;

  // Faqat foydalanuvchining o'zi ulashgan kontaktni qabul qilamiz - Telegram
  // boshqa birovning kontakt kartochkasini ham ulashish imkonini beradi,
  // shuni oldini olish uchun yuboruvchi bilan kontakt egasi solishtiriladi.
  if (msg.contact.user_id !== msg.from.id) {
    bot.sendMessage(chatId, "Iltimos, faqat o'zingizning telefon raqamingizni ulashing.");
    return;
  }

  try {
    await pool.query(
      `INSERT INTO tg_accounts (telegram_chat_id, telegram_username, telegram_first_name, telegram_last_name, phone_number)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (telegram_chat_id) DO UPDATE SET
         telegram_username = EXCLUDED.telegram_username,
         telegram_first_name = EXCLUDED.telegram_first_name,
         telegram_last_name = EXCLUDED.telegram_last_name,
         phone_number = EXCLUDED.phone_number`,
      [chatId, msg.from.username || null, msg.from.first_name || null, msg.from.last_name || null, msg.contact.phone_number]
    );
    bot.sendMessage(
      chatId,
      "Ro'yxatdan muvaffaqiyatli o'tdingiz! Rahmat.\n\nJoriy qarz/haqdorlikni ko'rish uchun /qoldiq buyrug'ini yuboring.",
      REMOVE_KEYBOARD
    );
  } catch (error) {
    console.error('Ro\'yxatdan o\'tish xatosi:', error);
    bot.sendMessage(chatId, 'Xatolik yuz berdi. Birozdan so\'ng qayta urinib ko\'ring.');
  }
});

console.log("Kassa Pro Tg Account ro'yxatga olish boti ishga tushdi (polling).");
