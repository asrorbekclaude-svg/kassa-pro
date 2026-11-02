import 'package:flutter/material.dart';

import '../api_client.dart';
import '../models/models.dart';

/// Add/edit form for a plain "name (+ optional single parent)" lookup row -
/// covers 11 of the 13 Ma'lumotlar tabs (Kassa and Foydalanuvchilar have
/// their own dedicated forms). Mirrors the web app's renderLookupFormFields.
class LookupFormSheet extends StatefulWidget {
  final String route;
  final String label;
  final NamedItem? existing;

  /// When set, this resource belongs to a hierarchy and a parent is picked
  /// from [parentRoute] (e.g. Filial -> Kompaniya). Required unless
  /// [parentRequired] is set to false (e.g. Kompaniya -> Asosiy valyuta).
  final String? parentRoute;
  final String? parentLabel;
  final bool parentRequired;

  /// Optional secondary FK dropdown (currently only "Yo'nalish" /
  /// direction_id, present on branches/expense-types/suppliers/customers
  /// alongside the primary parent). Always optional, sent as `directionId`.
  final String? secondParentRoute;
  final String? secondParentLabel;

  /// When true, shows warehouses' required "Ombor turi" select
  /// ('tovar' | 'partiya'), sent as `warehouseType`.
  final bool hasWarehouseType;

  /// When true, an extra "Ulush foizi (%)" numeric field is shown and sent
  /// as `sharePercent` - used only by the Investor resource.
  final bool hasSharePercent;

  /// When true, shows the "Tg Account" linker (suppliers/customers/
  /// individuals/investors only) - a checkbox-style list of currently
  /// linked bot accounts (each with its own Aktiv toggle) plus a picker to
  /// link more, sent as `tgAccounts: [{id, isActive}, ...]`. Mirrors the web
  /// app's tg-accounts-linker extra field.
  final bool hasTgAccountsLinker;

  /// When true, shows the "Passiv" checkbox - marking a row passive keeps it
  /// visible in this list/on old documents, but hides it from every NEW
  /// document's selection dropdown (see [passiveOptions] in models.dart).
  /// Mirrors the web app's RESOURCE_CONFIG `passive: true` flag.
  final bool hasPassive;

  const LookupFormSheet({
    super.key,
    required this.route,
    required this.label,
    this.existing,
    this.parentRoute,
    this.parentLabel,
    this.parentRequired = true,
    this.secondParentRoute,
    this.secondParentLabel,
    this.hasWarehouseType = false,
    this.hasSharePercent = false,
    this.hasTgAccountsLinker = false,
    this.hasPassive = false,
  });

  @override
  State<LookupFormSheet> createState() => _LookupFormSheetState();
}

String formatSharePercent(double value) {
  return value == value.roundToDouble()
      ? value.toStringAsFixed(0)
      : value.toString();
}

class _LookupFormSheetState extends State<LookupFormSheet> {
  final _formKey = GlobalKey<FormState>();
  final _nameController = TextEditingController();
  final _sharePercentController = TextEditingController();
  int? _parentId;
  List<NamedItem> _parentOptions = [];
  int? _secondParentId;
  List<NamedItem> _secondParentOptions = [];
  String? _warehouseType;

  List<TgAccount> _allTgAccounts = [];
  final List<int> _linkedTgAccountIds = [];
  final Map<int, bool> _tgAccountActiveById = {};
  int? _tgAccountPickerValue;
  bool _isPassive = false;

