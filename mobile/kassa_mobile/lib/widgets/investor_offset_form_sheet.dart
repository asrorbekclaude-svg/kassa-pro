import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api_client.dart';
import '../models/models.dart';
import 'inline_create_dialog.dart';
import 'org_cascade_fields.dart';

/// Add/edit form for Hujjatlar > Kassa > Investor o'zaro hisobi - the
/// investor's KAPITAL and the debt we owe them eat each other, with no cash
/// moving. Mirrors the web app's renderInvestorOffsetFormFields.
///
/// The server takes a SIGNED amount (positive = capital grows), but the user
/// is never asked to type a minus: the direction is a separate dropdown and
/// the amount is always entered positive - exactly like the web form and the
/// "Kontragent qarzi" document.
enum _OffsetDirection { debtToCapital, capitalToDebt }

const _directionLabels = {
  _OffsetDirection.debtToCapital: "Qarzimiz kapitalga o'tadi",
  _OffsetDirection.capitalToDebt: 'Kapitaldan qarz yopiladi',
};

// Nomning o'zi ikki xil o'qilishi mumkin - kapital qaysi tomonga siljishini
// hint bir qatorda aytib turadi (web formadagi bilan bir xil matn).
const _directionHints = {
  _OffsetDirection.debtToCapital: 'Kapital ortadi, unga qarzimiz shuncha kamayadi.',
  _OffsetDirection.capitalToDebt:
      'Kapital kamayadi, uning bizga qarzi shuncha kamayadi.',
};

class InvestorOffsetFormSheet extends StatefulWidget {
  final InvestorOffset? existing;
  final int? defaultRegionId;

  const InvestorOffsetFormSheet({super.key, this.existing, this.defaultRegionId});

  @override
  State<InvestorOffsetFormSheet> createState() => _InvestorOffsetFormSheetState();
}

class _InvestorOffsetFormSheetState extends State<InvestorOffsetFormSheet> {
  final _formKey = GlobalKey<FormState>();
  final _amountController = TextEditingController();
  final _noteController = TextEditingController();
  final _amountFormat = NumberFormat.decimalPattern('uz');

  DateTime _date = DateTime.now();
  int? _regionId;
  int? _investorId;
  int? _currencyId;
  _OffsetDirection _direction = _OffsetDirection.debtToCapital;

  List<NamedItem> _currencies = [];
  List<NamedItem> _investors = [];

