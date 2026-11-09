import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api_client.dart';
import '../format.dart';
import '../models/models.dart';
import '../screens/livestock_animals_screen.dart';
import 'org_cascade_fields.dart';

const _grazingSessionLabels = {
  'ertalab': 'Ertalabki boquv',
  'kechqurun': 'Kechki boquv'
};

/// Add/edit form for Ma'lumotlar > Chorvachilik > Partiyalar. Partiya - bu
/// guruh: nomi, ombori, turi, valyutasi. Bosh soni va summa Hayvon kirimi
/// hujjatlaridan yig'iladi, shuning uchun formada yo'q. When editing, also
/// shows the stats/close-reopen/grazing-log panel - mirrors the web app.
class LivestockBatchFormSheet extends StatefulWidget {
  final LivestockBatch? existing;
  final int? defaultRegionId;

  const LivestockBatchFormSheet(
      {super.key, this.existing, this.defaultRegionId});

  @override
  State<LivestockBatchFormSheet> createState() =>
      _LivestockBatchFormSheetState();
}

class _LivestockBatchFormSheetState extends State<LivestockBatchFormSheet> {
  final _formKey = GlobalKey<FormState>();
  int? _regionId;
  int? _warehouseId;
  int? _currencyId;
  String _batchType = 'yaylov';
  final _animalNameController = TextEditingController();
  final _noteController = TextEditingController();

  List<NamedItem> _warehouses = [];
  List<NamedItem> _currencies = [];

  bool _loading = true;
  bool _saving = false;
  String? _error;

  Map<String, dynamic>? _summary;
  bool _summaryLoading = false;
  bool _togglingStatus = false;
  DateTime _grazingDate = DateTime.now();
  String _grazingSession = 'ertalab';
  final _grazingHoursController = TextEditingController();
  final _grazingHerdersController = TextEditingController();
  bool _addingGrazingLog = false;

  bool get _isEditing => widget.existing != null;

  /// Kirim qilingan partiyaning valyutasi o'zgarmaydi - narxlar shu
  /// valyutada yozilgan (server ham rad etadi).
  bool get _currencyLocked => (widget.existing?.receiptCount ?? 0) > 0;

  /// Mirrors the web app's `warehouses.filter(w => w.warehouse_type ===
  /// 'partiya')` - a livestock batch can only live in a 'partiya'-type
  /// warehouse, never a 'tovar' (goods) one.
  List<NamedItem> get _warehouseOptions => _warehouses
      .where((w) => w.parentId == _regionId && w.warehouseType == 'partiya')
      .toList();

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _animalNameController.dispose();
    _noteController.dispose();
    _grazingHoursController.dispose();
    _grazingHerdersController.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final results = await Future.wait([
        ApiClient.instance.getLookup('warehouses'),
        ApiClient.instance.getLookup('currencies'),
      ]);
      _warehouses = results[0];
      _currencies = results[1];

