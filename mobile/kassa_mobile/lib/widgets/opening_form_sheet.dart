import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api_client.dart';
import '../models/models.dart';
import 'inline_create_dialog.dart';
import 'org_cascade_fields.dart';

enum OpeningKind { balance, debt }

/// Shared add/edit form for the two "Boshlang'ich holat" document types -
/// Kassa qoldig'i ([CashOpeningBalance]) and Kontragent qarzi
/// ([CounterpartyDebt]) - which live as separate lists/backend
/// tables-endpoints (mirroring the web app's separate 'opening-balance' and
/// 'opening-debt' doc types). The caller (Kassa qoldig'i or Kontragent qarzi
/// list) always passes [kind] to pick which payload shape [_save] builds and
/// which endpoint it calls; editing infers the kind from the existing
/// record's runtime type instead, since it already lives in one specific
/// table.
class OpeningFormSheet extends StatefulWidget {
  final dynamic existing; // CashOpeningBalance? or CounterpartyDebt?
  final int? defaultRegionId;
  final OpeningKind? kind; // required when existing == null

  const OpeningFormSheet(
      {super.key, this.existing, this.defaultRegionId, this.kind});

  @override
  State<OpeningFormSheet> createState() => _OpeningFormSheetState();
}

class _OpeningFormSheetState extends State<OpeningFormSheet> {
  final _formKey = GlobalKey<FormState>();

  OpeningKind _kind = OpeningKind.balance;
  DateTime _date = DateTime.now();
  int? _regionId;
  int? _cashRegisterId;
  String? _counterpartyType;
  int? _counterpartyId;
  int? _currencyId;
  String _direction = 'they_owe_us';
  final _amountController = TextEditingController();
  final _noteController = TextEditingController();

  List<NamedItem> _cashRegisters = [];
  List<NamedItem> _currencies = [];
  List<NamedItem> _counterpartyOptions = [];
  String? _balanceHint;

  bool _loading = true;
  bool _saving = false;
  String? _error;

  bool get _isEditing => widget.existing != null;

  @override
  void initState() {
    super.initState();
    final existing = widget.existing;
    if (existing is CounterpartyDebt) {
      _kind = OpeningKind.debt;
    } else if (existing is CashOpeningBalance) {
      _kind = OpeningKind.balance;
    } else if (widget.kind != null) {
      _kind = widget.kind!;
    }
    _loadInitialData();
  }