  static const _warehouseTypeOptions = [
    {'value': 'tovar', 'label': 'Tovar ombori'},
    {'value': 'partiya', 'label': 'Partiya ombori'},
  ];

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
    _sharePercentController.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      if (widget.parentRoute != null) {
        _parentOptions =
            await ApiClient.instance.getLookup(widget.parentRoute!);
      }
      if (widget.secondParentRoute != null) {
        _secondParentOptions =
            await ApiClient.instance.getLookup(widget.secondParentRoute!);
      }
      if (widget.hasTgAccountsLinker) {
        _allTgAccounts = await ApiClient.instance.getTgAccounts();
      }
      final existing = widget.existing;
      if (existing != null) {
        _nameController.text = existing.name;
        _parentId = existing.parentId;
        if (widget.hasSharePercent && existing.sharePercent != null) {
          _sharePercentController.text =
              formatSharePercent(existing.sharePercent!);
        }
        if (widget.secondParentRoute != null) {
          _secondParentId = existing.directionId;
        }
        if (widget.hasWarehouseType) {
          _warehouseType = existing.warehouseType;
        }
        if (widget.hasTgAccountsLinker) {
          for (final ta in existing.tgAccounts) {
            _linkedTgAccountIds.add(ta.id);
            _tgAccountActiveById[ta.id] = ta.isActive;
          }
        }
        if (widget.hasPassive) {
          _isPassive = existing.isPassive;
        }
      }
    } catch (error) {
      _error = '$error';
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    final name = _nameController.text.trim();

    setState(() {
      _saving = true;
      _error = null;
    });

    final hasExtras = widget.hasSharePercent ||
        widget.secondParentRoute != null ||
        widget.hasWarehouseType ||
        widget.hasTgAccountsLinker ||
        widget.hasPassive;

    try {
      if (hasExtras) {
        final payload = <String, dynamic>{
          'name': name,
          'parentId': _parentId,
        };
        if (widget.hasSharePercent) {
          payload['sharePercent'] =
              double.tryParse(_sharePercentController.text.trim());
        }
        if (widget.secondParentRoute != null) {
          payload['directionId'] = _secondParentId;
        }
        if (widget.hasWarehouseType) {
          payload['warehouseType'] = _warehouseType;
        }
        if (widget.hasTgAccountsLinker) {
          payload['tgAccounts'] = _linkedTgAccountIds
              .map((id) => {
                    'id': id,
                    'isActive': _tgAccountActiveById[id] ?? true,
                  })
              .toList();
        }
        if (widget.hasPassive) {
          payload['isPassive'] = _isPassive;
        }
        if (widget.existing != null) {
          await ApiClient.instance
              .updateLookupRaw(widget.route, widget.existing!.id, payload);
        } else {
          await ApiClient.instance.createLookupRaw(widget.route, payload);
        }
      } else if (widget.existing != null) {
        await ApiClient.instance.updateLookup(widget.route, widget.existing!.id,
            name: name, parentId: _parentId);
      } else {
        await ApiClient.instance
            .createLookup(widget.route, name: name, parentId: _parentId);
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
                    ? '${widget.label} — tahrirlash'
                    : "${widget.label} qo'shish",
                style:
                    const TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
              ),
              const SizedBox(height: 16),
              TextFormField(
                controller: _nameController,
                decoration: const InputDecoration(
                    labelText: 'Nomi',
                    prefixIcon: Icon(Icons.label_outline_rounded)),
                validator: (value) => (value == null || value.trim().isEmpty)
                    ? 'Nomi kiritilishi shart.'
                    : null,
              ),
              if (widget.parentRoute != null) ...[
                const SizedBox(height: 12),
                DropdownButtonFormField<int>(
                  initialValue: _parentId,
                  // Without isExpanded a long option name (e.g. a Hudud with
                  // a full multi-word name) overflows the field's right edge
                  // instead of ellipsizing.
                  isExpanded: true,
                  decoration: InputDecoration(
                      labelText: widget.parentRequired
                          ? widget.parentLabel
                          : '${widget.parentLabel} (ixtiyoriy)',
                      prefixIcon: const Icon(Icons.account_tree_outlined)),
                  items: _parentOptions
                      .map((p) =>
                          DropdownMenuItem(value: p.id, child: Text(p.name)))
                      .toList(),
                  onChanged: (value) => setState(() => _parentId = value),
                  validator: widget.parentRequired
                      ? (value) => value == null
                          ? '${widget.parentLabel} tanlanishi shart.'
                          : null
                      : null,
                ),
              ],
              if (widget.secondParentRoute != null) ...[
                const SizedBox(height: 12),
                DropdownButtonFormField<int>(
                  initialValue: _secondParentId,
                  isExpanded: true,
                  decoration: InputDecoration(
                      labelText: '${widget.secondParentLabel} (ixtiyoriy)',
                      prefixIcon: const Icon(Icons.alt_route_rounded)),
                  items: _secondParentOptions
                      .map((p) =>
                          DropdownMenuItem(value: p.id, child: Text(p.name)))
                      .toList(),
                  onChanged: (value) => setState(() => _secondParentId = value),
                ),
              ],
              if (widget.hasWarehouseType) ...[
                const SizedBox(height: 12),
                DropdownButtonFormField<String>(
                  initialValue: _warehouseType,
                  isExpanded: true,
                  decoration: const InputDecoration(
                      labelText: 'Ombor turi',
                      prefixIcon: Icon(Icons.category_outlined)),
                  items: _warehouseTypeOptions
                      .map((o) => DropdownMenuItem(
                          value: o['value'], child: Text(o['label']!)))
                      .toList(),
                  onChanged: (value) => setState(() => _warehouseType = value),
                  validator: (value) =>
                      value == null ? 'Ombor turi tanlanishi shart.' : null,
                ),
              ],
              if (widget.hasSharePercent) ...[
                const SizedBox(height: 12),
                TextFormField(
                  controller: _sharePercentController,
                  keyboardType:
                      const TextInputType.numberWithOptions(decimal: true),
                  decoration: const InputDecoration(
                      labelText: 'Ulush foizi (%)',
                      prefixIcon: Icon(Icons.percent_rounded)),
                  validator: (value) =>
                      (value == null || double.tryParse(value.trim()) == null)
                          ? 'Ulush foizi kiritilishi shart.'
                          : null,
                ),
              ],
              if (widget.hasTgAccountsLinker) ...[
                const SizedBox(height: 16),
                _buildTgAccountsLinker(),
              ],
              if (widget.hasPassive) ...[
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
              ],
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

  TgAccount? _fullTgAccount(int id) {
    for (final ta in _allTgAccounts) {
      if (ta.id == id) return ta;
    }
    return null;
  }

  String _tgAccountPickerLabel(TgAccount ta) =>
      'Chat ID: ${ta.telegramChatId} · Tel: ${ta.phoneNumber}';

  /// "Tg Account" linker - a list of currently linked bot accounts (each
  /// with its own Aktiv toggle + remove button) plus a dropdown+button to
  /// link one more from the unlinked accounts. Mirrors the web app's
  /// tg-accounts-linker field.
  Widget _buildTgAccountsLinker() {
    final available = _allTgAccounts
        .where((ta) => !_linkedTgAccountIds.contains(ta.id))
        .toList();
    if (_tgAccountPickerValue != null &&
        !available.any((ta) => ta.id == _tgAccountPickerValue)) {
      _tgAccountPickerValue = null;
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text('Tg Account',
            style: TextStyle(fontWeight: FontWeight.w600, fontSize: 13)),
        const SizedBox(height: 8),
        if (_linkedTgAccountIds.isEmpty && _allTgAccounts.isEmpty)
          const Padding(
            padding: EdgeInsets.only(bottom: 8),
            child: Text("Hali botdan ro'yxatdan o'tgan hech kim yo'q.",
                style: TextStyle(fontSize: 12.5)),
          ),
        for (final id in _linkedTgAccountIds)
          Padding(
            padding: const EdgeInsets.only(bottom: 6),
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    _fullTgAccount(id)?.displayLabel ?? 'Tg Account #$id',
                    style: const TextStyle(fontSize: 13.5),
                  ),
                ),
                Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Text('Aktiv', style: TextStyle(fontSize: 12)),
                    Switch(
                      value: _tgAccountActiveById[id] ?? true,
                      onChanged: (value) =>
                          setState(() => _tgAccountActiveById[id] = value),
                    ),
                  ],
                ),
                IconButton(
                  icon: const Icon(Icons.close_rounded, size: 18),
                  onPressed: () => setState(() {
                    _linkedTgAccountIds.remove(id);
                    _tgAccountActiveById.remove(id);
                  }),
                ),
              ],
            ),
          ),
        if (available.isNotEmpty)
          Row(
            children: [
              Expanded(
                child: DropdownButtonFormField<int>(
                  initialValue: _tgAccountPickerValue,
                  isExpanded: true,
                  decoration: const InputDecoration(labelText: 'Tanlang...'),
                  items: available
                      .map((ta) => DropdownMenuItem(
                          value: ta.id, child: Text(_tgAccountPickerLabel(ta))))
                      .toList(),
                  onChanged: (value) =>
                      setState(() => _tgAccountPickerValue = value),
                ),
              ),
              const SizedBox(width: 8),
              TextButton(
                onPressed: _tgAccountPickerValue == null
                    ? null
                    : () => setState(() {
                          _linkedTgAccountIds.add(_tgAccountPickerValue!);
                          _tgAccountActiveById[_tgAccountPickerValue!] = true;
                          _tgAccountPickerValue = null;
                        }),
                child: const Text("+ Qo'shish"),
              ),
            ],
          ),
      ],
    );
  }
}
