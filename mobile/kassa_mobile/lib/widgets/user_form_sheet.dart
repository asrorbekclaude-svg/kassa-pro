import 'package:flutter/material.dart';

import '../api_client.dart';
import '../models/models.dart';

/// Add/edit form for a Foydalanuvchilar (login account) row. Mirrors the web
/// app's renderUserFormFields: login/password + a company -> branch -> region
/// -> warehouse cascade (each level filtered by the previous one's parentId)
/// plus a multi-select of cash registers the user may transact on.
class UserFormSheet extends StatefulWidget {
  final UserAccount? existing;
  const UserFormSheet({super.key, this.existing});

  @override
  State<UserFormSheet> createState() => _UserFormSheetState();
}

class _UserFormSheetState extends State<UserFormSheet> {
  final _formKey = GlobalKey<FormState>();
  final _loginController = TextEditingController();
  final _displayNameController = TextEditingController();
  final _passwordController = TextEditingController();

  int? _companyId;
  int? _branchId;
  int? _regionId;
  int? _warehouseId;
  final Set<int> _selectedCashRegisterIds = {};
  bool _isAdmin = false;
  bool _isSuperadmin = false;
  bool _canCreateDocuments = false;
  bool _canEditDocuments = false;
  bool _canDeleteDocuments = false;

  /// Administrator huquqini faqat Administratorning o'zi bera oladi (server
  /// ham 403 bilan rad etadi), shuning uchun maydon boshqalarga umuman
  /// ko'rsatilmaydi va payload'ga qo'shilmaydi - qo'shilsa, oddiy admin
  /// foydalanuvchini saqlaganda birovning huquqini o'chirib yuborardi.
  bool _viewerIsSuperadmin = false;

  List<NamedItem> _companies = [];
  List<NamedItem> _branches = [];
  List<NamedItem> _regions = [];
  List<NamedItem> _warehouses = [];
  List<NamedItem> _cashRegisters = [];

  bool _loading = true;
  bool _saving = false;
  String? _error;

  bool get _isEditing => widget.existing != null;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _loginController.dispose();
    _displayNameController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final results = await Future.wait([
        ApiClient.instance.getLookup('companies'),
        ApiClient.instance.getLookup('branches'),
        ApiClient.instance.getLookup('regions'),
        ApiClient.instance.getLookup('warehouses'),
        ApiClient.instance.getCashRegisters(),
        // Kirgan foydalanuvchining o'z huquqi - DataScreen'da account
        // mavjud emas, shuning uchun sessiyadan o'qiladi.
        ApiClient.instance.checkSession(),
      ]);
      _viewerIsSuperadmin = (results[5] as UserAccount?)?.isSuperadmin ?? false;
      _companies = results[0] as List<NamedItem>;
      _branches = results[1] as List<NamedItem>;
      _regions = results[2] as List<NamedItem>;
      _warehouses = results[3] as List<NamedItem>;
      _cashRegisters = (results[4] as List<CashRegister>)
          .map((c) => NamedItem(id: c.id, name: c.name, isPassive: c.isPassive))
          .toList();

