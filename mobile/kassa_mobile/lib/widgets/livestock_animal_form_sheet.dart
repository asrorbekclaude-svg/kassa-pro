import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api_client.dart';
import '../models/models.dart';
import 'livestock_parent_picker.dart';

/// Add/edit form for Ma'lumotlar > Chorvachilik > Hayvonlar. The price is not
/// here - it is written when the animal is picked inside a Partiya.
/// Onasi/Otasi - shajara uchun (Tug'ish hujjatisiz kiritilgan hayvonga);
/// tug'ilgan qo'zida ular Tug'ish hujjatidan, forma faqat ko'rsatadi.
class LivestockAnimalFormSheet extends StatefulWidget {
  final LivestockAnimalCard? existing;

  const LivestockAnimalFormSheet({super.key, this.existing});

  @override
  State<LivestockAnimalFormSheet> createState() =>
      _LivestockAnimalFormSheetState();
}

class _LivestockAnimalFormSheetState extends State<LivestockAnimalFormSheet> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _tagController;
  late final TextEditingController _nameController;
  late final TextEditingController _breedController;
  late final TextEditingController _colorController;
  late String _sex;
  late DateTime _arrivalDate;
  bool _saving = false;
  String? _error;

  /// Ona/ota tanlovi uchun kompaniyaning hayvonlari. Yuklanmasa (null)
  /// ona/ota umuman yuborilmaydi - server mavjudini o'zgartirmaydi.
  List<LivestockPedigreeNode>? _animals;
  int? _motherId;
  int? _fatherId;

  bool get _isBorn => widget.existing?.isBorn ?? false;

  @override
  void initState() {
    super.initState();
    final existing = widget.existing;
    _motherId = existing?.motherId;
    _fatherId = existing?.fatherId;
    ApiClient.instance.getLivestockPedigree().then((rows) {
      if (mounted) setState(() => _animals = rows);
    }).catchError((_) {});
    _tagController = TextEditingController(text: existing?.tagNumber ?? '');
    // Maxsus raqamni dastur beradi, foydalanuvchi xohlasa o'zgartiradi.
    if (existing == null) {
      ApiClient.instance.getNextLivestockAnimalTag().then((tag) {
        if (mounted && _tagController.text.isEmpty) _tagController.text = tag;
      }).catchError((_) {});
    }
    _nameController = TextEditingController(text: existing?.name ?? '');
    _breedController = TextEditingController(text: existing?.breed ?? '');
    _colorController = TextEditingController(text: existing?.color ?? '');
    _sex = existing?.sex ?? 'qoy';
    final arrival = existing?.arrivalDate;
    _arrivalDate = arrival == null ? DateTime.now() : DateTime.parse(arrival);
  }

  @override
  void dispose() {
    _tagController.dispose();
    _nameController.dispose();
    _breedController.dispose();
    _colorController.dispose();
    super.dispose();
  }

  Future<void> _pickDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _arrivalDate,
      firstDate: DateTime(2020),
      lastDate: DateTime(2100),
    );
    if (picked != null) setState(() => _arrivalDate = picked);
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await ApiClient.instance.saveLivestockAnimalCard(widget.existing?.id, {
        'tagNumber': _tagController.text.trim(),
        'name': _nameController.text.trim(),
        'sex': _sex,
        'breed': _breedController.text.trim(),
        'color': _colorController.text.trim(),
        'arrivalDate': DateFormat('yyyy-MM-dd').format(_arrivalDate),
        if (_animals != null && !_isBorn) 'motherId': _motherId,
        if (_animals != null && !_isBorn) 'fatherId': _fatherId,
      });
      if (mounted) Navigator.of(context).pop(true);
    } on ApiException catch (error) {
      setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  List<Widget> _buildParentFields() {
    final animals = _animals;
    if (_isBorn) {
      String tagOf(int? id) {
        if (id == null) return "noma'lum";
        for (final row in animals ?? const <LivestockPedigreeNode>[]) {
          if (row.id == id) return row.label;
        }
        return '…';
      }

      return [
        InputDecorator(
          decoration: const InputDecoration(
              labelText: "Onasi / otasi (Tug'ish hujjatidan)"),
          child: Text(
              'Onasi: ${tagOf(_motherId)}\nOtasi: ${tagOf(_fatherId)}'),
        ),
      ];
    }
    if (animals == null) {
      return [
        const InputDecorator(
          decoration: InputDecoration(labelText: 'Onasi / otasi'),
          child: LinearProgressIndicator(),
        ),
      ];
    }
    final id = widget.existing?.id;
    return [
      LivestockParentPickerField(
        label: 'Onasi',
        candidates: livestockParentCandidates(animals, id, 'qoy'),
        value: _motherId,
        onChanged: (value) => setState(() => _motherId = value),
      ),
      const SizedBox(height: 12),
      LivestockParentPickerField(
        label: 'Otasi',
        candidates: livestockParentCandidates(animals, id, 'qochqor'),
        value: _fatherId,
        onChanged: (value) => setState(() => _fatherId = value),
      ),
    ];
  }

  @override
  Widget build(BuildContext context) {
    String? required(String? value) =>
        (value ?? '').trim().isEmpty ? 'Kiritilishi shart.' : null;

    return Padding(
      padding: EdgeInsets.only(
        left: 20,
        right: 20,
        top: 20,
        bottom: MediaQuery.of(context).viewInsets.bottom + 20,
      ),
      child: Form(
        key: _formKey,
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(widget.existing == null ? "Hayvon qo'shish" : 'Hayvon',
                  style: const TextStyle(
                      fontSize: 18, fontWeight: FontWeight.bold)),
              const SizedBox(height: 16),
              TextFormField(
                controller: _tagController,
                decoration: const InputDecoration(labelText: 'Maxsus raqami'),
                validator: required,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _nameController,
                decoration: const InputDecoration(labelText: 'Nomi'),
                validator: required,
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: _sex,
                decoration: const InputDecoration(labelText: 'Turi'),
                items: const [
                  DropdownMenuItem(value: 'qoy', child: Text("Qo'y")),
                  DropdownMenuItem(value: 'qochqor', child: Text("Qo'chqor")),
                ],
                onChanged: (value) => setState(() => _sex = value ?? 'qoy'),
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _breedController,
                decoration: const InputDecoration(labelText: 'Zoti'),
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _colorController,
                decoration: const InputDecoration(labelText: 'Rangi'),
              ),
              const SizedBox(height: 12),
              InkWell(
                onTap: _pickDate,
                child: InputDecorator(
                  decoration:
                      const InputDecoration(labelText: 'Qachon kelgani'),
                  child: Text(DateFormat('dd.MM.yyyy').format(_arrivalDate)),
                ),
              ),
              const SizedBox(height: 12),
              ..._buildParentFields(),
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
