import 'package:flutter/material.dart';

import '../api_client.dart';
import '../format.dart';
import '../models/models.dart';
import '../theme.dart';
import '../widgets/effects.dart';
import '../widgets/stat_card.dart';

const _amountFormat = appAmountFormat;

class _DashboardData {
  final List<CashRegister> cashRegisters;
  final List<CashByRegion> cashByRegion;
  final Map<int, double?> ratesByCurrencyId;

  /// Kompaniyaning hisobot valyutasi nomi (`Dollar (USD)`, `So'm (UZS)`, ...).
  /// Null bo'lsa dollarga qaytiladi - serverdagi xatti-harakat bilan bir xil.
  final String? baseCurrencyName;
  final List<LivestockBirthAlert> birthAlerts;

  _DashboardData({
    required this.cashRegisters,
    required this.cashByRegion,
    required this.ratesByCurrencyId,
    required this.baseCurrencyName,
    required this.birthAlerts,
  });
}

/// `null` return means no rate is on file for that currency yet -
/// mirrors the web app's buildUsdConverter/formatUsd "Kurs yo'q" fallback.
double? _toBase(Map<int, double?> rates, double amount, int currencyId) {
  final rate = rates[currencyId];
  if (rate == null) return null;
  return amount * rate;
}

/// Dashboard: Kassalar qoldig'i - mirrors the web app's view-dashboard,
/// minus the today's-kirim/chiqim stat chips and So'nggi amaliyotlar list
/// (dropped as redundant with Hujjatlar). Moliyaviy balans (Aktiv/Passiv)
/// moved to Hisobotlar > Balans per user request.
class DashboardScreen extends StatefulWidget {
  const DashboardScreen({super.key});

  @override
  State<DashboardScreen> createState() => _DashboardScreenState();
}

class _DashboardScreenState extends State<DashboardScreen> {
  late Future<_DashboardData> _future;

  @override
  void initState() {
    super.initState();
    _future = _load();
  }

  Future<_DashboardData> _load() async {
    final cashRegistersFuture = ApiClient.instance.getCashRegisters();
    // Non-critical: if the rate lookup fails, totals just fall back to
    // "Kurs yo'q" instead of breaking the whole dashboard. The same goes for
    // the per-region breakdown and the profile - the register cards and their
    // sum are the part that must always render.
    final ratesFuture =
        ApiClient.instance.getExchangeRates().catchError((_) => <dynamic>[]);
    final byRegionFuture = ApiClient.instance
        .getCashByRegion()
        .catchError((_) => <CashByRegion>[]);
    final profileFuture =
        ApiClient.instance.checkSession().catchError((_) => null);
    final birthAlertsFuture = ApiClient.instance
        .getLivestockBirthAlerts()
        .catchError((_) => <LivestockBirthAlert>[]);
    final results = await Future.wait([
      cashRegistersFuture,
      ratesFuture,
      byRegionFuture,
      profileFuture,
      birthAlertsFuture,
    ]);
    final rates = <int, double?>{
      for (final row in (results[1] as List).cast<Map<String, dynamic>>())
        row['id'] as int:
            row['rate'] == null ? null : double.parse(row['rate'].toString())
    };
    // Passiv kassa Dashboardda hech qaerda ko'rinmasin (kartochkalarda ham,
    // jamida ham) - mirrors the web app's loadDashboardBalances.
    final activeCashRegisters =
        (results[0] as List<CashRegister>).where((c) => !c.isPassive).toList();
    return _DashboardData(
      cashRegisters: activeCashRegisters,
      cashByRegion: results[2] as List<CashByRegion>,
      ratesByCurrencyId: rates,
      baseCurrencyName: (results[3] as UserAccount?)?.baseCurrencyName,
      birthAlerts: results[4] as List<LivestockBirthAlert>,
    );
  }

