import 'package:flutter/material.dart';

import '../api_client.dart';
import '../models/models.dart';

/// Add/edit form for a Mahsulot (product catalog) row - three optional
/// lookup parents (turi/brend/o'lchov birligi) plus a required, unique
/// artikul. Mirrors the web app's renderProductFormFields.
class ProductFormSheet extends StatefulWidget {
  final Product? existing;
  const ProductFormSheet({super.key, this.existing});

  @override
  State<ProductFormSheet> createState() => _ProductFormSheetState();
}

class _ProductFormSheetState extends State<ProductFormSheet> {
  final _formKey = GlobalKey<FormState>();
  final _nameController = TextEditingController();
  final _artikulController = TextEditingController();
  final _modelController = TextEditingController();
  final _specificationController = TextEditingController();

  int? _productTypeId;
  int? _brandId;
  int? _unitId;

  List<NamedItem> _productTypes = [];
  List<NamedItem> _brands = [];
  List<NamedItem> _units = [];
  bool _isPassive = false;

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
    _nameController.dispose();
    _artikulController.dispose();
    _modelController.dispose();
    _specificationController.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final results = await Future.wait([
        ApiClient.instance.getLookup('product-types'),
        ApiClient.instance.getLookup('brands'),
        ApiClient.instance.getLookup('units'),
      ]);
      _productTypes = results[0];
      _brands = results[1];
      _units = results[2];

      final existing = widget.existing;
      if (existing != null) {
        _nameController.text = existing.name;
        _artikulController.text = existing.artikul;
        _modelController.text = existing.model ?? '';
        _specificationController.text = existing.specification ?? '';
        _productTypeId = existing.productTypeId;
        _brandId = existing.brandId;
        _unitId = existing.unitId;
        _isPassive = existing.isPassive;
      }
    } catch (error) {
      _error = '$error';
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;

    setState(() {
      _saving = true;
      _error = null;
    });

    final payload = {
      'name': _nameController.text.trim(),
      'artikul': _artikulController.text.trim(),
      'productTypeId': _productTypeId,
      'brandId': _brandId,
      'unitId': _unitId,
      'model': _modelController.text.trim().isEmpty
          ? null
          : _modelController.text.trim(),
      'specification': _specificationController.text.trim().isEmpty
          ? null
          : _specificationController.text.trim(),
      'isPassive': _isPassive,
    };

    try {
      if (widget.existing != null) {
        await ApiClient.instance.updateProduct(widget.existing!.id, payload);
      } else {
        await ApiClient.instance.createProduct(payload);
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
                widget.existing != null
                    ? 'Mahsulot — tahrirlash'
                    : "Mahsulot qo'shish",
                style:
                    const TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
              ),
              const SizedBox(height: 16),
              TextFormField(
                controller: _nameController,
                decoration: const InputDecoration(
                    labelText: 'Nomi',
                    prefixIcon: Icon(Icons.inventory_2_outlined)),
                validator: (value) => (value == null || value.trim().isEmpty)
                    ? 'Nomi kiritilishi shart.'
                    : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _artikulController,
                decoration: const InputDecoration(
                    labelText: 'Artikul',
                    prefixIcon: Icon(Icons.qr_code_rounded)),
                validator: (value) => (value == null || value.trim().isEmpty)
                    ? 'Artikul kiritilishi shart.'
                    : null,
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<int>(
                initialValue: _productTypeId,
                isExpanded: true,
                decoration: const InputDecoration(
                    labelText: 'Mahsulot turi',
                    prefixIcon: Icon(Icons.category_rounded)),
                items: _productTypes
                    .map((t) =>
                        DropdownMenuItem(value: t.id, child: Text(t.name)))
                    .toList(),
                onChanged: (value) => setState(() => _productTypeId = value),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<int>(
                initialValue: _brandId,
                isExpanded: true,
                decoration: const InputDecoration(
                    labelText: 'Brend',
                    prefixIcon: Icon(Icons.local_offer_outlined)),
                items: _brands
                    .map((b) =>
                        DropdownMenuItem(value: b.id, child: Text(b.name)))
                    .toList(),
                onChanged: (value) => setState(() => _brandId = value),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<int>(
                initialValue: _unitId,
                isExpanded: true,
                decoration: const InputDecoration(
                    labelText: "O'lchov birligi",
                    prefixIcon: Icon(Icons.straighten_rounded)),
                items: _units
                    .map((u) =>
                        DropdownMenuItem(value: u.id, child: Text(u.name)))
                    .toList(),
                onChanged: (value) => setState(() => _unitId = value),
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _modelController,
                decoration: const InputDecoration(
                    labelText: 'Model (ixtiyoriy)',
                    prefixIcon: Icon(Icons.style_outlined)),
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _specificationController,
                decoration: const InputDecoration(
                    labelText: 'Xususiyat (ixtiyoriy)',
                    prefixIcon: Icon(Icons.notes_rounded)),
                maxLines: 2,
              ),
              const SizedBox(height: 8),
              CheckboxListTile(
                dense: true,
                contentPadding: EdgeInsets.zero,
                controlAffinity: ListTileControlAffinity.leading,
                title: const Text('Passiv'),
                subtitle: const Text(
                    "Yangi hujjatlarda tanlov ro'yxatida ko'rinmaydi"),
                value: _isPassive,
                onChanged: (checked) =>
                    setState(() => _isPassive = checked ?? false),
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