  // Tanlangan Investor + Hudud + Valyuta kesimidagi joriy holat (hint uchun).
  double? _capital;
  double? _debtBalance;
  int _balanceRequestToken = 0;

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
        _direction = existing.toCapital
            ? _OffsetDirection.debtToCapital
            : _OffsetDirection.capitalToDebt;
        _amountController.text = existing.amount.abs().toStringAsFixed(0);
        _noteController.text = existing.note ?? '';
      } else {
        _regionId = widget.defaultRegionId;
      }
    } catch (error) {
      _error = '$error';
    } finally {
      if (mounted) setState(() => _loading = false);
    }
    _refreshBalances();
  }

  /// Investorning aynan SHU HUDUDdagi kapitali va qarz balansi - qaysi
  /// summani "yeyish" mumkinligi shundan bilinadi. Server regionId berilganda
  /// ikkala qoldiqni ham shu hudud bo'yicha hisoblab beradi.
  Future<void> _refreshBalances() async {
    final investorId = _investorId;
    final regionId = _regionId;
    final currencyId = _currencyId;
    if (investorId == null || regionId == null || currencyId == null) {
      if (mounted) {
        setState(() {
          _capital = null;
          _debtBalance = null;
        });
      }
      return;
    }
    final token = ++_balanceRequestToken;
    try {
      final detail = await ApiClient.instance
          .getCounterpartyBalance('investor', investorId, regionId: regionId);
      if (!mounted || token != _balanceRequestToken) return;
      setState(() {
        _capital =
            CounterpartyBalanceDetail.forCurrency(detail.capital, currencyId)
                    ?.balance ??
                0;
        _debtBalance =
            CounterpartyBalanceDetail.forCurrency(detail.debts, currencyId)
                    ?.balance ??
                0;
      });
    } catch (_) {
      if (!mounted || token != _balanceRequestToken) return;
      setState(() {
        _capital = null;
        _debtBalance = null;
      });
    }
  }

  /// Qarzni to'liq yopadigan summa va yo'nalish (qarz bo'lmasa - null).
  ({_OffsetDirection direction, double amount})? get _suggestion {
    final balance = _debtBalance;
    if (balance == null || balance == 0) return null;
    return balance < 0
        ? (direction: _OffsetDirection.debtToCapital, amount: -balance)
        : (direction: _OffsetDirection.capitalToDebt, amount: balance);
  }

  Future<void> _createInvestorInline() async {
    final created = await showInlineCreateDialog(context, 'investors',
        prefillParent: {'parentId': _regionId});
    if (created == null || !mounted) return;
    setState(() {
      _investors = [..._investors, created];
      _investorId = created.id;
    });
    _refreshBalances();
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
    final amount =
        double.parse(_amountController.text.replaceAll(',', '.')).abs();

    setState(() {
      _saving = true;
      _error = null;
    });

    final payload = {
      'transactionDate': DateFormat('yyyy-MM-dd').format(_date),
      'regionId': _regionId,
      'investorId': _investorId,
      'currencyId': _currencyId,
      // Ishorali summa: musbat - kapital ortadi.
      'amount': _direction == _OffsetDirection.capitalToDebt ? -amount : amount,
      'note': _noteController.text.trim().isEmpty
          ? null
          : _noteController.text.trim(),
    };

    try {
      if (_isEditing) {
        await ApiClient.instance.updateInvestorOffset(widget.existing!.id, payload);
      } else {
        await ApiClient.instance.createInvestorOffset(payload);
      }
      if (mounted) Navigator.of(context).pop(true);
    } on ApiException catch (error) {
      setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  String _currencyName() {
    for (final c in _currencies) {
      if (c.id == _currencyId) return c.name;
    }
    return '';
  }

  Widget? _balanceHint() {
    final capital = _capital;
    final debtBalance = _debtBalance;
    if (capital == null || debtBalance == null) return null;

    final currency = _currencyName();
    String money(double value) => '${_amountFormat.format(value)} $currency';

    final parts = ['Kapitali (shu hududda): ${money(capital)}'];
    if (debtBalance < 0) {
      parts.add('Unga qarzimiz: ${money(-debtBalance)}');
    } else if (debtBalance > 0) {
      parts.add('U bizga qarzdor: ${money(debtBalance)}');
    } else {
      parts.add("Qarz yo'q");
    }

    final entered =
        double.tryParse(_amountController.text.replaceAll(',', '.')) ?? 0;
    final overdraft =
        _direction == _OffsetDirection.capitalToDebt && entered > capital;
    if (overdraft) parts.add("summa kapitaldan ko'p — kapital minusga tushadi");

    return Text(
      '${_directionHints[_direction]!} ${parts.join(' · ')}',
      style: TextStyle(
        fontSize: 12.5,
        fontWeight: FontWeight.w600,
        color: overdraft
            ? Theme.of(context).colorScheme.error
            : Theme.of(context).textTheme.bodySmall?.color,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const SizedBox(
          height: 220, child: Center(child: CircularProgressIndicator()));
    }

    final suggestion = _suggestion;
    final hint = _balanceHint();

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
                    ? "Investor o'zaro hisobi — tahrirlash"
                    : "Investor o'zaro hisobi qo'shish",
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
                onRegionChanged: (value) {
                  setState(() => _regionId = value);
                  _refreshBalances();
                },
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<int>(
                initialValue: _investorId,
                isExpanded: true,
                decoration: const InputDecoration(
                    labelText: 'Investor',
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
                  _refreshBalances();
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
                onChanged: (value) {
                  setState(() => _currencyId = value);
                  _refreshBalances();
                },
                validator: (value) =>
                    value == null ? 'Valyuta tanlanishi shart.' : null,
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<_OffsetDirection>(
                initialValue: _direction,
                isExpanded: true,
                decoration: const InputDecoration(
                    labelText: "Yo'nalish",
                    prefixIcon: Icon(Icons.swap_vert_rounded)),
                items: _OffsetDirection.values
                    .map((d) => DropdownMenuItem(
                        value: d, child: Text(_directionLabels[d]!)))
                    .toList(),
                onChanged: (value) =>
                    setState(() => _direction = value ?? _direction),
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _amountController,
                decoration: const InputDecoration(
                    labelText: 'Summa',
                    prefixIcon: Icon(Icons.payments_outlined)),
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
              if (hint != null) ...[
                const SizedBox(height: 8),
                hint,
              ],
              if (suggestion != null) ...[
                const SizedBox(height: 8),
                OutlinedButton.icon(
                  onPressed: () {
                    setState(() {
                      _direction = suggestion.direction;
                      _amountController.text =
                          suggestion.amount.toStringAsFixed(0);
                    });
                  },
                  icon: const Icon(Icons.auto_fix_high_rounded, size: 18),
                  label: const Text("Qarzni to'liq yopish"),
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
