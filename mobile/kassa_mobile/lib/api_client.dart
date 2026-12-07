import 'package:alice/alice.dart';
import 'package:alice_dio/alice_dio_adapter.dart';
import 'package:dio/dio.dart';
import 'package:cookie_jar/cookie_jar.dart';
import 'package:dio_cookie_manager/dio_cookie_manager.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:path_provider/path_provider.dart';

import 'config.dart';
import 'format.dart';
import 'models/models.dart';
import 'screens/login_screen.dart';

/// Thrown for any failed API call. [message] is the server's own error text
/// when available (matching the messages shown in the web app), otherwise a
/// generic fallback.
class ApiException implements Exception {
  final String message;
  ApiException(this.message);

  @override
  String toString() => message;
}

/// Talks to the same Express/PostgreSQL backend the web app uses. Auth works
/// exactly like the browser: POST /api/login sets a session cookie, which
/// [PersistCookieJar] stores on disk and replays on every later request - no
/// backend changes were needed to support the mobile client.
class ApiClient {
  ApiClient._internal();
  static final ApiClient instance = ApiClient._internal();

  late final Dio _dio;
  bool _ready = false;
  bool _redirectingToLogin = false;

  /// Inspector for every request/response (headers, body, status) sent from
  /// the app - handy since there's no browser devtools here. Shake the
  /// device or tap its notification to open it. [navigatorKey] must be
  /// wired into [MaterialApp] for the inspector UI to be able to open.
  static final Alice alice = Alice();

  Future<void> ensureReady() async {
    if (_ready) return;
    await ServerConfig.load();
    final dir = await getApplicationDocumentsDirectory();
    final cookieJar =
        PersistCookieJar(storage: FileStorage('${dir.path}/.cookies'));

    _dio = Dio(BaseOptions(
      baseUrl: ServerConfig.current,
      connectTimeout: const Duration(seconds: 10),
      receiveTimeout: const Duration(seconds: 10),
      headers: {'Content-Type': 'application/json'},
    ));
    _dio.interceptors.add(CookieManager(cookieJar));
    // Sessions live in the server's PostgreSQL `user_sessions` table, so they
    // survive server restarts; what does end them is the session cookie's
    // maxAge (15 days, refreshed on every request - see server.js). Any
    // authenticated request then comes back 401 "Tizimga kirilmagan." - without
    // this, the screen that made the call would just sit there showing a raw
    // error instead of sending the user back to log in again. /api/login is
    // excluded since a 401 there just means "wrong password", not "session
    // expired" - that's already handled inline on the login form.
    _dio.interceptors.add(
      InterceptorsWrapper(
        onError: (error, handler) {
          if (error.response?.statusCode == 401 &&
              error.requestOptions.path != '/api/login') {
            _redirectToLogin();
          }
          handler.next(error);
        },
      ),
    );
    // Only active in debug builds - matches the previous Chucker setup,
    // which was likewise debug-only by default.
    if (kDebugMode) {
      final aliceDioAdapter = AliceDioAdapter();
      alice.addAdapter(aliceDioAdapter);
      _dio.interceptors.add(aliceDioAdapter);
    }
    _ready = true;
  }

  void _redirectToLogin() {
    if (_redirectingToLogin) return;
    final navigator = alice.getNavigatorKey()?.currentState;
    if (navigator == null) return;
    _redirectingToLogin = true;
    navigator.pushAndRemoveUntil(
      MaterialPageRoute(builder: (_) => const LoginScreen()),
      (route) => false,
    );
  }

  /// The server address currently in effect (user-entered if set, otherwise
  /// the built-in default from [config.dart]).
  String get serverUrl => ServerConfig.current;

  /// Lets the user repoint the app at a different server address (e.g. when
  /// the dev machine's LAN IP changes) without a rebuild. Takes effect
  /// immediately for the current session and persists across restarts.
  Future<void> setServerUrl(String url) async {
    await ServerConfig.update(url);
    if (_ready) {
      _dio.options.baseUrl = url;
    }
  }

  String _errorMessage(Object error) {
    if (error is DioException && error.response?.data is Map) {
      final data = error.response!.data as Map;
      if (data['error'] is String) return data['error'] as String;
    }
    if (error is DioException &&
        error.type == DioExceptionType.connectionError) {
      return 'Serverga ulanib bo‘lmadi. Manzil va tarmoqni tekshiring.';
    }
    return 'Server xatosi.';
  }

  Future<T> _run<T>(Future<T> Function() action) async {
    await ensureReady();
    try {
      return await action();
    } catch (error) {
      throw ApiException(_errorMessage(error));
    }
  }

  // ---------- Auth ----------

  /// Sessiya profili kelganda kompaniyaning hisobot valyutasi eslab qolinadi -
  /// jami summalar butun ilova bo'ylab shu valyutada chiziladi
  /// ([formatBaseAmount]). Faqat JORIY foydalanuvchining profili uchun
  /// chaqiriladi: [getUsers] boshqalarning profilini ham qaytaradi, u yerda
  /// bu qiymatni almashtirib yuborish mumkin emas.
  UserAccount _rememberSessionProfile(UserAccount account) {
    appBaseCurrencyName = account.baseCurrencyName;
    appBaseCurrencyId = account.baseCurrencyId;
    return account;
  }

  /// [addAccount] - multi account: avval kirilgan akkauntlar sessiyada
  /// saqlanib qoladi va keyin parolsiz almashish mumkin (web bilan bir xil).
  Future<UserAccount> login(String login, String password,
      {bool addAccount = false}) {
    return _run(() async {
      final response = await _dio.post('/api/login', data: {
        'login': login,
        'password': password,
        if (addAccount) 'addAccount': true,
      });
      _redirectingToLogin = false;
      return _rememberSessionProfile(UserAccount.fromJson(
          response.data['profile'] as Map<String, dynamic>));
    });
  }

