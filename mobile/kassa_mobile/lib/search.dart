import 'package:flutter/material.dart';

/// One result row of the global search (Umumiy qidiruv). Each screen file
/// builds its own entries (it owns the private types/routes needed to open
/// them), and [open] navigates there.
class SearchEntry {
  final String title;
  final String? subtitle;
  final IconData icon;
  final List<Color> gradient;

  /// Right-aligned extra (e.g. a document's amount).
  final String? trailing;
  final void Function(BuildContext context) open;

  const SearchEntry({
    required this.title,
    this.subtitle,
    required this.icon,
    required this.gradient,
    this.trailing,
    required this.open,
  });

  /// Case-insensitive match on title + subtitle.
  bool matches(String lowerQuery) =>
      title.toLowerCase().contains(lowerQuery) ||
      (subtitle?.toLowerCase().contains(lowerQuery) ?? false);
}

/// True if any of [fields] contains [lowerQuery] (case-insensitive).
bool anyFieldMatches(Iterable<String?> fields, String lowerQuery) => fields
    .whereType<String>()
    .any((field) => field.toLowerCase().contains(lowerQuery));
