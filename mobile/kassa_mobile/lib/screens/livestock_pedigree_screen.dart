import 'package:flutter/material.dart';

import '../api_client.dart';
import '../models/models.dart';
import '../theme.dart';
import '../widgets/app_bottom_sheet.dart';
import '../widgets/effects.dart';
import '../widgets/livestock_parent_picker.dart';

/// Hisobotlar > Shajara. Ro'yxat onalik chizig'i bo'yicha: har bir hayvon
/// onasining ostida (onasi noma'lum bo'lsa - otasining ostida, ikkalasi ham
/// noma'lum bo'lsa - ildiz, masalan sotib olingan hayvon). Hayvon bosilsa
/// kartasi ochiladi: ajdodlari (ona/ota, buvi/bobo), qo'zilari, bir onadan
/// bo'lganlar - har birini bosib yuqoriga/pastga o'tiladi. Mirrors the web
/// app's Hisobotlar > Shajara (loadLivestockPedigree).

const _pregnantColor = Color(0xFFE29A1B);

/// Bitta yuklangan shajara - daraxt ekrani va uning ustiga ochilgan hayvon
/// kartalari bitta nusxani ishlatadi: ona/ota o'zgarsa hammasi yangilanadi.
class PedigreeStore extends ChangeNotifier {
  List<LivestockPedigreeNode> rows = [];
  Map<int, LivestockPedigreeNode> byId = {};
  Map<int, List<LivestockPedigreeNode>> childrenOf = {};
  bool loading = true;
  Object? error;

  Future<void> reload() async {
    try {
      final data = await ApiClient.instance.getLivestockPedigree();
      rows = data;
      byId = {for (final row in data) row.id: row};
      childrenOf = pedigreeChildrenIndex(data);
      error = null;
    } catch (e) {
      error = e;
    } finally {
      loading = false;
      notifyListeners();
    }
  }

  LivestockPedigreeNode? get(int? id) => id == null ? null : byId[id];

  /// Daraxtdagi o'rni: onasi (ro'yxatda bo'lsa), bo'lmasa otasi.
  int? treeParentId(LivestockPedigreeNode row) {
    if (row.motherId != null && byId.containsKey(row.motherId)) {
      return row.motherId;
    }
    if (row.fatherId != null && byId.containsKey(row.fatherId)) {
      return row.fatherId;
    }
    return null;
  }

  List<LivestockPedigreeNode> treeChildren(int id) =>
      (childrenOf[id] ?? const <LivestockPedigreeNode>[])
          .where((child) => treeParentId(child) == id)
          .toList();

  List<int> ancestorIds(int id) {
    final ids = <int>[];
    final seen = {id};
    var parentId = byId[id] == null ? null : treeParentId(byId[id]!);
    while (parentId != null && seen.add(parentId)) {
      ids.add(parentId);
      parentId = treeParentId(byId[parentId]!);
    }
    return ids;
  }

  int descendantCount(int id) => pedigreeDescendantIds(childrenOf, id).length;
}

({String label, Color color})? _status(
    LivestockPedigreeNode row, ColorScheme colorScheme) {
  if (row.isDead) {
    return (
      label: 'Nobud ${pedigreeDisplayDate(row.diedAt)}',
      color: AppColors.expense
    );
  }
  if (row.isSold) {
    return (
      label: row.soldOn == null
          ? 'Sotilgan'
          : 'Sotilgan ${pedigreeDisplayDate(row.soldOn)}',
      color: colorScheme.onSurfaceVariant
    );
  }
  if (row.expectedBirthDate != null) {
    return (
      label: "Bo'g'oz · ${pedigreeDisplayDate(row.expectedBirthDate)}",
      color: _pregnantColor
    );
  }
  return null;
}

class _StatusChip extends StatelessWidget {
  final String label;
  final Color color;
  const _StatusChip({required this.label, required this.color});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.14),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(label,
          style: TextStyle(
              fontSize: 11, fontWeight: FontWeight.w700, color: color)),
    );
  }
}

void _openAnimal(BuildContext context, PedigreeStore store, int id,
    {required bool canEdit}) {
  Navigator.of(context).push(MaterialPageRoute(
    builder: (_) => LivestockPedigreeAnimalScreen(
        store: store, animalId: id, canEdit: canEdit),
  ));
}

