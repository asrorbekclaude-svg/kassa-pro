import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api_client.dart';
import '../models/models.dart';
import 'org_cascade_fields.dart';

/// Add/edit form for Hujjatlar > Chorvachilik > Partiyaga mahsulot xarajati.
/// No amount field - server computes cost via FIFO (re-consuming stock from
/// scratch on every save, including edits - see the server's PUT handler).
class LivestockProductExpenseFormSheet extends StatefulWidget {
  final int? defaultRegionId;
  final LivestockProductExpense? existing;

  const LivestockProductExpenseFormSheet(
      {super.key, this.defaultRegionId, this.existing});

  @override
  State<LivestockProductExpenseFormSheet> createState() =>
      _LivestockProductExpenseFormSheetState();
}

class _LivestockProductExpenseFormSheetState
    extends State<LivestockProductExpenseFormSheet> {
  final _formKey = GlobalKey<FormState>();
  DateTime _date = DateTime.now();
  int? _regionId;
  int? _warehouseId;
  int? _productId;
  String _splitMethod = 'equal';
  final _quantityController = TextEditingController();
  final _noteController = TextEditingController();
  final Set<int> _selectedBatchIds = {};

  List<NamedItem> _warehouses = [];
  List<Product> _products = [];
  List<LivestockBatch> _batches = [];

  bool get _isEditing => widget.existing != null;

  bool _loading = true;
  bool _loadingBatches = false;
  bool _saving = false;
  String? _error;

  /// Mirrors the web app's warehouse_type === 'tovar' filter (app.js:7007) -
  /// a product expense must draw from a 'tovar' (goods) warehouse, never a
  /// 'partiya' (livestock) one.
  List<NamedItem> get _warehouseOptions => _warehouses
      .where((w) => w.parentId == _regionId && w.warehouseType == 'tovar')
      .toList();

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _quantityController.dispose();
    _noteController.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final results = await Future.wait([
        ApiClient.instance.getLookup('warehouses'),
        ApiClient.instance.getProducts(),
      ]);
      _warehouses = results[0] as List<NamedItem>;
      _products = results[1] as List<Product>;

      final existing = widget.existing;
      if (existing != null) {
        _date = existing.transactionDate;
        _regionId = existing.regionId;
        _warehouseId = existing.warehouseId;
        _productId = existing.productId;
        _splitMethod = existing.splitMethod;
        _quantityController.text = _fmtQuantity(existing.quantity);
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

  String _fmtQuantity(double value) {
    var text = value.toStringAsFixed(3);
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
      'warehouseId': _warehouseId,
      'productId': _productId,
      'quantity': double.parse(_quantityController.text.replaceAll(',', '.')),
      'splitMethod': _splitMethod,
      'batchIds': _selectedBatchIds.toList(),
      'note': _noteController.text.trim().isEmpty
          ? null
          : _noteController.text.trim(),
    };

    try {
      if (_isEditing) {
        await ApiClient.instance
            .updateLivestockProductExpense(widget.existing!.id, payload);
      } else {
        await ApiClient.instance.createLivestockProductExpense(payload);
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
                      ? 'Partiyaga mahsulot xarajati — tahrirlash'
                      : "Partiyaga mahsulot xarajati qo'shish",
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
                  setState(() {
                    _regionId = value;
                    _warehouseId = null;
                  });
                  _loadBatches();
                },
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<int>(
                initialValue: _warehouseId,
                isExpanded: true,
                decoration: const InputDecoration(
                    labelText: 'Tovar ombori',
                    prefixIcon: Icon(Icons.warehouse_rounded)),
                items: _warehouseOptions
                    .map((w) =>
                        DropdownMenuItem(value: w.id, child: Text(w.name)))
                    .toList(),
                onChanged: _regionId == null
                    ? null
                    : (value) => setState(() => _warehouseId = value),
                validator: (value) =>
                    value == null ? 'Ombor tanlanishi shart.' : null,
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<int>(
                initialValue: _productId,
                decoration: const InputDecoration(
                    labelText: 'Mahsulot',
                    prefixIcon: Icon(Icons.inventory_2_outlined)),
                isExpanded: true,
                items: passiveOptions(_products, _productId)
                    .map((p) =>
                        DropdownMenuItem(value: p.id, child: Text(p.name)))
                    .toList(),
                onChanged: (value) => setState(() => _productId = value),
                validator: (value) =>
                    value == null ? 'Mahsulot tanlanishi shart.' : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _quantityController,
                decoration: const InputDecoration(
                    labelText: 'Miqdor',
                    prefixIcon: Icon(Icons.numbers_rounded)),
                keyboardType:
                    const TextInputType.numberWithOptions(decimal: true),
                validator: (value) {
                  final q = double.tryParse((value ?? '').replaceAll(',', '.'));
                  return (q == null || q <= 0)
                      ? 'Miqdor noto‘g‘ri kiritildi.'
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
