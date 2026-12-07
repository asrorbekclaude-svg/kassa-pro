// Sana maydonlari haqida: Postgres'dagi DATE ustunlari (transaction_date,
// rate_date) node-pg orqali mahalliy yarim tundagi Date bo'lib o'qiladi va
// JSON'ga UTC ko'rinishida yoziladi - masalan 2026-08-02 sanasi
// "2026-08-01T19:00:00.000Z" bo'lib keladi (UTC+5). DateTime.parse buni UTC
// holida qoldiradi, shuning uchun .day/.month yoki DateFormat UTC sanasini
// (bir kun oldingisini) ko'rsatadi. Shu sababli har bir sana .toLocal() bilan
// mahalliy vaqtga o'tkaziladi - bu bir xil daqiqani (instant) anglatadi,
// faqat ko'rsatiladigan sana to'g'rilanadi, taqqoslash mantig'i o'zgarmaydi.

/// Implemented by every lookup row that can be marked "Passiv" (NamedItem,
/// CashRegister, Product) - lets [passiveOptions] filter any of them the
/// same way without duplicating the filter per type.
abstract class PassivatableItem {
  int get id;
  bool get isPassive;
}

/// "Passiv" deb belgilangan yozuvlar YANGI tanlov ro'yxatida (dropdown)
/// ko'rinmasligi kerak - lekin hujjat ALLAQACHON o'sha qiymatga ishora
/// qilayotgan bo'lsa (masalan eski hujjatni tahrirlashda), shu qiymat
/// ro'yxatda qolaveradi, aks holda tanlov bo'sh ko'rinib qolardi. Mirrors the
/// web app's passiveOptions() in app.js.
List<T> passiveOptions<T extends PassivatableItem>(
    List<T> items, int? selectedId) {
  return items
      .where((item) => !item.isPassive || item.id == selectedId)
      .toList();
}

/// Simple id+name reference row, used for suppliers, customers, individuals,
/// expense types, cash register types and currencies. `parentId` is only
/// populated for rows that belong to a hierarchy (e.g. expense names).
class NamedItem implements PassivatableItem {
  @override
  final int id;
  final String name;
  final int? parentId;
  final String? parentName;

  /// Populated only for resources with an extra numeric field beyond
  /// name/parent (currently investors' share_percent).
  final double? sharePercent;

  /// Secondary "Yo'nalish" (direction) FK, present on branches, expense
  /// types, suppliers and customers alongside the primary parent above.
  final int? directionId;
  final String? directionName;

  /// Warehouses' required "Ombor turi" ('tovar' | 'partiya') value field.
  final String? warehouseType;

  /// Populated only when this row came from `/api/my/cash-registers` - the
  /// register's currency, needed to auto-compute the Kurs/Summa fields on
  /// the transaction form when a counterparty's debt currency differs.
  final int? currencyId;

  /// Linked Tg Account rows - only populated for suppliers/customers/
  /// individuals/investors (see registerLookupResource's tgAccountSelect in
  /// server.js). Empty for every other lookup resource.
  final List<TgAccount> tgAccounts;

  /// "Passiv" - only meaningful for suppliers, customers, individuals,
  /// investors, expense-names and fixed-assets (see registerLookupResource's
  /// `passive` option in server.js / RESOURCE_CONFIG's `passive` flag in
  /// app.js). Absent (defaults to false) on every other lookup resource.
  @override
  final bool isPassive;

  NamedItem(
      {required this.id,
      required this.name,
      this.parentId,
      this.parentName,
      this.sharePercent,
      this.directionId,
      this.directionName,
      this.warehouseType,
      this.currencyId,
      this.tgAccounts = const [],
      this.isPassive = false});

  factory NamedItem.fromJson(Map<String, dynamic> json) {
    return NamedItem(
      id: json['id'] as int,
      name: json['name'] as String,
      parentId: json['parent_id'] as int?,
      parentName: json['parent_name'] as String?,
      sharePercent: json['share_percent'] == null
          ? null
          : double.parse(json['share_percent'].toString()),
      directionId: json['direction_id'] as int?,
      directionName: json['direction_id_name'] as String?,
      warehouseType: json['warehouse_type'] as String?,
      currencyId: json['currency_id'] as int?,
      tgAccounts: ((json['tg_accounts'] as List?) ?? [])
          .map((row) => TgAccount.fromLinkerJson(row as Map<String, dynamic>))
          .toList(),
      isPassive: json['is_passive'] as bool? ?? false,
    );
  }
}

/// Narrows [items] to the ones tagged with [directionId] - mirrors the web
/// app's `filterByDirection` (public/app.js) used on Xarajat/expense-type,
/// Ta'minotchi/Mijoz pickers so the same branch-scoped narrowing applies on
/// mobile. Falls back to the full unfiltered list whenever [directionId] is
/// null or nothing matches (e.g. directions haven't been assigned yet), so
/// the picker is never left empty.
List<NamedItem> filterByDirection(List<NamedItem> items, int? directionId) {
  if (directionId == null) return items;
  final matched = items.where((i) => i.directionId == directionId).toList();
  return matched.isNotEmpty ? matched : items;
}

/// Ma'lumotlar > Tg Account - a phone number registered via the Telegram
/// bot's /start flow (bot-created only - the app can only edit/delete/link
/// it, never create one). Also embedded, as a partial row (just
/// id/telegramChatId/phoneNumber/isActive - see [TgAccount.fromLinkerJson]),
/// inside suppliers/customers/individuals/investors' `tg_accounts` field for
/// the linker widget on those forms.
class TgAccount {
  final int id;
  final int telegramChatId;
  final String? telegramUsername;
  final String? telegramFirstName;
  final String? telegramLastName;
  final String phoneNumber;
  final DateTime? createdAt;
  final String? counterpartyType;
  final int? counterpartyId;
  final String? counterpartyName;
  final bool isActive;

  TgAccount({
    required this.id,
    required this.telegramChatId,
    this.telegramUsername,
    this.telegramFirstName,
    this.telegramLastName,
    required this.phoneNumber,
    this.createdAt,
    this.counterpartyType,
    this.counterpartyId,
    this.counterpartyName,
    this.isActive = true,
  });

  factory TgAccount.fromJson(Map<String, dynamic> json) {
    return TgAccount(
      id: json['id'] as int,
      // Postgres BIGINT: node-pg serializes it as a *string* on a plain
      // column select (to avoid JS precision loss), but as a JSON number
      // when it comes through json_build_object (see [fromLinkerJson]) -
      // parsing from the string form handles both.
      telegramChatId: int.parse(json['telegram_chat_id'].toString()),
      telegramUsername: json['telegram_username'] as String?,
      telegramFirstName: json['telegram_first_name'] as String?,
      telegramLastName: json['telegram_last_name'] as String?,
      phoneNumber: json['phone_number'] as String? ?? '',
      createdAt: json['created_at'] == null
          ? null
          : DateTime.parse(json['created_at'] as String).toLocal(),
      counterpartyType: json['counterparty_type'] as String?,
      counterpartyId: json['counterparty_id'] as int?,
      counterpartyName: json['counterparty_name'] as String?,
      isActive: json['is_active'] as bool? ?? true,
    );
  }

  factory TgAccount.fromLinkerJson(Map<String, dynamic> json) {
    return TgAccount(
      id: json['id'] as int,
      telegramChatId: int.parse(json['telegram_chat_id'].toString()),
      phoneNumber: json['phone_number'] as String? ?? '',
      isActive: json['is_active'] as bool? ?? true,
    );
  }

  /// Mirrors the web app's renderResourceRow title logic: full name, else
  /// @username, else the phone number.
  String get displayLabel {
    final fullName = [telegramFirstName, telegramLastName]
        .where((p) => p != null && p.isNotEmpty)
        .join(' ');
    if (fullName.isNotEmpty) return fullName;
    if (telegramUsername != null && telegramUsername!.isNotEmpty) {
      return '@$telegramUsername';
    }
    return phoneNumber;
  }
}

class CashRegister implements PassivatableItem {
  @override
  final int id;
  final String name;
  final int currencyId;
  final String currencyName;
  final int cashRegisterTypeId;
  final String typeName;
  final double openingBalance;
  final double currentBalance;
  @override
  final bool isPassive;

  CashRegister({
    required this.id,
    required this.name,
    required this.currencyId,
    required this.currencyName,
    required this.cashRegisterTypeId,
    required this.typeName,
    required this.openingBalance,
    required this.currentBalance,
    this.isPassive = false,
  });

  factory CashRegister.fromJson(Map<String, dynamic> json) {
    return CashRegister(
      id: json['id'] as int,
      name: json['name'] as String,
      currencyId: json['currency_id'] as int,
      currencyName: json['currency_name'] as String? ?? '',
      cashRegisterTypeId: json['cash_register_type_id'] as int,
      typeName: json['type_name'] as String? ?? '',
      openingBalance: double.parse(json['opening_balance'].toString()),
      currentBalance: double.parse(
          (json['current_balance'] ?? json['opening_balance']).toString()),
      isPassive: json['is_passive'] as bool? ?? false,
    );
  }
}

/// Bitta kassadagi pulning bitta Hududga to'g'ri keladigan qismi
/// (`/api/reports/cash-by-region`). Kassa registrining o'zi kompaniya
/// darajasida yaratiladi va hech qanday Hududga biriktirilmagan - pul qaysi
/// hududda ekani hujjatlardan (Kirim/Chiqim va Boshlang'ich qoldiq) kelib
/// chiqadi, shuning uchun bitta kassa bir nechta hududda bir nechta qatorga
/// bo'linishi mumkin.
///
/// [regionId] null bo'lishi mumkin: registrning o'z boshlang'ich qoldig'i va
/// hududi ko'rsatilmagan hujjatlar shunday keladi. Bu qatorlar ATAYLAB
/// tashlab yuborilmaydi - aks holda hududlar yig'indisi umumiy "Jami" bilan
/// mos kelmay qolardi.
class CashByRegion {
  final int? companyId;
  final String? companyName;
  final int? branchId;
  final String? branchName;
  final int? regionId;
  final String? regionName;
  final int cashRegisterId;
  final String cashRegisterName;
  final int currencyId;
  final String currencyName;
  final double balance;

  CashByRegion({
    this.companyId,
    this.companyName,
    this.branchId,
    this.branchName,
    this.regionId,
    this.regionName,
    required this.cashRegisterId,
    required this.cashRegisterName,
    required this.currencyId,
    required this.currencyName,
    required this.balance,
  });

  factory CashByRegion.fromJson(Map<String, dynamic> json) {
    return CashByRegion(
      companyId: json['company_id'] as int?,
      companyName: json['company_name'] as String?,
      branchId: json['branch_id'] as int?,
      branchName: json['branch_name'] as String?,
      regionId: json['region_id'] as int?,
      regionName: json['region_name'] as String?,
      cashRegisterId: json['cash_register_id'] as int,
      cashRegisterName: json['cash_register_name'] as String? ?? '',
      currencyId: json['currency_id'] as int,
      currencyName: json['currency_name'] as String? ?? '',
      balance: double.parse(json['balance'].toString()),
    );
  }
}

/// Ma'lumotlar > Valyuta > Kurs row (registerLookupResource-style but with
/// its own dedicated fields/form - mirrors app.js's isCurrencyRate config).
/// `currencyId`/`currencyName` is always the company's own (locked) base
/// currency; `baseCurrencyId`/`baseCurrencyName` is the other side of the
/// pair the rate was entered for. `rate` = how many `baseCurrencyName` per 1
/// `currencyName` (matches the server's "1 currency = rate base_currency").
class CurrencyRate {
  final int id;
  final String name;
  final int currencyId;
  final String currencyName;
  final int baseCurrencyId;
  final String baseCurrencyName;
  final DateTime rateDate;
  final double rate;
  final bool isLocked;

  CurrencyRate({
    required this.id,
    required this.name,
    required this.currencyId,
    required this.currencyName,
    required this.baseCurrencyId,
    required this.baseCurrencyName,
    required this.rateDate,
    required this.rate,
    required this.isLocked,
  });

  factory CurrencyRate.fromJson(Map<String, dynamic> json) {
    return CurrencyRate(
      id: json['id'] as int,
      name: json['name'] as String? ?? '',
      currencyId: json['currency_id'] as int,
      currencyName: json['currency_name'] as String? ?? '',
      baseCurrencyId: json['base_currency_id'] as int,
      baseCurrencyName: json['base_currency_name'] as String? ?? '',
      rateDate: DateTime.parse(json['rate_date'].toString()).toLocal(),
      rate: double.parse(json['rate'].toString()),
      isLocked: json['is_locked'] == true,
    );
  }
}

/// [date] sanasidagi (yoki undan oldingi eng yaqin) "1 [currencyId] =
/// rate [baseCurrencyId]" kursi - server.js'dagi convertCurrencyAmount
/// tanlovi bilan bir xil. Kelajakdagi kurslar hisobga olinmaydi: hujjat o'z
/// sanasidagi kurs bilan yozilishi kerak.
double? lookupCurrencyRate(List<CurrencyRate> rates, int currencyId,
    int baseCurrencyId, DateTime date) {
  CurrencyRate? best;
  for (final rate in rates) {
    if (rate.currencyId != currencyId || rate.baseCurrencyId != baseCurrencyId) {
      continue;
    }
    if (rate.rateDate.isAfter(date)) continue;
    if (best == null || rate.rateDate.isAfter(best.rateDate)) best = rate;
  }
  return best?.rate;
}

