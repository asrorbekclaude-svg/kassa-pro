import 'package:flutter/material.dart';

import '../models/models.dart';
import 'app_bottom_sheet.dart';

/// Shajara yordamchilari: bolalar indeksi, avlodlar, jins belgisi va
/// ona/ota tanlovi - Shajara ekrani ham, Hayvon kartasi formasi ham
/// ishlatadi (web'dagi pedigreeChildrenIndex/livestockParentOptionsHtml).

/// Ona yoki ota id -> bolalari (avval kattasi).
Map<int, List<LivestockPedigreeNode>> pedigreeChildrenIndex(
    List<LivestockPedigreeNode> rows) {
  final index = <int, List<LivestockPedigreeNode>>{};
  for (final row in rows) {
    for (final parentId in [row.motherId, row.fatherId]) {
      if (parentId == null) continue;
      index.putIfAbsent(parentId, () => []).add(row);
    }
  }
  String dateOf(LivestockPedigreeNode r) => r.birthDate ?? r.arrivedOn ?? '9999';
  for (final list in index.values) {
    list.sort((a, b) {
      final byDate = dateOf(a).compareTo(dateOf(b));
      return byDate != 0 ? byDate : a.id.compareTo(b.id);
    });
  }
  return index;
}

/// Hayvonning barcha avlodi (ikkala chiziq bo'yicha).
Set<int> pedigreeDescendantIds(
    Map<int, List<LivestockPedigreeNode>> childrenOf, int id) {
  final found = <int>{};
  final stack = [id];
  while (stack.isNotEmpty) {
    final current = stack.removeLast();
    for (final child in childrenOf[current] ?? const <LivestockPedigreeNode>[]) {
      if (child.id == id || !found.add(child.id)) continue;
      stack.add(child.id);
    }
  }
  return found;
}

/// Ona ([sex] = 'qoy') yoki ota ('qochqor') bo'la oladiganlar: hayvonning
/// o'zi va avlodi chiqarib tashlanadi (aks holda shajara aylanib qoladi -
/// server ham tekshiradi). Nobud/sotilganlar ham bor - ular ham ona bo'lgan.
List<LivestockPedigreeNode> livestockParentCandidates(
    List<LivestockPedigreeNode> rows, int? animalId, String sex) {
  final excluded = animalId == null
      ? <int>{}
      : pedigreeDescendantIds(pedigreeChildrenIndex(rows), animalId);
  return rows
      .where((r) => r.sex == sex && r.id != animalId && !excluded.contains(r.id))
      .toList();
}

/// "2026-03-12" -> "12.03.2026".
String pedigreeDisplayDate(String? iso) =>
    iso == null ? '' : iso.split('-').reversed.join('.');

/// "tug'ilgan 12.03.2026" yoki "kelgan 10.01.2026".
String pedigreeDateLabel(LivestockPedigreeNode row) {
  if (row.birthDate != null) {
    return "tug'ilgan ${pedigreeDisplayDate(row.birthDate)}";
  }
  if (row.arrivedOn != null) return 'kelgan ${pedigreeDisplayDate(row.arrivedOn)}';
  return '';
}

/// Ona - pushti, ota - ko'k doira ichida jins belgisi.
class PedigreeSexBadge extends StatelessWidget {
  final String sex;
  final double size;
  final double radius;

  const PedigreeSexBadge(
      {super.key, required this.sex, this.size = 30, this.radius = 999});

  static Color colorOf(BuildContext context, String sex) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    if (sex == 'qochqor') {
      return dark ? const Color(0xFF60A5FA) : const Color(0xFF1D4ED8);
    }
    return dark ? const Color(0xFFF472B6) : const Color(0xFFDB2777);
  }

  @override
  Widget build(BuildContext context) {
    final color = colorOf(context, sex);
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.14),
        borderRadius: BorderRadius.circular(radius),
      ),
      child: Icon(sex == 'qochqor' ? Icons.male_rounded : Icons.female_rounded,
          color: color, size: size * 0.6),
    );
  }
}

/// Qidiruvli tanlov ro'yxati. Natija: null - bekor qilindi, (id: null) -
/// "Noma'lum", (id: N) - tanlangan hayvon.
Future<({int? id})?> showLivestockAnimalPicker(
  BuildContext context, {
  required String title,
  required List<LivestockPedigreeNode> candidates,
  int? selectedId,
}) {
  return showAppFormSheet<({int? id})>(
    context,
    (_) => _AnimalPickerSheet(
        title: title, candidates: candidates, selectedId: selectedId),
  );
}

