import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api_client.dart';
import '../format.dart';
import '../models/models.dart';
import '../theme.dart';
import 'inline_create_dialog.dart';

/// One editable "Mahsulotlar" table row. Purchase amount/sale price/sale
/// amount are display-only previews recomputed locally on every keystroke -
/// the server is the source of truth and recomputes them itself from
/// quantity/purchasePrice/markupPercent on save (see computeGoodsReceiptItems
/// in server.js), so a client rounding difference here is harmless.
class _ItemRow {
  /// Lets [_GoodsReceiptFormSheetState._addRow] scroll this specific card
  /// into view right after it's inserted, instead of leaving a newly added
  /// row off-screen below the fold.
  final GlobalKey key = GlobalKey();
  int? productId;
  final TextEditingController quantityController = TextEditingController();
  final TextEditingController purchasePriceController = TextEditingController();
  final TextEditingController markupController =
      TextEditingController(text: '0');

  double get quantity =>
      double.tryParse(quantityController.text.replaceAll(',', '.')) ?? 0;
  double get purchasePrice =>
      double.tryParse(purchasePriceController.text.replaceAll(',', '.')) ?? 0;
  double get markupPercent =>
      double.tryParse(markupController.text.replaceAll(',', '.')) ?? 0;
  double get purchaseAmount => quantity * purchasePrice;
  double get salePrice => purchasePrice + (purchasePrice * markupPercent / 100);
  double get saleAmount => quantity * salePrice;

  void dispose() {
    quantityController.dispose();
    purchasePriceController.dispose();
    markupController.dispose();
  }
}

/// Add/edit form for Hujjatlar > Mahsulot kirimi - a header (sana, filial ->
/// hudud -> ombor, yuk beruvchi, valyuta, kurs) plus a dynamic table of
/// product lines. Mirrors the web app's renderGoodsReceiptFormFields +
/// collectGoodsReceiptPayload one-for-one, including which values are
/// client-computed previews vs. server-authoritative.
class GoodsReceiptFormSheet extends StatefulWidget {
  final GoodsReceipt? existing;
  final UserAccount account;

  const GoodsReceiptFormSheet(
      {super.key, this.existing, required this.account});

  @override
  State<GoodsReceiptFormSheet> createState() => _GoodsReceiptFormSheetState();
}

class _GoodsReceiptFormSheetState extends State<GoodsReceiptFormSheet> {
  final _formKey = GlobalKey<FormState>();
  final _amountFormat = appAmountFormat;
  final _exchangeRateController = TextEditingController(text: '1');
  final _noteController = TextEditingController();

  DateTime _date = DateTime.now();
  int? _companyId;
  int? _branchId;
  int? _regionId;
  int? _warehouseId;
  int? _supplierId;
  int? _currencyId;

  List<NamedItem> _companies = [];
  List<NamedItem> _branches = [];
  List<NamedItem> _regions = [];
  List<NamedItem> _warehouses = [];
  List<NamedItem> _suppliers = [];
  List<NamedItem> _currencies = [];
  List<Product> _products = [];

  /// Narxlar hujjat valyutasida kiritiladi, lekin KOMPANIYA valyutasidagi
  /// qiymati ham saqlanadi (`*_base` ustunlar). Bu yerdagi ro'yxat/kurs
  /// faqat KO'RSATISH uchun - yakuniy qiymatni server hisoblab muzlatadi
  /// (computeGoodsReceiptItems), shuning uchun mayda yaxlitlash farqi zarar
  /// qilmaydi.
  List<CurrencyRate> _currencyRates = [];
  int? _baseCurrencyId;
  String? _baseCurrencyName;

  /// True bo'lsa, _exchangeRateController'dagi son "1 [kompaniya valyutasi]
  /// = ? [hujjat valyutasi]" ma'nosini bildiradi (aks holda teskarisi -
  /// standart holat). Maydonda har doim "katta son" ko'rsatiladi: masalan
  /// kompaniya valyutasi Dollar-yu hujjat So'mda bo'lsa, haqiqiy qiymat "1
  /// So'm = 0.00008333 Dollar" - buni na o'qib, na tekshirib bo'lmaydi.
  /// _baseRate getteri har doim HAQIQIY ("1 hujjat = ? kompaniya") qiymatni
  /// qaytaradi - serverga ham shu yuboriladi. Mirrors the web app's
  /// grRateInverted (app.js > renderGoodsReceiptFormFields).
  bool _rateInverted = false;