/// Ma'lumotlar > Hayvonlar qatoridan: shu hayvonning shajara kartasi.
Future<void> openLivestockPedigreeAnimal(BuildContext context, int animalId) {
  final store = PedigreeStore()..reload();
  return Navigator.of(context).push(MaterialPageRoute(
    builder: (_) => LivestockPedigreeAnimalScreen(
        store: store, animalId: animalId, ownsStore: true),
  ));
}

class LivestockPedigreeTab extends StatefulWidget {
  final bool canEdit;
  const LivestockPedigreeTab({super.key, this.canEdit = true});

  @override
  State<LivestockPedigreeTab> createState() => _LivestockPedigreeTabState();
}

class _LivestockPedigreeTabState extends State<LivestockPedigreeTab> {
  final _store = PedigreeStore();
  final _searchController = TextEditingController();
  final Set<int> _expanded = {};
  String _query = '';
  bool _aliveOnly = false;

  @override
  void initState() {
    super.initState();
    _store.reload();
  }

  @override
  void dispose() {
    _store.dispose();
    _searchController.dispose();
    super.dispose();
  }

  /// Bitta oila (ildiz va ochiq avlodi) - ekranda tekis qatorlar.
  List<_TreeLine> _family(LivestockPedigreeNode root, Set<int>? visible,
      Set<int> matches) {
    final lines = <_TreeLine>[];
    final seen = <int>{};
    final filtering = visible != null;
    void walk(LivestockPedigreeNode row, int depth) {
      if (!seen.add(row.id)) return;
      final children = _store
          .treeChildren(row.id)
          .where((child) => visible == null || visible.contains(child.id))
          .toList();
      final open =
          children.isNotEmpty && (filtering || _expanded.contains(row.id));
      lines.add(_TreeLine(
        row: row,
        depth: depth,
        childCount: children.length,
        open: open,
        dimmed: filtering && !matches.contains(row.id),
      ));
      if (open) {
        for (final child in children) {
          walk(child, depth + 1);
        }
      }
    }

    walk(root, 0);
    return lines;
  }

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    return ListenableBuilder(
      listenable: _store,
      builder: (context, _) {
        if (_store.loading) return const SkeletonList();
        if (_store.error != null) {
          return _ErrorRetry(error: _store.error!, onRetry: _store.reload);
        }
        final rows = _store.rows;
        final query = _query.trim().toLowerCase();
        final filtering = query.isNotEmpty || _aliveOnly;

        // Filtr bo'lsa - mos kelganlar va ularning ajdodlari (yo'l ko'rinsin).
        Set<int>? visible;
        final matches = <int>{};
        if (filtering) {
          visible = {};
          for (final row in rows) {
            if (_aliveOnly && row.isGone) continue;
            if (query.isNotEmpty &&
                !row.tagNumber.toLowerCase().contains(query) &&
                !row.name.toLowerCase().contains(query)) {
              continue;
            }
            matches.add(row.id);
            visible.add(row.id);
            visible.addAll(_store.ancestorIds(row.id));
          }
        }
        final roots = rows
            .where((row) =>
                _store.treeParentId(row) == null &&
                (visible == null || visible.contains(row.id)))
            .toList();
        final linked =
            rows.where((r) => r.motherId != null || r.fatherId != null).length;
        final alive = rows.where((r) => !r.isGone).length;
        final anyExpandable = _store.childrenOf.isNotEmpty;

        return RefreshIndicator(
          onRefresh: _store.reload,
          child: ListView.builder(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
            itemCount: roots.length + 1,
            itemBuilder: (context, index) {
              if (index == 0) {
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    GlassSearchField(
                      controller: _searchController,
                      hint: 'Raqam yoki nom',
                      onChanged: (value) => setState(() => _query = value),
                    ),
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        ChoiceChip(
                          label: const Text('Hammasi'),
                          selected: !_aliveOnly,
                          onSelected: (_) => setState(() => _aliveOnly = false),
                        ),
                        const SizedBox(width: 6),
                        ChoiceChip(
                          label: const Text('Tiriklar'),
                          selected: _aliveOnly,
                          onSelected: (_) => setState(() => _aliveOnly = true),
                        ),
                        const Spacer(),
                        if (anyExpandable && !filtering)
                          TextButton(
                            onPressed: () => setState(() {
                              if (_expanded.isEmpty) {
                                _expanded.addAll(_store.childrenOf.keys);
                              } else {
                                _expanded.clear();
                              }
                            }),
                            child:
                                Text(_expanded.isEmpty ? 'Ochish' : "Yig'ish"),
                          ),
                      ],
                    ),
                    Padding(
                      padding: const EdgeInsets.fromLTRB(4, 4, 4, 10),
                      child: Text(
                        rows.isEmpty
                            ? "Hozircha hayvonlar yo'q"
                            : roots.isEmpty
                                ? 'Hech narsa topilmadi'
                                : "${rows.length} ta hayvon · tirik $alive · ona/otasi ma'lum $linked",
                        style: TextStyle(
                            fontSize: 12.5,
                            color: colorScheme.onSurfaceVariant),
                      ),
                    ),
                  ],
                );
              }
              final lines = _family(roots[index - 1], visible, matches);
              return Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: FadeSlideIn(
                  child: GlassContainer(
                    radius: 20,
                    padding: const EdgeInsets.symmetric(vertical: 4),
                    child: Column(
                      children: [
                        for (final line in lines)
                          _TreeRow(
                            line: line,
                            countLabel: _countLabel(line.row),
                            onToggle: line.childCount == 0 || filtering
                                ? null
                                : () => setState(() {
                                      if (!_expanded.remove(line.row.id)) {
                                        _expanded.add(line.row.id);
                                      }
                                    }),
                            onTap: () => _openAnimal(
                                context, _store, line.row.id,
                                canEdit: widget.canEdit),
                          ),
                      ],
                    ),
                  ),
                ),
              );
            },
          ),
        );
      },
    );
  }

  String _countLabel(LivestockPedigreeNode row) {
    final children = _store.childrenOf[row.id]?.length ?? 0;
    if (children == 0) return '';
    return row.isRam ? '$children ta qo\'zi otasi' : '$children ta qo\'zi';
  }
}