class _AnimalPickerSheet extends StatefulWidget {
  final String title;
  final List<LivestockPedigreeNode> candidates;
  final int? selectedId;

  const _AnimalPickerSheet(
      {required this.title, required this.candidates, this.selectedId});

  @override
  State<_AnimalPickerSheet> createState() => _AnimalPickerSheetState();
}

class _AnimalPickerSheetState extends State<_AnimalPickerSheet> {
  String _query = '';

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final query = _query.trim().toLowerCase();
    final rows = widget.candidates
        .where((r) =>
            query.isEmpty ||
            r.tagNumber.toLowerCase().contains(query) ||
            r.name.toLowerCase().contains(query))
        .toList();
    return Padding(
      padding: EdgeInsets.only(
          left: 16,
          right: 16,
          bottom: MediaQuery.of(context).viewInsets.bottom + 12),
      child: ConstrainedBox(
        constraints: BoxConstraints(
            maxHeight: MediaQuery.of(context).size.height * 0.75),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(widget.title,
                style:
                    const TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
            const SizedBox(height: 12),
            TextField(
              onChanged: (value) => setState(() => _query = value),
              decoration: const InputDecoration(
                hintText: 'Raqam yoki nom',
                prefixIcon: Icon(Icons.search_rounded),
              ),
            ),
            const SizedBox(height: 8),
            Flexible(
              child: ListView(
                shrinkWrap: true,
                children: [
                  if (query.isEmpty)
                    ListTile(
                      contentPadding: const EdgeInsets.symmetric(horizontal: 4),
                      leading: CircleAvatar(
                        radius: 15,
                        backgroundColor: colorScheme.surfaceContainerHighest,
                        child: Icon(Icons.help_outline_rounded,
                            size: 18, color: colorScheme.onSurfaceVariant),
                      ),
                      title: const Text("Noma'lum"),
                      trailing: widget.selectedId == null
                          ? Icon(Icons.check_rounded, color: colorScheme.primary)
                          : null,
                      onTap: () => Navigator.of(context).pop((id: null)),
                    ),
                  for (final row in rows)
                    ListTile(
                      contentPadding: const EdgeInsets.symmetric(horizontal: 4),
                      leading: PedigreeSexBadge(sex: row.sex),
                      title: Text(row.label,
                          maxLines: 1, overflow: TextOverflow.ellipsis),
                      subtitle: Text(
                        [
                          row.breed,
                          pedigreeDateLabel(row),
                          if (row.isDead) 'nobud',
                          if (row.isSold) 'sotilgan',
                        ].where((p) => p != null && p.isNotEmpty).join(' · '),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                      trailing: row.id == widget.selectedId
                          ? Icon(Icons.check_rounded, color: colorScheme.primary)
                          : null,
                      onTap: () => Navigator.of(context).pop((id: row.id)),
                    ),
                  if (rows.isEmpty)
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 24),
                      child: Text(
                        query.isEmpty
                            ? "Tanlash uchun hayvon yo'q"
                            : 'Hech narsa topilmadi',
                        textAlign: TextAlign.center,
                        style: TextStyle(color: colorScheme.onSurfaceVariant),
                      ),
                    ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Forma maydoni: tanlangan ona/ota (yoki "Noma'lum"); bosilsa qidiruvli
/// ro'yxat ochiladi.
class LivestockParentPickerField extends StatelessWidget {
  final String label;
  final List<LivestockPedigreeNode> candidates;
  final int? value;
  final ValueChanged<int?> onChanged;

  const LivestockParentPickerField({
    super.key,
    required this.label,
    required this.candidates,
    required this.value,
    required this.onChanged,
  });

  @override
  Widget build(BuildContext context) {
    LivestockPedigreeNode? selected;
    for (final row in candidates) {
      if (row.id == value) selected = row;
    }
    return InkWell(
      borderRadius: BorderRadius.circular(12),
      onTap: () async {
        final picked = await showLivestockAnimalPicker(context,
            title: label, candidates: candidates, selectedId: value);
        if (picked != null) onChanged(picked.id);
      },
      child: InputDecorator(
        decoration: InputDecoration(
          labelText: label,
          suffixIcon: const Icon(Icons.arrow_drop_down_rounded),
        ),
        child: Row(
          children: [
            if (selected != null) ...[
              PedigreeSexBadge(sex: selected.sex, size: 22),
              const SizedBox(width: 8),
            ],
            Expanded(
              child: Text(selected?.label ?? "Noma'lum",
                  maxLines: 1, overflow: TextOverflow.ellipsis),
            ),
          ],
        ),
      ),
    );
  }
}