  /// Opens a brand-new company and creates its first (admin) user. The server
  /// starts the session right away - exactly like [login] - so the caller can
  /// go straight to the home shell without a second round trip.
  /// [baseCurrencyId] - kompaniya qaysi valyutada ish yuritishi (balans va
  /// tannarx hisobi shunda yuriladi). Server uni MAJBURIY talab qiladi:
  /// tanlanmasa kurslar nimaga nisbatan yuritilishi noma'lum bo'lib qolardi.
  Future<UserAccount> register({
    required String companyName,
    required String displayName,
    required String login,
    required String password,
    required int baseCurrencyId,
  }) {
    return _run(() async {
      final response = await _dio.post('/api/register', data: {
        'companyName': companyName,
        'displayName': displayName,
        'login': login,
        'password': password,
        'baseCurrencyId': baseCurrencyId,
      });
      _redirectingToLogin = false;
      return _rememberSessionProfile(UserAccount.fromJson(
          response.data['profile'] as Map<String, dynamic>));
    });
  }

  /// Ro'yxatdan o'tish ekrani uchun tizim valyutalari ro'yxati. U autentifikatsiyasiz
  /// `/api/session` javobidan keladi - o'sha paytda `/api/currencies` ga hali
  /// ruxsat yo'q. Server eski bo'lsa yoki ro'yxat bo'sh kelsa, chaqiruvchi
  /// valyuta tanlashni ko'rsatmaydi.
  Future<List<NamedItem>> getRegistrationCurrencies() async {
    try {
      await ensureReady();
      final response = await _dio.get('/api/session');
      final rows = (response.data as Map)['currencies'] as List?;
      return (rows ?? [])
          .map((row) => NamedItem.fromJson(row as Map<String, dynamic>))
          .toList();
    } catch (error) {
      return [];
    }
  }

  /// Whether this server accepts public sign-ups (ALLOW_PUBLIC_REGISTRATION).
  /// The login screen hides its "Ro'yxatdan o'tish" link when it doesn't -
  /// the app can be pointed at any server, so this can't be a build-time
  /// constant. Any failure (server unreachable, older build without the
  /// field) is treated as "disabled" so we never show a link that 403s.
  Future<bool> isRegistrationEnabled() async {
    try {
      await ensureReady();
      final response = await _dio.get('/api/session');
      return (response.data as Map)['registrationEnabled'] == true;
    } catch (error) {
      return false;
    }
  }

  /// Faqat joriy akkauntdan chiqadi. Shu sessiyada boshqa akkaunt ham kirilgan
  /// bo'lsa server keyingisiga o'tadi va uning profili qaytariladi; aks holda
  /// (yoki [all] bo'lsa) null - login ekraniga qaytish kerak.
  Future<UserAccount?> logout({bool all = false}) {
    return _run(() async {
      final response =
          await _dio.post('/api/logout', data: {if (all) 'all': true});
      appBaseCurrencyName = null;
      appBaseCurrencyId = null;
      final data = response.data;
      if (data is Map && data['switched'] == true && data['profile'] != null) {
        return _rememberSessionProfile(
            UserAccount.fromJson(data['profile'] as Map<String, dynamic>));
      }
      return null;
    });
  }

  // ---------- Multi account ----------

  /// Shu qurilmada (sessiyada) kirilgan akkauntlar - joriysi `current: true`.
  Future<List<SessionAccount>> getAccounts() {
    return _run(() async {
      final response = await _dio.get('/api/accounts');
      return (response.data as List)
          .map((row) => SessionAccount.fromJson(row as Map<String, dynamic>))
          .toList();
    });
  }

  /// Parolsiz almashish - faqat avval shu sessiyada kirilgan akkauntga.
  Future<UserAccount> switchAccount(int userId) {
    return _run(() async {
      final response =
          await _dio.post('/api/accounts/switch', data: {'userId': userId});
      return _rememberSessionProfile(UserAccount.fromJson(
          response.data['profile'] as Map<String, dynamic>));
    });
  }

  /// Returns the logged-in user's full profile, or null if there's no active
  /// session.
  Future<UserAccount?> checkSession() {
    return _run(() async {
      final response = await _dio.get('/api/session');
      final data = response.data as Map;
      if (data['authenticated'] != true) return null;
      return _rememberSessionProfile(
          UserAccount.fromJson(data['profile'] as Map<String, dynamic>));
    });
  }

  // ---------- Dashboard ----------

  Future<List<CashRegister>> getCashRegisters() {
    return _run(() async {
      final response = await _dio.get('/api/cash-registers');
      return (response.data as List)
          .map((row) => CashRegister.fromJson(row))
          .toList();
    });
  }

  /// Kassadagi pul qaysi Filial/Hududda turganini ko'rsatadigan bo'linish
  /// (web ilovadagi dashboard "Jami" ostidagi ro'yxat). Qatorlar yig'indisi
  /// [getCashRegisters] jamisi bilan tiyin-tiyin mos kelishi kerak.
  Future<List<CashByRegion>> getCashByRegion() {
    return _run(() async {
      final response = await _dio.get('/api/reports/cash-by-region');
      return (response.data as List)
          .map((row) => CashByRegion.fromJson(row as Map<String, dynamic>))
          .toList();
    });
  }

  /// Cash registers the current user may transact on (see the web app's
  /// Ma'lumotlar > Foydalanuvchilar kassa-assignment feature). Empty
  /// assignment on the server means "unrestricted", so this can still return
  /// every register for e.g. the admin account.
  Future<List<NamedItem>> getMyCashRegisters() {
    return _run(() async {
      final response = await _dio.get('/api/my/cash-registers');
      return (response.data as List)
          .map((row) => NamedItem.fromJson(row))
          .toList();
    });
  }

  // ---------- Hujjatlar: Kirim / Chiqim ----------

