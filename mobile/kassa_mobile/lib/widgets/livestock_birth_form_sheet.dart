import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api_client.dart';
import '../models/models.dart';

String _displayDate(String? value) =>
    value == null ? '' : value.split('-').reversed.join('.');

class _LambDraft {
  final tag = TextEditingController();
  final name = TextEditingController();
  final weight = TextEditingController();
  final color = TextEditingController();
  final note = TextEditingController();
  String sex = 'qoy';

  void dispose() {
    for (final c in [tag, name, weight, color, note]) {
      c.dispose();
    }
  }
}

/// Hujjatlar > Chorvachilik > Tug'ish: bo'g'oz qo'y tanlanadi, har bir qo'zi
/// kartochka - raqam (bo'sh qolsa dastur beradi), nomi, jinsi, vazni, rangi,
/// izohi. Onaning narxi ona va qo'zilarga teng bo'linadi. Mirrors the web
/// app's renderLivestockBirthFormFields.
class LivestockBirthFormSheet extends StatefulWidget {
  const LivestockBirthFormSheet({super.key});

  @override
  State<LivestockBirthFormSheet> createState() =>
      _LivestockBirthFormSheetState();
}

class _LivestockBirthFormSheetState extends State<LivestockBirthFormSheet> {
  List<LivestockMating> _pregnant = [];
  int? _matingId;
  DateTime _date = DateTime.now();
  final List<_LambDraft> _lambs = [_LambDraft()];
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
    for (final lamb in _lambs) {
      lamb.dispose();
    }
    super.dispose();
  }

  Future<void> _load() async {
    try {
      _pregnant =
          await ApiClient.instance.getAllLivestockMatings(status: 'pregnant');
    } on ApiException catch (error) {
      _error = error.message;
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  LivestockMating? get _mating {
    for (final m in _pregnant) {
      if (m.id == _matingId) return m;
    }
    return null;
  }

  Future<void> _save() async {
    if (_matingId == null) {
      setState(() => _error = "Bo'g'oz qo'yni tanlang.");
      return;
    }
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await ApiClient.instance.recordLivestockBirth(_matingId!, {
        'birthDate': DateFormat('yyyy-MM-dd').format(_date),
        'lambs': [
          for (final lamb in _lambs)
            {
              'tagNumber': lamb.tag.text.trim(),
              'name': lamb.name.text.trim(),
              'sex': lamb.sex,
              'weight': lamb.weight.text.trim().replaceAll(',', '.'),
              'color': lamb.color.text.trim(),
              'note': lamb.note.text.trim(),
            }
        ],
      });
      if (mounted) Navigator.of(context).pop(true);
    } on ApiException catch (error) {
      setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Widget _lambCard(int index) {
    final lamb = _lambs[index];
    final colorScheme = Theme.of(context).colorScheme;
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: colorScheme.surfaceContainerHighest.withValues(alpha: 0.35),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: colorScheme.outlineVariant),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Text("${index + 1}-qo'zi",
                  style: const TextStyle(fontWeight: FontWeight.bold)),
              const Spacer(),
              if (_lambs.length > 1)
                IconButton(
                  icon: Icon(Icons.delete_outline_rounded,
                      color: colorScheme.error),
                  tooltip: "O'chirish",
                  onPressed: () =>
                      setState(() => _lambs.removeAt(index).dispose()),
                ),
            ],
          ),
          SegmentedButton<String>(
            segments: const [
              ButtonSegment(value: 'qoy', label: Text("Qo'y")),
              ButtonSegment(value: 'qochqor', label: Text("Qo'chqor")),
            ],
            selected: {lamb.sex},
            onSelectionChanged: (value) =>
                setState(() => lamb.sex = value.first),
          ),
          const SizedBox(height: 8),
          TextField(
              controller: lamb.tag,
              decoration: const InputDecoration(
                  labelText: 'Maxsus raqami',
                  hintText: "Bo'sh qolsa dastur beradi")),
          const SizedBox(height: 8),
          TextField(
              controller: lamb.name,
              decoration: const InputDecoration(labelText: 'Nomi')),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(
                child: TextField(
                    controller: lamb.weight,
                    keyboardType:
                        const TextInputType.numberWithOptions(decimal: true),
                    decoration: const InputDecoration(
                        labelText: 'Vazni', suffixText: 'kg')),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: TextField(
                    controller: lamb.color,
                    decoration: const InputDecoration(labelText: 'Rangi')),
              ),
            ],
          ),
          const SizedBox(height: 8),
          TextField(
              controller: lamb.note,
              decoration: const InputDecoration(labelText: 'Izoh')),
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
    final mating = _mating;
    final colorScheme = Theme.of(context).colorScheme;
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Expanded(
          child: ListView(
            padding: const EdgeInsets.fromLTRB(20, 20, 20, 12),
            children: [
              const Text("Tug'ish qo'shish",
                  style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
              const SizedBox(height: 16),
              if (_pregnant.isEmpty)
                const Text(
                    "Bo'g'oz qo'y yo'q: avval Qochirish hujjatini kiriting.")
              else
                DropdownButtonFormField<int>(
                  initialValue: _matingId,
                  isExpanded: true,
                  decoration: const InputDecoration(
                      labelText: "Qo'y (bo'g'oz)",
                      prefixIcon: Icon(Icons.pets_rounded)),
                  items: _pregnant
                      .map((m) => DropdownMenuItem(
                          value: m.id,
                          child: Text(
                              '${m.eweTag} ${m.eweName} · tug\'ish ${_displayDate(m.expectedBirthDate)}',
                              overflow: TextOverflow.ellipsis)))
                      .toList(),
                  onChanged: (value) => setState(() => _matingId = value),
                ),
              if (mating != null)
                Padding(
                  padding: const EdgeInsets.only(top: 6),
                  child: Text(
                      "${mating.batchName} · Qo'yilgan: ${_displayDate(mating.matingDate)} · Qo'chqor: ${mating.ramTag ?? '—'}",
                      style: TextStyle(
                          fontSize: 13, color: colorScheme.onSurfaceVariant)),
                ),
              const SizedBox(height: 12),
              InkWell(
                onTap: () async {
                  final picked = await showDatePicker(
                    context: context,
                    initialDate: _date,
                    firstDate: DateTime(2020),
                    lastDate: DateTime(2100),
                  );
                  if (picked != null) setState(() => _date = picked);
                },
                child: InputDecorator(
                  decoration: const InputDecoration(
                      labelText: "Tug'ilgan sana",
                      prefixIcon: Icon(Icons.calendar_today_rounded)),
                  child: Text(DateFormat('dd.MM.yyyy').format(_date)),
                ),
              ),
              const SizedBox(height: 8),
              Text("Onaning narxi ona va qo'zilarga teng bo'linadi.",
                  style: TextStyle(
                      fontSize: 13, color: colorScheme.onSurfaceVariant)),
              const SizedBox(height: 12),
              for (var i = 0; i < _lambs.length; i++) _lambCard(i),
              OutlinedButton.icon(
                onPressed: () => setState(() => _lambs.add(_LambDraft())),
                icon: const Icon(Icons.add_rounded),
                label: const Text("Yana qo'zi"),
              ),
              if (_error != null) ...[
                const SizedBox(height: 12),
                Text(_error!,
                    style: const TextStyle(
                        color: Colors.red, fontWeight: FontWeight.w600)),
              ],
            ],
          ),
        ),
        Container(
          padding: EdgeInsets.fromLTRB(
              20, 12, 20, MediaQuery.of(context).viewInsets.bottom + 20),
          decoration: BoxDecoration(
            color: colorScheme.surface,
            border: Border(top: BorderSide(color: colorScheme.outlineVariant)),
          ),
          child: FilledButton(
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
        ),
      ],
    );
  }
}
