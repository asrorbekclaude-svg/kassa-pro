import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api_client.dart';
import '../models/models.dart';
import 'org_cascade_fields.dart';

/// Add form for Hujjatlar > Chorvachilik > Partiya sotuvi. Create+delete
/// only.
class LivestockSaleFormSheet extends StatefulWidget {
  final int? defaultRegionId;

  const LivestockSaleFormSheet({super.key, this.defaultRegionId});

  @override
  State<LivestockSaleFormSheet> createState() => _LivestockSaleFormSheetState();
}

class _LivestockSaleFormSheetState extends State<LivestockSaleFormSheet> {
  final _formKey = GlobalKey<FormState>();
  DateTime _date = DateTime.now();
  int? _regionId;
  int? _branchId;
  int? _batchId;
  String _counterpartyType = 'customer';
  int? _counterpartyId;
  final _headCountController = TextEditingController();
  final _amountController = TextEditingController();
  final _noteController = TextEditingController();

  List<LivestockBatch> _batches = [];
  List<LivestockAnimal> _animals = [];
  final Map<int, TextEditingController> _animalPrices = {};
  List<NamedItem> _counterpartyOptions = [];
  List<NamedItem> _branches = [];

  bool _loading = true;
  bool _saving = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _headCountController.dispose();
    _amountController.dispose();
    _noteController.dispose();
    for (final controller in _animalPrices.values) {
      controller.dispose();
    }
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final results = await Future.wait([
        ApiClient.instance.getLivestockBatches(status: 'active'),
        ApiClient.instance.getCustomers(),
        ApiClient.instance.getLookup('branches'),
      ]);
      _batches = results[0] as List<LivestockBatch>;
      _counterpartyOptions = results[1] as List<NamedItem>;
      _branches = results[2] as List<NamedItem>;
      _regionId = widget.defaultRegionId;
    } catch (error) {
      _error = '$error';
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  /// Raqamlangan hayvonlar sotuvda nomma-nom tanlanadi.
  Future<void> _onBatchChanged(int? batchId) async {
    setState(() {
      _batchId = batchId;
      _animals = [];
      for (final controller in _animalPrices.values) {
        controller.dispose();
      }
      _animalPrices.clear();
    });
    if (batchId == null) return;
    try {
      final animals = await ApiClient.instance.getLivestockAnimals(batchId);
      if (mounted && _batchId == batchId) {
        setState(() => _animals = animals.where((a) => !a.isSold).toList());
      }
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = error.message);
    }
  }

  int get _unnumberedCount {
    for (final b in _batches) {
      if (b.id == _batchId) return b.remainingHeadCount - _animals.length;
    }
    return 0;
  }

  double _priceOf(TextEditingController controller) =>
      double.tryParse(controller.text.replaceAll(',', '.')) ?? 0;

  /// Hamma bosh raqamlangan bo'lsa sotuv faqat hayvon bo'yicha: bosh soni va
  /// Summa qo'lda yozilmaydi, tanlangan hayvonlardan yig'iladi.
  bool get _perAnimalOnly => _animals.isNotEmpty && _unnumberedCount <= 0;

  /// Bosh soni va Summa tanlangan hayvonlardan yig'iladi.
  void _refreshSaleTotals() {
    final total =
        _animalPrices.values.fold<double>(0, (sum, c) => sum + _priceOf(c));
    _headCountController.text =
        _animalPrices.isEmpty ? '' : '${_animalPrices.length}';
    _amountController.text = _animalPrices.isEmpty ? '' : '$total';
  }

  void _toggleAnimal(int animalId, bool selected) {
    setState(() {
      if (selected) {
        _animalPrices[animalId] = TextEditingController();
      } else {
        _animalPrices.remove(animalId)?.dispose();
      }
      _refreshSaleTotals();
    });
  }

  Future<void> _onCounterpartyTypeChanged(String? type) async {
    setState(() {
      _counterpartyType = type ?? 'customer';
      _counterpartyId = null;
      _counterpartyOptions = [];
    });
    final options = _counterpartyType == 'individual'
        ? await ApiClient.instance.getIndividuals()
        : await ApiClient.instance.getCustomers();
    if (mounted) setState(() => _counterpartyOptions = options);
  }

  /// Selected Filial's own Yo'nalish - narrows the Mijoz picker below, but
  /// (mirroring the web app, app.js:7131) only for 'customer' - Jismoniy
  /// shaxs is left unfiltered.
  int? get _branchDirectionId {
    for (final b in _branches) {
      if (b.id == _branchId) return b.directionId;
    }
    return null;
  }

  List<NamedItem> get _counterpartyDropdownOptions {
    final base = _counterpartyType == 'customer'
        ? filterByDirection(_counterpartyOptions, _branchDirectionId)
        : _counterpartyOptions;
    final withCurrent =
        (_counterpartyId == null || base.any((c) => c.id == _counterpartyId))
            ? base
            : [
                ...base,
                ..._counterpartyOptions.where((c) => c.id == _counterpartyId),
              ];
    return passiveOptions(withCurrent, _counterpartyId);
  }

  Future<void> _pickDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _date,
      firstDate: DateTime(2020),
      lastDate: DateTime(2100),
    );
    if (picked != null) setState(() => _date = picked);
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;

    setState(() {
      _saving = true;
      _error = null;
    });

    final payload = {
      'transactionDate': DateFormat('yyyy-MM-dd').format(_date),
      'regionId': _regionId,
      'livestockBatchId': _batchId,
      'counterpartyType': _counterpartyType,
      'counterpartyId': _counterpartyId,
      'headCount': int.parse(_headCountController.text),
      'saleAmount': double.parse(_amountController.text.replaceAll(',', '.')),
      'animals': _animalPrices.entries
          .map((e) => {'id': e.key, 'price': _priceOf(e.value)})
          .toList(),
      'note': _noteController.text.trim().isEmpty
          ? null
          : _noteController.text.trim(),
    };

    try {
      await ApiClient.instance.createLivestockSale(payload);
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
              const Text("Partiya sotuvi qo'shish",
                  style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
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
                onRegionChanged: (value) => setState(() => _regionId = value),
                onBranchChanged: (value) =>
                    setState(() => _branchId = value),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<int>(
                initialValue: _batchId,
                decoration: const InputDecoration(
                    labelText: 'Partiya', prefixIcon: Icon(Icons.pets_rounded)),
                isExpanded: true,
                items: _batches
                    .map((b) => DropdownMenuItem(
                        value: b.id,
                        child: Text(
                            '${b.animalName} (${b.remainingHeadCount} bosh, ${b.warehouseName})',
                            overflow: TextOverflow.ellipsis)))
                    .toList(),
                onChanged: _onBatchChanged,
                validator: (value) =>
                    value == null ? 'Partiya tanlanishi shart.' : null,
              ),
              if (_animals.isNotEmpty) ...[
                const SizedBox(height: 12),
                const Text('Sotilayotgan hayvonlar (raqami va narxi)'),
                if (_unnumberedCount > 0)
                  Text('Diqqat: $_unnumberedCount bosh raqamlanmagan.',
                      style:
                          const TextStyle(color: Colors.orange, fontSize: 12)),
                const SizedBox(height: 6),
                Wrap(
                  spacing: 6,
                  children: _animals
                      .map((a) => FilterChip(
                            label: Text([a.tagNumber, a.name]
                                .where((s) => s.isNotEmpty)
                                .join(' · ')),
                            selected: _animalPrices.containsKey(a.id),
                            onSelected: (selected) =>
                                _toggleAnimal(a.id, selected),
                          ))
                      .toList(),
                ),
                ..._animals
                    .where((a) => _animalPrices.containsKey(a.id))
                    .map((a) => Padding(
                          padding: const EdgeInsets.only(top: 8),
                          child: TextField(
                            controller: _animalPrices[a.id],
                            keyboardType: const TextInputType.numberWithOptions(
                                decimal: true),
                            decoration: InputDecoration(
                                labelText: '${a.tagNumber} narxi'),
                            onChanged: (_) =>
                                setState(_refreshSaleTotals),
                          ),
                        )),
              ],
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: _counterpartyType,
                isExpanded: true,
                decoration: const InputDecoration(
                    labelText: 'Mijoz turi',
                    prefixIcon: Icon(Icons.groups_outlined)),
                items: const [
                  DropdownMenuItem(value: 'customer', child: Text('Mijoz')),
                  DropdownMenuItem(
                      value: 'individual', child: Text('Jismoniy shaxs')),
                ],
                onChanged: _onCounterpartyTypeChanged,
                validator: (value) =>
                    value == null ? 'Mijoz turi tanlanishi shart.' : null,
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<int>(
                initialValue: _counterpartyId,
                isExpanded: true,
                decoration: const InputDecoration(
                    labelText: 'Mijoz',
                    prefixIcon: Icon(Icons.person_outline_rounded)),
                items: _counterpartyDropdownOptions
                    .map((c) =>
                        DropdownMenuItem(value: c.id, child: Text(c.name)))
                    .toList(),
                onChanged: (value) => setState(() => _counterpartyId = value),
                validator: (value) =>
                    value == null ? 'Mijoz tanlanishi shart.' : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _headCountController,
                readOnly: _perAnimalOnly,
                decoration: const InputDecoration(
                    labelText: 'Sotilgan bosh soni',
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
              TextFormField(
                controller: _amountController,
                readOnly: _perAnimalOnly,
                decoration: const InputDecoration(
                    labelText: 'Summa',
                    prefixIcon: Icon(Icons.payments_outlined)),
                keyboardType:
                    const TextInputType.numberWithOptions(decimal: true),
                validator: (value) {
                  final amount =
                      double.tryParse((value ?? '').replaceAll(',', '.'));
                  return (amount == null || amount <= 0)
                      ? 'Summa noto‘g‘ri kiritildi.'
                      : null;
                },
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _noteController,
                decoration: const InputDecoration(
                    labelText: 'Izoh', prefixIcon: Icon(Icons.notes_rounded)),
              ),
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
}