      final existing = widget.existing;
      if (existing != null) {
        _regionId = existing.regionId;
        _warehouseId = existing.warehouseId;
        _currencyId = existing.currencyId;
        _batchType = existing.batchType.isEmpty ? 'yaylov' : existing.batchType;
        _animalNameController.text = existing.animalName;
        _noteController.text = existing.note ?? '';
      } else {
        _regionId = widget.defaultRegionId;
        _currencyId = appBaseCurrencyId;
      }
    } catch (error) {
      _error = '$error';
    } finally {
      if (mounted) setState(() => _loading = false);
    }
    if (_isEditing) await _loadSummary();
  }

  Future<void> _loadSummary() async {
    setState(() => _summaryLoading = true);
    try {
      final summary = await ApiClient.instance
          .getLivestockBatchSummary(widget.existing!.id);
      if (mounted) setState(() => _summary = summary);
    } catch (_) {
      // Non-critical - the edit form itself still works without the panel.
    } finally {
      if (mounted) setState(() => _summaryLoading = false);
    }
  }

  Future<void> _toggleStatus() async {
    final summary = _summary;
    if (summary == null) return;
    final status = (summary['batch'] as Map)['status'] as String;
    setState(() => _togglingStatus = true);
    try {
      if (status == 'closed') {
        await ApiClient.instance.reopenLivestockBatch(widget.existing!.id);
      } else {
        await ApiClient.instance.closeLivestockBatch(widget.existing!.id);
      }
      await _loadSummary();
    } on ApiException catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(error.message)));
      }
    } finally {
      if (mounted) setState(() => _togglingStatus = false);
    }
  }

  Future<void> _pickGrazingDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _grazingDate,
      firstDate: DateTime(2020),
      lastDate: DateTime(2100),
    );
    if (picked != null) setState(() => _grazingDate = picked);
  }

  Future<void> _addGrazingLog() async {
    final hours =
        double.tryParse(_grazingHoursController.text.replaceAll(',', '.'));
    if (hours == null || hours <= 0) return;
    final herderNames = _grazingHerdersController.text
        .split(',')
        .map((s) => s.trim())
        .where((s) => s.isNotEmpty)
        .toList();

    setState(() => _addingGrazingLog = true);
    try {
      await ApiClient.instance.createLivestockGrazingLog({
        'batchId': widget.existing!.id,
        'logDate': DateFormat('yyyy-MM-dd').format(_grazingDate),
        'session': _grazingSession,
        'hours': hours,
        'herderNames': herderNames,
      });
      _grazingHoursController.clear();
      _grazingHerdersController.clear();
      await _loadSummary();
    } on ApiException catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(error.message)));
      }
    } finally {
      if (mounted) setState(() => _addingGrazingLog = false);
    }
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() {
      _saving = true;
      _error = null;
    });

    final payload = {
      'animalName': _animalNameController.text.trim(),
      'warehouseId': _warehouseId,
      'currencyId': _currencyId,
      'batchType': _batchType,
      'note': _noteController.text.trim().isEmpty
          ? null
          : _noteController.text.trim(),
    };

    try {
      if (_isEditing) {
        await ApiClient.instance
            .updateLivestockBatch(widget.existing!.id, payload);
      } else {
        await ApiClient.instance.createLivestockBatch(payload);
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
    final existing = widget.existing;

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
                _isEditing ? 'Partiya — tahrirlash' : "Partiya qo'shish",
                style:
                    const TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
              ),
              const SizedBox(height: 16),
              TextFormField(
                controller: _animalNameController,
                decoration: const InputDecoration(
                    labelText: 'Nomi', prefixIcon: Icon(Icons.pets_rounded)),
                validator: (value) => (value == null || value.trim().isEmpty)
                    ? 'Nomi kiritilishi shart.'
                    : null,
              ),
              const SizedBox(height: 12),
              OrgCascadeFields(
                regionId: _regionId,
                defaultRegionId: widget.defaultRegionId,
                onRegionChanged: (value) => setState(() {
                  _regionId = value;
                  _warehouseId = null;
                }),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<int>(
                initialValue: _warehouseId,
                isExpanded: true,
                decoration: const InputDecoration(
                    labelText: 'Partiya ombori',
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
              DropdownButtonFormField<String>(
                initialValue: _batchType,
                isExpanded: true,
                decoration: const InputDecoration(
                    labelText: 'Partiya turi',
                    prefixIcon: Icon(Icons.category_rounded)),
                items: const [
                  DropdownMenuItem(value: 'yaylov', child: Text('Yaylov')),
                  DropdownMenuItem(value: 'maxsus', child: Text('Maxsus')),
                ],
                onChanged: (value) =>
                    setState(() => _batchType = value ?? 'yaylov'),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<int>(
                initialValue: _currencyId,
                isExpanded: true,
                decoration: InputDecoration(
                    labelText: 'Valyuta',
                    helperText: _currencyLocked
                        ? "Kirim qilingan - o'zgartirib bo'lmaydi"
                        : null,
                    prefixIcon: const Icon(Icons.attach_money_rounded)),
                items: _currencies
                    .map((c) =>
                        DropdownMenuItem(value: c.id, child: Text(c.name)))
                    .toList(),
                onChanged: _currencyLocked
                    ? null
                    : (value) => setState(() => _currencyId = value),
                validator: (value) =>
                    value == null ? 'Valyuta tanlanishi shart.' : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _noteController,
                decoration: const InputDecoration(
                    labelText: 'Izoh', prefixIcon: Icon(Icons.notes_rounded)),
              ),
              if (existing != null) ...[
                const SizedBox(height: 12),
                Text(
                  [
                    '${existing.remainingHeadCount}/${existing.headCount} bosh',
                    '${appAmountFormat.format(existing.purchaseAmount)} ${existing.currencyName}',
                    '${existing.receiptCount} ta kirim',
                    if (existing.supplierName.isNotEmpty) existing.supplierName,
                  ].join(' · '),
                  style: TextStyle(
                      color: Theme.of(context).colorScheme.onSurfaceVariant),
                ),
                const SizedBox(height: 12),
                OutlinedButton.icon(
                  onPressed: () => Navigator.of(context).push(MaterialPageRoute(
                      builder: (_) => LivestockAnimalsScreen(batch: existing))),
                  icon: const Icon(Icons.tag_rounded),
                  label: const Text('Hayvonlar'),
                ),
              ],
              if (_isEditing) _buildSummaryPanel(context),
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

  Widget _buildSummaryPanel(BuildContext context) {
    const amountFormat = appAmountFormat;
    if (_summaryLoading && _summary == null) {
      return const Padding(
        padding: EdgeInsets.only(top: 16),
        child: Center(child: CircularProgressIndicator()),
      );
    }
    final summary = _summary;
    if (summary == null) return const SizedBox.shrink();

    final batch = summary['batch'] as Map<String, dynamic>;
    final expenseRows = [
      ...(summary['expenseBreakdown'] as List),
      ...(summary['productExpenseBreakdown'] as List),
    ];
    final grazingLogs = summary['grazingLogs'] as List? ?? [];
    final isClosed = batch['status'] == 'closed';

    String money(dynamic v) => amountFormat.format(double.parse(v.toString()));

    return Container(
      margin: const EdgeInsets.only(top: 16),
      padding: const EdgeInsets.only(top: 12),
      decoration: BoxDecoration(
          border:
              Border(top: BorderSide(color: Theme.of(context).dividerColor))),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Text('Statistika',
              style: TextStyle(fontWeight: FontWeight.bold, fontSize: 13)),
          const SizedBox(height: 6),
          Text('Hayvon tannarxi: ${money(summary['animalCost'])}'),
          for (final row in expenseRows)
            Text('${row['label']}: ${money(row['amount'])}'),
          Text(
              'Jami xarajat: ${money(summary['totalExpense'])} (bosh boshiga ${money(summary['expensePerHead'])})',
              style: const TextStyle(fontWeight: FontWeight.w700)),
          Text(
              'Sotuv: ${money(summary['totalSale'])} (bosh boshiga ${money(summary['salePerHead'])})'),
          Text(
              "Holati: ${isClosed ? 'Yopilgan' : 'Aktiv'} · Qolgan bosh: ${batch['remaining_head_count']}"),
          const SizedBox(height: 8),
          OutlinedButton(
            onPressed: _togglingStatus ? null : _toggleStatus,
            child: _togglingStatus
                ? const SizedBox(
                    width: 16,
                    height: 16,
                    child: CircularProgressIndicator(strokeWidth: 2))
                : Text(isClosed ? 'Qayta ochish' : 'Partiyani yopish'),
          ),
          if (batch['batch_type'] == 'yaylov') ...[
            const SizedBox(height: 16),
            Text(
                "Yaylov kunlik boquv (Jami soat: ${summary['totalGrazingHours']})",
                style:
                    const TextStyle(fontWeight: FontWeight.bold, fontSize: 13)),
            const SizedBox(height: 6),
            for (final log in grazingLogs)
              Text(
                  '${DateFormat('dd.MM.yyyy').format(DateTime.parse(log['log_date'].toString()))} · '
                  '${_grazingSessionLabels[log['session']] ?? log['session']} · '
                  '${log['hours']} soat · ${(log['herders'] as List? ?? []).join(', ')}'),
            const SizedBox(height: 8),
            Row(
              children: [
                Expanded(
                  child: InkWell(
                    onTap: _pickGrazingDate,
                    child: InputDecorator(
                      decoration: const InputDecoration(labelText: 'Sana'),
                      child:
                          Text(DateFormat('dd.MM.yyyy').format(_grazingDate)),
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: DropdownButtonFormField<String>(
                    initialValue: _grazingSession,
                    isExpanded: true,
                    decoration: const InputDecoration(labelText: 'Vaqti'),
                    items: _grazingSessionLabels.entries
                        .map((e) => DropdownMenuItem(
                            value: e.key, child: Text(e.value)))
                        .toList(),
                    onChanged: (value) =>
                        setState(() => _grazingSession = value ?? 'ertalab'),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 8),
            Row(
              children: [
                Expanded(
                  child: TextFormField(
                    controller: _grazingHoursController,
                    decoration: const InputDecoration(labelText: 'Soat'),
                    keyboardType:
                        const TextInputType.numberWithOptions(decimal: true),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  flex: 2,
                  child: TextFormField(
                    controller: _grazingHerdersController,
                    decoration: const InputDecoration(
                        labelText: "Kimlar boqqan (vergul bilan)"),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 8),
            OutlinedButton(
              onPressed: _addingGrazingLog ? null : _addGrazingLog,
              child: _addingGrazingLog
                  ? const SizedBox(
                      width: 16,
                      height: 16,
                      child: CircularProgressIndicator(strokeWidth: 2))
                  : const Text("Kunlik yozuv qo'shish"),
            ),
          ],
        ],
      ),
    );
  }
}
