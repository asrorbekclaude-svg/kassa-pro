import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api_client.dart';
import '../models/models.dart';
import 'inline_create_dialog.dart';
import 'org_cascade_fields.dart';

/// Add/edit form for Hujjatlar > Kassa > Ichki o'tkazma - moving cash from
/// one Hudud's kassa to another Hudud's kassa (same currency; a currency
/// change instead needs Konvertatsiya). Two independent Kompaniya/Filial/
/// Hudud cascades (manba/maqsad) since the source and destination can be in
/// different filials - mirrors the web app's renderRegionTransferFormFields.
class RegionTransferFormSheet extends StatefulWidget {
  final RegionTransfer? existing;
  final int? defaultRegionId;

  const RegionTransferFormSheet(
      {super.key, this.existing, this.defaultRegionId});

  @override
  State<RegionTransferFormSheet> createState() =>
      _RegionTransferFormSheetState();
}

class _RegionTransferFormSheetState extends State<RegionTransferFormSheet> {
  final _formKey = GlobalKey<FormState>();
  final _amountController = TextEditingController();
  final _noteController = TextEditingController();

  DateTime _date = DateTime.now();
  int? _fromRegionId;
  int? _toRegionId;
  int? _fromCashRegisterId;
  int? _toCashRegisterId;
  int? _investorId;

  List<NamedItem> _cashRegisters = [];
  List<NamedItem> _currencies = [];
  List<NamedItem> _investors = [];

  bool _loading = true;
  bool _saving = false;
  String? _error;

  bool get _isEditing => widget.existing != null;

  int? _currencyIdFor(int? cashRegisterId) {
    if (cashRegisterId == null) return null;
    for (final c in _cashRegisters) {
      if (c.id == cashRegisterId) return c.currencyId;
    }
    return null;
  }

