import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api_client.dart';
import '../models/models.dart';

const _defaultGestationDays = 150;

/// Hujjatlar > Chorvachilik > Qochirish: partiya va qo'chqor tanlanadi,
/// bo'g'oz bo'lmagan qo'ylar ro'yxatdan belgilanadi. Har bir qo'y alohida
/// qochirish yozuvi bo'ladi. Mirrors the web app's
/// renderLivestockMatingFormFields.
class LivestockMatingFormSheet extends StatefulWidget {
  const LivestockMatingFormSheet({super.key});

  @override
  State<LivestockMatingFormSheet> createState() =>
      _LivestockMatingFormSheetState();
}

class _LivestockMatingFormSheetState extends State<LivestockMatingFormSheet> {
  List<LivestockBatch> _batches = [];
  List<LivestockRam> _rams = [];
  List<LivestockAnimal> _ewes = [];
  final Set<int> _selected = {};
  int? _batchId;
  int? _ramId;
  DateTime _matingDate = DateTime.now();
  DateTime _expected =
      DateTime.now().add(const Duration(days: _defaultGestationDays));
  String _query = '';
  bool _loading = true;
  bool _loadingEwes = false;
  bool _saving = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final results = await Future.wait([
        ApiClient.instance.getLivestockBatches(status: 'active'),
        ApiClient.instance.getLivestockRams(),
      ]);
      _batches = results[0] as List<LivestockBatch>;
      _rams = results[1] as List<LivestockRam>;
    } on ApiException catch (error) {
      _error = error.message;
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _loadEwes(int batchId) async {
    setState(() {
      _loadingEwes = true;
      _selected.clear();
      _ewes = [];
    });
    try {
      final animals = await ApiClient.instance.getLivestockAnimals(batchId);
      if (!mounted || _batchId != batchId) return;
      setState(() => _ewes = animals
          .where((a) => a.sex == 'qoy' && !a.isGone && !a.isPregnant)
          .toList());
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _loadingEwes = false);
    }
  }

  Future<DateTime?> _pickDate(DateTime initial) => showDatePicker(
        context: context,
        initialDate: initial,
        firstDate: DateTime(2020),
        lastDate: DateTime(2100),
      );

  Future<void> _save() async {
    if (_batchId == null || _ramId == null) {
      setState(() => _error = "Partiya va qo'chqorni tanlang.");
      return;
    }
    if (_selected.isEmpty) {
      setState(() => _error = "Kamida bitta qo'yni tanlang.");
      return;
    }
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await ApiClient.instance.createLivestockMatings(_batchId!, {
        'eweIds': _selected.toList(),
        'ramId': _ramId,
        'matingDate': DateFormat('yyyy-MM-dd').format(_matingDate),
        'expectedBirthDate': DateFormat('yyyy-MM-dd').format(_expected),
      });
      if (mounted) Navigator.of(context).pop(true);
    } on ApiException catch (error) {
      setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Widget _dateField(String label, DateTime date, ValueChanged<DateTime> onPicked) {
    return InkWell(
      borderRadius: BorderRadius.circular(14),
      onTap: () async {
        final picked = await _pickDate(date);
        if (picked != null) onPicked(picked);
      },
      child: InputDecorator(
        decoration: InputDecoration(
            labelText: label,
            prefixIcon: const Icon(Icons.event_rounded, size: 20)),
        child: Text(DateFormat('dd.MM.yyyy').format(date)),
      ),
    );
  }

  Widget _section(BuildContext context,
      {required String title, Widget? trailing, required List<Widget> children}) {
    final colorScheme = Theme.of(context).colorScheme;
    return Container(
      padding: const EdgeInsets.fromLTRB(14, 12, 14, 14),
      decoration: BoxDecoration(
        color: colorScheme.surfaceContainerHighest.withValues(alpha: 0.35),
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: colorScheme.outlineVariant.withValues(alpha: 0.6)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Text(title.toUpperCase(),
                  style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                      letterSpacing: 0.8,
                      color: colorScheme.onSurfaceVariant)),
              const Spacer(),
              if (trailing != null) trailing,
            ],
          ),
          const SizedBox(height: 12),
          ...children,
        ],
      ),
    );
  }

  Widget _eweTile(BuildContext context, LivestockAnimal a) {
    final colorScheme = Theme.of(context).colorScheme;
    final selected = _selected.contains(a.id);
    final meta = [
      a.breed,
      a.color,
      if (a.isLamb) "qo'zi",
      if (a.onPasture) 'Yaylovda',
    ].where((s) => s != null && s.isNotEmpty).join(' · ');
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Material(
        color: selected
            ? colorScheme.primary.withValues(alpha: 0.14)
            : colorScheme.surface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(14),
          side: BorderSide(
              color: selected
                  ? colorScheme.primary
                  : colorScheme.outlineVariant.withValues(alpha: 0.6)),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () => setState(() {
            if (!_selected.remove(a.id)) _selected.add(a.id);
          }),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            child: Row(
              children: [
                AnimatedContainer(
                  duration: const Duration(milliseconds: 150),
                  width: 26,
                  height: 26,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: selected ? colorScheme.primary : Colors.transparent,
                    border: Border.all(
                        color: selected
                            ? colorScheme.primary
                            : colorScheme.outline,
                        width: 2),
                  ),
                  child: selected
                      ? Icon(Icons.check_rounded,
                          size: 17, color: colorScheme.onPrimary)
                      : null,
                ),
                const SizedBox(width: 12),
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                  decoration: BoxDecoration(
                    color: colorScheme.secondaryContainer,
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Text(a.tagNumber,
                      style: TextStyle(
                          fontWeight: FontWeight.bold,
                          fontSize: 13,
                          color: colorScheme.onSecondaryContainer)),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(a.name.isEmpty ? "Qo'y" : a.name,
                          style: const TextStyle(
                              fontSize: 15, fontWeight: FontWeight.w600)),
                      if (meta.isNotEmpty)
                        Text(meta,
                            style: TextStyle(
                                fontSize: 12.5,
                                color: colorScheme.onSurfaceVariant)),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _hint(BuildContext context, IconData icon, String text) {
    final colorScheme = Theme.of(context).colorScheme;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 22),
      child: Column(
        children: [
          Icon(icon, size: 34, color: colorScheme.onSurfaceVariant),
          const SizedBox(height: 8),
          Text(text,
              textAlign: TextAlign.center,
              style: TextStyle(color: colorScheme.onSurfaceVariant)),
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
    final colorScheme = Theme.of(context).colorScheme;
    final query = _query.trim().toLowerCase();
    final visible = _ewes
        .where((a) =>
            query.isEmpty ||
            a.tagNumber.toLowerCase().contains(query) ||
            a.name.toLowerCase().contains(query))
        .toList();
    final allSelected =
        visible.isNotEmpty && visible.every((a) => _selected.contains(a.id));
    final gestationDays = _expected.difference(_matingDate).inDays;

    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Expanded(
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 12),
            children: [
              Row(
                children: [
                  Container(
                    width: 44,
                    height: 44,
                    decoration: BoxDecoration(
                      gradient: const LinearGradient(
                        colors: [Color(0xFFEC4899), Color(0xFFF472B6)],
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                      ),
                      borderRadius: BorderRadius.circular(14),
                    ),
                    child: const Icon(Icons.favorite_rounded,
                        color: Colors.white, size: 22),
                  ),
                  const SizedBox(width: 12),
                  const Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('Qochirish',
                            style: TextStyle(
                                fontSize: 19, fontWeight: FontWeight.bold)),
                        Text("Qo'ylarni qo'chqorga qo'yish",
                            style: TextStyle(fontSize: 13)),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 16),
              _section(context, title: 'Asosiy', children: [
                DropdownButtonFormField<int>(
                  initialValue: _batchId,
                  isExpanded: true,
                  decoration: const InputDecoration(
                      labelText: 'Partiya',
                      prefixIcon: Icon(Icons.groups_rounded)),
                  items: _batches
                      .map((b) => DropdownMenuItem(
                          value: b.id,
                          child: Text('${b.animalName} · ${b.warehouseName}',
                              overflow: TextOverflow.ellipsis)))
                      .toList(),
                  onChanged: (value) {
                    setState(() => _batchId = value);
                    if (value != null) _loadEwes(value);
                  },
                ),
                const SizedBox(height: 12),
                DropdownButtonFormField<int>(
                  initialValue: _ramId,
                  isExpanded: true,
                  decoration: const InputDecoration(
                      labelText: "Qo'chqor",
                      prefixIcon: Icon(Icons.male_rounded)),
                  items: _rams
                      .map((r) => DropdownMenuItem(
                          value: r.id,
                          child: Text('${r.tagNumber} · ${r.animalName}',
                              overflow: TextOverflow.ellipsis)))
                      .toList(),
                  onChanged: (value) => setState(() => _ramId = value),
                ),
              ]),
              const SizedBox(height: 12),
              _section(context,
                  title: 'Sanalar',
                  trailing: Container(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
                    decoration: BoxDecoration(
                      color: colorScheme.tertiaryContainer,
                      borderRadius: BorderRadius.circular(20),
                    ),
                    child: Text("bo'g'ozlik $gestationDays kun",
                        style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: colorScheme.onTertiaryContainer)),
                  ),
                  children: [
                    _dateField("Qo'yilgan sana", _matingDate, (picked) {
                      setState(() {
                        _matingDate = picked;
                        _expected = picked
                            .add(const Duration(days: _defaultGestationDays));
                      });
                    }),
                    const SizedBox(height: 12),
                    _dateField("Taxminiy tug'ish", _expected,
                        (picked) => setState(() => _expected = picked)),
                  ]),
              const SizedBox(height: 12),
              _section(context,
                  title: "Qo'ylar",
                  trailing: _ewes.isEmpty
                      ? null
                      : Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Text('${_selected.length} / ${_ewes.length}',
                                style: const TextStyle(
                                    fontWeight: FontWeight.w600)),
                            const SizedBox(width: 6),
                            TextButton(
                              style: TextButton.styleFrom(
                                  visualDensity: VisualDensity.compact),
                              onPressed: visible.isEmpty
                                  ? null
                                  : () => setState(() {
                                        final ids = visible.map((a) => a.id);
                                        if (allSelected) {
                                          _selected.removeAll(ids);
                                        } else {
                                          _selected.addAll(ids);
                                        }
                                      }),
                              child: Text(allSelected
                                  ? 'Bekor qilish'
                                  : 'Hammasini tanlash'),
                            ),
                          ],
                        ),
                  children: [
                    if (_batchId == null)
                      _hint(context, Icons.groups_rounded,
                          "Avval partiyani tanlang - qo'ylar shu yerda chiqadi")
                    else if (_loadingEwes)
                      const Padding(
                        padding: EdgeInsets.all(20),
                        child: Center(child: CircularProgressIndicator()),
                      )
                    else if (_ewes.isEmpty)
                      _hint(context, Icons.info_outline_rounded,
                          "Bu partiyada bo'g'oz bo'lmagan qo'y yo'q")
                    else ...[
                      if (_ewes.length > 5) ...[
                        TextField(
                          decoration: const InputDecoration(
                              hintText: 'Raqam yoki nom bo\'yicha qidirish',
                              prefixIcon: Icon(Icons.search_rounded),
                              isDense: true),
                          onChanged: (value) => setState(() => _query = value),
                        ),
                        const SizedBox(height: 10),
                      ],
                      for (final a in visible) _eweTile(context, a),
                    ],
                  ]),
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
              16, 12, 16, MediaQuery.of(context).viewInsets.bottom + 20),
          decoration: BoxDecoration(
            color: colorScheme.surface,
            border: Border(top: BorderSide(color: colorScheme.outlineVariant)),
          ),
          child: FilledButton.icon(
            onPressed: _saving ? null : _save,
            style: FilledButton.styleFrom(
                padding: const EdgeInsets.symmetric(vertical: 16)),
            icon: _saving
                ? const SizedBox(
                    width: 20,
                    height: 20,
                    child: CircularProgressIndicator(strokeWidth: 2))
                : const Icon(Icons.check_rounded),
            label: Text(_selected.isEmpty
                ? 'Saqlash'
                : "Saqlash · ${_selected.length} ta qo'y"),
          ),
        ),
      ],
    );
  }
}