  final List<_ItemRow> _items = [];

  bool _loading = true;
  bool _saving = false;
  String? _error;

  bool get _isEditing => widget.existing != null;

  List<NamedItem> get _branchOptions => _companyId == null
      ? const []
      : _branches.where((b) => b.parentId == _companyId).toList();
  List<NamedItem> get _regionOptions =>
      _regions.where((r) => r.parentId == _branchId).toList();
  List<NamedItem> get _warehouseOptions =>
      _warehouses.where((w) => w.parentId == _regionId).toList();

  /// Selected Filial's own Yo'nalish - used to narrow the Mahsulotlar
  /// picker below to products tagged with that direction (mirrors the
  /// web app's filterByDirection used for suppliers/customers/expense
  /// types). Falls back to null (no filtering) if the branch has none.
  int? get _branchDirectionId {
    for (final b in _branches) {
      if (b.id == _branchId) return b.directionId;
    }
    return null;
  }

  /// Products tagged with the current Filial's direction; if none match
  /// (e.g. directions haven't been assigned yet), falls back to the full
  /// list so the picker is never left empty.
  List<Product> get _filteredProducts {
    final directionId = _branchDirectionId;
    if (directionId == null) return _products;
    final matched =
        _products.where((p) => p.directionIds.contains(directionId)).toList();
    return matched.isNotEmpty ? matched : _products;
  }

  /// A row's own already-selected product must always stay in its options
  /// list even if it falls outside the current direction filter (e.g. the
  /// Filial changed after the product was picked, or on an existing
  /// document) - otherwise DropdownButtonFormField would be handed a value
  /// that isn't among its items and throw.
  List<Product> _productOptionsFor(_ItemRow row) {
    final base = _filteredProducts;
    final withCurrent =
        (row.productId == null || base.any((p) => p.id == row.productId))
            ? base
            : [
                ...base,
                ..._products.where((p) => p.id == row.productId),
              ];
    return passiveOptions(withCurrent, row.productId);
  }

