import 'package:flutter_test/flutter_test.dart';
import 'package:kassa_mobile/format.dart';

/// The expectations below are the output of the web app's `amountFormatter`
/// (public/app.js) for the same inputs - the two must not drift apart, since
/// the same figure is shown in the browser and on the phone.
void main() {
  group('AmountFormat mirrors the web amountFormatter', () {
    test('groups thousands with a space', () {
      expect(appAmountFormat.format(1273963), '1 273 963');
      expect(appAmountFormat.format(1000000), '1 000 000');
      expect(appAmountFormat.format(6210), '6 210');
      expect(appAmountFormat.format(0), '0');
    });

    test('rounds to 2 decimals instead of keeping 3', () {
      // The bug this replaced rendered these as "1 206,667" and "-89,554".
      expect(appAmountFormat.format(1206.667), '1 206.67');
      expect(appAmountFormat.format(-89.554), '-89.55');
      expect(appAmountFormat.format(1363.517), '1 363.52');
    });

    test('uses a dot as the decimal separator', () {
      expect(appAmountFormat.format(156.85), '156.85');
    });

    test('drops a zero fraction and a trailing zero', () {
      expect(appAmountFormat.format(156.0), '156');
      expect(appAmountFormat.format(156.80), '156.8');
      expect(appAmountFormat.format(156.10), '156.1');
    });

    test('keeps the sign outside the grouped digits', () {
      expect(appAmountFormat.format(-1000000), '-1 000 000');
      expect(appAmountFormat.format(-0.5), '-0.5');
    });

    test('rounds half away from zero, like Math.round on the absolute value',
        () {
      expect(appAmountFormat.format(0.005), '0.01');
      expect(appAmountFormat.format(-0.005), '-0.01');
    });

    test('falls back to toString for non-finite values', () {
      expect(appAmountFormat.format(double.nan), 'NaN');
      expect(appAmountFormat.format(double.infinity), 'Infinity');
    });
  });

  // Jami summalar KOMPANIYA valyutasida chiziladi. Ilgari mobil ilovada '$'
  // qotirib yozilgan edi - kompaniya So'mga o'tsa, so'mdagi summa dollar
  // belgisi bilan ko'rinib, raqamlarni butunlay noto'g'ri o'qitardi.
  // Kutilayotgan natijalar web ilovadagi baseCurrencyDisplay() bilan bir xil.
  group('formatBaseAmount kompaniya valyutasiga qarab chizadi', () {
    tearDown(() => appBaseCurrencyName = null);

    test('dollarga tanish prefiks', () {
      expect(formatBaseAmount(1234.56, 'Dollar (USD)'), '\$1 234.56');
      expect(formatBaseAmount(-1234.56, 'Dollar (USD)'), '-\$1 234.56');
    });

    test("so'mga suffiks", () {
      expect(formatBaseAmount(1234.56, "So'm (UZS)"), "1 234.56 so'm");
    });

    test('boshqa valyutaga uch harfli kod', () {
      expect(formatBaseAmount(1234.56, 'Yevro (EUR)'), '1 234.56 EUR');
    });

    test('kodsiz nomga nomning o‘zi', () {
      expect(formatBaseAmount(10, 'Rubl'), '10 Rubl');
    });

    test('valyuta belgilanmagan bo‘lsa dollarga qaytadi', () {
      // Serverdagi getBaseCurrency() ham aynan shunday qiladi.
      expect(formatBaseAmount(10, null), '\$10');
    });

    test('valyuta berilmasa joriy sessiyanikini oladi', () {
      appBaseCurrencyName = "So'm (UZS)";
      expect(formatBaseAmount(10), "10 so'm");
    });

    test('kurs topilmagan summa "Kurs yo‘q" bo‘lib qoladi', () {
      expect(formatBaseAmount(null, 'Dollar (USD)'), "Kurs yo'q");
    });
  });
}
