import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api_client.dart';
import '../format.dart';
import '../models/models.dart';
import '../theme.dart';
import 'inline_create_dialog.dart';

/// One editable "Mahsulotlar" table row for a sale - quantity + sale price
/// are entered directly (unlike goods receipt, there's no purchase price or
/// markup here; cost/profit are computed server-side via FIFO on save).
class _SaleItemRow {
  final GlobalKey key = GlobalKey();
  int? productId;
  final TextEditingController quantityController = TextEditingController();
  final TextEditingController salePriceController = TextEditingController();
  double? available;

  double get quantity =>
      double.tryParse(quantityController.text.replaceAll(',', '.')) ?? 0;
  double get salePrice =>
      double.tryParse(salePriceController.text.replaceAll(',', '.')) ?? 0;
  double get saleAmount => quantity * salePrice;

  void dispose() {
    quantityController.dispose();
    salePriceController.dispose();
  }
}

/// Add/edit form for Hujjatlar > Savdo - a header (sana, filial -> hudud ->
/// ombor, mijoz turi + mijoz, valyuta) plus a dynamic table of product
/// lines. Mirrors the web app's Savdo doc-type form: quantity/sale price per
/// line, with a live "mavjud" (available stock) readout per product.
class SaleFormSheet extends StatefulWidget {
  final Sale? existing;
  final UserAccount account;

  const SaleFormSheet({super.key, this.existing, required this.account});

  @override
  State<SaleFormSheet> createState() => _SaleFormSheetState();
}

class _SaleFormSheetState extends State<SaleFormSheet> {
  final _formKey = GlobalKey<FormState>();
  final _amountFormat = appAmountFormat;
  final _noteController = TextEditingController();

  DateTime _date = DateTime.now();
  int? _companyId;
  int? _branchId;
  int? _regionId;
  int? _warehouseId;
  int? _currencyId;
  String? _counterpartyType; // null | 'customer' | 'individual'
  int? _counterpartyId;

  List<NamedItem> _companies = [];
  List<NamedItem> _branches = [];
  List<NamedItem> _regions = [];
  List<NamedItem> _warehouses = [];
  List<NamedItem> _customers = [];
  List<NamedItem> _individuals = [];
  List<NamedItem> _currencies = [];
  List<Product> _products = [];

  final List<_SaleItemRow> _items = [];

  bool _loading = true;
  bool _saving = false;
  String? _error;

  bool get _isEditing => widget.existing != null;

  List<NamedItem> get _branchOptions => _companyId == null
      ? const []
      : _branches.where((b) => b.parentId == _companyId).toList();
  List<NamedItem> get _regionOptions =>
      _regions.where((r) => r.parentId == _branchId).toList();
  List<NamedItem> get _warehouseOptions =>
      _warehouses.where((w) => w.parentId == _regionId).toList();
  List<NamedItem> get _counterpartyOptions =>
      _counterpartyType == 'customer' ? _customers : _individuals;

