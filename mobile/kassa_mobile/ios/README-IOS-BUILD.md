# iOS uchun yig'ish qo'llanmasi

Ilova Flutter'da yozilgani uchun iOS'ni qo'llab-quvvatlaydi — kodni qayta yozish
kerak emas. Lekin iOS ilovasini **faqat macOS'da** yig'ish mumkin (Windows'da
iloji yo'q), va haqiqiy telefonga o'rnatish uchun Apple Developer Program
obunasi ($99/yil) shart.

Bu hujjat Windows'da oldindan tayyorlab qo'yilgan narsalarni va Mac'da
bajariladigan qadamlarni sanab beradi.

## Allaqachon tayyor

- `ios/` loyihasi joyida, Bundle ID: `com.kassapro.kassaMobile`
- Minimal iOS versiyasi: **13.0** (`IPHONEOS_DEPLOYMENT_TARGET`)
- **Tarmoq siyosati** `Runner/Info.plist` da sozlangan: oddiy HTTP taqiqlangan,
  istisno faqat `localhost`/`127.0.0.1`. Bu Android'dagi
  `android/app/src/main/res/xml/network_security_config.xml` bilan bir xil
  qoida — biri o'zgarsa, ikkinchisi ham o'zgarishi kerak.
- Barcha bog'liqliklar iOS'da ishlaydi: `dio`, `cookie_jar`,
  `dio_cookie_manager`, `path_provider`, `shared_preferences`, `intl`,
  `alice`/`alice_dio`.

## Mac'da birinchi yig'ish

```sh
flutter pub get
cd ios && pod install     # Podfile shu paytda avtomatik yaratiladi
cd .. && flutter build ipa
```

### DIQQAT: `permission_handler` va Podfile

`alice` (debug rejimidagi HTTP inspektori) o'zi bilan `permission_handler` ni
tortib keladi. Uning iOS versiyasi sukut bo'yicha **barcha** ruxsat turlarini
(kamera, mikrofon, kontaktlar, foto va h.k.) kompilyatsiya qiladi — ilova
ulardan foydalanmasa ham. Natijada App Store Connect'ga yuklashda "Info.plist
da ... usage description yo'q" degan ogohlantirish/rad javobi kelishi mumkin.

Yechim: `pod install` yaratgan `ios/Podfile` ning oxiridagi `post_install`
blokiga quyidagini qo'shing (ishlatilmaydigan ruxsatlar o'chiriladi):

```ruby
post_install do |installer|
  installer.pods_project.targets.each do |target|
    flutter_additional_ios_build_settings(target)
    target.build_configurations.each do |config|
      config.build_settings['GCC_PREPROCESSOR_DEFINITIONS'] ||= [
        '$(inherited)',
        'PERMISSION_EVENTS=0',
        'PERMISSION_REMINDERS=0',
        'PERMISSION_CONTACTS=0',
        'PERMISSION_CAMERA=0',
        'PERMISSION_MICROPHONE=0',
        'PERMISSION_SPEECH_RECOGNIZER=0',
        'PERMISSION_PHOTOS=0',
        'PERMISSION_LOCATION=0',
        'PERMISSION_NOTIFICATIONS=0',
        'PERMISSION_MEDIA_LIBRARY=0',
        'PERMISSION_SENSORS=0',
        'PERMISSION_BLUETOOTH=0',
        'PERMISSION_APP_TRACKING_TRANSPARENCY=0',
        'PERMISSION_CRITICAL_ALERTS=0',
        'PERMISSION_ASSISTANT=0',
      ]
    end
  end
end
```

Muqobil yo'l: `alice` ni butunlay olib tashlash (u faqat debug uchun kerak).

## Mac bo'lmasa

Bulutli yig'ish xizmatlari Mac'ni ijaraga bermasdan ham ishlaydi:

- **Codemagic** — Flutter uchun maxsus, bepul tarifi bor, TestFlight'ga
  to'g'ridan-to'g'ri yuklay oladi
- **GitHub Actions** (`macos-latest` runner) yoki **Bitrise**

Apple Developer obunasi ($99/yil) baribir kerak — sertifikat va profil o'sha
hisobdan olinadi.

## Tarqatish

| Usul | Kimga | Cheklov |
|---|---|---|
| **TestFlight** | Xodimlarga havola orqali | Ichki testerlar (100 tagacha) tekshiruvsiz; har build **90 kundan keyin ishlamay qoladi** |
| Ad Hoc | Ro'yxatga olingan telefonlarga | Yiliga 100 qurilma, har birining UDID'i kerak |
| App Store | Hammaga | To'liq tekshiruv; ichki korporativ ilova 4.2-qoida bo'yicha rad etilishi mumkin |

Kompaniya ichida ishlatish uchun eng amaliysi — **TestFlight**, lekin 90 kunlik
muddatni yodda tuting: har chorakda yangi build yuklab turish kerak.

## Hal qilinmagan

- **Ilova ikonkasi**: hozir ikkala platformada ham standart Flutter logotipi
  turibdi (`ios/Runner/Assets.xcassets/AppIcon.appiconset/` va
  `android/.../mipmap-*/ic_launcher.png`). O'z logotipingiz tayyor bo'lsa,
  ikkalasi uchun ham generatsiya qilish kerak.
- **Ilova nomi mos emas**: Android'da `kassa_mobile` (kichik harf, pastki
  chiziq bilan — telefonda shunday ko'rinadi), iOS'da esa `Kassa Mobile`.
  Ikkalasini bir xil qilish kerak.