  Widget _buildBirthAlerts(List<LivestockBirthAlert> alerts) {
    return Card(
      margin: const EdgeInsets.only(bottom: 16),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text("${alerts.length} ta qo'yning tug'ishi yaqin",
                style: const TextStyle(fontWeight: FontWeight.bold)),
            const SizedBox(height: 8),
            ...alerts.map((alert) {
              final daysText = alert.daysLeft > 0
                  ? '${alert.daysLeft} kun qoldi'
                  : alert.daysLeft == 0
                      ? 'Bugun'
                      : "${-alert.daysLeft} kun o'tdi";
              return Padding(
                padding: const EdgeInsets.symmetric(vertical: 3),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(
                          '${alert.eweTag} · ${alert.animalName} · ${alert.expectedBirthDate.split('-').reversed.join('.')}',
                          overflow: TextOverflow.ellipsis),
                    ),
                    const SizedBox(width: 8),
                    Text(daysText,
                        style: TextStyle(
                            fontWeight: FontWeight.w600,
                            color: alert.daysLeft > 0
                                ? Colors.orange
                                : Colors.red)),
                  ],
                ),
              );
            }),
          ],
        ),
      ),
    );
  }

  Future<void> _reload() async {
    setState(() {
      _future = _load();
    });
    await _future;
  }

  @override
  Widget build(BuildContext context) {
    return RefreshIndicator(
      onRefresh: _reload,
      child: FutureBuilder<_DashboardData>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) {
            return const _DashboardSkeleton();
          }
          if (snapshot.hasError) {
            return ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              children: [
                const SizedBox(height: 100),
                Center(
                    child:
                        Text('${snapshot.error}', textAlign: TextAlign.center)),
              ],
            );
          }
          final data = snapshot.data!;
          final total = data.cashRegisters.fold<double?>(
            0,
            (sum, row) {
              if (sum == null) return null;
              final value = _toBase(
                  data.ratesByCurrencyId, row.currentBalance, row.currencyId);
              return value == null ? null : sum + value;
            },
          );

          return ListView(
            physics: const AlwaysScrollableScrollPhysics(
                parent: BouncingScrollPhysics()),
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
            children: [
              FadeSlideIn(
                child: _HeroBalanceCard(
                  total: total,
                  registerCount: data.cashRegisters.length,
                  baseCurrencyName: data.baseCurrencyName,
                ),
              ),
              const SizedBox(height: 18),
              if (data.birthAlerts.isNotEmpty)
                FadeSlideIn(child: _buildBirthAlerts(data.birthAlerts)),
              if (data.cashRegisters.isEmpty)
                const _EmptyState(message: "Hozircha ma'lumot yo'q.")
              else ...[
                if (data.cashByRegion.isNotEmpty) ...[
                  FadeSlideIn(
                    child: GlassContainer(
                      padding: const EdgeInsets.fromLTRB(16, 14, 16, 6),
                      child: _CashByRegionCard(
                        rows: data.cashByRegion,
                        ratesByCurrencyId: data.ratesByCurrencyId,
                        baseCurrencyName: data.baseCurrencyName,
                      ),
                    ),
                  ),
                  const SizedBox(height: 22),
                ],
                const _SectionTitle("Kassalar bo'yicha"),
                const SizedBox(height: 10),
                GridView.builder(
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  itemCount: data.cashRegisters.length,
                  gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                    crossAxisCount: 2,
                    mainAxisSpacing: 14,
                    crossAxisSpacing: 14,
                    childAspectRatio: 1.25,
                  ),
                  itemBuilder: (context, index) {
                    final row = data.cashRegisters[index];
                    return FadeSlideIn(
                      child: Pressable(
                        onTap: () {},
                        child: GradientStatCard(
                          title: row.name,
                          amountValue: row.currentBalance,
                          formatAmount: _amountFormat.format,
                          subtitle: row.currencyName,
                          gradient: AppColors.gradientAt(index),
                          icon: Icons.point_of_sale_rounded,
                        ),
                      ),
                    );
                  },
                ),
              ],
            ],
          );
        },
      ),
    );
  }
}

/// Top-of-dashboard hero: the company-currency total of all active cash
/// registers, counting up on load, over the brand gradient with soft light
/// shapes and a glow.
class _HeroBalanceCard extends StatelessWidget {
  final double? total;
  final int registerCount;
  final String? baseCurrencyName;

  const _HeroBalanceCard({
    required this.total,
    required this.registerCount,
    required this.baseCurrencyName,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(28),
        boxShadow: [
          BoxShadow(
            color: AppColors.heroGradient.first.withValues(alpha: 0.45),
            blurRadius: 30,
            offset: const Offset(0, 14),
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
                right: -50,
                top: -60,
                child: _glow(190, const Color(0x5534D399)),
              ),
              Positioned(
                left: -40,
                bottom: -70,
                child: _glow(170, const Color(0x3322D3EE)),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(22, 20, 22, 22),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.all(8),
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.16),
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(
                                color: Colors.white.withValues(alpha: 0.25)),
                          ),
                          child: const Icon(
                              Icons.account_balance_wallet_rounded,
                              color: Colors.white,
                              size: 18),
                        ),
                        const SizedBox(width: 10),
                        Text(
                          'JAMI QOLDIQ',
                          style: TextStyle(
                            color: Colors.white.withValues(alpha: 0.85),
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                            letterSpacing: 1.2,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 16),
                    FittedBox(
                      fit: BoxFit.scaleDown,
                      alignment: Alignment.centerLeft,
                      child: AnimatedAmount(
                        value: total,
                        duration: const Duration(milliseconds: 1400),
                        format: (v) => formatBaseAmount(v, baseCurrencyName),
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 34,
                          fontWeight: FontWeight.w800,
                          letterSpacing: -0.8,
                        ),
                      ),
                    ),
                    const SizedBox(height: 14),
                    Container(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 12, vertical: 6),
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.14),
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(
                            color: Colors.white.withValues(alpha: 0.22)),
                      ),
                      child: Text(
                        '$registerCount ta faol kassa',
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _glow(double size, Color color) => Container(
        width: size,
        height: size,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          gradient: RadialGradient(colors: [color, color.withValues(alpha: 0)]),
        ),
      );
}

