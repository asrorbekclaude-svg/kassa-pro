import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api_client.dart';
import '../models/models.dart';

/// Ma'lumotlar > Valyuta > Kurs add/edit form. Mirrors the web app's
/// renderCurrencyRateFormFields/collectCurrencyRatePayload: the company's
/// own currency is fixed (looked up from Ma'lumotlar > Kompaniya's "Asosiy
/// valyuta"), the user only picks the *other* currency, a date, and either
/// side of the exchange rate (the two rate fields stay in sync).
class CurrencyRateFormSheet extends StatefulWidget {
  final CurrencyRate? existing;
  const CurrencyRateFormSheet({super.key, this.existing});

  @override
  State<CurrencyRateFormSheet> createState() => _CurrencyRateFormSheetState();
}

class _CurrencyRateFormSheetState extends State<CurrencyRateFormSheet> {
  final _formKey = GlobalKey<FormState>();
  final _rateController = TextEditingController();
  final _inverseController = TextEditingController();
  bool _syncing = false;

  List<NamedItem> _currencies = [];
  int? _companyCurrencyId;
  String? _companyCurrencyName;
  int? _baseCurrencyId;
  DateTime _rateDate = DateTime.now();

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
    _rateController.dispose();
    _inverseController.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final results = await Future.wait([
        ApiClient.instance.getLookup('currencies'),
        ApiClient.instance.getLookup('companies'),
        ApiClient.instance.checkSession(),
      ]);
      _currencies = results[0] as List<NamedItem>;
      final companies = results[1] as List<NamedItem>;
      final profile = results[2] as UserAccount?;

