# Kassa Pro

Ko'p kompaniyali moliyaviy hisob-kitob tizimi: kassa, hujjatlar, ombor,
chorvachilik, yuk tashish va investorlar hisobini bitta joyda yurituvchi veb
ilova. Backend — Node.js/Express + PostgreSQL; frontend — vanilla JS (build
qadamisiz); shu backend'ga ulanadigan Flutter mobil ilova va Telegram bot ham
mavjud.

## Tarkib

| Qism | Texnologiya | Joylashuv |
|---|---|---|
| Backend (API + sessiya) | Node.js, Express, PostgreSQL (`pg`) | [server.js](server.js), [db.js](db.js) |
| Frontend (veb) | Vanilla JS/HTML/CSS, build yo'q | [public/](public/) |
| Mobil ilova | Flutter, shu backend'ga to'g'ridan-to'g'ri ulanadi | [mobile/kassa_mobile/](mobile/kassa_mobile/) |
| Telegram bot | `node-telegram-bot-api` | [telegram-bot.js](telegram-bot.js) |
| Testlar | Playwright (API + brauzer E2E) | [tests/](tests/) |
| Production deploy | Oracle Cloud, Caddy (HTTPS) | [deploy/](deploy/) |

## Asosiy modullar

- **Dashboard** — hudud/filial kesimida kassalar qoldig'i, diqqat talab qiladigan hujjatlar
- **Hujjatlar** — to'lovlar (ta'minotchi, mijoz, jismoniy shaxs, investor), kassa (xarajat, kapital kirim, konvertatsiya, ichki o'tkazma, foyda taqsimoti), asosiy vositalar, ombor (mahsulot kirimi, savdo), chorvachilik (partiya, xarajat, sotuv, kunlik boquv), yuk tashish (reys, reys rasxodi)
- **Ma'lumotlar** — tashkiliy tuzilma (kompaniya/filial/hudud/ombor), valyuta va kurslar, kontragentlar, investorlar, mahsulotlar, foydalanuvchilar
- **Hisobotlar** — balans, kassa oqimi, partiya hisoboti, mahsulot/kassa sverkasi, hudud bo'yicha hisobotlar
- **Sozlamalar** — foydalanuvchi huquqlari, hujjat turlari bo'yicha ruxsatlar

Rollar: oddiy foydalanuvchi, kompaniya administratori (`is_admin`), tizim
administratori (`is_superadmin`, barcha kompaniyalarni ko'radi).

## Talablar

- Node.js 18+
- PostgreSQL (lokal ishlab chiqish va production bir xil versiyada bo'lishi
  tavsiya etiladi — versiyalar farqi `ROUND`/`EXTRACT` kabi funksiyalarda
  xatolarga olib kelishi mumkin)

## O'rnatish va ishga tushirish

```bash
npm install
cp .env.example .env
```

`.env` faylini to'ldiring — har bir qator yoniga izoh yozilgan (ayniqsa
`SESSION_SECRET` va `DATABASE_URL` **majburiy**):

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Bazani yaratib, sxemani yuklang:

```bash
createdb kassa
psql -d kassa -f schema.sql
```

Serverni ishga tushirish:

```bash
npm start            # http://localhost:3000 (yoki .env'dagi PORT)
```

Telegram bot (ixtiyoriy, `TELEGRAM_BOT_TOKEN` kerak):

```bash
npm run bot
```

## Testlar

Playwright to'plami **faqat lokal serverga** ulanadi (production'ga tasodifan
ulanib ma'lumotlarni o'zgartirmasligi uchun `playwright.config.js`da tekshiruv
bor). `.env`da `TEST_ADMIN_LOGIN`/`TEST_ADMIN_PASSWORD` to'ldirilgan bo'lishi
kerak.

```bash
npm test              # hammasi (API + E2E)
npm run test:api       # faqat API testlari
npm run test:e2e       # faqat brauzer E2E testlari
npm run test:report    # oxirgi hisobotni ochish
```

## Qo'shimcha skriptlar

- [scripts/renumber-invoice-numbers.js](scripts/renumber-invoice-numbers.js) —
  har bir hujjat turining faktura raqamini 1 dan qayta raqamlaydi
  (`--apply` bo'lmasa dry-run).

## Mobil ilova

[mobile/kassa_mobile/](mobile/kassa_mobile/) — Flutter ilovasi, backend'da
hech qanday o'zgarishsiz, veb bilan bir xil sessiya/cookie orqali ishlaydi.
O'rnatish va sozlash bo'yicha batafsil: [mobile/kassa_mobile/README.md](mobile/kassa_mobile/README.md).

## Production deploy

[deploy/](deploy/) papkasida Caddy/Nginx konfiguratsiyasi va
[deploy/HTTPS-SETUP.md](deploy/HTTPS-SETUP.md) — Oracle Cloud VM'da DuckDNS +
Caddy orqali bepul HTTPS sertifikat sozlash yo'riqnomasi.