      final existing = widget.existing;
      if (existing != null) {
        _loginController.text = existing.login;
        _displayNameController.text = existing.displayName;
        _companyId = existing.companyId;
        _branchId = existing.branchId;
        _regionId = existing.regionId;
        _warehouseId = existing.warehouseId;
        _selectedCashRegisterIds
            .addAll(existing.cashRegisters.map((c) => c.id));
        _isAdmin = existing.isAdmin;
        _isSuperadmin = existing.isSuperadmin;
        _canCreateDocuments = existing.canCreateDocuments;
        _canEditDocuments = existing.canEditDocuments;
        _canDeleteDocuments = existing.canDeleteDocuments;
      }
    } catch (error) {
      _error = '$error';
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  List<NamedItem> get _branchOptions =>
      _branches.where((b) => b.parentId == _companyId).toList();
  List<NamedItem> get _regionOptions =>
      _regions.where((r) => r.parentId == _branchId).toList();
  List<NamedItem> get _warehouseOptions =>
      _warehouses.where((w) => w.parentId == _regionId).toList();

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    final displayName = _displayNameController.text.trim();
    final login = _loginController.text.trim();
    final password = _passwordController.text;

    setState(() {
      _saving = true;
      _error = null;
    });

    final payload = <String, dynamic>{
      'displayName': displayName,
      'companyId': _companyId,
      'branchId': _branchId,
      'regionId': _regionId,
      'warehouseId': _warehouseId,
      'cashRegisterIds': _selectedCashRegisterIds.toList(),
      'isAdmin': _isAdmin,
      if (_viewerIsSuperadmin) 'isSuperadmin': _isSuperadmin,
      'canCreateDocuments': _canCreateDocuments,
      'canEditDocuments': _canEditDocuments,
      'canDeleteDocuments': _canDeleteDocuments,
    };
    if (!_isEditing) payload['login'] = login;
    if (password.isNotEmpty) payload['password'] = password;

    try {
      if (_isEditing) {
        await ApiClient.instance.updateUser(widget.existing!.id, payload);
      } else {
        await ApiClient.instance.createUser(payload);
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
                _isEditing
                    ? 'Foydalanuvchi — tahrirlash'
                    : "Foydalanuvchi qo'shish",
                style:
                    const TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
              ),
              const SizedBox(height: 16),
              TextFormField(
                controller: _loginController,
                enabled: !_isEditing,
                decoration: const InputDecoration(
                    labelText: 'Login',
                    prefixIcon: Icon(Icons.person_outline_rounded)),
                validator: (value) => (value == null || value.trim().isEmpty)
                    ? 'Login kiritilishi shart.'
                    : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _displayNameController,
                decoration: const InputDecoration(
                    labelText: 'Ism', prefixIcon: Icon(Icons.badge_outlined)),
                validator: (value) => (value == null || value.trim().isEmpty)
                    ? 'Ism kiritilishi shart.'
                    : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _passwordController,
                obscureText: true,
                decoration: InputDecoration(
                  labelText: _isEditing ? 'Yangi parol (ixtiyoriy)' : 'Parol',
                  prefixIcon: const Icon(Icons.lock_outline_rounded),
                ),
                validator: (value) {
                  if (!_isEditing && (value == null || value.isEmpty)) {
                    return 'Parol kiritilishi shart.';
                  }
                  if (value != null && value.isNotEmpty && value.length < 4) {
                    return 'Parol kamida 4 ta belgidan iborat bo‘lsin.';
                  }
                  return null;
                },
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<int>(
                initialValue: _companyId,
                isExpanded: true,
                decoration: const InputDecoration(
                    labelText: 'Kompaniya',
                    prefixIcon: Icon(Icons.apartment_rounded)),
                items: _companies
                    .map((c) =>
                        DropdownMenuItem(value: c.id, child: Text(c.name)))
                    .toList(),
                onChanged: (value) => setState(() {
                  _companyId = value;
                  _branchId = null;
                  _regionId = null;
                  _warehouseId = null;
                }),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<int>(
                initialValue: _branchId,
                isExpanded: true,
                decoration: const InputDecoration(
                    labelText: 'Filial',
                    prefixIcon: Icon(Icons.store_mall_directory_rounded)),
                items: _branchOptions
                    .map((b) =>
                        DropdownMenuItem(value: b.id, child: Text(b.name)))
                    .toList(),
                onChanged: _companyId == null
                    ? null
                    : (value) => setState(() {
                          _branchId = value;
                          _regionId = null;
                          _warehouseId = null;
                        }),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<int>(
                initialValue: _regionId,
                isExpanded: true,
                decoration: const InputDecoration(
                    labelText: 'Hudud', prefixIcon: Icon(Icons.map_rounded)),
                items: _regionOptions
                    .map((r) =>
                        DropdownMenuItem(value: r.id, child: Text(r.name)))
                    .toList(),
                onChanged: _branchId == null
                    ? null
                    : (value) => setState(() {
                          _regionId = value;
                          _warehouseId = null;
                        }),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<int>(
                initialValue: _warehouseId,
                isExpanded: true,
                decoration: const InputDecoration(
                    labelText: 'Ombor',
                    prefixIcon: Icon(Icons.warehouse_rounded)),
                items: _warehouseOptions
                    .map((w) =>
                        DropdownMenuItem(value: w.id, child: Text(w.name)))
                    .toList(),
                onChanged: _regionId == null
                    ? null
                    : (value) => setState(() => _warehouseId = value),
              ),
              const SizedBox(height: 16),
              Text('Ruxsat etilgan kassalar',
                  style: Theme.of(context).textTheme.labelLarge),
              const SizedBox(height: 4),
              Text(
                "Hech narsa tanlanmasa, foydalanuvchi barcha kassalardan foydalana oladi.",
                style: TextStyle(
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                    fontSize: 12),
              ),
              const SizedBox(height: 8),
              Container(
                decoration: BoxDecoration(
                  border: Border.all(
                      color: Theme.of(context).colorScheme.outlineVariant),
                  borderRadius: BorderRadius.circular(8),
                ),
                constraints: const BoxConstraints(maxHeight: 200),
                child: _cashRegisters.isEmpty
                    ? const Padding(
                        padding: EdgeInsets.all(16),
                        child: Text('Kassalar mavjud emas.'),
                      )
                    : ListView(
                        shrinkWrap: true,
                        // Passiv kassa yangi tayinlash uchun taklif
                        // qilinmaydi, lekin bu foydalanuvchi ALLAQACHON
                        // o'shanga ruxsatli bo'lsa (tahrirlash), checkbox'i
                        // qolaveradi - aks holda tanlovi jimgina yo'qolib
                        // qolardi. Mirrors the web app's renderUserFormFields.
                        children: _cashRegisters
                            .where((c) =>
                                !c.isPassive ||
                                _selectedCashRegisterIds.contains(c.id))
                            .map((c) => CheckboxListTile(
                                  dense: true,
                                  title: Text(c.name),
                                  value:
                                      _selectedCashRegisterIds.contains(c.id),
                                  onChanged: (checked) => setState(() {
                                    if (checked == true) {
                                      _selectedCashRegisterIds.add(c.id);
                                    } else {
                                      _selectedCashRegisterIds.remove(c.id);
                                    }
                                  }),
                                ))
                            .toList(),
                      ),
              ),
              const SizedBox(height: 16),
              Text('Huquqlar', style: Theme.of(context).textTheme.labelLarge),
              CheckboxListTile(
                dense: true,
                contentPadding: EdgeInsets.zero,
                controlAffinity: ListTileControlAffinity.leading,
                title: const Text('Admin'),
                subtitle: const Text("Faqat o'z kompaniyasi ichida"),
                value: _isAdmin,
                onChanged: (checked) =>
                    setState(() => _isAdmin = checked ?? false),
              ),
              if (_viewerIsSuperadmin)
                CheckboxListTile(
                  dense: true,
                  contentPadding: EdgeInsets.zero,
                  controlAffinity: ListTileControlAffinity.leading,
                  title: const Text('Administrator'),
                  subtitle: const Text(
                      "Barcha kompaniyalar ma'lumotini ko'radi; Admin huquqini ham qamrab oladi"),
                  value: _isSuperadmin,
                  onChanged: (checked) =>
                      setState(() => _isSuperadmin = checked ?? false),
                ),
              CheckboxListTile(
                dense: true,
                contentPadding: EdgeInsets.zero,
                controlAffinity: ListTileControlAffinity.leading,
                title: const Text("Hujjat qo'shishi mumkin"),
                value: _canCreateDocuments,
                onChanged: (checked) =>
                    setState(() => _canCreateDocuments = checked ?? false),
              ),
              CheckboxListTile(
                dense: true,
                contentPadding: EdgeInsets.zero,
                controlAffinity: ListTileControlAffinity.leading,
                title: const Text('Hujjatni tahrirlashi mumkin'),
                value: _canEditDocuments,
                onChanged: (checked) =>
                    setState(() => _canEditDocuments = checked ?? false),
              ),
              CheckboxListTile(
                dense: true,
                contentPadding: EdgeInsets.zero,
                controlAffinity: ListTileControlAffinity.leading,
                title: const Text("Hujjatni o'chirishi mumkin"),
                value: _canDeleteDocuments,
                onChanged: (checked) =>
                    setState(() => _canDeleteDocuments = checked ?? false),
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
