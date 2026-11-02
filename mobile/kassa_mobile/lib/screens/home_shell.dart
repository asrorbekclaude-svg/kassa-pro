import 'package:flutter/material.dart';

import '../api_client.dart';
import '../models/models.dart';
import '../theme.dart';
import '../widgets/modern_bottom_nav.dart';
import 'dashboard_screen.dart';
import 'data_screen.dart';
import 'documents_screen.dart';
import 'login_screen.dart';
import 'reports_screen.dart';
import 'settings_screen.dart';

const _navItems = [
  NavItemData(icon: Icons.space_dashboard_rounded, label: 'Dashboard'),
  NavItemData(icon: Icons.receipt_long_rounded, label: 'Hujjatlar'),
  NavItemData(icon: Icons.inventory_2_rounded, label: "Ma'lumotlar"),
  NavItemData(icon: Icons.insights_rounded, label: 'Hisobotlar'),
  NavItemData(icon: Icons.tune_rounded, label: 'Sozlamalar'),
];

/// Bottom-nav shell holding all five top-level sections, matching the web
/// app's sidebar (Dashboard, Hujjatlar, Ma'lumotlar, Hisobotlar, Sozlamalar).
class HomeShell extends StatefulWidget {
  final UserAccount account;
  const HomeShell({super.key, required this.account});

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int _tabIndex = 0;

  Future<void> _logout() async {
    await ApiClient.instance.logout();
    if (!mounted) return;
    Navigator.of(context).pushAndRemoveUntil(
      MaterialPageRoute(builder: (_) => const LoginScreen()),
      (route) => false,
    );
  }

  @override
  Widget build(BuildContext context) {
    final screens = [
      const DashboardScreen(),
      DocumentsScreen(account: widget.account),
      const DataScreen(),
      ReportsScreen(account: widget.account),
      SettingsScreen(account: widget.account),
    ];
    final titles = [
      'Dashboard',
      'Hujjatlar',
      "Ma'lumotlar",
      'Hisobotlar',
      'Sozlamalar'
    ];

    return Scaffold(
      appBar: AppBar(
        title: Text(titles[_tabIndex]),
      ),
      drawer: _AppDrawer(account: widget.account, onLogout: _logout),
      body: IndexedStack(index: _tabIndex, children: screens),
      bottomNavigationBar: ModernBottomNav(
        currentIndex: _tabIndex,
        items: _navItems,
        onTap: (index) => setState(() => _tabIndex = index),
      ),
    );
  }
}

/// Left-side menu (opened via the AppBar's hamburger icon) holding the
/// logged-in user's full profile - separate from the bottom nav, which
/// stays focused on the five top-level sections. "Chiqish" is pinned below
/// the info list rather than mixed in with it, so it always sits at the
/// bottom of the drawer regardless of how much profile info there is.
class _AppDrawer extends StatelessWidget {
  final UserAccount account;
  final VoidCallback onLogout;
  const _AppDrawer({required this.account, required this.onLogout});

  Widget _infoTile(
      BuildContext context, IconData icon, String label, String value) {
    final muted = Theme.of(context).colorScheme.onSurfaceVariant;
    return ListTile(
      dense: true,
      leading: Icon(icon, color: muted, size: 20),
      title: Text(label, style: TextStyle(fontSize: 12, color: muted)),
      subtitle:
          Text(value, style: const TextStyle(fontWeight: FontWeight.w600)),
    );
  }

  @override
  Widget build(BuildContext context) {
    final initial = account.displayName.isNotEmpty
        ? account.displayName[0].toUpperCase()
        : '?';
    // Passiv kassa bu yerda ham ko'rinmasin.
    final cashRegisterNames = account.cashRegisters
        .where((r) => !r.isPassive)
        .map((r) => r.name)
        .join(', ');

    return Drawer(
      child: Column(
        children: [
          UserAccountsDrawerHeader(
            decoration: const BoxDecoration(
              gradient: LinearGradient(
                colors: AppColors.heroGradient,
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
              ),
            ),
            accountName: Text(account.displayName,
                style: const TextStyle(fontWeight: FontWeight.bold)),
            accountEmail: null,
            currentAccountPicture: CircleAvatar(
              backgroundColor: Colors.white.withValues(alpha: 0.9),
              child: Text(initial,
                  style: const TextStyle(
                      color: AppColors.appBarColor,
                      fontWeight: FontWeight.bold,
                      fontSize: 22)),
            ),
          ),
          Expanded(
            child: ListView(
              padding: const EdgeInsets.symmetric(vertical: 8),
              children: [
                _infoTile(
                    context, Icons.badge_outlined, 'Login', account.login),
                if (account.companyName != null)
                  _infoTile(context, Icons.apartment_rounded, 'Kompaniya',
                      account.companyName!),
                if (account.branchName != null)
                  _infoTile(context, Icons.storefront_rounded, 'Filial',
                      account.branchName!),
                if (account.regionName != null)
                  _infoTile(
                      context, Icons.map_rounded, 'Hudud', account.regionName!),
                if (account.warehouseName != null)
                  _infoTile(context, Icons.inventory_2_rounded, 'Ombor',
                      account.warehouseName!),
                _infoTile(
                  context,
                  Icons.point_of_sale_rounded,
                  'Kassalar',
                  cashRegisterNames.isEmpty
                      ? 'Barcha kassalar'
                      : cashRegisterNames,
                ),
              ],
            ),
          ),
          const Divider(height: 1),
          SafeArea(
            top: false,
            child: ListTile(
              leading: const Icon(Icons.logout_rounded),
              title: const Text('Chiqish'),
              onTap: () {
                Navigator.of(context).pop();
                onLogout();
              },
            ),
          ),
        ],
      ),
    );
  }
}
