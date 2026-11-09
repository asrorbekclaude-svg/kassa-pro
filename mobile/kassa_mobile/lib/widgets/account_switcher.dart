import 'package:flutter/material.dart';

import '../api_client.dart';
import '../models/models.dart';
import '../screens/home_shell.dart';
import '../screens/login_screen.dart';
import '../theme.dart';
import 'effects.dart';

/// Multi account (web'dagi "Akkauntlar" menyusi bilan bir xil): shu qurilmada
/// kirilgan akkauntlar orasida parolsiz almashish, yangisini qo'shish va
/// chiqish. Almashgandan keyin butun ilova yangi HomeShell bilan qayta
/// quriladi - har bir ekran o'z ma'lumotini state'da keshlaydi, shuning uchun
/// bu web'dagi `location.reload()` ning ekvivalenti.

void _openHome(BuildContext context, UserAccount account) {
  Navigator.of(context, rootNavigator: true).pushAndRemoveUntil(
    MaterialPageRoute(
        builder: (_) => HomeShell(key: ValueKey(account.id), account: account)),
    (route) => false,
  );
}

Future<void> switchToAccount(
    BuildContext context, SessionAccount target) async {
  try {
    final account = await ApiClient.instance.switchAccount(target.id);
    if (!context.mounted) return;
    _openHome(context, account);
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text('${account.displayName} akkauntiga o\'tildi')),
    );
  } on ApiException catch (error) {
    if (!context.mounted) return;
    ScaffoldMessenger.of(context)
        .showSnackBar(SnackBar(content: Text(error.message)));
  }
}

void openAddAccount(BuildContext context) {
  Navigator.of(context, rootNavigator: true).push(
    MaterialPageRoute(builder: (_) => const LoginScreen(addAccount: true)),
  );
}

/// [all] - shu qurilmadagi barcha akkauntlardan chiqish. Aks holda faqat
/// joriysidan chiqiladi va server qolganlardan biriga o'tkazadi.
Future<void> logoutAccount(BuildContext context, {bool all = false}) async {
  final ok = await showDialog<bool>(
    context: context,
    builder: (context) => AlertDialog(
      title: Text(all ? 'Hammasidan chiqish' : 'Chiqish'),
      content: Text(all
          ? "Shu qurilmadagi barcha akkauntlardan chiqasizmi?"
          : 'Joriy akkauntdan chiqishni xohlaysizmi?'),
      actions: [
        TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('Bekor qilish')),
        FilledButton(
            style: FilledButton.styleFrom(backgroundColor: AppColors.expense),
            onPressed: () => Navigator.of(context).pop(true),
            child: const Text('Chiqish')),
      ],
    ),
  );
  if (ok != true || !context.mounted) return;
  UserAccount? next;
  try {
    next = await ApiClient.instance.logout(all: all);
  } on ApiException catch (_) {
    next = null;
  }
  if (!context.mounted) return;
  if (next != null) {
    _openHome(context, next);
  } else {
    Navigator.of(context, rootNavigator: true).pushAndRemoveUntil(
      MaterialPageRoute(builder: (_) => const LoginScreen()),
      (route) => false,
    );
  }
}

/// Gmail uslubidagi pastdan chiqadigan almashtirgich (AppBar avatari).
Future<void> showAccountSwitcherSheet(BuildContext context) {
  return showModalBottomSheet(
    context: context,
    isScrollControlled: true,
    builder: (sheetContext) => SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 10, 16, 16),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Center(
              child: Container(
                width: 40,
                height: 4,
                decoration: BoxDecoration(
                  color: Theme.of(sheetContext).colorScheme.outlineVariant,
                  borderRadius: BorderRadius.circular(999),
                ),
              ),
            ),
            const SizedBox(height: 16),
            Padding(
              padding: const EdgeInsets.only(left: 4, bottom: 12),
              child: Text('Akkauntlar',
                  style: Theme.of(sheetContext)
                      .textTheme
                      .titleLarge
                      ?.copyWith(fontWeight: FontWeight.w800)),
            ),
            AccountListPanel(
              // Pop the sheet first so the follow-up navigation/dialog isn't
              // stacked on top of it.
              beforeAction: () => Navigator.of(sheetContext).pop(),
              actionContext: context,
            ),
          ],
        ),
      ),
    ),
  );
}

/// Akkauntlar ro'yxati (joriysi belgilangan) + "Akkaunt qo'shish" +
/// "Chiqish"/"Hammasidan chiqish" - Sozlamalarda ham, avatar sheet'ida ham.
class AccountListPanel extends StatefulWidget {
  /// Called before any action (e.g. closing the bottom sheet).
  final VoidCallback? beforeAction;

  /// Context that outlives [beforeAction] (the sheet's own context dies when
  /// it's popped) - used for the navigation/dialogs that follow.
  final BuildContext? actionContext;

  const AccountListPanel({super.key, this.beforeAction, this.actionContext});

  @override
  State<AccountListPanel> createState() => _AccountListPanelState();
}