/// Loading placeholder shaped like the real dashboard (hero + 2x2 grid).
class _DashboardSkeleton extends StatelessWidget {
  const _DashboardSkeleton();

  @override
  Widget build(BuildContext context) {
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
      children: [
        Shimmer(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const SkeletonBox(height: 170, radius: 28),
              const SizedBox(height: 22),
              const SkeletonBox(width: 120, height: 12),
              const SizedBox(height: 12),
              for (var r = 0; r < 2; r++)
                const Padding(
                  padding: EdgeInsets.only(bottom: 14),
                  child: Row(
                    children: [
                      Expanded(child: SkeletonBox(height: 120, radius: 24)),
                      SizedBox(width: 14),
                      Expanded(child: SkeletonBox(height: 120, radius: 24)),
                    ],
                  ),
                ),
            ],
          ),
        ),
      ],
    );
  }
}

/// Kassa registri kompaniya darajasida yaratiladi, lekin pul aslida hujjat
/// yozilgan Hududda turadi - shuning uchun jami summa Filial -> Hudud ->
/// kassa+valyuta kesimida ochib ko'rsatiladi. Filial va Hudud qatorlari
/// darhol ko'rinadi ("pul qaysi hududda" degan savolga javob aynan shu
/// yerda), faqat eng ichki daraja (qaysi kassada) bosilganda ochiladi.
///
/// Hududga bog'lanmagan summalar (registrning o'z boshlang'ich qoldig'i,
/// hududsiz eski hujjatlar) "Hudud belgilanmagan" guruhida qoladi - guruhlar
/// yig'indisi yuqoridagi "Jami" bilan bir xil chiqishi kerak.
class _CashByRegionCard extends StatelessWidget {
  final List<CashByRegion> rows;
  final Map<int, double?> ratesByCurrencyId;
  final String? baseCurrencyName;

  const _CashByRegionCard({
    required this.rows,
    required this.ratesByCurrencyId,
    required this.baseCurrencyName,
  });

  /// Guruh ichida kursi topilmagan valyuta bo'lsa jami yig'ilmaydi - noto'g'ri
  /// raqam ko'rsatgandan ko'ra "Kurs yo'q" deyilgani ma'qul.
  String _groupTotal(List<CashByRegion> groupRows) {
    double total = 0;
    for (final row in groupRows) {
      final value = _toBase(ratesByCurrencyId, row.balance, row.currencyId);
      if (value == null) return "Kurs yo'q";
      total += value;
    }
    return formatBaseAmount(total, baseCurrencyName);
  }

  @override
  Widget build(BuildContext context) {
    // Administrator bir nechta kompaniyani birga ko'radi - bir xil nomli
    // filiallar ("Asosiy filial") aralashib ketmasligi uchun kompaniya nomi
    // ham qo'shiladi.
    final showCompanyName =
        rows.map((row) => row.companyId).toSet().length > 1;

    final branches = <String, _BranchGroup>{};
    for (final row in rows) {
      final branchKey = row.branchId?.toString() ?? 'none';
      final branch = branches.putIfAbsent(
        branchKey,
        () => _BranchGroup(
          label: row.branchId == null
              ? 'Hudud belgilanmagan'
              : showCompanyName && (row.companyName?.isNotEmpty ?? false)
                  ? '${row.companyName} · ${row.branchName ?? ''}'
                  : row.branchName ?? '',
        ),
      );
      branch.rows.add(row);
      final regionKey = row.regionId?.toString() ?? 'none';
      branch.regions
          .putIfAbsent(regionKey,
              () => _RegionGroup(label: row.regionName ?? 'Hudud belgilanmagan'))
          .rows
          .add(row);
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const _SectionTitle("Filial va hudud bo'yicha"),
        const SizedBox(height: 4),
        for (final branch in branches.values) ...[
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 6),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Expanded(
                  child: Text(branch.label,
                      style: const TextStyle(
                          fontSize: 13, fontWeight: FontWeight.w600)),
                ),
                Text(_groupTotal(branch.rows),
                    style: const TextStyle(
                        fontWeight: FontWeight.bold, fontSize: 13)),
              ],
            ),
          ),
          for (final region in branch.regions.values)
            Padding(
              padding: const EdgeInsets.only(left: 12),
              child: _RegionRow(
                label: region.label,
                total: _groupTotal(region.rows),
                rows: region.rows,
                ratesByCurrencyId: ratesByCurrencyId,
                baseCurrencyName: baseCurrencyName,
              ),
            ),
          // Only between branches - a trailing line under the last one just
          // looked like a stray border inside the glass panel.
          if (branch != branches.values.last) const Divider(height: 12),
        ],
      ],
    );
  }
}

