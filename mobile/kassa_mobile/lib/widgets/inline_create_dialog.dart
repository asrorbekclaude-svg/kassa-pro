import 'package:flutter/material.dart';

import '../api_client.dart';
import '../models/models.dart';

/// Sentinel dropdown value used to represent "+ Yangi qo'shish" as the last
/// item in a DropdownButtonFormField<int>'s items list.
const int inlineCreateSentinel = -1;

class _ParentFieldConfig {
  final String dbKey; // e.g. 'regionId', 'parentId'
  final String label;
  final String source; // lookup route, e.g. 'regions'
  final bool required;

  const _ParentFieldConfig(
      {required this.dbKey,
      required this.label,
      required this.source,
      this.required = false});
}

class _ExtraFieldConfig {
  final String dbKey;
  final String label;
  final bool numeric;

  const _ExtraFieldConfig(
      {required this.dbKey, required this.label, this.numeric = false});
}

class _ResourceConfig {
  final String label;
  // ignore: unused_field
  final bool nameAuto;
  final List<_ParentFieldConfig> parents;
  final List<_ExtraFieldConfig> extras;

  const _ResourceConfig({
    required this.label,
    // ignore: unused_element_parameter
    this.nameAuto = false,
    this.parents = const [],
    this.extras = const [],
  });
}

const Map<String, _ResourceConfig> _resourceConfig = {
  'suppliers': _ResourceConfig(label: 'Yuk beruvchi', parents: [
    _ParentFieldConfig(dbKey: 'regionId', label: 'Hudud', source: 'regions'),
  ]),
  'customers': _ResourceConfig(label: 'Mijoz', parents: [
    _ParentFieldConfig(dbKey: 'regionId', label: 'Hudud', source: 'regions'),
  ]),
  'individuals': _ResourceConfig(label: 'Jismoniy shaxs', parents: [
    _ParentFieldConfig(dbKey: 'regionId', label: 'Hudud', source: 'regions'),
  ]),
  'expense-types': _ResourceConfig(label: 'Xarajat turi'),
  'expense-names': _ResourceConfig(label: 'Xarajat nomi', parents: [
    _ParentFieldConfig(
        dbKey: 'parentId',
        label: 'Xarajat turi',
        source: 'expense-types',
        required: true),
  ]),
  'investors': _ResourceConfig(label: 'Investor', parents: [
    _ParentFieldConfig(dbKey: 'parentId', label: 'Hudud', source: 'regions'),
  ], extras: [
    _ExtraFieldConfig(
        dbKey: 'sharePercent', label: 'Ulush foizi', numeric: true),
  ]),
  'products': _ResourceConfig(label: 'Mahsulotlar'),
  'fixed-assets': _ResourceConfig(label: 'Asosiy vosita', parents: [
    _ParentFieldConfig(
        dbKey: 'parentId', label: 'Turi', source: 'fixed-asset-types'),
  ]),
};

/// Shows a small modal dialog for inline-creating a new row in [resourceKey]
/// (must be a key in [_resourceConfig]). Returns the created [NamedItem], or
/// null if cancelled. [prefillParent] optionally locks a parent field's
/// value (e.g. Xarajat nomi's Xarajat turi, prefilled from the sibling
/// dropdown's current selection) - keyed by the parent's dbKey.
Future<NamedItem?> showInlineCreateDialog(
  BuildContext context,
  String resourceKey, {
  Map<String, int?> prefillParent = const {},
}) {
  final config = _resourceConfig[resourceKey];
  if (config == null) return Future.value(null);
  return showDialog<NamedItem>(
    context: context,
    builder: (_) => _InlineCreateDialog(
      resourceKey: resourceKey,
      config: config,
      prefillParent: prefillParent,
    ),
  );
}

class _InlineCreateDialog extends StatefulWidget {
  final String resourceKey;
  final _ResourceConfig config;
  final Map<String, int?> prefillParent;

  const _InlineCreateDialog(
      {required this.resourceKey,
      required this.config,
      required this.prefillParent});

  @override
  State<_InlineCreateDialog> createState() => _InlineCreateDialogState();
}

