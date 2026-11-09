import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api_client.dart';
import '../format.dart';
import '../models/models.dart';
import '../widgets/effects.dart';

const _sexLabels = {'qoy': "Qo'y", 'qochqor': "Qo'chqor"};
const _matingStatusLabels = {
  'pregnant': "Bo'g'oz",
  'born': "Tug'di",
  'failed': 'Bekor qilingan',
};

String _apiDate(DateTime date) => DateFormat('yyyy-MM-dd').format(date);

String _displayDate(String? value) =>
    value == null ? '' : value.split('-').reversed.join('.');

/// Partiya > Hayvonlar: pasture release and death; mating and birth records
/// are shown read-only (they're entered as Hujjatlar > Qochirish / Tug'ish). Every action writes straight to the server - mirrors the
/// web app's renderLivestockAnimalsPanel.
class LivestockAnimalsScreen extends StatefulWidget {
  final LivestockBatch batch;

  const LivestockAnimalsScreen({super.key, required this.batch});

  @override
  State<LivestockAnimalsScreen> createState() => _LivestockAnimalsScreenState();
}

class _LivestockAnimalsScreenState extends State<LivestockAnimalsScreen> {
  final _searchController = TextEditingController();
  final Set<int> _selected = {};

  List<LivestockAnimal> _animals = [];
  List<LivestockMating> _matings = [];
  bool _loading = true;
  bool _busy = false;

  int get _batchId => widget.batch.id;
  bool get _isYaylov => widget.batch.batchType == 'yaylov';

