import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api_client.dart';
import '../models/models.dart';
import 'org_cascade_fields.dart';

const _grazingSessionLabels = {
  'ertalab': 'Ertalabki boquv',
  'kechqurun': 'Kechki boquv',
};

/// Add form for Hujjatlar > Chorvachilik > Kunlik boquv. Create-only -
/// mirrors the web app, which has no edit action for this doc type (the
/// server has no PUT /api/livestock-grazing-logs route either).
class LivestockGrazingLogFormSheet extends StatefulWidget {
  final int? defaultRegionId;

  const LivestockGrazingLogFormSheet({super.key, this.defaultRegionId});

  @override
  State<LivestockGrazingLogFormSheet> createState() =>
      _LivestockGrazingLogFormSheetState();
}

class _LivestockGrazingLogFormSheetState
    extends State<LivestockGrazingLogFormSheet> {
  final _formKey = GlobalKey<FormState>();
  final _hoursController = TextEditingController();
  final _herdersController = TextEditingController();

  DateTime _date = DateTime.now();
  int? _regionId;
  int? _batchId;
  String _session = 'ertalab';

  List<LivestockBatch> _batches = [];
  bool _loadingBatches = false;

  bool _loading = true;
  bool _saving = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _regionId = widget.defaultRegionId;
    _loading = false;
    if (_regionId != null) _loadBatches();
  }

  @override
  void dispose() {
    _hoursController.dispose();
    _herdersController.dispose();
    super.dispose();
  }

  Future<void> _loadBatches() async {
    if (_regionId == null) {
      setState(() {
        _batches = [];
        _batchId = null;
      });
      return;
    }
    setState(() => _loadingBatches = true);
    try {
      final batches = await ApiClient.instance
          .getLivestockBatches(regionId: _regionId, status: 'active');
      if (mounted) {
        setState(() {
          _batches = batches.where((b) => b.batchType == 'yaylov').toList();
          if (!_batches.any((b) => b.id == _batchId)) _batchId = null;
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

    final hours = double.parse(_hoursController.text.replaceAll(',', '.'));
    final herderNames = _herdersController.text
        .split(',')
        .map((s) => s.trim())
        .where((s) => s.isNotEmpty)
        .toList();

    setState(() {
      _saving = true;
      _error = null;
    });

    final payload = {
      'batchId': _batchId,
      'logDate': DateFormat('yyyy-MM-dd').format(_date),
      'session': _session,
      'hours': hours,
      'herderNames': herderNames,
    };

    try {
      await ApiClient.instance.createLivestockGrazingLog(payload);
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
              const Text("Kunlik boquv qo'shish",
                  style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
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
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<int>(
                initialValue: _batchId,
                isExpanded: true,
                decoration: const InputDecoration(
                    labelText: 'Partiya (Yaylov)',
                    prefixIcon: Icon(Icons.pets_rounded)),
                items: _batches
                    .map((b) => DropdownMenuItem(
                        value: b.id,
                        child: Text(
                            '${b.animalName} (${b.remainingHeadCount} bosh, ${b.warehouseName})',
                            overflow: TextOverflow.ellipsis)))
                    .toList(),
                onChanged: _loadingBatches
                    ? null
                    : (value) => setState(() => _batchId = value),
                validator: (value) =>
                    value == null ? 'Partiya tanlanishi shart.' : null,
                hint: _regionId == null
                    ? const Text('Avval Hududni tanlang')
                    : (_loadingBatches
                        ? const Text('Yuklanmoqda...')
                        : (_batches.isEmpty
                            ? const Text("Bu hududda aktiv Yaylov partiya yo'q")
                            : const Text('Tanlang...'))),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: _session,
                isExpanded: true,
                decoration: const InputDecoration(
                    labelText: 'Vaqti', prefixIcon: Icon(Icons.schedule_rounded)),
                items: _grazingSessionLabels.entries
                    .map((e) =>
                        DropdownMenuItem(value: e.key, child: Text(e.value)))
                    .toList(),
                onChanged: (value) =>
                    setState(() => _session = value ?? 'ertalab'),
                validator: (value) =>
                    value == null ? 'Vaqti tanlanishi shart.' : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _hoursController,
                decoration: const InputDecoration(
                    labelText: 'Soat', prefixIcon: Icon(Icons.timer_outlined)),
                keyboardType:
                    const TextInputType.numberWithOptions(decimal: true),
                validator: (value) {
                  final hours =
                      double.tryParse((value ?? '').replaceAll(',', '.'));
                  return (hours == null || hours < 0)
                      ? 'Soat noto‘g‘ri kiritildi.'
                      : null;
                },
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _herdersController,
                decoration: const InputDecoration(
                    labelText: "Kimlar boqqan (vergul bilan)",
                    prefixIcon: Icon(Icons.groups_outlined)),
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
