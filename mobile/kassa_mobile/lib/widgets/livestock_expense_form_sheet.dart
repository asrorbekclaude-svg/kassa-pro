import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api_client.dart';
import '../models/models.dart';
import 'org_cascade_fields.dart';

/// Add/edit form for Hujjatlar > Chorvachilik > Partiya xarajati.
class LivestockExpenseFormSheet extends StatefulWidget {
  final int? defaultRegionId;
  final LivestockExpense? existing;

  const LivestockExpenseFormSheet(
      {super.key, this.defaultRegionId, this.existing});

  @override
  State<LivestockExpenseFormSheet> createState() =>
      _LivestockExpenseFormSheetState();
}

class _LivestockExpenseFormSheetState extends State<LivestockExpenseFormSheet> {
  final _formKey = GlobalKey<FormState>();
  DateTime _date = DateTime.now();
  int? _regionId;
  int? _branchId;
  int? _expenseTypeId;
  int? _expenseNameId;
  int? _cashRegisterId;
  String _splitMethod = 'equal';
  final _amountController = TextEditingController();
  final _noteController = TextEditingController();
  final Set<int> _selectedBatchIds = {};

  List<NamedItem> _expenseTypes = [];
  List<NamedItem> _expenseNames = [];
  List<NamedItem> _cashRegisters = [];
  List<NamedItem> _branches = [];
  List<LivestockBatch> _batches = [];

  bool get _isEditing => widget.existing != null;

  bool _loading = true;
  bool _loadingBatches = false;
  bool _saving = false;
  String? _error;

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
      ]);
      _expenseTypes = results[0];
      _expenseNames = results[1];
      _cashRegisters = results[2];
      _branches = results[3];

      final existing = widget.existing;
      if (existing != null) {
        _date = existing.transactionDate;
        _regionId = existing.regionId;
        _expenseTypeId = existing.expenseTypeId;
        _expenseNameId = existing.expenseNameId;
        _cashRegisterId = existing.cashRegisterId;
        _splitMethod = existing.splitMethod;
        _amountController.text = _fmtAmount(existing.totalAmount);
        _noteController.text = existing.note ?? '';
        _selectedBatchIds.addAll(
            existing.allocations.map((a) => (a as Map)['batchId'] as int));
      } else {
        _regionId = widget.defaultRegionId;
      }
      if (_regionId != null) await _loadBatches();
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

  Future<void> _loadBatches() async {
    if (_regionId == null) {
      setState(() {
        _batches = [];
        _selectedBatchIds.clear();
      });
      return;
    }
    setState(() => _loadingBatches = true);
    try {
      final batches = await ApiClient.instance
          .getLivestockBatches(regionId: _regionId, status: 'active');
      if (mounted) {
        setState(() {
          _batches = batches;
          _selectedBatchIds
              .removeWhere((id) => !batches.any((b) => b.id == id));
        });
      }
    } catch (error) {
      if (mounted) setState(() => _error = '$error');
    } finally {
      if (mounted) setState(() => _loadingBatches = false);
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

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    if (_selectedBatchIds.isEmpty) {
      setState(() => _error = 'Kamida bitta partiya tanlanishi shart.');
      return;
    }

    setState(() {
      _saving = true;
      _error = null;
    });

    final payload = {
      'transactionDate': DateFormat('yyyy-MM-dd').format(_date),
      'regionId': _regionId,
      'cashRegisterId': _cashRegisterId,
      'expenseTypeId': _expenseTypeId,
      'expenseNameId': _expenseNameId,
      'totalAmount': double.parse(_amountController.text.replaceAll(',', '.')),
      'splitMethod': _splitMethod,
      'batchIds': _selectedBatchIds.toList(),
      'note': _noteController.text.trim().isEmpty
          ? null
          : _noteController.text.trim(),
    };

    try {
      if (_isEditing) {
        await ApiClient.instance
            .updateLivestockExpense(widget.existing!.id, payload);
      } else {
        await ApiClient.instance.createLivestockExpense(payload);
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
                      ? 'Partiya xarajati — tahrirlash'
                      : "Partiya xarajati qo'shish",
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
                onRegionChanged: (value) {
                  setState(() => _regionId = value);
                  _loadBatches();
                },
                onBranchChanged: (value) =>
                    setState(() => _branchId = value),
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
                // Turi o'zgarsa ro'yxat ham o'zgaradi - eski tanlov qolib
                // ketmasligi uchun maydon qayta quriladi.
                key: ValueKey('expense-name-$_expenseTypeId'),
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
              DropdownButtonFormField<String>(
                initialValue: _splitMethod,
                isExpanded: true,
                decoration: const InputDecoration(
                    labelText: 'Taqsimlash usuli',
                    prefixIcon: Icon(Icons.call_split_rounded)),
                items: const [
                  DropdownMenuItem(
                      value: 'equal', child: Text('Partiya soniga teng')),
                  DropdownMenuItem(
                      value: 'per_head',
                      child: Text('Bosh soniga proporsional')),
                ],
                onChanged: (value) =>
                    setState(() => _splitMethod = value ?? 'equal'),
                validator: (value) =>
                    value == null ? 'Taqsimlash usuli tanlanishi shart.' : null,
              ),
              const SizedBox(height: 16),
              const Text('Aktiv partiyalar',
                  style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
              const SizedBox(height: 4),
              if (_loadingBatches)
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: 12),
                  child: Center(child: CircularProgressIndicator()),
                )
              else if (_batches.isEmpty)
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: 8),
                  child: Text('Aktiv partiya topilmadi.'),
                )
              else
                ..._batches.map((b) => CheckboxListTile(
                      contentPadding: EdgeInsets.zero,
                      dense: true,
                      value: _selectedBatchIds.contains(b.id),
                      title: Text(
                          '${b.animalName} (${b.remainingHeadCount} bosh, ${b.warehouseName})'),
                      onChanged: (checked) => setState(() {
                        if (checked == true) {
                          _selectedBatchIds.add(b.id);
                        } else {
                          _selectedBatchIds.remove(b.id);
                        }
                      }),
                    )),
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