class _BranchGroup {
  final String label;
  final List<CashByRegion> rows = [];
  final Map<String, _RegionGroup> regions = {};
  _BranchGroup({required this.label});
}

class _RegionGroup {
  final String label;
  final List<CashByRegion> rows = [];
  _RegionGroup({required this.label});
}

/// Bitta Hudud qatori - bosilganda o'sha hududdagi pul qaysi kassalarda
/// yotgani (har biri o'z valyutasida va kompaniya valyutasida) ochiladi.
class _RegionRow extends StatefulWidget {
  final String label;
  final String total;
  final List<CashByRegion> rows;
  final Map<int, double?> ratesByCurrencyId;
  final String? baseCurrencyName;

  const _RegionRow({
    required this.label,
    required this.total,
    required this.rows,
    required this.ratesByCurrencyId,
    required this.baseCurrencyName,
  });

  @override
  State<_RegionRow> createState() => _RegionRowState();
}

class _RegionRowState extends State<_RegionRow> {
  bool _expanded = false;

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        InkWell(
          onTap: () => setState(() => _expanded = !_expanded),
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 5),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Expanded(
                  child: Row(
                    children: [
                      Icon(
                          _expanded
                              ? Icons.expand_less_rounded
                              : Icons.expand_more_rounded,
                          size: 16),
                      const SizedBox(width: 2),
                      Expanded(
                          child: Text(widget.label,
                              style: const TextStyle(fontSize: 12.5))),
                    ],
                  ),
                ),
                Text(widget.total,
                    style: const TextStyle(
                        fontWeight: FontWeight.w600, fontSize: 12.5)),
              ],
            ),
          ),
        ),
        if (_expanded)
          Padding(
            padding: const EdgeInsets.only(left: 20, bottom: 4),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: widget.rows.map((row) {
                final value = _toBase(
                    widget.ratesByCurrencyId, row.balance, row.currencyId);
                return Padding(
                  padding: const EdgeInsets.symmetric(vertical: 2),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Expanded(
                        child: Text(
                            '${row.cashRegisterName} · ${row.currencyName}',
                            style: TextStyle(
                                fontSize: 11.5,
                                color: colorScheme.onSurfaceVariant)),
                      ),
                      Text(
                        value != null
                            ? '${_amountFormat.format(row.balance)} '
                                '(${formatBaseAmount(value, widget.baseCurrencyName)})'
                            : _amountFormat.format(row.balance),
                        style: const TextStyle(fontSize: 11.5),
                      ),
                    ],
                  ),
                );
              }).toList(),
            ),
          ),
      ],
    );
  }
}

class _SectionTitle extends StatelessWidget {
  final String text;
  const _SectionTitle(this.text);

  @override
  Widget build(BuildContext context) {
    return Text(
      text.toUpperCase(),
      style: TextStyle(
        fontSize: 11,
        fontWeight: FontWeight.w600,
        letterSpacing: 0.6,
        color: Theme.of(context).colorScheme.onSurfaceVariant,
      ),
    );
  }
}

class _EmptyState extends StatelessWidget {
  final String message;
  const _EmptyState({required this.message});

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    return Center(
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 30),
        child: Column(
          children: [
            Container(
              padding: const EdgeInsets.all(20),
              decoration: BoxDecoration(
                  color: colorScheme.primaryContainer, shape: BoxShape.circle),
              child: Icon(Icons.space_dashboard_rounded,
                  color: colorScheme.onPrimaryContainer, size: 36),
            ),
            const SizedBox(height: 16),
            Text(message,
                style: TextStyle(
                    color: colorScheme.onSurfaceVariant,
                    fontWeight: FontWeight.w600)),
          ],
        ),
      ),
    );
  }
}
