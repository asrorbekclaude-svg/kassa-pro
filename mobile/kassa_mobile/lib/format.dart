/// Number formatting shared by every screen.
///
/// This deliberately mirrors `amountFormatter` in the web app
/// (public/app.js) character for character, so the same figure reads
/// identically in the browser and on the phone:
///
///   * rounded to 2 decimals (money, not raw precision)
///   * thousands separated by a space   -> `1 206.67`
///   * decimal separator is a dot
///   * a zero fraction is dropped entirely -> `156` (not `156.00`)
///   * trailing zero in the fraction is dropped -> `156.8` (not `156.80`)
///
/// Do NOT go back to `NumberFormat.decimalPattern('uz')`: in the uz locale
/// the decimal separator is a comma and up to 3 fraction digits are kept, so
/// $1206.667 rendered as "1 206,667" and $156.85 as "156,85" - which reads
/// like a thousands-grouped integer that lost its last digit.
class AmountFormat {
  const AmountFormat();

  String format(num value) {
    final amount = value.toDouble();
    if (amount.isNaN || amount.isInfinite) return value.toString();

    final sign = amount < 0 ? '-' : '';
    // Work in hundredths so the rounding matches the web's
    // Math.round(x * 100) / 100 exactly - both round half away from zero
    // here, since the sign is stripped first.
    final hundredths = (amount.abs() * 100).round();
    final whole = _group((hundredths ~/ 100).toString());
    final fraction = hundredths % 100;

    if (fraction == 0) return '$sign$whole';
    if (fraction % 10 == 0) return '$sign$whole.${fraction ~/ 10}';
    return '$sign$whole.${fraction.toString().padLeft(2, '0')}';
  }

  String _group(String digits) {
    final buffer = StringBuffer();
    for (var i = 0; i < digits.length; i++) {
      if (i > 0 && (digits.length - i) % 3 == 0) buffer.write(' ');
      buffer.write(digits[i]);
    }
    return buffer.toString();
  }
}

const appAmountFormat = AmountFormat();

/// Jami summalar kompaniyaning asosiy valyutasida ko'rsatiladi (profil bilan
/// birga keladi: `UserAccount.baseCurrencyName`). Web ilovadagi
/// `baseCurrencyDisplay()` bilan bir xil: dollarga tanish `$1 234.56`
/// ko'rinishi, so'mga `1 234.56 so'm`, qolganlariga nomdagi uch harfli kod
/// (`1 234.56 EUR`); kod topilmasa valyuta nomining o'zi yoziladi.
///
/// Valyuta umuman berilmasa dollarga qaytadi - kompaniyasida asosiy valyuta
/// tanlanmagan eski hisoblarda server ham aynan shunday qiladi.
class BaseCurrencyDisplay {
  final String prefix;
  final String suffix;

  const BaseCurrencyDisplay(this.prefix, this.suffix);

  factory BaseCurrencyDisplay.of(String? baseCurrencyName) {
    final name = baseCurrencyName ?? '';
    final code = RegExp(r'\(([A-Z]{3})\)').firstMatch(name)?.group(1) ?? '';
    if (code == 'USD') return const BaseCurrencyDisplay('\$', '');
    if (code == 'UZS') return const BaseCurrencyDisplay('', " so'm");
    if (code.isNotEmpty) return BaseCurrencyDisplay('', ' $code');
    if (name.isNotEmpty) return BaseCurrencyDisplay('', ' $name');
    return const BaseCurrencyDisplay('\$', '');
  }
}

/// Joriy sessiyadagi kompaniyaning hisobot valyutasi. Web ilovadagi
/// `currentProfile.base_currency_id/_name` globaliga mos: sessiya ochilganda
/// (login / register / checkSession) bir marta o'rnatiladi, shuning uchun uni
/// har bir ekranga alohida uzatish shart emas. Chiqishda null'ga qaytariladi.
///
/// Null bo'lishi normal holat: kompaniyada asosiy valyuta tanlanmagan bo'lsa
/// server dollarga qaytadi va bu yer ham shunday qiladi.
String? appBaseCurrencyName;
int? appBaseCurrencyId;

/// `null` summa = shu valyuta uchun kurs kiritilmagan (web ilovadagi
/// `formatUsd(null)` kabi). [baseCurrencyName] berilmasa joriy sessiyaniki
/// ([appBaseCurrencyName]) olinadi.
String formatBaseAmount(double? amount, [String? baseCurrencyName]) {
  if (amount == null) return "Kurs yo'q";
  final display =
      BaseCurrencyDisplay.of(baseCurrencyName ?? appBaseCurrencyName);
  final sign = amount < 0 ? '-' : '';
  return '$sign${display.prefix}'
      '${appAmountFormat.format(amount.abs())}${display.suffix}';
}