class _TreeLine {
  final LivestockPedigreeNode row;
  final int depth;
  final int childCount;
  final bool open;
  final bool dimmed;

  _TreeLine({
    required this.row,
    required this.depth,
    required this.childCount,
    required this.open,
    required this.dimmed,
  });
}

/// Daraxtning bitta qatori: chapda avlod chiziqlari, ochish tugmasi,
/// jins belgisi, raqam/nom, holat va qo'zilar soni.
class _TreeRow extends StatelessWidget {
  static const toggleWidth = 32.0;
  static const _indent = 20.0;
  static const _maxDepth = 6;

  final _TreeLine line;
  final String countLabel;
  final VoidCallback? onToggle;
  final VoidCallback onTap;

  const _TreeRow({
    required this.line,
    required this.countLabel,
    required this.onToggle,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final row = line.row;
    final depth = line.depth.clamp(0, _maxDepth);
    final status = _status(row, colorScheme);
    final meta = [row.breed, pedigreeDateLabel(row)]
        .where((p) => p != null && p.isNotEmpty)
        .join(' · ');
    return Pressable(
      onTap: onTap,
      pressedScale: 0.98,
      child: Opacity(
        opacity: line.dimmed || row.isGone ? 0.55 : 1,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(8, 6, 12, 6),
          child: IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (depth > 0)
                  SizedBox(
                    width: depth * _indent,
                    child: CustomPaint(
                      painter: _GuidePainter(
                        depth: depth,
                        indent: _indent,
                        color: colorScheme.primary.withValues(alpha: 0.22),
                      ),
                    ),
                  ),
                SizedBox(
                  width: toggleWidth,
                  child: line.childCount == 0
                      ? null
                      : IconButton(
                          visualDensity: VisualDensity.compact,
                          padding: EdgeInsets.zero,
                          iconSize: 22,
                          tooltip: line.open ? 'Yopish' : 'Ochish',
                          onPressed: onToggle,
                          icon: AnimatedRotation(
                            turns: line.open ? 0.25 : 0,
                            duration: const Duration(milliseconds: 150),
                            child: Icon(Icons.chevron_right_rounded,
                                color: colorScheme.onSurfaceVariant),
                          ),
                        ),
                ),
                Center(child: PedigreeSexBadge(sex: row.sex, size: 32)),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text.rich(
                        TextSpan(children: [
                          TextSpan(
                              text: row.tagNumber,
                              style:
                                  const TextStyle(fontWeight: FontWeight.w700)),
                          if (row.name.isNotEmpty && row.name != row.tagNumber)
                            TextSpan(text: '  ${row.name}'),
                        ]),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontSize: 14.5),
                      ),
                      if (meta.isNotEmpty || countLabel.isNotEmpty)
                        Text(
                          [meta, countLabel]
                              .where((p) => p.isNotEmpty)
                              .join(' · '),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                              fontSize: 12,
                              color: colorScheme.onSurfaceVariant),
                        ),
                    ],
                  ),
                ),
                if (status != null) ...[
                  const SizedBox(width: 6),
                  Center(
                      child: _StatusChip(
                          label: status.label, color: status.color)),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Avlod chiziqlari: har bir ajdod darajasida vertikal chiziq - ajdodning
/// ochish tugmasi ostidan uning oxirgi avlodigacha uzluksiz (qatorlarning
/// ichki chegarasini ham qoplaydi).
class _GuidePainter extends CustomPainter {
  final int depth;
  final double indent;
  final Color color;

  _GuidePainter({required this.depth, required this.indent, required this.color});

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = color
      ..strokeWidth = 2
      ..strokeCap = StrokeCap.round;
    for (var level = 0; level < depth; level++) {
      final x = level * indent + _TreeRow.toggleWidth / 2;
      canvas.drawLine(Offset(x, -6), Offset(x, size.height + 6), paint);
    }
  }

  @override
  bool shouldRepaint(_GuidePainter old) =>
      old.depth != depth || old.color != color || old.indent != indent;
}

