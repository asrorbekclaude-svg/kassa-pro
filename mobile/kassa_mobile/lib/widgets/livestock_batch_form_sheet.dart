import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api_client.dart';
import '../format.dart';
import '../models/models.dart';
import '../screens/livestock_animals_screen.dart';
import 'org_cascade_fields.dart';

const _grazingSessionLabels = {
  'ertalab': 'Ertalabki boquv',
  'kechqurun': 'Kechki boquv'
};

/// Add/edit form for Hujjatlar > Chorvachilik > Partiya (livestock batch).
/// When editing an existing batch, also shows the stats/close-reopen/
/// grazing-log panel - mirrors the web app's renderLivestockBatchSummary.
class LivestockBatchFormSheet extends StatefulWidget {
  final LivestockBatch? existing;
  final int? defaultRegionId;

  const LivestockBatchFormSheet(
      {super.key, this.existing, this.defaultRegionId});

  @override
  State<LivestockBatchFormSheet> createState() =>
      _LivestockBatchFormSheetState();
}

class _LivestockBatchFormSheetState extends State<LivestockBatchFormSheet> {
  final _formKey = GlobalKey<FormState>();
  DateTime _date = DateTime.now();
  int? _regionId;
  int? _branchId;
  int? _warehouseId;
  int? _supplierId;
  int? _currencyId;
  String _batchType = 'yaylov';
  final _animalNameController = TextEditingController();
  final _headCountController = TextEditingController();
  final _priceController = TextEditingController();
  final _amountController = TextEditingController();
  final _noteController = TextEditingController();

  /// Bosh narxi <-> Summasi bir-biridan hisoblanadi; biri o'zgarganda
  /// ikkinchisini yozish yana listener'ni uyg'otmasligi uchun qulf.
  bool _syncingMoney = false;

  List<NamedItem> _warehouses = [];
  List<NamedItem> _suppliers = [];
  List<NamedItem> _currencies = [];
  List<NamedItem> _branches = [];

  /// Partiya narxi hujjat valyutasida kiritiladi, lekin KOMPANIYA
  /// valyutasidagi qiymati ham saqlanadi (`purchase_*_base`). Bu yerdagi
  /// kurs faqat KO'RSATISH uchun - yakuniy qiymatni server hisoblab
  /// muzlatadi, ya'ni kurs keyin o'zgarsa ham tannarx o'zgarmaydi.
  List<CurrencyRate> _currencyRates = [];
  final _exchangeRateController = TextEditingController(text: '1');

  /// True bo'lsa, _exchangeRateController'dagi son "1 [kompaniya valyutasi]
  /// = ? [hujjat valyutasi]" ma'nosini bildiradi (aks holda teskarisi).
  /// Maydonda har doim "katta son" ko'rsatiladi - Mahsulot kirimidagi bilan
  /// bir xil mantiq (qarang: GoodsReceiptFormSheet > _rateInverted).
  bool _rateInverted = false;

  bool _loading = true;
  bool _saving = false;
  String? _error;

  Map<String, dynamic>? _summary;
  bool _summaryLoading = false;
  bool _togglingStatus = false;
  DateTime _grazingDate = DateTime.now();
  String _grazingSession = 'ertalab';
  final _grazingHoursController = TextEditingController();
  final _grazingHerdersController = TextEditingController();
  bool _addingGrazingLog = false;

  bool get _isEditing => widget.existing != null;

  /// Mirrors the web app's `warehouses.filter(w => w.warehouse_type ===
  /// 'partiya')` (app.js:6633) - a livestock batch can only live in a
  /// 'partiya'-type warehouse, never a 'tovar' (goods) one.
  List<NamedItem> get _warehouseOptions => _warehouses
      .where((w) => w.parentId == _regionId && w.warehouseType == 'partiya')
      .toList();

  /// Selected Filial's own Yo'nalish - narrows the Ta'minotchi picker below,
  /// mirroring the web app's filterByDirection (app.js:6634).
  int? get _branchDirectionId {
    for (final b in _branches) {
      if (b.id == _branchId) return b.directionId;
    }
    return null;
  }

