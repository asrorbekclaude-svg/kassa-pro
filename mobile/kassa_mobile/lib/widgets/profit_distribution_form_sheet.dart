import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api_client.dart';
import '../format.dart';
import '../models/models.dart';
import '../theme.dart';
import 'org_cascade_fields.dart';

const _amountFormat = appAmountFormat;
final _periodDateFormat = DateFormat('dd.MM.yyyy');

/// Add/edit form for Hujjatlar > Kassa > Foyda taqsimoti - the most involved
/// document type in the app: a per-investor grid of Ulush%/Foyda-Zarar
/// fields, optionally auto-filled (proportionally to each investor's
/// declared share) from the still-undistributed net profit/loss for a
/// chosen Hudud+Sana via the "Yuklash" button. Mirrors the web app's
/// renderProfitDistributionFormFields/collectProfitDistributionPayload
/// one-for-one, including that "Yuklash" and the summary breakdown only
/// exist for NEW documents (editing just shows/edits the saved rows).
class ProfitDistributionFormSheet extends StatefulWidget {
  final ProfitDistribution? existing;
  final int? defaultRegionId;

  const ProfitDistributionFormSheet(
      {super.key, this.existing, this.defaultRegionId});

  @override
  State<ProfitDistributionFormSheet> createState() =>
      _ProfitDistributionFormSheetState();
}