/// [amount]ni [fromCurrencyId]dan [toCurrencyId]ga o'giradi: avval to'g'ridan-
/// to'g'ri kurs, topilmasa teskarisi (kurslar amalda "1 Dollar = 12 000 So'm"
/// ko'rinishida yuritilgani uchun ikkala yo'nalish ham kerak) - web ilovadagi
/// convertWithRatesList va serverdagi convertCurrencyAmount bilan bir xil.
/// Kurs topilmasa null.
double? convertWithCurrencyRates(List<CurrencyRate> rates, double amount,
    int fromCurrencyId, int toCurrencyId, DateTime date) {
  if (fromCurrencyId == toCurrencyId) return amount;
  final direct = lookupCurrencyRate(rates, fromCurrencyId, toCurrencyId, date);
  if (direct != null) return amount * direct;
  final inverse = lookupCurrencyRate(rates, toCurrencyId, fromCurrencyId, date);
  if (inverse != null) return amount / inverse;
  return null;
}

/// A cash register assigned to a user (see [UserAccount.cashRegisters]).
class CashRegisterRef {
  final int id;
  final String name;
  final bool isPassive;

  CashRegisterRef({required this.id, required this.name, this.isPassive = false});

  factory CashRegisterRef.fromJson(Map<String, dynamic> json) {
    return CashRegisterRef(
      id: json['id'] as int,
      name: json['name'] as String,
      isPassive: json['is_passive'] as bool? ?? false,
    );
  }
}

/// Multi account: shu sessiyada kirilgan akkauntlardan biri (`GET /api/accounts`).
class SessionAccount {
  final int id;
  final String login;
  final String displayName;
  final String? companyName;
  final String? branchName;
  final String? regionName;
  final bool current;

  SessionAccount({
    required this.id,
    required this.login,
    required this.displayName,
    this.companyName,
    this.branchName,
    this.regionName,
    required this.current,
  });

  factory SessionAccount.fromJson(Map<String, dynamic> json) => SessionAccount(
        id: json['id'] as int,
        login: json['login'] as String? ?? '',
        displayName: json['display_name'] as String? ?? '',
        companyName: json['company_name'] as String?,
        branchName: json['branch_name'] as String?,
        regionName: json['region_name'] as String?,
        current: json['current'] == true,
      );

  /// "Filial · Hudud" (bo'lmasa kompaniya, bo'lmasa login).
  String get scopeLabel {
    final parts = [branchName, regionName]
        .whereType<String>()
        .where((p) => p.isNotEmpty)
        .toList();
    if (parts.isNotEmpty) return parts.join(' · ');
    return companyName ?? '@$login';
  }
}

/// A login account (Ma'lumotlar > Foydalanuvchilar). Organizational fields
/// (company/branch/region/warehouse) are each a single optional value, and
/// [cashRegisters] lists which registers this user may transact on - an empty
/// list means unrestricted (see the web app's user_cash_registers logic).
class UserAccount {
  final int id;
  final String login;
  final String displayName;
  final int? companyId;
  final String? companyName;
  final int? branchId;
  final String? branchName;
  final int? regionId;
  final String? regionName;
  final int? warehouseId;
  final String? warehouseName;

  /// Kompaniyaning hisobot valyutasi (`companies.base_currency_id`) - barcha
  /// jami summalar shu valyutada ko'rsatiladi. Eski kompaniyalarda
  /// tanlanmagan bo'lishi mumkin, u holda server dollarga qaytadi va bu ikki
  /// maydon null bo'lib keladi (`baseCurrencyDisplay` ham dollarga qaytaradi).
  final int? baseCurrencyId;
  final String? baseCurrencyName;

  final List<CashRegisterRef> cashRegisters;
  final bool isAdmin;

  /// Administrator - barcha kompaniyalarning ma'lumotini ko'radigan eng
  /// yuqori huquq (Admin esa faqat o'z kompaniyasi ichida). Uni faqat
  /// Administratorning o'zi bera oladi, shuning uchun forma bu maydonni
  /// boshqalarga umuman ko'rsatmaydi va payload'ga qo'shmaydi.
  final bool isSuperadmin;
  final bool canCreateDocuments;
  final bool canEditDocuments;
  final bool canDeleteDocuments;

  UserAccount({
    required this.id,
    required this.login,
    required this.displayName,
    this.companyId,
    this.companyName,
    this.branchId,
    this.branchName,
    this.regionId,
    this.regionName,
    this.warehouseId,
    this.warehouseName,
    this.baseCurrencyId,
    this.baseCurrencyName,
    required this.cashRegisters,
    this.isAdmin = false,
    this.isSuperadmin = false,
    this.canCreateDocuments = false,
    this.canEditDocuments = false,
    this.canDeleteDocuments = false,
  });

  factory UserAccount.fromJson(Map<String, dynamic> json) {
    return UserAccount(
      id: json['id'] as int,
      login: json['login'] as String,
      displayName: json['display_name'] as String,
      companyId: json['company_id'] as int?,
      companyName: json['company_name'] as String?,
      branchId: json['branch_id'] as int?,
      branchName: json['branch_name'] as String?,
      regionId: json['region_id'] as int?,
      regionName: json['region_name'] as String?,
      warehouseId: json['warehouse_id'] as int?,
      warehouseName: json['warehouse_name'] as String?,
      baseCurrencyId: json['base_currency_id'] as int?,
      baseCurrencyName: json['base_currency_name'] as String?,
      cashRegisters: ((json['cash_registers'] as List?) ?? [])
          .map((row) => CashRegisterRef.fromJson(row as Map<String, dynamic>))
          .toList(),
      isAdmin: json['is_admin'] as bool? ?? false,
      isSuperadmin: json['is_superadmin'] as bool? ?? false,
      canCreateDocuments: json['can_create_documents'] as bool? ?? false,
      canEditDocuments: json['can_edit_documents'] as bool? ?? false,
      canDeleteDocuments: json['can_delete_documents'] as bool? ?? false,
    );
  }
}

/// Opening debt for a counterparty in a given currency (Hujjatlar >
/// Boshlang'ich holat > Kontragent qarzi). [direction] is 'they_owe_us' or
/// 'we_owe_them' since either side could owe the other.
class CounterpartyDebt {
  final int id;
  final String counterpartyType;
  final int counterpartyId;
  final String? counterpartyName;
  final int currencyId;
  final String currencyName;
  final String direction;
  final double amount;
  final String? note;
  final int? regionId;
  final String? regionName;
  final int? invoiceNumber;
  final DateTime transactionDate;

  CounterpartyDebt({
    required this.id,
    required this.counterpartyType,
    required this.counterpartyId,
    this.counterpartyName,
    required this.currencyId,
    required this.currencyName,
    required this.direction,
    required this.amount,
    this.note,
    this.regionId,
    this.regionName,
    this.invoiceNumber,
    required this.transactionDate,
  });

  bool get theyOweUs => direction == 'they_owe_us';

  factory CounterpartyDebt.fromJson(Map<String, dynamic> json) {
    return CounterpartyDebt(
      id: json['id'] as int,
      counterpartyType: json['counterparty_type'] as String,
      counterpartyId: json['counterparty_id'] as int,
      counterpartyName: json['counterparty_name'] as String?,
      currencyId: json['currency_id'] as int,
      currencyName: json['currency_name'] as String? ?? '',
      direction: json['direction'] as String,
      amount: double.parse(json['amount'].toString()),
      note: json['note'] as String?,
      regionId: json['region_id'] as int?,
      regionName: json['region_name'] as String?,
      invoiceNumber: json['invoice_number'] as int?,
      transactionDate:
          DateTime.parse(json['transaction_date'] as String).toLocal(),
    );
  }
}

/// Boshlang'ich qoldiq (opening cash balance): how much of a Kassa's starting
/// balance came from a given Hudud (Hujjatlar > Boshlang'ich holat > Kassa
/// qoldig'i). Mirrors the web app's cash_opening_balances table.
class CashOpeningBalance {
  final int id;
  final int cashRegisterId;
  final String cashRegisterName;
  final String currencyName;
  final int regionId;
  final String regionName;
  final double amount;
  final String? note;
  final int? invoiceNumber;
  final DateTime transactionDate;

  CashOpeningBalance({
    required this.id,
    required this.cashRegisterId,
    required this.cashRegisterName,
    required this.currencyName,
    required this.regionId,
    required this.regionName,
    required this.amount,
    this.note,
    this.invoiceNumber,
    required this.transactionDate,
  });

  factory CashOpeningBalance.fromJson(Map<String, dynamic> json) {
    return CashOpeningBalance(
      id: json['id'] as int,
      cashRegisterId: json['cash_register_id'] as int,
      cashRegisterName: json['cash_register_name'] as String? ?? '',
      currencyName: json['currency_name'] as String? ?? '',
      regionId: json['region_id'] as int,
      regionName: json['region_name'] as String? ?? '',
      amount: double.parse(json['amount'].toString()),
      note: json['note'] as String?,
      invoiceNumber: json['invoice_number'] as int?,
      transactionDate:
          DateTime.parse(json['transaction_date'] as String).toLocal(),
    );
  }
}

/// Hisobotlar > Hudud bo'yicha kassa oqimi: one row per region+currency,
/// summing every Boshlang'ich qoldiq/Kirim/Chiqim document tagged with that
/// region (mirrors GET /api/reports/region-cashflow).
class RegionCashflow {
  final int regionId;
  final String regionName;
  final int currencyId;
  final String currencyName;
  final double openingTotal;
  final double kirimTotal;
  final double chiqimTotal;

  RegionCashflow({
    required this.regionId,
    required this.regionName,
    required this.currencyId,
    required this.currencyName,
    required this.openingTotal,
    required this.kirimTotal,
    required this.chiqimTotal,
  });

  double get balance => openingTotal + kirimTotal - chiqimTotal;

  factory RegionCashflow.fromJson(Map<String, dynamic> json) {
    return RegionCashflow(
      regionId: json['region_id'] as int,
      regionName: json['region_name'] as String,
      currencyId: json['currency_id'] as int,
      currencyName: json['currency_name'] as String,
      openingTotal: double.parse(json['opening_total'].toString()),
      kirimTotal: double.parse(json['kirim_total'].toString()),
      chiqimTotal: double.parse(json['chiqim_total'].toString()),
    );
  }
}

/// Hisobotlar > Kassa oqimi (vaqt bo'yicha): one row per period (kun/oy) +
/// valyuta, mirrors GET /api/reports/cash-flow-timeline. Unlike
/// [RegionCashflow] this has no opening balance - it's a period flow (how
/// much moved in/out during that period), not a running balance snapshot.
class CashFlowPoint {
  final DateTime period;
  final int currencyId;
  final String currencyName;
  final double kirimTotal;
  final double chiqimTotal;
  final double netTotal;

  CashFlowPoint({
    required this.period,
    required this.currencyId,
    required this.currencyName,
    required this.kirimTotal,
    required this.chiqimTotal,
    required this.netTotal,
  });

  factory CashFlowPoint.fromJson(Map<String, dynamic> json) {
    return CashFlowPoint(
      // The server sends a UTC-midnight timestamp for what is really just a
      // calendar date; DateTime.parse keeps it UTC (so .day/.month would
      // read the UTC date, not the device's), so it's converted to local
      // right away - matching the web app's plain `new Date(period)`, whose
      // local getters do this implicitly.
      period: DateTime.parse(json['period'] as String).toLocal(),
      currencyId: json['currencyId'] as int,
      currencyName: json['currencyName'] as String,
      kirimTotal: double.parse(json['kirimTotal'].toString()),
      chiqimTotal: double.parse(json['chiqimTotal'].toString()),
      netTotal: double.parse(json['netTotal'].toString()),
    );
  }
}

/// One row in a product/cash ledger ("sverkasi") - a single document that
/// moved the running balance, in date order. Mirrors GET
/// /api/reports/product-ledger and /api/reports/cash-ledger rows, which
/// share the same shape (doc_type/doc_id/invoice_number/counterparty_name +
/// a kirim/chiqim pair) just under different qty/amt key names - [kirim]/
/// [chiqim] here always mean "in this ledger's own unit" (quantity for the
/// product ledger, money for the cash ledger).
class LedgerRow {
  final String docType;
  final int docId;
  final int? invoiceNumber;
  final String? counterpartyName;
  final double kirim;
  final double chiqim;

  /// 2026-10-21: server used to pre-format this as 'DD.MM.YYYY' (to_char)
  /// and return it under the SAME name the SQL also used for its ORDER BY -
  /// which made the sort compare that STRING lexicographically instead of
  /// the real date (so e.g. 25.01 sorted after 03.12). Now a real DateTime
  /// like every other report row, parsed from the server's raw date string.
  final DateTime transactionDate;

  LedgerRow({
    required this.docType,
    required this.docId,
    this.invoiceNumber,
    this.counterpartyName,
    required this.kirim,
    required this.chiqim,
    required this.transactionDate,
  });

  factory LedgerRow.fromProductJson(Map<String, dynamic> json) {
    return LedgerRow(
      docType: json['doc_type'] as String,
      docId: json['doc_id'] as int,
      invoiceNumber: json['invoice_number'] as int?,
      counterpartyName: json['counterparty_name'] as String?,
      kirim: double.parse((json['kirim_qty'] ?? 0).toString()),
      chiqim: double.parse((json['chiqim_qty'] ?? 0).toString()),
      transactionDate:
          DateTime.parse(json['transaction_date'] as String).toLocal(),
    );
  }