class _AccountListPanelState extends State<AccountListPanel> {
  late Future<List<SessionAccount>> _future = ApiClient.instance.getAccounts();

  BuildContext get _ctx => widget.actionContext ?? context;

  void _run(void Function(BuildContext ctx) action) {
    final ctx = _ctx;
    widget.beforeAction?.call();
    action(ctx);
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<List<SessionAccount>>(
      future: _future,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const SkeletonList(rows: 2);
        }
        if (snapshot.hasError) {
          return GlassContainer(
            padding: const EdgeInsets.all(16),
            child: Row(
              children: [
                const Expanded(
                    child: Text("Akkauntlar ro'yxatini yuklab bo'lmadi.")),
                TextButton(
                  onPressed: () => setState(
                      () => _future = ApiClient.instance.getAccounts()),
                  child: const Text('Qayta'),
                ),
              ],
            ),
          );
        }
        final accounts = snapshot.data!;
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            GlassContainer(
              padding: const EdgeInsets.symmetric(vertical: 6),
              child: Column(
                children: [
                  for (var i = 0; i < accounts.length; i++) ...[
                    if (i > 0)
                      Divider(
                          height: 1,
                          indent: 70,
                          color: Theme.of(context).colorScheme.outlineVariant),
                    _AccountRow(
                      account: accounts[i],
                      gradient: AppColors.gradientAt(i),
                      onTap: accounts[i].current
                          ? null
                          : () =>
                              _run((ctx) => switchToAccount(ctx, accounts[i])),
                    ),
                  ],
                  Divider(
                      height: 1,
                      indent: 70,
                      color: Theme.of(context).colorScheme.outlineVariant),
                  _ActionRow(
                    icon: Icons.person_add_alt_1_rounded,
                    color: Theme.of(context).colorScheme.primary,
                    label: "Akkaunt qo'shish",
                    onTap: () => _run(openAddAccount),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 12),
            GlassContainer(
              padding: const EdgeInsets.symmetric(vertical: 6),
              child: Column(
                children: [
                  _ActionRow(
                    icon: Icons.logout_rounded,
                    color: AppColors.expense,
                    label: accounts.length > 1
                        ? 'Joriy akkauntdan chiqish'
                        : 'Chiqish',
                    onTap: () => _run((ctx) => logoutAccount(ctx)),
                  ),
                  if (accounts.length > 1) ...[
                    Divider(
                        height: 1,
                        indent: 70,
                        color: Theme.of(context).colorScheme.outlineVariant),
                    _ActionRow(
                      icon: Icons.no_accounts_rounded,
                      color: AppColors.expense,
                      label: 'Hammasidan chiqish',
                      onTap: () => _run((ctx) => logoutAccount(ctx, all: true)),
                    ),
                  ],
                ],
              ),
            ),
          ],
        );
      },
    );
  }
}

class _AccountRow extends StatelessWidget {
  final SessionAccount account;
  final List<Color> gradient;
  final VoidCallback? onTap;

  const _AccountRow(
      {required this.account, required this.gradient, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final initial = account.displayName.isNotEmpty
        ? account.displayName[0].toUpperCase()
        : '?';
    return Pressable(
      onTap: onTap,
      pressedScale: 0.98,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        child: Row(
          children: [
            Container(
              width: 44,
              height: 44,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                gradient: LinearGradient(
                  colors: gradient,
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                ),
                border: account.current
                    ? Border.all(color: colorScheme.primary, width: 2.5)
                    : null,
              ),
              child: Text(initial,
                  style: const TextStyle(
                      color: Colors.white,
                      fontWeight: FontWeight.w800,
                      fontSize: 18)),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(account.displayName,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                          fontWeight: FontWeight.w700, fontSize: 15)),
                  const SizedBox(height: 2),
                  Text('@${account.login} · ${account.scopeLabel}',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                          fontSize: 12.5, color: colorScheme.onSurfaceVariant)),
                ],
              ),
            ),
            if (account.current)
              Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(
                  color: colorScheme.primary.withValues(alpha: 0.14),
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text('Faol',
                    style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: colorScheme.primary)),
              )
            else
              Icon(Icons.swap_horiz_rounded,
                  color: colorScheme.onSurfaceVariant),
          ],
        ),
      ),
    );
  }
}

class _ActionRow extends StatelessWidget {
  final IconData icon;
  final Color color;
  final String label;
  final VoidCallback onTap;

  const _ActionRow(
      {required this.icon,
      required this.color,
      required this.label,
      required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Pressable(
      onTap: onTap,
      pressedScale: 0.98,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        child: Row(
          children: [
            Container(
              width: 44,
              height: 44,
              decoration: BoxDecoration(
                color: color.withValues(alpha: 0.12),
                shape: BoxShape.circle,
              ),
              child: Icon(icon, color: color, size: 21),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Text(label,
                  style: TextStyle(
                      fontWeight: FontWeight.w700, fontSize: 15, color: color)),
            ),
          ],
        ),
      ),
    );
  }
}
