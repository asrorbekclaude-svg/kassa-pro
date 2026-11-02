# Kassa Pro — mobil ilova (Flutter)

Bu ilova mavjud `Kassa Pro` veb-serveriga (Express + PostgreSQL) to'g'ridan-to'g'ri
ulanadi — backendda hech qanday o'zgarish qilinmagan, xuddi brauzer login qilgandagi
kabi sessiya cookie orqali ishlaydi.

**Shu bosqichda tayyor:** Kirish (login), Dashboard (kassalar qoldig'i), Hujjatlar
(Kirim/Chiqim va Boshlang'ich qarz — qo'shish/tahrirlash/o'chirish), Ma'lumotlar
(13 bo'lim — qo'shish/tahrirlash/o'chirish), Hisobotlar, Sozlamalar.

## O'rnatish (Flutter tayyor bo'lgach)

Android Studio'da Flutter plagini o'rnatilgach (yoki alohida Flutter SDK
o'rnatilgach), terminalda:

```
cd "mobile/kassa_mobile"
flutter create --org com.kassapro .
flutter pub get
```

`flutter create .` mavjud `pubspec.yaml` va `lib/` papkasiga tegmaydi — u faqat
yetishmayotgan `android/`, `ios/` va boshqa platforma papkalarini qo'shadi.

## MUHIM: HTTP ruxsatini yoqish (Android)

Android 9 (API 28)dan boshlab shifrlanmagan (http://) so'rovlarni **standart
holatda bloklaydi**. Bizning server hozircha `https://` emas, oddiy `http://`
orqali ishlaydi, shuning uchun bu qadam o'tkazib yuborilsa — ilova serverga
umuman ulana olmaydi (har doim "ulanib bo'lmadi" xatosi chiqadi).

`flutter create` ishga tushgach:

1. `android-extras/network_security_config.xml` faylini
   `android/app/src/main/res/xml/network_security_config.xml` manziliga
   ko'chiring (`xml` papkasi bo'lmasa, yarating).
2. `android/app/src/main/AndroidManifest.xml` faylini oching, `<application ...>`
   tegiga quyidagi ikkita atributni qo'shing:

   ```xml
   <application
       android:usesCleartextTraffic="true"
       android:networkSecurityConfig="@xml/network_security_config"
       ...>
   ```

## Server manzilini sozlash

`lib/config.dart` faylida `apiBaseUrl` o'zgaruvchisi bor. Qayerda ishga
tushirishingizga qarab o'zgartiring:

| Qayerda ishlatyapsiz              | Manzil                     |
|------------------------------------|----------------------------|
| Android emulyator                  | `http://10.0.2.2:3000` (standart) |
| Haqiqiy telefon (bir xil Wi-Fi'da) | `http://<kompyuter-IP>:3000` |
| iOS simulyator                     | `http://localhost:3000`   |

Kompyuteringizning LAN IP manzilini bilish uchun: `ipconfig` (Windows) buyrug'ini
ishga tushiring va "IPv4 Address" qatorini qarang.

## Ishga tushirish

1. Asosiy loyihada serverni ishga tushiring (loyiha papkasida): `npm start`
2. Android emulyatorni oching (yoki telefonni ulang)
3. Shu papkada: `flutter run`

Demo login: `admin`, parol: `1234` (yoki Ma'lumotlar > Foydalanuvchilar orqali
yaratilgan boshqa hisob).