  factory LedgerRow.fromCashJson(Map<String, dynamic> json) {
    return LedgerRow(
      docType: json['doc_type'] as String,
      docId: json['doc_id'] as int,
      invoiceNumber: json['invoice_number'] as int?,
      counterpartyName: json['counterparty_name'] as String?,
      kirim: double.parse((json['kirim_amt'] ?? 0).toString()),
      chiqim: double.parse((json['chiqim_amt'] ?? 0).toString()),
      transactionDate:
          DateTime.parse(json['transaction_date'] as String).toLocal(),
    );
  }
}

/// Hisobotlar > Mahsulot sverkasi: full response for GET
/// /api/reports/product-ledger - opening/closing running balance (in the
/// product's own unit) plus the period's rows, bank-statement style.
class ProductLedgerReport {
  final double openingBalance;
  final List<LedgerRow> rows;
  final double totalKirim;
  final double totalChiqim;
  final double closingBalance;

  ProductLedgerReport({
    required this.openingBalance,
    required this.rows,
    required this.totalKirim,
    required this.totalChiqim,
    required this.closingBalance,
  });

  factory ProductLedgerReport.fromJson(Map<String, dynamic> json) {
    return ProductLedgerReport(
      openingBalance: double.parse((json['openingBalance'] ?? 0).toString()),
      rows: ((json['rows'] as List?) ?? [])
          .map((row) => LedgerRow.fromProductJson(row as Map<String, dynamic>))
          .toList(),
      totalKirim: double.parse((json['totalKirim'] ?? 0).toString()),
      totalChiqim: double.parse((json['totalChiqim'] ?? 0).toString()),
      closingBalance: double.parse((json['closingBalance'] ?? 0).toString()),
    );
  }
}

/// Hisobotlar > Kassa sverkasi: full response for GET
/// /api/reports/cash-ledger - same shape as [ProductLedgerReport] plus the
/// Kassa's own name/currency (the server looks these up since the caller
/// only sends a cashRegisterId).
class CashLedgerReport {
  final String cashRegisterName;
  final String currencyName;
  final double openingBalance;
  final List<LedgerRow> rows;
  final double totalKirim;
  final double totalChiqim;
  final double closingBalance;

  CashLedgerReport({
    required this.cashRegisterName,
    required this.currencyName,
    required this.openingBalance,
    required this.rows,
    required this.totalKirim,
    required this.totalChiqim,
    required this.closingBalance,
  });

  factory CashLedgerReport.fromJson(Map<String, dynamic> json) {
    return CashLedgerReport(
      cashRegisterName: json['cashRegisterName'] as String? ?? '',
      currencyName: json['currencyName'] as String? ?? '',
      openingBalance: double.parse((json['openingBalance'] ?? 0).toString()),
      rows: ((json['rows'] as List?) ?? [])
          .map((row) => LedgerRow.fromCashJson(row as Map<String, dynamic>))
          .toList(),
      totalKirim: double.parse((json['totalKirim'] ?? 0).toString()),
      totalChiqim: double.parse((json['totalChiqim'] ?? 0).toString()),
      closingBalance: double.parse((json['closingBalance'] ?? 0).toString()),
    );
  }
}

/// Hisobotlar > Hudud bo'yicha haqdorlik/qarzdorlik: one row per
/// region+currency, splitting every counterparty's current balance in that
/// region into what they owe us vs. what we owe them (mirrors GET
/// /api/reports/region-balances).
class RegionBalance {
  final int regionId;
  final String regionName;
  final int currencyId;
  final String currencyName;
  final double receivable;
  final double payable;

  RegionBalance({
    required this.regionId,
    required this.regionName,
    required this.currencyId,
    required this.currencyName,
    required this.receivable,
    required this.payable,
  });

  factory RegionBalance.fromJson(Map<String, dynamic> json) {
    return RegionBalance(
      regionId: json['region_id'] as int,
      regionName: json['region_name'] as String,
      currencyId: json['currency_id'] as int,
      currencyName: json['currency_name'] as String,
      receivable: double.parse(json['receivable'].toString()),
      payable: double.parse(json['payable'].toString()),
    );
  }
}

/// Hisobotlar > Hudud bo'yicha kassa sverkasi: the same shape as
/// [RegionCashflow] but broken down per Kassa within each region, since one
/// register can appear in more than one region (mirrors GET
/// /api/reports/region-kassa-reconciliation).
class RegionKassaReconciliation {
  final int regionId;
  final String regionName;
  final int cashRegisterId;
  final String cashRegisterName;
  final int currencyId;
  final String currencyName;
  final double openingTotal;
  final double kirimTotal;
  final double chiqimTotal;

  RegionKassaReconciliation({
    required this.regionId,
    required this.regionName,
    required this.cashRegisterId,
    required this.cashRegisterName,
    required this.currencyId,
    required this.currencyName,
    required this.openingTotal,
    required this.kirimTotal,
    required this.chiqimTotal,
  });

  double get balance => openingTotal + kirimTotal - chiqimTotal;

  factory RegionKassaReconciliation.fromJson(Map<String, dynamic> json) {
    return RegionKassaReconciliation(
      regionId: json['region_id'] as int,
      regionName: json['region_name'] as String,
      cashRegisterId: json['cash_register_id'] as int,
      cashRegisterName: json['cash_register_name'] as String,
      currencyId: json['currency_id'] as int,
      currencyName: json['currency_name'] as String,
      openingTotal: double.parse(json['opening_total'].toString()),
      kirimTotal: double.parse(json['kirim_total'].toString()),
      chiqimTotal: double.parse(json['chiqim_total'].toString()),
    );
  }
}

/// Hisobotlar > Balans: one row per currency, the raw Kassa/Ombor/Debitorlik/
/// Kreditorlik totals for the whole (optionally filtered) org - mirrors the
/// `rows` array of GET /api/reports/financial-balance.
class FinancialBalanceRow {
  final int currencyId;
  final String currencyName;
  final double cash;
  final double stock;
  final double receivable;
  final double payable;

  FinancialBalanceRow({
    required this.currencyId,
    required this.currencyName,
    required this.cash,
    required this.stock,
    required this.receivable,
    required this.payable,
  });

  factory FinancialBalanceRow.fromJson(Map<String, dynamic> json) {
    return FinancialBalanceRow(
      currencyId: json['currency_id'] as int,
      currencyName: json['currency_name'] as String? ?? '',
      cash: double.parse(json['cash'].toString()),
      stock: double.parse((json['stock'] ?? 0).toString()),
      receivable: double.parse(json['receivable'].toString()),
      payable: double.parse(json['payable'].toString()),
    );
  }
}

/// Balans > Debitorlik/Kreditorlik detail: one row per kontragent+valyuta
/// with a signed balance (positive = they owe us, negative = we owe them) -
/// mirrors the `counterpartyRows` array of GET /api/reports/financial-balance.
class FinancialBalanceCounterpartyRow {
  final String counterpartyType;
  final String counterpartyName;
  final int currencyId;
  final String currencyName;
  final double balance;

  FinancialBalanceCounterpartyRow({
    required this.counterpartyType,
    required this.counterpartyName,
    required this.currencyId,
    required this.currencyName,
    required this.balance,
  });

  factory FinancialBalanceCounterpartyRow.fromJson(Map<String, dynamic> json) {
    return FinancialBalanceCounterpartyRow(
      counterpartyType: json['counterparty_type'] as String? ?? '',
      counterpartyName: json['counterparty_name'] as String? ?? '',
      currencyId: json['currency_id'] as int,
      currencyName: json['currency_name'] as String? ?? '',
      balance: double.parse((json['balance'] ?? 0).toString()),
    );
  }
}

/// Balans > Asosiy vositalar detail: net book value per currency - mirrors
/// the `fixedAssetRows` array of GET /api/reports/financial-balance.
class FinancialBalanceFixedAssetRow {
  final int currencyId;
  final String currencyName;
  final double fixedAssets;

  FinancialBalanceFixedAssetRow({
    required this.currencyId,
    required this.currencyName,
    required this.fixedAssets,
  });

  factory FinancialBalanceFixedAssetRow.fromJson(Map<String, dynamic> json) {
    return FinancialBalanceFixedAssetRow(
      currencyId: json['currency_id'] as int,
      currencyName: json['currency_name'] as String? ?? '',
      fixedAssets: double.parse((json['fixed_assets'] ?? 0).toString()),
    );
  }
}

/// Balans > Kassa detail: per cash-register balance - mirrors the
/// `cashRegisterRows` array of GET /api/reports/financial-balance.
class FinancialBalanceCashRegisterRow {
  final int id;
  final String name;
  final int currencyId;
  final String currencyName;
  final double balance;

  FinancialBalanceCashRegisterRow({
    required this.id,
    required this.name,
    required this.currencyId,
    required this.currencyName,
    required this.balance,
  });

  factory FinancialBalanceCashRegisterRow.fromJson(Map<String, dynamic> json) {
    return FinancialBalanceCashRegisterRow(
      id: json['id'] as int,
      name: json['name'] as String? ?? '',
      currencyId: json['currency_id'] as int,
      currencyName: json['currency_name'] as String? ?? '',
      balance: double.parse((json['balance'] ?? 0).toString()),
    );
  }
}

/// Balans > Passiv > "Investorlar kapitali": per-investor, per-currency
/// "Kapital kirim" totals (minus any investor_payment_type='kapital'
/// withdrawals) - mirrors the `investorCapitalRows` array of GET
/// /api/reports/financial-balance. Deliberately separate from "Ustav"
/// (FinancialBalanceProfitRow) on both web and mobile - see server.js's
/// comment above investorCapitalRows for why the two must never be merged.
class FinancialBalanceCapitalRow {
  final int investorId;
  final String investorName;
  final int currencyId;
  final String currencyName;
  final double capital;

  FinancialBalanceCapitalRow({
    required this.investorId,
    required this.investorName,
    required this.currencyId,
    required this.currencyName,
    required this.capital,
  });

  factory FinancialBalanceCapitalRow.fromJson(Map<String, dynamic> json) {
    return FinancialBalanceCapitalRow(
      investorId: json['investor_id'] as int,
      investorName: json['investor_name'] as String? ?? '',
      currencyId: json['currency_id'] as int,
      currencyName: json['currency_name'] as String? ?? '',
      capital: double.parse((json['capital'] ?? 0).toString()),
    );
  }
}

/// Balans > Passiv > "Ustav": the real equity/undistributed-profit row,
/// mirroring the `profitRows` array of GET /api/reports/financial-balance
/// (itself sourced from server.js's computeEquityComponents - the single
/// source of truth shared with "Foyda taqsimoti"). `profit` already has any
/// already-distributed share subtracted, so it's always the CURRENT
/// undistributed remainder.
class FinancialBalanceProfitRow {
  final int currencyId;
  final String currencyName;
  final double profit;
  final double salesProfit;
  final double livestockProfit;
  final double otherIncome;
  final double expenses;
  final double depreciation;

  FinancialBalanceProfitRow({
    required this.currencyId,
    required this.currencyName,
    required this.profit,
    required this.salesProfit,
    required this.livestockProfit,
    required this.otherIncome,
    required this.expenses,
    required this.depreciation,
  });

  factory FinancialBalanceProfitRow.fromJson(Map<String, dynamic> json) {
    return FinancialBalanceProfitRow(
      currencyId: json['currency_id'] as int,
      currencyName: json['currency_name'] as String? ?? '',
      profit: double.parse((json['profit'] ?? 0).toString()),
      salesProfit: double.parse((json['sales_profit'] ?? 0).toString()),
      livestockProfit: double.parse((json['livestock_profit'] ?? 0).toString()),
      otherIncome: double.parse((json['other_income'] ?? 0).toString()),
      expenses: double.parse((json['expenses'] ?? 0).toString()),
      depreciation: double.parse((json['depreciation'] ?? 0).toString()),
    );
  }
}

/// Balans > Ombor qoldiqlari detail: stock split by source ('mahsulot' |
/// 'partiya') and currency - mirrors the `stockRows` array of GET
/// /api/reports/financial-balance.
/// "Ochilish qoldig'i" - the Ustav/Passiv counter-entry for "Boshlang'ich
/// qoldiq" documents (cash/fixed-asset/counterparty-debt/investor opening
/// balances), which otherwise write to only one side of the balance sheet.
/// Mirrors the web app's `openingRows` (see public/app.js's capitalEntries).
class FinancialBalanceOpeningRow {
  final int currencyId;
  final String currencyName;
  final double opening;

  FinancialBalanceOpeningRow({
    required this.currencyId,
    required this.currencyName,
    required this.opening,
  });

  factory FinancialBalanceOpeningRow.fromJson(Map<String, dynamic> json) {
    return FinancialBalanceOpeningRow(
      currencyId: json['currency_id'] as int,
      currencyName: json['currency_name'] as String? ?? '',
      opening: double.parse((json['opening'] ?? 0).toString()),
    );
  }
}

class FinancialBalanceStockRow {
  final String sourceType;
  final int currencyId;
  final String currencyName;
  final double stock;

  FinancialBalanceStockRow({
    required this.sourceType,
    required this.currencyId,
    required this.currencyName,
    required this.stock,
  });