class _ErrorRetry extends StatelessWidget {
  final Object error;
  final Future<void> Function() onRetry;
  const _ErrorRetry({required this.error, required this.onRetry});

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(32),
      children: [
        const SizedBox(height: 60),
        Text(error is ApiException ? (error as ApiException).message : '$error',
            textAlign: TextAlign.center),
        const SizedBox(height: 12),
        Center(
          child: FilledButton.tonal(
              onPressed: onRetry, child: const Text('Qayta urinish')),
        ),
      ],
    );
  }
}

/// Bitta hayvonning shajara kartasi.
class LivestockPedigreeAnimalScreen extends StatefulWidget {
  final PedigreeStore store;
  final int animalId;
  final bool canEdit;

  /// Ma'lumotlar'dan ochilganda store shu ekranniki - yopilganda tozalanadi.
  final bool ownsStore;

  const LivestockPedigreeAnimalScreen({
    super.key,
    required this.store,
    required this.animalId,
    this.canEdit = true,
    this.ownsStore = false,
  });

  @override
  State<LivestockPedigreeAnimalScreen> createState() =>
      _LivestockPedigreeAnimalScreenState();
}

class _LivestockPedigreeAnimalScreenState
    extends State<LivestockPedigreeAnimalScreen> {
  PedigreeStore get _store => widget.store;

  @override
  void dispose() {
    if (widget.ownsStore) _store.dispose();
    super.dispose();
  }

  Future<void> _editParents(LivestockPedigreeNode row) async {
    final saved = await showAppFormSheet<bool>(
        context, (_) => _ParentsSheet(store: _store, row: row));
    if (saved == true && mounted) {
      ScaffoldMessenger.of(context)
          .showSnackBar(const SnackBar(content: Text('Saqlandi')));
    }
  }

  void _open(int id) =>
      _openAnimal(context, _store, id, canEdit: widget.canEdit);

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: _store,
      builder: (context, _) {
        final row = _store.get(widget.animalId);
        return Scaffold(
          appBar: AppBar(title: Text(row?.tagNumber ?? 'Shajara')),
          body: _store.loading
              ? const SkeletonList()
              : _store.error != null
                  ? _ErrorRetry(error: _store.error!, onRetry: _store.reload)
                  : row == null
                      ? const Center(child: Text('Hayvon topilmadi'))
                      : RefreshIndicator(
                          onRefresh: _store.reload,
                          child: _buildBody(context, row),
                        ),
        );
      },
    );
  }

  Widget _buildBody(BuildContext context, LivestockPedigreeNode row) {
    final colorScheme = Theme.of(context).colorScheme;
    final mother = _store.get(row.motherId);
    final father = _store.get(row.fatherId);
    final children = _store.childrenOf[row.id] ?? const <LivestockPedigreeNode>[];
    final grandchildren = children.fold<int>(
        0, (sum, child) => sum + (_store.childrenOf[child.id]?.length ?? 0));
    // Bir onadan (onasi noma'lum bo'lsa - bir otadan) bo'lganlar.
    final siblingsByMother = mother != null;
    final siblingParent = mother ?? father;
    final siblings = siblingParent == null
        ? const <LivestockPedigreeNode>[]
        : (_store.childrenOf[siblingParent.id] ??
                const <LivestockPedigreeNode>[])
            .where((r) =>
                r.id != row.id &&
                (siblingsByMother ? r.motherId : r.fatherId) ==
                    siblingParent.id)
            .toList();
    final status = _status(row, colorScheme);
    final expectedFather = _store.get(row.expectedFatherId);
    final sourceLabel = switch (row.parentSource) {
      'birth' => "Tug'ish hujjatidan",
      'manual' => "Qo'lda belgilangan",
      _ => "Noma'lum",
    };

    Widget fact(String label, String value) => Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(label,
                style: TextStyle(
                    fontSize: 11.5, color: colorScheme.onSurfaceVariant)),
            const SizedBox(height: 2),
            Text(value,
                style:
                    const TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
          ],
        );

    final facts = <Widget>[
      if (row.birthDate != null)
        fact("Tug'ilgan", pedigreeDisplayDate(row.birthDate))
      else if (row.arrivedOn != null)
        fact('Kelgan', pedigreeDisplayDate(row.arrivedOn)),
      if (row.batchName != null) fact('Partiya', row.batchName!),
      fact('Ona/ota', sourceLabel),
      if (row.expectedBirthDate != null)
        fact(
            "Tug'ishi kutilmoqda",
            [
              pedigreeDisplayDate(row.expectedBirthDate),
              if (expectedFather != null) 'otasi ${expectedFather.tagNumber}',
            ].join(' · ')),
    ];

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
      children: [
        GlassContainer(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  PedigreeSexBadge(sex: row.sex, size: 52, radius: 16),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text.rich(
                          TextSpan(children: [
                            TextSpan(
                                text: row.tagNumber,
                                style: const TextStyle(
                                    fontWeight: FontWeight.w800)),
                            if (row.name.isNotEmpty && row.name != row.tagNumber)
                              TextSpan(text: '  ${row.name}'),
                          ]),
                          style: const TextStyle(fontSize: 18),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          [
                            row.isRam ? "Qo'chqor" : "Qo'y",
                            row.breed,
                            row.color,
                          ].where((p) => p != null && p.isNotEmpty).join(' · '),
                          style: TextStyle(
                              fontSize: 13,
                              color: colorScheme.onSurfaceVariant),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 8),
                  _StatusChip(
                    label: status?.label ?? 'Partiyada',
                    color: status?.color ?? AppColors.income,
                  ),
                ],
              ),
              const SizedBox(height: 14),
              Wrap(
                spacing: 24,
                runSpacing: 10,
                children: facts,
              ),
            ],
          ),
        ),
        _SectionHeader(
          title: 'Ajdodlari',
          trailing: widget.canEdit && !row.isBorn
              ? TextButton.icon(
                  onPressed: () => _editParents(row),
                  icon: const Icon(Icons.edit_rounded, size: 18),
                  label: const Text('Belgilash'),
                )
              : null,
        ),
        GlassContainer(
          padding: const EdgeInsets.all(12),
          child: Column(
            children: [
              _AncestorBranch(
                parentLabel: 'Onasi',
                parent: mother,
                grandmother: _store.get(mother?.motherId),
                grandfather: _store.get(mother?.fatherId),
                side: 'ona',
                onOpen: _open,
              ),
              Divider(
                  height: 20,
                  color: colorScheme.outlineVariant.withValues(alpha: 0.6)),
              _AncestorBranch(
                parentLabel: 'Otasi',
                parent: father,
                grandmother: _store.get(father?.motherId),
                grandfather: _store.get(father?.fatherId),
                side: 'ota',
                onOpen: _open,
              ),
            ],
          ),
        ),
        _SectionHeader(
          title: row.isRam ? "Qo'zilari (otasi)" : "Qo'zilari",
          count: children.length,
          note: grandchildren > 0
              ? "nevaralari $grandchildren · jami avlodi ${_store.descendantCount(row.id)}"
              : null,
        ),
        if (children.isEmpty)
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 4),
            child: Text("Hali qo'zisi yo'q",
                style: TextStyle(color: colorScheme.onSurfaceVariant)),
          )
        else
          GlassContainer(
            padding: const EdgeInsets.symmetric(vertical: 4),
            child: Column(
              children: [
                for (final child in children)
                  _RelativeRow(
                    row: child,
                    meta: [
                      pedigreeDateLabel(child),
                      if (row.isRam && _store.get(child.motherId) != null)
                        'onasi ${_store.get(child.motherId)!.tagNumber}',
                      if (!row.isRam && _store.get(child.fatherId) != null)
                        'otasi ${_store.get(child.fatherId)!.tagNumber}',
                    ].where((p) => p.isNotEmpty).join(' · '),
                    onTap: () => _open(child.id),
                  ),
              ],
            ),
          ),
        if (siblings.isNotEmpty) ...[
          _SectionHeader(
              title: siblingsByMother ? 'Bir onadan' : 'Bir otadan',
              count: siblings.length),
          GlassContainer(
            padding: const EdgeInsets.symmetric(vertical: 4),
            child: Column(
              children: [
                for (final sibling in siblings)
                  _RelativeRow(
                    row: sibling,
                    meta: pedigreeDateLabel(sibling),
                    onTap: () => _open(sibling.id),
                  ),
              ],
            ),
          ),
        ],
      ],
    );
  }
}

