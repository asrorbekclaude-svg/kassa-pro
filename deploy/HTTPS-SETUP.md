# Kassa Pro — HTTPS o'rnatish yo'riqnomasi

**Server:** Oracle Cloud VM, Ubuntu, `79.72.92.57`
**Hozirgi holat:** ilova `http://79.72.92.57:3000` da ochiq HTTP orqali ishlayapti — loginlar, parollar va sessiya cookie'lari tarmoqda ochiq uzatilmoqda.
**Maqsad:** `https://...` orqali shifrlangan ulanish.

---

## Qaysi variantni tanlash

| | 1-variant: DuckDNS (bepul) | 2-variant: IP sertifikati |
|---|---|---|
| Domen kerakmi | Bepul subdomen (2 daqiqa) | Kerak emas |
| Sertifikat muddati | **90 kun** | **6.7 kun** |
| Yangilash | 60-kuni, avtomatik | Har ~3 kunda, avtomatik |
| Yangilash ishlamay qolsa | 30 kun zaxira vaqt bor | **~3 kunda sayt o'ladi** |
| Sozlash | Caddy, 5 daqiqa | Nginx + Certbot, murakkabroq |
| Manzil | `kassapro.duckdns.org` | `79.72.92.57` |

**Tavsiya: 1-variant.** Moliyaviy tizim uchun 6 kunlik sertifikat juda tavakkalchi — yangilash bir marta ishlamasa, xodimlar ham, mobil ilova ham ishlay olmay qoladi. DuckDNS bepul va IP manzilingiz o'zgarsa ham ishlayveradi.

Keyinchalik haqiqiy domen (`kassa.sizningfirma.uz`, yiliga ~$10) olsangiz — Caddyfile'da bitta qatorni almashtirasiz, xolos.

---

## 0-qadam. Oracle Cloud'da 80 va 443 portlarini ochish

**Bu qadam eng ko'p unutiladigan joy.** Oracle Cloud'da portni ochish uchun **ikkita** joyda ruxsat berish kerak.

### a) Bulut konsolida (VCN Security List)

1. Oracle Cloud konsoliga kiring
2. **Networking → Virtual Cloud Networks →** o'z VCN'ingiz **→ Security Lists →** default security list
3. **Add Ingress Rules** bosing va ikkita qoida qo'shing:

| Source CIDR | IP Protocol | Destination Port |
|---|---|---|
| `0.0.0.0/0` | TCP | `80` |
| `0.0.0.0/0` | TCP | `443` |

### b) Serverning o'zida (iptables)

Oracle Cloud'ning Ubuntu obrazi qat'iy iptables qoidalari bilan keladi — ularni ham ochish kerak:

```bash
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
```

```bash
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
```

Qoidalar qayta ishga tushirilgandan keyin ham saqlanib qolishi uchun:

```bash
sudo netfilter-persistent save
```