  List<NamedItem> get _supplierOptions {
    final base = filterByDirection(_suppliers, _branchDirectionId);
    final withCurrent =
        (_supplierId == null || base.any((s) => s.id == _supplierId))
            ? base
            : [...base, ..._suppliers.where((s) => s.id == _supplierId)];
    return passiveOptions(withCurrent, _supplierId);
  }

  @override
  void initState() {
    super.initState();
    _load();
    _headCountController.addListener(_syncAmountFromPrice);
    _priceController.addListener(_syncAmountFromPrice);
    _amountController.addListener(_syncPriceFromAmount);
  }

  @override
  void dispose() {
    _animalNameController.dispose();
    _headCountController.dispose();
    _priceController.dispose();
    _amountController.dispose();
    _noteController.dispose();
    _exchangeRateController.dispose();
    _grazingHoursController.dispose();
    _grazingHerdersController.dispose();
    super.dispose();
  }

  /// So'm -> dollar kursi 0.00008333 bo'lgani uchun kurs 8 xonagacha
  /// ko'rsatiladi (serverdagi NUMERIC(18,8) bilan bir xil).
  String _formatRate(double value) {
    var text = value.toStringAsFixed(8);
    if (text.contains('.')) {
      text = text.replaceFirst(RegExp(r'0+$'), '');
      text = text.replaceFirst(RegExp(r'\.$'), '');
    }
    return text;
  }

  String _currencyCode(int? currencyId) {
    if (currencyId == null) return 'valyuta';
    for (final currency in _currencies) {
      if (currency.id == currencyId) {
        return RegExp(r'\(([A-Z]{3})\)').firstMatch(currency.name)?.group(1) ??
            currency.name;
      }
    }
    return 'valyuta';
  }

  /// "1 hujjat valyutasi = _baseRate kompaniya valyutasi" - HAQIQIY qiymat
  /// (livestock_batches.exchange_rate'ga aynan shu yuboriladi), maydonda
  /// _rateInverted bo'lsa teskarisi ko'rsatilgan bo'lishi mumkin.
  double get _baseRate {
    final parsed =
        double.tryParse(_exchangeRateController.text.replaceAll(',', '.'));
    final double shown = (parsed != null && parsed > 0) ? parsed : 1;
    return _rateInverted ? 1 / shown : shown;
  }

  /// Hujjat valyutasi kompaniya valyutasining O'ZI bo'lsa qo'shimcha maydon
  /// ko'rsatilmaydi - u aynan bir xil raqamni takrorlagan bo'lardi.
  bool get _showBaseFields =>
      appBaseCurrencyId != null &&
      _currencyId != null &&
      _currencyId != appBaseCurrencyId;

  /// Kursni "Kurs" ro'yxatidan (hujjat sanasiga eng yaqin) o'zi to'ldiradi;
  /// qo'lda tuzatsa ham bo'ladi, umuman yubormasa server o'zi topadi. Ikkala
  /// yo'nalish ham currencyRates ro'yxatidan ALOHIDA so'raladi (biri
  /// ikkinchisini 1/x qilib emas) - shunda "katta" tomon aynan saqlangan
  /// kursning o'zi bo'lib chiqadi.
  void _refreshRate() {
    final currencyId = _currencyId;
    final baseCurrencyId = appBaseCurrencyId;
    if (currencyId == null) return;
    if (baseCurrencyId == null || currencyId == baseCurrencyId) {
      _rateInverted = false;
      _exchangeRateController.text = '1';
      return;
    }
    final docToBase = convertWithCurrencyRates(
        _currencyRates, 1, currencyId, baseCurrencyId, _date);
    final baseToDoc = convertWithCurrencyRates(
        _currencyRates, 1, baseCurrencyId, currencyId, _date);
    _rateInverted = docToBase != null && docToBase < 1 && baseToDoc != null;
    final shown = _rateInverted ? baseToDoc : docToBase;
    if (shown != null) _exchangeRateController.text = _formatRate(shown);
  }

