import 'package:flutter/material.dart';

import '../api_client.dart';
import '../models/models.dart';

/// Kompaniya -> Filial -> Hudud cascading picker, mirroring the web app's
/// `orgCascadeCompanyBranchHtml`/`wireOrgCascade` (see app.js ~line 1604).
/// Kompaniya/Filial are pure UI filtering aids - only the final Hudud
/// selection is ever reported back to the caller via [onRegionChanged].
///
/// Fetches companies/branches/regions itself, so callers only need to supply
/// the currently selected region (for edits) or a default org (for new
/// records, typically the logged-in user's own company/branch/region).
class OrgCascadeFields extends StatefulWidget {
  /// Currently selected Hudud id (controlled). Pass the existing record's
  /// region id when editing so the widget can walk region -> branch ->
  /// company to preselect all three levels.
  final int? regionId;

  /// Called whenever the final Hudud selection changes - including when it
  /// is cleared because Kompaniya/Filial changed above it.
  final ValueChanged<int?> onRegionChanged;

  /// Optional: called whenever the Filial selection changes (including on
  /// initial load, when editing an existing record) - lets callers that need
  /// the branch's own "Yo'nalish" (direction) for filterByDirection (e.g.
  /// Xarajat turi, Ta'minotchi, Mijoz pickers, mirroring the web app) look it
  /// up without this widget needing to know about directions itself.
  final ValueChanged<int?>? onBranchChanged;

  /// Defaults used to preselect the cascade for NEW records only (ignored
  /// when [regionId] is already set, i.e. when editing).
  final int? defaultCompanyId;
  final int? defaultBranchId;
  final int? defaultRegionId;

  /// Whether Hudud is required (document forms always require it).
  final bool required;

  const OrgCascadeFields({
    super.key,
    required this.regionId,
    required this.onRegionChanged,
    this.onBranchChanged,
    this.defaultCompanyId,
    this.defaultBranchId,
    this.defaultRegionId,
    this.required = true,
  });

  @override
  State<OrgCascadeFields> createState() => _OrgCascadeFieldsState();
}

class _OrgCascadeFieldsState extends State<OrgCascadeFields> {
  bool _loading = true;
  List<NamedItem> _companies = [];
  List<NamedItem> _branches = [];
  List<NamedItem> _regions = [];

  int? _companyId;
  int? _branchId;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final results = await Future.wait([
        ApiClient.instance.getLookup('companies'),
        ApiClient.instance.getLookup('branches'),
        ApiClient.instance.getLookup('regions'),
      ]);
      _companies = results[0];
      _branches = results[1];
      _regions = results[2];

      final regionId = widget.regionId;
      if (regionId != null) {
        final region = _findById(_regions, regionId);
        final branchParentId = region?.parentId;
        final branch = branchParentId != null
            ? _findById(_branches, branchParentId)
            : null;
        final companyParentId = branch?.parentId;
        final company = companyParentId != null
            ? _findById(_companies, companyParentId)
            : null;
        _branchId = branch?.id;
        _companyId = company?.id;
      } else {
        _companyId = widget.defaultCompanyId;
        _branchId = widget.defaultBranchId;
      }
    } catch (_) {
      // Leave lists empty; dropdowns will just show no options.
    } finally {
      if (mounted) setState(() => _loading = false);
      widget.onBranchChanged?.call(_branchId);
    }
  }

  NamedItem? _findById(List<NamedItem> list, int id) {
    for (final item in list) {
      if (item.id == id) return item;
    }
    return null;
  }

  List<NamedItem> get _filteredBranches {
    if (_companyId == null) return const [];
    return _branches.where((b) => b.parentId == _companyId).toList();
  }

  List<NamedItem> get _filteredRegions {
    if (_branchId == null) return const [];
    return _regions.where((r) => r.parentId == _branchId).toList();
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 12),
        child: Center(
          child: SizedBox(
            width: 20,
            height: 20,
            child: CircularProgressIndicator(strokeWidth: 2),
          ),
        ),
      );
    }

    return Column(
      children: [
        DropdownButtonFormField<int>(
          initialValue: _companyId,
          isExpanded: true,
          decoration: const InputDecoration(
              labelText: 'Kompaniya',
              prefixIcon: Icon(Icons.apartment_rounded)),
          items: _companies
              .map((c) => DropdownMenuItem(value: c.id, child: Text(c.name)))
              .toList(),
          onChanged: (value) {
            setState(() {
              _companyId = value;
              _branchId = null;
            });
            widget.onBranchChanged?.call(null);
            widget.onRegionChanged(null);
          },
        ),
        const SizedBox(height: 12),
        DropdownButtonFormField<int>(
          initialValue: _branchId,
          isExpanded: true,
          decoration: const InputDecoration(
              labelText: 'Filial',
              prefixIcon: Icon(Icons.store_mall_directory_rounded)),
          items: _filteredBranches
              .map((b) => DropdownMenuItem(value: b.id, child: Text(b.name)))
              .toList(),
          onChanged: _companyId == null
              ? null
              : (value) {
                  setState(() => _branchId = value);
                  widget.onBranchChanged?.call(value);
                  widget.onRegionChanged(null);
                },
        ),
        const SizedBox(height: 12),
        DropdownButtonFormField<int>(
          initialValue: widget.regionId,
          isExpanded: true,
          decoration: const InputDecoration(
              labelText: 'Hudud', prefixIcon: Icon(Icons.map_rounded)),
          items: _filteredRegions
              .map((r) => DropdownMenuItem(value: r.id, child: Text(r.name)))
              .toList(),
          onChanged: _branchId == null
              ? null
              : (value) => widget.onRegionChanged(value),
          validator: widget.required
              ? (value) => value == null ? 'Hudud tanlanishi shart.' : null
              : null,
        ),
      ],
    );
  }
}
