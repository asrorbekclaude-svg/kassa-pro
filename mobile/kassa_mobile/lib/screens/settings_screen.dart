import 'package:flutter/material.dart';

import '../app_settings.dart';
import '../models/models.dart';
import '../theme.dart';
import '../widgets/account_switcher.dart';
import '../widgets/effects.dart';
import 'documents_screen.dart';

/// Sozlamalar - profile card on top, then grouped glass rows:
/// "Boshlang'ich holat" (moved here out of Hujjatlar per user request) and
/// multi account (almashish, qo'shish, chiqish).
class SettingsScreen extends StatelessWidget {
  final UserAccount account;
  const SettingsScreen({super.key, required this.account});

  String get _roleLabel {
    if (account.isSuperadmin) return 'Super administrator';
    if (account.isAdmin) return 'Administrator';
    return 'Foydalanuvchi';
  }

  @override
  Widget build(BuildContext context) {
    return ListView(
      physics:
          const AlwaysScrollableScrollPhysics(parent: BouncingScrollPhysics()),
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
      children: [
        FadeSlideIn(child: _ProfileCard(account: account, role: _roleLabel)),
        const _AppearanceGroup(),
        GlassGroup(
          title: "Ma'lumotlar",
          children: [
            GroupRow(
              icon: Icons.flag_rounded,
              gradient: AppColors.gradientAt(0),
              title: "Boshlang'ich holat",
              subtitle: 'Kassa, kontragent, investor, asosiy vosita',
              onTap: () => Navigator.of(context).push(
                MaterialPageRoute(
                  builder: (_) => Scaffold(
                    appBar: AppBar(title: const Text("Boshlang'ich holat")),
                    body: OpeningBalanceSection(account: account),
                  ),
                ),
              ),
            ),
          ],
        ),
        const _SectionLabel('Akkauntlar'),
        const AccountListPanel(),
        const SizedBox(height: 28),
        Center(
          child: Text(
            'Kassa Pro · v0.1.0',
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w600,
              color: Theme.of(context)
                  .colorScheme
                  .onSurfaceVariant
                  .withValues(alpha: 0.7),
            ),
          ),
        ),
      ],
    );
  }
}

class _SectionLabel extends StatelessWidget {
  final String text;
  const _SectionLabel(this.text);

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(4, 22, 4, 10),
      child: Text(
        text.toUpperCase(),
        style: TextStyle(
          fontSize: 12,
          fontWeight: FontWeight.w700,
          letterSpacing: 1,
          color: Theme.of(context).colorScheme.onSurfaceVariant,
        ),
      ),
    );
  }
}

/// Gradient profile card: avatar initial, name, login + role, and chips for
/// the user's company / branch / region / warehouse / reporting currency.
class _ProfileCard extends StatelessWidget {
  final UserAccount account;
  final String role;
  const _ProfileCard({required this.account, required this.role});

