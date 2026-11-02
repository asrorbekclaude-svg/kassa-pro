import 'package:flutter/material.dart';

import '../models/models.dart';
import '../theme.dart';
import 'documents_screen.dart';

/// Sozlamalar - holds "Boshlang'ich holat" (moved here out of Hujjatlar per
/// user request), rather than the web app's placeholder panel. Shown as a
/// single tile that pushes to the actual list, same shape as one row of
/// Hujjatlar's own group list.
class SettingsScreen extends StatelessWidget {
  final UserAccount account;
  const SettingsScreen({super.key, required this.account});

  @override
  Widget build(BuildContext context) {
    final gradient = AppColors.gradientAt(0);
    return Padding(
      padding: const EdgeInsets.all(16),
      child: _SettingsTile(
        label: "Boshlang'ich holat",
        icon: Icons.flag_rounded,
        gradient: gradient,
        onTap: () => Navigator.of(context).push(
          MaterialPageRoute(
            builder: (_) => Scaffold(
              appBar: AppBar(title: const Text("Boshlang'ich holat")),
              body: OpeningBalanceSection(account: account),
            ),
          ),
        ),
      ),
    );
  }
}

class _SettingsTile extends StatelessWidget {
  final String label;
  final IconData icon;
  final List<Color> gradient;
  final VoidCallback onTap;

  const _SettingsTile(
      {required this.label,
      required this.icon,
      required this.gradient,
      required this.onTap});

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    return Container(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(18),
        boxShadow: [
          BoxShadow(
            color: gradient.last.withValues(alpha: 0.16),
            blurRadius: 16,
            offset: const Offset(0, 6),
          ),
        ],
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(18),
        child: Material(
          color: colorScheme.surface,
          child: InkWell(
            onTap: onTap,
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Row(
                children: [
                  Container(
                    width: 48,
                    height: 48,
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        colors: gradient,
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                      ),
                      borderRadius: BorderRadius.circular(15),
                    ),
                    child: Icon(icon, color: Colors.white, size: 22),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Text(label,
                        style: const TextStyle(
                            fontWeight: FontWeight.bold, fontSize: 15.5)),
                  ),
                  Icon(Icons.chevron_right_rounded,
                      color:
                          colorScheme.onSurfaceVariant.withValues(alpha: 0.5)),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