  /// [type] optionally filters to 'kirim' or 'chiqim' (used by the Xarajat
  /// tab, which only shows Chiqim entries - mirrors the web app's
  /// `?type=chiqim` query param).
  /// [expenseOnly] excludes counterparty payments (Yuk beruvchi/Mijoz/
  /// Jismoniy shaxs/Investor to'lovi) and cash-conversion legs from a
  /// `type: 'chiqim'` fetch - used by the Xarajat tab so it shows only real
  /// expense documents, not every outgoing cash_transactions row.
  Future<List<CashTransaction>> getTransactions(
      {String? type,
      String? incomeCategory,
      String? counterpartyType,
      bool expenseOnly = false}) {
    return _run(() async {
      final response =
          await _dio.get('/api/cash-transactions', queryParameters: {
        if (type != null) 'type': type,
        if (incomeCategory != null) 'incomeCategory': incomeCategory,
        if (counterpartyType != null) 'counterpartyType': counterpartyType,
        if (expenseOnly) 'expenseOnly': '1',
      });
      return (response.data as List)
          .map((row) => CashTransaction.fromJson(row))
          .toList();
    });
  }

  /// Hujjatlar > Kapital kirim: a Kirim cash_transaction tagged with
  /// income_category = 'kapital' - not a separate table, mirrors the web
  /// app's `?type=kirim&incomeCategory=kapital` filter.
  Future<List<CashTransaction>> getCapitalContributions() =>
      getTransactions(type: 'kirim', incomeCategory: 'kapital');

