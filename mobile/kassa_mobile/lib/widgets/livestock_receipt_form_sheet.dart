import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api_client.dart';
import '../format.dart';
import '../models/models.dart';
import 'app_bottom_sheet.dart';
import 'inline_create_dialog.dart';
import 'livestock_animal_form_sheet.dart';

const _sexLabels = {'qoy': "Qo'y", 'qochqor': "Qo'chqor"};

class _ReceiptLine {
  int? animalId;
  final TextEditingController price;
  final bool sold;

  _ReceiptLine({this.animalId, String priceText = '', this.sold = false})
      : price = TextEditingController(text: priceText);
}

/// Add/edit form for Hujjatlar > Chorvachilik > Hayvon kirimi: partiya
/// tanlanadi, har qatorda bitta hayvon (bosh soni doim 1) va uning narxi.
/// Hujjat valyutasi - partiyaniki. Mirrors the web app's
/// renderLivestockReceiptFormFields.
class LivestockReceiptFormSheet extends StatefulWidget {
  final LivestockReceipt? existing;

  const LivestockReceiptFormSheet({super.key, this.existing});

  @override
  State<LivestockReceiptFormSheet> createState() =>
      _LivestockReceiptFormSheetState();
}

class _LivestockReceiptFormSheetState extends State<LivestockReceiptFormSheet> {
  final _formKey = GlobalKey<FormState>();
  final _scrollController = ScrollController();
  DateTime _date = DateTime.now();
  int? _batchId;
  int? _supplierId;
  final _noteController = TextEditingController();
  final _exchangeRateController = TextEditingController(text: '1');

  /// True bo'lsa kurs maydonidagi son "1 kompaniya valyutasi = ? hujjat
  /// valyutasi" ma'nosida - maydonda har doim "katta son" ko'rsatiladi
  /// (GoodsReceiptFormSheet > _rateInverted bilan bir xil).
  bool _rateInverted = false;

  List<LivestockBatch> _batches = [];
  List<NamedItem> _suppliers = [];
  List<CurrencyRate> _currencyRates = [];

  /// Tanlov uchun hayvonlar: shu kirimdagilar + hali partiyasizlari.
  List<LivestockAnimalCard> _animalPool = [];
  final List<_ReceiptLine> _lines = [];

  /// Eski Partiya hujjatidan ko'chirilgan raqamsiz boshlar; olib tashlansa
  /// null bo'ladi va saqlashda keepLegacy: false yuboriladi.
  LivestockReceipt? _legacy;

  /// Yangi hayvon yaratishdan keyin tanlovlar qayta chizilishi uchun (bekor
  /// qilinsa ham '+ Yangi hayvon' tanlangan holda qolib ketmasin).
  int _dropdownEpoch = 0;

  bool _loading = true;
  bool _saving = false;
  String? _error;

  bool get _isEditing => widget.existing != null;

