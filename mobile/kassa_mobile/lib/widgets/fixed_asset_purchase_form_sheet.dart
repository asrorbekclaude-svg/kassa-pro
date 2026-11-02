import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api_client.dart';
import '../models/models.dart';
import 'inline_create_dialog.dart';
import 'org_cascade_fields.dart';

/// Add/edit form for Hujjatlar > Asosiy vosita sotib olish - written to
/// cash_transactions as a Chiqim under the hood (like Xarajat), but with
/// fixed_asset_id + useful_life_months instead of expense_type/name.
/// Kontragent Ta'minotchi/Mijoz/Jismoniy shaxs bo'lishi mumkin - boshqa
/// hujjatlardagi (Kirim/Chiqim) kabi ikkita bog'liq dropdown bilan -
/// mirrors the web app's renderFixedAssetPurchaseFormFields.
class FixedAssetPurchaseFormSheet extends StatefulWidget {
  final FixedAssetPurchase? existing;
  final int? defaultRegionId;

  const FixedAssetPurchaseFormSheet(
      {super.key, this.existing, this.defaultRegionId});

  @override
  State<FixedAssetPurchaseFormSheet> createState() =>
      _FixedAssetPurchaseFormSheetState();
}

class _FixedAssetPurchaseFormSheetState
    extends State<FixedAssetPurchaseFormSheet> {
  final _formKey = GlobalKey<FormState>();

  DateTime _date = DateTime.now();
  int? _regionId;
  int? _currencyId;
  String? _counterpartyType;
  int? _counterpartyId;
  int? _fixedAssetId;
  final _usefulLifeController = TextEditingController();
  final _amountController = TextEditingController();
  final _noteController = TextEditingController();

  List<NamedItem> _currencies = [];
  List<NamedItem> _counterpartyOptions = [];
  List<NamedItem> _fixedAssets = [];

  bool _loading = true;
  bool _saving = false;
  String? _error;

  bool get _isEditing => widget.existing != null;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _usefulLifeController.dispose();
    _amountController.dispose();
    _noteController.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final results = await Future.wait([
        ApiClient.instance.getLookup('currencies'),
        ApiClient.instance.getLookup('fixed-assets'),
      ]);
      _currencies = results[0];
      _fixedAssets = results[1];

      final existing = widget.existing;
      if (existing != null) {
        _date = existing.transactionDate;
        _regionId = existing.regionId;
        _currencyId = existing.currencyId;
        _counterpartyType = existing.counterpartyType;
        _counterpartyId = existing.counterpartyId;
        _fixedAssetId = existing.fixedAssetId;
        _usefulLifeController.text = existing.usefulLifeMonths.toString();
        _amountController.text = existing.amount.toStringAsFixed(0);
        _noteController.text = existing.note ?? '';
        _counterpartyOptions =
            await _fetchCounterpartyOptions(_counterpartyType);
      } else {
        _regionId = widget.defaultRegionId;
      }
    } catch (error) {
      _error = '$error';
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<List<NamedItem>> _fetchCounterpartyOptions(String? type) async {
    switch (type) {
      case 'supplier':
        return ApiClient.instance.getSuppliers();
      case 'customer':
        return ApiClient.instance.getCustomers();
      case 'individual':
        return ApiClient.instance.getIndividuals();
      default:
        return [];
    }
  }

  Future<void> _onCounterpartyTypeChanged(String? type) async {
    setState(() {
      _counterpartyType = type;
      _counterpartyId = null;
      _counterpartyOptions = [];
    });
    final options = await _fetchCounterpartyOptions(type);
    if (mounted) setState(() => _counterpartyOptions = options);
  }

  String? get _counterpartyResourceKey {
    switch (_counterpartyType) {
      case 'supplier':
        return 'suppliers';
      case 'customer':
        return 'customers';
      case 'individual':
        return 'individuals';
      default:
        return null;
    }
  }

  Future<void> _createCounterpartyInline() async {
    final resource = _counterpartyResourceKey;
    if (resource == null) return;
    final created = await showInlineCreateDialog(context, resource);
    if (created == null || !mounted) return;
    setState(() {
      _counterpartyOptions = [..._counterpartyOptions, created];
      _counterpartyId = created.id;
    });
  }

  Future<void> _createFixedAssetInline() async {
    final created = await showInlineCreateDialog(context, 'fixed-assets');
    if (created == null || !mounted) return;
    setState(() {
      _fixedAssets = [..._fixedAssets, created];
      _fixedAssetId = created.id;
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
    final amount = double.parse(_amountController.text.replaceAll(',', '.'));
    final usefulLife = int.parse(_usefulLifeController.text);

    setState(() {
      _saving = true;
      _error = null;
    });

    final payload = {
      'transactionDate': DateFormat('yyyy-MM-dd').format(_date),
      'regionId': _regionId,
      'currencyId': _currencyId,
      'counterpartyType': _counterpartyType,
      'counterpartyId': _counterpartyId,
      'fixedAssetId': _fixedAssetId,
      'usefulLifeMonths': usefulLife,
      'amount': amount,
      'note': _noteController.text.trim().isEmpty
          ? null
          : _noteController.text.trim(),
    };

    try {
      if (_isEditing) {
        await ApiClient.instance
            .updateFixedAssetPurchase(widget.existing!.id, payload);
      } else {
        await ApiClient.instance.createFixedAssetPurchase(payload);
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
                    ? 'Asosiy vosita sotib olish — tahrirlash'
                    : "Asosiy vosita sotib olish qo'shish",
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
                initialValue: _currencyId,
                isExpanded: true,
                decoration: const InputDecoration(
                    labelText: 'Valyuta',
                    prefixIcon: Icon(Icons.attach_money_rounded)),
                items: _currencies
                    .map((c) =>
                        DropdownMenuItem(value: c.id, child: Text(c.name)))
                    .toList(),
                onChanged: (value) => setState(() => _currencyId = value),
                validator: (value) =>
                    value == null ? 'Valyuta tanlanishi shart.' : null,
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: _counterpartyType,
                isExpanded: true,
                decoration: const InputDecoration(
                    labelText: 'Kontragent turi',
                    prefixIcon: Icon(Icons.groups_outlined)),
                items: const [
                  DropdownMenuItem(
                      value: 'supplier', child: Text('Ta‘minotchi')),
                  DropdownMenuItem(value: 'customer', child: Text('Mijoz')),
                  DropdownMenuItem(
                      value: 'individual', child: Text('Jismoniy shaxs')),
                ],
                onChanged: _onCounterpartyTypeChanged,
                validator: (value) =>
                    value == null ? 'Kontragent turi tanlanishi shart.' : null,
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<int>(
                initialValue: _counterpartyId,
                isExpanded: true,
                decoration: const InputDecoration(
                    labelText: 'Kimdan',
                    prefixIcon: Icon(Icons.person_outline_rounded)),
                items: [
                  ...passiveOptions(_counterpartyOptions, _counterpartyId)
                      .map((c) =>
                          DropdownMenuItem(value: c.id, child: Text(c.name))),
                  if (_counterpartyType != null)
                    const DropdownMenuItem(
                        value: inlineCreateSentinel,
                        child: Text("+ Yangi qo'shish")),
                ],
                onChanged: _counterpartyType == null
                    ? null
                    : (value) {
                        if (value == inlineCreateSentinel) {
                          _createCounterpartyInline();
                          return;
                        }
                        setState(() => _counterpartyId = value);
                      },
                validator: (value) =>
                    value == null ? 'Kontragent tanlanishi shart.' : null,
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<int>(
                initialValue: _fixedAssetId,
                isExpanded: true,
                decoration: const InputDecoration(
                    labelText: 'Asosiy vosita',
                    prefixIcon: Icon(Icons.precision_manufacturing_outlined)),
                items: [
                  ...passiveOptions(_fixedAssets, _fixedAssetId).map((f) =>
                      DropdownMenuItem(value: f.id, child: Text(f.name))),
                  const DropdownMenuItem(
                      value: inlineCreateSentinel,
                      child: Text("+ Yangi qo'shish")),
                ],
                onChanged: (value) {
                  if (value == inlineCreateSentinel) {
                    _createFixedAssetInline();
                    return;
                  }
                  setState(() => _fixedAssetId = value);
                },
                validator: (value) =>
                    value == null ? 'Asosiy vosita tanlanishi shart.' : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _usefulLifeController,
                decoration: const InputDecoration(
                    labelText: 'Foydalanish muddati (oy)',
                    prefixIcon: Icon(Icons.schedule_rounded)),
                keyboardType: TextInputType.number,
                validator: (value) {
                  final months = int.tryParse(value ?? '');
                  return (months == null || months <= 0)
                      ? 'Foydalanish muddati noto‘g‘ri kiritildi.'
                      : null;
                },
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