  double get _total =>
      _items.fold<double>(0, (sum, row) => sum + row.saleAmount);

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _noteController.dispose();
    for (final row in _items) {
      row.dispose();
    }
    super.dispose();
  }

  String _formatQuantity(double value) =>
      value == value.roundToDouble() ? value.toInt().toString() : '$value';

  _SaleItemRow _newRow({int? productId, double? quantity, double? salePrice}) {
    final row = _SaleItemRow();
    if (productId != null) row.productId = productId;
    if (quantity != null) {
      row.quantityController.text = _formatQuantity(quantity);
    }
    if (salePrice != null) {
      row.salePriceController.text = salePrice.toStringAsFixed(0);
    }
    return row;
  }

  Future<void> _load() async {
    try {
      final results = await Future.wait([
        ApiClient.instance.getLookup('companies'),
        ApiClient.instance.getLookup('branches'),
        ApiClient.instance.getLookup('regions'),
        ApiClient.instance.getLookup('warehouses'),
        ApiClient.instance.getCustomers(),
        ApiClient.instance.getIndividuals(),
        ApiClient.instance.getLookup('currencies'),
        ApiClient.instance.getProducts(),
      ]);
      _companies = results[0] as List<NamedItem>;
      _branches = results[1] as List<NamedItem>;
      _regions = results[2] as List<NamedItem>;
      _warehouses = results[3] as List<NamedItem>;
      _customers = results[4] as List<NamedItem>;
      _individuals = results[5] as List<NamedItem>;
      _currencies = results[6] as List<NamedItem>;
      _products = results[7] as List<Product>;

      final existing = widget.existing;
      if (existing != null) {
        _date = existing.transactionDate;
        _branchId = existing.branchId;
        _regionId = existing.regionId;
        _warehouseId = existing.warehouseId;
        _currencyId = existing.currencyId;
        _counterpartyType = existing.counterpartyType;
        _counterpartyId = existing.counterpartyId;
        _noteController.text = existing.note ?? '';
        _items.addAll(existing.items.map((item) => _newRow(
              productId: item.productId,
              quantity: item.quantity,
              salePrice: item.salePrice,
            )));
        for (final branch in _branches) {
          if (branch.id == _branchId) {
            _companyId = branch.parentId;
            break;
          }
        }
      } else {
        _companyId = widget.account.companyId;
        _branchId = widget.account.branchId;
        _regionId = widget.account.regionId;
        _warehouseId = widget.account.warehouseId;
      }
      if (_items.isEmpty) _items.add(_newRow());
      for (final row in _items) {
        _refreshAvailability(row);
      }
    } catch (error) {
      _error = '$error';
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _refreshAvailability(_SaleItemRow row) async {
    if (row.productId == null || _warehouseId == null) {
      if (mounted) setState(() => row.available = null);
      return;
    }
    try {
      final available = await ApiClient.instance.getProductStock(
        row.productId!,
        _warehouseId!,
        excludeSaleId: widget.existing?.id,
      );
      if (mounted) setState(() => row.available = available);
    } catch (_) {
      if (mounted) setState(() => row.available = null);
    }
  }

  Future<void> _createProductInline(_SaleItemRow row) async {
    final created = await showInlineCreateDialog(context, 'products');
    if (created == null || !mounted) return;
    setState(() {
      _products = [
        ..._products,
        Product(id: created.id, name: created.name, artikul: ''),
      ];
      row.productId = created.id;
    });
    _refreshAvailability(row);
  }

  Future<void> _createCounterpartyInline() async {
    if (_counterpartyType == null) return;
    final created =
        await showInlineCreateDialog(context, '${_counterpartyType}s');
    if (created == null || !mounted) return;
    setState(() {
      if (_counterpartyType == 'customer') {
        _customers = [..._customers, created];
      } else {
        _individuals = [..._individuals, created];
      }
      _counterpartyId = created.id;
    });
  }

  Future<void> _pickDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _date,
      firstDate: DateTime(2020),
      lastDate: DateTime(2100),
    );
    if (picked != null) setState(() => _date = picked);
  }

  void _addRow() {
    final newRow = _newRow();
    setState(() => _items.add(newRow));
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final rowContext = newRow.key.currentContext;
      if (rowContext != null) {
        Scrollable.ensureVisible(
          rowContext,
          duration: const Duration(milliseconds: 250),
          curve: Curves.easeOut,
          alignment: 0.1,
        );
      }
    });
  }

  void _removeRow(int index) {
    if (_items.length <= 1) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(
          content: Text("Kamida bitta mahsulot qatori bo'lishi kerak.")));
      return;
    }
    setState(() {
      _items.removeAt(index).dispose();
    });
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;

    for (final row in _items) {
      if (row.productId == null) {
        setState(() => _error = 'Har bir qatorda mahsulot tanlanishi shart.');
        return;
      }
      if (row.quantity <= 0) {
        setState(() => _error = 'Soni noto‘g‘ri kiritildi.');
        return;
      }
      if (row.salePrice < 0) {
        setState(() => _error = 'Sotish narxi noto‘g‘ri kiritildi.');
        return;
      }
    }
    if (_counterpartyType != null && _counterpartyId == null) {
      setState(() => _error = 'Mijoz tanlanishi shart.');
      return;
    }

    setState(() {
      _saving = true;
      _error = null;
    });

    final payload = {
      'transactionDate': DateFormat('yyyy-MM-dd').format(_date),
      'branchId': _branchId,
      'regionId': _regionId,
      'warehouseId': _warehouseId,
      'counterpartyType': _counterpartyType,
      'counterpartyId': _counterpartyType == null ? null : _counterpartyId,
      'currencyId': _currencyId,
      'note': _noteController.text.trim().isEmpty
          ? null
          : _noteController.text.trim(),
      'items': _items
          .map((row) => {
                'productId': row.productId,
                'quantity': row.quantity,
                'salePrice': row.salePrice,
              })
          .toList(),
    };

    try {
      if (_isEditing) {
        await ApiClient.instance.updateSale(widget.existing!.id, payload);
      } else {
        await ApiClient.instance.createSale(payload);
      }
      if (mounted) Navigator.of(context).pop(true);
    } on ApiException catch (error) {
      setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Widget _resultLine(String label, double value, {bool emphasize = false}) {
    final colorScheme = Theme.of(context).colorScheme;
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Text(label,
            style:
                TextStyle(fontSize: 13, color: colorScheme.onSurfaceVariant)),
        Text(_amountFormat.format(value),
            style: TextStyle(
                fontSize: emphasize ? 15 : 13,
                fontWeight: emphasize ? FontWeight.bold : FontWeight.w600,
                color:
                    emphasize ? colorScheme.primary : colorScheme.onSurface)),
      ],
    );
  }

  Widget _itemCard(int index) {
    final row = _items[index];
    final colorScheme = Theme.of(context).colorScheme;
    return Container(
      key: row.key,
      margin: const EdgeInsets.only(bottom: 14),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        border: Border.all(color: colorScheme.outlineVariant),
        borderRadius: BorderRadius.circular(14),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
                decoration: BoxDecoration(
                    color: colorScheme.primaryContainer,
                    borderRadius: BorderRadius.circular(999)),
                child: Text('${index + 1}',
                    style: TextStyle(
                        fontWeight: FontWeight.bold,
                        fontSize: 12,
                        color: colorScheme.onPrimaryContainer)),
              ),
              const SizedBox(width: 10),
              const Expanded(
                child: Text('Mahsulot',
                    style: TextStyle(fontWeight: FontWeight.w700)),
              ),
              IconButton(
                icon: const Icon(Icons.delete_outline_rounded),
                tooltip: "O'chirish",
                color: AppColors.expense,
                onPressed: () => _removeRow(index),
              ),
            ],
          ),
          const SizedBox(height: 4),
          DropdownButtonFormField<int>(
            initialValue: row.productId,
            decoration: const InputDecoration(
                labelText: 'Mahsulot tanlang',
                prefixIcon: Icon(Icons.inventory_2_outlined)),
            isExpanded: true,
            items: [
              ...passiveOptions(_products, row.productId).map((p) =>
                  DropdownMenuItem(
                    value: p.id,
                    child: Text(
                      p.artikul.isEmpty ? p.name : '${p.name} (${p.artikul})',
                      overflow: TextOverflow.ellipsis,
                    ),
                  )),
              const DropdownMenuItem(
                  value: inlineCreateSentinel, child: Text("+ Yangi qo'shish")),
            ],
            onChanged: (value) {
              if (value == inlineCreateSentinel) {
                _createProductInline(row);
                return;
              }
              setState(() => row.productId = value);
              _refreshAvailability(row);
            },
          ),
          if (row.available != null) ...[
            const SizedBox(height: 6),
            Text('Mavjud: ${_formatQuantity(row.available!)}',
                style: TextStyle(
                    fontSize: 12,
                    color: (row.available! < row.quantity)
                        ? AppColors.expense
                        : colorScheme.onSurfaceVariant,
                    fontWeight: FontWeight.w600)),
          ],
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(
                child: TextFormField(
                  controller: row.quantityController,
                  decoration: const InputDecoration(
                      labelText: 'Soni',
                      prefixIcon: Icon(Icons.numbers_rounded)),
                  keyboardType:
                      const TextInputType.numberWithOptions(decimal: true),
                  onChanged: (_) => setState(() {}),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: TextFormField(
                  controller: row.salePriceController,
                  decoration: const InputDecoration(
                      labelText: 'Sotish narxi',
                      prefixIcon: Icon(Icons.sell_outlined)),
                  keyboardType:
                      const TextInputType.numberWithOptions(decimal: true),
                  onChanged: (_) => setState(() {}),
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: colorScheme.surfaceContainerHighest.withValues(alpha: 0.5),
              borderRadius: BorderRadius.circular(10),
            ),
            child: _resultLine('Sotish summa', row.saleAmount, emphasize: true),
          ),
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

    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Expanded(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(20, 20, 20, 12),
            child: Form(
              key: _formKey,
              autovalidateMode: AutovalidateMode.onUserInteraction,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    _isEditing ? 'Savdo — tahrirlash' : "Savdo qo'shish",
                    style: const TextStyle(
                        fontSize: 18, fontWeight: FontWeight.bold),
                  ),
                  if (widget.existing?.invoiceNumber != null) ...[
                    const SizedBox(height: 12),
                    InputDecorator(
                      decoration: const InputDecoration(
                          labelText: 'Faktura raqami',
                          prefixIcon: Icon(Icons.confirmation_number_outlined)),
                      child: Text('№${widget.existing!.invoiceNumber}'),
                    ),
                  ],
                  const SizedBox(height: 16),
                  InkWell(
                    onTap: _pickDate,
                    child: InputDecorator(
                      decoration: const InputDecoration(
                          labelText: 'Sana',
                          prefixIcon: Icon(Icons.calendar_today_rounded)),
                      child: Text(DateFormat('dd.MM.yyyy').format(_date)),
                    ),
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
                    validator: (value) =>
                        value == null ? 'Filial tanlanishi shart.' : null,
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<int>(
                    initialValue: _regionId,
                    isExpanded: true,
                    decoration: const InputDecoration(
                        labelText: 'Hudud',
                        prefixIcon: Icon(Icons.map_rounded)),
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
                    validator: (value) =>
                        value == null ? 'Hudud tanlanishi shart.' : null,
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
                        : (value) => setState(() {
                              _warehouseId = value;
                              for (final row in _items) {
                                _refreshAvailability(row);
                              }
                            }),
                    validator: (value) =>
                        value == null ? 'Ombor tanlanishi shart.' : null,
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<String?>(
                    initialValue: _counterpartyType,
                    isExpanded: true,
                    decoration: const InputDecoration(
                        labelText: "Mijoz turi (ixtiyoriy)",
                        prefixIcon: Icon(Icons.person_outline_rounded)),
                    items: const [
                      DropdownMenuItem(value: null, child: Text('Tanlanmagan')),
                      DropdownMenuItem(value: 'customer', child: Text('Mijoz')),
                      DropdownMenuItem(
                          value: 'individual', child: Text('Jismoniy shaxs')),
                    ],
                    onChanged: (value) => setState(() {
                      _counterpartyType = value;
                      _counterpartyId = null;
                    }),
                  ),
                  if (_counterpartyType != null) ...[
                    const SizedBox(height: 12),
                    DropdownButtonFormField<int>(
                      initialValue: _counterpartyId,
                      isExpanded: true,
                      decoration: InputDecoration(
                          labelText: _counterpartyType == 'customer'
                              ? 'Mijoz'
                              : 'Jismoniy shaxs',
                          prefixIcon: const Icon(Icons.badge_outlined)),
                      items: [
                        ...passiveOptions(_counterpartyOptions, _counterpartyId)
                            .map((c) => DropdownMenuItem(
                                value: c.id, child: Text(c.name))),
                        const DropdownMenuItem(
                            value: inlineCreateSentinel,
                            child: Text("+ Yangi qo'shish")),
                      ],
                      onChanged: (value) {
                        if (value == inlineCreateSentinel) {
                          _createCounterpartyInline();
                          return;
                        }
                        setState(() => _counterpartyId = value);
                      },
                      validator: (value) =>
                          value == null ? 'Mijoz tanlanishi shart.' : null,
                    ),
                  ],
                  const SizedBox(height: 12),
                  DropdownButtonFormField<int>(
                    initialValue: _currencyId,
                    isExpanded: true,
                    decoration: const InputDecoration(
                        labelText: 'Valyuta',
                        prefixIcon: Icon(Icons.attach_money_rounded)),
                    items: _currencies
                        .map((c) =>
                            DropdownMenuItem(value: c.id, child: Text(c.name)))
                        .toList(),
                    onChanged: (value) => setState(() => _currencyId = value),
                    validator: (value) =>
                        value == null ? 'Valyuta tanlanishi shart.' : null,
                  ),
                  const SizedBox(height: 12),
                  TextFormField(
                    controller: _noteController,
                    decoration: const InputDecoration(
                        labelText: 'Izoh',
                        prefixIcon: Icon(Icons.notes_rounded)),
                    maxLines: 2,
                  ),
                  const SizedBox(height: 20),
                  Row(
                    children: [
                      const Text('Mahsulotlar',
                          style: TextStyle(
                              fontSize: 15, fontWeight: FontWeight.bold)),
                      const Spacer(),
                      TextButton.icon(
                        onPressed: _addRow,
                        icon: const Icon(Icons.add_rounded, size: 18),
                        label: const Text("Qo'shish"),
                      ),
                    ],
                  ),
                  for (var i = 0; i < _items.length; i++) _itemCard(i),
                  OutlinedButton.icon(
                    onPressed: _addRow,
                    icon: const Icon(Icons.add_rounded, size: 18),
                    label: const Text("Yana mahsulot qo'shish"),
                  ),
                  const SizedBox(height: 16),
                  InputDecorator(
                    decoration: const InputDecoration(labelText: 'Jami summa'),
                    child: Text(_amountFormat.format(_total),
                        style: const TextStyle(fontWeight: FontWeight.bold)),
                  ),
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
        ),
        Container(
          padding: EdgeInsets.fromLTRB(
              20, 12, 20, MediaQuery.of(context).viewInsets.bottom + 20),
          decoration: BoxDecoration(
            color: Theme.of(context).colorScheme.surface,
            border: Border(
                top: BorderSide(
                    color: Theme.of(context).colorScheme.outlineVariant)),
          ),
          child: FilledButton(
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
        ),
      ],
    );
  }
}
