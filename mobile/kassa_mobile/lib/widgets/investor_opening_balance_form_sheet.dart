import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api_client.dart';
import '../models/models.dart';
import 'inline_create_dialog.dart';
import 'org_cascade_fields.dart';

/// Add/edit form for Hujjatlar > Boshlang'ich holat > Investor boshlang'ich
/// qoldig'i - mirrors the web app's investor-balance slice of
/// renderOpeningFormFields.
class InvestorOpeningBalanceFormSheet extends StatefulWidget {
  final InvestorOpeningBalance? existing;
  final int? defaultRegionId;

  const InvestorOpeningBalanceFormSheet(
      {super.key, this.existing, this.defaultRegionId});

  @override
  State<InvestorOpeningBalanceFormSheet> createState() =>
      _InvestorOpeningBalanceFormSheetState();
}

class _InvestorOpeningBalanceFormSheetState
    extends State<InvestorOpeningBalanceFormSheet> {
  final _formKey = GlobalKey<FormState>();

  DateTime _date = DateTime.now();
  int? _regionId;
  int? _investorId;
  int? _currencyId;
  final _amountController = TextEditingController();
  final _noteController = TextEditingController();

  List<NamedItem> _currencies = [];
  List<NamedItem> _investors = [];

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
    _amountController.dispose();
    _noteController.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final results = await Future.wait([
        ApiClient.instance.getLookup('currencies'),
        ApiClient.instance.getLookup('investors'),
      ]);
      _currencies = results[0];
      _investors = results[1];

      final existing = widget.existing;
      if (existing != null) {
        _date = existing.transactionDate;
        _regionId = existing.regionId;
        _investorId = existing.investorId;
        _currencyId = existing.currencyId;
        _amountController.text = existing.amount.toStringAsFixed(0);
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

  Future<void> _createInvestorInline() async {
    final created = await showInlineCreateDialog(context, 'investors',
        prefillParent: {'parentId': _regionId});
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
    final amount = double.parse(_amountController.text.replaceAll(',', '.'));

    setState(() {
      _saving = true;
      _error = null;
    });

    final payload = {
      'investorId': _investorId,
      'regionId': _regionId,
      'currencyId': _currencyId,
      'transactionDate': DateFormat('yyyy-MM-dd').format(_date),
      'amount': amount,
      'note': _noteController.text.trim().isEmpty
          ? null
          : _noteController.text.trim(),
    };

    try {
      if (_isEditing) {
        await ApiClient.instance
            .updateInvestorOpeningBalance(widget.existing!.id, payload);
      } else {
        await ApiClient.instance.createInvestorOpeningBalance(payload);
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
                    ? 'Investor boshlang‘ich qoldig‘i — tahrirlash'
                    : "Investor boshlang‘ich qoldig‘i qo'shish",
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
                initialValue: _investorId,
                isExpanded: true,
                decoration: const InputDecoration(
                    labelText: 'Investor',
                    prefixIcon: Icon(Icons.groups_2_outlined)),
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