  Future<void> createTransaction(Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.post('/api/cash-transactions', data: payload);
    });
  }

  Future<void> updateTransaction(int id, Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.put('/api/cash-transactions/$id', data: payload);
    });
  }

  Future<void> deleteTransaction(int id) {
    return _run(() async {
      await _dio.delete('/api/cash-transactions/$id');
    });
  }

  // ---------- Reference lookups (for the transaction form) ----------

  Future<List<NamedItem>> _namedList(String route) {
    return _run(() async {
      final response = await _dio.get('/api/$route');
      return (response.data as List)
          .map((row) => NamedItem.fromJson(row))
          .toList();
    });
  }

  Future<List<NamedItem>> getSuppliers() => _namedList('suppliers');
  Future<List<NamedItem>> getCustomers() => _namedList('customers');
  Future<List<NamedItem>> getIndividuals() => _namedList('individuals');
  Future<List<NamedItem>> getExpenseTypes() => _namedList('expense-types');
  Future<List<NamedItem>> getExpenseNames() => _namedList('expense-names');

  /// Kontragentning joriy qarz/haqi holati (valyuta bo'yicha) - Boshlang'ich
  /// holat > Kontragent qarzi formasida hint sifatida ko'rsatish uchun.
  /// Mirrors the web app's `/api/counterparty-balance?type=&id=` call.
  ///
  /// Javob ikki ro'yxatdan iborat: `debts` - qarz/haqdorlik holati, `capital`
  /// - (faqat investorlarda) uning kiritgan kapitali. Ikkalasi ATAYIN alohida:
  /// "Investor to'lovi"ning turi 'kapital' bo'lsa aynan ikkinchisi kamayadi,
  /// qarzga esa umuman tegilmaydi.
  ///
  /// [regionId] berilsa - ikkala qoldiq ham FAQAT o'sha hudud bo'yicha
  /// hisoblanadi ("Investor o'zaro hisobi" formasi uchun: hujjat bitta
  /// hududga yoziladi, demak unda ko'rsatiladigan qoldiq ham o'shaniki).
  Future<CounterpartyBalanceDetail> getCounterpartyBalance(String type, int id,
      {int? regionId}) {
    return _run(() async {
      final response =
          await _dio.get('/api/counterparty-balance', queryParameters: {
        'type': type,
        'id': id,
        if (regionId != null) 'regionId': regionId,
      });
      return CounterpartyBalanceDetail.fromJson(
          Map<String, dynamic>.from(response.data as Map));
    });
  }

  /// Per-currency rate to the COMPANY's reporting currency
  /// (`companies.base_currency_id`), used to sum up multi-currency totals on
  /// the Dashboard - mirrors the web app's fetchExchangeRates/
  /// buildUsdConverter. Each row is `{id, name, code, rate}` (`rate` is null
  /// when no rate has been entered yet for that currency).
  Future<List<dynamic>> getExchangeRates() {
    return _run(() async {
      final response = await _dio.get('/api/exchange-rates');
      return response.data as List;
    });
  }

  /// [companyId]/[branchId]/[regionId] cascade exactly like the web app's
  /// Hisobotlar > Balans filters (Hudud narrows to one region, Filial to that
  /// branch's regions, Kompaniya to that company's regions, none = no filter).
  Future<FinancialBalanceReport> getFinancialBalance(
      {int? companyId, int? branchId, int? regionId}) {
    return _run(() async {
      final response =
          await _dio.get('/api/reports/financial-balance', queryParameters: {
        if (companyId != null) 'companyId': companyId,
        if (branchId != null) 'branchId': branchId,
        if (regionId != null) 'regionId': regionId,
      });
      return FinancialBalanceReport.fromJson(
          response.data as Map<String, dynamic>);
    });
  }

  // ---------- Ma'lumotlar: generic "name (+ optional parent)" lookups ----------
  //
  // Covers companies, branches, regions, warehouses, currencies,
  // cash-register-types, expense-types, expense-names, suppliers, customers,
  // individuals - mirrors the server's registerLookupResource() helper.

  Future<List<NamedItem>> getLookup(String route) => _namedList(route);

  Future<void> createLookup(String route,
      {required String name, int? parentId}) {
    return _run(() async {
      await _dio
          .post('/api/$route', data: {'name': name, 'parentId': parentId});
    });
  }

  Future<void> updateLookup(String route, int id,
      {required String name, int? parentId}) {
    return _run(() async {
      await _dio
          .put('/api/$route/$id', data: {'name': name, 'parentId': parentId});
    });
  }

  Future<void> deleteLookup(String route, int id) {
    return _run(() async {
      await _dio.delete('/api/$route/$id');
    });
  }

  /// Generic inline-create: POSTs the exact given [payload] to `/api/$route`
  /// and returns the created row as a [NamedItem] - backs
  /// [showInlineCreateDialog] for every resource kind it supports.
  Future<NamedItem> createLookupRaw(
      String route, Map<String, dynamic> payload) {
    return _run(() async {
      final response = await _dio.post('/api/$route', data: payload);
      return NamedItem.fromJson(response.data as Map<String, dynamic>);
    });
  }

  /// Generic raw update, for lookup resources with extra fields beyond
  /// name/parentId (e.g. investors' sharePercent).
  Future<void> updateLookupRaw(
      String route, int id, Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.put('/api/$route/$id', data: payload);
    });
  }

  // ---------- Ma'lumotlar: Tg Account ----------
  //
  // Bot-created only - no createTgAccount here, mirrors the web app's
  // isTgAccount check that hides the add button for this resource.

  Future<List<TgAccount>> getTgAccounts() {
    return _run(() async {
      final response = await _dio.get('/api/tg-accounts');
      return (response.data as List)
          .map((row) => TgAccount.fromJson(row))
          .toList();
    });
  }

  Future<void> updateTgAccount(int id, Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.put('/api/tg-accounts/$id', data: payload);
    });
  }

  Future<void> deleteTgAccount(int id) {
    return _run(() async {
      await _dio.delete('/api/tg-accounts/$id');
    });
  }

  // ---------- Hujjatlar: Chorvachilik (livestock) ----------

  Future<List<LivestockBatch>> getLivestockBatches(
      {int? regionId, String? status}) {
    return _run(() async {
      final response =
          await _dio.get('/api/livestock-batches', queryParameters: {
        if (regionId != null) 'regionId': regionId,
        if (status != null) 'status': status,
      });
      return (response.data as List)
          .map((row) => LivestockBatch.fromJson(row))
          .toList();
    });
  }

  Future<void> createLivestockBatch(Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.post('/api/livestock-batches', data: payload);
    });
  }

  Future<void> updateLivestockBatch(int id, Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.put('/api/livestock-batches/$id', data: payload);
    });
  }

  Future<void> deleteLivestockBatch(int id) {
    return _run(() async {
      await _dio.delete('/api/livestock-batches/$id');
    });
  }

  Future<List<LivestockReceipt>> getLivestockReceipts() {
    return _run(() async {
      final response = await _dio.get('/api/livestock-receipts');
      return (response.data as List)
          .cast<Map<String, dynamic>>()
          .map((row) => LivestockReceipt.fromJson(row))
          .toList();
    });
  }

  Future<void> createLivestockReceipt(Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.post('/api/livestock-receipts', data: payload);
    });
  }

  Future<void> updateLivestockReceipt(int id, Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.put('/api/livestock-receipts/$id', data: payload);
    });
  }

  Future<void> deleteLivestockReceipt(int id) {
    return _run(() async {
      await _dio.delete('/api/livestock-receipts/$id');
    });
  }

  Future<List<LivestockExpense>> getLivestockExpenses() {
    return _run(() async {
      final response = await _dio.get('/api/livestock-expenses');
      return (response.data as List)
          .map((row) => LivestockExpense.fromJson(row))
          .toList();
    });
  }

  Future<void> createLivestockExpense(Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.post('/api/livestock-expenses', data: payload);
    });
  }

  Future<void> updateLivestockExpense(int id, Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.put('/api/livestock-expenses/$id', data: payload);
    });
  }

  Future<void> deleteLivestockExpense(int id) {
    return _run(() async {
      await _dio.delete('/api/livestock-expenses/$id');
    });
  }

  Future<List<CargoTrip>> getCargoTrips() {
    return _run(() async {
      final response = await _dio.get('/api/cargo-trips');
      return (response.data as List)
          .map((row) => CargoTrip.fromJson(row))
          .toList();
    });
  }

  Future<void> createCargoTrip(Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.post('/api/cargo-trips', data: payload);
    });
  }

  Future<void> updateCargoTrip(int id, Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.put('/api/cargo-trips/$id', data: payload);
    });
  }

  Future<void> deleteCargoTrip(int id) {
    return _run(() async {
      await _dio.delete('/api/cargo-trips/$id');
    });
  }

  Future<List<CargoTripExpense>> getCargoTripExpenses() {
    return _run(() async {
      final response = await _dio.get('/api/cargo-trip-expenses');
      return (response.data as List)
          .map((row) => CargoTripExpense.fromJson(row))
          .toList();
    });
  }

  Future<void> createCargoTripExpense(Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.post('/api/cargo-trip-expenses', data: payload);
    });
  }

  Future<void> updateCargoTripExpense(int id, Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.put('/api/cargo-trip-expenses/$id', data: payload);
    });
  }

  Future<void> deleteCargoTripExpense(int id) {
    return _run(() async {
      await _dio.delete('/api/cargo-trip-expenses/$id');
    });
  }

  Future<List<LivestockProductExpense>> getLivestockProductExpenses() {
    return _run(() async {
      final response = await _dio.get('/api/livestock-product-expenses');
      return (response.data as List)
          .map((row) => LivestockProductExpense.fromJson(row))
          .toList();
    });
  }

  Future<void> createLivestockProductExpense(Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.post('/api/livestock-product-expenses', data: payload);
    });
  }

  Future<void> updateLivestockProductExpense(
      int id, Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.put('/api/livestock-product-expenses/$id', data: payload);
    });
  }

  Future<void> deleteLivestockProductExpense(int id) {
    return _run(() async {
      await _dio.delete('/api/livestock-product-expenses/$id');
    });
  }

  Future<List<LivestockSale>> getLivestockSales({int? batchId}) {
    return _run(() async {
      final response = await _dio.get('/api/livestock-sales',
          queryParameters: batchId != null ? {'batchId': batchId} : null);
      return (response.data as List)
          .map((row) => LivestockSale.fromJson(row))
          .toList();
    });
  }

  Future<void> createLivestockSale(Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.post('/api/livestock-sales', data: payload);
    });
  }

  Future<void> deleteLivestockSale(int id) {
    return _run(() async {
      await _dio.delete('/api/livestock-sales/$id');
    });
  }

  Future<List<LivestockAnimal>> getLivestockAnimals(int batchId) {
    return _run(() async {
      final response =
          await _dio.get('/api/livestock-batches/$batchId/animals');
      return (response.data as List)
          .cast<Map<String, dynamic>>()
          .map((row) => LivestockAnimal.fromJson(row))
          .toList();
    });
  }

  Future<List<LivestockAnimalCard>> getLivestockAnimalCards() {
    return _run(() async {
      final response = await _dio.get('/api/livestock-animals');
      return (response.data as List)
          .cast<Map<String, dynamic>>()
          .map((row) => LivestockAnimalCard.fromJson(row))
          .toList();
    });
  }

  Future<List<LivestockAnimalCard>> getAvailableLivestockAnimals() {
    return _run(() async {
      final response = await _dio.get('/api/livestock-animals-available');
      return (response.data as List)
          .cast<Map<String, dynamic>>()
          .map((row) => LivestockAnimalCard.fromJson(row))
          .toList();
    });
  }

  Future<void> saveLivestockAnimalCard(
      int? id, Map<String, dynamic> payload) {
    return _run(() async {
      if (id == null) {
        await _dio.post('/api/livestock-animals', data: payload);
      } else {
        await _dio.put('/api/livestock-animals/$id', data: payload);
      }
    });
  }

  /// Shajara: kompaniyaning barcha hayvonlari ona/otasi bilan.
  Future<List<LivestockPedigreeNode>> getLivestockPedigree() {
    return _run(() async {
      final response = await _dio.get('/api/livestock-pedigree');
      return (response.data as List)
          .cast<Map<String, dynamic>>()
          .map(LivestockPedigreeNode.fromJson)
          .toList();
    });
  }

  /// Faqat ona/otani o'zgartiradi (Tug'ish hujjatisiz kiritilgan hayvonda).
  Future<void> setLivestockParents(int animalId,
      {required int? motherId, required int? fatherId}) {
    return _run(() async {
      await _dio.put('/api/livestock-animals/$animalId/parents',
          data: {'motherId': motherId, 'fatherId': fatherId});
    });
  }

  /// Yangi karta uchun keyingi Maxsus raqam (A0012 -> A0013).
  Future<String> getNextLivestockAnimalTag() {
    return _run(() async {
      final response = await _dio.get('/api/livestock-animals-next-tag');
      return (response.data as Map)['tagNumber'] as String? ?? '';
    });
  }

  Future<void> setLivestockPasture(int batchId, Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.put('/api/livestock-batches/$batchId/animals/pasture',
          data: payload);
    });
  }

  Future<List<LivestockRam>> getLivestockRams() {
    return _run(() async {
      final response = await _dio.get('/api/livestock-rams');
      return (response.data as List)
          .cast<Map<String, dynamic>>()
          .map((row) => LivestockRam.fromJson(row))
          .toList();
    });
  }

  Future<List<LivestockMating>> getLivestockMatings(int batchId) {
    return _run(() async {
      final response =
          await _dio.get('/api/livestock-batches/$batchId/matings');
      return (response.data as List)
          .cast<Map<String, dynamic>>()
          .map((row) => LivestockMating.fromJson(row))
          .toList();
    });
  }

  /// Hujjatlar > Qochirish / Tug'ish: barcha partiyalar bo'yicha
  /// (status: 'pregnant' | 'born').
  Future<List<LivestockMating>> getAllLivestockMatings({String? status}) {
    return _run(() async {
      final response = await _dio.get('/api/livestock-matings',
          queryParameters: {if (status != null) 'status': status});
      return (response.data as List)
          .cast<Map<String, dynamic>>()
          .map((row) => LivestockMating.fromJson(row))
          .toList();
    });
  }

  /// Faqat tug'ishni bekor qiladi: qo'zilar o'chadi, qo'y yana bo'g'oz.
  Future<void> undoLivestockBirth(int matingId) {
    return _run(() async {
      await _dio.delete('/api/livestock-matings/$matingId/birth');
    });
  }

  Future<void> createLivestockMatings(
      int batchId, Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.post('/api/livestock-batches/$batchId/matings', data: payload);
    });
  }

  Future<void> recordLivestockBirth(int matingId, Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.put('/api/livestock-matings/$matingId/birth', data: payload);
    });
  }

  /// Tanlangan hayvonlar nobud bo'ldi: zaxiradan chiqadi, tannarxi zarar.
  Future<void> markLivestockDeath(int batchId, Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.put('/api/livestock-batches/$batchId/animals/death',
          data: payload);
    });
  }

  Future<void> undoLivestockDeath(int batchId, int animalId) {
    return _run(() async {
      await _dio.delete('/api/livestock-batches/$batchId/animals/$animalId/death');
    });
  }

  /// Hisobotlar > Partiya: tannarx tarkibi va sotuv (xom JSON qatorlar).
  Future<List<Map<String, dynamic>>> getLivestockBatchesReport() {
    return _run(() async {
      final response = await _dio.get('/api/reports/livestock-batches');
      return (response.data as List).cast<Map<String, dynamic>>();
    });
  }

  /// Hisobotlar > Hayvonlar: har bir hayvonning tannarxi, foydasi va
  /// ko'payishi (xom JSON qatorlar).
  Future<List<Map<String, dynamic>>> getLivestockAnimalsReport() {
    return _run(() async {
      final response = await _dio.get('/api/reports/livestock-animals');
      return (response.data as List).cast<Map<String, dynamic>>();
    });
  }

  Future<List<LivestockBreedingRow>> getLivestockBreedingReport() {
    return _run(() async {
      final response = await _dio.get('/api/reports/livestock-breeding');
      return (response.data as List)
          .cast<Map<String, dynamic>>()
          .map((row) => LivestockBreedingRow.fromJson(row))
          .toList();
    });
  }

  Future<void> failLivestockMating(int matingId) {
    return _run(() async {
      await _dio.put('/api/livestock-matings/$matingId/fail');
    });
  }

  Future<void> deleteLivestockMating(int matingId) {
    return _run(() async {
      await _dio.delete('/api/livestock-matings/$matingId');
    });
  }

  Future<List<LivestockBirthAlert>> getLivestockBirthAlerts() {
    return _run(() async {
      final response = await _dio.get('/api/livestock-birth-alerts');
      return (response.data as List)
          .cast<Map<String, dynamic>>()
          .map((row) => LivestockBirthAlert.fromJson(row))
          .toList();
    });
  }

  /// Batch detail panel shown while editing an existing batch (stats +
  /// close/reopen + grazing log list) - mirrors renderLivestockBatchSummary.
  Future<Map<String, dynamic>> getLivestockBatchSummary(int batchId) {
    return _run(() async {
      final response =
          await _dio.get('/api/livestock-batches/$batchId/summary');
      return response.data as Map<String, dynamic>;
    });
  }

  Future<void> closeLivestockBatch(int batchId) {
    return _run(() async {
      await _dio.put('/api/livestock-batches/$batchId/close');
    });
  }

  Future<void> reopenLivestockBatch(int batchId) {
    return _run(() async {
      await _dio.put('/api/livestock-batches/$batchId/reopen');
    });
  }

  Future<void> createLivestockGrazingLog(Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.post('/api/livestock-grazing-logs', data: payload);
    });
  }

  /// Hujjatlar > Chorvachilik > Kunlik boquv: standalone list (create+delete
  /// only, mirroring the web app - there's no PUT /api/livestock-grazing-logs
  /// route). [batchId] narrows to one Partiya's log, same as the embedded
  /// panel inside LivestockBatchFormSheet uses.
  Future<List<LivestockGrazingLog>> getLivestockGrazingLogs({int? batchId}) {
    return _run(() async {
      final response = await _dio.get('/api/livestock-grazing-logs',
          queryParameters: batchId == null ? null : {'batchId': batchId});
      return (response.data as List)
          .map((row) => LivestockGrazingLog.fromJson(row))
          .toList();
    });
  }

  Future<void> deleteLivestockGrazingLog(int id) {
    return _run(() async {
      await _dio.delete('/api/livestock-grazing-logs/$id');
    });
  }

  // ---------- Ma'lumotlar: Kassa (extra parent + opening balance) ----------

  Future<void> createCashRegister(Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.post('/api/cash-registers', data: payload);
    });
  }

  Future<void> updateCashRegister(int id, Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.put('/api/cash-registers/$id', data: payload);
    });
  }

  Future<void> deleteCashRegister(int id) {
    return _run(() async {
      await _dio.delete('/api/cash-registers/$id');
    });
  }

  // ---------- Ma'lumotlar: Foydalanuvchilar ----------

  Future<List<UserAccount>> getUsers() {
    return _run(() async {
      final response = await _dio.get('/api/users');
      return (response.data as List)
          .map((row) => UserAccount.fromJson(row))
          .toList();
    });
  }

  Future<void> createUser(Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.post('/api/users', data: payload);
    });
  }

  Future<void> updateUser(int id, Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.put('/api/users/$id', data: payload);
    });
  }

  Future<void> deleteUser(int id) {
    return _run(() async {
      await _dio.delete('/api/users/$id');
    });
  }

  // ---------- Hujjatlar: Boshlang'ich qarz ----------

  Future<List<CounterpartyDebt>> getDebts() {
    return _run(() async {
      final response = await _dio.get('/api/counterparty-debts');
      return (response.data as List)
          .map((row) => CounterpartyDebt.fromJson(row))
          .toList();
    });
  }

  Future<void> createDebt(Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.post('/api/counterparty-debts', data: payload);
    });
  }

  Future<void> updateDebt(int id, Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.put('/api/counterparty-debts/$id', data: payload);
    });
  }

  Future<void> deleteDebt(int id) {
    return _run(() async {
      await _dio.delete('/api/counterparty-debts/$id');
    });
  }

  // ---------- Hujjatlar: Boshlang'ich holat > Kassa qoldig'i ----------

  Future<List<CashOpeningBalance>> getCashOpeningBalances() {
    return _run(() async {
      final response = await _dio.get('/api/cash-opening-balances');
      return (response.data as List)
          .map((row) => CashOpeningBalance.fromJson(row))
          .toList();
    });
  }

  Future<void> createCashOpeningBalance(Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.post('/api/cash-opening-balances', data: payload);
    });
  }

  Future<void> updateCashOpeningBalance(int id, Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.put('/api/cash-opening-balances/$id', data: payload);
    });
  }

  Future<void> deleteCashOpeningBalance(int id) {
    return _run(() async {
      await _dio.delete('/api/cash-opening-balances/$id');
    });
  }

  // ---------- Ma'lumotlar: Mahsulotlar (product catalog) ----------

  Future<List<Product>> getProducts() {
    return _run(() async {
      final response = await _dio.get('/api/products');
      return (response.data as List)
          .map((row) => Product.fromJson(row))
          .toList();
    });
  }

  Future<void> createProduct(Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.post('/api/products', data: payload);
    });
  }

  Future<void> updateProduct(int id, Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.put('/api/products/$id', data: payload);
    });
  }

  Future<void> deleteProduct(int id) {
    return _run(() async {
      await _dio.delete('/api/products/$id');
    });
  }

  // ---------- Hujjatlar: Mahsulot kirimi (goods receipt) ----------

  Future<List<GoodsReceipt>> getGoodsReceipts() {
    return _run(() async {
      final response = await _dio.get('/api/goods-receipts');
      return (response.data as List)
          .map((row) => GoodsReceipt.fromJson(row))
          .toList();
    });
  }

  Future<void> createGoodsReceipt(Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.post('/api/goods-receipts', data: payload);
    });
  }

  Future<void> updateGoodsReceipt(int id, Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.put('/api/goods-receipts/$id', data: payload);
    });
  }

  Future<void> deleteGoodsReceipt(int id) {
    return _run(() async {
      await _dio.delete('/api/goods-receipts/$id');
    });
  }

  // ---------- Hujjatlar: Savdo (product sale) ----------

  Future<List<Sale>> getSales() {
    return _run(() async {
      final response = await _dio.get('/api/sales');
      return (response.data as List).map((row) => Sale.fromJson(row)).toList();
    });
  }

  Future<void> createSale(Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.post('/api/sales', data: payload);
    });
  }

  Future<void> updateSale(int id, Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.put('/api/sales/$id', data: payload);
    });
  }

  Future<void> deleteSale(int id) {
    return _run(() async {
      await _dio.delete('/api/sales/$id');
    });
  }

  /// Qoldiqni tekshirish uchun - Savdo formasida mahsulot tanlanganda
  /// tanlangan ombordagi mavjud miqdorni ko'rsatish.
  Future<double> getProductStock(int productId, int warehouseId,
      {int? excludeSaleId}) {
    return _run(() async {
      final response = await _dio.get('/api/product-stock', queryParameters: {
        'productId': productId,
        'warehouseId': warehouseId,
        if (excludeSaleId != null) 'excludeSaleId': excludeSaleId,
      });
      return double.parse(response.data['available'].toString());
    });
  }

  // ---------- Hisobotlar ----------

  Future<List<RegionCashflow>> getRegionCashflow() {
    return _run(() async {
      final response = await _dio.get('/api/reports/region-cashflow');
      return (response.data as List)
          .map((row) => RegionCashflow.fromJson(row))
          .toList();
    });
  }

  /// [from]/[to] are already-formatted 'yyyy-MM-dd' strings (the caller owns
  /// date formatting via intl, same as the document forms do).
  Future<List<CashFlowPoint>> getCashFlowTimeline({
    required int companyId,
    int? branchId,
    int? regionId,
    required String granularity,
    String? from,
    String? to,
  }) {
    return _run(() async {
      final response =
          await _dio.get('/api/reports/cash-flow-timeline', queryParameters: {
        'companyId': companyId,
        if (branchId != null) 'branchId': branchId,
        if (regionId != null) 'regionId': regionId,
        'granularity': granularity,
        if (from != null) 'from': from,
        if (to != null) 'to': to,
      });
      return (response.data as List)
          .map((row) => CashFlowPoint.fromJson(row))
          .toList();
    });
  }

  /// [from]/[to] are already-formatted 'yyyy-MM-dd' strings, same as
  /// [getCashFlowTimeline].
  Future<ProductLedgerReport> getProductLedger({
    required int productId,
    int? warehouseId,
    String? from,
    String? to,
  }) {
    return _run(() async {
      final response =
          await _dio.get('/api/reports/product-ledger', queryParameters: {
        'productId': productId,
        if (warehouseId != null) 'warehouseId': warehouseId,
        if (from != null) 'from': from,
        if (to != null) 'to': to,
      });
      return ProductLedgerReport.fromJson(
          response.data as Map<String, dynamic>);
    });
  }

  Future<CashLedgerReport> getCashLedger({
    required int cashRegisterId,
    int? regionId,
    String? from,
    String? to,
  }) {
    return _run(() async {
      final response =
          await _dio.get('/api/reports/cash-ledger', queryParameters: {
        'cashRegisterId': cashRegisterId,
        if (regionId != null) 'regionId': regionId,
        if (from != null) 'from': from,
        if (to != null) 'to': to,
      });
      return CashLedgerReport.fromJson(response.data as Map<String, dynamic>);
    });
  }

  Future<List<RegionBalance>> getRegionBalances() {
    return _run(() async {
      final response = await _dio.get('/api/reports/region-balances');
      return (response.data as List)
          .map((row) => RegionBalance.fromJson(row))
          .toList();
    });
  }

  Future<List<RegionKassaReconciliation>> getRegionKassaReconciliation() {
    return _run(() async {
      final response =
          await _dio.get('/api/reports/region-kassa-reconciliation');
      return (response.data as List)
          .map((row) => RegionKassaReconciliation.fromJson(row))
          .toList();
    });
  }

  Future<List<CounterpartyBalance>> getCounterpartyBalances() {
    return _run(() async {
      final response = await _dio.get('/api/reports/counterparty-balances');
      return (response.data as List)
          .map((row) => CounterpartyBalance.fromJson(row))
          .toList();
    });
  }

  Future<List<ProductStockLot>> getProductStockReport() {
    return _run(() async {
      final response = await _dio.get('/api/reports/product-stock');
      return (response.data as List)
          .map((row) => ProductStockLot.fromJson(row))
          .toList();
    });
  }

  // ---------- Hujjatlar: Konvertatsiya ----------

  Future<List<CashConversion>> getCashConversions() {
    return _run(() async {
      final response = await _dio.get('/api/cash-conversions');
      return (response.data as List)
          .map((row) => CashConversion.fromJson(row))
          .toList();
    });
  }

  Future<void> createCashConversion(Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.post('/api/cash-conversions', data: payload);
    });
  }

  Future<void> updateCashConversion(int id, Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.put('/api/cash-conversions/$id', data: payload);
    });
  }

  Future<void> deleteCashConversion(int id) {
    return _run(() async {
      await _dio.delete('/api/cash-conversions/$id');
    });
  }

  // ---------- Hujjatlar: Ichki o'tkazma ----------

  Future<List<RegionTransfer>> getRegionTransfers() {
    return _run(() async {
      final response = await _dio.get('/api/region-transfers');
      return (response.data as List)
          .map((row) => RegionTransfer.fromJson(row))
          .toList();
    });
  }

  Future<void> createRegionTransfer(Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.post('/api/region-transfers', data: payload);
    });
  }

  Future<void> updateRegionTransfer(int id, Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.put('/api/region-transfers/$id', data: payload);
    });
  }

  Future<void> deleteRegionTransfer(int id) {
    return _run(() async {
      await _dio.delete('/api/region-transfers/$id');
    });
  }

  // ---------- Hujjatlar: Foyda taqsimoti ----------

  Future<List<ProfitDistribution>> getProfitDistributions() {
    return _run(() async {
      final response = await _dio.get('/api/profit-distributions');
      return (response.data as List)
          .map((row) => ProfitDistribution.fromJson(row))
          .toList();
    });
  }

  /// [regionId]+[asOfDate] scope the calculation to just that Hudud's
  /// still-undistributed period (mirrors the web form's "Yuklash" button) -
  /// omitting both instead returns the same whole-scope total shown on
  /// Balans > Ustav (server.js's computeEquityComponents is the shared
  /// source for both).
  Future<List<ProfitDistributionPending>> getProfitDistributionPending(
      {int? regionId, String? asOfDate}) {
    return _run(() async {
      final response =
          await _dio.get('/api/profit-distributions/pending', queryParameters: {
        if (regionId != null) 'regionId': regionId,
        if (asOfDate != null) 'asOfDate': asOfDate,
      });
      return (response.data as List)
          .map((row) => ProfitDistributionPending.fromJson(row))
          .toList();
    });
  }

  Future<List<ProfitDistributionItem>> getProfitDistributionItems(int id) {
    return _run(() async {
      final response = await _dio.get('/api/profit-distributions/$id/items');
      return (response.data as List)
          .map((row) => ProfitDistributionItem.fromJson(row))
          .toList();
    });
  }

  Future<void> createProfitDistribution(Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.post('/api/profit-distributions', data: payload);
    });
  }

  Future<void> updateProfitDistribution(int id, Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.put('/api/profit-distributions/$id', data: payload);
    });
  }

  Future<void> deleteProfitDistribution(int id) {
    return _run(() async {
      await _dio.delete('/api/profit-distributions/$id');
    });
  }

  // ---------- Hujjatlar: Investor o'zaro hisobi ----------

  Future<List<InvestorOffset>> getInvestorOffsets() {
    return _run(() async {
      final response = await _dio.get('/api/investor-offsets');
      return (response.data as List)
          .map((row) => InvestorOffset.fromJson(row))
          .toList();
    });
  }

  Future<void> createInvestorOffset(Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.post('/api/investor-offsets', data: payload);
    });
  }

  Future<void> updateInvestorOffset(int id, Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.put('/api/investor-offsets/$id', data: payload);
    });
  }

  Future<void> deleteInvestorOffset(int id) {
    return _run(() async {
      await _dio.delete('/api/investor-offsets/$id');
    });
  }

  // ---------- Hujjatlar: Boshlang'ich holat > Investor boshlang'ich qoldig'i ----------

  Future<List<InvestorOpeningBalance>> getInvestorOpeningBalances() {
    return _run(() async {
      final response = await _dio.get('/api/investor-opening-balances');
      return (response.data as List)
          .map((row) => InvestorOpeningBalance.fromJson(row))
          .toList();
    });
  }

  Future<void> createInvestorOpeningBalance(Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.post('/api/investor-opening-balances', data: payload);
    });
  }

  Future<void> updateInvestorOpeningBalance(
      int id, Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.put('/api/investor-opening-balances/$id', data: payload);
    });
  }

  Future<void> deleteInvestorOpeningBalance(int id) {
    return _run(() async {
      await _dio.delete('/api/investor-opening-balances/$id');
    });
  }

  // ---------- Hujjatlar: Asosiy vosita sotib olish ----------

  Future<List<FixedAssetPurchase>> getFixedAssetPurchases() {
    return _run(() async {
      final response = await _dio.get('/api/fixed-asset-purchases');
      return (response.data as List)
          .map((row) => FixedAssetPurchase.fromJson(row))
          .toList();
    });
  }

  Future<void> createFixedAssetPurchase(Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.post('/api/fixed-asset-purchases', data: payload);
    });
  }

  Future<void> updateFixedAssetPurchase(int id, Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.put('/api/fixed-asset-purchases/$id', data: payload);
    });
  }

  Future<void> deleteFixedAssetPurchase(int id) {
    return _run(() async {
      await _dio.delete('/api/fixed-asset-purchases/$id');
    });
  }

  // ---------- Ma'lumotlar: Valyuta > Kurs ----------

  Future<List<CurrencyRate>> getCurrencyRates() {
    return _run(() async {
      final response = await _dio.get('/api/currency-rates');
      return (response.data as List)
          .map((row) => CurrencyRate.fromJson(row))
          .toList();
    });
  }

  Future<void> createCurrencyRate(Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.post('/api/currency-rates', data: payload);
    });
  }

  Future<void> updateCurrencyRate(int id, Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.put('/api/currency-rates/$id', data: payload);
    });
  }

  Future<void> deleteCurrencyRate(int id) {
    return _run(() async {
      await _dio.delete('/api/currency-rates/$id');
    });
  }

  // ---------- Hujjatlar: Boshlang'ich holat > Asosiy vosita boshlang'ich qoldig'i ----------

  Future<List<FixedAssetOpeningBalance>> getFixedAssetOpeningBalances() {
    return _run(() async {
      final response = await _dio.get('/api/fixed-asset-opening-balances');
      return (response.data as List)
          .map((row) => FixedAssetOpeningBalance.fromJson(row))
          .toList();
    });
  }

  Future<void> createFixedAssetOpeningBalance(Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.post('/api/fixed-asset-opening-balances', data: payload);
    });
  }

  Future<void> updateFixedAssetOpeningBalance(
      int id, Map<String, dynamic> payload) {
    return _run(() async {
      await _dio.put('/api/fixed-asset-opening-balances/$id', data: payload);
    });
  }

  Future<void> deleteFixedAssetOpeningBalance(int id) {
    return _run(() async {
      await _dio.delete('/api/fixed-asset-opening-balances/$id');
    });
  }
}
