import 'package:flutter/material.dart';

import '../api_client.dart';
import '../format.dart';
import '../models/models.dart';
import '../theme.dart';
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
            return const Center(child: CircularProgressIndicator());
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

          return ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.all(16),
            children: [
              if (data.birthAlerts.isNotEmpty)
                _buildBirthAlerts(data.birthAlerts),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text("Kassalar qoldig'i",
                      style: Theme.of(context)
                          .textTheme
                          .titleMedium
                          ?.copyWith(fontWeight: FontWeight.bold)),
                  if (data.cashRegisters.isNotEmpty)
                    Text(
                      formatBaseAmount(
                        data.cashRegisters.fold<double?>(
                          0,
                          (sum, row) {
                            if (sum == null) return null;
                            final value = _toBase(data.ratesByCurrencyId,
                                row.currentBalance, row.currencyId);
                            return value == null ? null : sum + value;
                          },
                        ),
                        data.baseCurrencyName,
                      ),
                      style: TextStyle(
                          fontWeight: FontWeight.bold,
                          color: Theme.of(context).colorScheme.primary),
                    ),
                ],
              ),
              const SizedBox(height: 10),
              if (data.cashRegisters.isEmpty)
                const _EmptyState(message: "Hozircha ma'lumot yo'q.")
              else ...[
                if (data.cashByRegion.isNotEmpty) ...[
                  _CashByRegionCard(
                    rows: data.cashByRegion,
                    ratesByCurrencyId: data.ratesByCurrencyId,
                    baseCurrencyName: data.baseCurrencyName,
                  ),
                  const SizedBox(height: 18),
                ],
                const _SectionTitle("Kassalar bo'yicha"),
                const SizedBox(height: 10),
                GridView.builder(
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  itemCount: data.cashRegisters.length,
                  gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                    crossAxisCount: 2,
                    mainAxisSpacing: 12,
                    crossAxisSpacing: 12,
                    childAspectRatio: 1.3,
                  ),
                  itemBuilder: (context, index) {
                    final row = data.cashRegisters[index];
                    return GradientStatCard(
                      title: row.name,
                      amount: _amountFormat.format(row.currentBalance),
                      subtitle: row.currencyName,
                      gradient: AppColors.gradientAt(index),
                      icon: Icons.point_of_sale_rounded,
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
          const Divider(height: 12),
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