class _SectionHeader extends StatelessWidget {
  final String title;
  final int? count;
  final String? note;
  final Widget? trailing;

  const _SectionHeader({required this.title, this.count, this.note, this.trailing});

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    return Padding(
      padding: const EdgeInsets.fromLTRB(4, 18, 0, 8),
      child: Row(
        children: [
          Text(title,
              style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
          if (count != null) ...[
            const SizedBox(width: 6),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 1),
              decoration: BoxDecoration(
                color: colorScheme.primary.withValues(alpha: 0.12),
                borderRadius: BorderRadius.circular(999),
              ),
              child: Text('$count',
                  style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                      color: colorScheme.primary)),
            ),
          ],
          const Spacer(),
          if (note != null)
            Flexible(
              child: Text(note!,
                  textAlign: TextAlign.right,
                  style: TextStyle(
                      fontSize: 12, color: colorScheme.onSurfaceVariant)),
            ),
          if (trailing != null) trailing!,
        ],
      ),
    );
  }
}

/// Bir tomon ajdodlari: chapda ona yoki ota, o'ngda uning ona/otasi.
class _AncestorBranch extends StatelessWidget {
  final String parentLabel;
  final LivestockPedigreeNode? parent;
  final LivestockPedigreeNode? grandmother;
  final LivestockPedigreeNode? grandfather;
  final String side;
  final ValueChanged<int> onOpen;