  Future<void> _load() async {
    try {
      final results = await Future.wait([
        ApiClient.instance.getLookup('warehouses'),
        ApiClient.instance.getSuppliers(),
        ApiClient.instance.getLookup('currencies'),
        ApiClient.instance.getLookup('branches'),
        // Kursni o'zi to'ldirib berish uchun; kelmasa forma baribir ishlaydi.
        ApiClient.instance.getCurrencyRates().catchError((_) => <CurrencyRate>[]),
      ]);
      _warehouses = results[0] as List<NamedItem>;
      _suppliers = results[1] as List<NamedItem>;
      _currencies = results[2] as List<NamedItem>;
      _branches = results[3] as List<NamedItem>;
      _currencyRates = results[4] as List<CurrencyRate>;

      final existing = widget.existing;
      if (existing != null) {
        _date = existing.transactionDate;
        _regionId = existing.regionId;
        _warehouseId = existing.warehouseId;
        _supplierId = existing.supplierId;
        _currencyId = existing.currencyId;
        _batchType = existing.batchType.isEmpty ? 'yaylov' : existing.batchType;
        _animalNameController.text = existing.animalName;
        // Saqlangan narx va summa aynan bazadagidek ko'rinishi uchun ular
        // to'ldirilayotganda o'zaro qayta hisoblash o'chirib turiladi.
        _syncingMoney = true;
        _headCountController.text = existing.headCount.toString();
        _priceController.text = _moneyInputText(existing.purchasePrice);
        _amountController.text = _moneyInputText(existing.purchaseAmount);
        _syncingMoney = false;
        // Tahrirlashda hujjatning O'Z kursi qoladi - qayta topilmaydi, aks
        // holda tarixiy tannarx bugungi kursga siljib ketardi. Haqiqiy qiymat
        // to'g'ridan-to'g'ri olinadi, faqat ko'rsatish uchun kerak bo'lsa
        // (kichik son bo'lsa) teskari qilinadi.
        _rateInverted =
            existing.exchangeRate > 0 && existing.exchangeRate < 1;
        _exchangeRateController.text = _formatRate(
            _rateInverted ? 1 / existing.exchangeRate : existing.exchangeRate);
        _noteController.text = existing.note ?? '';
      } else {
        _regionId = widget.defaultRegionId;
      }
    } catch (error) {
      _error = '$error';
    } finally {
      if (mounted) setState(() => _loading = false);
    }
    if (_isEditing) await _loadSummary();
  }

  /// Butun son bo'lsa kasrsiz, aks holda 2 xonagacha - klaviaturada qayta
  /// tahrirlash uchun qulay bo'lgan sodda ko'rinish (guruh ajratgichsiz).
  String _moneyInputText(double value) {
    if (value <= 0) return '';
    final rounded = (value * 100).round() / 100;
    return rounded == rounded.roundToDouble()
        ? rounded.toStringAsFixed(0)
        : rounded.toStringAsFixed(2);
  }

  double _parseMoney(String text) =>
      double.tryParse(text.trim().replaceAll(' ', '').replaceAll(',', '.')) ??
      0;

  void _syncAmountFromPrice() {
    if (_syncingMoney) return;
    _syncingMoney = true;
    final headCount = int.tryParse(_headCountController.text.trim()) ?? 0;
    final price = _parseMoney(_priceController.text);
    _amountController.text =
        (headCount > 0 && price > 0) ? _moneyInputText(headCount * price) : '';
    _syncingMoney = false;
  }

  void _syncPriceFromAmount() {
    if (_syncingMoney) return;
    _syncingMoney = true;
    final headCount = int.tryParse(_headCountController.text.trim()) ?? 0;
    final amount = _parseMoney(_amountController.text);
    _priceController.text =
        (headCount > 0 && amount > 0) ? _moneyInputText(amount / headCount) : '';
    _syncingMoney = false;
  }

  Future<void> _loadSummary() async {
    setState(() => _summaryLoading = true);
    try {
      final summary = await ApiClient.instance
          .getLivestockBatchSummary(widget.existing!.id);
      if (mounted) setState(() => _summary = summary);
    } catch (_) {
      // Non-critical - the edit form itself still works without the panel.
    } finally {
      if (mounted) setState(() => _summaryLoading = false);
    }
  }