  @override
  void initState() {
    super.initState();
    _reload();
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _reload() async {
    try {
      final results = await Future.wait([
        ApiClient.instance.getLivestockAnimals(_batchId),
        ApiClient.instance.getLivestockMatings(_batchId),
      ]);
      if (!mounted) return;
      setState(() {
        _animals = results[0] as List<LivestockAnimal>;
        _matings = results[1] as List<LivestockMating>;
        final sellable =
            _animals.where((a) => !a.isGone).map((a) => a.id).toSet();
        _selected.retainWhere(sellable.contains);
      });
    } on ApiException catch (error) {
      _showMessage(error.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _showMessage(String message) {
    if (!mounted) return;
    ScaffoldMessenger.of(context)
        .showSnackBar(SnackBar(content: Text(message)));
  }

  Future<void> _run(Future<void> Function() action) async {
    setState(() => _busy = true);
    try {
      await action();
      await _reload();
    } on ApiException catch (error) {
      _showMessage(error.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  List<LivestockAnimal> get _visibleAnimals {
    final query = _searchController.text.trim().toLowerCase();
    if (query.isEmpty) return _animals;
    return _animals
        .where((a) =>
            a.tagNumber.toLowerCase().contains(query) ||
            a.name.toLowerCase().contains(query))
        .toList();
  }

  Future<DateTime?> _pickDate(DateTime initial) {
    return showDatePicker(
      context: context,
      initialDate: initial,
      firstDate: DateTime(2020),
      lastDate: DateTime(2100),
    );
  }

  Future<void> _releaseToPasture() async {
    final nameController = TextEditingController();
    final herderController = TextEditingController();
    var date = DateTime.now();
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => StatefulBuilder(
        builder: (context, setDialogState) => AlertDialog(
          title: Text('${_selected.length} ta hayvonni yaylovga chiqarish'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              _DateField(
                label: 'Chiqarilgan sana',
                date: date,
                onTap: () async {
                  final picked = await _pickDate(date);
                  if (picked != null) setDialogState(() => date = picked);
                },
              ),
              TextField(
                  controller: nameController,
                  decoration: const InputDecoration(labelText: 'Yaylov')),
              TextField(
                  controller: herderController,
                  decoration: const InputDecoration(labelText: "Cho'pon")),
            ],
          ),
          actions: _dialogActions(context),
        ),
      ),
    );
    if (confirmed == true) {
      await _run(() => ApiClient.instance.setLivestockPasture(_batchId, {
            'animalIds': _selected.toList(),
            'onPasture': true,
            'releaseDate': _apiDate(date),
            'pastureName': nameController.text,
            'herderName': herderController.text,
          }));
    }
    nameController.dispose();
    herderController.dispose();
  }

  Future<void> _returnFromPasture() {
    return _run(() => ApiClient.instance.setLivestockPasture(_batchId,
        {'animalIds': _selected.toList(), 'onPasture': false}));
  }

  Future<void> _markDeath() async {
    final noteController = TextEditingController();
    var date = DateTime.now();
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => StatefulBuilder(
        builder: (context, setDialogState) => AlertDialog(
          title: Text("${_selected.length} ta hayvon nobud bo'ldi"),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              _DateField(
                label: 'Sana',
                date: date,
                onTap: () async {
                  final picked = await _pickDate(date);
                  if (picked != null) setDialogState(() => date = picked);
                },
              ),
              TextField(
                  controller: noteController,
                  decoration: const InputDecoration(labelText: 'Sababi')),
              const SizedBox(height: 8),
              const Text("Tannarxi zarar bo'lib yoziladi.",
                  style: TextStyle(fontSize: 12)),
            ],
          ),
          actions: _dialogActions(context),
        ),
      ),
    );
    if (confirmed == true) {
      await _run(() => ApiClient.instance.markLivestockDeath(_batchId, {
            'animalIds': _selected.toList(),
            'diedAt': _apiDate(date),
            'note': noteController.text,
          }));
    }
    noteController.dispose();
  }

  List<Widget> _dialogActions(BuildContext context) => [
        TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('Bekor')),
        FilledButton(
            onPressed: () => Navigator.of(context).pop(true),
            child: const Text('Saqlash')),
      ];

  String _animalStatus(LivestockAnimal animal) {
    if (animal.isDead) {
      return ['Nobud', _displayDate(animal.diedAt), animal.deathNote]
          .where((s) => s != null && s.isNotEmpty)
          .join(' · ');
    }
    if (animal.isSold) {
      return animal.saleInvoiceNumber == null
          ? 'Sotilgan'
          : 'Sotilgan (№${animal.saleInvoiceNumber})';
    }
    final parts = <String>[
      if (animal.isPregnant) "Bo'g'oz",
      if (animal.onPasture)
        [
          'Yaylovda',
          _displayDate(animal.pastureReleasedAt),
          animal.pastureName,
          animal.herderName,
        ].where((s) => s != null && s.isNotEmpty).join(' · '),
    ];
    return parts.isEmpty ? 'Yaylovda emas' : parts.join(' · ');
  }

  String _animalCost(LivestockAnimal animal) {
    final parts = ['Tannarx: ${appAmountFormat.format(animal.totalCost)}'];
    final salePrice = animal.salePrice;
    if (animal.isSold && salePrice != null) {
      parts.add('Sotuv: ${appAmountFormat.format(salePrice)}');
      parts.add(
          'Foyda: ${appAmountFormat.format(salePrice - animal.totalCost)}');
    }
    if (animal.isDead) {
      parts.add('Zarar: ${appAmountFormat.format(animal.totalCost)}');
    }
    return parts.join(' · ');
  }

  Widget _buildStats() {
    final alive = _animals.where((a) => !a.isGone).toList();
    final dead = _animals.where((a) => a.isDead).length;
    final text = [
      'Bosh: ${alive.length}',
      'Yaylovda: ${alive.where((a) => a.onPasture).length}',
      "Bo'g'oz: ${alive.where((a) => a.isPregnant).length}",
      "Qo'zilar: ${alive.where((a) => a.isLamb).length}",
      'Sotilgan: ${_animals.where((a) => a.isSold).length}',
      if (dead > 0) 'Nobud: $dead',
    ].join(' · ');
    final unnumbered = widget.batch.headCount - _animals.length;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(text, style: Theme.of(context).textTheme.bodySmall),
        if (unnumbered > 0)
          Padding(
            padding: const EdgeInsets.only(top: 4),
            child: Text(
                "Diqqat: $unnumbered bosh eski partiyadan raqamsiz qolgan. Hayvon kirimi hujjatida hayvonlarni tanlab narx yozing, shungacha tannarx partiya bo'yicha hisoblanadi.",
                style: const TextStyle(color: Colors.orange, fontSize: 12)),
          ),
      ],
    );
  }

  Widget _buildAnimalRow(LivestockAnimal animal) {
    final details = [
      _sexLabels[animal.sex],
      animal.breed,
      animal.color,
      if (animal.isLamb) 'Ona: ${animal.motherTag ?? '—'}',
      if (animal.isLamb && animal.fatherTag != null) 'Ota: ${animal.fatherTag}',
      if (animal.isLamb) "Tug'ilgan: ${_displayDate(animal.birthDate)}",
      if (animal.birthWeight != null) '${animal.birthWeight} kg',
      _animalStatus(animal),
    ].where((s) => s != null && s.isNotEmpty).join(' · ');
    return Opacity(
      opacity: animal.isGone ? 0.6 : 1,
      child: CheckboxListTile(
        dense: true,
        contentPadding: EdgeInsets.zero,
        controlAffinity: ListTileControlAffinity.leading,
        value: _selected.contains(animal.id),
        onChanged: animal.isGone
            ? null
            : (checked) => setState(() {
                  if (checked == true) {
                    _selected.add(animal.id);
                  } else {
                    _selected.remove(animal.id);
                  }
                }),
        title: Text(
            [animal.tagNumber, animal.name].where((s) => s.isNotEmpty).join(' · '),
            style: const TextStyle(fontWeight: FontWeight.bold)),
        subtitle: Text([
          details,
          if (animal.note != null && animal.note!.isNotEmpty) animal.note!,
          _animalCost(animal),
        ].join('\n')),
        secondary: animal.isDead
            ? TextButton(
                onPressed: _busy
                    ? null
                    : () => _run(() => ApiClient.instance
                        .undoLivestockDeath(_batchId, animal.id)),
                child: const Text('Qaytarish'))
            : null,
      ),
    );
  }

  Widget _buildMatingRow(LivestockMating mating) {
    final dateText = mating.status == 'born'
        ? "Tug'ilgan: ${_displayDate(mating.birthDate)}"
        : 'Taxminiy: ${_displayDate(mating.expectedBirthDate)}';
    final lambs = mating.lambs
        .map((l) => [
              l.tagNumber,
              '(${_sexLabels[l.sex]}${l.birthWeight != null ? ', ${l.birthWeight} kg' : ''})',
              if (l.diedAt != null) 'nobud',
            ].join(' '))
        .join(', ');
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('${mating.eweTag} ← ${mating.ramTag ?? "qo'chqor o'chirilgan"}',
              style: const TextStyle(fontWeight: FontWeight.bold)),
          Text(
              "${_matingStatusLabels[mating.status]} · Qo'yilgan: ${_displayDate(mating.matingDate)} · $dateText",
              style: Theme.of(context).textTheme.bodySmall),
          if (lambs.isNotEmpty)
            Text("Qo'zilar: $lambs",
                style: Theme.of(context).textTheme.bodySmall),
        ],
      ),
    );
  }

  Widget _buildSelectionBar() {
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(12, 8, 12, 8),
        child: Wrap(
          spacing: 8,
          runSpacing: 4,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Text('${_selected.length} ta tanlandi'),
            if (_isYaylov) ...[
              FilledButton.tonal(
                  onPressed: _busy ? null : _releaseToPasture,
                  child: const Text('Yaylovga')),
              OutlinedButton(
                  onPressed: _busy ? null : _returnFromPasture,
                  child: const Text('Qaytarish')),
            ],
            OutlinedButton(
                style: OutlinedButton.styleFrom(
                    foregroundColor: Theme.of(context).colorScheme.error),
                onPressed: _busy ? null : _markDeath,
                child: const Text('Nobud')),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final visible = _visibleAnimals;
    final selectable = visible.where((a) => !a.isGone).toList();
    final adults = visible.where((a) => !a.isLamb).toList();
    final lambs = visible.where((a) => a.isLamb).toList();
    final allSelected = selectable.isNotEmpty &&
        selectable.every((a) => _selected.contains(a.id));
    return Scaffold(
      appBar: AppBar(title: Text('${widget.batch.animalName} · Hayvonlar')),
      bottomNavigationBar: _selected.isEmpty ? null : _buildSelectionBar(),
      body: _loading
          ? const SkeletonList()
          : RefreshIndicator(
              onRefresh: _reload,
              child: ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  _buildStats(),
                  const SizedBox(height: 8),
                  TextField(
                    controller: _searchController,
                    onChanged: (_) => setState(() {}),
                    decoration: const InputDecoration(
                        labelText: 'Qidirish',
                        prefixIcon: Icon(Icons.search_rounded)),
                  ),
                  if (selectable.isNotEmpty)
                    CheckboxListTile(
                      dense: true,
                      contentPadding: EdgeInsets.zero,
                      controlAffinity: ListTileControlAffinity.leading,
                      title: const Text('Barchasini tanlash'),
                      value: allSelected,
                      onChanged: (checked) => setState(() {
                        final ids = selectable.map((a) => a.id);
                        if (checked == true) {
                          _selected.addAll(ids);
                        } else {
                          _selected.removeAll(ids);
                        }
                      }),
                    ),
                  if (_animals.isEmpty)
                    const Padding(
                      padding: EdgeInsets.symmetric(vertical: 16),
                      child: Text('Hali hayvon kirim qilinmagan'),
                    ),
                  ...adults.map(_buildAnimalRow),
                  if (lambs.isNotEmpty) ...[
                    const SizedBox(height: 12),
                    Text("Qo'zilar",
                        style: Theme.of(context)
                            .textTheme
                            .titleMedium
                            ?.copyWith(fontWeight: FontWeight.bold)),
                    ...lambs.map(_buildAnimalRow),
                  ],
                  if (_matings.isNotEmpty) ...[
                    const SizedBox(height: 16),
                    Text("Qochirish va tug'ishlar",
                        style: Theme.of(context)
                            .textTheme
                            .titleMedium
                            ?.copyWith(fontWeight: FontWeight.bold)),
                    ..._matings.map(_buildMatingRow),
                  ],
                ],
              ),
            ),
    );
  }
}

class _DateField extends StatelessWidget {
  final String label;
  final DateTime date;
  final VoidCallback onTap;

  const _DateField(
      {required this.label, required this.date, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      child: InputDecorator(
        decoration: InputDecoration(labelText: label),
        child: Text(DateFormat('dd.MM.yyyy').format(date)),
      ),
    );
  }
}

