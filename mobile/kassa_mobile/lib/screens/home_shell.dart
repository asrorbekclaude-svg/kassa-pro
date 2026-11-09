import 'package:flutter/material.dart';

import '../models/models.dart';
import '../theme.dart';
import '../widgets/effects.dart';
import '../widgets/modern_bottom_nav.dart';
import 'dashboard_screen.dart';
import 'data_screen.dart';
import 'documents_screen.dart';
import 'global_search_screen.dart';
import 'reports_screen.dart';
import 'settings_screen.dart';

const _navItems = [
  NavItemData(icon: Icons.space_dashboard_rounded, label: 'Bosh sahifa'),
  NavItemData(icon: Icons.receipt_long_rounded, label: 'Hujjatlar'),
  NavItemData(icon: Icons.inventory_2_rounded, label: "Ma'lumotlar"),
  NavItemData(icon: Icons.insights_rounded, label: 'Hisobotlar'),
];

/// Bottom-nav shell: four sections + the center (+) "Yangi hujjat" button.
/// Sozlamalar (profile, accounts, ko'rinish) opens from the avatar, and the
/// search icon opens Umumiy qidiruv from any tab.
class HomeShell extends StatefulWidget {
  final UserAccount account;
  const HomeShell({super.key, required this.account});

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int _tabIndex = 0;

  void _openSettings() {
    Navigator.of(context).push(MaterialPageRoute(
      builder: (_) => Scaffold(
        appBar: AppBar(title: const Text('Sozlamalar')),
        body: SettingsScreen(account: widget.account),
      ),
    ));
  }

  void _openSearch() {
    Navigator.of(context).push(MaterialPageRoute(
      builder: (_) => GlobalSearchScreen(account: widget.account),
    ));
  }

  @override
  Widget build(BuildContext context) {
    final screens = [
      const DashboardScreen(),
      DocumentsScreen(account: widget.account),
      const DataScreen(),
      ReportsScreen(account: widget.account),
    ];
    final titles = ['Bosh sahifa', 'Hujjatlar', "Ma'lumotlar", 'Hisobotlar'];

    final initial = widget.account.displayName.isNotEmpty
        ? widget.account.displayName[0].toUpperCase()
        : '?';
    final colorScheme = Theme.of(context).colorScheme;
    return Scaffold(
      appBar: AppBar(
        toolbarHeight: 64,
        title: AnimatedSwitcher(
          duration: const Duration(milliseconds: 280),
          transitionBuilder: (child, animation) => FadeTransition(
            opacity: animation,
            child: SlideTransition(
              position: Tween<Offset>(
                      begin: const Offset(0, 0.35), end: Offset.zero)
                  .animate(animation),
              child: child,
            ),
          ),
          child: Text(titles[_tabIndex], key: ValueKey(_tabIndex)),
        ),
        actions: [
          Pressable(
            onTap: _openSearch,
            child: Container(
              width: 44,
              height: 44,
              decoration: glassDecoration(context, radius: 22, shadow: false),
              child: Icon(Icons.search_rounded,
                  color: colorScheme.onSurface, size: 24),
            ),
          ),
          const SizedBox(width: 10),
          Padding(
            padding: const EdgeInsets.only(right: 14),
            child: Pressable(
              onTap: _openSettings,
              child: Container(
                width: 44,
                height: 44,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  gradient: const LinearGradient(
                    colors: AppColors.heroGradient,
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                  ),
                  boxShadow: [
                    BoxShadow(
                      color: AppColors.heroGradient.last.withValues(alpha: 0.4),
                      blurRadius: 10,
                      offset: const Offset(0, 4),
                    ),
                  ],
                ),
                child: Text(initial,
                    style: const TextStyle(
                        color: Colors.white,
                        fontWeight: FontWeight.w800,
                        fontSize: 18)),
              ),
            ),
          ),
        ],
      ),
      body: _AnimatedTabStack(index: _tabIndex, children: screens),
      bottomNavigationBar: ModernBottomNav(
        currentIndex: _tabIndex,
        items: _navItems,
        onTap: (index) => setState(() => _tabIndex = index),
        onCenterTap: () => showNewDocumentSheet(context, widget.account),
      ),
    );
  }
}

/// [IndexedStack] (so every tab keeps its state/scroll position) that fades
/// and nudges the newly selected tab in instead of cutting to it.
class _AnimatedTabStack extends StatefulWidget {
  final int index;
  final List<Widget> children;
  const _AnimatedTabStack({required this.index, required this.children});

  @override
  State<_AnimatedTabStack> createState() => _AnimatedTabStackState();
}

class _AnimatedTabStackState extends State<_AnimatedTabStack>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 340),
    value: 1,
  );
  late final Animation<double> _curve =
      CurvedAnimation(parent: _controller, curve: Curves.easeOutCubic);
  int _direction = 1;

  @override
  void didUpdateWidget(covariant _AnimatedTabStack oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.index != widget.index) {
      _direction = widget.index > oldWidget.index ? 1 : -1;
      _controller.forward(from: 0);
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _curve,
      builder: (context, child) => Opacity(
        opacity: 0.25 + 0.75 * _curve.value,
        child: Transform.translate(
          offset: Offset(28.0 * _direction * (1 - _curve.value), 0),
          child: child,
        ),
      ),
      child: IndexedStack(index: widget.index, children: widget.children),
    );
  }
}