  factory FinancialBalanceStockRow.fromJson(Map<String, dynamic> json) {
    return FinancialBalanceStockRow(
      sourceType: json['source_type'] as String? ?? '',
      currencyId: json['currency_id'] as int,
      currencyName: json['currency_name'] as String? ?? '',
      stock: double.parse((json['stock'] ?? 0).toString()),
    );
  }
}

/// Hisobotlar > Balans: the full response of GET
/// /api/reports/financial-balance, bundling the main per-currency totals
/// together with every drill-down detail list used by the collapsible rows.
class FinancialBalanceReport {
  final List<FinancialBalanceRow> rows;
  final List<FinancialBalanceCounterpartyRow> counterpartyRows;
  final List<FinancialBalanceFixedAssetRow> fixedAssetRows;
  final List<FinancialBalanceCashRegisterRow> cashRegisterRows;
  final List<FinancialBalanceProfitRow> profitRows;
  final List<FinancialBalanceCapitalRow> investorCapitalRows;
  final List<FinancialBalanceStockRow> stockRows;
  final List<FinancialBalanceOpeningRow> openingRows;

  FinancialBalanceReport({
    required this.rows,
    required this.counterpartyRows,
    required this.fixedAssetRows,
    required this.cashRegisterRows,
    required this.profitRows,
    required this.investorCapitalRows,
    required this.stockRows,
    required this.openingRows,
  });

  factory FinancialBalanceReport.fromJson(Map<String, dynamic> json) {
    return FinancialBalanceReport(
      rows: ((json['rows'] as List?) ?? [])
          .map((row) =>
              FinancialBalanceRow.fromJson(row as Map<String, dynamic>))
          .toList(),
      counterpartyRows: ((json['counterpartyRows'] as List?) ?? [])
          .map((row) => FinancialBalanceCounterpartyRow.fromJson(
              row as Map<String, dynamic>))
          .toList(),
      fixedAssetRows: ((json['fixedAssetRows'] as List?) ?? [])
          .map((row) => FinancialBalanceFixedAssetRow.fromJson(
              row as Map<String, dynamic>))
          .toList(),
      cashRegisterRows: ((json['cashRegisterRows'] as List?) ?? [])
          .map((row) => FinancialBalanceCashRegisterRow.fromJson(
              row as Map<String, dynamic>))
          .toList(),
      profitRows: ((json['profitRows'] as List?) ?? [])
          .map((row) =>
              FinancialBalanceProfitRow.fromJson(row as Map<String, dynamic>))
          .toList(),
      investorCapitalRows: ((json['investorCapitalRows'] as List?) ?? [])
          .map((row) =>
              FinancialBalanceCapitalRow.fromJson(row as Map<String, dynamic>))
          .toList(),
      stockRows: ((json['stockRows'] as List?) ?? [])
          .map((row) =>
              FinancialBalanceStockRow.fromJson(row as Map<String, dynamic>))
          .toList(),
      openingRows: ((json['openingRows'] as List?) ?? [])
          .map((row) =>
              FinancialBalanceOpeningRow.fromJson(row as Map<String, dynamic>))
          .toList(),
    );
  }
}

class CashTransaction {
  final int id;
  final String docType; // 'kirim' | 'chiqim'
  final DateTime transactionDate;
  final double amount;
  final String? note;
  final int cashRegisterId;
  final String cashRegisterName;
  final int? regionId;
  final String? regionName;
  final int? invoiceNumber;
  final String? counterpartyType;
  final int? counterpartyId;
  final String? counterpartyName;
  final int? expenseTypeId;
  final String? expenseTypeName;
  final int? expenseNameId;
  final String? expenseNameName;
  final String? incomeCategory;

  /// The counterparty's debt currency and the debt-side amount in that
  /// currency (as opposed to [amount], which is always in the Kassa's own
  /// currency) - only present when [counterpartyType] is set. Mirrors the
  /// web app's `currency_id`/`debt_amount` columns, needed to prefill the
  /// Valyuta/Summa/Kurs fields when editing a counterparty payment.
  final int? currencyId;
  final String? currencyName;
  final double? debtAmount;

  /// "Investor to'lovi" hujjatining turi: 'foyda' (foyda ulushi bo'yicha
  /// hisob-kitob - qarz balansiga ta'sir qiladi) yoki 'kapital'
  /// (investitsiyani qaytarish - qarzga tegmaydi, investorning kapital
  /// qoldig'ini kamaytiradi). Investor bo'lmagan hujjatlarda null.
  final String? investorPaymentType;

  /// "Kapital kirim" hujjatida kapitalni KIM kiritgani. ATAYIN
  /// counterparty emas, alohida ustun - kapital qarz hisob-kitobiga
  /// aralashmasligi kerak (schema.sql'dagi investor_id izohiga qarang).
  final int? investorId;
  final String? investorName;

  CashTransaction({
    required this.id,
    required this.docType,
    required this.transactionDate,
    required this.amount,
    this.note,
    required this.cashRegisterId,
    required this.cashRegisterName,
    this.regionId,
    this.regionName,
    this.invoiceNumber,
    this.counterpartyType,
    this.counterpartyId,
    this.counterpartyName,
    this.expenseTypeId,
    this.expenseTypeName,
    this.expenseNameId,
    this.expenseNameName,
    this.incomeCategory,
    this.currencyId,
    this.currencyName,
    this.debtAmount,
    this.investorPaymentType,
    this.investorId,
    this.investorName,
  });

  bool get isKirim => docType == 'kirim';

  factory CashTransaction.fromJson(Map<String, dynamic> json) {
    return CashTransaction(
      id: json['id'] as int,
      docType: json['doc_type'] as String,
      transactionDate:
          DateTime.parse(json['transaction_date'] as String).toLocal(),
      amount: double.parse(json['amount'].toString()),
      note: json['note'] as String?,
      cashRegisterId: json['cash_register_id'] as int,
      cashRegisterName: json['cash_register_name'] as String? ?? '',
      regionId: json['region_id'] as int?,
      regionName: json['region_name'] as String?,
      invoiceNumber: json['invoice_number'] as int?,
      counterpartyType: json['counterparty_type'] as String?,
      counterpartyId: json['counterparty_id'] as int?,
      counterpartyName: json['counterparty_name'] as String?,
      expenseTypeId: json['expense_type_id'] as int?,
      expenseTypeName: json['expense_type_name'] as String?,
      expenseNameId: json['expense_name_id'] as int?,
      expenseNameName: json['expense_name_name'] as String?,
      incomeCategory: json['income_category'] as String?,
      currencyId: json['currency_id'] as int?,
      currencyName: json['currency_name'] as String?,
      debtAmount: json['debt_amount'] == null
          ? null
          : double.parse(json['debt_amount'].toString()),
      investorPaymentType: json['investor_payment_type'] as String?,
      investorId: json['investor_id'] as int?,
      investorName: json['investor_name'] as String?,
    );
  }
}

/// Hujjatlar > Konvertatsiya: bitta kassadagi pulni ikkinchi kassaga
/// o'tkazish (ikkala tomon uchun alohida cash_transactions yozuvi server
/// tomonda avtomatik yaratiladi). Mirrors GET/POST/PUT/DELETE
/// /api/cash-conversions.
class CashConversion {
  final int id;
  final int? invoiceNumber;
  final DateTime transactionDate;
  final String? note;
  final int? regionId;
  final String? regionName;
  final int fromCashRegisterId;
  final String fromCashRegisterName;
  final String fromCurrencyName;
  final int toCashRegisterId;
  final String toCashRegisterName;
  final String toCurrencyName;
  final double fromAmount;
  final double toAmount;

  CashConversion({
    required this.id,
    this.invoiceNumber,
    required this.transactionDate,
    this.note,
    this.regionId,
    this.regionName,
    required this.fromCashRegisterId,
    required this.fromCashRegisterName,
    required this.fromCurrencyName,
    required this.toCashRegisterId,
    required this.toCashRegisterName,
    required this.toCurrencyName,
    required this.fromAmount,
    required this.toAmount,
  });

  factory CashConversion.fromJson(Map<String, dynamic> json) {
    return CashConversion(
      id: json['id'] as int,
      invoiceNumber: json['invoice_number'] as int?,
      transactionDate:
          DateTime.parse(json['transaction_date'] as String).toLocal(),
      note: json['note'] as String?,
      regionId: json['region_id'] as int?,
      regionName: json['region_name'] as String?,
      fromCashRegisterId: json['from_cash_register_id'] as int,
      fromCashRegisterName: json['from_cash_register_name'] as String? ?? '',
      fromCurrencyName: json['from_currency_name'] as String? ?? '',
      toCashRegisterId: json['to_cash_register_id'] as int,
      toCashRegisterName: json['to_cash_register_name'] as String? ?? '',
      toCurrencyName: json['to_currency_name'] as String? ?? '',
      fromAmount: double.parse((json['from_amount'] ?? 0).toString()),
      toAmount: double.parse((json['to_amount'] ?? 0).toString()),
    );
  }
}

/// Hujjatlar > Kassa > Ichki o'tkazma: moving cash from one Hudud's kassa to
/// another Hudud's kassa (same currency - a currency change instead needs
/// Konvertatsiya). Recorded server-side as two capital-movement
/// cash_transactions legs so the investor's kapital moves region-to-region
/// along with the cash (see server.js's insertRegionTransferLegs) - mirrors
/// the web app's "Ichki o'tkazma" doc type one-for-one.
class RegionTransfer {
  final int id;
  final int? invoiceNumber;
  final DateTime transactionDate;
  final String? note;
  final double amount;
  final int fromRegionId;
  final String fromRegionName;
  final int toRegionId;
  final String toRegionName;
  final int fromCashRegisterId;
  final String fromCashRegisterName;
  final int toCashRegisterId;
  final String toCashRegisterName;
  final int? currencyId;
  final String? currencyName;
  final int investorId;
  final String investorName;

  RegionTransfer({
    required this.id,
    this.invoiceNumber,
    required this.transactionDate,
    this.note,
    required this.amount,
    required this.fromRegionId,
    required this.fromRegionName,
    required this.toRegionId,
    required this.toRegionName,
    required this.fromCashRegisterId,
    required this.fromCashRegisterName,
    required this.toCashRegisterId,
    required this.toCashRegisterName,
    this.currencyId,
    this.currencyName,
    required this.investorId,
    required this.investorName,
  });

  factory RegionTransfer.fromJson(Map<String, dynamic> json) {
    return RegionTransfer(
      id: json['id'] as int,
      invoiceNumber: json['invoice_number'] as int?,
      transactionDate:
          DateTime.parse(json['transaction_date'] as String).toLocal(),
      note: json['note'] as String?,
      amount: double.parse((json['amount'] ?? 0).toString()),
      fromRegionId: json['from_region_id'] as int,
      fromRegionName: json['from_region_name'] as String? ?? '',
      toRegionId: json['to_region_id'] as int,
      toRegionName: json['to_region_name'] as String? ?? '',
      fromCashRegisterId: json['from_cash_register_id'] as int,
      fromCashRegisterName: json['from_cash_register_name'] as String? ?? '',
      toCashRegisterId: json['to_cash_register_id'] as int,
      toCashRegisterName: json['to_cash_register_name'] as String? ?? '',
      currencyId: json['currency_id'] as int?,
      currencyName: json['currency_name'] as String?,
      investorId: json['investor_id'] as int,
      investorName: json['investor_name'] as String? ?? '',
    );
  }
}

/// Hujjatlar > Kassa > Foyda taqsimoti (list row) - mirrors the `rows` of
/// GET /api/profit-distributions. `investorNames`/`investorCount` are a
/// server-side STRING_AGG over this document's `profit_distribution_items`,
/// purely for a quick "who" readout in the list without a second request.
class ProfitDistribution {
  final int id;
  final int? invoiceNumber;
  final DateTime transactionDate;
  final int? regionId;
  final String? regionName;
  final int currencyId;
  final String currencyName;
  final double profitAmount;
  final String? note;
  final String investorNames;
  final int investorCount;

  ProfitDistribution({
    required this.id,
    this.invoiceNumber,
    required this.transactionDate,
    this.regionId,
    this.regionName,
    required this.currencyId,
    required this.currencyName,
    required this.profitAmount,
    this.note,
    required this.investorNames,
    required this.investorCount,
  });

  factory ProfitDistribution.fromJson(Map<String, dynamic> json) {
    return ProfitDistribution(
      id: json['id'] as int,
      invoiceNumber: json['invoice_number'] as int?,
      transactionDate:
          DateTime.parse(json['transaction_date'] as String).toLocal(),
      regionId: json['region_id'] as int?,
      regionName: json['region_name'] as String?,
      currencyId: json['currency_id'] as int,
      currencyName: json['currency_name'] as String? ?? '',
      profitAmount: double.parse((json['profit_amount'] ?? 0).toString()),
      note: json['note'] as String?,
      investorNames: json['investor_names'] as String? ?? '',
      // COUNT(*) comes back from Postgres as a bigint, which the pg driver
      // serializes as a JSON STRING (not a number) to avoid precision loss -
      // parsing it as `num` directly throws a silent type-cast error that
      // surfaced as a generic "Server xatosi." with no useful detail.
      investorCount: int.tryParse(json['investor_count']?.toString() ?? '') ?? 0,
    );
  }
}