  const _AncestorBranch({
    required this.parentLabel,
    required this.parent,
    required this.grandmother,
    required this.grandfather,
    required this.side,
    required this.onOpen,
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
            child: _AncestorCell(label: parentLabel, row: parent, onOpen: onOpen)),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            children: [
              _AncestorCell(
                  label: 'Buvisi ($side tomondan)',
                  row: grandmother,
                  onOpen: onOpen,
                  small: true),
              const SizedBox(height: 8),
              _AncestorCell(
                  label: 'Bobosi ($side tomondan)',
                  row: grandfather,
                  onOpen: onOpen,
                  small: true),
            ],
          ),
        ),
      ],
    );
  }
}

class _AncestorCell extends StatelessWidget {
  final String label;
  final LivestockPedigreeNode? row;
  final ValueChanged<int> onOpen;
  final bool small;

  const _AncestorCell(
      {required this.label, required this.row, required this.onOpen, this.small = false});

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final animal = row;
    final box = animal == null
        ? Container(
            height: small ? 40 : 52,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(12),
              border: Border.all(
                  color: colorScheme.outlineVariant, style: BorderStyle.solid),
            ),
            child: Text("Noma'lum",
                style: TextStyle(
                    fontSize: 12.5, color: colorScheme.onSurfaceVariant)),
          )
        : Pressable(
            onTap: () => onOpen(animal.id),
            pressedScale: 0.96,
            child: Opacity(
              opacity: animal.isGone ? 0.6 : 1,
              child: Container(
                padding: EdgeInsets.symmetric(
                    horizontal: 8, vertical: small ? 6 : 10),
                decoration: BoxDecoration(
                  color: PedigreeSexBadge.colorOf(context, animal.sex)
                      .withValues(alpha: 0.07),
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(
                      color: PedigreeSexBadge.colorOf(context, animal.sex)
                          .withValues(alpha: 0.25)),
                ),
                child: Row(
                  children: [
                    PedigreeSexBadge(sex: animal.sex, size: small ? 24 : 30),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(animal.tagNumber,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                  fontWeight: FontWeight.w700, fontSize: 13.5)),
                          if (animal.name.isNotEmpty &&
                              animal.name != animal.tagNumber)
                            Text(animal.name,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                    fontSize: 12,
                                    color: colorScheme.onSurfaceVariant)),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
          );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsets.only(left: 2, bottom: 3),
          child: Text(label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style:
                  TextStyle(fontSize: 11, color: colorScheme.onSurfaceVariant)),
        ),
        box,
      ],
    );
  }
}

