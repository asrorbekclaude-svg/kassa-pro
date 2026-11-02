import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api_client.dart';
import '../format.dart';
import '../models/models.dart';

const _sexLabels = {'qoy': "Qo'y", 'qochqor': "Qo'chqor"};
const _matingStatusLabels = {
  'pregnant': "Bo'g'oz",
  'born': "Tug'di",
  'failed': 'Bekor qilingan',
};
const _defaultGestationDays = 150;

String _apiDate(DateTime date) => DateFormat('yyyy-MM-dd').format(date);

String _displayDate(String? value) =>
    value == null ? '' : value.split('-').reversed.join('.');

/// Partiya > Hayvonlar: per-animal numbering, pasture release, mating and
/// birth records. Every action writes straight to the server - mirrors the
/// web app's renderLivestockAnimalsPanel.
class LivestockAnimalsScreen extends StatefulWidget {
  final LivestockBatch batch;

  const LivestockAnimalsScreen({super.key, required this.batch});

  @override
  State<LivestockAnimalsScreen> createState() => _LivestockAnimalsScreenState();
}

class _LivestockAnimalsScreenState extends State<LivestockAnimalsScreen> {
  final _priceController = TextEditingController();
  final _searchController = TextEditingController();
  final Set<int> _selected = {};

  int? _pickedAnimalId;
  List<LivestockAnimalCard> _available = [];
  List<LivestockAnimal> _animals = [];
  List<LivestockMating> _matings = [];
  List<LivestockRam> _rams = [];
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
    _priceController.dispose();
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _reload() async {
    try {
      final results = await Future.wait([
        ApiClient.instance.getLivestockAnimals(_batchId),
        ApiClient.instance.getLivestockMatings(_batchId),
        ApiClient.instance.getLivestockRams(),
        ApiClient.instance.getAvailableLivestockAnimals(),
      ]);
      if (!mounted) return;
      setState(() {
        _animals = results[0] as List<LivestockAnimal>;
        _matings = results[1] as List<LivestockMating>;
        _rams = results[2] as List<LivestockRam>;
        _available = results[3] as List<LivestockAnimalCard>;
        if (!_available.any((a) => a.id == _pickedAnimalId)) {
          _pickedAnimalId = null;
        }
        final sellable =
            _animals.where((a) => !a.isSold).map((a) => a.id).toSet();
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
        .where((a) => a.tagNumber.toLowerCase().contains(query))
        .toList();
  }

  Future<void> _addTags() async {
    final animalId = _pickedAnimalId;
    final price = double.tryParse(_priceController.text.replaceAll(',', '.'));
    if (animalId == null || price == null || price <= 0) {
      _showMessage('Hayvon tanlang va narx yozing.');
      return;
    }
    await _run(() async {
      await ApiClient.instance.assignLivestockAnimal(_batchId, animalId, price);
      _priceController.clear();
    });
  }

  Future<void> _editPrice(LivestockAnimal animal) async {
    final controller = TextEditingController(
        text: animal.purchaseCost > 0 ? animal.purchaseCost.toString() : '');
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text('${animal.tagNumber} narxi'),
        content: TextField(
          controller: controller,
          autofocus: true,
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          decoration: InputDecoration(
              labelText: 'Narxi (${widget.batch.currencyName})'),
        ),
        actions: _dialogActions(context),
      ),
    );
    final price = double.tryParse(controller.text.replaceAll(',', '.'));
    controller.dispose();
    if (confirmed != true || price == null) return;
    await _run(() => ApiClient.instance
        .setLivestockAnimalPrice(_batchId, animal.id, price));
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

  Future<void> _mate() async {
    if (_rams.isEmpty) {
      _showMessage("Avval qo'chqor raqamini qo'shing.");
      return;
    }
    int? ramId;
    var matingDate = DateTime.now();
    var expected =
        matingDate.add(const Duration(days: _defaultGestationDays));
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => StatefulBuilder(
        builder: (context, setDialogState) => AlertDialog(
          title: Text("${_selected.length} ta qo'yni qo'chqorga qo'yish"),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              DropdownButtonFormField<int>(
                initialValue: ramId,
                isExpanded: true,
                decoration: const InputDecoration(labelText: "Qo'chqor"),
                items: _rams
                    .map((r) => DropdownMenuItem(
                        value: r.id,
                        child: Text('${r.tagNumber} (${r.animalName})',
                            overflow: TextOverflow.ellipsis)))
                    .toList(),
                onChanged: (value) => setDialogState(() => ramId = value),
              ),
              _DateField(
                label: "Qo'yilgan sana",
                date: matingDate,
                onTap: () async {
                  final picked = await _pickDate(matingDate);
                  if (picked == null) return;
                  setDialogState(() {
                    matingDate = picked;
                    expected =
                        picked.add(const Duration(days: _defaultGestationDays));
                  });
                },
              ),
              _DateField(
                label: "Taxminiy tug'ish",
                date: expected,
                onTap: () async {
                  final picked = await _pickDate(expected);
                  if (picked != null) setDialogState(() => expected = picked);
                },
              ),
            ],
          ),
          actions: _dialogActions(context),
        ),
      ),
    );
    if (confirmed != true) return;
    await _run(() => ApiClient.instance.createLivestockMatings(_batchId, {
          'eweIds': _selected.toList(),
          'ramId': ramId,
          'matingDate': _apiDate(matingDate),
          'expectedBirthDate': _apiDate(expected),
        }));
  }

  Future<void> _recordBirth(LivestockMating mating) async {
    final maleController = TextEditingController();
    final femaleController = TextEditingController();
    var date = DateTime.now();
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => StatefulBuilder(
        builder: (context, setDialogState) => AlertDialog(
          title: Text("${mating.eweTag} tug'di"),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              _DateField(
                label: "Tug'ilgan sana",
                date: date,
                onTap: () async {
                  final picked = await _pickDate(date);
                  if (picked != null) setDialogState(() => date = picked);
                },
              ),
              TextField(
                  controller: maleController,
                  decoration: const InputDecoration(
                      labelText: "Erkak qo'zilar raqami")),
              TextField(
                  controller: femaleController,
                  decoration: const InputDecoration(
                      labelText: "Urg'ochi qo'zilar raqami")),
            ],
          ),
          actions: _dialogActions(context),
        ),
      ),
    );
    if (confirmed == true) {
      await _run(() => ApiClient.instance.recordLivestockBirth(mating.id, {
            'birthDate': _apiDate(date),
            'maleTagsText': maleController.text,
            'femaleTagsText': femaleController.text,
          }));
    }
    maleController.dispose();
    femaleController.dispose();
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
    return parts.join(' · ');
  }

  Widget _buildStats() {
    final unsold = _animals.where((a) => !a.isSold).toList();
    final text = [
      'Raqamlangan: ${unsold.length} / ${widget.batch.remainingHeadCount}',
      'Yaylovda: ${unsold.where((a) => a.onPasture).length}',
      "Bo'g'oz: ${unsold.where((a) => a.isPregnant).length}",
      'Sotilgan: ${_animals.length - unsold.length}',
    ].join(' · ');
    final priced = _animals.where((a) => a.purchaseCost > 0).length;
    final headCount = widget.batch.headCount;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(text, style: Theme.of(context).textTheme.bodySmall),
        if (priced != headCount)
          Padding(
            padding: const EdgeInsets.only(top: 4),
            child: Text(
                "Diqqat: $headCount boshdan $priced tasi raqamlanib narxlangan. Hammasi narxlanmaguncha tannarx partiya bo'yicha hisoblanadi.",
                style: const TextStyle(color: Colors.orange, fontSize: 12)),
          ),
      ],
    );
  }

  Widget _buildAddRow() {
    return Column(
      children: [
        DropdownButtonFormField<int>(
          key: ValueKey(_available.length),
          initialValue: _pickedAnimalId,
          isExpanded: true,
          decoration: const InputDecoration(labelText: 'Hayvon'),
          hint: Text(_available.isEmpty
              ? "Bo'sh hayvon yo'q: Ma'lumotlar > Chorvachilik"
              : 'Tanlang'),
          items: _available
              .map((a) => DropdownMenuItem(
                  value: a.id,
                  child: Text(
                      [a.tagNumber, a.name, _sexLabels[a.sex] ?? '', a.breed ?? '']
                          .where((s) => s.isNotEmpty)
                          .join(' · '),
                      overflow: TextOverflow.ellipsis)))
              .toList(),
          onChanged: (value) => setState(() => _pickedAnimalId = value),
        ),
        const SizedBox(height: 8),
        Row(
          children: [
            Expanded(
              child: TextField(
                controller: _priceController,
                keyboardType:
                    const TextInputType.numberWithOptions(decimal: true),
                decoration: InputDecoration(
                    labelText: 'Narxi (${widget.batch.currencyName})'),
              ),
            ),
            IconButton(
              onPressed: _busy ? null : _addTags,
              icon: const Icon(Icons.add_circle_rounded),
              tooltip: "Partiyaga qo'shish",
            ),
          ],
        ),
      ],
    );
  }

  Widget _buildAnimalRow(LivestockAnimal animal) {
    return CheckboxListTile(
      dense: true,
      contentPadding: EdgeInsets.zero,
      controlAffinity: ListTileControlAffinity.leading,
      value: _selected.contains(animal.id),
      onChanged: animal.isSold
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
      subtitle: Text(
          '${[_sexLabels[animal.sex], animal.breed, animal.color, _animalStatus(animal)].where((s) => s != null && s.isNotEmpty).join(' · ')}\n${_animalCost(animal)}'),
      secondary: animal.isSold
          ? null
          : Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                IconButton(
                  icon: const Icon(Icons.edit_outlined, size: 20),
                  tooltip: 'Narxi',
                  onPressed: _busy ? null : () => _editPrice(animal),
                ),
                IconButton(
                  icon: const Icon(Icons.remove_circle_outline_rounded, size: 20),
                  tooltip: 'Partiyadan olish',
                  onPressed: _busy
                      ? null
                      : () => _run(() => ApiClient.instance
                          .deleteLivestockAnimal(_batchId, animal.id)),
                ),
              ],
            ),
    );
  }

  Widget _buildMatingRow(LivestockMating mating) {
    final dateText = mating.status == 'born'
        ? "Tug'ilgan: ${_displayDate(mating.birthDate)}"
        : 'Taxminiy: ${_displayDate(mating.expectedBirthDate)}';
    final lambs = mating.lambs
        .map((l) => '${l.tagNumber} (${_sexLabels[l.sex]})')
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
          Wrap(
            spacing: 4,
            children: [
              if (mating.status == 'pregnant') ...[
                TextButton(
                    onPressed: _busy ? null : () => _recordBirth(mating),
                    child: const Text("Tug'di")),
                TextButton(
                    onPressed: _busy
                        ? null
                        : () => _run(() =>
                            ApiClient.instance.failLivestockMating(mating.id)),
                    child: const Text('Bekor qilish')),
              ],
              TextButton(
                  onPressed: _busy
                      ? null
                      : () => _run(() =>
                          ApiClient.instance.deleteLivestockMating(mating.id)),
                  child: const Text("O'chirish")),
            ],
          ),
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
            FilledButton(
                onPressed: _busy ? null : _mate,
                child: const Text("Qo'chqorga")),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final visible = _visibleAnimals;
    final selectable = visible.where((a) => !a.isSold).toList();
    final allSelected = selectable.isNotEmpty &&
        selectable.every((a) => _selected.contains(a.id));
    return Scaffold(
      appBar: AppBar(title: Text('${widget.batch.animalName} · Hayvonlar')),
      bottomNavigationBar: _selected.isEmpty ? null : _buildSelectionBar(),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: _reload,
              child: ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  _buildStats(),
                  const SizedBox(height: 8),
                  _buildAddRow(),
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
                      child: Text('Hali hayvon tanlanmagan'),
                    ),
                  ...visible.map(_buildAnimalRow),
                  if (_matings.isNotEmpty) ...[
                    const SizedBox(height: 16),
                    Text("Qo'chqorga qo'yilganlar",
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