class _ProfitDistributionFormSheetState
    extends State<ProfitDistributionFormSheet> {
  final _formKey = GlobalKey<FormState>();
  final _noteController = TextEditingController();

  DateTime _date = DateTime.now();
  int? _regionId;
  int? _currencyId;

  List<NamedItem> _investors = [];
  List<NamedItem> _currencies = [];
  final Map<int, TextEditingController> _shareControllers = {};
  final Map<int, TextEditingController> _profitControllers = {};

  Map<int, ProfitDistributionPending> _pendingByCurrency = {};
  String? _periodText;
  DateTime? _lastAsOfDate;
  bool _loadingPending = false;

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
    _noteController.dispose();
    for (final c in _shareControllers.values) {
      c.dispose();
    }
    for (final c in _profitControllers.values) {
      c.dispose();
    }
    super.dispose();
  }

  String _plainNum(double value, {bool blankIfZero = false}) {
    if (blankIfZero && value == 0) return '';
    final rounded = (value * 100).round() / 100;
    return rounded == rounded.roundToDouble()
        ? rounded.toStringAsFixed(0)
        : rounded.toStringAsFixed(2);
  }

  double _parse(TextEditingController c) =>
      double.tryParse(c.text.trim().replaceAll(' ', '').replaceAll(',', '.')) ??
      0;

  Future<void> _load() async {
    try {
      final results = await Future.wait([
        ApiClient.instance.getLookup('investors'),
        ApiClient.instance.getLookup('currencies'),
      ]);
      _investors = results[0];
      _currencies = results[1];

      Map<int, ProfitDistributionItem> existingByInvestor = {};
      final existing = widget.existing;
      if (existing != null) {
        _date = existing.transactionDate;
        _regionId = existing.regionId;
        _currencyId = existing.currencyId;
        _noteController.text = existing.note ?? '';
        final items =
            await ApiClient.instance.getProfitDistributionItems(existing.id);
        existingByInvestor = {for (final it in items) it.investorId: it};
      } else {
        _regionId = widget.defaultRegionId;
      }

      // Passiv investorlar YANGI taqsimotda kartochka sifatida chiqmaydi -
      // lekin bu hujjat ALLAQACHON o'sha investorga ishora qilsa (tahrirlash),
      // uning kartochkasi qolaveradi. Mirrors the web app's investors.filter
      // in renderInvestorFormFields.
      _investors = _investors
          .where((inv) =>
              !inv.isPassive || existingByInvestor.containsKey(inv.id))
          .toList();

      for (final inv in _investors) {
        final item = existingByInvestor[inv.id];
        _shareControllers[inv.id] = TextEditingController(
            text: _plainNum(item?.sharePercent ?? inv.sharePercent ?? 0));
        _profitControllers[inv.id] = TextEditingController(
            text: item == null
                ? ''
                : _plainNum(item.profitAmount, blankIfZero: true));
      }
    } catch (error) {
      _error = '$error';
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  // 2026-10-20: avval HAR BIR investor mustaqil .round() qilinardi (butun
  // songa, hatto bitta investor 100% ulushda bo'lsa ham) - bu kasr qismini
  // (USD sentlarini) butunlay yo'qotardi (1.67 -> 2) va bir nechta
  // investorda yig'indi "Sof foyda"dan farq qilib qolardi. Endi oxirgi
  // investorga ANIQ qoldiq beriladi - mirrors web app's distributeByShare.
  void _distributeByShare(ProfitDistributionPending p) {
    double round2(double n) => (n * 100).round() / 100;
    final raws = _investors
        .map((inv) => p.profitPending * _parse(_shareControllers[inv.id]!) / 100)
        .toList();
    final sumRaw = raws.fold<double>(0, (a, b) => a + b);
    double roundedExceptLast = 0;
    for (var i = 0; i < _investors.length; i++) {
      final isLast = i == _investors.length - 1;
      final amount = isLast ? round2(sumRaw) - roundedExceptLast : round2(raws[i]);
      if (!isLast) roundedExceptLast += amount;
      _profitControllers[_investors[i].id]!.text =
          _plainNum(amount, blankIfZero: true);
    }
    setState(() {});
  }

  // Har bir valyutaning taqsimlanmagan davri BOSHQA-BOSHQA bo'lishi mumkin
  // (masalan USD oxirgi marta 01.09 da taqsimlangan, UZS esa hali umuman
  // taqsimlanmagan) - shuning uchun davr matni tanlangan valyutaning O'ZIGA
  // tegishli sinceDate'idan olinadi, ro'yxatdagi birinchi valyutanikidan emas.
  void _refreshPeriodText() {
    if (_lastAsOfDate == null) return;
    if (_currencyId == null) {
      _periodText = 'Yuqoridan Valyuta tanlang.';
      return;
    }
    final since = _pendingByCurrency[_currencyId]?.sinceDate;
    _periodText = since != null
        ? 'Davr: ${_periodDateFormat.format(since)} dan ${_periodDateFormat.format(_lastAsOfDate!)} gacha'
        : "Davr: boshidan ${_periodDateFormat.format(_lastAsOfDate!)} gacha (bu Hudud/valyuta uchun birinchi taqsimot)";
  }

  Future<void> _loadPending() async {
    if (_regionId == null) {
      setState(() => _periodText = 'Avval Hudud tanlang.');
      return;
    }
    setState(() {
      _loadingPending = true;
      _periodText = 'Yuklanmoqda...';
    });
    try {
      final asOfDate = DateFormat('yyyy-MM-dd').format(_date);
      final pending = await ApiClient.instance
          .getProfitDistributionPending(regionId: _regionId, asOfDate: asOfDate);
      _pendingByCurrency = {for (final p in pending) p.currencyId: p};
      _lastAsOfDate = _date;
      if (pending.length == 1) {
        _currencyId = pending.first.currencyId;
        _distributeByShare(pending.first);
      } else {
        _currencyId = null;
      }
      _refreshPeriodText();
    } on ApiException catch (error) {
      _periodText = error.message;
    } finally {
      if (mounted) setState(() => _loadingPending = false);
    }
  }

  double get _totalProfit => _investors.fold<double>(
      0, (sum, inv) => sum + _parse(_profitControllers[inv.id]!));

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

    final items = <Map<String, dynamic>>[];
    for (final inv in _investors) {
      final profit = _parse(_profitControllers[inv.id]!);
      if (profit == 0) continue;
      items.add({
        'investorId': inv.id,
        'sharePercent': _parse(_shareControllers[inv.id]!),
        'profitAmount': profit,
      });
    }
    if (items.isEmpty) {
      setState(() => _error = 'Foyda yoki zarar summasi kiritilishi shart.');
      return;
    }

    setState(() {
      _saving = true;
      _error = null;
    });

    final payload = {
      'transactionDate': DateFormat('yyyy-MM-dd').format(_date),
      'regionId': _regionId,
      'currencyId': _currencyId,
      'items': items,
      'note': _noteController.text.trim().isEmpty
          ? null
          : _noteController.text.trim(),
    };

    try {
      if (_isEditing) {
        await ApiClient.instance
            .updateProfitDistribution(widget.existing!.id, payload);
      } else {
        await ApiClient.instance.createProfitDistribution(payload);
      }
      if (mounted) Navigator.of(context).pop(true);
    } on ApiException catch (error) {
      setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Widget _summaryLine(String label, double value, {bool strong = false}) {
    final negative = value < 0;
    final color = negative
        ? AppColors.expense
        : (strong ? AppColors.income : null);
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 3),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(label,
              style: TextStyle(
                  fontSize: strong ? 13.5 : 12.5,
                  fontWeight: strong ? FontWeight.bold : FontWeight.normal)),
          Text(
              '${_amountFormat.format(value)} ${_pendingByCurrency[_currencyId]?.currencyName ?? ''}',
              style: TextStyle(
                  fontSize: strong ? 13.5 : 12.5,
                  fontWeight: strong ? FontWeight.bold : FontWeight.w600,
                  color: color)),
        ],
      ),
    );
  }

  Widget _buildSummaryBox() {
    final p = _pendingByCurrency[_currencyId];
    if (p == null) return const SizedBox.shrink();
    return Container(
      margin: const EdgeInsets.only(top: 12),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Theme.of(context)
            .colorScheme
            .surfaceContainerHighest
            .withValues(alpha: 0.5),
        borderRadius: BorderRadius.circular(10),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Text('Taqsimlanmagan foyda / zarar',
              style: TextStyle(fontWeight: FontWeight.bold, fontSize: 13)),
          const SizedBox(height: 4),
          if (p.salesProfit != 0) _summaryLine('Savdo foydasi', p.salesProfit),
          if (p.livestockProfit != 0)
            _summaryLine('Chorva sotuvi foydasi', p.livestockProfit),
          if (p.otherIncome != 0)
            _summaryLine('Boshqa daromadlar', p.otherIncome),
          if (p.expenses != 0) _summaryLine('Xarajatlar', -p.expenses),
          if (p.depreciation != 0)
            _summaryLine('Amortizatsiya', -p.depreciation),
          const Divider(height: 12),
          _summaryLine(p.profitPending < 0 ? 'Sof zarar' : 'Sof foyda',
              p.profitPending,
              strong: true),
        ],
      ),
    );
  }

  Widget _investorCard(NamedItem inv) {
    final colorScheme = Theme.of(context).colorScheme;
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        border: Border.all(color: colorScheme.outlineVariant),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(inv.name,
                    style: const TextStyle(fontWeight: FontWeight.w700)),
              ),
              SizedBox(
                width: 90,
                child: TextFormField(
                  controller: _shareControllers[inv.id],
                  textAlign: TextAlign.end,
                  decoration: const InputDecoration(
                      isDense: true, labelText: 'Ulush %'),
                  keyboardType:
                      const TextInputType.numberWithOptions(decimal: true),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          TextFormField(
            controller: _profitControllers[inv.id],
            decoration: const InputDecoration(
                isDense: true,
                labelText: 'Foyda / Zarar',
                prefixIcon: Icon(Icons.trending_up_rounded)),
            keyboardType: const TextInputType.numberWithOptions(
                decimal: true, signed: true),
            onChanged: (_) => setState(() {}),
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
                    ? 'Foyda taqsimoti — tahrirlash'
                    : "Foyda taqsimoti qo'shish",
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
                onRegionChanged: (value) =>
                    setState(() => _regionId = value),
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
                  setState(() {
                    _currencyId = value;
                    _refreshPeriodText();
                  });
                  final p = _pendingByCurrency[value];
                  if (!_isEditing && p != null) _distributeByShare(p);
                },
                validator: (value) =>
                    value == null ? 'Valyuta tanlanishi shart.' : null,
              ),
              if (!_isEditing) ...[
                const SizedBox(height: 12),
                Row(
                  children: [
                    OutlinedButton(
                      onPressed: _loadingPending ? null : _loadPending,
                      child: _loadingPending
                          ? const SizedBox(
                              width: 16,
                              height: 16,
                              child:
                                  CircularProgressIndicator(strokeWidth: 2))
                          : const Text('Foyda/zararni yuklash'),
                    ),
                    if (_periodText != null) ...[
                      const SizedBox(width: 10),
                      Expanded(
                        child: Text(_periodText!,
                            style: const TextStyle(fontSize: 12)),
                      ),
                    ],
                  ],
                ),
              ],
              _buildSummaryBox(),
              const SizedBox(height: 20),
              if (_investors.isEmpty)
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: 8),
                  child: Text(
                      "Investor yo'q. Avval Ma'lumotlar > Investorlar bo'limida investor qo'shing."),
                )
              else ...[
                const Text('Investorlar',
                    style: TextStyle(fontSize: 15, fontWeight: FontWeight.bold)),
                const SizedBox(height: 8),
                for (final inv in _investors) _investorCard(inv),
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 4, vertical: 8),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Text('Jami', style: TextStyle(fontWeight: FontWeight.bold)),
                      Text(
                        'Foyda / Zarar: ${_amountFormat.format(_totalProfit)}',
                        style: const TextStyle(fontWeight: FontWeight.bold),
                      ),
                    ],
                  ),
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