/// One investor's row inside a Foyda taqsimoti document (edit mode) -
/// mirrors GET /api/profit-distributions/:id/items.
class ProfitDistributionItem {
  final int investorId;
  final String investorName;
  final double sharePercent;
  final double profitAmount;

  ProfitDistributionItem({
    required this.investorId,
    required this.investorName,
    required this.sharePercent,
    required this.profitAmount,
  });

  factory ProfitDistributionItem.fromJson(Map<String, dynamic> json) {
    return ProfitDistributionItem(
      investorId: json['investor_id'] as int,
      investorName: json['investor_name'] as String? ?? '',
      sharePercent: double.parse((json['share_percent'] ?? 0).toString()),
      profitAmount: double.parse((json['profit_amount'] ?? 0).toString()),
    );
  }
}

/// The still-undistributed net profit/loss for one currency, as computed by
/// server.js's computeEquityComponents - mirrors GET
/// /api/profit-distributions/pending. Negative `profitPending` means a net
/// LOSS (the investors owe the company, not the other way around).
class ProfitDistributionPending {
  final int currencyId;
  final String currencyName;
  final double profitPending;
  final double salesProfit;
  final double livestockProfit;
  final double otherIncome;
  final double expenses;
  final double depreciation;
  final DateTime? sinceDate;

  ProfitDistributionPending({
    required this.currencyId,
    required this.currencyName,
    required this.profitPending,
    required this.salesProfit,
    required this.livestockProfit,
    required this.otherIncome,
    required this.expenses,
    required this.depreciation,
    this.sinceDate,
  });

  factory ProfitDistributionPending.fromJson(Map<String, dynamic> json) {
    return ProfitDistributionPending(
      currencyId: json['currency_id'] as int,
      currencyName: json['currency_name'] as String? ?? '',
      profitPending: double.parse((json['profitPending'] ?? 0).toString()),
      salesProfit: double.parse((json['salesProfit'] ?? 0).toString()),
      livestockProfit: double.parse((json['livestockProfit'] ?? 0).toString()),
      otherIncome: double.parse((json['otherIncome'] ?? 0).toString()),
      expenses: double.parse((json['expenses'] ?? 0).toString()),
      depreciation: double.parse((json['depreciation'] ?? 0).toString()),
      sinceDate: json['sinceDate'] == null
          ? null
          : DateTime.parse(json['sinceDate'] as String).toLocal(),
    );
  }
}

/// Hujjatlar > Kassa > Investor o'zaro hisobi: the investor's KAPITAL and the
/// debt we owe them eat each other, with no cash moving at all. Mirrors
/// GET/POST/PUT/DELETE /api/investor-offsets.
///
/// [amount] is SIGNED and means the capital delta: positive - our debt turns
/// into capital (capital grows, what we owe shrinks); negative - the debt is
/// settled out of capital (capital shrinks). The server writes the opposite
/// leg as a linked counterparty_debts row, so the two sides always move in
/// opposite directions and Balans stays balanced (see schema.sql).
class InvestorOffset {
  final int id;
  final int? invoiceNumber;
  final DateTime transactionDate;
  final String? note;
  final int investorId;
  final String investorName;
  final int regionId;
  final String? regionName;
  final int currencyId;
  final String currencyName;
  final double amount;

  InvestorOffset({
    required this.id,
    this.invoiceNumber,
    required this.transactionDate,
    this.note,
    required this.investorId,
    required this.investorName,
    required this.regionId,
    this.regionName,
    required this.currencyId,
    required this.currencyName,
    required this.amount,
  });

  /// true - qarzimiz kapitalga o'tadi; false - kapitaldan qarz yopiladi.
  bool get toCapital => amount > 0;

  factory InvestorOffset.fromJson(Map<String, dynamic> json) {
    return InvestorOffset(
      id: json['id'] as int,
      invoiceNumber: json['invoice_number'] as int?,
      transactionDate:
          DateTime.parse(json['transaction_date'] as String).toLocal(),
      note: json['note'] as String?,
      investorId: json['investor_id'] as int,
      investorName: json['investor_name'] as String? ?? '',
      regionId: json['region_id'] as int,
      regionName: json['region_name'] as String?,
      currencyId: json['currency_id'] as int,
      currencyName: json['currency_name'] as String? ?? '',
      amount: double.parse((json['amount'] ?? 0).toString()),
    );
  }
}

/// Hujjatlar > Boshlang'ich holat > Investor boshlang'ich qoldig'i. Mirrors
/// GET/POST/PUT/DELETE /api/investor-opening-balances.
class InvestorOpeningBalance {
  final int id;
  final int? invoiceNumber;
  final DateTime transactionDate;
  final String? note;
  final int investorId;
  final String investorName;
  final int regionId;
  final String regionName;
  final int? currencyId;
  final String? currencyName;
  final double amount;

  InvestorOpeningBalance({
    required this.id,
    this.invoiceNumber,
    required this.transactionDate,
    this.note,
    required this.investorId,
    required this.investorName,
    required this.regionId,
    required this.regionName,
    this.currencyId,
    this.currencyName,
    required this.amount,
  });

  factory InvestorOpeningBalance.fromJson(Map<String, dynamic> json) {
    return InvestorOpeningBalance(
      id: json['id'] as int,
      invoiceNumber: json['invoice_number'] as int?,
      transactionDate:
          DateTime.parse(json['transaction_date'] as String).toLocal(),
      note: json['note'] as String?,
      investorId: json['investor_id'] as int,
      investorName: json['investor_name'] as String? ?? '',
      regionId: json['region_id'] as int,
      regionName: json['region_name'] as String? ?? '',
      currencyId: json['currency_id'] as int?,
      currencyName: json['currency_name'] as String?,
      amount: double.parse((json['amount'] ?? 0).toString()),
    );
  }
}

/// Hujjatlar > Asosiy vosita sotib olish: Xarajat kabi kassadan chiqim
/// sifatida yoziladi, lekin fixed_asset_id + useful_life_months saqlaydi.
/// Kontragent Ta'minotchi/Mijoz/Jismoniy shaxs bo'lishi mumkin - boshqa
/// hujjatlardagi (Kirim/Chiqim, Sotish) kabi polimorfik counterpartyType +
/// counterpartyId juftligi bilan. Mirrors GET/POST/PUT/DELETE /api/fixed-asset-purchases.
class FixedAssetPurchase {
  final int id;
  final int? invoiceNumber;
  final DateTime transactionDate;
  final String? note;
  final int fixedAssetId;
  final String fixedAssetName;
  final int regionId;
  final String regionName;
  final String counterpartyType;
  final int counterpartyId;
  final String counterpartyName;
  final int currencyId;
  final String currencyName;
  final double amount;
  final int usefulLifeMonths;

  FixedAssetPurchase({
    required this.id,
    this.invoiceNumber,
    required this.transactionDate,
    this.note,
    required this.fixedAssetId,
    required this.fixedAssetName,
    required this.regionId,
    required this.regionName,
    required this.counterpartyType,
    required this.counterpartyId,
    required this.counterpartyName,
    required this.currencyId,
    required this.currencyName,
    required this.amount,
    required this.usefulLifeMonths,
  });

  factory FixedAssetPurchase.fromJson(Map<String, dynamic> json) {
    return FixedAssetPurchase(
      id: json['id'] as int,
      invoiceNumber: json['invoice_number'] as int?,
      transactionDate:
          DateTime.parse(json['transaction_date'] as String).toLocal(),
      note: json['note'] as String?,
      fixedAssetId: json['fixed_asset_id'] as int,
      fixedAssetName: json['fixed_asset_name'] as String? ?? '',
      regionId: json['region_id'] as int,
      regionName: json['region_name'] as String? ?? '',
      counterpartyType: json['counterparty_type'] as String? ?? '',
      counterpartyId: json['counterparty_id'] as int,
      counterpartyName: json['counterparty_name'] as String? ?? '',
      currencyId: json['currency_id'] as int,
      currencyName: json['currency_name'] as String? ?? '',
      amount: double.parse((json['amount'] ?? 0).toString()),
      usefulLifeMonths: (json['useful_life_months'] as num?)?.toInt() ?? 0,
    );
  }
}

/// Hujjatlar > Boshlang'ich holat > Asosiy vosita boshlang'ich qoldig'i.
/// Mirrors GET/POST/PUT/DELETE /api/fixed-asset-opening-balances.
class FixedAssetOpeningBalance {
  final int id;
  final int? invoiceNumber;
  final DateTime transactionDate;
  final String? note;
  final int fixedAssetId;
  final String fixedAssetName;
  final int regionId;
  final String regionName;
  final double amount;
  final int usefulLifeMonths;

  FixedAssetOpeningBalance({
    required this.id,
    this.invoiceNumber,
    required this.transactionDate,
    this.note,
    required this.fixedAssetId,
    required this.fixedAssetName,
    required this.regionId,
    required this.regionName,
    required this.amount,
    required this.usefulLifeMonths,
  });

  factory FixedAssetOpeningBalance.fromJson(Map<String, dynamic> json) {
    return FixedAssetOpeningBalance(
      id: json['id'] as int,
      invoiceNumber: json['invoice_number'] as int?,
      transactionDate:
          DateTime.parse(json['transaction_date'] as String).toLocal(),
      note: json['note'] as String?,
      fixedAssetId: json['fixed_asset_id'] as int,
      fixedAssetName: json['fixed_asset_name'] as String? ?? '',
      regionId: json['region_id'] as int,
      regionName: json['region_name'] as String? ?? '',
      amount: double.parse((json['amount'] ?? 0).toString()),
      usefulLifeMonths: (json['useful_life_months'] as num?)?.toInt() ?? 0,
    );
  }
}

/// Bitta kontragentning joriy holati (mirrors GET /api/counterparty-balance).
/// [debts] - valyuta bo'yicha qarz/haqdorlik (musbat = kontragent bizga
/// qarzdor), [capital] - faqat investorlarda: uning kiritgan kapitali.
/// Ikkalasi ATAYIN alohida ro'yxat - kapital qarz emas va faqat "Investor
/// to'lovi"ning 'kapital' turi orqali qaytariladi.
class CounterpartyBalanceDetail {
  final List<CurrencyAmountRow> debts;
  final List<CurrencyAmountRow> capital;

  CounterpartyBalanceDetail({required this.debts, required this.capital});

  factory CounterpartyBalanceDetail.fromJson(Map<String, dynamic> json) {
    List<CurrencyAmountRow> parse(String key) => ((json[key] as List?) ?? [])
        .map((r) =>
            CurrencyAmountRow.fromJson(Map<String, dynamic>.from(r as Map)))
        .toList();
    return CounterpartyBalanceDetail(
        debts: parse('debts'), capital: parse('capital'));
  }

  /// Shu valyutadagi qator (topilmasa null) - forma hint'lari uchun.
  static CurrencyAmountRow? forCurrency(
      List<CurrencyAmountRow> rows, int? currencyId) {
    for (final row in rows) {
      if (row.currencyId == currencyId) return row;
    }
    return null;
  }
}

/// `{currency_id, currency_name, balance}` ko'rinishidagi bitta qator.
class CurrencyAmountRow {
  final int currencyId;
  final String currencyName;
  final double balance;

  CurrencyAmountRow(
      {required this.currencyId,
      required this.currencyName,
      required this.balance});

  factory CurrencyAmountRow.fromJson(Map<String, dynamic> json) {
    return CurrencyAmountRow(
      currencyId: int.parse(json['currency_id'].toString()),
      currencyName: json['currency_name'] as String? ?? '',
      balance: double.parse(json['balance'].toString()),
    );
  }
}

/// Hisobotlar > Kontragentlar bo'yicha haqdorlik/qarzdorlik: one row per
/// kontragent+valyuta+hudud (mirrors GET /api/reports/counterparty-balances).
class CounterpartyBalance {
  final String counterpartyType;
  final int counterpartyId;
  final String counterpartyName;
  final int? regionId;
  final String? regionName;
  final int currencyId;
  final String currencyName;
  final double receivable;
  final double payable;

  CounterpartyBalance({
    required this.counterpartyType,
    required this.counterpartyId,
    required this.counterpartyName,
    this.regionId,
    this.regionName,
    required this.currencyId,
    required this.currencyName,
    required this.receivable,
    required this.payable,
  });

  factory CounterpartyBalance.fromJson(Map<String, dynamic> json) {
    return CounterpartyBalance(
      counterpartyType: json['counterparty_type'] as String,
      counterpartyId: json['counterparty_id'] as int,
      counterpartyName: json['counterparty_name'] as String? ?? '',
      regionId: json['region_id'] as int?,
      regionName: json['region_name'] as String?,
      currencyId: json['currency_id'] as int,
      currencyName: json['currency_name'] as String? ?? '',
      receivable: double.parse((json['receivable'] ?? 0).toString()),
      payable: double.parse((json['payable'] ?? 0).toString()),
    );
  }
}

/// Hisobotlar > Mahsulot qoldig'i: one row per remaining FIFO lot (mirrors
/// GET /api/reports/product-stock).
class ProductStockLot {
  final int lotId;
  final int productId;
  final String productName;
  final String? unitName;
  final int? warehouseId;
  final String? warehouseName;
  final int? regionId;
  final String? regionName;
  final DateTime transactionDate;
  final int? invoiceNumber;
  final double purchasePrice;
  final double quantity;