  double get _total =>
      _items.fold<double>(0, (sum, row) => sum + row.purchaseAmount);

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _exchangeRateController.dispose();
    _noteController.dispose();
    for (final row in _items) {
      row.dispose();
    }
    super.dispose();
  }

  String _formatQuantity(double value) =>
      value == value.roundToDouble() ? value.toInt().toString() : '$value';

  /// So'm -> dollar kursi 0.00008333 bo'lgani uchun kurs 8 xonagacha
  /// ko'rsatiladi (serverdagi NUMERIC(18,8) bilan bir xil), keraksiz nollar
  /// esa kesib tashlanadi.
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
  /// (goods_receipts.exchange_rate'ga aynan shu yuboriladi), maydonda
  /// _rateInverted bo'lsa teskarisi ko'rsatilgan bo'lishi mumkin. Bo'sh yoki
  /// noto'g'ri kiritilgan bo'lsa 1 - ko'rsatilayotgan raqam yo'qolib
  /// qolmasligi uchun.
  double get _baseRate {
    final parsed =
        double.tryParse(_exchangeRateController.text.replaceAll(',', '.'));
    final double shown = (parsed != null && parsed > 0) ? parsed : 1;
    return _rateInverted ? 1 / shown : shown;
  }

  /// Hujjat valyutasi kompaniya valyutasining O'ZI bo'lsa qo'shimcha ustun
  /// ko'rsatilmaydi - u aynan bir xil raqamni takrorlagan bo'lardi.
  bool get _showBaseColumns =>
      _baseCurrencyId != null &&
      _currencyId != null &&
      _currencyId != _baseCurrencyId;

  /// Kursni "Kurs" ro'yxatidan (hujjat sanasiga eng yaqin) o'zi to'ldiradi.
  /// Foydalanuvchi keyin qo'lda tuzatishi mumkin; umuman yubormasa ham server
  /// resolveBaseRate() orqali o'zi topadi. Ikkala yo'nalish ham
  /// currencyRates ro'yxatidan ALOHIDA so'raladi (biri ikkinchisini 1/x
  /// qilib emas) - shunda "katta" tomon aynan saqlangan kursning o'zi bo'lib
  /// chiqadi, suzuvchi nuqta dumlari paydo bo'lmaydi.
  void _refreshRate() {
    final currencyId = _currencyId;
    final baseCurrencyId = _baseCurrencyId;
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

  _ItemRow _newRow(
      {int? productId,
      double? quantity,
      double? purchasePrice,
      double? markupPercent}) {
    final row = _ItemRow();
    if (productId != null) row.productId = productId;
    if (quantity != null) {
      row.quantityController.text = _formatQuantity(quantity);
    }
    if (purchasePrice != null) {
      row.purchasePriceController.text = purchasePrice.toStringAsFixed(0);
    }
    if (markupPercent != null) {
      row.markupController.text = _formatQuantity(markupPercent);
    }
    return row;
  }

  Future<void> _load() async {
    try {
      final results = await Future.wait([
        ApiClient.instance.getLookup('companies'),
        ApiClient.instance.getLookup('branches'),
        ApiClient.instance.getLookup('regions'),
        ApiClient.instance.getLookup('warehouses'),
        ApiClient.instance.getSuppliers(),
        ApiClient.instance.getLookup('currencies'),
        ApiClient.instance.getProducts(),
        // Kursni o'zi to'ldirib berish uchun. Kelmasa ham forma ishlaydi -
        // foydalanuvchi kursni qo'lda kiritadi, kiritmasa server o'zi topadi.
        ApiClient.instance.getCurrencyRates().catchError((_) => <CurrencyRate>[]),
      ]);
      _companies = results[0] as List<NamedItem>;
      _branches = results[1] as List<NamedItem>;
      _regions = results[2] as List<NamedItem>;
      _warehouses = results[3] as List<NamedItem>;
      _suppliers = results[4] as List<NamedItem>;
      _currencies = results[5] as List<NamedItem>;
      _products = results[6] as List<Product>;
      _currencyRates = results[7] as List<CurrencyRate>;
      _baseCurrencyId = appBaseCurrencyId;
      _baseCurrencyName = appBaseCurrencyName;

      final existing = widget.existing;
      if (existing != null) {
        _date = existing.transactionDate;
        _branchId = existing.branchId;
        _regionId = existing.regionId;
        _warehouseId = existing.warehouseId;
        _supplierId = existing.supplierId;
        _currencyId = existing.currencyId;
        // Tahrirlashda haqiqiy kurs bazadan aniq keladi - to'g'ridan-to'g'ri
        // olib, faqat ko'rsatish uchun kerak bo'lsa (kichik son bo'lsa)
        // teskari qilinadi.
        _rateInverted =
            existing.exchangeRate > 0 && existing.exchangeRate < 1;
        _exchangeRateController.text = _formatRate(
            _rateInverted ? 1 / existing.exchangeRate : existing.exchangeRate);
        _noteController.text = existing.note ?? '';
        _items.addAll(existing.items.map((item) => _newRow(
              productId: item.productId,
              quantity: item.quantity,
              purchasePrice: item.purchasePrice,
              markupPercent: item.markupPercent,
            )));
        for (final branch in _branches) {
          if (branch.id == _branchId) {
            _companyId = branch.parentId;
            break;
          }
        }
      } else {
        _companyId = widget.account.companyId;
        _branchId = widget.account.branchId;
        _regionId = widget.account.regionId;
        _warehouseId = widget.account.warehouseId;
      }
      if (_items.isEmpty) _items.add(_newRow());
    } catch (error) {
      _error = '$error';
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _createSupplierInline() async {
    final created = await showInlineCreateDialog(context, 'suppliers');
    if (created == null || !mounted) return;
    setState(() {
      _suppliers = [..._suppliers, created];
      _supplierId = created.id;
    });
  }

  Future<void> _createProductInline(_ItemRow row) async {
    final created = await showInlineCreateDialog(context, 'products');
    if (created == null || !mounted) return;
    setState(() {
      _products = [
        ..._products,
        Product(id: created.id, name: created.name, artikul: ''),
      ];
      row.productId = created.id;
    });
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
        // Kurs sanaga bog'liq - sana o'zgarsa qayta topiladi.
        _refreshRate();
      });
    }
  }

  /// Scrolls the freshly added card into view once it's laid out - without
  /// this, adding a 2nd/3rd product left the new (empty, unscrolled-to) row
  /// below the fold, forcing a manual scroll down to find it every time.
  void _addRow() {
    final newRow = _newRow();
    setState(() => _items.add(newRow));
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final rowContext = newRow.key.currentContext;
      if (rowContext != null) {
        Scrollable.ensureVisible(
          rowContext,
          duration: const Duration(milliseconds: 250),
          curve: Curves.easeOut,
          alignment: 0.1,
        );
      }
    });
  }

  void _removeRow(int index) {
    if (_items.length <= 1) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(
          content: Text("Kamida bitta mahsulot qatori bo'lishi kerak.")));
      return;
    }
    setState(() {
      _items.removeAt(index).dispose();
    });
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;

    for (final row in _items) {
      if (row.productId == null) {
        setState(() => _error = 'Har bir qatorda mahsulot tanlanishi shart.');
        return;
      }
      if (row.quantity <= 0) {
        setState(() => _error = 'Soni noto‘g‘ri kiritildi.');
        return;
      }
      if (row.purchasePrice < 0) {
        setState(() => _error = 'Kirim narxi noto‘g‘ri kiritildi.');
        return;
      }
    }

    setState(() {
      _saving = true;
      _error = null;
    });

    // _baseRate har doim "1 hujjat valyutasi = ? kompaniya valyutasi"
    // haqiqiy qiymatini qaytaradi - maydonda teskari (katta son)
    // ko'rsatilgan bo'lsa ham (qarang: _rateInverted).
    final exchangeRate = _baseRate;
    final payload = {
      'transactionDate': DateFormat('yyyy-MM-dd').format(_date),
      'branchId': _branchId,
      'regionId': _regionId,
      'warehouseId': _warehouseId,
      'supplierId': _supplierId,
      'currencyId': _currencyId,
      'exchangeRate': exchangeRate,
      'note': _noteController.text.trim().isEmpty
          ? null
          : _noteController.text.trim(),
      'items': _items
          .map((row) => {
                'productId': row.productId,
                'quantity': row.quantity,
                'purchasePrice': row.purchasePrice,
                'markupPercent': row.markupPercent,
              })
          .toList(),
    };

    try {
      if (_isEditing) {
        await ApiClient.instance
            .updateGoodsReceipt(widget.existing!.id, payload);
      } else {
        await ApiClient.instance.createGoodsReceipt(payload);
      }
      if (mounted) Navigator.of(context).pop(true);
    } on ApiException catch (error) {
      setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  /// One "natija" (result) line inside the read-only summary box - plain
  /// label/value text, deliberately *not* styled like a text field, so it
  /// reads unambiguously as computed output rather than something to tap
  /// and edit (the old design reused [InputDecorator] for these, which was
  /// visually identical to the real inputs above it and confused users
  /// about what they were supposed to type).
  Widget _resultLine(String label, double value, {bool emphasize = false}) {
    final colorScheme = Theme.of(context).colorScheme;
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Text(label,
            style:
                TextStyle(fontSize: 13, color: colorScheme.onSurfaceVariant)),
        Text(_amountFormat.format(value),
            style: TextStyle(
                fontSize: emphasize ? 15 : 13,
                fontWeight: emphasize ? FontWeight.bold : FontWeight.w600,
                color:
                    emphasize ? colorScheme.primary : colorScheme.onSurface)),
      ],
    );
  }

  Widget _itemCard(int index) {
    final row = _items[index];
    final colorScheme = Theme.of(context).colorScheme;
    return Container(
      key: row.key,
      margin: const EdgeInsets.only(bottom: 14),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        border: Border.all(color: colorScheme.outlineVariant),
        borderRadius: BorderRadius.circular(14),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
                decoration: BoxDecoration(
                    color: colorScheme.primaryContainer,
                    borderRadius: BorderRadius.circular(999)),
                child: Text('${index + 1}',
                    style: TextStyle(
                        fontWeight: FontWeight.bold,
                        fontSize: 12,
                        color: colorScheme.onPrimaryContainer)),
              ),
              const SizedBox(width: 10),
              const Expanded(
                child: Text('Mahsulot',
                    style: TextStyle(fontWeight: FontWeight.w700)),
              ),
              IconButton(
                icon: const Icon(Icons.delete_outline_rounded),
                tooltip: "O'chirish",
                color: AppColors.expense,
                onPressed: () => _removeRow(index),
              ),
            ],
          ),
          const SizedBox(height: 4),
          DropdownButtonFormField<int>(
            initialValue: row.productId,
            decoration: const InputDecoration(
                labelText: 'Mahsulot tanlang',
                prefixIcon: Icon(Icons.inventory_2_outlined)),
            isExpanded: true,
            items: [
              ..._productOptionsFor(row).map((p) => DropdownMenuItem(
                    value: p.id,
                    child: Text(
                      p.artikul.isEmpty ? p.name : '${p.name} (${p.artikul})',
                      overflow: TextOverflow.ellipsis,
                    ),
                  )),
              const DropdownMenuItem(
                  value: inlineCreateSentinel, child: Text("+ Yangi qo'shish")),
            ],
            onChanged: (value) {
              if (value == inlineCreateSentinel) {
                _createProductInline(row);
                return;
              }
              setState(() => row.productId = value);
            },
          ),
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(
                child: TextFormField(
                  controller: row.quantityController,
                  decoration: const InputDecoration(
                      labelText: 'Soni',
                      prefixIcon: Icon(Icons.numbers_rounded)),
                  keyboardType:
                      const TextInputType.numberWithOptions(decimal: true),
                  onChanged: (_) => setState(() {}),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: TextFormField(
                  controller: row.purchasePriceController,
                  decoration: const InputDecoration(
                      labelText: 'Kirim narxi',
                      prefixIcon: Icon(Icons.sell_outlined)),
                  keyboardType:
                      const TextInputType.numberWithOptions(decimal: true),
                  onChanged: (_) => setState(() {}),
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          TextFormField(
            controller: row.markupController,
            decoration: const InputDecoration(
                labelText: '% ustama', prefixIcon: Icon(Icons.percent_rounded)),
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            onChanged: (_) => setState(() {}),
          ),
          const SizedBox(height: 14),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: colorScheme.surfaceContainerHighest.withValues(alpha: 0.5),
              borderRadius: BorderRadius.circular(10),
            ),
            child: Column(
              children: [
                _resultLine('Sotish narxi', row.salePrice),
                const SizedBox(height: 8),
                _resultLine('Kirim summa', row.purchaseAmount),
                // Kompaniya valyutasidagi qiymat - hujjat saqlanganda
                // muzlatiladi, ya'ni kurs keyin o'zgarsa ham tannarx
                // o'zgarmaydi (server.js: computeGoodsReceiptItems).
                if (_showBaseColumns) ...[
                  const SizedBox(height: 8),
                  _resultLine('Kirim narxi (${_currencyCode(_baseCurrencyId)})',
                      row.purchasePrice * _baseRate),
                  const SizedBox(height: 8),
                  _resultLine('Kirim summa (${_currencyCode(_baseCurrencyId)})',
                      row.purchaseAmount * _baseRate),
                ],
                const SizedBox(height: 8),
                _resultLine('Sotish summa', row.saleAmount, emphasize: true),
              ],
            ),
          ),
        ],
      ),
    );
  }

  /// This form is long enough (6 header fields + a growing list of item
  /// cards) that burying "Saqlash" at the very bottom of the scroll made it
  /// easy to lose - the button now lives outside the [SingleChildScrollView]
  /// in its own fixed footer, so it's always reachable without scrolling.
  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const SizedBox(
          height: 220, child: Center(child: CircularProgressIndicator()));
    }

    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Expanded(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(20, 20, 20, 12),
            child: Form(
              key: _formKey,
              autovalidateMode: AutovalidateMode.onUserInteraction,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    _isEditing
                        ? 'Mahsulot kirimi — tahrirlash'
                        : "Mahsulot kirimi qo'shish",
                    style: const TextStyle(
                        fontSize: 18, fontWeight: FontWeight.bold),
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
                  DropdownButtonFormField<int>(
                    initialValue: _companyId,
                    isExpanded: true,
                    decoration: const InputDecoration(
                        labelText: 'Kompaniya',
                        prefixIcon: Icon(Icons.apartment_rounded)),
                    items: _companies
                        .map((c) =>
                            DropdownMenuItem(value: c.id, child: Text(c.name)))
                        .toList(),
                    onChanged: (value) => setState(() {
                      _companyId = value;
                      _branchId = null;
                      _regionId = null;
                      _warehouseId = null;
                    }),
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<int>(
                    initialValue: _branchId,
                    isExpanded: true,
                    decoration: const InputDecoration(
                        labelText: 'Filial',
                        prefixIcon: Icon(Icons.store_mall_directory_rounded)),
                    items: _branchOptions
                        .map((b) =>
                            DropdownMenuItem(value: b.id, child: Text(b.name)))
                        .toList(),
                    onChanged: _companyId == null
                        ? null
                        : (value) => setState(() {
                              _branchId = value;
                              _regionId = null;
                              _warehouseId = null;
                            }),
                    validator: (value) =>
                        value == null ? 'Filial tanlanishi shart.' : null,
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<int>(
                    initialValue: _regionId,
                    isExpanded: true,
                    decoration: const InputDecoration(
                        labelText: 'Hudud',
                        prefixIcon: Icon(Icons.map_rounded)),
                    items: _regionOptions
                        .map((r) =>
                            DropdownMenuItem(value: r.id, child: Text(r.name)))
                        .toList(),
                    onChanged: _branchId == null
                        ? null
                        : (value) => setState(() {
                              _regionId = value;
                              _warehouseId = null;
                            }),
                    validator: (value) =>
                        value == null ? 'Hudud tanlanishi shart.' : null,
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<int>(
                    initialValue: _warehouseId,
                    isExpanded: true,
                    decoration: const InputDecoration(
                        labelText: 'Ombor',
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
                    items: [
                      ...passiveOptions(_suppliers, _supplierId).map((s) =>
                          DropdownMenuItem(value: s.id, child: Text(s.name))),
                      const DropdownMenuItem(
                          value: inlineCreateSentinel,
                          child: Text("+ Yangi qo'shish")),
                    ],
                    onChanged: (value) {
                      if (value == inlineCreateSentinel) {
                        _createSupplierInline();
                        return;
                      }
                      setState(() => _supplierId = value);
                    },
                    validator: (value) =>
                        value == null ? 'Yuk beruvchi tanlanishi shart.' : null,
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
                      _refreshRate();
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
                        labelText: _baseCurrencyName == null
                            ? 'Kurs'
                            : (_rateInverted
                                ? 'Kurs (1 ${_currencyCode(_baseCurrencyId)} = ? '
                                    '${_currencyCode(_currencyId)})'
                                : 'Kurs (1 ${_currencyCode(_currencyId)} = ? '
                                    '${_currencyCode(_baseCurrencyId)})'),
                        prefixIcon:
                            const Icon(Icons.currency_exchange_rounded)),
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
                    controller: _noteController,
                    decoration: const InputDecoration(
                        labelText: 'Izoh',
                        prefixIcon: Icon(Icons.notes_rounded)),
                    maxLines: 2,
                  ),
                  const SizedBox(height: 20),
                  Row(
                    children: [
                      const Text('Mahsulotlar',
                          style: TextStyle(
                              fontSize: 15, fontWeight: FontWeight.bold)),
                      const Spacer(),
                      TextButton.icon(
                        onPressed: _addRow,
                        icon: const Icon(Icons.add_rounded, size: 18),
                        label: const Text("Qo'shish"),
                      ),
                    ],
                  ),
                  for (var i = 0; i < _items.length; i++) _itemCard(i),
                  OutlinedButton.icon(
                    onPressed: _addRow,
                    icon: const Icon(Icons.add_rounded, size: 18),
                    label: const Text("Yana mahsulot qo'shish"),
                  ),
                  const SizedBox(height: 16),
                  InputDecorator(
                    decoration: const InputDecoration(labelText: 'Jami summa'),
                    child: Text(_amountFormat.format(_total),
                        style: const TextStyle(fontWeight: FontWeight.bold)),
                  ),
                  if (_showBaseColumns) ...[
                    const SizedBox(height: 12),
                    InputDecorator(
                      decoration: InputDecoration(
                          labelText:
                              'Jami summa (${_currencyCode(_baseCurrencyId)})'),
                      child: Text(_amountFormat.format(_total * _baseRate),
                          style: const TextStyle(fontWeight: FontWeight.bold)),
                    ),
                  ],
                  if (_error != null) ...[
                    const SizedBox(height: 12),
                    Text(_error!,
                        style: const TextStyle(
                            color: Colors.red, fontWeight: FontWeight.w600)),
                  ],
                ],
              ),
            ),
          ),
        ),
        Container(
          padding: EdgeInsets.fromLTRB(
              20, 12, 20, MediaQuery.of(context).viewInsets.bottom + 20),
          decoration: BoxDecoration(
            color: Theme.of(context).colorScheme.surface,
            border: Border(
                top: BorderSide(
                    color: Theme.of(context).colorScheme.outlineVariant)),
          ),
          child: FilledButton(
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
        ),
      ],
    );
  }
}