class _InlineCreateDialogState extends State<_InlineCreateDialog> {
  final _formKey = GlobalKey<FormState>();
  final _nameController = TextEditingController();
  final Map<String, TextEditingController> _extraControllers = {};
  final Map<String, int?> _parentValues = {};
  final Map<String, List<NamedItem>> _parentOptions = {};

  bool _loading = true;
  bool _saving = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    for (final e in widget.config.extras) {
      _extraControllers[e.dbKey] = TextEditingController();
    }
    for (final p in widget.config.parents) {
      _parentValues[p.dbKey] = widget.prefillParent[p.dbKey];
    }
    _load();
  }

  @override
  void dispose() {
    _nameController.dispose();
    for (final c in _extraControllers.values) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _load() async {
    try {
      for (final p in widget.config.parents) {
        _parentOptions[p.dbKey] = await ApiClient.instance.getLookup(p.source);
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
    final payload = <String, dynamic>{
      if (!widget.config.nameAuto) 'name': _nameController.text.trim(),
    };
    for (final p in widget.config.parents) {
      payload[p.dbKey] = _parentValues[p.dbKey];
    }
    for (final e in widget.config.extras) {
      final text = _extraControllers[e.dbKey]!.text.trim();
      payload[e.dbKey] = e.numeric ? double.tryParse(text) : text;
    }
    try {
      final created =
          await ApiClient.instance.createLookupRaw(widget.resourceKey, payload);
      if (mounted) Navigator.of(context).pop(created);
    } on ApiException catch (error) {
      setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: Text("${widget.config.label} qo'shish"),
      content: _loading
          ? const SizedBox(
              height: 80, child: Center(child: CircularProgressIndicator()))
          : Form(
              key: _formKey,
              autovalidateMode: AutovalidateMode.onUserInteraction,
              child: SingleChildScrollView(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    if (!widget.config.nameAuto)
                      TextFormField(
                        controller: _nameController,
                        decoration: const InputDecoration(labelText: 'Nomi'),
                        validator: (value) =>
                            (value == null || value.trim().isEmpty)
                                ? 'Nomi kiritilishi shart.'
                                : null,
                      ),
                    for (final p in widget.config.parents) ...[
                      const SizedBox(height: 12),
                      DropdownButtonFormField<int>(
                        initialValue: _parentValues[p.dbKey],
                        isExpanded: true,
                        decoration: InputDecoration(labelText: p.label),
                        items: (_parentOptions[p.dbKey] ?? [])
                            .map((o) => DropdownMenuItem(
                                value: o.id, child: Text(o.name)))
                            .toList(),
                        onChanged: (value) =>
                            setState(() => _parentValues[p.dbKey] = value),
                        validator: (value) => (p.required && value == null)
                            ? '${p.label} tanlanishi shart.'
                            : null,
                      ),
                    ],
                    for (final e in widget.config.extras) ...[
                      const SizedBox(height: 12),
                      TextFormField(
                        controller: _extraControllers[e.dbKey],
                        decoration: InputDecoration(labelText: e.label),
                        keyboardType: e.numeric
                            ? const TextInputType.numberWithOptions(
                                decimal: true)
                            : TextInputType.text,
                        validator: (value) =>
                            (value == null || value.trim().isEmpty)
                                ? '${e.label} kiritilishi shart.'
                                : null,
                      ),
                    ],
                    if (_error != null) ...[
                      const SizedBox(height: 12),
                      Text(_error!,
                          style: const TextStyle(
                              color: Colors.red, fontWeight: FontWeight.w600)),
                    ],
                  ],
                ),
              ),
            ),
      actions: [
        TextButton(
          onPressed: () => Navigator.of(context).pop(),
          child: const Text('Bekor qilish'),
        ),
        FilledButton(
          onPressed: (_loading || _saving) ? null : _save,
          child: _saving
              ? const SizedBox(
                  width: 18,
                  height: 18,
                  child: CircularProgressIndicator(strokeWidth: 2))
              : const Text('Saqlash'),
        ),
      ],
    );
  }
}