  ProductStockLot({
    required this.lotId,
    required this.productId,
    required this.productName,
    this.unitName,
    this.warehouseId,
    this.warehouseName,
    this.regionId,
    this.regionName,
    required this.transactionDate,
    this.invoiceNumber,
    required this.purchasePrice,
    required this.quantity,
  });

  factory ProductStockLot.fromJson(Map<String, dynamic> json) {
    return ProductStockLot(
      lotId: json['lot_id'] as int,
      productId: json['product_id'] as int,
      productName: json['product_name'] as String? ?? '',
      unitName: json['unit_name'] as String?,
      warehouseId: json['warehouse_id'] as int?,
      warehouseName: json['warehouse_name'] as String?,
      regionId: json['region_id'] as int?,
      regionName: json['region_name'] as String?,
      transactionDate:
          DateTime.parse(json['transaction_date'] as String).toLocal(),
      invoiceNumber: json['invoice_number'] as int?,
      purchasePrice: double.parse((json['purchase_price'] ?? 0).toString()),
      quantity: double.parse((json['quantity'] ?? 0).toString()),
    );
  }
}

/// A catalog row (Ma'lumotlar > Mahsulotlar > Mahsulot). [artikul] is a
/// unique, hand-entered product code (mirrors 1C's "Артикул") - the other
/// three lookups it references (product type/brand/unit) are plain
/// [NamedItem] resources.
class Product implements PassivatableItem {
  @override
  final int id;
  final String name;
  final int? productTypeId;
  final String? productTypeName;
  final int? brandId;
  final String? brandName;
  final int? unitId;
  final String? unitName;
  final String? model;
  final String? specification;
  final String artikul;

  /// Which Yo'nalish (direction) this product belongs to - a product can
  /// be used in more than one, hence a list rather than a single id (see
  /// product_directions in server.js). Used to filter the product picker
  /// in Mahsulot kirimi by the selected Filial's own direction.
  final List<int> directionIds;

  @override
  final bool isPassive;

  Product({
    required this.id,
    required this.name,
    this.productTypeId,
    this.productTypeName,
    this.brandId,
    this.brandName,
    this.unitId,
    this.unitName,
    this.model,
    this.specification,
    required this.artikul,
    this.directionIds = const [],
    this.isPassive = false,
  });

  factory Product.fromJson(Map<String, dynamic> json) {
    return Product(
      id: json['id'] as int,
      name: json['name'] as String,
      productTypeId: json['product_type_id'] as int?,
      productTypeName: json['product_type_name'] as String?,
      brandId: json['brand_id'] as int?,
      brandName: json['brand_name'] as String?,
      unitId: json['unit_id'] as int?,
      unitName: json['unit_name'] as String?,
      model: json['model'] as String?,
      specification: json['specification'] as String?,
      artikul: json['artikul'] as String,
      directionIds: ((json['direction_ids'] as List?) ?? [])
          .map((e) => e as int)
          .toList(),
      isPassive: json['is_passive'] as bool? ?? false,
    );
  }
}

/// Hujjatlar > Chorvachilik > Partiya (livestock batch).
class LivestockBatch {
  final int id;
  final int? invoiceNumber;
  final DateTime transactionDate;
  final int regionId;
  final String regionName;
  final int warehouseId;
  final String warehouseName;
  /// Partiya endi guruh: yuk beruvchi kirim hujjatida. Bu yerda faqat
  /// kirimlardagi yuk beruvchilar nomi (ko'rsatish uchun).
  final String supplierName;
  final String animalName;
  final String batchType;
  final int headCount;
  final int remainingHeadCount;
  final int receiptCount;
  final int currencyId;
  final String currencyName;
  final double purchasePrice;
  final double purchaseAmount;

  /// "1 [currencyId] = exchangeRate kompaniya valyutasi" - hujjat yozilgan
  /// paytdagi kurs, MUZLATILGAN. Undan hisoblangan `purchase_*_base`
  /// qiymatlari ham shu bilan birga saqlanadi va kurs keyin o'zgarsa
  /// qayta hisoblanmaydi (tarixiy tannarx o'zgarmasligi kerak).
  final double exchangeRate;
  final double purchasePriceBase;
  final double purchaseAmountBase;

  final String? status;
  final String? note;

  LivestockBatch({
    required this.id,
    this.invoiceNumber,
    required this.transactionDate,
    required this.regionId,
    required this.regionName,
    required this.warehouseId,
    required this.warehouseName,
    required this.supplierName,
    required this.animalName,
    required this.batchType,
    required this.headCount,
    required this.remainingHeadCount,
    this.receiptCount = 0,
    required this.currencyId,
    required this.currencyName,
    required this.purchasePrice,
    required this.purchaseAmount,
    this.exchangeRate = 1,
    this.purchasePriceBase = 0,
    this.purchaseAmountBase = 0,
    this.status,
    this.note,
  });

  factory LivestockBatch.fromJson(Map<String, dynamic> json) {
    return LivestockBatch(
      id: json['id'] as int,
      invoiceNumber: json['invoice_number'] as int?,
      transactionDate:
          DateTime.parse(json['transaction_date'] as String).toLocal(),
      regionId: json['region_id'] as int,
      regionName: json['region_name'] as String? ?? '',
      warehouseId: json['warehouse_id'] as int,
      warehouseName: json['warehouse_name'] as String? ?? '',
      supplierName: json['supplier_name'] as String? ?? '',
      animalName: json['animal_name'] as String? ?? '',
      batchType: json['batch_type'] as String? ?? '',
      headCount: (json['head_count'] as num?)?.toInt() ?? 0,
      remainingHeadCount: (json['remaining_head_count'] as num?)?.toInt() ?? 0,
      receiptCount: (json['receipt_count'] as num?)?.toInt() ?? 0,
      currencyId: json['currency_id'] as int,
      currencyName: json['currency_name'] as String? ?? '',
      purchasePrice: double.parse((json['purchase_price'] ?? 0).toString()),
      purchaseAmount: double.parse((json['purchase_amount'] ?? 0).toString()),
      exchangeRate: double.parse((json['exchange_rate'] ?? 1).toString()),
      purchasePriceBase:
          double.parse((json['purchase_price_base'] ?? 0).toString()),
      purchaseAmountBase:
          double.parse((json['purchase_amount_base'] ?? 0).toString()),
      status: json['status'] as String?,
      note: json['note'] as String?,
    );
  }
}

/// One row of a Hayvon kirimi: bitta hayvon va uning narxi.
class LivestockReceiptLine {
  final int animalId;
  final String tagNumber;
  final String name;
  final String sex;
  final String? breed;
  final String? color;
  final double price;
  final bool sold;

  LivestockReceiptLine({
    required this.animalId,
    required this.tagNumber,
    required this.name,
    required this.sex,
    this.breed,
    this.color,
    required this.price,
    required this.sold,
  });

  factory LivestockReceiptLine.fromJson(Map<String, dynamic> json) {
    return LivestockReceiptLine(
      animalId: json['animal_id'] as int,
      tagNumber: json['tag_number'] as String? ?? '',
      name: json['name'] as String? ?? '',
      sex: json['sex'] as String? ?? 'qoy',
      breed: json['breed'] as String?,
      color: json['color'] as String?,
      price: double.parse((json['price'] ?? 0).toString()),
      sold: json['sold'] as bool? ?? false,
    );
  }
}

/// Hujjatlar > Chorvachilik > Hayvon kirimi: hayvonlar partiyaga shu hujjat
/// orqali kiradi, har biri o'z narxi bilan. legacy* - eski Partiya
/// hujjatidan ko'chirilgan, hali hayvon tanlanmagan boshlar.
class LivestockReceipt {
  final int id;
  final int? invoiceNumber;
  final DateTime transactionDate;
  final int livestockBatchId;
  final String batchName;
  final String warehouseName;
  final int regionId;
  final String regionName;
  final int supplierId;
  final String supplierName;
  final int currencyId;
  final String currencyName;
  final double exchangeRate;
  final double totalAmount;
  final double totalAmountBase;
  final int legacyHeadCount;
  final double legacyAmount;
  final int headCount;
  final List<LivestockReceiptLine> lines;
  final String? note;

  LivestockReceipt({
    required this.id,
    this.invoiceNumber,
    required this.transactionDate,
    required this.livestockBatchId,
    required this.batchName,
    required this.warehouseName,
    required this.regionId,
    required this.regionName,
    required this.supplierId,
    required this.supplierName,
    required this.currencyId,
    required this.currencyName,
    required this.exchangeRate,
    required this.totalAmount,
    required this.totalAmountBase,
    required this.legacyHeadCount,
    required this.legacyAmount,
    required this.headCount,
    required this.lines,
    this.note,
  });

  factory LivestockReceipt.fromJson(Map<String, dynamic> json) {
    return LivestockReceipt(
      id: json['id'] as int,
      invoiceNumber: json['invoice_number'] as int?,
      transactionDate:
          DateTime.parse(json['transaction_date'] as String).toLocal(),
      livestockBatchId: json['livestock_batch_id'] as int,
      batchName: json['batch_name'] as String? ?? '',
      warehouseName: json['warehouse_name'] as String? ?? '',
      regionId: json['region_id'] as int,
      regionName: json['region_name'] as String? ?? '',
      supplierId: json['supplier_id'] as int,
      supplierName: json['supplier_name'] as String? ?? '',
      currencyId: json['currency_id'] as int,
      currencyName: json['currency_name'] as String? ?? '',
      exchangeRate: double.parse((json['exchange_rate'] ?? 1).toString()),
      totalAmount: double.parse((json['total_amount'] ?? 0).toString()),
      totalAmountBase: double.parse((json['total_amount_base'] ?? 0).toString()),
      legacyHeadCount: (json['legacy_head_count'] as num?)?.toInt() ?? 0,
      legacyAmount: double.parse((json['legacy_amount'] ?? 0).toString()),
      headCount: (json['head_count'] as num?)?.toInt() ?? 0,
      lines: ((json['lines'] as List?) ?? [])
          .cast<Map<String, dynamic>>()
          .map(LivestockReceiptLine.fromJson)
          .toList(),
      note: json['note'] as String?,
    );
  }
}

/// Ma'lumotlar > Chorvachilik > Hayvonlar: kompaniya kartotekasidagi hayvon.
class LivestockAnimalCard {
  final int id;
  final String tagNumber;
  final String name;
  final String sex; // 'qoy' | 'qochqor'
  final String? breed;
  final String? color;
  final String? arrivalDate;

  /// Shajara: ona/ota. [isBorn] bo'lsa Tug'ish hujjatidan (kartada
  /// o'zgartirilmaydi), aks holda kartada qo'lda belgilangan.
  final int? motherId;
  final int? fatherId;
  final bool isBorn;

  LivestockAnimalCard({
    required this.id,
    required this.tagNumber,
    required this.name,
    required this.sex,
    this.breed,
    this.color,
    this.arrivalDate,
    this.motherId,
    this.fatherId,
    this.isBorn = false,
  });

  factory LivestockAnimalCard.fromJson(Map<String, dynamic> json) {
    return LivestockAnimalCard(
      id: json['id'] as int,
      tagNumber: json['tag_number'] as String? ?? '',
      name: json['name'] as String? ?? '',
      sex: json['sex'] as String? ?? 'qoy',
      breed: json['breed'] as String?,
      color: json['color'] as String?,
      arrivalDate: json['arrival_date'] as String?,
      motherId: (json['mother_id'] as num?)?.toInt(),
      fatherId: (json['father_id'] as num?)?.toInt(),
      isBorn: json['is_born'] as bool? ?? false,
    );
  }
}

/// Hisobotlar > Shajara: kompaniyaning bitta hayvoni va uning ona/otasi
/// (`/api/livestock-pedigree`). Daraxtni ilova o'zi quradi.
class LivestockPedigreeNode {
  final int id;
  final String tagNumber;
  final String name;
  final String sex; // 'qoy' | 'qochqor'
  final String? breed;
  final String? color;
  final int? motherId;
  final int? fatherId;

  /// 'birth' - Tug'ish hujjatidan, 'manual' - kartada qo'lda, null - noma'lum.
  final String? parentSource;
  final String? birthDate;
  final String? arrivedOn;
  final int? batchId;
  final String? batchName;
  final String? diedAt;
  final bool isSold;
  final String? soldOn;

  /// Bo'g'oz bo'lsa: taxminiy tug'ish sanasi va qo'chqori.
  final String? expectedBirthDate;
  final int? expectedFatherId;

  LivestockPedigreeNode({
    required this.id,
    required this.tagNumber,
    required this.name,
    required this.sex,
    this.breed,
    this.color,
    this.motherId,
    this.fatherId,
    this.parentSource,
    this.birthDate,
    this.arrivedOn,
    this.batchId,
    this.batchName,
    this.diedAt,
    this.isSold = false,
    this.soldOn,
    this.expectedBirthDate,
    this.expectedFatherId,
  });

  bool get isRam => sex == 'qochqor';
  bool get isDead => diedAt != null;
  bool get isGone => isSold || isDead;
  bool get isBorn => parentSource == 'birth';

  /// "A0012 · Oqbosh" (nomi raqamning o'zi bo'lsa - faqat raqam).
  String get label =>
      name.isNotEmpty && name != tagNumber ? '$tagNumber · $name' : tagNumber;

