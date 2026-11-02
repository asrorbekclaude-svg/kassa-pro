import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api_client.dart';
import '../models/models.dart';
import 'org_cascade_fields.dart';

/// Add/edit form for Hujjatlar > Konvertatsiya - moving cash from one Kassa
/// to another. If "Oluvchi summasi" is left blank, the server converts it
/// via the exchange rate for the chosen date (mirrors the web app's
/// behavior); the field is otherwise editable so the user can enter it
/// manually.
class CashConversionFormSheet extends StatefulWidget {
  final CashConversion? existing;
  final int? defaultRegionId;

  const CashConversionFormSheet(
      {super.key, this.existing, this.defaultRegionId});

  @override
  State<CashConversionFormSheet> createState() =>
      _CashConversionFormSheetState();
}

class _CashConversionFormSheetState extends State<CashConversionFormSheet> {
  final _formKey = GlobalKey<FormState>();

  DateTime _date = DateTime.now();
  int? _regionId;
  int? _fromCashRegisterId;
  int? _toCashRegisterId;
  final _fromAmountController = TextEditingController();
  final _toAmountController = TextEditingController();
  final _noteController = TextEditingController();
  bool _toAmountUserEdited = false;

  List<CashRegister> _cashRegisters = [];

  bool _loading = true;
  bool _saving = false;
  String? _error;

  bool get _isEditing => widget.existing != null;

  String? _currencyNameFor(int? cashRegisterId) {
    if (cashRegisterId == null) return null;
    for (final c in _cashRegisters) {
      if (c.id == cashRegisterId) return c.currencyName;
    }
    return null;
  }

  int? _currencyIdFor(int? cashRegisterId) {
    if (cashRegisterId == null) return null;
    for (final c in _cashRegisters) {
      if (c.id == cashRegisterId) return c.currencyId;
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
    _fromAmountController.dispose();
    _toAmountController.dispose();
    _noteController.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      _cashRegisters = await ApiClient.instance.getCashRegisters();

      final existing = widget.existing;
      if (existing != null) {
        _date = existing.transactionDate;
        _regionId = existing.regionId;
        _fromCashRegisterId = existing.fromCashRegisterId;
        _toCashRegisterId = existing.toCashRegisterId;
        _fromAmountController.text = existing.fromAmount.toStringAsFixed(0);
        _toAmountController.text = existing.toAmount.toStringAsFixed(0);
        _toAmountUserEdited = true;
        _noteController.text = existing.note ?? '';
      } else {
        _regionId = widget.defaultRegionId;
      }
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
    if (picked != null) setState(() => _date = picked);
  }

  void _onFromCashChanged(int? value) {
    setState(() => _fromCashRegisterId = value);
    _maybeMirrorToAmount();
  }

  void _onToCashChanged(int? value) {
    setState(() => _toCashRegisterId = value);
    _maybeMirrorToAmount();
  }

  /// When both registers share the same currency and the user hasn't
  /// touched "Oluvchi summasi" yet, keep it equal to "Beruvchi summasi" -
  /// mirrors the web app's auto-fill behavior for same-currency transfers.
  void _maybeMirrorToAmount() {
    if (_toAmountUserEdited) return;
    final fromCurrency = _currencyIdFor(_fromCashRegisterId);
    final toCurrency = _currencyIdFor(_toCashRegisterId);
    if (fromCurrency != null && fromCurrency == toCurrency) {
      _toAmountController.text = _fromAmountController.text;
    }
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    if (_fromCashRegisterId != null &&
        _fromCashRegisterId == _toCashRegisterId) {
      setState(() => _error = 'Ikkala kassa bir xil bo‘lishi mumkin emas.');
      return;
    }
    final fromAmount =
        double.parse(_fromAmountController.text.replaceAll(',', '.'));
    final toAmountText = _toAmountController.text.trim();
    final toAmount = toAmountText.isEmpty
        ? null
        : double.tryParse(toAmountText.replaceAll(',', '.'));

    setState(() {
      _saving = true;
      _error = null;
    });

    final payload = {
      'transactionDate': DateFormat('yyyy-MM-dd').format(_date),
      'regionId': _regionId,
      'fromCashRegisterId': _fromCashRegisterId,
      'toCashRegisterId': _toCashRegisterId,
      'fromAmount': fromAmount,
      'toAmount': toAmount,
      'note': _noteController.text.trim().isEmpty
          ? null
          : _noteController.text.trim(),
    };

    try {
      if (_isEditing) {
        await ApiClient.instance
            .updateCashConversion(widget.existing!.id, payload);
      } else {
        await ApiClient.instance.createCashConversion(payload);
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
                    ? 'Konvertatsiya — tahrirlash'
                    : "Konvertatsiya qo'shish",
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
                onRegionChanged: (value) => setState(() => _regionId = value),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<int>(
                initialValue: _fromCashRegisterId,
                isExpanded: true,
                decoration: const InputDecoration(
                    labelText: 'Qaysi kassadan',
                    prefixIcon: Icon(Icons.call_made_rounded)),
                items: passiveOptions(_cashRegisters, _fromCashRegisterId)
                    .map((c) =>
                        DropdownMenuItem(value: c.id, child: Text(c.name)))
                    .toList(),
                onChanged: _onFromCashChanged,
                validator: (value) =>
                    value == null ? 'Qaysi kassadan tanlanishi shart.' : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _fromAmountController,
                decoration: InputDecoration(
                    labelText:
                        'Beruvchi summasi (${_currencyNameFor(_fromCashRegisterId) ?? '-'})',
                    prefixIcon: const Icon(Icons.payments_outlined)),
                keyboardType:
                    const TextInputType.numberWithOptions(decimal: true),
                onChanged: (value) => _maybeMirrorToAmount(),
                validator: (value) {
                  final amount =
                      double.tryParse((value ?? '').replaceAll(',', '.'));
                  return (amount == null || amount <= 0)
                      ? 'Summa noto‘g‘ri kiritildi.'
                      : null;
                },
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<int>(
                initialValue: _toCashRegisterId,
                isExpanded: true,
                decoration: const InputDecoration(
                    labelText: 'Qaysi kassaga',
                    prefixIcon: Icon(Icons.call_received_rounded)),
                items: passiveOptions(_cashRegisters, _toCashRegisterId)
                    .map((c) =>
                        DropdownMenuItem(value: c.id, child: Text(c.name)))
                    .toList(),
                onChanged: _onToCashChanged,
                validator: (value) =>
                    value == null ? 'Qaysi kassaga tanlanishi shart.' : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _toAmountController,
                decoration: InputDecoration(
                    labelText:
                        "Oluvchi summasi (${_currencyNameFor(_toCashRegisterId) ?? '-'})",
                    hintText: "Bo'sh qoldirilsa - kurs bo'yicha",
                    prefixIcon: const Icon(Icons.payments_rounded)),
                keyboardType:
                    const TextInputType.numberWithOptions(decimal: true),
                onChanged: (_) => _toAmountUserEdited = true,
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
