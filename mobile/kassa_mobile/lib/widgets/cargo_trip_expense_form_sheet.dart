import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api_client.dart';
import '../models/models.dart';
import 'org_cascade_fields.dart';

/// Add/edit form for Hujjatlar > Yuk tashish > Reys rasxodi. Deyarli
/// LivestockExpenseFormSheet bilan bir xil (Xarajat turi/nomi, Kassa,
/// Summa), lekin partiya multi-select o'rniga bitta "Reys" dropdown - reys
/// o'zining faktura raqami bo'yicha tanlanadi.
class CargoTripExpenseFormSheet extends StatefulWidget {
  final int? defaultRegionId;
  final CargoTripExpense? existing;

  const CargoTripExpenseFormSheet(
      {super.key, this.defaultRegionId, this.existing});

  @override
  State<CargoTripExpenseFormSheet> createState() =>
      _CargoTripExpenseFormSheetState();
}

class _CargoTripExpenseFormSheetState
    extends State<CargoTripExpenseFormSheet> {
  final _formKey = GlobalKey<FormState>();
  DateTime _date = DateTime.now();
  int? _regionId;
  int? _branchId;
  int? _cargoTripId;
  int? _expenseTypeId;
  int? _expenseNameId;
  int? _cashRegisterId;
  final _amountController = TextEditingController();
  final _noteController = TextEditingController();

  List<NamedItem> _expenseTypes = [];
  List<NamedItem> _expenseNames = [];
  List<NamedItem> _cashRegisters = [];
  List<NamedItem> _branches = [];
  List<CargoTrip> _cargoTrips = [];

  bool get _isEditing => widget.existing != null;

  bool _loading = true;
  bool _saving = false;
  String? _error;

  final _dateFormat = DateFormat('dd.MM.yyyy');
  final _amountFormat = NumberFormat.decimalPattern('uz');

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _amountController.dispose();
    _noteController.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final results = await Future.wait([
        ApiClient.instance.getExpenseTypes(),
        ApiClient.instance.getExpenseNames(),
        ApiClient.instance.getMyCashRegisters(),
        ApiClient.instance.getLookup('branches'),
        ApiClient.instance.getCargoTrips(),
      ]);
      _expenseTypes = results[0] as List<NamedItem>;
      _expenseNames = results[1] as List<NamedItem>;
      _cashRegisters = results[2] as List<NamedItem>;
      _branches = results[3] as List<NamedItem>;
      _cargoTrips = results[4] as List<CargoTrip>;

      final existing = widget.existing;
      if (existing != null) {
        _date = existing.transactionDate;
        _regionId = existing.regionId;
        _cargoTripId = existing.cargoTripId;
        _expenseTypeId = existing.expenseTypeId;
        _expenseNameId = existing.expenseNameId;
        _cashRegisterId = existing.cashRegisterId;
        _amountController.text = _fmtAmount(existing.amount);
        _noteController.text = existing.note ?? '';
        // Tahrirlashda tanlangan reys ro'yxatda yo'q bo'lishi mumkin (masalan
        // boshqa hudud filtri) - shu holatda ham dropdown'da ko'rinib
        // qolishi uchun ro'yxatga qo'shib qo'yamiz.
        if (!_cargoTrips.any((t) => t.id == existing.cargoTripId)) {
          _cargoTrips = [
            CargoTrip(
              id: existing.cargoTripId,
              invoiceNumber: existing.cargoTripInvoiceNumber,
              transactionDate: existing.transactionDate,
              regionId: existing.regionId,
              regionName: existing.regionName,
              cashRegisterId: existing.cashRegisterId,
              cashRegisterName: existing.cashRegisterName,
              currencyName: existing.currencyName,
              amount: 0,
              expenseTotal: 0,
            ),
            ..._cargoTrips,
          ];
        }
      } else {
        _regionId = widget.defaultRegionId;
      }
    } catch (error) {
      _error = '$error';
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  /// Selected Filial's own Yo'nalish - narrows the Xarajat turi picker,
  /// mirroring the web app's filterByDirection (app.js:6903).
  int? get _branchDirectionId {
    for (final b in _branches) {
      if (b.id == _branchId) return b.directionId;
    }
    return null;
  }

  List<NamedItem> get _expenseTypeOptions {
    final base = filterByDirection(_expenseTypes, _branchDirectionId);
    if (_expenseTypeId == null || base.any((e) => e.id == _expenseTypeId)) {
      return base;
    }
    for (final e in _expenseTypes) {
      if (e.id == _expenseTypeId) return [...base, e];
    }
    return base;
  }

  List<NamedItem> get _expenseNameOptions => passiveOptions(
      _expenseNames.where((e) => e.parentId == _expenseTypeId).toList(),
      _expenseNameId);

  String _fmtAmount(double value) {
    var text = value.toStringAsFixed(2);
    if (text.contains('.')) {
      text = text.replaceFirst(RegExp(r'0+$'), '');
      text = text.replaceFirst(RegExp(r'\.$'), '');
    }
    return text;
  }

  String _cargoTripLabel(CargoTrip t) {
    final currency = t.currencyName ?? '';
    return '№${t.invoiceNumber} — ${_dateFormat.format(t.transactionDate)} — ${_amountFormat.format(t.amount)} $currency'
        .trim();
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
      'cashRegisterId': _cashRegisterId,
      'cargoTripId': _cargoTripId,
      'expenseTypeId': _expenseTypeId,
      'expenseNameId': _expenseNameId,
      'amount': double.parse(_amountController.text.replaceAll(',', '.')),
      'note': _noteController.text.trim().isEmpty
          ? null
          : _noteController.text.trim(),
    };

    try {
      if (_isEditing) {
        await ApiClient.instance
            .updateCargoTripExpense(widget.existing!.id, payload);
      } else {
        await ApiClient.instance.createCargoTripExpense(payload);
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
                  _isEditing
                      ? 'Reys rasxodi — tahrirlash'
                      : "Reys rasxodi qo'shish",
                  style: const TextStyle(
                      fontSize: 18, fontWeight: FontWeight.bold)),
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
                onBranchChanged: (value) => setState(() => _branchId = value),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<int>(
                initialValue: _cashRegisterId,
                isExpanded: true,
                decoration: const InputDecoration(
                    labelText: 'Kassa',
                    prefixIcon: Icon(Icons.point_of_sale_rounded)),
                items: passiveOptions(_cashRegisters, _cashRegisterId)
                    .map((c) =>
                        DropdownMenuItem(value: c.id, child: Text(c.name)))
                    .toList(),
                onChanged: (value) => setState(() => _cashRegisterId = value),
                validator: (value) =>
                    value == null ? 'Kassa tanlanishi shart.' : null,
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<int>(
                initialValue: _cargoTripId,
                isExpanded: true,
                decoration: const InputDecoration(
                    labelText: 'Reys (Faktura raqami)',
                    prefixIcon: Icon(Icons.local_shipping_rounded)),
                items: _cargoTrips
                    .map((t) => DropdownMenuItem(
                        value: t.id, child: Text(_cargoTripLabel(t))))
                    .toList(),
                onChanged: (value) => setState(() => _cargoTripId = value),
                validator: (value) => value == null
                    ? 'Reys (Faktura raqami) tanlanishi shart.'
                    : null,
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<int>(
                initialValue: _expenseTypeId,
                isExpanded: true,
                decoration: const InputDecoration(
                    labelText: 'Xarajat turi',
                    prefixIcon: Icon(Icons.receipt_long_rounded)),
                items: _expenseTypeOptions
                    .map((e) =>
                        DropdownMenuItem(value: e.id, child: Text(e.name)))
                    .toList(),
                onChanged: (value) => setState(() {
                  _expenseTypeId = value;
                  if (!_expenseNameOptions.any((e) => e.id == _expenseNameId)) {
                    _expenseNameId = null;
                  }
                }),
                validator: (value) =>
                    value == null ? 'Xarajat turi tanlanishi shart.' : null,
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<int>(
                initialValue: _expenseNameId,
                isExpanded: true,
                decoration: const InputDecoration(
                    labelText: 'Xarajat nomi',
                    prefixIcon: Icon(Icons.label_outline_rounded)),
                items: _expenseNameOptions
                    .map((e) =>
                        DropdownMenuItem(value: e.id, child: Text(e.name)))
                    .toList(),
                onChanged: _expenseTypeId == null
                    ? null
                    : (value) => setState(() => _expenseNameId = value),
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _amountController,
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