  factory LivestockPedigreeNode.fromJson(Map<String, dynamic> json) {
    return LivestockPedigreeNode(
      id: json['id'] as int,
      tagNumber: json['tag_number'] as String? ?? '',
      name: json['name'] as String? ?? '',
      sex: json['sex'] as String? ?? 'qoy',
      breed: json['breed'] as String?,
      color: json['color'] as String?,
      motherId: (json['mother_id'] as num?)?.toInt(),
      fatherId: (json['father_id'] as num?)?.toInt(),
      parentSource: json['parent_source'] as String?,
      birthDate: json['birth_date'] as String?,
      arrivedOn: json['arrived_on'] as String?,
      batchId: (json['livestock_batch_id'] as num?)?.toInt(),
      batchName: json['batch_name'] as String?,
      diedAt: json['died_at'] as String?,
      isSold: json['is_sold'] as bool? ?? false,
      soldOn: json['sold_on'] as String?,
      expectedBirthDate: json['expected_birth_date'] as String?,
      expectedFatherId: (json['expected_father_id'] as num?)?.toInt(),
    );
  }
}

/// One numbered animal of a Partiya (quloq birkasi raqami bilan).
class LivestockAnimal {
  final int id;
  final String tagNumber;
  final String name;
  final String? breed;
  final String? color;
  final String sex; // 'qoy' | 'qochqor'
  final bool onPasture;
  final String? pastureReleasedAt;
  final String? pastureName;
  final String? herderName;
  final int? saleId;
  final int? saleInvoiceNumber;
  final bool isPregnant;

  /// Xarid narxi + rasxod ulushi, partiya valyutasida.
  final double purchaseCost;
  final double totalCost;
  final double? salePrice;

  /// Nobud bo'lgan sana - zaxiradan chiqqan, tannarxi zarar bo'lgan.
  final String? diedAt;
  final String? deathNote;

  /// Tug'ilgan qo'zi: ona/ota raqami, tug'ilgan sana va vazni.
  final bool isLamb;
  final String? motherTag;
  final String? fatherTag;
  final String? birthDate;
  final double? birthWeight;
  final String? note;

  LivestockAnimal({
    required this.id,
    required this.tagNumber,
    this.name = '',
    this.breed,
    this.color,
    required this.sex,
    required this.onPasture,
    this.pastureReleasedAt,
    this.pastureName,
    this.herderName,
    this.saleId,
    this.saleInvoiceNumber,
    required this.isPregnant,
    required this.purchaseCost,
    required this.totalCost,
    this.salePrice,
    this.diedAt,
    this.deathNote,
    this.isLamb = false,
    this.motherTag,
    this.fatherTag,
    this.birthDate,
    this.birthWeight,
    this.note,
  });

  bool get isSold => saleId != null;
  bool get isDead => diedAt != null;

  /// Sotilgan yoki nobud bo'lgan - partiyada endi yo'q.
  bool get isGone => isSold || isDead;

  factory LivestockAnimal.fromJson(Map<String, dynamic> json) {
    return LivestockAnimal(
      id: json['id'] as int,
      tagNumber: json['tag_number'] as String? ?? '',
      name: json['name'] as String? ?? '',
      breed: json['breed'] as String?,
      color: json['color'] as String?,
      sex: json['sex'] as String? ?? 'qoy',
      onPasture: json['on_pasture'] as bool? ?? false,
      pastureReleasedAt: json['pasture_released_at'] as String?,
      pastureName: json['pasture_name'] as String?,
      herderName: json['herder_name'] as String?,
      saleId: json['livestock_sale_id'] as int?,
      saleInvoiceNumber: json['sale_invoice_number'] as int?,
      isPregnant: json['is_pregnant'] as bool? ?? false,
      purchaseCost: double.parse((json['purchase_cost'] ?? 0).toString()),
      totalCost: double.parse((json['total_cost'] ?? 0).toString()),
      salePrice: json['sale_price'] == null
          ? null
          : double.parse(json['sale_price'].toString()),
      diedAt: json['died_at'] as String?,
      deathNote: json['death_note'] as String?,
      isLamb: json['is_lamb'] as bool? ?? false,
      motherTag: json['mother_tag'] as String?,
      fatherTag: json['father_tag'] as String?,
      birthDate: json['birth_date'] as String?,
      birthWeight: json['birth_weight'] == null
          ? null
          : double.parse(json['birth_weight'].toString()),
      note: json['note'] as String?,
    );
  }
}

/// Qo'chqor tanlovi uchun - boshqa partiyadan ham bo'lishi mumkin.
class LivestockRam {
  final int id;
  final String tagNumber;
  final String animalName;

  LivestockRam(
      {required this.id, required this.tagNumber, required this.animalName});

  factory LivestockRam.fromJson(Map<String, dynamic> json) {
    return LivestockRam(
      id: json['id'] as int,
      tagNumber: json['tag_number'] as String? ?? '',
      animalName: json['animal_name'] as String? ?? '',
    );
  }
}

class LivestockLamb {
  final String tagNumber;
  final String sex;
  final double? birthWeight;
  final String? diedAt;

  LivestockLamb(
      {required this.tagNumber, required this.sex, this.birthWeight, this.diedAt});

  factory LivestockLamb.fromJson(Map<String, dynamic> json) {
    return LivestockLamb(
      tagNumber: json['tag_number'] as String? ?? '',
      sex: json['sex'] as String? ?? 'qoy',
      birthWeight: json['birth_weight'] == null
          ? null
          : double.parse(json['birth_weight'].toString()),
      diedAt: json['died_at'] as String?,
    );
  }
}

/// Hisobotlar > Ko'payish: bitta qo'y bo'yicha qochirish va tug'ishlar.
class LivestockBreedingRow {
  final int id;
  final String tagNumber;
  final String name;
  final String batchName;
  final bool isLamb;
  final bool isSold;
  final String? diedAt;
  final int matingCount;
  final int birthCount;
  final int failedCount;
  final int lambCount;
  final String? lastMatingDate;
  final String? lastRamTag;
  final String? expectedBirthDate;

  LivestockBreedingRow({
    required this.id,
    required this.tagNumber,
    required this.name,
    required this.batchName,
    required this.isLamb,
    required this.isSold,
    this.diedAt,
    required this.matingCount,
    required this.birthCount,
    required this.failedCount,
    required this.lambCount,
    this.lastMatingDate,
    this.lastRamTag,
    this.expectedBirthDate,
  });

  factory LivestockBreedingRow.fromJson(Map<String, dynamic> json) {
    return LivestockBreedingRow(
      id: json['id'] as int,
      tagNumber: json['tag_number'] as String? ?? '',
      name: json['name'] as String? ?? '',
      batchName: json['batch_name'] as String? ?? '',
      isLamb: json['is_lamb'] as bool? ?? false,
      isSold: json['is_sold'] as bool? ?? false,
      diedAt: json['died_at'] as String?,
      matingCount: (json['mating_count'] as num?)?.toInt() ?? 0,
      birthCount: (json['birth_count'] as num?)?.toInt() ?? 0,
      failedCount: (json['failed_count'] as num?)?.toInt() ?? 0,
      lambCount: (json['lamb_count'] as num?)?.toInt() ?? 0,
      lastMatingDate: json['last_mating_date'] as String?,
      lastRamTag: json['last_ram_tag'] as String?,
      expectedBirthDate: json['expected_birth_date'] as String?,
    );
  }
}

/// Qo'yni qo'chqorga qo'yish yozuvi va tug'ish natijasi.
class LivestockMating {
  final int id;
  final String status; // 'pregnant' | 'born' | 'failed'
  final String eweTag;
  final String eweName;
  final String? ramTag;
  final String batchName;
  final String matingDate;
  final String expectedBirthDate;
  final String? birthDate;
  final List<LivestockLamb> lambs;

  LivestockMating({
    required this.id,
    required this.status,
    required this.eweTag,
    this.eweName = '',
    this.ramTag,
    this.batchName = '',
    required this.matingDate,
    required this.expectedBirthDate,
    this.birthDate,
    required this.lambs,
  });

  factory LivestockMating.fromJson(Map<String, dynamic> json) {
    return LivestockMating(
      id: json['id'] as int,
      status: json['status'] as String? ?? 'pregnant',
      eweTag: json['ewe_tag'] as String? ?? '',
      eweName: json['ewe_name'] as String? ?? '',
      ramTag: json['ram_tag'] as String?,
      batchName: json['batch_name'] as String? ?? '',
      matingDate: json['mating_date'] as String? ?? '',
      expectedBirthDate: json['expected_birth_date'] as String? ?? '',
      birthDate: json['birth_date'] as String?,
      lambs: (json['lambs'] as List<dynamic>? ?? [])
          .map((row) => LivestockLamb.fromJson(row as Map<String, dynamic>))
          .toList(),
    );
  }
}

/// Dashboard: tug'ishi yaqin qo'y.
class LivestockBirthAlert {
  final String eweTag;
  final String animalName;
  final String expectedBirthDate;
  final int daysLeft;

  LivestockBirthAlert({
    required this.eweTag,
    required this.animalName,
    required this.expectedBirthDate,
    required this.daysLeft,
  });

  factory LivestockBirthAlert.fromJson(Map<String, dynamic> json) {
    return LivestockBirthAlert(
      eweTag: json['ewe_tag'] as String? ?? '',
      animalName: json['animal_name'] as String? ?? '',
      expectedBirthDate: json['expected_birth_date'] as String? ?? '',
      daysLeft: (json['days_left'] as num?)?.toInt() ?? 0,
    );
  }
}

/// Hujjatlar > Chorvachilik > Kunlik boquv: one grazing-session log for a
/// 'yaylov'-type Partiya. Create+delete only - the server has no PUT route
/// for this resource (mirrors the web app, which never offers an edit
/// action for this doc type either).
class LivestockGrazingLog {
  final int id;
  final DateTime logDate;
  final String session; // 'ertalab' | 'kechqurun'
  final double hours;
  final int livestockBatchId;
  final String animalName;
  final String warehouseName;
  final int regionId;
  final String regionName;
  final List<String> herders;

  LivestockGrazingLog({
    required this.id,
    required this.logDate,
    required this.session,
    required this.hours,
    required this.livestockBatchId,
    required this.animalName,
    required this.warehouseName,
    required this.regionId,
    required this.regionName,
    required this.herders,
  });

  factory LivestockGrazingLog.fromJson(Map<String, dynamic> json) {
    return LivestockGrazingLog(
      id: json['id'] as int,
      logDate: DateTime.parse(json['log_date'] as String).toLocal(),
      session: json['session'] as String? ?? '',
      hours: double.parse((json['hours'] ?? 0).toString()),
      livestockBatchId: json['livestock_batch_id'] as int,
      animalName: json['animal_name'] as String? ?? '',
      warehouseName: json['warehouse_name'] as String? ?? '',
      regionId: json['region_id'] as int,
      regionName: json['region_name'] as String? ?? '',
      herders:
          ((json['herders'] as List?) ?? []).map((h) => h.toString()).toList(),
    );
  }
}

/// Hujjatlar > Chorvachilik > Partiya xarajati.
class LivestockExpense {
  final int id;
  final int? invoiceNumber;
  final DateTime transactionDate;
  final int regionId;
  final String regionName;
  final int expenseTypeId;
  final String expenseTypeName;
  final int? expenseNameId;
  final String? expenseNameName;
  final int cashRegisterId;
  final String cashRegisterName;
  final double totalAmount;
  final String splitMethod;
  final String? note;
  final List<dynamic> allocations;

  LivestockExpense({
    required this.id,
    this.invoiceNumber,
    required this.transactionDate,
    required this.regionId,
    required this.regionName,
    required this.expenseTypeId,
    required this.expenseTypeName,
    this.expenseNameId,
    this.expenseNameName,
    required this.cashRegisterId,
    required this.cashRegisterName,
    required this.totalAmount,
    required this.splitMethod,
    this.note,
    required this.allocations,
  });

  factory LivestockExpense.fromJson(Map<String, dynamic> json) {
    return LivestockExpense(
      id: json['id'] as int,
      invoiceNumber: json['invoice_number'] as int?,
      transactionDate:
          DateTime.parse(json['transaction_date'] as String).toLocal(),
      regionId: json['region_id'] as int,
      regionName: json['region_name'] as String? ?? '',
      expenseTypeId: json['expense_type_id'] as int,
      expenseTypeName: json['expense_type_name'] as String? ?? '',
      expenseNameId: json['expense_name_id'] as int?,
      expenseNameName: json['expense_name_name'] as String?,
      cashRegisterId: json['cash_register_id'] as int,
      cashRegisterName: json['cash_register_name'] as String? ?? '',
      totalAmount: double.parse((json['total_amount'] ?? 0).toString()),
      splitMethod: json['split_method'] as String? ?? 'equal',
      note: json['note'] as String?,
      allocations: (json['allocations'] as List?) ?? [],
    );
  }
}

/// Hujjatlar > Yuk tashish > Reys (kirim hujjati - moshinada yuk tashib
/// tushgan pul, keyin unga Reys rasxodi hujjatlari faktura raqami orqali
/// bog'lanadi).
class CargoTrip {
  final int id;
  final int? invoiceNumber;
  final DateTime transactionDate;
  final int regionId;
  final String regionName;
  final int cashRegisterId;
  final String cashRegisterName;
  final String? currencyName;
  final double amount;
  final String? note;
  final double expenseTotal;

