import 'dart:async';

import 'package:flutter/material.dart';

import '../models/models.dart';
import '../search.dart';
import '../widgets/effects.dart';
import 'data_screen.dart';
import 'documents_screen.dart';
import 'reports_screen.dart';

/// Umumiy qidiruv - one box that finds sections (hujjat turlari, hisobotlar,
/// ma'lumotlar), records (kontragent, mahsulot, kassa, investor) and
/// documents (raqami, kontragenti, izohi bo'yicha) across the whole app.
class GlobalSearchScreen extends StatefulWidget {
  final UserAccount account;
  const GlobalSearchScreen({super.key, required this.account});

  @override
  State<GlobalSearchScreen> createState() => _GlobalSearchScreenState();
}

class _GlobalSearchScreenState extends State<GlobalSearchScreen> {
  final _controller = TextEditingController();
  late final List<SearchEntry> _destinations = [
    ...documentSearchDestinations(widget.account),
    ...reportSearchDestinations(widget.account),
    ...dataSearchDestinations(),
  ];

  String _query = '';
  Timer? _debounce;
  bool _loading = false;
  List<SearchEntry> _records = [];
  List<SearchEntry> _documents = [];

  /// Bumped on every new search so a slow earlier response can't overwrite
  /// the results of a newer query.
  int _searchId = 0;

  @override
  void dispose() {
    _debounce?.cancel();
    _controller.dispose();
    super.dispose();
  }

  void _onChanged(String value) {
    final query = value.trim().toLowerCase();
    setState(() => _query = query);
    _debounce?.cancel();
    if (query.length < 2) {
      setState(() {
        _records = [];
        _documents = [];
        _loading = false;
      });
      return;
    }
    _debounce = Timer(const Duration(milliseconds: 400), () => _search(query));
  }

  Future<void> _search(String query) async {
    final id = ++_searchId;
    setState(() => _loading = true);
    final results = await Future.wait([
      searchDataRecords(query),
      searchDocuments(query, widget.account),
    ]);
    if (!mounted || id != _searchId) return;
    setState(() {
      _records = results[0];
      _documents = results[1];
      _loading = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final destinations = _query.isEmpty
        ? const <SearchEntry>[]
        : _destinations.where((e) => e.matches(_query)).toList();

    return Scaffold(
      appBar: AppBar(title: const Text('Qidiruv')),
      body: ListView(
        keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
        children: [
          GlassSearchField(
            controller: _controller,
            hint: 'Kontragent, mahsulot, hujjat №...',
            autofocus: true,
            onChanged: _onChanged,
          ),
          if (_loading)
            const Padding(
              padding: EdgeInsets.only(top: 14),
              child: LinearProgressIndicator(minHeight: 3),
            ),
          if (_query.isEmpty)
            _Hint(colorScheme: colorScheme)
          else ...[
            if (destinations.isNotEmpty)
              _ResultGroup(title: "Bo'limlar", entries: destinations),
            if (_records.isNotEmpty)
              _ResultGroup(title: "Ma'lumotlar", entries: _records),
            if (_documents.isNotEmpty)
              _ResultGroup(title: 'Hujjatlar', entries: _documents),
            if (!_loading &&
                destinations.isEmpty &&
                _records.isEmpty &&
                _documents.isEmpty &&
                _query.length >= 2)
              Padding(
                padding: const EdgeInsets.only(top: 60),
                child: Column(
                  children: [
                    Icon(Icons.search_off_rounded,
                        size: 48, color: colorScheme.onSurfaceVariant),
                    const SizedBox(height: 10),
                    Text('Hech narsa topilmadi',
                        style: TextStyle(
                            fontWeight: FontWeight.w600,
                            color: colorScheme.onSurfaceVariant)),
                  ],
                ),
              ),
          ],
        ],
      ),
    );
  }
}

class _Hint extends StatelessWidget {
  final ColorScheme colorScheme;
  const _Hint({required this.colorScheme});

  @override
  Widget build(BuildContext context) {
    Widget line(IconData icon, String text) => Padding(
          padding: const EdgeInsets.symmetric(vertical: 6),
          child: Row(
            children: [
              Icon(icon, size: 20, color: colorScheme.primary),
              const SizedBox(width: 12),
              Expanded(
                  child: Text(text,
                      style: TextStyle(color: colorScheme.onSurfaceVariant))),
            ],
          ),
        );
    return Padding(
      padding: const EdgeInsets.only(top: 22),
      child: GlassContainer(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('Nimani topish mumkin',
                style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
            const SizedBox(height: 8),
            line(Icons.apps_rounded, "Bo'limlar: hujjat turi, hisobot, ma'lumot"),
            line(Icons.people_alt_rounded,
                'Kontragent, investor, mahsulot, kassa'),
            line(Icons.receipt_long_rounded,
                'Hujjat: raqami, kontragenti yoki izohi'),
          ],
        ),
      ),
    );
  }
}

class _ResultGroup extends StatelessWidget {
  final String title;
  final List<SearchEntry> entries;
  const _ResultGroup({required this.title, required this.entries});

  static const _maxShown = 30;

  @override
  Widget build(BuildContext context) {
    final shown = entries.take(_maxShown).toList();
    final colorScheme = Theme.of(context).colorScheme;
    return GlassGroup(
      title: entries.length > _maxShown
          ? '$title (${entries.length}, birinchi $_maxShown tasi)'
          : '$title (${entries.length})',
      children: [
        for (final entry in shown)
          GroupRow(
            icon: entry.icon,
            gradient: entry.gradient,
            title: entry.title,
            subtitle: entry.subtitle,
            trailing: entry.trailing == null
                ? null
                : Text(entry.trailing!,
                    style: TextStyle(
                        fontWeight: FontWeight.w800,
                        color: entry.trailing!.startsWith('−')
                            ? colorScheme.error
                            : colorScheme.primary)),
            onTap: () => entry.open(context),
          ),
      ],
    );
  }
}
