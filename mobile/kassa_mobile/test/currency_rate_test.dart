import 'package:flutter_test/flutter_test.dart';
import 'package:kassa_mobile/models/models.dart';

/// Kurs qidirish/o'girish mantiqi web ilovadagi `convertWithRatesList` va
/// serverdagi `convertCurrencyAmount` bilan bir xil bo'lishi kerak - Mahsulot
/// kirimi va Partiya formalari kompaniya valyutasidagi narxni shu orqali
/// oldindan ko'rsatadi. Ikkala yo'nalish ham kerak: amaldagi baza kurslarni
/// "1 Dollar = 12 000 So'm" ko'rinishida yuritadi, hujjat esa "1 So'm = ?
/// Dollar" kursini so'raydi.
CurrencyRate _rate({
  required int currencyId,
  required int baseCurrencyId,
  required String date,
  required double rate,
}) {
  return CurrencyRate(
    id: 0,
    name: 'test',
    currencyId: currencyId,
    currencyName: '',
    baseCurrencyId: baseCurrencyId,
    baseCurrencyName: '',
    rateDate: DateTime.parse(date),
    rate: rate,
    isLocked: false,
  );
}

void main() {
  const usd = 1;
  const uzs = 2;
  const eur = 3;

  final rates = [
    _rate(currencyId: usd, baseCurrencyId: uzs, date: '2026-01-01', rate: 11000),
    _rate(currencyId: usd, baseCurrencyId: uzs, date: '2026-06-01', rate: 12000),
    // Kelajakdagi kurs - o'tmishdagi hujjatga ta'sir qilmasligi kerak.
    _rate(currencyId: usd, baseCurrencyId: uzs, date: '2026-12-01', rate: 13000),
  ];

  group('convertWithCurrencyRates', () {
    test('bir xil valyuta - summa o‘zgarmaydi', () {
      expect(convertWithCurrencyRates(rates, 500, usd, usd, DateTime(2026, 7)),
          500);
    });

    test('to‘g‘ridan-to‘g‘ri kurs', () {
      expect(convertWithCurrencyRates(rates, 2, usd, uzs, DateTime(2026, 7)),
          24000);
    });

    test('teskari kurs (1 So‘m = ? Dollar)', () {
      // 1 / 12 000 - Mahsulot kirimi formasi aynan shu yo'nalishni so'raydi.
      expect(convertWithCurrencyRates(rates, 12000, uzs, usd, DateTime(2026, 7)),
          closeTo(1, 1e-9));
    });

    test('hujjat sanasidan KEYINGI kurs olinmaydi', () {
      // 2026-07 dagi hujjat 06-01 dagi 12 000 ni oladi, 12-01 dagi 13 000 ni emas.
      expect(convertWithCurrencyRates(rates, 1, usd, uzs, DateTime(2026, 7)),
          12000);
      expect(convertWithCurrencyRates(rates, 1, usd, uzs, DateTime(2026, 3)),
          11000);
    });

    test('sanadan oldin umuman kurs bo‘lmasa null', () {
      expect(convertWithCurrencyRates(rates, 1, usd, uzs, DateTime(2025, 1)),
          isNull);
    });

    test('umuman bog‘lanmagan valyuta juftligi uchun null', () {
      expect(convertWithCurrencyRates(rates, 1, eur, uzs, DateTime(2026, 7)),
          isNull);
    });
  });
}
