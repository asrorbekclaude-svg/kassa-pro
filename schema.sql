CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  login TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TABLE IF EXISTS reports;
DROP TABLE IF EXISTS data_entries;

CREATE TABLE IF NOT EXISTS companies (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS branches (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS regions (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  branch_id INTEGER NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS warehouses (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  region_id INTEGER NOT NULL REFERENCES regions(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS currencies (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Kurs endi valyutaning o'zida emas, alohida currency_rates tarixida
-- saqlanadi (pastda) - shu ustun endi kerak emas.
ALTER TABLE currencies DROP COLUMN IF EXISTS rate_to_usd;

-- Valyuta - "gibrid" katalog: company_id IS NULL bo'lsa bu TIZIM valyutasi
-- (So'm, Dollar) - barcha kompaniyalar ko'radi, lekin faqat platforma
-- operatori o'zgartira/o'chira oladi; company_id to'ldirilgan bo'lsa - shu
-- kompaniyaning o'zi qo'shgan valyutasi, faqat o'ziga ko'rinadi. Mavjud
-- yozuvlar NULL bo'lib qoladi, ya'ni avtomatik tizim valyutasiga aylanadi.
ALTER TABLE currencies ADD COLUMN IF NOT EXISTS company_id INTEGER REFERENCES companies(id) ON DELETE CASCADE;

-- Nom bo'yicha takrorlanmaslik. Oddiy UNIQUE (company_id, name) yetarli emas:
-- Postgres UNIQUE cheklovida NULL'lar bir-biridan farqli hisoblanadi, ya'ni
-- bir xil nomli bir nechta tizim valyutasi o'tib ketardi - shuning uchun
-- ikkita alohida qisman (partial) indeks.
CREATE UNIQUE INDEX IF NOT EXISTS currencies_system_name_key ON currencies (name) WHERE company_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS currencies_company_name_key ON currencies (company_id, name) WHERE company_id IS NOT NULL;

-- Kompaniyaning asosiy (bazaviy) valyutasi - balans hisob-kitoblari,
-- mahsulot tannarxi va asosiy vositalar shu valyutada yuritiladi; boshqa
-- valyutalardagi kurslar shu valyutaga nisbatan kiritiladi (currency_rates).
ALTER TABLE companies ADD COLUMN IF NOT EXISTS base_currency_id INTEGER REFERENCES currencies(id) ON DELETE SET NULL;

-- Qo'lda kiritiladigan kurs tarixi - har bir juftlik (qaysi valyuta, nimaga
-- nisbatan) uchun, sanama-sana kurs yozib boradi (CBU'dan avtomatik
-- olinadigan /api/exchange-rates'dan mustaqil, qo'lda boshqariladigan
-- tarix). Bitta valyuta juftligiga bir kunda faqat bitta kurs yoziladi.
CREATE TABLE IF NOT EXISTS currency_rates (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  currency_id INTEGER NOT NULL REFERENCES currencies(id) ON DELETE CASCADE,
  rate_date DATE NOT NULL DEFAULT CURRENT_DATE,
  rate NUMERIC(14, 4) NOT NULL CHECK (rate > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Kurs endi ikkita valyuta orasida: currency_id (kursi kiritilayotgan
-- valyuta) va base_currency_id (nimaga nisbatan) - masalan "1 Yevro = necha
-- Dollar". Mavjud yozuvlar oldingi (so'mga nisbatan) mantiqqa ko'ra so'mni
-- baza sifatida oladi.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'currency_rates' AND column_name = 'base_currency_id'
  ) THEN
    ALTER TABLE currency_rates ADD COLUMN base_currency_id INTEGER REFERENCES currencies(id) ON DELETE CASCADE;
    UPDATE currency_rates SET base_currency_id = (SELECT id FROM currencies WHERE name ILIKE '%(UZS)%' LIMIT 1)
      WHERE base_currency_id IS NULL;
    ALTER TABLE currency_rates ALTER COLUMN base_currency_id SET NOT NULL;
  END IF;
END $$;

ALTER TABLE currency_rates DROP CONSTRAINT IF EXISTS currency_rates_currency_id_rate_date_key;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'currency_rates_currency_base_date_key') THEN
    ALTER TABLE currency_rates
      ADD CONSTRAINT currency_rates_currency_base_date_key UNIQUE (currency_id, base_currency_id, rate_date);
  END IF;
END $$;

-- currency_rates_currency_base_different (currency_id <> base_currency_id)
-- pastda (kompaniya asosiy valyutasi uchun "1 = 1" qulflangan yozuv sababli)
-- doimiy o'chiriladi - shu yerda uni qayta qo'shishga urinish YO'Q, chunki
-- IF NOT EXISTS himoyasi har safar (o'chirilgani uchun) qayta qo'shishga
-- urinib, mavjud "1=1" yozuvlariga to'qnashib xato berardi.

-- Kurslar endi kompaniya bo'yicha yuritiladi (har kompaniyaning o'z asosiy
-- valyutasiga nisbatan kurs tarixi), va kompaniyaning o'z asosiy valyutasi
-- uchun tizim avtomatik "1 = 1" qulflangan yozuv yaratadi (o'zgartirib yoki
-- o'chirib bo'lmaydi) - shuning uchun currency_id = base_currency_id holati
-- ham ruxsat etilishi kerak (avvalgi CHECK buni taqiqlagan edi).
ALTER TABLE currency_rates DROP CONSTRAINT IF EXISTS currency_rates_currency_base_different;
ALTER TABLE currency_rates ADD COLUMN IF NOT EXISTS company_id INTEGER REFERENCES companies(id) ON DELETE CASCADE;
ALTER TABLE currency_rates ADD COLUMN IF NOT EXISTS is_locked BOOLEAN NOT NULL DEFAULT false;

-- Valyutani o'chirish kurs tarixini ham olib ketmasligi kerak. Avval bu ikki
-- FK ON DELETE CASCADE edi: bitta valyuta o'chirilsa BARCHA kompaniyalarning
-- shu valyuta bo'yicha kurs tarixi jimgina o'chib ketardi. Endi RESTRICT -
-- kursda ishlatilayotgan valyutani umuman o'chirib bo'lmaydi.
DO $$
DECLARE
  con RECORD;
BEGIN
  FOR con IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class rel ON rel.oid = c.conrelid
    JOIN pg_class frel ON frel.oid = c.confrelid
    WHERE rel.relname = 'currency_rates' AND frel.relname = 'currencies'
      AND c.contype = 'f' AND c.confdeltype = 'c'
  LOOP
    EXECUTE format('ALTER TABLE currency_rates DROP CONSTRAINT %I', con.conname);
  END LOOP;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'currency_rates_currency_id_fkey') THEN
    ALTER TABLE currency_rates
      ADD CONSTRAINT currency_rates_currency_id_fkey FOREIGN KEY (currency_id) REFERENCES currencies(id) ON DELETE RESTRICT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'currency_rates_base_currency_id_fkey') THEN
    ALTER TABLE currency_rates
      ADD CONSTRAINT currency_rates_base_currency_id_fkey FOREIGN KEY (base_currency_id) REFERENCES currencies(id) ON DELETE RESTRICT;
  END IF;
END $$;

ALTER TABLE currency_rates DROP CONSTRAINT IF EXISTS currency_rates_currency_base_date_key;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'currency_rates_company_currency_base_date_key') THEN
    ALTER TABLE currency_rates
      ADD CONSTRAINT currency_rates_company_currency_base_date_key UNIQUE (company_id, currency_id, base_currency_id, rate_date);
  END IF;
END $$;

-- Qulflangan "1 = 1" yozuvining kunlik nusxalarini tozalash. Eski mantiq
-- (ON CONFLICT (…, rate_date) DO UPDATE) har KUN uchun alohida yozuv
-- qo'shardi - kompaniya har saqlanganda va har deployda bittadan, natijada
-- Kurs ro'yxati o'chirib bo'lmaydigan "1 = 1" satrlar bilan to'lardi. Har
-- juftlikdan eng eskisi qoldiriladi (to'liq izoh server.js dagi
-- syncCompanyBaseCurrencyRate ustida).
DELETE FROM currency_rates cr
USING currency_rates keeper
WHERE cr.is_locked = true
  AND keeper.is_locked = true
  AND cr.company_id IS NOT DISTINCT FROM keeper.company_id
  AND cr.currency_id = keeper.currency_id
  AND cr.base_currency_id = keeper.base_currency_id
  AND (keeper.rate_date < cr.rate_date OR (keeper.rate_date = cr.rate_date AND keeper.id < cr.id));

-- Allaqachon asosiy valyuta tanlagan kompaniyalar uchun qulflangan "1 = 1"
-- kurs yozuvini bir martalik to'ldirish (bundan keyingisi server.js dagi
-- syncCompanyBaseCurrencyRate orqali avtomatik yuritiladi). Yozuv juftlik
-- bo'yicha bor-yo'qligiga qaraladi, sanasiga emas - aks holda bu INSERT
-- har deployda yana bitta nusxa qo'shib ketardi.
INSERT INTO currency_rates (name, company_id, currency_id, base_currency_id, rate_date, rate, is_locked)
SELECT cur.name || ' → ' || cur.name, comp.id, cur.id, cur.id, CURRENT_DATE, 1, true
FROM companies comp
JOIN currencies cur ON cur.id = comp.base_currency_id
WHERE comp.base_currency_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM currency_rates existing
    WHERE existing.company_id = comp.id AND existing.currency_id = cur.id AND existing.base_currency_id = cur.id
  )
ON CONFLICT (company_id, currency_id, base_currency_id, rate_date) DO NOTHING;

CREATE TABLE IF NOT EXISTS cash_register_types (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS cash_registers (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  currency_id INTEGER NOT NULL REFERENCES currencies(id) ON DELETE RESTRICT,
  cash_register_type_id INTEGER NOT NULL REFERENCES cash_register_types(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS expense_types (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS expense_names (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  expense_type_id INTEGER NOT NULL REFERENCES expense_types(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Counterparties for cash transactions
CREATE TABLE IF NOT EXISTS suppliers (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS customers (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS individuals (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE cash_registers ADD COLUMN IF NOT EXISTS opening_balance NUMERIC(14, 2) NOT NULL DEFAULT 0;

-- Kirim/Chiqim (cash-in / cash-out) documents
CREATE TABLE IF NOT EXISTS cash_transactions (
  id SERIAL PRIMARY KEY,
  doc_type TEXT NOT NULL CHECK (doc_type IN ('kirim', 'chiqim')),
  transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,
  cash_register_id INTEGER NOT NULL REFERENCES cash_registers(id) ON DELETE RESTRICT,
  counterparty_type TEXT CHECK (counterparty_type IN ('supplier', 'customer', 'individual', 'investor')),
  counterparty_id INTEGER,
  expense_type_id INTEGER REFERENCES expense_types(id) ON DELETE RESTRICT,
  expense_name_id INTEGER REFERENCES expense_names(id) ON DELETE RESTRICT,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TABLE IF EXISTS documents;

-- Boshlang'ich qarz (opening debt) documents: per counterparty + per currency,
-- with an explicit direction since either side could owe the other.
CREATE TABLE IF NOT EXISTS counterparty_debts (
  id SERIAL PRIMARY KEY,
  counterparty_type TEXT NOT NULL CHECK (counterparty_type IN ('supplier', 'customer', 'individual', 'investor')),
  counterparty_id INTEGER NOT NULL,
  currency_id INTEGER NOT NULL REFERENCES currencies(id) ON DELETE RESTRICT,
  direction TEXT NOT NULL CHECK (direction IN ('they_owe_us', 'we_owe_them')),
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Har bir hujjat turiga (Kirim/Chiqim, Xarajat, Boshlang'ich qarz, Boshlang'ich
-- qoldiq) Hudud va avtomatik "Faktura raqami" biriktiriladi - shu bilan bir
-- vaqtda yozilgan bir nechta hujjat ham bir xil raqam olib qolmaydi.
ALTER TABLE counterparty_debts ADD COLUMN IF NOT EXISTS region_id INTEGER REFERENCES regions(id) ON DELETE RESTRICT;
ALTER TABLE counterparty_debts ADD COLUMN IF NOT EXISTS invoice_number INTEGER;
ALTER TABLE counterparty_debts ADD COLUMN IF NOT EXISTS transaction_date DATE NOT NULL DEFAULT CURRENT_DATE;

-- Boshlang'ich qoldiq (opening cash balance) documents: how much of a Kassa's
-- boshlang'ich qoldig'i came from which Hudud. Each row adds to the kassa's
-- current_balance (alongside cash_registers.opening_balance) and also feeds
-- the region-level "Hudud bo'yicha kassa oqimi" report.
CREATE TABLE IF NOT EXISTS cash_opening_balances (
  id SERIAL PRIMARY KEY,
  cash_register_id INTEGER NOT NULL REFERENCES cash_registers(id) ON DELETE CASCADE,
  region_id INTEGER NOT NULL REFERENCES regions(id) ON DELETE RESTRICT,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE cash_opening_balances ADD COLUMN IF NOT EXISTS invoice_number INTEGER;
ALTER TABLE cash_opening_balances ADD COLUMN IF NOT EXISTS transaction_date DATE NOT NULL DEFAULT CURRENT_DATE;

-- A user's organizational placement (each is a single value, not a list).
ALTER TABLE users ADD COLUMN IF NOT EXISTS company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS region_id INTEGER REFERENCES regions(id) ON DELETE SET NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS warehouse_id INTEGER REFERENCES warehouses(id) ON DELETE SET NULL;

-- Har bir Kirim/Chiqim hujjati bitta Hududga tegishli bo'ladi (ilova darajasida
-- majburiy; ustunning o'zi NULL-ga ruxsat beradi, chunki eski yozuvlarda bu
-- maydon bo'lmagan).
ALTER TABLE cash_transactions ADD COLUMN IF NOT EXISTS region_id INTEGER REFERENCES regions(id) ON DELETE RESTRICT;

-- Har bir kontragent (Yuk beruvchi/Mijoz/Jismoniy shaxs) bitta Hududga
-- biriktirilishi mumkin - "Hudud bo'yicha haqdorlik/qarzdorlik" hisoboti uchun.
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS region_id INTEGER REFERENCES regions(id) ON DELETE SET NULL;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS region_id INTEGER REFERENCES regions(id) ON DELETE SET NULL;
ALTER TABLE individuals ADD COLUMN IF NOT EXISTS region_id INTEGER REFERENCES regions(id) ON DELETE SET NULL;

-- Which cash registers a user is allowed to use. A user with zero rows here
-- is unrestricted (can use any cash register) - this is how "admin" works
-- without a separate roles system.
CREATE TABLE IF NOT EXISTS user_cash_registers (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cash_register_id INTEGER NOT NULL REFERENCES cash_registers(id) ON DELETE CASCADE,
  UNIQUE (user_id, cash_register_id)
);

-- "Faktura raqami" ustuni - har bir hujjat turi uchun alohida ketma-ketlik
-- pastda (invoice_number_seq'lar) bootstrap qilinadi.
ALTER TABLE cash_transactions ADD COLUMN IF NOT EXISTS invoice_number INTEGER;

-- To'lov hujjatlarida (Kontragent turi tanlangan yozuvlarda) kontragent qarzi
-- boshqa valyutada bo'lishi mumkin, kassa esa o'z valyutasida ishlaydi
-- (masalan Dollordagi qarzga So'mda to'lov). currency_id - kontragent qarzi
-- qaysi valyutada hisoblanishini, debt_amount - shu valyutadagi (kerak
-- bo'lsa currency_rates orqali kursda o'girilgan) summani bildiradi;
-- kontragentsiz yozuvlarda (Xarajat va h.k.) ikkalasi ham NULL qoladi.
ALTER TABLE cash_transactions ADD COLUMN IF NOT EXISTS currency_id INTEGER REFERENCES currencies(id) ON DELETE RESTRICT;
ALTER TABLE cash_transactions ADD COLUMN IF NOT EXISTS debt_amount NUMERIC(14, 2);

-- Hujjat saqlangan paytdagi kontragentning shu valyutadagi joriy qarz
-- balansini "muzlatib" saqlaydi - hujjat keyin ochilganda o'sha vaqtdagi
-- holat ko'rsatilishi uchun (joriy balans o'zgarib ketishi mumkin).
ALTER TABLE cash_transactions ADD COLUMN IF NOT EXISTS counterparty_balance_snapshot NUMERIC(14, 2);

-- Oddiy Kirim hujjatlari uchun: "Daromad" (savdo/xizmatdan tushgan pul) yoki
-- "Kapital kiritish" (masalan xodimning shaxsiy oylik puli kassaga qo'yilishi)
-- ekanini ajratib turish uchun. Faqat Kirim (kontragentsiz) hujjatlarga tegishli.
ALTER TABLE cash_transactions ADD COLUMN IF NOT EXISTS income_category TEXT CHECK (income_category IN ('daromad', 'kapital'));

-- income_category='kapital' hujjatlarda - kapitalni kim (qaysi investor)
-- kiritganini bildiradi. ATAYIN counterparty_type/counterparty_id orqali
-- emas, alohida ustun orqali: bu kapital investorning INVESTITSIYASI -
-- counterparty_debts (qarz/haqdorlik) hisob-kitobiga UMUMAN aralashmasligi
-- kerak (aks holda "Investor to'lovi" orqali xohlagan payt undan olib
-- chiqib ketish mumkin bo'lib qolardi - kapital qulflangan bo'lishi shart,
-- faqat "Foyda taqsimoti" orqali chiqarilgan foyda ulushi eркин olinadi).
-- Kapitalni qaytarish endi mumkin, lekin FAQAT ataylab: "Investor to'lovi"
-- hujjatida to'lov turi 'kapital' deb belgilanganda (pastdagi
-- investor_payment_type ustuniga qarang) - foyda to'lovi esa kapitalga
-- hech qachon tegmaydi.
ALTER TABLE cash_transactions ADD COLUMN IF NOT EXISTS investor_id INTEGER REFERENCES investors(id) ON DELETE RESTRICT;
CREATE INDEX IF NOT EXISTS idx_cash_transactions_investor ON cash_transactions (investor_id) WHERE investor_id IS NOT NULL;

-- Admin flag + per-user document (Kirim/Chiqim, Xarajat, Boshlang'ich
-- qarz/qoldiq) create/edit/delete permissions. Existing rows get is_admin =
-- true so nobody already using the app is locked out by this migration; the
-- default is then flipped to false so it must be granted explicitly to new
-- accounts. An admin always has full document rights regardless of the flags
-- below.
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE users ALTER COLUMN is_admin SET DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS can_create_documents BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE users ADD COLUMN IF NOT EXISTS can_edit_documents BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE users ADD COLUMN IF NOT EXISTS can_delete_documents BOOLEAN NOT NULL DEFAULT true;

-- Mahsulotlar (product catalog).
CREATE TABLE IF NOT EXISTS product_types (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS brands (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS units (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- artikul = o'zgarmas, qo'lda kiritiladigan va takrorlanmaydigan mahsulot
-- kodi (1C tizimlaridagi "Артикул" bilan bir xil ma'noda).
CREATE TABLE IF NOT EXISTS products (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  product_type_id INTEGER REFERENCES product_types(id) ON DELETE SET NULL,
  brand_id INTEGER REFERENCES brands(id) ON DELETE SET NULL,
  unit_id INTEGER REFERENCES units(id) ON DELETE SET NULL,
  model TEXT,
  specification TEXT,
  artikul TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Mahsulot kirimi (goods receipt from a supplier): header + line items.
-- Deliberately has no cash_register_id - doesn't touch Kassa balance/cash-flow.
CREATE TABLE IF NOT EXISTS goods_receipts (
  id SERIAL PRIMARY KEY,
  invoice_number INTEGER,
  transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,
  branch_id INTEGER REFERENCES branches(id) ON DELETE RESTRICT,
  region_id INTEGER REFERENCES regions(id) ON DELETE RESTRICT,
  warehouse_id INTEGER REFERENCES warehouses(id) ON DELETE RESTRICT,
  supplier_id INTEGER NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
  currency_id INTEGER NOT NULL REFERENCES currencies(id) ON DELETE RESTRICT,
  exchange_rate NUMERIC(14, 4) NOT NULL DEFAULT 1,
  total_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Mahsulot kirimi endi boshqa hujjat turlari bilan umumiy invoice_number_seq'ni
-- emas, o'zining alohida "Faktura raqami" ketma-ketligini ishlatadi - u eng
-- oxirgi mavjud goods_receipts.invoice_number qiymatidan davom etadi, shu
-- tufayli mavjud fakturalar bilan raqam ustma-ust tushmaydi.
DO $$
DECLARE
  start_val INTEGER;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_sequences WHERE sequencename = 'goods_receipt_invoice_number_seq') THEN
    SELECT COALESCE(MAX(invoice_number), 0) + 1 INTO start_val FROM goods_receipts;
    EXECUTE format('CREATE SEQUENCE goods_receipt_invoice_number_seq START WITH %s', start_val);
  END IF;
END $$;

-- Kirim summa/Sotish narxi/Sotish summa serverda qayta hisoblanadi - client
-- yuborgan hisoblangan qiymatlarga ishonilmaydi.
CREATE TABLE IF NOT EXISTS goods_receipt_items (
  id SERIAL PRIMARY KEY,
  goods_receipt_id INTEGER NOT NULL REFERENCES goods_receipts(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  quantity NUMERIC(14, 3) NOT NULL CHECK (quantity > 0),
  purchase_price NUMERIC(14, 2) NOT NULL CHECK (purchase_price >= 0),
  purchase_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  markup_percent NUMERIC(7, 2) NOT NULL DEFAULT 0,
  sale_price NUMERIC(14, 2) NOT NULL DEFAULT 0,
  sale_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Sotish narxi = Kirim narxi + Kirim narxi * % / 100 (% - ustama foizi,
-- 100 emas 0 - ustamasiz holat).
ALTER TABLE goods_receipt_items ALTER COLUMN markup_percent SET DEFAULT 0;

-- Sotish uchun: har bir goods_receipt_items qatori "partiya" (lot) sifatida
-- ishlatiladi - alohida lots jadvali yo'q. Backfill xavfsiz: bu ustun
-- qo'shilgunga qadar tizimda sotuv funksiyasi umuman bo'lmagan.
ALTER TABLE goods_receipt_items ADD COLUMN IF NOT EXISTS remaining_quantity NUMERIC(14, 3) NOT NULL DEFAULT 0 CHECK (remaining_quantity >= 0);
UPDATE goods_receipt_items SET remaining_quantity = quantity WHERE remaining_quantity = 0;

-- Sotish (mahsulot sotuvi) hujjati: Mahsulot kirimiga o'xshash header+item
-- shaklda, lekin bitta Yuk beruvchi o'rniga ixtiyoriy Mijoz (customer/
-- individual), va valyuta konvertatsiyasiz (Kurs maydoni yo'q). total_cost/
-- total_profit - FIFO orqali server tomonda hisoblangan tannarx va foyda.
CREATE TABLE IF NOT EXISTS sales (
  id SERIAL PRIMARY KEY,
  invoice_number INTEGER,
  transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,
  branch_id INTEGER REFERENCES branches(id) ON DELETE RESTRICT,
  region_id INTEGER REFERENCES regions(id) ON DELETE RESTRICT,
  warehouse_id INTEGER REFERENCES warehouses(id) ON DELETE RESTRICT,
  counterparty_type TEXT CHECK (counterparty_type IN ('customer', 'individual')),
  counterparty_id INTEGER,
  currency_id INTEGER NOT NULL REFERENCES currencies(id) ON DELETE RESTRICT,
  total_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_cost NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_profit NUMERIC(14, 2) NOT NULL DEFAULT 0,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Mahsulot kirimi'dagi kabi, Sotish ham o'zining alohida "Faktura raqami"
-- ketma-ketligiga ega - eng oxirgi mavjud sales.invoice_number qiymatidan
-- davom etadi.
DO $$
DECLARE
  start_val INTEGER;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_sequences WHERE sequencename = 'sale_invoice_number_seq') THEN
    SELECT COALESCE(MAX(invoice_number), 0) + 1 INTO start_val FROM sales;
    EXECUTE format('CREATE SEQUENCE sale_invoice_number_seq START WITH %s', start_val);
  END IF;
END $$;

-- Hujjatlar bo'limidagi har bir hujjat turi (Yuk beruvchiga to'lov, Mijoz
-- to'lovi, Jismoniy shaxs to'lovi, Investor to'lovi, Xarajat, Kassa qoldig'i,
-- Kontragent qarzi, Investor boshlang'ich qoldig'i) o'zining alohida
-- "Faktura raqami" ketma-ketligiga ega - avval umumiy invoice_number_seq'dan
-- foydalanilgan mavjud yozuvlar bilan ustma-ust tushmasligi uchun har biri
-- shu turdagi eng oxirgi mavjud raqamdan davom etadigan qilib bootstrap
-- qilinadi (Mahsulot kirimi/Sotish'dagi kabi).
DO $$
DECLARE
  start_val INTEGER;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_sequences WHERE sequencename = 'payment_supplier_invoice_number_seq') THEN
    SELECT COALESCE(MAX(invoice_number), 0) + 1 INTO start_val FROM cash_transactions WHERE counterparty_type = 'supplier';
    EXECUTE format('CREATE SEQUENCE payment_supplier_invoice_number_seq START WITH %s', start_val);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_sequences WHERE sequencename = 'payment_customer_invoice_number_seq') THEN
    SELECT COALESCE(MAX(invoice_number), 0) + 1 INTO start_val FROM cash_transactions WHERE counterparty_type = 'customer';
    EXECUTE format('CREATE SEQUENCE payment_customer_invoice_number_seq START WITH %s', start_val);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_sequences WHERE sequencename = 'payment_individual_invoice_number_seq') THEN
    SELECT COALESCE(MAX(invoice_number), 0) + 1 INTO start_val FROM cash_transactions WHERE counterparty_type = 'individual';
    EXECUTE format('CREATE SEQUENCE payment_individual_invoice_number_seq START WITH %s', start_val);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_sequences WHERE sequencename = 'payment_investor_invoice_number_seq') THEN
    SELECT COALESCE(MAX(invoice_number), 0) + 1 INTO start_val FROM cash_transactions WHERE counterparty_type = 'investor';
    EXECUTE format('CREATE SEQUENCE payment_investor_invoice_number_seq START WITH %s', start_val);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_sequences WHERE sequencename = 'expense_invoice_number_seq') THEN
    SELECT COALESCE(MAX(invoice_number), 0) + 1 INTO start_val FROM cash_transactions WHERE expense_type_id IS NOT NULL;
    EXECUTE format('CREATE SEQUENCE expense_invoice_number_seq START WITH %s', start_val);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_sequences WHERE sequencename = 'cash_opening_balance_invoice_number_seq') THEN
    SELECT COALESCE(MAX(invoice_number), 0) + 1 INTO start_val FROM cash_opening_balances;
    EXECUTE format('CREATE SEQUENCE cash_opening_balance_invoice_number_seq START WITH %s', start_val);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_sequences WHERE sequencename = 'counterparty_debt_invoice_number_seq') THEN
    SELECT COALESCE(MAX(invoice_number), 0) + 1 INTO start_val FROM counterparty_debts;
    EXECUTE format('CREATE SEQUENCE counterparty_debt_invoice_number_seq START WITH %s', start_val);
  END IF;

  -- "Kapital kirim" avval Xarajat bilan bitta ketma-ketlikni baham ko'rar edi
  -- (kontragentsiz har qanday kirim/chiqim expense_invoice_number_seq'dan
  -- olardi), shuning uchun ikkala ro'yxatda raqamlar aralashib ketardi.
  IF NOT EXISTS (SELECT 1 FROM pg_sequences WHERE sequencename = 'capital_contribution_invoice_number_seq') THEN
    SELECT COALESCE(MAX(invoice_number), 0) + 1 INTO start_val
    FROM cash_transactions WHERE counterparty_type IS NULL AND income_category = 'kapital';
    EXECUTE format('CREATE SEQUENCE capital_contribution_invoice_number_seq START WITH %s', start_val);
  END IF;
END $$;

-- Sotish summa/tannarx/foyda serverda FIFO orqali qayta hisoblanadi - client
-- yuborgan hisoblangan qiymatlarga ishonilmaydi (Mahsulot kirimidagi kabi).
CREATE TABLE IF NOT EXISTS sale_items (
  id SERIAL PRIMARY KEY,
  sale_id INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  quantity NUMERIC(14, 3) NOT NULL CHECK (quantity > 0),
  sale_price NUMERIC(14, 2) NOT NULL CHECK (sale_price >= 0),
  sale_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  cost_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  profit_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Qaysi sale_item qaysi goods_receipt_items partiyasidan (FIFO tartibida)
-- qancha va qanday tannarxda olganini saqlaydi - audit trail HAMDA Sotish
-- PUT/DELETE qilinganda remaining_quantity'ni aniq tiklash uchun zarur.
-- ON DELETE RESTRICT: sotilgan partiya (kirim qatori) o'chirilmaydi - avval
-- bog'liq Sotish hujjati o'chirilishi/tahrirlanishi kerak.
-- Investor Kirim/Chiqim va Boshlang'ich qarz hujjatlarida kontragent sifatida
-- ham tanlanishi mumkin - mavjud bazalarda CHECK cheklovini kengaytiramiz.
ALTER TABLE cash_transactions DROP CONSTRAINT IF EXISTS cash_transactions_counterparty_type_check;
ALTER TABLE cash_transactions ADD CONSTRAINT cash_transactions_counterparty_type_check
  CHECK (counterparty_type IN ('supplier', 'customer', 'individual', 'investor'));
ALTER TABLE counterparty_debts DROP CONSTRAINT IF EXISTS counterparty_debts_counterparty_type_check;
ALTER TABLE counterparty_debts ADD CONSTRAINT counterparty_debts_counterparty_type_check
  CHECK (counterparty_type IN ('supplier', 'customer', 'individual', 'investor'));

-- Investor boshlang'ich qoldig'i: investorning boshlang'ich kiritgan
-- mablag'i (kapitali) qaysi Hududga tegishli ekanini yozib boradi. Kassa
-- balansiga bog'liq emas (cash_opening_balances'dan farqli) - Investor
-- to'lovi esa (investorga/investordan pul o'tkazmasi) alohida jadval talab
-- qilmaydi, chunki u oddiy cash_transactions (Kirim/Chiqim) yozuvi bo'lib,
-- counterparty_type='investor' bilan belgilanadi.
CREATE TABLE IF NOT EXISTS investor_opening_balances (
  id SERIAL PRIMARY KEY,
  investor_id INTEGER NOT NULL REFERENCES investors(id) ON DELETE RESTRICT,
  region_id INTEGER NOT NULL REFERENCES regions(id) ON DELETE RESTRICT,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  note TEXT,
  invoice_number INTEGER,
  transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Boshqa kontragent turlari (Yuk beruvchi/Mijoz/Jismoniy shaxs) kabi
-- Investor boshlang'ich qoldig'i ham valyutaga bog'liq bo'lishi kerak -
-- avvalgi yozuvlar uchun zaxira sifatida kompaniyaning USD valyutasi olinadi.
ALTER TABLE investor_opening_balances ADD COLUMN IF NOT EXISTS currency_id INTEGER REFERENCES currencies(id) ON DELETE RESTRICT;
UPDATE investor_opening_balances SET currency_id = (SELECT id FROM currencies WHERE name ILIKE '%(USD)%' LIMIT 1) WHERE currency_id IS NULL;

-- Investor boshlang'ich qoldig'i ham o'zining alohida "Faktura raqami"
-- ketma-ketligiga ega.
DO $$
DECLARE
  start_val INTEGER;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_sequences WHERE sequencename = 'investor_opening_balance_invoice_number_seq') THEN
    SELECT COALESCE(MAX(invoice_number), 0) + 1 INTO start_val FROM investor_opening_balances;
    EXECUTE format('CREATE SEQUENCE investor_opening_balance_invoice_number_seq START WITH %s', start_val);
  END IF;
END $$;

-- Investorlar: ism, ulush foizi va qaysi Hududga tegishliligi.
CREATE TABLE IF NOT EXISTS investors (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  share_percent NUMERIC(5, 2) NOT NULL CHECK (share_percent >= 0 AND share_percent <= 100),
  region_id INTEGER REFERENCES regions(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- "Ochilish qoldig'i" (computeEquityComponents'dagi "opening" - boshlang'ich
-- qoldiq hujjatlarining Ustav tarafidagi qarshi yozuvi) qaysi investorning
-- boshlang'ich kapitali deb hisoblansin. Belgilanmasa (NULL, standart) -
-- eski xatti-harakat: Balans hisobotida alohida, egasiz "Ochilish qoldig'i"
-- qatori (2026-10-20, foydalanuvchi so'rovi bilan qo'shildi).
ALTER TABLE companies ADD COLUMN IF NOT EXISTS opening_balance_investor_id INTEGER REFERENCES investors(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS sale_item_lots (
  id SERIAL PRIMARY KEY,
  sale_item_id INTEGER NOT NULL REFERENCES sale_items(id) ON DELETE CASCADE,
  goods_receipt_item_id INTEGER NOT NULL REFERENCES goods_receipt_items(id) ON DELETE RESTRICT,
  quantity_taken NUMERIC(14, 3) NOT NULL CHECK (quantity_taken > 0),
  unit_cost NUMERIC(14, 2) NOT NULL,
  line_cost NUMERIC(14, 2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Asosiy vositalar (fixed assets): Ma'lumotlar katalogi (nomi + turi) hamda
-- ularning ikkita alohida hujjat turi - "Sotib olish" (Mahsulot kirimi kabi
-- kassaga bog'liq emas, Yuk beruvchi + Valyutada hisobga olinadi) va
-- "Boshlang'ich qoldig'i" (investor_opening_balances kabi alohida jadval).
-- Ikkalasida ham qiymat + foydalanish muddati (oy) saqlanadi - foydalanish
-- muddati faqat ma'lumot sifatida; eskirish (amortizatsiya) avtomatik
-- hisoblanmaydi, FAQAT qo'lda kiritiladigan fixed_asset_depreciations
-- hujjatlaridan keladi (2026-10-20 da o'chirildi, pastdagi izohga qarang).
CREATE TABLE IF NOT EXISTS fixed_asset_types (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS fixed_assets (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  asset_type_id INTEGER REFERENCES fixed_asset_types(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Birinchi versiyada sotib olish cash_transactions'ga chiqim sifatida
-- yozilgan edi (Kassa tanlanardi) - endi Mahsulot kirimi kabi kassaga
-- bog'liq emas (Valyuta + Yuk beruvchi), shu ustunlar endi kerak emas.
ALTER TABLE cash_transactions DROP COLUMN IF EXISTS fixed_asset_id;
ALTER TABLE cash_transactions DROP COLUMN IF EXISTS useful_life_months;

CREATE TABLE IF NOT EXISTS fixed_asset_purchases (
  id SERIAL PRIMARY KEY,
  fixed_asset_id INTEGER NOT NULL REFERENCES fixed_assets(id) ON DELETE RESTRICT,
  region_id INTEGER NOT NULL REFERENCES regions(id) ON DELETE RESTRICT,
  counterparty_type TEXT NOT NULL CHECK (counterparty_type IN ('supplier', 'customer', 'individual')),
  counterparty_id INTEGER NOT NULL,
  currency_id INTEGER NOT NULL REFERENCES currencies(id) ON DELETE RESTRICT,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  useful_life_months INTEGER NOT NULL CHECK (useful_life_months > 0),
  note TEXT,
  invoice_number INTEGER,
  transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Asosiy vosita sotib olish endi faqat Ta'minotchidan emas, balki boshqa
-- hujjatlardagi (Kirim/Chiqim, Sotish) kabi Mijoz yoki Jismoniy shaxsdan ham
-- bo'lishi mumkin - eski supplier_id ustuni polimorfik counterparty_type +
-- counterparty_id juftligiga o'tkaziladi. Mavjud yozuvlar (agar supplier_id
-- hali mavjud bo'lsa) counterparty_type = 'supplier' sifatida backfill qilinadi.
ALTER TABLE fixed_asset_purchases ADD COLUMN IF NOT EXISTS counterparty_type TEXT;
ALTER TABLE fixed_asset_purchases ADD COLUMN IF NOT EXISTS counterparty_id INTEGER;
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'fixed_asset_purchases' AND column_name = 'supplier_id'
  ) THEN
    UPDATE fixed_asset_purchases SET counterparty_type = 'supplier', counterparty_id = supplier_id
      WHERE counterparty_type IS NULL;
    ALTER TABLE fixed_asset_purchases DROP COLUMN supplier_id;
  END IF;
END $$;
ALTER TABLE fixed_asset_purchases ALTER COLUMN counterparty_type SET NOT NULL;
ALTER TABLE fixed_asset_purchases ALTER COLUMN counterparty_id SET NOT NULL;
ALTER TABLE fixed_asset_purchases DROP CONSTRAINT IF EXISTS fixed_asset_purchases_counterparty_type_check;
ALTER TABLE fixed_asset_purchases ADD CONSTRAINT fixed_asset_purchases_counterparty_type_check
  CHECK (counterparty_type IN ('supplier', 'customer', 'individual'));

CREATE TABLE IF NOT EXISTS fixed_asset_opening_balances (
  id SERIAL PRIMARY KEY,
  fixed_asset_id INTEGER NOT NULL REFERENCES fixed_assets(id) ON DELETE RESTRICT,
  region_id INTEGER NOT NULL REFERENCES regions(id) ON DELETE RESTRICT,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  useful_life_months INTEGER NOT NULL CHECK (useful_life_months > 0),
  note TEXT,
  invoice_number INTEGER,
  transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- "Amortizatsiya" hujjati - eskirishning YAGONA manbasi (avtomatik to'g'ri
-- chiziqli formula 2026-10-20 da o'chirildi, foydalanuvchi so'rovi:
-- "Amortizatsiyani men uzim hisoblay qulda"). amount ISHORALI (musbat/manfiy)
-- - manfiy summa oldingi yozuvni kamaytiradi/qaytaradi.
CREATE TABLE IF NOT EXISTS fixed_asset_depreciations (
  id SERIAL PRIMARY KEY,
  fixed_asset_id INTEGER NOT NULL REFERENCES fixed_assets(id) ON DELETE RESTRICT,
  region_id INTEGER NOT NULL REFERENCES regions(id) ON DELETE RESTRICT,
  currency_id INTEGER NOT NULL REFERENCES currencies(id) ON DELETE RESTRICT,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount <> 0),
  note TEXT,
  invoice_number INTEGER,
  transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DO $$
DECLARE
  start_val INTEGER;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_sequences WHERE sequencename = 'fixed_asset_purchase_invoice_number_seq') THEN
    SELECT COALESCE(MAX(invoice_number), 0) + 1 INTO start_val FROM fixed_asset_purchases;
    EXECUTE format('CREATE SEQUENCE fixed_asset_purchase_invoice_number_seq START WITH %s', start_val);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_sequences WHERE sequencename = 'fixed_asset_opening_balance_invoice_number_seq') THEN
    SELECT COALESCE(MAX(invoice_number), 0) + 1 INTO start_val FROM fixed_asset_opening_balances;
    EXECUTE format('CREATE SEQUENCE fixed_asset_opening_balance_invoice_number_seq START WITH %s', start_val);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_sequences WHERE sequencename = 'fixed_asset_depreciation_invoice_number_seq') THEN
    SELECT COALESCE(MAX(invoice_number), 0) + 1 INTO start_val FROM fixed_asset_depreciations;
    EXECUTE format('CREATE SEQUENCE fixed_asset_depreciation_invoice_number_seq START WITH %s', start_val);
  END IF;
END $$;

-- ===================================================================
-- Chorvachilik moduli: Yo'nalish, Ombor turi, Partiya
-- ===================================================================

-- Yo'nalish - Filialning "qanday turdagi biznes" ekanini bildiruvchi
-- yorliq (masalan "Savdo", "Chorvachilik"). Har bir Filialga faqat bitta
-- Yo'nalish biriktiriladi; Xarajat turi, Yuk beruvchi va Mijozga ham
-- Yo'nalish biriktirilib, joriy Filialning Yo'nalishiga mos elementlar
-- filtrlanadi.
CREATE TABLE IF NOT EXISTS directions (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE branches ADD COLUMN IF NOT EXISTS direction_id INTEGER REFERENCES directions(id) ON DELETE SET NULL;
ALTER TABLE expense_types ADD COLUMN IF NOT EXISTS direction_id INTEGER REFERENCES directions(id) ON DELETE SET NULL;
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS direction_id INTEGER REFERENCES directions(id) ON DELETE SET NULL;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS direction_id INTEGER REFERENCES directions(id) ON DELETE SET NULL;

-- Ombor turi - "Partiya ombori" (hayvon partiyalari) va "Tovar ombori"
-- (dori-darmon, yem kabi oddiy mahsulotlar, mavjud Mahsulot/Tovar kirim
-- tizimi orqali boshqariladi). Eski omborlar backfill bilan 'tovar' turiga
-- tushadi - ular allaqachon tovar sifatida ishlatilgan.
ALTER TABLE warehouses ADD COLUMN IF NOT EXISTS warehouse_type TEXT NOT NULL DEFAULT 'tovar' CHECK (warehouse_type IN ('partiya', 'tovar'));

-- Partiya (chorva partiyasi): Partiya ombori ichida yaratiladi, Yuk
-- beruvchidan hayvon kirim qilinganda ochiladi. purchase_amount - boshlang'ich
-- tannarx (xarid summasi), head_count - bosh soni. Hayvonlar tovar ombori
-- qoldig'iga qo'shilmaydi - shu jadval ularning yagona hisobi.
CREATE TABLE IF NOT EXISTS livestock_batches (
  id SERIAL PRIMARY KEY,
  invoice_number INTEGER,
  transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,
  warehouse_id INTEGER NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
  region_id INTEGER NOT NULL REFERENCES regions(id) ON DELETE RESTRICT,
  supplier_id INTEGER NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
  currency_id INTEGER NOT NULL REFERENCES currencies(id) ON DELETE RESTRICT,
  animal_name TEXT NOT NULL,
  head_count INTEGER NOT NULL CHECK (head_count > 0),
  remaining_head_count INTEGER NOT NULL CHECK (remaining_head_count >= 0),
  purchase_price NUMERIC(14, 2) NOT NULL CHECK (purchase_price >= 0),
  purchase_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  batch_type TEXT NOT NULL CHECK (batch_type IN ('yaylov', 'maxsus')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'closed')),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DO $$
DECLARE
  start_val INTEGER;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_sequences WHERE sequencename = 'livestock_batch_invoice_number_seq') THEN
    SELECT COALESCE(MAX(invoice_number), 0) + 1 INTO start_val FROM livestock_batches;
    EXECUTE format('CREATE SEQUENCE livestock_batch_invoice_number_seq START WITH %s', start_val);
  END IF;
END $$;

-- Partiya xarajati (pul xarajati): bitta Xarajat turi tanlanadi, bir nechta
-- aktiv Partiyaga taqsimlanadi (split_method bo'yicha). Header - umumiy
-- yozuv, allocations - har bir partiyaga tekkan ulush.
CREATE TABLE IF NOT EXISTS livestock_expenses (
  id SERIAL PRIMARY KEY,
  invoice_number INTEGER,
  transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,
  region_id INTEGER NOT NULL REFERENCES regions(id) ON DELETE RESTRICT,
  expense_type_id INTEGER NOT NULL REFERENCES expense_types(id) ON DELETE RESTRICT,
  expense_name_id INTEGER REFERENCES expense_names(id) ON DELETE RESTRICT,
  total_amount NUMERIC(14, 2) NOT NULL CHECK (total_amount > 0),
  split_method TEXT NOT NULL CHECK (split_method IN ('equal', 'per_head')),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Partiya xarajati endi Kassadan haqiqiy pul chiqimi bilan ham bog'liq: xarajat
-- yozilganda kassadan mos summa yechiladi (cash_transactions'da 'chiqim'
-- yozuvi), tannarxga esa hamon partiyalarga taqsimlanadi. cash_transaction_id -
-- shu bog'langan yozuv (livestock_expenses o'chirilganda birga o'chadi, quyidagi
-- trigger orqali - to'g'ridan-to'g'ri ON DELETE CASCADE emas, chunki bog'lanish
-- teskari yo'nalishda kerak: cash_transactions o'chsa emas, livestock_expenses
-- o'chsa cash_transactions o'chishi kerak, shuning uchun bu server.js'da
-- qo'lda, bitta tranzaksiya ichida bajariladi).
ALTER TABLE livestock_expenses ADD COLUMN IF NOT EXISTS cash_register_id INTEGER REFERENCES cash_registers(id) ON DELETE RESTRICT;
ALTER TABLE livestock_expenses ADD COLUMN IF NOT EXISTS cash_transaction_id INTEGER REFERENCES cash_transactions(id) ON DELETE SET NULL;

DO $$
DECLARE
  start_val INTEGER;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_sequences WHERE sequencename = 'livestock_expense_invoice_number_seq') THEN
    SELECT COALESCE(MAX(invoice_number), 0) + 1 INTO start_val FROM livestock_expenses;
    EXECUTE format('CREATE SEQUENCE livestock_expense_invoice_number_seq START WITH %s', start_val);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS livestock_expense_allocations (
  id SERIAL PRIMARY KEY,
  livestock_expense_id INTEGER NOT NULL REFERENCES livestock_expenses(id) ON DELETE CASCADE,
  livestock_batch_id INTEGER NOT NULL REFERENCES livestock_batches(id) ON DELETE RESTRICT,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Partiyaga mahsulot xarajati: Tovar omboridan mahsulot sarflanadi (miqdor
-- ayiriladi), summa = miqdor * mahsulot tannarxi, tanlangan partiyalarga
-- taqsimlanadi. unit_cost - hisoblash paytidagi mahsulot tannarxi (audit uchun
-- muzlatiladi).
CREATE TABLE IF NOT EXISTS livestock_product_expenses (
  id SERIAL PRIMARY KEY,
  invoice_number INTEGER,
  transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,
  region_id INTEGER NOT NULL REFERENCES regions(id) ON DELETE RESTRICT,
  warehouse_id INTEGER NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  quantity NUMERIC(14, 3) NOT NULL CHECK (quantity > 0),
  unit_cost NUMERIC(14, 2) NOT NULL CHECK (unit_cost >= 0),
  total_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  split_method TEXT NOT NULL CHECK (split_method IN ('equal', 'per_head')),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DO $$
DECLARE
  start_val INTEGER;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_sequences WHERE sequencename = 'livestock_product_expense_invoice_number_seq') THEN
    SELECT COALESCE(MAX(invoice_number), 0) + 1 INTO start_val FROM livestock_product_expenses;
    EXECUTE format('CREATE SEQUENCE livestock_product_expense_invoice_number_seq START WITH %s', start_val);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS livestock_product_expense_allocations (
  id SERIAL PRIMARY KEY,
  livestock_product_expense_id INTEGER NOT NULL REFERENCES livestock_product_expenses(id) ON DELETE CASCADE,
  livestock_batch_id INTEGER NOT NULL REFERENCES livestock_batches(id) ON DELETE RESTRICT,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Mahsulot xarajati ham FIFO orqali ombordan sarflanadi - sale_item_lots
-- kabi qaysi kirim partiyasidan qancha va qanday tannarxda olinganini
-- saqlaydi, shu orqali hujjat tahrirlanganda/o'chirilganda ombor qoldig'i
-- to'g'ri tiklanadi.
CREATE TABLE IF NOT EXISTS livestock_product_expense_lots (
  id SERIAL PRIMARY KEY,
  livestock_product_expense_id INTEGER NOT NULL REFERENCES livestock_product_expenses(id) ON DELETE CASCADE,
  goods_receipt_item_id INTEGER NOT NULL REFERENCES goods_receipt_items(id) ON DELETE RESTRICT,
  quantity_taken NUMERIC(14, 3) NOT NULL CHECK (quantity_taken > 0),
  unit_cost NUMERIC(14, 2) NOT NULL,
  line_cost NUMERIC(14, 2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Yaylov kunlik boquv yozuvi: faqat batch_type = 'yaylov' partiyalarga
-- tegishli, faqat statistika uchun (pul/xarajat bilan bog'lanmaydi). Bir
-- kunda Ertalab va Kechqurun uchun mustaqil yozuvlar kiritiladi.
CREATE TABLE IF NOT EXISTS livestock_grazing_logs (
  id SERIAL PRIMARY KEY,
  livestock_batch_id INTEGER NOT NULL REFERENCES livestock_batches(id) ON DELETE CASCADE,
  log_date DATE NOT NULL DEFAULT CURRENT_DATE,
  session TEXT NOT NULL CHECK (session IN ('ertalab', 'kechqurun')),
  hours NUMERIC(5, 2) NOT NULL CHECK (hours >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS livestock_grazing_log_herders (
  id SERIAL PRIMARY KEY,
  livestock_grazing_log_id INTEGER NOT NULL REFERENCES livestock_grazing_logs(id) ON DELETE CASCADE,
  herder_name TEXT NOT NULL
);

-- Partiya sotuvi: hayvonlarni bittalab yoki butun partiyani bir yo'la
-- sotish. head_count qancha bosh sotilgani, sale_amount - tushum. Har bir
-- sotuvdan keyin livestock_batches.remaining_head_count kamayadi; 0 ga
-- yetganda partiya avtomatik yopilishi mumkin (server tomonda).
CREATE TABLE IF NOT EXISTS livestock_sales (
  id SERIAL PRIMARY KEY,
  invoice_number INTEGER,
  transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,
  livestock_batch_id INTEGER NOT NULL REFERENCES livestock_batches(id) ON DELETE RESTRICT,
  region_id INTEGER NOT NULL REFERENCES regions(id) ON DELETE RESTRICT,
  counterparty_type TEXT NOT NULL CHECK (counterparty_type IN ('customer', 'individual')),
  counterparty_id INTEGER NOT NULL,
  head_count INTEGER NOT NULL CHECK (head_count > 0),
  sale_amount NUMERIC(14, 2) NOT NULL CHECK (sale_amount >= 0),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DO $$
DECLARE
  start_val INTEGER;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_sequences WHERE sequencename = 'livestock_sale_invoice_number_seq') THEN
    SELECT COALESCE(MAX(invoice_number), 0) + 1 INTO start_val FROM livestock_sales;
    EXECUTE format('CREATE SEQUENCE livestock_sale_invoice_number_seq START WITH %s', start_val);
  END IF;
END $$;

-- Partiyadagi har bir hayvon (quloq birkasi raqami bilan). Hamma partiya
-- raqamlanishi shart emas: raqamlanmagan boshlar hali ham faqat
-- livestock_batches.remaining_head_count orqali yuritiladi. Yaylov holati -
-- bir martalik belgi (kunlik boquv livestock_grazing_logs'da alohida).
-- Sotuv o'chirilsa livestock_sale_id NULL bo'ladi, ya'ni hayvon qaytadi.
-- purchase_cost/sale_price - partiya valyutasida. Partiyaning barcha boshlari
-- raqamlanib narx yozilgach, tannarx har bir hayvon bo'yicha yuritiladi
-- (server.js'dagi livestockPerAnimalSql), aks holda eski partiya formulasi.
CREATE TABLE IF NOT EXISTS livestock_animals (
  id SERIAL PRIMARY KEY,
  livestock_batch_id INTEGER NOT NULL REFERENCES livestock_batches(id) ON DELETE CASCADE,
  tag_number TEXT NOT NULL,
  sex TEXT NOT NULL DEFAULT 'qoy' CHECK (sex IN ('qoy', 'qochqor')),
  on_pasture BOOLEAN NOT NULL DEFAULT false,
  pasture_released_at DATE,
  pasture_name TEXT,
  herder_name TEXT,
  purchase_cost NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (purchase_cost >= 0),
  sale_price NUMERIC(14, 2) CHECK (sale_price >= 0),
  livestock_sale_id INTEGER REFERENCES livestock_sales(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (livestock_batch_id, tag_number)
);

CREATE INDEX IF NOT EXISTS idx_livestock_animals_sale ON livestock_animals (livestock_sale_id);

-- Hayvon endi kompaniya ma'lumotnomasidagi karta (Ma'lumotlar > Chorvachilik):
-- partiyasiz ham yashaydi, partiyada tanlanib narx yoziladi. Partiya
-- o'chirilsa karta qoladi. sex maydoni formada "Turi" (Qo'y/Qo'chqor).
ALTER TABLE livestock_animals ALTER COLUMN livestock_batch_id DROP NOT NULL;
ALTER TABLE livestock_animals ADD COLUMN IF NOT EXISTS company_id INTEGER REFERENCES companies(id) ON DELETE CASCADE;
ALTER TABLE livestock_animals ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE livestock_animals ADD COLUMN IF NOT EXISTS breed TEXT;
ALTER TABLE livestock_animals ADD COLUMN IF NOT EXISTS color TEXT;
ALTER TABLE livestock_animals ADD COLUMN IF NOT EXISTS arrival_date DATE;
ALTER TABLE livestock_animals DROP CONSTRAINT IF EXISTS livestock_animals_livestock_batch_id_tag_number_key;
ALTER TABLE livestock_animals DROP CONSTRAINT IF EXISTS livestock_animals_livestock_batch_id_fkey;
ALTER TABLE livestock_animals ADD CONSTRAINT livestock_animals_livestock_batch_id_fkey
  FOREIGN KEY (livestock_batch_id) REFERENCES livestock_batches(id) ON DELETE SET NULL;
UPDATE livestock_animals la SET
  company_id = b.company_id,
  name = COALESCE(la.name, la.tag_number),
  arrival_date = COALESCE(la.arrival_date, lb.transaction_date)
FROM livestock_batches lb
JOIN regions r ON r.id = lb.region_id
JOIN branches b ON b.id = r.branch_id
WHERE lb.id = la.livestock_batch_id AND la.company_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ux_livestock_animals_company_tag ON livestock_animals (company_id, tag_number);

-- Qo'yni qo'chqorga qo'yish yozuvi. Qo'chqor boshqa partiyadan bo'lishi
-- mumkin. expected_birth_date qo'lda kiritiladi (forma sana + 150 kunni
-- taklif qiladi); Dashboard ogohlantirishi shu sanaga qaraydi.
CREATE TABLE IF NOT EXISTS livestock_matings (
  id SERIAL PRIMARY KEY,
  ewe_id INTEGER NOT NULL REFERENCES livestock_animals(id) ON DELETE CASCADE,
  ram_id INTEGER REFERENCES livestock_animals(id) ON DELETE SET NULL,
  mating_date DATE NOT NULL,
  expected_birth_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'pregnant' CHECK (status IN ('pregnant', 'born', 'failed')),
  birth_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_livestock_matings_ewe ON livestock_matings (ewe_id);

-- Tug'ilgan qo'zilar alohida ro'yxat: partiyaning bosh soniga kirmaydi,
-- ona/ota livestock_matings orqali topiladi.
CREATE TABLE IF NOT EXISTS livestock_lambs (
  id SERIAL PRIMARY KEY,
  livestock_mating_id INTEGER NOT NULL REFERENCES livestock_matings(id) ON DELETE CASCADE,
  tag_number TEXT NOT NULL,
  sex TEXT NOT NULL CHECK (sex IN ('qoy', 'qochqor')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_livestock_lambs_mating ON livestock_lambs (livestock_mating_id);

-- ===================================================================
-- Konvertatsiya: bitta kassadagi pulni ikkinchi kassaga o'tkazish
-- (valyutasi har xil bo'lsa - kursi bo'yicha). Ikkita cash_transactions
-- yozuvi (chiqim + kirim) orqali amalga oshiriladi, shu ikkalasiga
-- from_transaction_id/to_transaction_id orqali bog'lanadi.
-- ===================================================================
CREATE TABLE IF NOT EXISTS cash_conversions (
  id SERIAL PRIMARY KEY,
  invoice_number INTEGER,
  transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,
  region_id INTEGER NOT NULL REFERENCES regions(id) ON DELETE RESTRICT,
  from_cash_register_id INTEGER NOT NULL REFERENCES cash_registers(id) ON DELETE RESTRICT,
  to_cash_register_id INTEGER NOT NULL REFERENCES cash_registers(id) ON DELETE RESTRICT,
  from_amount NUMERIC(14, 2) NOT NULL CHECK (from_amount > 0),
  to_amount NUMERIC(14, 2) NOT NULL CHECK (to_amount > 0),
  from_transaction_id INTEGER REFERENCES cash_transactions(id) ON DELETE SET NULL,
  to_transaction_id INTEGER REFERENCES cash_transactions(id) ON DELETE SET NULL,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DO $$
DECLARE
  start_val INTEGER;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_sequences WHERE sequencename = 'cash_conversion_invoice_number_seq') THEN
    SELECT COALESCE(MAX(invoice_number), 0) + 1 INTO start_val FROM cash_conversions;
    EXECUTE format('CREATE SEQUENCE cash_conversion_invoice_number_seq START WITH %s', start_val);
  END IF;
END $$;

-- Bir xil Mahsulot turi bir nechta Yo'nalishda ishlatilishi mumkin (masalan
-- "Ehtiyot qism" ham Savdo, ham Chorvachilikda), shu sababli bitta
-- direction_id ustuni emas, many-to-many bog'lanish kerak. Yo'nalish
-- belgilanmagan Turi/Mahsulot - hamma Yo'nalishda ko'rinadi (umumiy).
CREATE TABLE IF NOT EXISTS product_type_directions (
  product_type_id INTEGER NOT NULL REFERENCES product_types(id) ON DELETE CASCADE,
  direction_id INTEGER NOT NULL REFERENCES directions(id) ON DELETE CASCADE,
  PRIMARY KEY (product_type_id, direction_id)
);

-- Mahsulotning o'zida ham (Turidan meros olingan qiymatni keyinchalik
-- o'zgartirish/istisno qilish imkoni uchun) mustaqil Yo'nalish bog'lanishi.
CREATE TABLE IF NOT EXISTS product_directions (
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  direction_id INTEGER NOT NULL REFERENCES directions(id) ON DELETE CASCADE,
  PRIMARY KEY (product_id, direction_id)
);

-- Bir martalik to'ldirish: hozircha hech qanday Yo'nalishi belgilanmagan
-- (eski) mahsulotlarga, o'z Turiga belgilangan Yo'nalishlar meros qilib
-- beriladi. Mahsulotga allaqachon Yo'nalish belgilangan bo'lsa tegilmaydi,
-- shuning uchun bu qatorni qayta ishga tushirish ham xavfsiz.
INSERT INTO product_directions (product_id, direction_id)
SELECT p.id, ptd.direction_id
FROM products p
JOIN product_type_directions ptd ON ptd.product_type_id = p.product_type_id
WHERE NOT EXISTS (SELECT 1 FROM product_directions pd WHERE pd.product_id = p.id)
ON CONFLICT DO NOTHING;

-- Tg Account: Telegram bot orqali ro'yxatdan o'tgan foydalanuvchilar (bot
-- ularga /start orqali telefon raqamini so'raydi) - Ma'lumotlar > Tg Account
-- bo'limida ko'rinadi. Yozuvlar faqat bot tomonidan yaratiladi/yangilanadi,
-- admin faqat ko'rish/o'chirish qila oladi (qo'lda qo'shish/tahrirlash yo'q).
CREATE TABLE IF NOT EXISTS tg_accounts (
  id SERIAL PRIMARY KEY,
  telegram_chat_id BIGINT UNIQUE NOT NULL,
  telegram_username TEXT,
  telegram_first_name TEXT,
  telegram_last_name TEXT,
  phone_number TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Tg Account'ni mavjud kontragentga (Ta'minotchi/Mijoz/Jismoniy shaxs/Investor)
-- bog'lash - xuddi cash_transactions/counterparty_debts'da ishlatilgan
-- polimorfik counterparty_type+counterparty_id naqshi bilan bir xil. Bog'lash
-- Kontragentning o'z formasidagi checkbox-ro'yxat orqali amalga oshiriladi -
-- bitta kontragentga bir nechta Tg Account biriktirilishi mumkin, shuning
-- uchun 1:1 unique cheklov qo'yilmagan (avvalgi versiyada bo'lgani olib tashlandi).
ALTER TABLE tg_accounts ADD COLUMN IF NOT EXISTS counterparty_type TEXT
  CHECK (counterparty_type IN ('supplier', 'customer', 'individual', 'investor'));
ALTER TABLE tg_accounts ADD COLUMN IF NOT EXISTS counterparty_id INTEGER;
DROP INDEX IF EXISTS tg_accounts_counterparty_unique;

-- Kontragentga biriktirilgan har bir Tg Account uchun alohida "Aktiv"
-- holati - bog'lanishni o'chirmasdan turib vaqtincha faolsizlantirish uchun
-- (masalan kontragentning shu odami vaqtincha ishlamay tursa).
ALTER TABLE tg_accounts ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

-- ===================================================================
-- Kompaniya izolyatsiyasi: katalog jadvallari (Kassa, Kassa turi, Mahsulot,
-- Mahsulot turi, Brend, O'lchov birligi, Xarajat turi, Xarajat nomi, Asosiy
-- vosita turi, Asosiy vosita, Yo'nalish, Yuk beruvchi, Mijoz, Jismoniy shaxs,
-- Investor) hujjatlar (region_id orqali) kabi hech qanday tashkiliy
-- bog'lanishga ega emas edi - shu sababli ular company_id bilan to'g'ridan-
-- to'g'ri belgilanadi. Mavjud yozuvlar tizimdagi birinchi (eng eski)
-- kompaniyaga backfill qilinadi - bu bugungi kunda mavjud yagona haqiqiy
-- kompaniya. company_id NULL bo'lgan foydalanuvchi (hech qanday kompaniyaga
-- biriktirilmagan) - "platforma operatori", cheklovsiz ko'radi (yangi
-- kompaniya ochilganda birinchi foydalanuvchini shu orqali yaratish uchun).
DO $$
DECLARE
  default_company_id INTEGER;
  tbl TEXT;
BEGIN
  SELECT id INTO default_company_id FROM companies ORDER BY id LIMIT 1;
  IF default_company_id IS NULL THEN
    RETURN;
  END IF;

  FOREACH tbl IN ARRAY ARRAY[
    'cash_registers', 'cash_register_types', 'product_types', 'products',
    'brands', 'units', 'expense_types', 'expense_names', 'fixed_asset_types',
    'fixed_assets', 'directions', 'suppliers', 'customers', 'individuals', 'investors'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ADD COLUMN IF NOT EXISTS company_id INTEGER REFERENCES companies(id) ON DELETE RESTRICT', tbl);
    EXECUTE format('UPDATE %I SET company_id = $1 WHERE company_id IS NULL', tbl) USING default_company_id;
    EXECUTE format('ALTER TABLE %I ALTER COLUMN company_id SET NOT NULL', tbl);
  END LOOP;
END $$;

-- artikul avval globalda unique edi - endi har bir kompaniya o'z artikul
-- fazosida unique (ikki xil kompaniya bir xil artikuldan foydalanishi mumkin).
ALTER TABLE products DROP CONSTRAINT IF EXISTS products_artikul_key;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'products_company_artikul_key') THEN
    ALTER TABLE products ADD CONSTRAINT products_company_artikul_key UNIQUE (company_id, artikul);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_cash_registers_company ON cash_registers (company_id);
CREATE INDEX IF NOT EXISTS idx_products_company ON products (company_id);
CREATE INDEX IF NOT EXISTS idx_suppliers_company ON suppliers (company_id);
CREATE INDEX IF NOT EXISTS idx_customers_company ON customers (company_id);
CREATE INDEX IF NOT EXISTS idx_individuals_company ON individuals (company_id);
CREATE INDEX IF NOT EXISTS idx_investors_company ON investors (company_id);
CREATE INDEX IF NOT EXISTS idx_fixed_assets_company ON fixed_assets (company_id);

-- Kim (foydalanuvchi) qachon, qaysi hujjatni yaratgan/tahrirlagan/o'chirganini
-- yozib boradi - moliyaviy tizim uchun audit iz. before_data - o'chirish/
-- tahrirlashdan OLDINGI holat (JSON) - keyin kim nima o'zgartirganini
-- tiklab ko'rish uchun. user_id ON DELETE SET NULL - foydalanuvchi
-- o'chirilsa ham audit yozuvi (kim ekani ma'lum bo'lmasa ham) qolishi kerak.
CREATE TABLE IF NOT EXISTS audit_log (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  user_login TEXT NOT NULL,
  company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL,
  action TEXT NOT NULL CHECK (action IN ('create', 'update', 'delete')),
  table_name TEXT NOT NULL,
  record_id INTEGER NOT NULL,
  before_data JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_log_table_record ON audit_log (table_name, record_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_created_at ON audit_log (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_log_company ON audit_log (company_id);

-- Har oy (yoki istalgan vaqtda) Ustav ichida to'planib qolgan ikkita summani
-- investorlarga chiqarish: "Kapital kirim" (investor kiritgan pul) va
-- "Taqsimlanmagan foyda" (haqiqiy sof natija: Savdo FIFO foydasi + Chorva
-- sotuvi foydasi + boshqa daromadlar - xarajatlar - amortizatsiya). Ikkalasi
-- ATAYIN alohida ustunda saqlanadi - kapital foyda emas, ular aralashib
-- ketmasligi kerak. Har biri musbat ham, manfiy (zarar) ham bo'lishi mumkin.
--
-- Hujjat sarlavha + qatorlar ko'rinishida: bitta hujjat bir nechta investorga
-- taqsimlanadi (profit_distribution_items), summa investorning ulush foizi
-- bo'yicha taqsimlanadi (qo'lda tuzatish mumkin). Har bir qator investorning
-- umumiy qarz balansiga counterparty_debts orqali ta'sir qiladi (keyinchalik
-- mavjud "Investor to'lovi" hujjati bilan naqd olinadi) - counterparty_debt_id
-- shu bog'langan yozuvga ishora qiladi, ikkalasi bir vaqtda
-- yaratiladi/tahrirlanadi/o'chiriladi.
CREATE TABLE IF NOT EXISTS profit_distributions (
  id SERIAL PRIMARY KEY,
  transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,
  region_id INTEGER NOT NULL REFERENCES regions(id) ON DELETE RESTRICT,
  currency_id INTEGER NOT NULL REFERENCES currencies(id) ON DELETE RESTRICT,
  investor_id INTEGER NOT NULL REFERENCES investors(id) ON DELETE RESTRICT,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount != 0),
  counterparty_debt_id INTEGER REFERENCES counterparty_debts(id) ON DELETE SET NULL,
  note TEXT,
  invoice_number INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Sarlavha + qatorlar modeliga o'tish: bitta umumiy `amount` o'rniga
-- Kapital va Foyda alohida ustunlarda, investor esa sarlavhadan qatorlarga
-- ko'chdi (bitta hujjat -> bir nechta investor).
ALTER TABLE profit_distributions ADD COLUMN IF NOT EXISTS capital_amount NUMERIC(14, 2) NOT NULL DEFAULT 0;
ALTER TABLE profit_distributions ADD COLUMN IF NOT EXISTS profit_amount NUMERIC(14, 2) NOT NULL DEFAULT 0;
ALTER TABLE profit_distributions DROP CONSTRAINT IF EXISTS profit_distributions_amount_check;
ALTER TABLE profit_distributions DROP COLUMN IF EXISTS amount;
ALTER TABLE profit_distributions DROP COLUMN IF EXISTS investor_id;
ALTER TABLE profit_distributions DROP COLUMN IF EXISTS counterparty_debt_id;

CREATE TABLE IF NOT EXISTS profit_distribution_items (
  id SERIAL PRIMARY KEY,
  profit_distribution_id INTEGER NOT NULL REFERENCES profit_distributions(id) ON DELETE CASCADE,
  investor_id INTEGER NOT NULL REFERENCES investors(id) ON DELETE RESTRICT,
  share_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
  capital_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  profit_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  counterparty_debt_id INTEGER REFERENCES counterparty_debts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_profit_distributions_currency ON profit_distributions (currency_id);
CREATE INDEX IF NOT EXISTS idx_profit_distributions_region ON profit_distributions (region_id);
CREATE INDEX IF NOT EXISTS idx_profit_distribution_items_parent ON profit_distribution_items (profit_distribution_id);
CREATE INDEX IF NOT EXISTS idx_profit_distribution_items_investor ON profit_distribution_items (investor_id);

DO $$
DECLARE
  start_val INTEGER;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_sequences WHERE sequencename = 'profit_distribution_invoice_number_seq') THEN
    SELECT COALESCE(MAX(invoice_number), 0) + 1 INTO start_val FROM profit_distributions;
    EXECUTE format('CREATE SEQUENCE profit_distribution_invoice_number_seq START WITH %s', start_val);
  END IF;
END $$;

-- Kapital endi "Foyda taqsimoti" orqali emas, investor kapital kiritgan
-- zahotiyoq (cash_transactions.investor_id orqali) bevosita unga
-- bog'lanadi - keyinroq "taqsimlash" bosqichi shart emas. Shuning uchun
-- Foyda taqsimoti endi FAQAT foyda/zararni taqsimlaydi.
ALTER TABLE profit_distributions DROP COLUMN IF EXISTS capital_amount;
ALTER TABLE profit_distribution_items DROP COLUMN IF EXISTS capital_amount;

-- "Investor to'lovi" hujjati endi IKKI xil bo'ladi va qaysi biri ekanligi shu
-- ustunda saqlanadi:
--   'foyda'   - investorga uning FOYDA ulushini to'lash (yoki undan olish).
--               Oldingi, yagona xatti-harakat: kontragent qarzi balansiga
--               (counterparty_debts + shu tranzaksiya) ta'sir qiladi -
--               "Foyda taqsimoti" orqali paydo bo'lgan qarz shu bilan naqd
--               qilinadi.
--   'kapital' - investorning KIRITGAN KAPITALINI qaytarish (yoki qo'shimcha
--               kiritishi). Qarz balansiga UMUMAN tegmaydi - o'rniga
--               Balansdagi "Investorlar kapitali" qatorini kamaytiradi
--               (chiqim) yoki ko'paytiradi (kirim). Shuning uchun bu turdagi
--               yozuvlar barcha qarz/haqdorlik hisob-kitoblaridan ATAYIN
--               chiqarib tashlanadi (server.js'da
--               "investor_payment_type IS DISTINCT FROM 'kapital'").
-- Faqat counterparty_type='investor' bo'lgan yozuvlarda to'ldiriladi, qolgan
-- barcha holatda NULL. Mavjud yozuvlar 'foyda' deb belgilanadi - ular shu
-- ustun paydo bo'lgunga qadar aynan shunday ishlagan.
ALTER TABLE cash_transactions ADD COLUMN IF NOT EXISTS investor_payment_type TEXT;
ALTER TABLE cash_transactions DROP CONSTRAINT IF EXISTS cash_transactions_investor_payment_type_check;
ALTER TABLE cash_transactions ADD CONSTRAINT cash_transactions_investor_payment_type_check
  CHECK (investor_payment_type IS NULL OR investor_payment_type IN ('kapital', 'foyda'));
UPDATE cash_transactions SET investor_payment_type = 'foyda'
  WHERE counterparty_type = 'investor' AND investor_payment_type IS NULL;
CREATE INDEX IF NOT EXISTS idx_cash_transactions_investor_payment_type
  ON cash_transactions (investor_payment_type) WHERE investor_payment_type = 'kapital';

-- "Administrator" - eng yuqori huquq: BARCHA kompaniyalarning ma'lumotini
-- ko'radi va boshqaradi (is_admin esa faqat O'Z kompaniyasi ichidagi huquq:
-- foydalanuvchilar, sozlamalar, hujjatlarni o'chirish).
--
-- Bungacha "hammasini ko'rish" faqat company_id IS NULL bo'lgan "platforma
-- operatori" uchun mumkin edi, lekin u kompaniyaga umuman biriktirilmagani
-- uchun yangi katalog yozuvi ham yarata olmasdi (yozuv qaysi kompaniyaga
-- tegishli bo'lishi noma'lum). Administrator esa O'Z kompaniyasida qoladi
-- (company_id to'ldirilgan) - shunchaki KO'RISH/TAHRIRLASH qamrovi
-- cheklanmaydi. Shu tufayli hududi yo'q yoki boshqa kompaniyada qolib
-- ketgan "yetim" yozuvlarni topib, tuzatish mumkin bo'ladi.
--
-- Administrator har doim Admin huquqini ham qamrab oladi (server.js'dagi
-- requireAdmin), shuning uchun is_admin'ni alohida belgilash shart emas.
-- Bu bayroqni FAQAT Administratorning o'zi bera/olib qo'ya oladi.
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_superadmin BOOLEAN NOT NULL DEFAULT false;

-- Hududlararo ichki o'tkazma ("Ichki o'tkazma"): bitta hududning kassasidagi
-- pul boshqa hudud ehtiyoji uchun ishlatilganda kerak bo'ladi. Bungacha bunday
-- holatda xarajat "pul chiqqan" hududga yozilardi (u holda xarajatlar
-- aralashib ketardi) yoki "pul tegishli" hududga yozilardi (u holda o'sha
-- hudud kassasi minusga tushib, pul chiqqan hududda esa aslida yo'q pul
-- turgandek ko'rinardi). Endi avval pul rasman A hududdan B hududga
-- o'tkaziladi, xarajat esa odatdagidek B da yoziladi.
--
-- Tuzilishi Konvertatsiya (cash_conversions) bilan bir xil - ikkita bog'langan
-- cash_transactions yozuvi (manbadan chiqim, maqsadga kirim) - farqi shundaki
-- bu yerda VALYUTA emas, HUDUD o'zgaradi, shuning uchun summa bitta: ikkala
-- kassa ham bir xil valyutada bo'lishi shart (server.js tekshiradi).
--
-- Bu ichki harakat bo'lgani uchun ikkala oyoq ham Daromad/Xarajat
-- hisobotlaridan chiqarib tashlanadi (cash_conversions kabi) - aks holda
-- o'tkazma B hududda "daromad", A hududda "xarajat" bo'lib ko'rinardi.
-- Umumiy Balansga esa ta'sir qilmaydi: chiqim va kirim bir-birini yo'qqa
-- chiqaradi.
CREATE TABLE IF NOT EXISTS region_transfers (
  id SERIAL PRIMARY KEY,
  invoice_number INTEGER,
  transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,
  from_region_id INTEGER NOT NULL REFERENCES regions(id) ON DELETE RESTRICT,
  to_region_id INTEGER NOT NULL REFERENCES regions(id) ON DELETE RESTRICT,
  from_cash_register_id INTEGER NOT NULL REFERENCES cash_registers(id) ON DELETE RESTRICT,
  to_cash_register_id INTEGER NOT NULL REFERENCES cash_registers(id) ON DELETE RESTRICT,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  from_transaction_id INTEGER REFERENCES cash_transactions(id) ON DELETE SET NULL,
  to_transaction_id INTEGER REFERENCES cash_transactions(id) ON DELETE SET NULL,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Bir xil hududdan o'sha hududning o'ziga o'tkazma ma'nosiz (hech narsani
-- o'zgartirmaydi), shuning uchun bazada ham taqiqlanadi.
ALTER TABLE region_transfers DROP CONSTRAINT IF EXISTS region_transfers_different_regions_check;
ALTER TABLE region_transfers ADD CONSTRAINT region_transfers_different_regions_check
  CHECK (from_region_id <> to_region_id);

CREATE INDEX IF NOT EXISTS idx_region_transfers_from_transaction ON region_transfers (from_transaction_id);
CREATE INDEX IF NOT EXISTS idx_region_transfers_to_transaction ON region_transfers (to_transaction_id);

DO $$
DECLARE
  start_val INTEGER;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_sequences WHERE sequencename = 'region_transfer_invoice_number_seq') THEN
    SELECT COALESCE(MAX(invoice_number), 0) + 1 INTO start_val FROM region_transfers;
    EXECUTE format('CREATE SEQUENCE region_transfer_invoice_number_seq START WITH %s', start_val);
  END IF;
END $$;

-- Ichki o'tkazma faqat PULNI ko'chirsa, hududlar kesimidagi Balansda farq
-- qolardi: manba hududda Aktiv (kassa) kamayadi, lekin Passivda hech narsa
-- qimirlamaydi; maqsad hududda esa aksincha. Shuning uchun o'tkazmaga
-- Investor biriktiriladi va uning KAPITALI ham pul bilan birga ko'chadi:
--   chiqim oyog'i - "Investor to'lovi (kapital)" ko'rinishida yoziladi
--                   (counterparty_type='investor' + investor_payment_type='kapital'),
--                   ya'ni manba hududda kapital kamayadi;
--   kirim oyog'i  - "Kapital kirim" ko'rinishida (income_category='kapital'
--                   + investor_id), ya'ni maqsad hududda kapital ortadi.
-- Natijada har bir hududda Aktiv ham, Passiv ham baravar siljiydi, umumiy
-- kapital esa o'zgarmaydi. Kapitalni hudud kesimida hisoblash uchun qo'shimcha
-- narsa kerak emas - INVESTOR_CAPITAL_DELTAS_SQL allaqachon region_id ni
-- saqlaydi va Balans hisoboti uni hudud bo'yicha filtrlaydi.
--
-- Ustun NULL bo'lishi mumkin (bu ustun paydo bo'lishidan oldin yozilgan
-- o'tkazmalar uchun) - lekin server yangi va tahrirlanayotgan yozuvda uni
-- MAJBURIY qiladi.
ALTER TABLE region_transfers ADD COLUMN IF NOT EXISTS investor_id INTEGER REFERENCES investors(id) ON DELETE RESTRICT;

-- Mahsulot kirimi va Partiya narxlarini IKKI valyutada parallel yuritish:
-- hujjatning o'z valyutasida (o'zgarmaydi) va KOMPANIYA valyutasida
-- (hujjat sanasidagi kurs bo'yicha bir marta hisoblanib, MUZLATIB qo'yiladi).
-- Kurs keyin o'zgarsa ham tarixiy tannarx o'zgarmasligi kerak - shuning uchun
-- hisoblab emas, saqlab yuriladi.
--
-- base_currency_id har bir hujjatda alohida saqlanadi: kompaniyaning asosiy
-- valyutasi keyinchalik almashtirilishi mumkin va o'shanda eski hujjatlardagi
-- "_base" qiymatlar qaysi valyutada ekani noma'lum bo'lib qolardi.
--
-- exchange_rate ma'nosi: "1 <hujjat valyutasi> = exchange_rate <base_currency_id>".
-- ESLATMA: goods_receipts.exchange_rate ustuni ilgari ham bor edi, lekin
-- (a) hech qanday hisobda ishlatilmasdi va (b) ma'nosi boshqa edi ("1 Dollar =
-- ? hujjat valyutasi"). Ma'no o'zgartirilayotgan paytda na lokal, na jonli
-- bazada birorta ham goods_receipts yozuvi yo'q edi, shuning uchun eski
-- qiymatlarni ko'chirish kerak bo'lmadi.
--
-- Aniqlik: so'm -> dollar kursi 0.00008333 kabi kichik son bo'ladi, 4 xonali
-- NUMERIC(14,4) uni 0.0001 ga yaxlitlab ~20% xato berardi - shuning uchun 8 xona.
ALTER TABLE goods_receipts ALTER COLUMN exchange_rate TYPE NUMERIC(18, 8);
ALTER TABLE goods_receipts ADD COLUMN IF NOT EXISTS base_currency_id INTEGER REFERENCES currencies(id) ON DELETE RESTRICT;
ALTER TABLE goods_receipts ADD COLUMN IF NOT EXISTS total_amount_base NUMERIC(14, 2) NOT NULL DEFAULT 0;

ALTER TABLE goods_receipt_items ADD COLUMN IF NOT EXISTS purchase_price_base NUMERIC(14, 2) NOT NULL DEFAULT 0;
ALTER TABLE goods_receipt_items ADD COLUMN IF NOT EXISTS purchase_amount_base NUMERIC(14, 2) NOT NULL DEFAULT 0;
ALTER TABLE goods_receipt_items ADD COLUMN IF NOT EXISTS sale_price_base NUMERIC(14, 2) NOT NULL DEFAULT 0;
ALTER TABLE goods_receipt_items ADD COLUMN IF NOT EXISTS sale_amount_base NUMERIC(14, 2) NOT NULL DEFAULT 0;

ALTER TABLE livestock_batches ADD COLUMN IF NOT EXISTS exchange_rate NUMERIC(18, 8) NOT NULL DEFAULT 1;
ALTER TABLE livestock_batches ADD COLUMN IF NOT EXISTS base_currency_id INTEGER REFERENCES currencies(id) ON DELETE RESTRICT;
ALTER TABLE livestock_batches ADD COLUMN IF NOT EXISTS purchase_price_base NUMERIC(14, 2) NOT NULL DEFAULT 0;
ALTER TABLE livestock_batches ADD COLUMN IF NOT EXISTS purchase_amount_base NUMERIC(14, 2) NOT NULL DEFAULT 0;

-- "Investor o'zaro hisobi": investorning KAPITALI va unga bo'lgan QARZIMIZ
-- (foyda ulushi) bir-birini yeydi - naqd pul umuman harakat qilmaydi.
--
-- Bungacha bu ikkalasi ATAYIN bir-biriga aralashmasdi (schema.sql'dagi
-- investor_payment_type izohiga qarang): kapitalni faqat "Kapital kirim" va
-- "Investor to'lovi (kapital)" o'zgartirardi, qarzni esa faqat "Foyda
-- taqsimoti" va "Investor to'lovi (foyda)". Natijada investor foydasini olib
-- ketmasdan kapitalga qo'shib qo'ymoqchi bo'lsa (yoki zarar ulushini o'z
-- kapitalidan yopmoqchi bo'lsa) - buni yozadigan hujjat yo'q edi.
--
-- Summa ISHORALI (Foyda taqsimotidagi kabi) va uning ma'nosi - KAPITAL
-- deltasi:
--   amount > 0  "Qarzimiz kapitalga o'tadi": kapital +amount, unga qarzimiz
--               shuncha kamayadi (biriktirilgan counterparty_debts yozuvi
--               'they_owe_us' bo'ladi).
--   amount < 0  "Kapitaldan qarz yopiladi": kapital -|amount|, investorning
--               BIZGA qarzi (masalan zarar ulushi) shuncha kamayadi
--               (biriktirilgan yozuv 'we_owe_them').
-- Ikkala holatda ham Passivning bir qatori qancha oshsa, ikkinchisi shuncha
-- kamayadi - shuning uchun "Balans farqi" nolligicha qoladi.
--
-- Qarz oyog'i alohida jadval emas, counterparty_debts yozuvi orqali yoziladi
-- (Foyda taqsimotining qolipi) - shunda investorning qarz balansini
-- hisoblaydigan BARCHA joylar (kontragent balansi, To'lov kartasi, Balans
-- hisoboti) uni avtomatik ko'radi. counterparty_debt_id shu bog'langan
-- yozuvga ishora qiladi: ikkalasi birga yaratiladi/tahrirlanadi/o'chiriladi.
-- Kapital oyog'i esa jadvalning O'ZIDAN o'qiladi (server.js'dagi
-- INVESTOR_CAPITAL_DELTAS_SQL) - kapitalga tegish uchun kassa yozuvi shart
-- emas, chunki pul harakat qilmayapti.
CREATE TABLE IF NOT EXISTS investor_offsets (
  id SERIAL PRIMARY KEY,
  invoice_number INTEGER,
  transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,
  region_id INTEGER NOT NULL REFERENCES regions(id) ON DELETE RESTRICT,
  investor_id INTEGER NOT NULL REFERENCES investors(id) ON DELETE RESTRICT,
  currency_id INTEGER NOT NULL REFERENCES currencies(id) ON DELETE RESTRICT,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount != 0),
  counterparty_debt_id INTEGER REFERENCES counterparty_debts(id) ON DELETE SET NULL,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_investor_offsets_investor ON investor_offsets (investor_id);
CREATE INDEX IF NOT EXISTS idx_investor_offsets_region ON investor_offsets (region_id);
CREATE INDEX IF NOT EXISTS idx_investor_offsets_debt ON investor_offsets (counterparty_debt_id);

DO $$
DECLARE
  start_val INTEGER;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_sequences WHERE sequencename = 'investor_offset_invoice_number_seq') THEN
    SELECT COALESCE(MAX(invoice_number), 0) + 1 INTO start_val FROM investor_offsets;
    EXECUTE format('CREATE SEQUENCE investor_offset_invoice_number_seq START WITH %s', start_val);
  END IF;
END $$;

-- Yuk tashish (cargo/reys) moduli: foydalanuvchi shaxsiy moshinasi bilan
-- boshqalarning yukini tashib pul topadi. "Reys" - kirim hujjati (pul
-- kompaniya kassasiga tushadi). "Reys rasxodi" - ixtiyoriy, alohida hujjat,
-- reysga uning faktura raqami orqali bog'lanadi (Xarajat turi/nomi mavjud
-- expense_types/expense_names'dan olinadi - reference sifatida, mavjud
-- Xarajat hujjatiga tegilmaydi). Ikkalasi ham livestock_expenses qolipida -
-- o'z cash_transactions yozuvini yaratadi va computeEquityComponents()dagi
-- umumiy kirim/rasxod to'plamlaridan chiqarib tashlanadi (server.js'ga
-- qarang) - buning o'rniga sof foyda alohida "cargoProfit" to'plami orqali
-- Taqsimlanmagan foyda/zararga qo'shiladi.
CREATE TABLE IF NOT EXISTS cargo_trips (
  id SERIAL PRIMARY KEY,
  invoice_number INTEGER,
  transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,
  region_id INTEGER NOT NULL REFERENCES regions(id) ON DELETE RESTRICT,
  cash_register_id INTEGER NOT NULL REFERENCES cash_registers(id) ON DELETE RESTRICT,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  note TEXT,
  cash_transaction_id INTEGER REFERENCES cash_transactions(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cargo_trips_region ON cargo_trips (region_id);
CREATE INDEX IF NOT EXISTS idx_cargo_trips_cash_register ON cargo_trips (cash_register_id);

DO $$
DECLARE
  start_val INTEGER;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_sequences WHERE sequencename = 'cargo_trip_invoice_number_seq') THEN
    SELECT COALESCE(MAX(invoice_number), 0) + 1 INTO start_val FROM cargo_trips;
    EXECUTE format('CREATE SEQUENCE cargo_trip_invoice_number_seq START WITH %s', start_val);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS cargo_trip_expenses (
  id SERIAL PRIMARY KEY,
  invoice_number INTEGER,
  transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,
  region_id INTEGER NOT NULL REFERENCES regions(id) ON DELETE RESTRICT,
  cargo_trip_id INTEGER NOT NULL REFERENCES cargo_trips(id) ON DELETE RESTRICT,
  expense_type_id INTEGER REFERENCES expense_types(id) ON DELETE RESTRICT,
  expense_name_id INTEGER REFERENCES expense_names(id) ON DELETE RESTRICT,
  cash_register_id INTEGER NOT NULL REFERENCES cash_registers(id) ON DELETE RESTRICT,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  note TEXT,
  cash_transaction_id INTEGER REFERENCES cash_transactions(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cargo_trip_expenses_trip ON cargo_trip_expenses (cargo_trip_id);
CREATE INDEX IF NOT EXISTS idx_cargo_trip_expenses_region ON cargo_trip_expenses (region_id);
CREATE INDEX IF NOT EXISTS idx_cargo_trip_expenses_cash_register ON cargo_trip_expenses (cash_register_id);

DO $$
DECLARE
  start_val INTEGER;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_sequences WHERE sequencename = 'cargo_trip_expense_invoice_number_seq') THEN
    SELECT COALESCE(MAX(invoice_number), 0) + 1 INTO start_val FROM cargo_trip_expenses;
    EXECUTE format('CREATE SEQUENCE cargo_trip_expense_invoice_number_seq START WITH %s', start_val);
  END IF;
END $$;

-- "Passiv" belgisi - Ma'lumotlar bo'limida tez-tez tanlanadigan turlar uchun:
-- belgilangan yozuv eski hujjatlarda ko'rinishda/hisobotlarda qolaveradi,
-- lekin YANGI hujjat yaratishda tanlov ro'yxatida (select) endi chiqmaydi
-- (server GET /api/<resource> uni includePassive so'ralmasa qaytarmaydi -
-- server.js'dagi registerLookupResource va tegishli maxsus route'larga qarang).
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS is_passive BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS is_passive BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE individuals ADD COLUMN IF NOT EXISTS is_passive BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE investors ADD COLUMN IF NOT EXISTS is_passive BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE expense_names ADD COLUMN IF NOT EXISTS is_passive BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE cash_registers ADD COLUMN IF NOT EXISTS is_passive BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE fixed_assets ADD COLUMN IF NOT EXISTS is_passive BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE products ADD COLUMN IF NOT EXISTS is_passive BOOLEAN NOT NULL DEFAULT false;

-- Hayvon kirimi (2026-11-03). Partiya endi Ma'lumotlar > Chorvachilik'dagi
-- guruh: nomi, ombori, turi, valyutasi. Hayvonlar unga "Hayvon kirimi"
-- hujjati orqali kiradi - har qatorda bitta hayvon va uning narxi. Partiyaning
-- bosh soni/summasi kirimlardan yig'iladi (server.js'dagi
-- syncLivestockBatchTotals), yuk beruvchi qarzi esa kirimdan olinadi.
ALTER TABLE livestock_batches ALTER COLUMN supplier_id DROP NOT NULL;
ALTER TABLE livestock_batches DROP CONSTRAINT IF EXISTS livestock_batches_head_count_check;
ALTER TABLE livestock_batches ADD CONSTRAINT livestock_batches_head_count_check CHECK (head_count >= 0);

-- legacy_* - eski Partiya hujjatidan ko'chirilgan, hali hayvon tanlanmagan
-- boshlar va ularning summasi. Foydalanuvchi hayvonlarni tanlab narx yozgach,
-- shu qatorni olib tashlaydi; ungacha qarz ham, tannarx ham eskicha qoladi.
CREATE TABLE IF NOT EXISTS livestock_receipts (
  id SERIAL PRIMARY KEY,
  invoice_number INTEGER,
  transaction_date DATE NOT NULL,
  livestock_batch_id INTEGER NOT NULL REFERENCES livestock_batches(id) ON DELETE RESTRICT,
  region_id INTEGER NOT NULL REFERENCES regions(id) ON DELETE RESTRICT,
  supplier_id INTEGER NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
  currency_id INTEGER NOT NULL REFERENCES currencies(id) ON DELETE RESTRICT,
  exchange_rate NUMERIC(18, 8) NOT NULL DEFAULT 1,
  base_currency_id INTEGER REFERENCES currencies(id) ON DELETE RESTRICT,
  total_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_amount_base NUMERIC(14, 2) NOT NULL DEFAULT 0,
  legacy_head_count INTEGER NOT NULL DEFAULT 0 CHECK (legacy_head_count >= 0),
  legacy_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  legacy_amount_base NUMERIC(14, 2) NOT NULL DEFAULT 0,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_livestock_receipts_batch ON livestock_receipts (livestock_batch_id);
CREATE INDEX IF NOT EXISTS idx_livestock_receipts_supplier ON livestock_receipts (supplier_id);
CREATE INDEX IF NOT EXISTS idx_livestock_receipts_region ON livestock_receipts (region_id);

ALTER TABLE livestock_animals ADD COLUMN IF NOT EXISTS livestock_receipt_id INTEGER REFERENCES livestock_receipts(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_livestock_animals_receipt ON livestock_animals (livestock_receipt_id);

-- Eski Partiya hujjati -> bitta kirim (faktura raqami, sana, yuk beruvchi,
-- kurs va summa o'zi). Ichidagi hayvonlar kirim qatori bo'ladi, qolgan
-- raqamsiz boshlar legacy_* ga tushadi. Ko'chirilgan partiyada supplier_id
-- NULL qilinadi - qayta ishga tushirilganda ikkinchi marta ko'chirilmaydi.
INSERT INTO livestock_receipts
  (invoice_number, transaction_date, livestock_batch_id, region_id, supplier_id, currency_id, exchange_rate,
   base_currency_id, total_amount, total_amount_base, legacy_head_count, legacy_amount, legacy_amount_base, note)
SELECT lb.invoice_number, lb.transaction_date, lb.id, lb.region_id, lb.supplier_id, lb.currency_id, lb.exchange_rate,
  lb.base_currency_id, lb.purchase_amount, lb.purchase_amount_base,
  GREATEST(lb.head_count - COALESCE(a.cnt, 0), 0),
  lb.purchase_amount - COALESCE(a.total, 0),
  lb.purchase_amount_base - CASE WHEN lb.base_currency_id IS NULL THEN 0 ELSE ROUND(COALESCE(a.total, 0) * lb.exchange_rate, 2) END,
  lb.note
FROM livestock_batches lb
LEFT JOIN (
  SELECT livestock_batch_id, COUNT(*) AS cnt, SUM(purchase_cost) AS total FROM livestock_animals GROUP BY livestock_batch_id
) a ON a.livestock_batch_id = lb.id
WHERE lb.supplier_id IS NOT NULL;

UPDATE livestock_animals la SET livestock_receipt_id = lr.id
FROM livestock_receipts lr
WHERE lr.livestock_batch_id = la.livestock_batch_id AND la.livestock_receipt_id IS NULL;

UPDATE livestock_batches SET supplier_id = NULL WHERE supplier_id IS NOT NULL;

-- Ko'payish (2026-11-03). Tannarx har bir hayvonning o'zida yuradi, partiya
-- faqat guruh. Tug'ilgan qo'zi - hayvon kartasi (onasining partiyasida),
-- livestock_mating_id orqali ona/ota topiladi. Onaning xarid narxi ona va
-- qo'zilarga teng bo'linadi (jami o'zgarmaydi); mother_cost_before - tug'ishni
-- bekor qilganda onaning narxini tiklash uchun. Nobud bo'lgan hayvon
-- (died_at) zaxiradan chiqadi, tannarxi shu kuni zarar bo'ladi.
-- livestock_lambs endi ishlatilmaydi (eski yozuvlar uchun qoldirildi).
ALTER TABLE livestock_matings ADD COLUMN IF NOT EXISTS mother_cost_before NUMERIC(14, 2);
ALTER TABLE livestock_animals ADD COLUMN IF NOT EXISTS livestock_mating_id INTEGER REFERENCES livestock_matings(id) ON DELETE RESTRICT;
ALTER TABLE livestock_animals ADD COLUMN IF NOT EXISTS birth_date DATE;
ALTER TABLE livestock_animals ADD COLUMN IF NOT EXISTS birth_weight NUMERIC(8, 2);
ALTER TABLE livestock_animals ADD COLUMN IF NOT EXISTS note TEXT;
ALTER TABLE livestock_animals ADD COLUMN IF NOT EXISTS died_at DATE;
ALTER TABLE livestock_animals ADD COLUMN IF NOT EXISTS death_note TEXT;
CREATE INDEX IF NOT EXISTS idx_livestock_animals_mating ON livestock_animals (livestock_mating_id);

-- Shajara (2026-11-16). Ona/ota Tug'ish hujjatidan (livestock_mating_id ->
-- livestock_matings.ewe_id/ram_id) olinadi. Tug'ish hujjatisiz kiritilgan
-- hayvonga (sotib olingan yoki tizimdan oldin tug'ilgan qo'zi) kartada qo'lda
-- belgilanadi: mother_id/father_id. Faqat shajara uchun - tannarxga ta'sir
-- qilmaydi; tug'ilgan hayvonda server ularni yozmaydi. Ona/ota kartasini
-- o'chirish server tomonda to'xtatiladi (ON DELETE SET NULL - zaxira).
ALTER TABLE livestock_animals ADD COLUMN IF NOT EXISTS mother_id INTEGER REFERENCES livestock_animals(id) ON DELETE SET NULL;
ALTER TABLE livestock_animals ADD COLUMN IF NOT EXISTS father_id INTEGER REFERENCES livestock_animals(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_livestock_animals_mother ON livestock_animals (mother_id);
CREATE INDEX IF NOT EXISTS idx_livestock_animals_father ON livestock_animals (father_id);