  CargoTrip({
    required this.id,
    this.invoiceNumber,
    required this.transactionDate,
    required this.regionId,
    required this.regionName,
    required this.cashRegisterId,
    required this.cashRegisterName,
    this.currencyName,
    required this.amount,
    this.note,
    required this.expenseTotal,
  });

  factory CargoTrip.fromJson(Map<String, dynamic> json) {
    return CargoTrip(
      id: json['id'] as int,
      invoiceNumber: json['invoice_number'] as int?,
      transactionDate:
          DateTime.parse(json['transaction_date'] as String).toLocal(),
      regionId: json['region_id'] as int,
      regionName: json['region_name'] as String? ?? '',
      cashRegisterId: json['cash_register_id'] as int,
      cashRegisterName: json['cash_register_name'] as String? ?? '',
      currencyName: json['currency_name'] as String?,
      amount: double.parse((json['amount'] ?? 0).toString()),
      note: json['note'] as String?,
      expenseTotal: double.parse((json['expense_total'] ?? 0).toString()),
    );
  }
}

/// Hujjatlar > Yuk tashish > Reys rasxodi (chiqim hujjati, [cargoTripId]
/// orqali bir Reysga bog'langan - Xarajat turi/nomi mavjud ro'yxatlardan).
class CargoTripExpense {
  final int id;
  final int? invoiceNumber;
  final DateTime transactionDate;
  final int regionId;
  final String regionName;
  final int cashRegisterId;
  final String cashRegisterName;
  final String? currencyName;
  final int cargoTripId;
  final int? cargoTripInvoiceNumber;
  final int expenseTypeId;
  final String expenseTypeName;
  final int? expenseNameId;
  final String? expenseNameName;
  final double amount;
  final String? note;

  CargoTripExpense({
    required this.id,
    this.invoiceNumber,
    required this.transactionDate,
    required this.regionId,
    required this.regionName,
    required this.cashRegisterId,
    required this.cashRegisterName,
    this.currencyName,
    required this.cargoTripId,
    this.cargoTripInvoiceNumber,
    required this.expenseTypeId,
    required this.expenseTypeName,
    this.expenseNameId,
    this.expenseNameName,
    required this.amount,
    this.note,
  });

  factory CargoTripExpense.fromJson(Map<String, dynamic> json) {
    return CargoTripExpense(
      id: json['id'] as int,
      invoiceNumber: json['invoice_number'] as int?,
      transactionDate:
          DateTime.parse(json['transaction_date'] as String).toLocal(),
      regionId: json['region_id'] as int,
      regionName: json['region_name'] as String? ?? '',
      cashRegisterId: json['cash_register_id'] as int,
      cashRegisterName: json['cash_register_name'] as String? ?? '',
      currencyName: json['currency_name'] as String?,
      cargoTripId: json['cargo_trip_id'] as int,
      cargoTripInvoiceNumber: json['cargo_trip_invoice_number'] as int?,
      expenseTypeId: json['expense_type_id'] as int,
      expenseTypeName: json['expense_type_name'] as String? ?? '',
      expenseNameId: json['expense_name_id'] as int?,
      expenseNameName: json['expense_name_name'] as String?,
      amount: double.parse((json['amount'] ?? 0).toString()),
      note: json['note'] as String?,
    );
  }
}

/// Hujjatlar > Chorvachilik > Partiyaga mahsulot xarajati.
class LivestockProductExpense {
  final int id;
  final int? invoiceNumber;
  final DateTime transactionDate;
  final int regionId;
  final String regionName;
  final int warehouseId;
  final String warehouseName;
  final int productId;
  final String productName;
  final double quantity;
  final double totalAmount;
  final String splitMethod;
  final String? note;
  final List<dynamic> allocations;

  LivestockProductExpense({
    required this.id,
    this.invoiceNumber,
    required this.transactionDate,
    required this.regionId,
    required this.regionName,
    required this.warehouseId,
    required this.warehouseName,
    required this.productId,
    required this.productName,
    required this.quantity,
    required this.totalAmount,
    required this.splitMethod,
    this.note,
    required this.allocations,
  });

  factory LivestockProductExpense.fromJson(Map<String, dynamic> json) {
    return LivestockProductExpense(
      id: json['id'] as int,
      invoiceNumber: json['invoice_number'] as int?,
      transactionDate:
          DateTime.parse(json['transaction_date'] as String).toLocal(),
      regionId: json['region_id'] as int,
      regionName: json['region_name'] as String? ?? '',
      warehouseId: json['warehouse_id'] as int,
      warehouseName: json['warehouse_name'] as String? ?? '',
      productId: json['product_id'] as int,
      productName: json['product_name'] as String? ?? '',
      quantity: double.parse((json['quantity'] ?? 0).toString()),
      totalAmount: double.parse((json['total_amount'] ?? 0).toString()),
      splitMethod: json['split_method'] as String? ?? 'equal',
      note: json['note'] as String?,
      allocations: (json['allocations'] as List?) ?? [],
    );
  }
}

/// Hujjatlar > Chorvachilik > Partiya sotuvi.
class LivestockSale {
  final int id;
  final int? invoiceNumber;
  final DateTime transactionDate;
  final int regionId;
  final String regionName;
  final int livestockBatchId;
  final String animalName;
  final int headCount;
  final double saleAmount;
  final List<String> animalTags;
  final String? note;

  LivestockSale({
    required this.id,
    this.invoiceNumber,
    required this.transactionDate,
    required this.regionId,
    required this.regionName,
    required this.livestockBatchId,
    required this.animalName,
    required this.headCount,
    required this.saleAmount,
    this.animalTags = const [],
    this.note,
  });

  factory LivestockSale.fromJson(Map<String, dynamic> json) {
    return LivestockSale(
      id: json['id'] as int,
      invoiceNumber: json['invoice_number'] as int?,
      transactionDate:
          DateTime.parse(json['transaction_date'] as String).toLocal(),
      regionId: json['region_id'] as int,
      regionName: json['region_name'] as String? ?? '',
      livestockBatchId:
          (json['livestock_batch_id'] ?? json['batch_id'] ?? 0) as int,
      animalName: json['animal_name'] as String? ?? '',
      headCount: (json['head_count'] as num?)?.toInt() ?? 0,
      saleAmount: double.parse((json['sale_amount'] ?? 0).toString()),
      animalTags: (json['animal_tags'] as List<dynamic>? ?? [])
          .map((tag) => tag.toString())
          .toList(),
      note: json['note'] as String?,
    );
  }
}

/// One line of a [GoodsReceipt]. Unlike every other document, the server
/// serializes these items with camelCase keys already (json_build_object in
/// the /api/goods-receipts query) rather than the snake_case columns used
/// everywhere else - [purchaseAmount]/[salePrice]/[saleAmount] are always
/// server-computed, never trust a client-sent value for them.
class GoodsReceiptItem {
  final int id;
  final int productId;
  final String productName;
  final double quantity;
  final double purchasePrice;
  final double purchaseAmount;
  final double markupPercent;
  final double salePrice;
  final double saleAmount;

  GoodsReceiptItem({
    required this.id,
    required this.productId,
    required this.productName,
    required this.quantity,
    required this.purchasePrice,
    required this.purchaseAmount,
    required this.markupPercent,
    required this.salePrice,
    required this.saleAmount,
  });

  factory GoodsReceiptItem.fromJson(Map<String, dynamic> json) {
    return GoodsReceiptItem(
      id: json['id'] as int,
      productId: json['productId'] as int,
      productName: json['productName'] as String,
      quantity: double.parse(json['quantity'].toString()),
      purchasePrice: double.parse(json['purchasePrice'].toString()),
      purchaseAmount: double.parse(json['purchaseAmount'].toString()),
      markupPercent: double.parse(json['markupPercent'].toString()),
      salePrice: double.parse(json['salePrice'].toString()),
      saleAmount: double.parse(json['saleAmount'].toString()),
    );
  }
}

/// Hujjatlar > Mahsulot kirimi: goods received from a supplier into a
/// warehouse. Deliberately carries no cash_register_id - it doesn't touch
/// Kassa balance/cash-flow, only the product catalog's stock/pricing.
class GoodsReceipt {
  final int id;
  final int? invoiceNumber;
  final DateTime transactionDate;
  final String? note;
  final int branchId;
  final String branchName;
  final int regionId;
  final String regionName;
  final int warehouseId;
  final String warehouseName;
  final int supplierId;
  final String supplierName;
  final int currencyId;
  final String currencyName;
  final double exchangeRate;
  final double totalAmount;
  final List<GoodsReceiptItem> items;

  GoodsReceipt({
    required this.id,
    this.invoiceNumber,
    required this.transactionDate,
    this.note,
    required this.branchId,
    required this.branchName,
    required this.regionId,
    required this.regionName,
    required this.warehouseId,
    required this.warehouseName,
    required this.supplierId,
    required this.supplierName,
    required this.currencyId,
    required this.currencyName,
    required this.exchangeRate,
    required this.totalAmount,
    required this.items,
  });

  factory GoodsReceipt.fromJson(Map<String, dynamic> json) {
    return GoodsReceipt(
      id: json['id'] as int,
      invoiceNumber: json['invoice_number'] as int?,
      transactionDate:
          DateTime.parse(json['transaction_date'] as String).toLocal(),
      note: json['note'] as String?,
      branchId: json['branch_id'] as int,
      branchName: json['branch_name'] as String? ?? '',
      regionId: json['region_id'] as int,
      regionName: json['region_name'] as String? ?? '',
      warehouseId: json['warehouse_id'] as int,
      warehouseName: json['warehouse_name'] as String? ?? '',
      supplierId: json['supplier_id'] as int,
      supplierName: json['supplier_name'] as String? ?? '',
      currencyId: json['currency_id'] as int,
      currencyName: json['currency_name'] as String? ?? '',
      exchangeRate: double.parse(json['exchange_rate'].toString()),
      totalAmount: double.parse(json['total_amount'].toString()),
      items: ((json['items'] as List?) ?? [])
          .map((row) => GoodsReceiptItem.fromJson(row as Map<String, dynamic>))
          .toList(),
    );
  }
}

class SaleItem {
  final int id;
  final int productId;
  final String productName;
  final double quantity;
  final double salePrice;
  final double saleAmount;
  final double costAmount;
  final double profitAmount;

  SaleItem({
    required this.id,
    required this.productId,
    required this.productName,
    required this.quantity,
    required this.salePrice,
    required this.saleAmount,
    required this.costAmount,
    required this.profitAmount,
  });

  factory SaleItem.fromJson(Map<String, dynamic> json) {
    return SaleItem(
      id: json['id'] as int,
      productId: json['productId'] as int,
      productName: json['productName'] as String,
      quantity: double.parse(json['quantity'].toString()),
      salePrice: double.parse(json['salePrice'].toString()),
      saleAmount: double.parse(json['saleAmount'].toString()),
      costAmount: double.parse((json['costAmount'] ?? 0).toString()),
      profitAmount: double.parse((json['profitAmount'] ?? 0).toString()),
    );
  }
}

/// Hujjatlar > Savdo: mahsulot sotuvi (ombordan FIFO bo'yicha yechib
/// tashlanadi). Kontragent ixtiyoriy - customer yoki individual bo'lishi
/// mumkin, yoki umuman tanlanmasligi mumkin (naqd/anonim savdo).
class Sale {
  final int id;
  final int? invoiceNumber;
  final DateTime transactionDate;
  final String? note;
  final int branchId;
  final String branchName;
  final int regionId;
  final String regionName;
  final int warehouseId;
  final String warehouseName;
  final String? counterpartyType;
  final int? counterpartyId;
  final String? counterpartyName;
  final int currencyId;
  final String currencyName;
  final double totalAmount;
  final double totalCost;
  final double totalProfit;
  final List<SaleItem> items;

  Sale({
    required this.id,
    this.invoiceNumber,
    required this.transactionDate,
    this.note,
    required this.branchId,
    required this.branchName,
    required this.regionId,
    required this.regionName,
    required this.warehouseId,
    required this.warehouseName,
    this.counterpartyType,
    this.counterpartyId,
    this.counterpartyName,
    required this.currencyId,
    required this.currencyName,
    required this.totalAmount,
    required this.totalCost,
    required this.totalProfit,
    required this.items,
  });

  factory Sale.fromJson(Map<String, dynamic> json) {
    return Sale(
      id: json['id'] as int,
      invoiceNumber: json['invoice_number'] as int?,
      transactionDate:
          DateTime.parse(json['transaction_date'] as String).toLocal(),
      note: json['note'] as String?,
      branchId: json['branch_id'] as int,
      branchName: json['branch_name'] as String? ?? '',
      regionId: json['region_id'] as int,
      regionName: json['region_name'] as String? ?? '',
      warehouseId: json['warehouse_id'] as int,
      warehouseName: json['warehouse_name'] as String? ?? '',
      counterpartyType: json['counterparty_type'] as String?,
      counterpartyId: json['counterparty_id'] as int?,
      counterpartyName: json['counterparty_name'] as String?,
      currencyId: json['currency_id'] as int,
      currencyName: json['currency_name'] as String? ?? '',
      totalAmount: double.parse(json['total_amount'].toString()),
      totalCost: double.parse((json['total_cost'] ?? 0).toString()),
      totalProfit: double.parse((json['total_profit'] ?? 0).toString()),
      items: ((json['items'] as List?) ?? [])
          .map((row) => SaleItem.fromJson(row as Map<String, dynamic>))
          .toList(),
    );
  }
}