  LivestockBatch? get _batch {
    for (final b in _batches) {
      if (b.id == _batchId) return b;
    }
    return null;
  }

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _scrollController.dispose();
    _noteController.dispose();
    _exchangeRateController.dispose();
    for (final line in _lines) {
      line.price.dispose();
    }
    super.dispose();
  }

  String _formatRate(double value) {
    var text = value.toStringAsFixed(8);
    if (text.contains('.')) {
      text = text.replaceFirst(RegExp(r'0+$'), '');
      text = text.replaceFirst(RegExp(r'\.$'), '');
    }
    return text;
  }

  String _code(String? name) {
    if (name == null || name.isEmpty) return 'valyuta';
    return RegExp(r'\(([A-Z]{3})\)').firstMatch(name)?.group(1) ?? name;
  }

  double _parseMoney(String text) =>
      double.tryParse(text.trim().replaceAll(' ', '').replaceAll(',', '.')) ??
      0;

  String _moneyInputText(double value) {
    if (value <= 0) return '';
    final rounded = (value * 100).round() / 100;
    return rounded == rounded.roundToDouble()
        ? rounded.toStringAsFixed(0)
        : rounded.toStringAsFixed(2);
  }

  double get _baseRate {
    final parsed =
        double.tryParse(_exchangeRateController.text.replaceAll(',', '.'));
    final double shown = (parsed != null && parsed > 0) ? parsed : 1;
    return _rateInverted ? 1 / shown : shown;
  }

  bool get _showBaseFields =>
      appBaseCurrencyId != null &&
      _batch != null &&
      _batch!.currencyId != appBaseCurrencyId;

  double get _total =>
      _lines.fold<double>(0, (sum, l) => sum + _parseMoney(l.price.text)) +
      (_legacy?.legacyAmount ?? 0);

  int get _headCount =>
      _lines.where((l) => l.animalId != null).length +
      (_legacy?.legacyHeadCount ?? 0);

  void _refreshRate() {
    final batch = _batch;
    final baseCurrencyId = appBaseCurrencyId;
    if (batch == null) return;
    if (baseCurrencyId == null || batch.currencyId == baseCurrencyId) {
      _rateInverted = false;
      _exchangeRateController.text = '1';
      return;
    }
    final docToBase = convertWithCurrencyRates(
        _currencyRates, 1, batch.currencyId, baseCurrencyId, _date);
    final baseToDoc = convertWithCurrencyRates(
        _currencyRates, 1, baseCurrencyId, batch.currencyId, _date);
    _rateInverted = docToBase != null && docToBase < 1 && baseToDoc != null;
    final shown = _rateInverted ? baseToDoc : docToBase;
    if (shown != null) _exchangeRateController.text = _formatRate(shown);
  }

  Future<void> _load() async {
    try {
      final results = await Future.wait([
        ApiClient.instance.getLivestockBatches(),
        ApiClient.instance.getSuppliers(),
        ApiClient.instance.getAvailableLivestockAnimals(),
        ApiClient.instance.getCurrencyRates().catchError((_) => <CurrencyRate>[]),
      ]);
      _batches = results[0] as List<LivestockBatch>;
      _suppliers = results[1] as List<NamedItem>;
      final available = results[2] as List<LivestockAnimalCard>;
      _currencyRates = results[3] as List<CurrencyRate>;

      final existing = widget.existing;
      if (existing != null) {
        _date = existing.transactionDate;
        _batchId = existing.livestockBatchId;
        _supplierId = existing.supplierId;
        _noteController.text = existing.note ?? '';
        _animalPool = [
          for (final l in existing.lines)
            LivestockAnimalCard(
                id: l.animalId,
                tagNumber: l.tagNumber,
                name: l.name,
                sex: l.sex,
                breed: l.breed,
                color: l.color),
          ...available,
        ];
        for (final l in existing.lines) {
          _lines.add(_ReceiptLine(
              animalId: l.animalId,
              priceText: _moneyInputText(l.price),
              sold: l.sold));
        }
        if (existing.legacyHeadCount > 0) _legacy = existing;
        // Tahrirlashda hujjatning o'z kursi qoladi - qayta topilmaydi.
        _rateInverted = existing.exchangeRate > 0 && existing.exchangeRate < 1;
        _exchangeRateController.text = _formatRate(
            _rateInverted ? 1 / existing.exchangeRate : existing.exchangeRate);
      } else {
        _animalPool = available;
      }
      if (_lines.isEmpty && _legacy == null) _lines.add(_ReceiptLine());
    } catch (error) {
      _error = '$error';
    } finally {
      if (mounted) setState(() => _loading = false);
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
        if (!_isEditing) _refreshRate();
      });
    }
  }

  void _addLine() {
    setState(() => _lines.add(_ReceiptLine()));
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!_scrollController.hasClients) return;
      _scrollController.animateTo(_scrollController.position.maxScrollExtent,
          duration: const Duration(milliseconds: 250), curve: Curves.easeOut);
    });
  }

  /// Kirimdan chiqmasdan yangi hayvon kartasi (Maxsus raqamni dastur
  /// beradi). Saqlangach yangi karta tanlovga qo'shiladi va uning id'si
  /// qaytadi; bekor qilinsa null.
  Future<int?> _createAnimal() async {
    final saved = await showAppFormSheet<bool>(
        context, (_) => const LivestockAnimalFormSheet());
    if (saved != true) return null;
    try {
      final available = await ApiClient.instance.getAvailableLivestockAnimals();
      final known = _animalPool.map((a) => a.id).toSet();
      final fresh = available.where((a) => !known.contains(a.id)).toList()
        ..sort((a, b) => b.id.compareTo(a.id));
      if (fresh.isEmpty) return null;
      setState(() => _animalPool = [..._animalPool, fresh.first]);
      return fresh.first.id;
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = error.message);
      return null;
    }
  }

  Future<void> _addNewAnimalLine() async {
    final id = await _createAnimal();
    if (id == null || !mounted) return;
    final empty = _lines.where((l) => l.animalId == null && !l.sold);
    if (empty.isNotEmpty) {
      setState(() => empty.first.animalId = id);
    } else {
      _addLine();
      setState(() => _lines.last.animalId = id);
    }
  }

  void _removeLine(int index) {
    setState(() => _lines.removeAt(index).price.dispose());
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    final lines = _lines.where((l) => l.animalId != null).toList();
    if (lines.isEmpty && _legacy == null) {
      setState(() => _error = 'Kamida bitta hayvon tanlang.');
      return;
    }
    setState(() {
      _saving = true;
      _error = null;
    });

    final payload = {
      'transactionDate': DateFormat('yyyy-MM-dd').format(_date),
      'livestockBatchId': _batchId,
      'supplierId': _supplierId,
      'exchangeRate': _baseRate,
      'lines': [
        for (final l in lines)
          {'animalId': l.animalId, 'price': _parseMoney(l.price.text)}
      ],
      'keepLegacy': _legacy != null,
      'note': _noteController.text.trim().isEmpty
          ? null
          : _noteController.text.trim(),
    };

    try {
      if (_isEditing) {
        await ApiClient.instance
            .updateLivestockReceipt(widget.existing!.id, payload);
      } else {
        await ApiClient.instance.createLivestockReceipt(payload);
      }
      if (mounted) Navigator.of(context).pop(true);
    } on ApiException catch (error) {
      setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  LivestockAnimalCard? _animal(int? id) {
    for (final a in _animalPool) {
      if (a.id == id) return a;
    }
    return null;
  }

  /// Qidiruvli tanlov oynasi: raqami, nomi, turi/zoti/rangi to'liq
  /// ko'rinadi; oxirida "+ Yangi hayvon".
  Future<void> _pickAnimal(int index, List<LivestockAnimalCard> options) async {
    final line = _lines[index];
    final picked = await showModalBottomSheet<int>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (sheetContext) => _AnimalPickerSheet(
          options: options, selectedId: line.animalId),
    );
    if (picked == null || !mounted) return;
    if (picked == inlineCreateSentinel) {
      final id = await _createAnimal();
      if (id == null || !mounted) return;
      setState(() {
        line.animalId = id;
        _dropdownEpoch++;
      });
      return;
    }
    setState(() {
      line.animalId = picked;
      _dropdownEpoch++;
    });
  }

  /// Har bir hayvon alohida kartochka: tepada to'liq kenglikdagi tanlov
  /// (raqami va nomi to'liq ko'rinsin), ostida turi/zoti/rangi, pastda narx.
  Widget _lineCard(int index, String currency) {
    final line = _lines[index];
    final colorScheme = Theme.of(context).colorScheme;
    final chosenElsewhere = {
      for (var i = 0; i < _lines.length; i++)
        if (i != index && _lines[i].animalId != null) _lines[i].animalId,
    };
    final options =
        _animalPool.where((a) => !chosenElsewhere.contains(a.id)).toList();
    final animal = _animal(line.animalId);
    final details = animal == null
        ? ''
        : [_sexLabels[animal.sex], animal.breed, animal.color]
            .where((p) => p != null && p.isNotEmpty)
            .join(' · ');
    final price = _parseMoney(line.price.text);

    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.fromLTRB(12, 12, 4, 12),
      decoration: BoxDecoration(
        color: colorScheme.surfaceContainerHighest.withValues(alpha: 0.35),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: colorScheme.outlineVariant),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              CircleAvatar(
                radius: 14,
                backgroundColor: colorScheme.primaryContainer,
                child: Text('${index + 1}',
                    style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.bold,
                        color: colorScheme.onPrimaryContainer)),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: FormField<int>(
                  key: ValueKey('animal-$index-${line.animalId}-$_dropdownEpoch'),
                  initialValue: line.animalId,
                  validator: (_) => line.animalId == null ? 'Hayvon tanlang' : null,
                  builder: (field) => InkWell(
                    borderRadius: BorderRadius.circular(12),
                    onTap: line.sold ? null : () => _pickAnimal(index, options),
                    child: InputDecorator(
                      isEmpty: animal == null,
                      decoration: InputDecoration(
                        labelText: 'Hayvon',
                        errorText: field.errorText,
                        suffixIcon: line.sold
                            ? null
                            : const Icon(Icons.arrow_drop_down_rounded),
                      ),
                      child: animal == null
                          ? null
                          : Text.rich(
                              TextSpan(children: [
                                TextSpan(
                                    text: animal.tagNumber,
                                    style: const TextStyle(
                                        fontWeight: FontWeight.bold)),
                                if (animal.name.isNotEmpty)
                                  TextSpan(text: ' · ${animal.name}'),
                              ]),
                              softWrap: true,
                            ),
                    ),
                  ),
                ),
              ),
              line.sold
                  ? const Padding(
                      padding: EdgeInsets.symmetric(horizontal: 12),
                      child: Icon(Icons.sell_rounded, size: 20))
                  : IconButton(
                      icon: Icon(Icons.delete_outline_rounded,
                          color: colorScheme.error),
                      tooltip: "O'chirish",
                      onPressed: () => _removeLine(index),
                    ),
            ],
          ),
          if (details.isNotEmpty || line.sold)
            Padding(
              padding: const EdgeInsets.only(left: 38, top: 6),
              child: Text(
                  [if (details.isNotEmpty) details, if (line.sold) 'Sotilgan']
                      .join(' · '),
                  style: TextStyle(
                      fontSize: 13, color: colorScheme.onSurfaceVariant)),
            ),
          const SizedBox(height: 10),
          Padding(
            padding: const EdgeInsets.only(left: 38, right: 8),
            child: TextFormField(
              controller: line.price,
              decoration: InputDecoration(
                labelText: 'Narxi',
                suffixText: _code(currency),
                helperText: _showBaseFields && price > 0
                    ? '≈ ${appAmountFormat.format(price * _baseRate)} ${_code(appBaseCurrencyName)}'
                    : null,
              ),
              keyboardType:
                  const TextInputType.numberWithOptions(decimal: true),
              onChanged: (_) => setState(() {}),
              validator: (value) =>
                  _parseMoney(value ?? '') <= 0 ? 'Narxini yozing' : null,
            ),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const SizedBox(
          height: 220, child: Center(child: CircularProgressIndicator()));
    }
    final batch = _batch;
    final currency = batch?.currencyName ?? '';
    final hint = _legacy != null
        ? "Bu kirim eski Partiya hujjatidan ko'chirilgan. Hayvonlarni tanlab "
            "narx yozing, keyin raqamsiz qatorni olib tashlang."
        : _animalPool.isEmpty
            ? "Bo'sh hayvon yo'q: avval Ma'lumotlar > Chorvachilik > "
                "Hayvonlar bo'limida karta qo'shing."
            : null;

    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Expanded(
          child: SingleChildScrollView(
            controller: _scrollController,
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
                        ? 'Hayvon kirimi — tahrirlash'
                        : "Hayvon kirimi qo'shish",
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
                    initialValue: _batchId,
                    isExpanded: true,
                    decoration: const InputDecoration(
                        labelText: 'Partiya',
                        prefixIcon: Icon(Icons.pets_rounded)),
                    items: _batches
                        .map((b) => DropdownMenuItem(
                            value: b.id,
                            child: Text(
                                '${b.animalName} · ${b.warehouseName} · ${b.currencyName}',
                                overflow: TextOverflow.ellipsis)))
                        .toList(),
                    onChanged: (value) => setState(() {
                      _batchId = value;
                      _refreshRate();
                    }),
                    validator: (value) =>
                        value == null ? 'Partiya tanlanishi shart.' : null,
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<int>(
                    initialValue: _supplierId,
                    isExpanded: true,
                    decoration: const InputDecoration(
                        labelText: 'Yuk beruvchi',
                        prefixIcon: Icon(Icons.local_shipping_rounded)),
                    items: passiveOptions(_suppliers, _supplierId)
                        .map((s) =>
                            DropdownMenuItem(value: s.id, child: Text(s.name)))
                        .toList(),
                    onChanged: (value) => setState(() => _supplierId = value),
                    validator: (value) =>
                        value == null ? 'Yuk beruvchi tanlanishi shart.' : null,
                  ),
                  if (_showBaseFields) ...[
                    const SizedBox(height: 12),
                    TextFormField(
                      controller: _exchangeRateController,
                      decoration: InputDecoration(
                          labelText: _rateInverted
                              ? 'Kurs (1 ${_code(appBaseCurrencyName)} = ? ${_code(currency)})'
                              : 'Kurs (1 ${_code(currency)} = ? ${_code(appBaseCurrencyName)})',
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
                  ],
                  const SizedBox(height: 12),
                  TextFormField(
                    controller: _noteController,
                    decoration: const InputDecoration(
                        labelText: 'Izoh',
                        prefixIcon: Icon(Icons.notes_rounded)),
                  ),
                  const SizedBox(height: 20),
                  const Text('Hayvonlar',
                      style:
                          TextStyle(fontSize: 15, fontWeight: FontWeight.bold)),
                  if (hint != null) ...[
                    const SizedBox(height: 6),
                    Text(hint,
                        style: TextStyle(color: Colors.orange.shade700)),
                  ],
                  const SizedBox(height: 10),
                  for (var i = 0; i < _lines.length; i++) _lineCard(i, currency),
                  if (_legacy != null)
                    Card(
                      margin: const EdgeInsets.only(bottom: 10),
                      child: ListTile(
                        title: Text(
                            'Eski partiyadan raqamsiz: ${_legacy!.legacyHeadCount} bosh'),
                        subtitle: Text(
                            appAmountFormat.format(_legacy!.legacyAmount)),
                        trailing: IconButton(
                          icon: const Icon(Icons.close_rounded),
                          tooltip: 'Olib tashlash',
                          onPressed: () => setState(() => _legacy = null),
                        ),
                      ),
                    ),
                  Row(
                    children: [
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed: _addLine,
                          icon: const Icon(Icons.add_rounded, size: 18),
                          label: const Text("Qator qo'shish"),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed: _addNewAnimalLine,
                          icon: const Icon(Icons.pets_rounded, size: 18),
                          label: const Text('Yangi hayvon'),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),
                  InputDecorator(
                    decoration: const InputDecoration(labelText: 'Jami'),
                    child: Text(
                        '$_headCount bosh · ${appAmountFormat.format(_total)} $currency',
                        style: const TextStyle(fontWeight: FontWeight.bold)),
                  ),
                  if (_showBaseFields) ...[
                    const SizedBox(height: 12),
                    InputDecorator(
                      decoration: InputDecoration(
                          labelText: 'Jami (${_code(appBaseCurrencyName)})'),
                      child: Text(appAmountFormat.format(_total * _baseRate),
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

class _AnimalPickerSheet extends StatefulWidget {
  final List<LivestockAnimalCard> options;
  final int? selectedId;

  const _AnimalPickerSheet({required this.options, this.selectedId});

  @override
  State<_AnimalPickerSheet> createState() => _AnimalPickerSheetState();
}

class _AnimalPickerSheetState extends State<_AnimalPickerSheet> {
  String _query = '';

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final query = _query.trim().toLowerCase();
    final rows = widget.options
        .where((a) =>
            query.isEmpty ||
            a.tagNumber.toLowerCase().contains(query) ||
            a.name.toLowerCase().contains(query))
        .toList();
    return SizedBox(
      height: MediaQuery.of(context).size.height * 0.75,
      child: Padding(
        padding: EdgeInsets.only(
            bottom: MediaQuery.of(context).viewInsets.bottom),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
              child: TextField(
                autofocus: false,
                decoration: const InputDecoration(
                    labelText: 'Qidirish (raqam yoki nom)',
                    prefixIcon: Icon(Icons.search_rounded)),
                onChanged: (value) => setState(() => _query = value),
              ),
            ),
            Expanded(
              child: ListView(
                children: [
                  for (final a in rows)
                    ListTile(
                      selected: a.id == widget.selectedId,
                      leading: const Icon(Icons.pets_rounded),
                      title: Text.rich(TextSpan(children: [
                        TextSpan(
                            text: a.tagNumber,
                            style: const TextStyle(fontWeight: FontWeight.bold)),
                        if (a.name.isNotEmpty) TextSpan(text: ' · ${a.name}'),
                      ])),
                      subtitle: Text([
                        _sexLabels[a.sex],
                        a.breed,
                        a.color,
                      ].where((p) => p != null && p.isNotEmpty).join(' · ')),
                      onTap: () => Navigator.of(context).pop(a.id),
                    ),
                  if (rows.isEmpty)
                    const Padding(
                      padding: EdgeInsets.all(24),
                      child: Text("Bo'sh hayvon topilmadi",
                          textAlign: TextAlign.center),
                    ),
                  ListTile(
                    leading: Icon(Icons.add_circle_outline_rounded,
                        color: colorScheme.primary),
                    title: Text('Yangi hayvon',
                        style: TextStyle(
                            color: colorScheme.primary,
                            fontWeight: FontWeight.w600)),
                    onTap: () => Navigator.of(context).pop(inlineCreateSentinel),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
