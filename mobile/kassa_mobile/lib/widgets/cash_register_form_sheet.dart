import 'package:flutter/material.dart';

import '../api_client.dart';
import '../models/models.dart';

/// Add/edit form for a Kassa row - has two parents (valyuta + kassa turi)
/// plus an opening-balance field, so it needs its own form rather than
/// [LookupFormSheet].
class CashRegisterFormSheet extends StatefulWidget {
  final CashRegister? existing;
  const CashRegisterFormSheet({super.key, this.existing});

  @override
  State<CashRegisterFormSheet> createState() => _CashRegisterFormSheetState();
}

class _CashRegisterFormSheetState extends State<CashRegisterFormSheet> {
  final _formKey = GlobalKey<FormState>();
  final _nameController = TextEditingController();
  final _openingBalanceController = TextEditingController();
  int? _currencyId;
  int? _cashRegisterTypeId;
  List<NamedItem> _currencies = [];
  List<NamedItem> _types = [];
  bool _isPassive = false;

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
    _nameController.dispose();
    _openingBalanceController.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final results = await Future.wait([
        ApiClient.instance.getLookup('currencies'),
        ApiClient.instance.getLookup('cash-register-types'),
      ]);
      _currencies = results[0];
      _types = results[1];

      final existing = widget.existing;
      if (existing != null) {
        _nameController.text = existing.name;
        _currencyId = existing.currencyId;
        _cashRegisterTypeId = existing.cashRegisterTypeId;
        _openingBalanceController.text =
            existing.openingBalance.toStringAsFixed(0);
        _isPassive = existing.isPassive;
      }
    } catch (error) {
      _error = '$error';
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    final name = _nameController.text.trim();
    final openingBalance =
        double.tryParse(_openingBalanceController.text.replaceAll(',', '.')) ??
            0;

    setState(() {
      _saving = true;
      _error = null;
    });

    final payload = {
      'name': name,
      'currencyId': _currencyId,
      'cashRegisterTypeId': _cashRegisterTypeId,
      'openingBalance': openingBalance,
      'isPassive': _isPassive,
    };

    try {
      if (widget.existing != null) {
        await ApiClient.instance
            .updateCashRegister(widget.existing!.id, payload);
      } else {
        await ApiClient.instance.createCashRegister(payload);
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
                widget.existing != null
                    ? 'Kassa — tahrirlash'
                    : "Kassa qo'shish",
                style:
                    const TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
              ),
              const SizedBox(height: 16),
              TextFormField(
                controller: _nameController,
                decoration: const InputDecoration(
                    labelText: 'Nomi',
                    prefixIcon: Icon(Icons.point_of_sale_rounded)),
                validator: (value) => (value == null || value.trim().isEmpty)
                    ? 'Nomi kiritilishi shart.'
                    : null,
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
              DropdownButtonFormField<int>(
                initialValue: _cashRegisterTypeId,
                isExpanded: true,
                decoration: const InputDecoration(
                    labelText: 'Kassa turi',
                    prefixIcon: Icon(Icons.category_rounded)),
                items: _types
                    .map((t) =>
                        DropdownMenuItem(value: t.id, child: Text(t.name)))
                    .toList(),
                onChanged: (value) =>
                    setState(() => _cashRegisterTypeId = value),
                validator: (value) =>
                    value == null ? 'Kassa turi tanlanishi shart.' : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _openingBalanceController,
                decoration: const InputDecoration(
                    labelText: "Boshlang'ich qoldiq",
                    prefixIcon: Icon(Icons.account_balance_wallet_outlined)),
                keyboardType:
                    const TextInputType.numberWithOptions(decimal: true),
                validator: (value) {
                  if (value == null || value.trim().isEmpty) return null;
                  return double.tryParse(value.replaceAll(',', '.')) == null
                      ? 'Noto‘g‘ri son.'
                      : null;
                },
              ),
              const SizedBox(height: 8),
              CheckboxListTile(
                dense: true,
                contentPadding: EdgeInsets.zero,
                controlAffinity: ListTileControlAffinity.leading,
                title: const Text('Passiv'),
                subtitle: const Text(
                    "Yangi hujjatlarda tanlov ro'yxatida ko'rinmaydi"),
                value: _isPassive,
                onChanged: (checked) =>
                    setState(() => _isPassive = checked ?? false),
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