  Future<void> _toggleStatus() async {
    final summary = _summary;
    if (summary == null) return;
    final status = (summary['batch'] as Map)['status'] as String;
    setState(() => _togglingStatus = true);
    try {
      if (status == 'closed') {
        await ApiClient.instance.reopenLivestockBatch(widget.existing!.id);
      } else {
        await ApiClient.instance.closeLivestockBatch(widget.existing!.id);
      }
      await _loadSummary();
    } on ApiException catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(error.message)));
      }
    } finally {
      if (mounted) setState(() => _togglingStatus = false);
    }
  }

  Future<void> _pickGrazingDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _grazingDate,
      firstDate: DateTime(2020),
      lastDate: DateTime(2100),
    );
    if (picked != null) setState(() => _grazingDate = picked);
  }

  Future<void> _addGrazingLog() async {
    final hours =
        double.tryParse(_grazingHoursController.text.replaceAll(',', '.'));
    if (hours == null || hours <= 0) return;
    final herderNames = _grazingHerdersController.text
        .split(',')
        .map((s) => s.trim())
        .where((s) => s.isNotEmpty)
        .toList();

    setState(() => _addingGrazingLog = true);
    try {
      await ApiClient.instance.createLivestockGrazingLog({
        'batchId': widget.existing!.id,
        'logDate': DateFormat('yyyy-MM-dd').format(_grazingDate),
        'session': _grazingSession,
        'hours': hours,
        'herderNames': herderNames,
      });
      _grazingHoursController.clear();
      _grazingHerdersController.clear();
      await _loadSummary();
    } on ApiException catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(error.message)));
      }
    } finally {
      if (mounted) setState(() => _addingGrazingLog = false);
    }
  }

  Future<void> _pickDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _date,
      firstDate: DateTime(2020),
      lastDate: DateTime(2100),
    );
    if (picked != null) {
      setState(() {
        _date = picked;
        // Kurs sanaga bog'liq - sana o'zgarsa qayta topiladi. Tahrirlashda
        // hujjatning o'z kursi saqlanib qoladi.
        if (!_isEditing) _refreshRate();
      });
    }
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() {
      _saving = true;
      _error = null;
    });

    final payload = {
      'transactionDate': DateFormat('yyyy-MM-dd').format(_date),
      'warehouseId': _warehouseId,
      'regionId': _regionId,
      'supplierId': _supplierId,
      'currencyId': _currencyId,
      'animalName': _animalNameController.text.trim(),
      'batchType': _batchType,
      'headCount': int.parse(_headCountController.text),
      'purchasePrice': _parseMoney(_priceController.text),
      'purchaseAmount': _parseMoney(_amountController.text),
      'exchangeRate': _baseRate,
      'note': _noteController.text.trim().isEmpty
          ? null
          : _noteController.text.trim(),
    };

    try {
      if (_isEditing) {
        await ApiClient.instance
            .updateLivestockBatch(widget.existing!.id, payload);
      } else {
        await ApiClient.instance.createLivestockBatch(payload);
      }
      if (mounted) Navigator.of(context).pop(true);
    } on ApiException catch (error) {
      setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const SizedBox(
          height: 220, child: Center(child: CircularProgressIndicator()));
    }

    return Padding(
      padding: EdgeInsets.only(
        left: 20,
        right: 20,
        top: 20,
        bottom: MediaQuery.of(context).viewInsets.bottom + 20,
      ),
      child: Form(
        key: _formKey,
        autovalidateMode: AutovalidateMode.onUserInteraction,
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                _isEditing ? 'Partiya — tahrirlash' : "Partiya qo'shish",
                style:
                    const TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
              ),
              if (widget.existing?.invoiceNumber != null) ...[
                const SizedBox(height: 12),
                InputDecorator(
                  decoration: const InputDecoration(
                      labelText: 'Faktura raqami',
                      prefixIcon: Icon(Icons.confirmation_number_outlined)),
                  child: Text('№${widget.existing!.invoiceNumber}'),
                ),
              ],
              const SizedBox(height: 16),
              InkWell(
                onTap: _pickDate,
                child: InputDecorator(
                  decoration: const InputDecoration(
                      labelText: 'Sana',
                      prefixIcon: Icon(Icons.calendar_today_rounded)),
                  child: Text(DateFormat('dd.MM.yyyy').format(_date)),
                ),
              ),
              const SizedBox(height: 12),
              OrgCascadeFields(
                regionId: _regionId,
                defaultRegionId: widget.defaultRegionId,
                onRegionChanged: (value) => setState(() {
                  _regionId = value;
                  _warehouseId = null;
                }),
                onBranchChanged: (value) =>
                    setState(() => _branchId = value),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<int>(
                initialValue: _warehouseId,
                isExpanded: true,
                decoration: const InputDecoration(
                    labelText: 'Partiya ombori',
                    prefixIcon: Icon(Icons.warehouse_rounded)),
                items: _warehouseOptions
                    .map((w) =>
                        DropdownMenuItem(value: w.id, child: Text(w.name)))
                    .toList(),
                onChanged: _regionId == null
                    ? null
                    : (value) => setState(() => _warehouseId = value),
                validator: (value) =>
                    value == null ? 'Ombor tanlanishi shart.' : null,
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<int>(
                initialValue: _supplierId,
                isExpanded: true,
                decoration: const InputDecoration(
                    labelText: 'Yuk beruvchi',
                    prefixIcon: Icon(Icons.local_shipping_rounded)),
                items: _supplierOptions
                    .map((s) =>
                        DropdownMenuItem(value: s.id, child: Text(s.name)))
                    .toList(),
                onChanged: (value) => setState(() => _supplierId = value),
                validator: (value) =>
                    value == null ? 'Yuk beruvchi tanlanishi shart.' : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _animalNameController,
                decoration: const InputDecoration(
                    labelText: 'Hayvon turi/nomi',
                    prefixIcon: Icon(Icons.pets_rounded)),
                validator: (value) => (value == null || value.trim().isEmpty)
                    ? 'Hayvon nomi kiritilishi shart.'
                    : null,
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: _batchType,
                isExpanded: true,
                decoration: const InputDecoration(
                    labelText: 'Partiya turi',
                    prefixIcon: Icon(Icons.category_rounded)),
                items: const [
                  DropdownMenuItem(value: 'yaylov', child: Text('Yaylov')),
                  DropdownMenuItem(value: 'maxsus', child: Text('Maxsus')),
                ],
                onChanged: (value) =>
                    setState(() => _batchType = value ?? 'yaylov'),
                validator: (value) =>
                    value == null ? 'Partiya turi tanlanishi shart.' : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _headCountController,
                decoration: const InputDecoration(
                    labelText: 'Bosh soni',
                    prefixIcon: Icon(Icons.numbers_rounded)),
                keyboardType: TextInputType.number,
                validator: (value) {
                  final n = int.tryParse(value ?? '');
                  return (n == null || n < 1)
                      ? 'Bosh soni noto‘g‘ri kiritildi.'
                      : null;
                },
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<int>(
                initialValue: _currencyId,
                isExpanded: true,
                decoration: const InputDecoration(
                    labelText: 'Valyuta',
                    prefixIcon: Icon(Icons.attach_money_rounded)),
                items: _currencies
                    .map((c) =>
                        DropdownMenuItem(value: c.id, child: Text(c.name)))
                    .toList(),
                onChanged: (value) => setState(() {
                  _currencyId = value;
                  if (!_isEditing) _refreshRate();
                }),
                validator: (value) =>
                    value == null ? 'Valyuta tanlanishi shart.' : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _exchangeRateController,
                decoration: InputDecoration(
                    // Yorliqning o'zi yo'nalishni aytib turadi, aks holda
                    // kursni teskari tomonga kiritib yuborish oson.
                    labelText: appBaseCurrencyName == null
                        ? 'Kurs'
                        : (_rateInverted
                            ? 'Kurs (1 ${_currencyCode(appBaseCurrencyId)} = ? '
                                '${_currencyCode(_currencyId)})'
                            : 'Kurs (1 ${_currencyCode(_currencyId)} = ? '
                                '${_currencyCode(appBaseCurrencyId)})'),
                    prefixIcon: const Icon(Icons.currency_exchange_rounded)),
                keyboardType:
                    const TextInputType.numberWithOptions(decimal: true),
                onChanged: (_) => setState(() {}),
                validator: (value) {
                  final rate =
                      double.tryParse((value ?? '').replaceAll(',', '.'));
                  return (rate == null || rate <= 0)
                      ? 'Kurs noto‘g‘ri kiritildi.'
                      : null;
                },
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _priceController,
                decoration: const InputDecoration(
                    labelText: 'Bosh narxi',
                    prefixIcon: Icon(Icons.sell_outlined)),
                keyboardType:
                    const TextInputType.numberWithOptions(decimal: true),
                validator: (value) {
                  final amount = _parseMoney(value ?? '');
                  return amount <= 0
                      ? 'Bosh narxi noto‘g‘ri kiritildi.'
                      : null;
                },
              ),
              const SizedBox(height: 12),
              // Summani to'g'ridan-to'g'ri yozish mumkin - bosh narxi undan
              // avtomatik hisoblanadi (va aksincha).
              TextFormField(
                controller: _amountController,
                decoration: const InputDecoration(
                    labelText: 'Summasi',
                    prefixIcon: Icon(Icons.functions_rounded)),
                keyboardType:
                    const TextInputType.numberWithOptions(decimal: true),
                validator: (value) {
                  final amount = _parseMoney(value ?? '');
                  return amount <= 0 ? 'Summasi noto‘g‘ri kiritildi.' : null;
                },
                onChanged: (_) => setState(() {}),
              ),
              // Kompaniya valyutasidagi qiymat - faqat ko'rsatish uchun,
              // saqlanganda server o'zi hisoblab muzlatadi.
              if (_showBaseFields) ...[
                const SizedBox(height: 12),
                InputDecorator(
                  decoration: InputDecoration(
                      labelText:
                          'Summasi (${_currencyCode(appBaseCurrencyId)})'),
                  child: Text(
                      appAmountFormat
                          .format(_parseMoney(_amountController.text) * _baseRate),
                      style: const TextStyle(fontWeight: FontWeight.bold)),
                ),
              ],
              const SizedBox(height: 12),
              TextFormField(
                controller: _noteController,
                decoration: const InputDecoration(
                    labelText: 'Izoh', prefixIcon: Icon(Icons.notes_rounded)),
              ),
              if (_isEditing) ...[
                const SizedBox(height: 12),
                OutlinedButton.icon(
                  onPressed: () => Navigator.of(context).push(MaterialPageRoute(
                      builder: (_) =>
                          LivestockAnimalsScreen(batch: widget.existing!))),
                  icon: const Icon(Icons.tag_rounded),
                  label: const Text('Hayvonlar (raqam bo\'yicha)'),
                ),
              ],
              if (_isEditing) _buildSummaryPanel(context),
              if (_error != null) ...[
                const SizedBox(height: 12),
                Text(_error!,
                    style: const TextStyle(
                        color: Colors.red, fontWeight: FontWeight.w600)),
              ],
              const SizedBox(height: 20),
              FilledButton(
                onPressed: _saving ? null : _save,
                style: FilledButton.styleFrom(
                    padding: const EdgeInsets.symmetric(vertical: 16)),
                child: _saving
                    ? const SizedBox(
                        width: 20,
                        height: 20,
                        child: CircularProgressIndicator(strokeWidth: 2))
                    : const Text('Saqlash'),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildSummaryPanel(BuildContext context) {
    const amountFormat = appAmountFormat;
    if (_summaryLoading && _summary == null) {
      return const Padding(
        padding: EdgeInsets.only(top: 16),
        child: Center(child: CircularProgressIndicator()),
      );
    }
    final summary = _summary;
    if (summary == null) return const SizedBox.shrink();

    final batch = summary['batch'] as Map<String, dynamic>;
    final expenseRows = [
      ...(summary['expenseBreakdown'] as List),
      ...(summary['productExpenseBreakdown'] as List),
    ];
    final grazingLogs = summary['grazingLogs'] as List? ?? [];
    final isClosed = batch['status'] == 'closed';

    String money(dynamic v) => amountFormat.format(double.parse(v.toString()));

    return Container(
      margin: const EdgeInsets.only(top: 16),
      padding: const EdgeInsets.only(top: 12),
      decoration: BoxDecoration(
          border:
              Border(top: BorderSide(color: Theme.of(context).dividerColor))),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Text('Statistika',
              style: TextStyle(fontWeight: FontWeight.bold, fontSize: 13)),
          const SizedBox(height: 6),
          Text('Hayvon tannarxi: ${money(summary['animalCost'])}'),
          for (final row in expenseRows)
            Text('${row['label']}: ${money(row['amount'])}'),
          Text(
              'Jami xarajat: ${money(summary['totalExpense'])} (bosh boshiga ${money(summary['expensePerHead'])})',
              style: const TextStyle(fontWeight: FontWeight.w700)),
          Text(
              'Sotuv: ${money(summary['totalSale'])} (bosh boshiga ${money(summary['salePerHead'])})'),
          Text(
              "Holati: ${isClosed ? 'Yopilgan' : 'Aktiv'} · Qolgan bosh: ${batch['remaining_head_count']}"),
          const SizedBox(height: 8),
          OutlinedButton(
            onPressed: _togglingStatus ? null : _toggleStatus,
            child: _togglingStatus
                ? const SizedBox(
                    width: 16,
                    height: 16,
                    child: CircularProgressIndicator(strokeWidth: 2))
                : Text(isClosed ? 'Qayta ochish' : 'Partiyani yopish'),
          ),
          if (batch['batch_type'] == 'yaylov') ...[
            const SizedBox(height: 16),
            Text(
                "Yaylov kunlik boquv (Jami soat: ${summary['totalGrazingHours']})",
                style:
                    const TextStyle(fontWeight: FontWeight.bold, fontSize: 13)),
            const SizedBox(height: 6),
            for (final log in grazingLogs)
              Text(
                  '${DateFormat('dd.MM.yyyy').format(DateTime.parse(log['log_date'].toString()))} · '
                  '${_grazingSessionLabels[log['session']] ?? log['session']} · '
                  '${log['hours']} soat · ${(log['herders'] as List? ?? []).join(', ')}'),
            const SizedBox(height: 8),
            Row(
              children: [
                Expanded(
                  child: InkWell(
                    onTap: _pickGrazingDate,
                    child: InputDecorator(
                      decoration: const InputDecoration(labelText: 'Sana'),
                      child:
                          Text(DateFormat('dd.MM.yyyy').format(_grazingDate)),
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: DropdownButtonFormField<String>(
                    initialValue: _grazingSession,
                    isExpanded: true,
                    decoration: const InputDecoration(labelText: 'Vaqti'),
                    items: _grazingSessionLabels.entries
                        .map((e) => DropdownMenuItem(
                            value: e.key, child: Text(e.value)))
                        .toList(),
                    onChanged: (value) =>
                        setState(() => _grazingSession = value ?? 'ertalab'),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 8),
            Row(
              children: [
                Expanded(
                  child: TextFormField(
                    controller: _grazingHoursController,
                    decoration: const InputDecoration(labelText: 'Soat'),
                    keyboardType:
                        const TextInputType.numberWithOptions(decimal: true),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  flex: 2,
                  child: TextFormField(
                    controller: _grazingHerdersController,
                    decoration: const InputDecoration(
                        labelText: "Kimlar boqqan (vergul bilan)"),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 8),
            OutlinedButton(
              onPressed: _addingGrazingLog ? null : _addGrazingLog,
              child: _addingGrazingLog
                  ? const SizedBox(
                      width: 16,
                      height: 16,
                      child: CircularProgressIndicator(strokeWidth: 2))
                  : const Text("Kunlik yozuv qo'shish"),
            ),
          ],
        ],
      ),
    );
  }
}