  String? _currencyNameFor(int? cashRegisterId) {
    final currencyId = _currencyIdFor(cashRegisterId);
    if (currencyId == null) return null;
    for (final c in _currencies) {
      if (c.id == currencyId) return c.name;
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
    _amountController.dispose();
    _noteController.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final results = await Future.wait([
        ApiClient.instance.getMyCashRegisters(),
        ApiClient.instance.getLookup('currencies'),
        ApiClient.instance.getLookup('investors'),
      ]);
      _cashRegisters = results[0];
      _currencies = results[1];
      _investors = results[2];

      final existing = widget.existing;
      if (existing != null) {
        _date = existing.transactionDate;
        _fromRegionId = existing.fromRegionId;
        _toRegionId = existing.toRegionId;
        _fromCashRegisterId = existing.fromCashRegisterId;
        _toCashRegisterId = existing.toCashRegisterId;
        _investorId = existing.investorId;
        _amountController.text = existing.amount.toStringAsFixed(0);
        _noteController.text = existing.note ?? '';
      } else {
        _fromRegionId = widget.defaultRegionId;
        _toRegionId = widget.defaultRegionId;
      }
    } catch (error) {
      _error = '$error';
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _createInvestorInline() async {
    final created = await showInlineCreateDialog(context, 'investors');
    if (created == null || !mounted) return;
    setState(() {
      _investors = [..._investors, created];
      _investorId = created.id;
    });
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
    if (_fromRegionId != null && _fromRegionId == _toRegionId) {
      setState(() => _error = 'Ikkala hudud bir xil bo‘lishi mumkin emas.');
      return;
    }

    setState(() {
      _saving = true;
      _error = null;
    });

    final payload = {
      'transactionDate': DateFormat('yyyy-MM-dd').format(_date),
      'fromRegionId': _fromRegionId,
      'toRegionId': _toRegionId,
      'fromCashRegisterId': _fromCashRegisterId,
      'toCashRegisterId': _toCashRegisterId,
      'investorId': _investorId,
      'amount': double.parse(_amountController.text.replaceAll(',', '.')),
      'note': _noteController.text.trim().isEmpty
          ? null
          : _noteController.text.trim(),
    };

    try {
      if (_isEditing) {
        await ApiClient.instance
            .updateRegionTransfer(widget.existing!.id, payload);
      } else {
        await ApiClient.instance.createRegionTransfer(payload);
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

    final fromCurrencyId = _currencyIdFor(_fromCashRegisterId);
    final toCurrencyId = _currencyIdFor(_toCashRegisterId);
    final currencyMismatch = fromCurrencyId != null &&
        toCurrencyId != null &&
        fromCurrencyId != toCurrencyId;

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
                    ? "Ichki o'tkazma — tahrirlash"
                    : "Ichki o'tkazma qo'shish",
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
              const SizedBox(height: 20),
              const Text('Qayerdan (pul chiqadi)',
                  style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700)),
              const SizedBox(height: 8),
              OrgCascadeFields(
                regionId: _fromRegionId,
                defaultRegionId: widget.defaultRegionId,
                onRegionChanged: (value) =>
                    setState(() => _fromRegionId = value),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<int>(
                initialValue: _fromCashRegisterId,
                isExpanded: true,
                decoration: const InputDecoration(
                    labelText: 'Kassa',
                    prefixIcon: Icon(Icons.call_made_rounded)),
                items: passiveOptions(_cashRegisters, _fromCashRegisterId)
                    .map((c) =>
                        DropdownMenuItem(value: c.id, child: Text(c.name)))
                    .toList(),
                onChanged: (value) =>
                    setState(() => _fromCashRegisterId = value),
                validator: (value) =>
                    value == null ? 'Qaysi kassadan tanlanishi shart.' : null,
              ),
              const SizedBox(height: 20),
              const Text('Qayerga (pul tushadi)',
                  style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700)),
              const SizedBox(height: 8),
              OrgCascadeFields(
                regionId: _toRegionId,
                defaultRegionId: widget.defaultRegionId,
                onRegionChanged: (value) =>
                    setState(() => _toRegionId = value),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<int>(
                initialValue: _toCashRegisterId,
                isExpanded: true,
                decoration: const InputDecoration(
                    labelText: 'Kassa',
                    prefixIcon: Icon(Icons.call_received_rounded)),
                items: passiveOptions(_cashRegisters, _toCashRegisterId)
                    .map((c) =>
                        DropdownMenuItem(value: c.id, child: Text(c.name)))
                    .toList(),
                onChanged: (value) =>
                    setState(() => _toCashRegisterId = value),
                validator: (value) =>
                    value == null ? 'Qaysi kassaga tanlanishi shart.' : null,
              ),
              const SizedBox(height: 20),
              DropdownButtonFormField<int>(
                initialValue: _investorId,
                isExpanded: true,
                decoration: const InputDecoration(
                    labelText: 'Investor',
                    helperText:
                        "Pul bilan birga uning kapitali ham shu hududga ko'chadi",
                    prefixIcon: Icon(Icons.diversity_3_rounded)),
                items: [
                  ...passiveOptions(_investors, _investorId).map((i) =>
                      DropdownMenuItem(value: i.id, child: Text(i.name))),
                  const DropdownMenuItem(
                      value: inlineCreateSentinel,
                      child: Text("+ Yangi qo'shish")),
                ],
                onChanged: (value) {
                  if (value == inlineCreateSentinel) {
                    _createInvestorInline();
                    return;
                  }
                  setState(() => _investorId = value);
                },
                validator: (value) =>
                    value == null ? 'Investor tanlanishi shart.' : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _amountController,
                decoration: InputDecoration(
                    labelText:
                        'Summa (${_currencyNameFor(_fromCashRegisterId) ?? '-'})',
                    prefixIcon: const Icon(Icons.payments_outlined)),
                keyboardType:
                    const TextInputType.numberWithOptions(decimal: true),
                onChanged: (_) => setState(() {}),
                validator: (value) {
                  final amount =
                      double.tryParse((value ?? '').replaceAll(',', '.'));
                  return (amount == null || amount <= 0)
                      ? 'Summa noto‘g‘ri kiritildi.'
                      : null;
                },
              ),
              if (currencyMismatch) ...[
                const SizedBox(height: 8),
                Text(
                  "Ikkala kassaning valyutasi bir xil bo'lishi kerak — "
                  "valyuta ham o'zgarsa Konvertatsiya hujjatidan foydalaning.",
                  style: TextStyle(
                      color: Theme.of(context).colorScheme.error,
                      fontSize: 12.5,
                      fontWeight: FontWeight.w600),
                ),
              ],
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