  @override
  void dispose() {
    _amountController.dispose();
    _noteController.dispose();
    super.dispose();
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

  Future<void> _loadInitialData() async {
    try {
      final results = await Future.wait([
        ApiClient.instance.getMyCashRegisters(),
        ApiClient.instance.getLookup('currencies'),
      ]);
      _cashRegisters = results[0];
      _currencies = results[1];

      final existing = widget.existing;
      if (existing is CashOpeningBalance) {
        _date = existing.transactionDate;
        _regionId = existing.regionId;
        _cashRegisterId = existing.cashRegisterId;
        _amountController.text = existing.amount.toStringAsFixed(0);
        _noteController.text = existing.note ?? '';
      } else if (existing is CounterpartyDebt) {
        _date = existing.transactionDate;
        _regionId = existing.regionId;
        _counterpartyType = existing.counterpartyType;
        _counterpartyId = existing.counterpartyId;
        _currencyId = existing.currencyId;
        _direction = existing.direction;
        _amountController.text = existing.amount.toStringAsFixed(0);
        _noteController.text = existing.note ?? '';
        if (_counterpartyType != null) {
          _counterpartyOptions =
              await _fetchCounterpartyOptions(_counterpartyType);
        }
        await _refreshBalanceHint();
      } else {
        _regionId = widget.defaultRegionId;
      }
    } catch (error) {
      _error = '$error';
    } finally {
      if (mounted) setState(() => _loading = false);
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

  /// Mirrors the web app's updateCounterpartyBalanceHint: shows the
  /// counterparty's existing balance in the selected currency as a
  /// read-only hint - purely informational, not sent in the payload.
  Future<void> _refreshBalanceHint() async {
    if (_counterpartyType == null ||
        _counterpartyId == null ||
        _currencyId == null) {
      if (mounted) setState(() => _balanceHint = null);
      return;
    }
    try {
      final detail = await ApiClient.instance
          .getCounterpartyBalance(_counterpartyType!, _counterpartyId!);
      final row =
          CounterpartyBalanceDetail.forCurrency(detail.debts, _currencyId);
      if (!mounted) return;
      if (row == null) {
        setState(() => _balanceHint = "Joriy qarzi yo'q.");
        return;
      }
      final abs = row.balance.abs().toStringAsFixed(0);
      setState(() => _balanceHint = row.balance > 0
          ? 'Sizga qarzdor: $abs ${row.currencyName}'
          : 'Siz qarzdor: $abs ${row.currencyName}');
    } catch (_) {
      if (mounted) setState(() => _balanceHint = null);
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

    final note = _noteController.text.trim().isEmpty
        ? null
        : _noteController.text.trim();
    final transactionDate = DateFormat('yyyy-MM-dd').format(_date);

    try {
      if (_kind == OpeningKind.balance) {
        final payload = {
          'cashRegisterId': _cashRegisterId,
          'regionId': _regionId,
          'transactionDate': transactionDate,
          'amount': amount,
          'note': note,
        };
        if (_isEditing) {
          await ApiClient.instance.updateCashOpeningBalance(
              (widget.existing as CashOpeningBalance).id, payload);
        } else {
          await ApiClient.instance.createCashOpeningBalance(payload);
        }
      } else {
        final payload = {
          'counterpartyType': _counterpartyType,
          'counterpartyId': _counterpartyId,
          'regionId': _regionId,
          'currencyId': _currencyId,
          'direction': _direction,
          'transactionDate': transactionDate,
          'amount': amount,
          'note': note,
        };
        if (_isEditing) {
          await ApiClient.instance
              .updateDebt((widget.existing as CounterpartyDebt).id, payload);
        } else {
          await ApiClient.instance.createDebt(payload);
        }
      }
      if (mounted) Navigator.of(context).pop(true);
    } on ApiException catch (error) {
      setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  int? get _invoiceNumber {
    final existing = widget.existing;
    if (existing is CashOpeningBalance) return existing.invoiceNumber;
    if (existing is CounterpartyDebt) return existing.invoiceNumber;
    return null;
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const SizedBox(
          height: 220, child: Center(child: CircularProgressIndicator()));
    }

    final kindLabel =
        _kind == OpeningKind.balance ? "Kassa qoldig'i" : 'Kontragent qarzi';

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
                _isEditing ? '$kindLabel — tahrirlash' : "$kindLabel qo'shish",
                style:
                    const TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
              ),
              if (_invoiceNumber != null) ...[
                const SizedBox(height: 12),
                InputDecorator(
                  decoration: const InputDecoration(
                      labelText: 'Faktura raqami',
                      prefixIcon: Icon(Icons.confirmation_number_outlined)),
                  child: Text('№$_invoiceNumber'),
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
              if (_kind == OpeningKind.balance) ...[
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
              ] else ...[
                SegmentedButton<String>(
                  segments: const [
                    ButtonSegment(
                        value: 'they_owe_us', label: Text('Ular bizga')),
                    ButtonSegment(
                        value: 'we_owe_them', label: Text('Biz ularga')),
                  ],
                  selected: {_direction},
                  onSelectionChanged: (value) =>
                      setState(() => _direction = value.first),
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
                        value: 'supplier', child: Text('Yuk beruvchi')),
                    DropdownMenuItem(value: 'customer', child: Text('Mijoz')),
                    DropdownMenuItem(
                        value: 'individual', child: Text('Jismoniy shaxs')),
                  ],
                  onChanged: _onCounterpartyTypeChanged,
                  validator: (value) => value == null
                      ? 'Kontragent turi tanlanishi shart.'
                      : null,
                ),
                const SizedBox(height: 12),
                DropdownButtonFormField<int>(
                  initialValue: _counterpartyId,
                  isExpanded: true,
                  decoration: const InputDecoration(
                      labelText: 'Kontragent',
                      prefixIcon: Icon(Icons.person_outline_rounded)),
                  items: [
                    ...passiveOptions(_counterpartyOptions, _counterpartyId)
                        .map((c) => DropdownMenuItem(
                            value: c.id, child: Text(c.name))),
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
                          _refreshBalanceHint();
                        },
                  validator: (value) =>
                      value == null ? 'Kontragent tanlanishi shart.' : null,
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
                  onChanged: (value) {
                    setState(() => _currencyId = value);
                    _refreshBalanceHint();
                  },
                  validator: (value) =>
                      value == null ? 'Valyuta tanlanishi shart.' : null,
                ),
                if (_balanceHint != null) ...[
                  const SizedBox(height: 8),
                  Text(_balanceHint!,
                      style: TextStyle(
                          color: Theme.of(context).colorScheme.primary,
                          fontWeight: FontWeight.w600,
                          fontSize: 12.5)),
                ],
                const SizedBox(height: 12),
              ],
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