class _RelativeRow extends StatelessWidget {
  final LivestockPedigreeNode row;
  final String meta;
  final VoidCallback onTap;

  const _RelativeRow({required this.row, required this.meta, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final status = _status(row, colorScheme);
    return Pressable(
      onTap: onTap,
      pressedScale: 0.98,
      child: Opacity(
        opacity: row.isGone ? 0.6 : 1,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
          child: Row(
            children: [
              PedigreeSexBadge(sex: row.sex, size: 34),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(row.label,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                            fontWeight: FontWeight.w600, fontSize: 14.5)),
                    if (meta.isNotEmpty)
                      Text(meta,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                              fontSize: 12,
                              color: colorScheme.onSurfaceVariant)),
                  ],
                ),
              ),
              if (status != null) ...[
                const SizedBox(width: 6),
                _StatusChip(label: status.label, color: status.color),
              ],
              Icon(Icons.chevron_right_rounded,
                  color: colorScheme.onSurfaceVariant.withValues(alpha: 0.6)),
            ],
          ),
        ),
      ),
    );
  }
}

/// Shajara kartasidan ona/otani belgilash (faqat shu ikkisi o'zgaradi).
class _ParentsSheet extends StatefulWidget {
  final PedigreeStore store;
  final LivestockPedigreeNode row;
  const _ParentsSheet({required this.store, required this.row});

  @override
  State<_ParentsSheet> createState() => _ParentsSheetState();
}

class _ParentsSheetState extends State<_ParentsSheet> {
  late int? _motherId = widget.row.motherId;
  late int? _fatherId = widget.row.fatherId;
  bool _saving = false;
  String? _error;

  Future<void> _save() async {
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await ApiClient.instance.setLivestockParents(widget.row.id,
          motherId: _motherId, fatherId: _fatherId);
      await widget.store.reload();
      if (mounted) Navigator.of(context).pop(true);
    } on ApiException catch (error) {
      setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final rows = widget.store.rows;
    return Padding(
      padding: EdgeInsets.only(
          left: 20,
          right: 20,
          bottom: MediaQuery.of(context).viewInsets.bottom + 20),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Text('Onasi va otasi',
              style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
          const SizedBox(height: 4),
          Text(widget.row.label,
              style: TextStyle(
                  color: Theme.of(context).colorScheme.onSurfaceVariant)),
          const SizedBox(height: 16),
          LivestockParentPickerField(
            label: 'Onasi',
            candidates: livestockParentCandidates(rows, widget.row.id, 'qoy'),
            value: _motherId,
            onChanged: (id) => setState(() => _motherId = id),
          ),
          const SizedBox(height: 12),
          LivestockParentPickerField(
            label: 'Otasi',
            candidates:
                livestockParentCandidates(rows, widget.row.id, 'qochqor'),
            value: _fatherId,
            onChanged: (id) => setState(() => _fatherId = id),
          ),
          const SizedBox(height: 8),
          Text("Faqat shajara uchun - tannarxga ta'sir qilmaydi.",
              style: TextStyle(
                  fontSize: 12,
                  color: Theme.of(context).colorScheme.onSurfaceVariant)),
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
    );
  }
}