> `netfilter-persistent` topilmasa: `sudo apt install -y iptables-persistent` (o'rnatishda "save current rules?" deganda **Yes**).

### c) 3000-portni tashqaridan YOPISH

Proxy ishga tushgandan keyin 3000-port tashqaridan ochiq qolmasligi kerak — aks holda HTTPS'ni chetlab o'tish mumkin. Agar bulut konsolida 3000-port uchun ingress qoidasi bo'lsa — **o'chiring**. (Ilovaning o'zi ham `HOST=127.0.0.1` bilan faqat ichkarida tinglaydigan qilinadi, pastga qarang.)

---

## 1-VARIANT: DuckDNS + Caddy (tavsiya etiladi)

### 1-qadam. Bepul subdomen olish

1. https://www.duckdns.org ga kiring
2. Google/GitHub hisobingiz bilan kiring (ro'yxatdan o'tish shart emas)
3. Xohlagan nom kiriting, masalan `kassapro` → **add domain**
4. **current ip** maydoniga `79.72.92.57` yozib, **update ip** bosing

Endi `kassapro.duckdns.org` sizning serveringizga ishora qiladi. Tekshirish (o'z kompyuteringizdan):

```bash
nslookup kassapro.duckdns.org
```

Javobda `79.72.92.57` chiqishi kerak. Chiqmasa — 2-3 daqiqa kutib qayta urinib ko'ring.

### 2-qadam. Caddy o'rnatish

Serverga SSH orqali ulaning va quyidagilarni ketma-ket bajaring:

```bash
sudo apt update && sudo apt install -y debian-keyring debian-archive-keyring apt-transport-https curl
```

```bash
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
```

```bash
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
```

```bash
sudo apt update && sudo apt install -y caddy
```

### 3-qadam. Caddyfile'ni joylashtirish

Loyihadagi [`deploy/Caddyfile`](Caddyfile) faylini serverga ko'chiring va `kassapro.duckdns.org` o'rniga o'z manzilingizni yozing:

```bash
sudo nano /etc/caddy/Caddyfile
```

Ichiga (1-variant blokini) joylashtiring, birinchi qatordagi domenni o'zingiznikiga almashtiring va saqlang (`Ctrl+O`, `Enter`, `Ctrl+X`).

Log papkasini yarating:

```bash
sudo mkdir -p /var/log/caddy && sudo chown caddy:caddy /var/log/caddy
```

Konfiguratsiyani tekshiring:

```bash
sudo caddy validate --config /etc/caddy/Caddyfile
```

### 4-qadam. Ilovani faqat ichki manzilda tinglashga o'tkazish

Ilova papkasidagi `.env` faylini tahrirlang:

```bash
nano /path/to/kassa/.env
```

Quyidagi qatorlarni qo'shing yoki o'zgartiring:

```
HOST=127.0.0.1
NODE_ENV=production
COOKIE_SECURE=true
TRUST_PROXY=1
```

> **Muhim tartib:** `COOKIE_SECURE=true` ni HTTPS ishlay boshlaganidan **keyin** yoqing. Agar HTTPS hali ishlamayotgan bo'lsa, brauzer cookie'ni saqlamaydi va tizimga umuman kirib bo'lmaydi.

### 5-qadam. Ishga tushirish

```bash
sudo systemctl restart caddy && sudo systemctl enable caddy
```

Ilovani qayta ishga tushiring (pm2 ishlatayotgan bo'lsangiz):

```bash
pm2 restart all
```

### 6-qadam. Tekshirish

```bash
curl -I https://kassapro.duckdns.org
```

Kutilgan natija: `HTTP/2 200` va `strict-transport-security` header'i.

Sertifikat holatini ko'rish:

```bash
sudo journalctl -u caddy --no-pager -n 50
```

3000-port tashqaridan **yopiq** ekanini tasdiqlang (o'z kompyuteringizdan):

```bash
curl -m 5 http://79.72.92.57:3000
```

Bu buyruq **ishlamasligi** kerak (timeout yoki connection refused). Ishlab ketsa — 0-qadamning (c) bandiga qayting.

---

## 2-VARIANT: domensiz, IP sertifikati (faqat zarurat bo'lsa)

> ⚠️ Sertifikat 6.7 kun amal qiladi. Yangilash `systemd` taymeri orqali avtomatlashtiriladi, lekin u ishlamay qolsa sayt ~3 kunda ishdan chiqadi. Monitoring qo'yish shart.

```bash
sudo apt update && sudo apt install -y nginx snapd
```

```bash
sudo snap install --classic certbot && sudo ln -sf /snap/bin/certbot /usr/bin/certbot
```

Certbot versiyasi **5.3 yoki undan yuqori** ekanini tekshiring (`--ip-address` shu versiyadan boshlab bor):

```bash
certbot --version
```

Sertifikat olish (80-port bo'sh bo'lishi kerak — `sudo systemctl stop nginx`):

```bash
sudo certbot certonly --standalone --ip-address 79.72.92.57 --preferred-profile shortlived --agree-tos --register-unsafely-without-email
```

> Aniq bayroqlar certbot versiyasiga qarab farq qilishi mumkin — `certbot --help all | grep -A2 ip-address` bilan tekshiring.

Nginx konfiguratsiyasi uchun [`deploy/nginx-ip.conf`](nginx-ip.conf) faylidan foydalaning.

Yangilashni tez-tez bajarish uchun (kuniga ikki marta):

```bash
sudo systemctl edit certbot.timer
```

Ichiga:

```
[Timer]
OnCalendar=
OnCalendar=*-*-* 00,12:00:00
```

---

## Tugagandan keyin: mobil ilova

`mobile/kassa_mobile/lib/config.dart` faylida manzilni yangilash kerak — buni loyihada men allaqachon tayyorlab qo'ydim, faqat o'z domeningizni yozing va ilovani qayta yig'ing:

```bash
flutter build apk --release
```

Xodimlarning telefonlaridagi eski ilovada saqlangan manzilni ham yangilash kerak bo'ladi (ilovaning kirish ekranidagi server manzili maydoni orqali).

---

## Muammo chiqsa

| Belgi | Sabab | Yechim |
|---|---|---|
| `curl` timeout | 80/443 yopiq | 0-qadam (a) va (b) |
| Caddy "failed to obtain certificate" | DNS hali tarqalmagan yoki 80-port yopiq | `nslookup` bilan tekshiring, 2-3 daqiqa kuting |
| Saytga kirsa ham login ishlamaydi | `COOKIE_SECURE=true`, lekin HTTPS ishlamayapti | Avval HTTPS'ni ishlatib oling |
| "502 Bad Gateway" | Node ishlamayapti yoki port noto'g'ri | `pm2 status`, `.env` dagi `PORT` va `HOST` |
| Mobil ilova ulanmaydi | Eski manzil saqlanib qolgan | Ilovada server manzilini yangilang |