  @override
  Widget build(BuildContext context) {
    final initial = account.displayName.isNotEmpty
        ? account.displayName[0].toUpperCase()
        : '?';
    final chips = <(IconData, String)>[
      if (account.companyName != null)
        (Icons.apartment_rounded, account.companyName!),
      if (account.branchName != null)
        (Icons.storefront_rounded, account.branchName!),
      if (account.regionName != null) (Icons.map_rounded, account.regionName!),
      if (account.warehouseName != null)
        (Icons.inventory_2_rounded, account.warehouseName!),
      if (account.baseCurrencyName != null)
        (Icons.currency_exchange_rounded, account.baseCurrencyName!),
    ];

    return Container(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(28),
        boxShadow: [
          BoxShadow(
            color: AppColors.heroGradient.first.withValues(alpha: 0.4),
            blurRadius: 28,
            offset: const Offset(0, 12),
          ),
        ],
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(28),
        child: Container(
          decoration: const BoxDecoration(
            gradient: LinearGradient(
              colors: [Color(0xFF0B4F4A), Color(0xFF0F766E), Color(0xFF10B981)],
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
            ),
          ),
          child: Stack(
            children: [
              Positioned(
                right: -40,
                top: -50,
                child: Container(
                  width: 160,
                  height: 160,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: Colors.white.withValues(alpha: 0.08),
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.all(20),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Container(
                          width: 60,
                          height: 60,
                          alignment: Alignment.center,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            color: Colors.white.withValues(alpha: 0.18),
                            border: Border.all(
                                color: Colors.white.withValues(alpha: 0.45),
                                width: 2),
                          ),
                          child: Text(initial,
                              style: const TextStyle(
                                  color: Colors.white,
                                  fontSize: 26,
                                  fontWeight: FontWeight.w800)),
                        ),
                        const SizedBox(width: 14),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(account.displayName,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                      color: Colors.white,
                                      fontSize: 19,
                                      fontWeight: FontWeight.w800)),
                              const SizedBox(height: 3),
                              Text('@${account.login} · $role',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(
                                      color:
                                          Colors.white.withValues(alpha: 0.8),
                                      fontSize: 13,
                                      fontWeight: FontWeight.w600)),
                            ],
                          ),
                        ),
                      ],
                    ),
                    if (chips.isNotEmpty) ...[
                      const SizedBox(height: 16),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          for (final (icon, label) in chips)
                            Container(
                              padding: const EdgeInsets.symmetric(
                                  horizontal: 10, vertical: 6),
                              decoration: BoxDecoration(
                                color: Colors.white.withValues(alpha: 0.14),
                                borderRadius: BorderRadius.circular(999),
                                border: Border.all(
                                    color:
                                        Colors.white.withValues(alpha: 0.22)),
                              ),
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Icon(icon, size: 14, color: Colors.white),
                                  const SizedBox(width: 6),
                                  Text(label,
                                      style: const TextStyle(
                                          color: Colors.white,
                                          fontSize: 12,
                                          fontWeight: FontWeight.w600)),
                                ],
                              ),
                            ),
                        ],
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Ko'rinish: Och / To'q / Avto theme and the "Katta shrift" switch - both
/// apply instantly and are remembered on this phone.
class _AppearanceGroup extends StatelessWidget {
  const _AppearanceGroup();

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    return GlassGroup(
      title: "Ko'rinish",
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  GradientIconBadge(
                      icon: Icons.palette_rounded,
                      gradient: AppColors.gradientAt(4),
                      size: 40),
                  const SizedBox(width: 14),
                  const Text('Mavzu',
                      style:
                          TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
                ],
              ),
              const SizedBox(height: 12),
              ValueListenableBuilder<ThemeMode>(
                valueListenable: AppSettings.themeMode,
                builder: (context, mode, _) => SizedBox(
                  width: double.infinity,
                  child: SegmentedButton<ThemeMode>(
                    showSelectedIcon: false,
                    segments: const [
                      ButtonSegment(
                          value: ThemeMode.light,
                          icon: Icon(Icons.light_mode_rounded),
                          label: Text('Och')),
                      ButtonSegment(
                          value: ThemeMode.dark,
                          icon: Icon(Icons.dark_mode_rounded),
                          label: Text("To'q")),
                      ButtonSegment(
                          value: ThemeMode.system,
                          icon: Icon(Icons.brightness_auto_rounded),
                          label: Text('Avto')),
                    ],
                    selected: {mode},
                    onSelectionChanged: (selection) =>
                        AppSettings.setThemeMode(selection.first),
                  ),
                ),
              ),
            ],
          ),
        ),
        ValueListenableBuilder<bool>(
          valueListenable: AppSettings.largeText,
          builder: (context, large, _) => GroupRow(
            icon: Icons.format_size_rounded,
            gradient: AppColors.gradientAt(1),
            title: 'Katta shrift',
            subtitle: 'Matn va tugmalar kattaroq',
            onTap: () => AppSettings.setLargeText(!large),
            trailing: Switch(
              value: large,
              activeTrackColor: colorScheme.primary,
              onChanged: AppSettings.setLargeText,
            ),
          ),
        ),
      ],
    );
  }
}