      final existing = widget.existing;
      if (existing != null) {
        _companyCurrencyId = existing.currencyId;
        _companyCurrencyName = existing.currencyName;
        _baseCurrencyId = existing.baseCurrencyId;
        _rateDate = existing.rateDate;
        _rateController.text = _formatRate(existing.rate);
        if (existing.rate > 0) {
          _inverseController.text = _formatRate(1 / existing.rate);
        }
      } else {
        final company = companies.cast<NamedItem?>().firstWhere(
              (c) => c?.id == profile?.companyId,
              orElse: () => null,
            );
        _companyCurrencyId = company?.parentId;
        _companyCurrencyName = company?.parentName;
      }
    } catch (error) {
      _error = '$error';
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  // 1/x hisoblab 6 xonagacha yaxlitlaydi, lekin ortiqcha dumli nollarni
  // ("12000.000000") olib tashlaydi - goods_receipt/livestock_batch
  // formalaridagi _formatRate bilan bir xil mantiq.
  String _formatRate(double value) {
    if (value == 0) return '';
    var text = value.toStringAsFixed(6);
    if (text.contains('.')) {
      text = text.replaceFirst(RegExp(r'0+$'), '');
      text = text.replaceFirst(RegExp(r'\.$'), '');
    }
    return text;
  }

  void _onRateChanged(String value) {
    if (_syncing) return;
    final parsed = double.tryParse(value.replaceAll(',', '.'));
    if (parsed == null || parsed <= 0) return;
    _syncing = true;
    _inverseController.text = _formatRate(1 / parsed);
    _syncing = false;
  }

  void _onInverseChanged(String value) {
    if (_syncing) return;
    final parsed = double.tryParse(value.replaceAll(',', '.'));
    if (parsed == null || parsed <= 0) return;
    _syncing = true;
    _rateController.text = _formatRate(1 / parsed);
    _syncing = false;
  }

  Future<void> _pickDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _rateDate,
      firstDate: DateTime(2000),
      lastDate: DateTime(2100),
    );
    if (picked != null) setState(() => _rateDate = picked);
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    if (_companyCurrencyId == null) {
      setState(() => _error =
          "Avval Ma'lumotlar → Kompaniya bo'limida asosiy valyutani tanlang.");
      return;
    }

    final rate = double.tryParse(_rateController.text.replaceAll(',', '.'));
    final baseCurrencyName = _currencies
        .cast<NamedItem?>()
        .firstWhere((c) => c?.id == _baseCurrencyId, orElse: () => null)
        ?.name;

    final payload = {
      'name': (_companyCurrencyName != null && baseCurrencyName != null)
          ? '$_companyCurrencyName → $baseCurrencyName'
          : '',
      'currencyId': _companyCurrencyId,
      'baseCurrencyId': _baseCurrencyId,
      'rateDate': DateFormat('yyyy-MM-dd').format(_rateDate),
      'rate': rate,
    };

    setState(() {
      _saving = true;
      _error = null;
    });

    try {
      if (widget.existing != null) {
        await ApiClient.instance
            .updateCurrencyRate(widget.existing!.id, payload);
      } else {
        await ApiClient.instance.createCurrencyRate(payload);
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

    final isLocked = widget.existing?.isLocked ?? false;
    final otherCurrencies =
        _currencies.where((c) => c.id != _companyCurrencyId).toList();
    final selectedName = _currencies
        .cast<NamedItem?>()
        .firstWhere((c) => c?.id == _baseCurrencyId, orElse: () => null)
        ?.name;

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
                widget.existing != null ? 'Kurs — tahrirlash' : "Kurs qo'shish",
                style:
                    const TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
              ),
              if (isLocked) ...[
                const SizedBox(height: 8),
                const Text(
                  "Bu kurs kompaniyaning asosiy valyutasi uchun avtomatik yaratilgan va o'zgartirib bo'lmaydi.",
                  style: TextStyle(color: Colors.orange, fontSize: 12.5),
                ),
              ],
              const SizedBox(height: 16),
              DropdownButtonFormField<int>(
                initialValue: _baseCurrencyId,
                isExpanded: true,
                decoration: const InputDecoration(
                    labelText: 'Qaysi valyutaning kursini kiritmoqchisiz',
                    prefixIcon: Icon(Icons.currency_exchange_rounded)),
                items: otherCurrencies
                    .map((c) =>
                        DropdownMenuItem(value: c.id, child: Text(c.name)))
                    .toList(),
                onChanged: isLocked
                    ? null
                    : (value) => setState(() => _baseCurrencyId = value),
                validator: (value) =>
                    value == null ? 'Valyuta tanlanishi shart.' : null,
              ),
              const SizedBox(height: 12),
              InkWell(
                onTap: isLocked ? null : _pickDate,
                child: InputDecorator(
                  decoration: const InputDecoration(
                      labelText: 'Sana',
                      prefixIcon: Icon(Icons.calendar_today_rounded)),
                  child: Text(DateFormat('dd.MM.yyyy').format(_rateDate)),
                ),
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _rateController,
                enabled: !isLocked && _companyCurrencyId != null,
                keyboardType:
                    const TextInputType.numberWithOptions(decimal: true),
                decoration: InputDecoration(
                  labelText:
                      '1 ${_companyCurrencyName ?? "kompaniya valyutasi"} = necha ${selectedName ?? "..."}',
                  prefixIcon: const Icon(Icons.trending_up_rounded),
                ),
                onChanged: _onRateChanged,
                validator: (value) => (value == null ||
                        double.tryParse(value.replaceAll(',', '.')) == null)
                    ? 'Kurs kiritilishi shart.'
                    : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _inverseController,
                enabled: !isLocked && _companyCurrencyId != null,
                keyboardType:
                    const TextInputType.numberWithOptions(decimal: true),
                decoration: InputDecoration(
                  labelText:
                      '1 ${selectedName ?? "..."} = necha ${_companyCurrencyName ?? "kompaniya valyutasi"}',
                  prefixIcon: const Icon(Icons.trending_down_rounded),
                ),
                onChanged: _onInverseChanged,
              ),
              if (_error != null) ...[
                const SizedBox(height: 12),
                Text(_error!,
                    style: const TextStyle(
                        color: Colors.red, fontWeight: FontWeight.w600)),
              ],
              const SizedBox(height: 20),
              FilledButton(
                onPressed: (_saving || isLocked) ? null : _save,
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
