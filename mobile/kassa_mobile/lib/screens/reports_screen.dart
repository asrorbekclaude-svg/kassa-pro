import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api_client.dart';
import '../format.dart';
import '../models/models.dart';
import '../search.dart';
import '../theme.dart';
import '../widgets/effects.dart';
import 'livestock_pedigree_screen.dart';

const _amountFormat = appAmountFormat;

const _productLedgerDocTypeLabels = {
  'goods-receipt': 'Mahsulot kirimi',
  'sale': 'Savdo',
  'livestock-product-expense': 'Partiyaga mahsulot xarajati',
};

const _cashLedgerDocTypeLabels = {
  'opening-balance': "Kassa qoldig'i",
  'kirim': 'Kirim',
  'chiqim': 'Chiqim',
};

class _ReportEntry {
  final String label;
  final String subtitle;
  final IconData icon;
  final Widget Function(UserAccount account) builder;
  const _ReportEntry(this.label, this.subtitle, this.icon, this.builder);
}

class _ReportSection {
  final String title;
  final List<_ReportEntry> reports;
  const _ReportSection(this.title, this.reports);
}

final _reportSections = [
  _ReportSection('Moliya', [
    _ReportEntry(
        'Balans',
        'Aktiv, passiv va foyda',
        Icons.account_balance_rounded,
        (account) => _FinancialBalanceTab(account: account)),
    _ReportEntry(
        'Kassa oqimi',
        "Kunlar bo'yicha kirim va chiqim",
        Icons.show_chart_rounded,
        (account) => _CashFlowTimelineTab(account: account)),
    _ReportEntry('Kontragent haqdorlik/qarzdorlik', "Kim kimga qancha qarz",
        Icons.people_alt_rounded, (_) => const _CounterpartyBalancesTab()),
  ]),
  _ReportSection("Hududlar", [
    _ReportEntry("Hudud bo'yicha kassa oqimi", "Har bir hudud kirim/chiqimi",
        Icons.map_rounded, (_) => const _RegionCashflowTab()),
    _ReportEntry('Hudud haqdorlik/qarzdorlik', 'Hududlararo hisob-kitob',
        Icons.compare_arrows_rounded, (_) => const _RegionBalancesTab()),
    _ReportEntry("Hudud bo'yicha kassa sverkasi", "Hudud kassalari harakati",
        Icons.fact_check_rounded, (_) => const _RegionReconciliationTab()),
  ]),
  _ReportSection('Mahsulot va kassa', [
    _ReportEntry("Mahsulot qoldig'i", 'Ombordagi qoldiq',
        Icons.inventory_2_rounded, (_) => const _ProductStockTab()),
    _ReportEntry('Mahsulot sverkasi', 'Mahsulot kirim-chiqim tarixi',
        Icons.receipt_long_rounded, (_) => const _ProductLedgerTab()),
    _ReportEntry('Kassa sverkasi', 'Kassa kirim-chiqim tarixi',
        Icons.point_of_sale_rounded, (_) => const _CashLedgerTab()),
  ]),
  _ReportSection('Chorvachilik', [
    _ReportEntry('Hayvonlar', "Har bir hayvon: tannarx, foyda, nechta tug'di",
        Icons.pets_rounded, (_) => const _AnimalsTab()),
    _ReportEntry("Ko'payish", "Qochirish, tug'ish va qo'zilar",
        Icons.child_friendly_rounded, (_) => const _BreedingTab()),
    _ReportEntry(
        'Shajara',
        "Qaysi qo'zi kimning bolasi: ona, ota, avlodi",
        Icons.account_tree_rounded,
        (account) => LivestockPedigreeTab(
            canEdit: account.isAdmin || account.canEditDocuments)),
    _ReportEntry('Partiya', "Partiyalar bo'yicha tannarx va xarajat",
        Icons.groups_rounded, (_) => const _LivestockBatchesTab()),
  ]),
];

/// Hisobotlar: bo'limlarga ajratilgan ro'yxat - bosilsa hisobot alohida
/// ekranda ochiladi (Ma'lumotlar/Hujjatlar bilan bir xil drill-down qolipi;
/// 12 ta yorliqni yon tomonga surish noqulay edi).
class ReportsScreen extends StatelessWidget {
  final UserAccount account;
  const ReportsScreen({super.key, required this.account});

  @override
  Widget build(BuildContext context) {
    var colorIndex = 0;
    return ListView(
      physics:
          const AlwaysScrollableScrollPhysics(parent: BouncingScrollPhysics()),
      padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
      children: [
        for (final section in _reportSections)
          GlassGroup(
            title: section.title,
            children: [
              for (final report in section.reports)
                GroupRow(
                  icon: report.icon,
                  gradient: AppColors.gradientAt(colorIndex++),
                  title: report.label,
                  subtitle: report.subtitle,
                  onTap: () => Navigator.of(context).push(MaterialPageRoute(
                    builder: (_) => Scaffold(
                      appBar: AppBar(title: Text(report.label)),
                      body: report.builder(account),
                    ),
                  )),
                ),
            ],
          ),
      ],
    );
  }
}

/// "Balans" - mirrors the web app's Hisobotlar > Balans tab one-for-one:
/// Kompaniya (required) / Filial / Hudud (optional, cascading) filters up
/// top, then Aktiv (7 rows) / Passiv (6 rows) columns where every row is
/// collapsible to show its underlying per-currency/per-kontragent/per-kassa/
/// per-investor breakdown, and finally the Aktiv/Passiv USD totals plus the
/// "Balans farqi" (net profit/loss) line.
class _FinancialBalanceTab extends StatefulWidget {
  final UserAccount account;
  const _FinancialBalanceTab({required this.account});

  @override
  State<_FinancialBalanceTab> createState() => _FinancialBalanceTabState();
}

class _FinancialBalanceTabState extends State<_FinancialBalanceTab>
    with AutomaticKeepAliveClientMixin {
  @override
  bool get wantKeepAlive => true;

  bool _filtersLoading = true;
  List<NamedItem> _companies = [];
  List<NamedItem> _branches = [];
  List<NamedItem> _regions = [];

  int? _companyId;
  int? _branchId;
  int? _regionId;

  /// Filters fold into one summary row so the report itself is on screen
  /// right away; tap to change Kompaniya/Filial/Hudud.
  bool _filtersOpen = false;

  String _nameOf(List<NamedItem> items, int? id) {
    if (id == null) return '';
    for (final item in items) {
      if (item.id == id) return item.name;
    }
    return '';
  }

  Future<
      ({
        FinancialBalanceReport report,
        Map<int, double?> ratesByCurrencyId
      })>? _future;

  @override
  void initState() {
    super.initState();
    _loadFilters();
  }

  Future<void> _loadFilters() async {
    try {
      final results = await Future.wait([
        ApiClient.instance.getLookup('companies'),
        ApiClient.instance.getLookup('branches'),
        ApiClient.instance.getLookup('regions'),
      ]);
      _companies = results[0];
      _branches = results[1];
      _regions = results[2];
      // Kompaniya/Filial/Hudud default to the logged-in user's own org, same
      // as the web app - the user can still change any of them afterwards.
      _companyId = widget.account.companyId;
      _branchId = widget.account.branchId;
      _regionId = widget.account.regionId;
    } catch (_) {
      // Leave lists empty; dropdowns will just show no options.
    } finally {
      if (mounted) {
        setState(() {
          _filtersLoading = false;
          if (_companyId != null) _future = _load();
        });
      }
    }
  }

  Future<({FinancialBalanceReport report, Map<int, double?> ratesByCurrencyId})>
      _load() async {
    final reportFuture = ApiClient.instance.getFinancialBalance(
        companyId: _companyId, branchId: _branchId, regionId: _regionId);
    // Non-critical: if the rate lookup fails, totals just fall back to
    // "Kurs yo'q" instead of breaking the whole tab.
    final ratesFuture =
        ApiClient.instance.getExchangeRates().catchError((_) => <dynamic>[]);
    final results = await Future.wait([reportFuture, ratesFuture]);
    final rates = <int, double?>{
      for (final row in (results[1] as List).cast<Map<String, dynamic>>())
        row['id'] as int:
            row['rate'] == null ? null : double.parse(row['rate'].toString())
    };
    return (
      report: results[0] as FinancialBalanceReport,
      ratesByCurrencyId: rates
    );
  }

  Future<void> _reload() async {
    if (_companyId == null) return;
    setState(() {
      _future = _load();
    });
    await _future;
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
    super.build(context);
    if (_filtersLoading) {
      return const SkeletonList();
    }
    return RefreshIndicator(
      onRefresh: _reload,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(
            parent: BouncingScrollPhysics()),
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
        children: [
          _buildFilterPanel(),
          const SizedBox(height: 16),
          if (_companyId == null)
            const Padding(
              padding: EdgeInsets.only(top: 60),
              child: Center(
                child: Text(
                  "Balansni ko'rish uchun avval Kompaniyani tanlang.",
                  textAlign: TextAlign.center,
                ),
              ),
            )
          else
            FutureBuilder(
              future: _future,
              builder: (context, snapshot) {
                if (snapshot.connectionState == ConnectionState.waiting) {
                  return const Padding(
                    padding: EdgeInsets.only(top: 8),
                    child: SkeletonList(),
                  );
                }
                if (snapshot.hasError) return _ErrorState(snapshot.error!);
                final data = snapshot.data!;
                return _FinancialBalanceCard(
                    report: data.report,
                    ratesByCurrencyId: data.ratesByCurrencyId);
              },
            ),
        ],
      ),
    );
  }

  Widget _buildFilterPanel() {
    final colorScheme = Theme.of(context).colorScheme;
    final summary = [
      _nameOf(_companies, _companyId),
      _nameOf(_branches, _branchId),
      _nameOf(_regions, _regionId),
    ].where((part) => part.isNotEmpty).join(' · ');
    return GlassContainer(
      radius: 20,
      shadow: false,
      child: Column(
        children: [
          InkWell(
            borderRadius: BorderRadius.circular(20),
            onTap: () => setState(() => _filtersOpen = !_filtersOpen),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
              child: Row(
                children: [
                  Icon(Icons.tune_rounded, color: colorScheme.primary),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Text(
                      summary.isEmpty ? 'Kompaniyani tanlang' : summary,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontWeight: FontWeight.w700),
                    ),
                  ),
                  AnimatedRotation(
                    turns: _filtersOpen ? 0.5 : 0,
                    duration: const Duration(milliseconds: 220),
                    child: Icon(Icons.expand_more_rounded,
                        color: colorScheme.onSurfaceVariant),
                  ),
                ],
              ),
            ),
          ),
          AnimatedSize(
            duration: const Duration(milliseconds: 260),
            curve: Curves.easeOutCubic,
            alignment: Alignment.topCenter,
            child: _filtersOpen || _companyId == null
                ? Padding(
                    padding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
                    child: _buildFilters(),
                  )
                : const SizedBox(width: double.infinity),
          ),
        ],
      ),
    );
  }

  Widget _buildFilters() {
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
              _regionId = null;
              _future = value == null ? null : _load();
            });
          },
        ),
        const SizedBox(height: 12),
        DropdownButtonFormField<int>(
          initialValue: _branchId,
          isExpanded: true,
          decoration: const InputDecoration(
              labelText: 'Filial (ixtiyoriy)',
              prefixIcon: Icon(Icons.store_mall_directory_rounded)),
          items: _filteredBranches
              .map((b) => DropdownMenuItem(value: b.id, child: Text(b.name)))
              .toList(),
          onChanged: _companyId == null
              ? null
              : (value) {
                  setState(() {
                    _branchId = value;
                    _regionId = null;
                    _future = _load();
                  });
                },
        ),
        const SizedBox(height: 12),
        DropdownButtonFormField<int>(
          initialValue: _regionId,
          isExpanded: true,
          decoration: const InputDecoration(
              labelText: 'Hudud (ixtiyoriy)',
              prefixIcon: Icon(Icons.map_rounded)),
          items: _filteredRegions
              .map((r) => DropdownMenuItem(value: r.id, child: Text(r.name)))
              .toList(),
          onChanged: _branchId == null
              ? null
              : (value) {
                  setState(() {
                    _regionId = value;
                    _future = _load();
                  });
                },
        ),
      ],
    );
  }
}

/// `null` return means no rate is on file for that currency yet - mirrors the
/// web app's buildUsdConverter/formatUsd "Kurs yo'q" fallback. Kurs allaqachon
/// KOMPANIYA valyutasiga nisbatan keladi (/api/exchange-rates uni serverda
/// hisoblab beradi), shuning uchun bu yerda valyutani qidirish shart emas.
double? _toUsd(Map<int, double?> rates, double amount, int currencyId) {
  final rate = rates[currencyId];
  if (rate == null) return null;
  return amount * rate;
}

/// Jami summalar kompaniyaning hisobot valyutasida ($ / so'm / kod) - dollar
/// qotirib yozilgan emas, sessiya profilidan olinadi.
String _formatUsd(double? amount) => formatBaseAmount(amount);

/// One underlying entry inside a collapsible balance row (a currency, a
/// kontragent, a kassa register or a stock source) - [currencyId] drives the
/// USD conversion, [label] is what's shown for that entry (currency name,
/// kontragent name, kassa register name, ...).
class _BalanceEntry {
  final int currencyId;
  final String label;
  final double amount;
  const _BalanceEntry(
      {required this.currencyId, required this.label, required this.amount});
}

/// Aktiv (7 rows) / Passiv (5 rows) columns, USD totals and the balance-diff
/// line beneath them - mirrors the web app's loadFinancialBalance.
class _FinancialBalanceCard extends StatelessWidget {
  final FinancialBalanceReport report;
  final Map<int, double?> ratesByCurrencyId;
  const _FinancialBalanceCard(
      {required this.report, required this.ratesByCurrencyId});

  List<_BalanceEntry> _counterpartyEntries(String type,
      {required bool receivable}) {
    return report.counterpartyRows
        .where((row) => row.counterpartyType == type)
        .where((row) => receivable ? row.balance > 0 : row.balance < 0)
        .map((row) => _BalanceEntry(
            currencyId: row.currencyId,
            label: row.counterpartyName,
            amount: receivable ? row.balance : -row.balance))
        .toList();
  }

  static const _stockSourceLabels = {
    'mahsulot': 'Mahsulot',
    'partiya': 'Partiya'
  };

  @override
  Widget build(BuildContext context) {
    final fixedAssetEntries = report.fixedAssetRows
        .where((r) => r.fixedAssets != 0)
        .map((r) => _BalanceEntry(
            currencyId: r.currencyId,
            label: r.currencyName,
            amount: r.fixedAssets))
        .toList();

    final stockEntries = report.stockRows
        .where((r) => r.stock != 0)
        .map((r) => _BalanceEntry(
            currencyId: r.currencyId,
            label:
                '${_stockSourceLabels[r.sourceType] ?? r.sourceType} (${r.currencyName})',
            amount: r.stock))
        .toList();

    final cashEntries = report.cashRegisterRows
        .where((r) => r.balance != 0)
        .map((r) => _BalanceEntry(
            currencyId: r.currencyId, label: r.name, amount: r.balance))
        .toList();

    // "Ustav" - server.js'dagi computeEquityComponents() natijasi
    // (taqsimlanmagan foyda/zarar, "Foyda taqsimoti" orqali investorlarga
    // chiqarilgan qism allaqachon ayirilgan holda). "Kapital kirim" bu yerda
    // YO'Q - u pastda "Investorlar kapitali" nomi bilan alohida qator
    // (web'dagi public/app.js'ning bir xil izohiga qarang).
    // "Ochilish qoldig'i" - "Boshlang'ich qoldiq" hujjatlarining Ustav
    // tarafidagi qarshi yozuvi (2026-10-20 da web bilan birga qaytarildi -
    // buni chiqarib tashlash "Balans farqi"ni doimiy, chalkash summaga
    // aylantirardi, ayniqsa amortizatsiya avtomatik hisobi o'chirilgandan
    // keyin kattalashib ketdi).
    // Bir nechta valyutada bir xil label ("Taqsimlanmagan zarar"/"Ochilish
    // qoldig'i") ikki marta takrorlanishi mumkin - "Ustav" bitta tekis
    // ro'yxat bo'lgani uchun (valyuta bo'yicha alohida sarlavha yo'q), bu
    // ikkita mustaqil valyutani BITTA guruh deb o'qib qo'yish xavfini
    // tug'diradi. Valyuta nomi qavs ichida qo'shiladi (web bilan bir xil).
    final openingEntries = report.openingRows
        .where((r) => r.opening != 0)
        .map((r) => _BalanceEntry(
            currencyId: r.currencyId,
            label:
                "Ochilish qoldig'i${r.currencyName.isNotEmpty ? ' (${r.currencyName})' : ''}",
            amount: r.opening))
        .toList();
    final profitEntries = [
      ...openingEntries,
      ...report.profitRows.where((r) => r.profit != 0).map((r) => _BalanceEntry(
          currencyId: r.currencyId,
          label:
              '${r.profit < 0 ? 'Taqsimlanmagan zarar' : 'Taqsimlanmagan foyda'}${r.currencyName.isNotEmpty ? ' (${r.currencyName})' : ''}',
          amount: r.profit)),
    ];

    // "Investorlar kapitali" - "Investorlarga qarzimiz" (foyda ulushi)dan
    // ATAYIN alohida: bu yerdagi summa qulflangan investitsiya, faqat
    // "Investor to'lovi"da to'lov turi 'kapital' bo'lganda kamayadi.
    final investorCapitalEntries = report.investorCapitalRows
        .where((r) => r.capital != 0)
        .map((r) => _BalanceEntry(
            currencyId: r.currencyId, label: r.investorName, amount: r.capital))
        .toList();

    final aktivRowsData = <(String, List<_BalanceEntry>)>[
      ('Asosiy vositalar', fixedAssetEntries),
      ('Ombor qoldiqlari', stockEntries),
      ('Kassa', cashEntries),
      (
        'Ta‘minotchilardan haqqimiz',
        _counterpartyEntries('supplier', receivable: true)
      ),
      (
        'Mijozlardan haqqimiz',
        _counterpartyEntries('customer', receivable: true)
      ),
      (
        'Jismoniy shaxslardan haqqimiz',
        _counterpartyEntries('individual', receivable: true)
      ),
      (
        'Investorlardan haqqimiz',
        _counterpartyEntries('investor', receivable: true)
      ),
    ];
    final passivRowsData = <(String, List<_BalanceEntry>)>[
      ('Ustav', profitEntries),
      (
        'Ta‘minotchilardan qarzimiz',
        _counterpartyEntries('supplier', receivable: false)
      ),
      (
        'Mijozlardan qarzimiz',
        _counterpartyEntries('customer', receivable: false)
      ),
      (
        'Jismoniy shaxslardan qarzimiz',
        _counterpartyEntries('individual', receivable: false)
      ),
      (
        'Investorlarga qarzimiz',
        _counterpartyEntries('investor', receivable: false)
      ),
      ('Investorlar kapitali', investorCapitalEntries),
    ];

    double aktivTotal = 0;
    double passivTotal = 0;
    bool hasRate = false;
    for (final row in report.rows) {
      final cashReceivable = row.cash + row.stock + row.receivable;
      final aktivUsd =
          _toUsd(ratesByCurrencyId, cashReceivable, row.currencyId);
      final passivUsd = _toUsd(ratesByCurrencyId, row.payable, row.currencyId);
      if (aktivUsd != null) {
        aktivTotal += aktivUsd;
        hasRate = true;
      }
      if (passivUsd != null) {
        passivTotal += passivUsd;
        hasRate = true;
      }
    }
    for (final row in report.fixedAssetRows) {
      final usd = _toUsd(ratesByCurrencyId, row.fixedAssets, row.currencyId);
      if (usd != null) {
        aktivTotal += usd;
        hasRate = true;
      }
    }
    for (final row in report.profitRows) {
      final usd = _toUsd(ratesByCurrencyId, row.profit, row.currencyId);
      if (usd != null) {
        passivTotal += usd;
        hasRate = true;
      }
    }
    for (final row in report.openingRows) {
      final usd = _toUsd(ratesByCurrencyId, row.opening, row.currencyId);
      if (usd != null) {
        passivTotal += usd;
        hasRate = true;
      }
    }
    for (final row in report.investorCapitalRows) {
      final usd = _toUsd(ratesByCurrencyId, row.capital, row.currencyId);
      if (usd != null) {
        passivTotal += usd;
        hasRate = true;
      }
    }

    // Ustav to'liq hisoblangandan keyin Aktiv = Passiv bo'lishi kerak, ya'ni
    // bu farq NOL. Nol bo'lmasa - bu foyda emas, hisobga olinmay qolgan summa,
    // ya'ni haqiqiy xato belgisi (web'dagi .balance-diff-warning bilan bir xil).
    final balanceDiff = aktivTotal - passivTotal;
    final isBalanced = balanceDiff.abs() < 0.01;

    final aktivRows = [
      for (final row in aktivRowsData)
        _BalanceRowData.compute(row.$1, row.$2, ratesByCurrencyId),
    ];
    final passivRows = [
      for (final row in passivRowsData)
        _BalanceRowData.compute(row.$1, row.$2, ratesByCurrencyId),
    ];

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        FadeSlideIn(
          child: _BalanceHero(
            aktivTotal: hasRate ? aktivTotal : null,
            passivTotal: hasRate ? passivTotal : null,
            isBalanced: isBalanced,
            balanceDiff: balanceDiff,
          ),
        ),
        const SizedBox(height: 18),
        FadeSlideIn(
          child: _BalanceSide(
            title: 'Aktiv',
            subtitle: 'Kompaniya egalik qiladigan mablag\'lar',
            icon: Icons.trending_up_rounded,
            gradient: AppColors.incomeGradient,
            total: hasRate ? aktivTotal : null,
            rows: aktivRows,
          ),
        ),
        const SizedBox(height: 16),
        FadeSlideIn(
          child: _BalanceSide(
            title: 'Passiv',
            subtitle: 'Manbalar va majburiyatlar',
            icon: Icons.account_balance_rounded,
            gradient: const [Color(0xFFC2410C), Color(0xFFFB923C)],
            total: hasRate ? passivTotal : null,
            rows: passivRows,
          ),
        ),
      ],
    );
  }
}

/// Category icon + color for each Aktiv/Passiv line - the same line always
/// gets the same color in the composition bar, its dot and its share bar.
const _balanceRowStyles = <String, (IconData, Color)>{
  'Asosiy vositalar': (
    Icons.precision_manufacturing_rounded,
    Color(0xFF6366F1)
  ),
  'Ombor qoldiqlari': (Icons.inventory_2_rounded, Color(0xFFF59E0B)),
  'Kassa': (Icons.account_balance_wallet_rounded, Color(0xFF10B981)),
  'Ta‘minotchilardan haqqimiz': (
    Icons.local_shipping_rounded,
    Color(0xFF0EA5E9)
  ),
  'Mijozlardan haqqimiz': (Icons.storefront_rounded, Color(0xFFEC4899)),
  'Jismoniy shaxslardan haqqimiz': (Icons.person_rounded, Color(0xFF8B5CF6)),
  'Investorlardan haqqimiz': (Icons.diversity_3_rounded, Color(0xFF14B8A6)),
  'Ustav': (Icons.gavel_rounded, Color(0xFF64748B)),
  'Ta‘minotchilardan qarzimiz': (
    Icons.local_shipping_rounded,
    Color(0xFF0EA5E9)
  ),
  'Mijozlardan qarzimiz': (Icons.storefront_rounded, Color(0xFFEC4899)),
  'Jismoniy shaxslardan qarzimiz': (Icons.person_rounded, Color(0xFF8B5CF6)),
  'Investorlarga qarzimiz': (Icons.diversity_3_rounded, Color(0xFF14B8A6)),
  'Investorlar kapitali': (Icons.savings_rounded, Color(0xFFF97316)),
};

/// One Aktiv/Passiv line with its company-currency total precomputed
/// ([total] is null when some entry's currency has no rate yet).
class _BalanceRowData {
  final String label;
  final List<_BalanceEntry> entries;
  final double? total;
  final IconData icon;
  final Color color;
  final Map<int, double?> rates;

  const _BalanceRowData(
      this.label, this.entries, this.total, this.icon, this.color, this.rates);

  factory _BalanceRowData.compute(
      String label, List<_BalanceEntry> entries, Map<int, double?> rates) {
    double? total = 0;
    for (final entry in entries) {
      final converted = _toUsd(rates, entry.amount, entry.currencyId);
      if (converted == null) {
        total = null;
        break;
      }
      total = total! + converted;
    }
    final style = _balanceRowStyles[label] ??
        (Icons.circle_rounded, const Color(0xFF64748B));
    return _BalanceRowData(label, entries, total, style.$1, style.$2, rates);
  }

  bool get isZero => entries.isEmpty || (total != null && total!.abs() < 0.005);

  /// Collapsed amount: company-currency total, or the raw single amount when
  /// a rate is missing (mirrors the web app's collapsibleBalanceRowHtml).
  String get amountText => total != null
      ? _formatUsd(total)
      : entries.isEmpty
          ? '0'
          : _amountFormat.format(entries.first.amount);
}

/// Top summary: Aktiv and Passiv totals counting up side by side over the
/// brand gradient, plus a status pill - green "Aktiv = Passiv" when the books
/// balance, red with the unaccounted difference when they don't.
class _BalanceHero extends StatelessWidget {
  final double? aktivTotal;
  final double? passivTotal;
  final bool isBalanced;
  final double balanceDiff;

  const _BalanceHero({
    required this.aktivTotal,
    required this.passivTotal,
    required this.isBalanced,
    required this.balanceDiff,
  });

  Widget _figure(String label, double? value, IconData icon) {
    return Expanded(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(icon, size: 15, color: Colors.white.withValues(alpha: 0.8)),
              const SizedBox(width: 6),
              Text(label,
                  style: TextStyle(
                      color: Colors.white.withValues(alpha: 0.85),
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                      letterSpacing: 1.1)),
            ],
          ),
          const SizedBox(height: 8),
          FittedBox(
            fit: BoxFit.scaleDown,
            alignment: Alignment.centerLeft,
            child: value == null
                ? const Text("Kurs yo'q",
                    style: TextStyle(
                        color: Colors.white,
                        fontSize: 22,
                        fontWeight: FontWeight.w800))
                : AnimatedAmount(
                    value: value,
                    duration: const Duration(milliseconds: 1300),
                    format: _formatUsd,
                    style: const TextStyle(
                        color: Colors.white,
                        fontSize: 26,
                        fontWeight: FontWeight.w800,
                        letterSpacing: -0.5),
                  ),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final hasRate = aktivTotal != null;
    return Container(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(28),
        boxShadow: [
          BoxShadow(
            color: AppColors.heroGradient.first.withValues(alpha: 0.42),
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
                right: -50,
                top: -60,
                child: Container(
                  width: 180,
                  height: 180,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: Colors.white.withValues(alpha: 0.07),
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 18, 20, 18),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    IntrinsicHeight(
                      child: Row(
                        children: [
                          _figure(
                              'AKTIV', aktivTotal, Icons.trending_up_rounded),
                          VerticalDivider(
                              width: 28,
                              thickness: 1,
                              color: Colors.white.withValues(alpha: 0.25)),
                          _figure('PASSIV', passivTotal,
                              Icons.account_balance_rounded),
                        ],
                      ),
                    ),
                    if (hasRate) ...[
                      const SizedBox(height: 16),
                      Container(
                        padding: const EdgeInsets.symmetric(
                            horizontal: 12, vertical: 8),
                        decoration: BoxDecoration(
                          color: isBalanced
                              ? Colors.white.withValues(alpha: 0.16)
                              : const Color(0xFFDC2626).withValues(alpha: 0.85),
                          borderRadius: BorderRadius.circular(999),
                          border: Border.all(
                              color: Colors.white.withValues(alpha: 0.28)),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Icon(
                                isBalanced
                                    ? Icons.verified_rounded
                                    : Icons.warning_amber_rounded,
                                size: 17,
                                color: Colors.white),
                            const SizedBox(width: 6),
                            Flexible(
                              child: Text(
                                isBalanced
                                    ? "Balans to'g'ri: Aktiv = Passiv"
                                    : 'Farq: ${_formatUsd(balanceDiff)} '
                                        '(hisobga olinmagan)',
                                style: const TextStyle(
                                    color: Colors.white,
                                    fontWeight: FontWeight.w700,
                                    fontSize: 12.5),
                              ),
                            ),
                          ],
                        ),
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

/// One side of the balance (Aktiv or Passiv): header with total and a
/// colored composition bar, then each non-zero line with its share; lines
/// that are zero are folded into one "N ta modda 0 ga teng" row at the end.
class _BalanceSide extends StatefulWidget {
  final String title;
  final String subtitle;
  final IconData icon;
  final List<Color> gradient;
  final double? total;
  final List<_BalanceRowData> rows;

  const _BalanceSide({
    required this.title,
    required this.subtitle,
    required this.icon,
    required this.gradient,
    required this.total,
    required this.rows,
  });

  @override
  State<_BalanceSide> createState() => _BalanceSideState();
}

class _BalanceSideState extends State<_BalanceSide> {
  bool _showZero = false;

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    // Darker end of the gradient reads on light glass, the lighter end on
    // dark glass - the dark green title was hard to read in dark mode.
    final accent = Theme.of(context).brightness == Brightness.dark
        ? widget.gradient.last
        : widget.gradient.first;
    final nonZero = widget.rows.where((r) => !r.isZero).toList();
    final zero = widget.rows.where((r) => r.isZero).toList();
    // Shares use absolute values so a negative line (e.g. Ustav with a loss)
    // still shows how big it is relative to the rest.
    final absSum =
        nonZero.fold<double>(0, (sum, r) => sum + (r.total?.abs() ?? 0));

    return GlassContainer(
      radius: 24,
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              GradientIconBadge(
                  icon: widget.icon, gradient: widget.gradient, size: 44),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(widget.title,
                        style: TextStyle(
                            fontSize: 18,
                            fontWeight: FontWeight.w800,
                            color: accent)),
                    Text(widget.subtitle,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                            fontSize: 12, color: colorScheme.onSurfaceVariant)),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              FittedBox(
                fit: BoxFit.scaleDown,
                child: widget.total == null
                    ? const Text("Kurs yo'q",
                        style: TextStyle(fontWeight: FontWeight.w800))
                    : AnimatedAmount(
                        value: widget.total,
                        format: _formatUsd,
                        style: TextStyle(
                            fontSize: 18,
                            fontWeight: FontWeight.w800,
                            color: accent),
                      ),
              ),
            ],
          ),
          if (absSum > 0) ...[
            const SizedBox(height: 14),
            _CompositionBar(rows: nonZero, absSum: absSum),
          ],
          const SizedBox(height: 6),
          for (final row in nonZero)
            _BalanceLine(
                row: row,
                share: absSum > 0 && row.total != null
                    ? row.total!.abs() / absSum
                    : null),
          if (zero.isNotEmpty) ...[
            Divider(height: 14, color: colorScheme.outlineVariant),
            InkWell(
              borderRadius: BorderRadius.circular(12),
              onTap: () => setState(() => _showZero = !_showZero),
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 8),
                child: Row(
                  children: [
                    Icon(Icons.remove_circle_outline_rounded,
                        size: 18, color: colorScheme.onSurfaceVariant),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Text('${zero.length} ta modda 0 ga teng',
                          style: TextStyle(
                              fontWeight: FontWeight.w600,
                              color: colorScheme.onSurfaceVariant)),
                    ),
                    AnimatedRotation(
                      turns: _showZero ? 0.5 : 0,
                      duration: const Duration(milliseconds: 220),
                      child: Icon(Icons.expand_more_rounded,
                          color: colorScheme.onSurfaceVariant),
                    ),
                  ],
                ),
              ),
            ),
            AnimatedSize(
              duration: const Duration(milliseconds: 260),
              curve: Curves.easeOutCubic,
              alignment: Alignment.topCenter,
              child: _showZero
                  ? Column(
                      children: [
                        for (final row in zero)
                          Opacity(
                            opacity: 0.6,
                            child: Padding(
                              padding: const EdgeInsets.symmetric(vertical: 7),
                              child: Row(
                                children: [
                                  Icon(row.icon, size: 18, color: row.color),
                                  const SizedBox(width: 10),
                                  Expanded(child: Text(row.label)),
                                  const Text('0',
                                      style: TextStyle(
                                          fontWeight: FontWeight.w700)),
                                ],
                              ),
                            ),
                          ),
                      ],
                    )
                  : const SizedBox(width: double.infinity),
            ),
          ],
        ],
      ),
    );
  }
}

/// Horizontal stacked bar: each non-zero line's share in its own color,
/// growing in from the left on first show.
class _CompositionBar extends StatelessWidget {
  final List<_BalanceRowData> rows;
  final double absSum;
  const _CompositionBar({required this.rows, required this.absSum});

  @override
  Widget build(BuildContext context) {
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: 1),
      duration: const Duration(milliseconds: 900),
      curve: Curves.easeOutCubic,
      builder: (context, t, _) => ClipRRect(
        borderRadius: BorderRadius.circular(999),
        child: SizedBox(
          height: 10,
          child: Row(
            children: [
              for (final row in rows)
                if (row.total != null && row.total!.abs() > 0)
                  Expanded(
                    flex: (row.total!.abs() / absSum * 1000 * t)
                        .round()
                        .clamp(1, 1000),
                    child: Container(
                      margin: const EdgeInsets.only(right: 2),
                      color: row.color,
                    ),
                  ),
              Expanded(
                flex: ((1 - t) * 1000).round().clamp(0, 1000),
                child: const SizedBox(),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// One non-zero Aktiv/Passiv line: color icon, label, amount, share bar;
/// tap to expand the underlying entries (each in its own currency plus the
/// company-currency conversion).
class _BalanceLine extends StatefulWidget {
  final _BalanceRowData row;
  final double? share;
  const _BalanceLine({required this.row, required this.share});

  @override
  State<_BalanceLine> createState() => _BalanceLineState();
}

class _BalanceLineState extends State<_BalanceLine> {
  bool _expanded = false;

  @override
  Widget build(BuildContext context) {
    final row = widget.row;
    final colorScheme = Theme.of(context).colorScheme;
    final negative = (row.total ?? 0) < 0;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        InkWell(
          borderRadius: BorderRadius.circular(14),
          onTap: () => setState(() => _expanded = !_expanded),
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 10),
            child: Row(
              children: [
                Container(
                  width: 38,
                  height: 38,
                  decoration: BoxDecoration(
                    color: row.color.withValues(alpha: 0.15),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Icon(row.icon, size: 19, color: row.color),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Expanded(
                            child: Text(row.label,
                                style: const TextStyle(
                                    fontWeight: FontWeight.w700,
                                    fontSize: 14.5)),
                          ),
                          const SizedBox(width: 8),
                          Text(row.amountText,
                              style: TextStyle(
                                  fontWeight: FontWeight.w800,
                                  fontSize: 14.5,
                                  color: negative
                                      ? AppColors.expense
                                      : colorScheme.onSurface)),
                        ],
                      ),
                      const SizedBox(height: 6),
                      Row(
                        children: [
                          Expanded(
                            child: ClipRRect(
                              borderRadius: BorderRadius.circular(999),
                              child: TweenAnimationBuilder<double>(
                                tween: Tween(begin: 0, end: widget.share ?? 0),
                                duration: const Duration(milliseconds: 900),
                                curve: Curves.easeOutCubic,
                                builder: (context, value, _) =>
                                    LinearProgressIndicator(
                                  value: value,
                                  minHeight: 5,
                                  color: row.color,
                                  backgroundColor:
                                      row.color.withValues(alpha: 0.12),
                                ),
                              ),
                            ),
                          ),
                          const SizedBox(width: 8),
                          SizedBox(
                            width: 40,
                            child: Text(
                              widget.share == null
                                  ? ''
                                  : '${(widget.share! * 100).round()}%',
                              textAlign: TextAlign.right,
                              style: TextStyle(
                                  fontSize: 11.5,
                                  fontWeight: FontWeight.w700,
                                  color: colorScheme.onSurfaceVariant),
                            ),
                          ),
                          AnimatedRotation(
                            turns: _expanded ? 0.5 : 0,
                            duration: const Duration(milliseconds: 220),
                            child: Icon(Icons.expand_more_rounded,
                                size: 20, color: colorScheme.onSurfaceVariant),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
        AnimatedSize(
          duration: const Duration(milliseconds: 260),
          curve: Curves.easeOutCubic,
          alignment: Alignment.topCenter,
          child: !_expanded
              ? const SizedBox(width: double.infinity)
              : Container(
                  margin: const EdgeInsets.only(left: 50, bottom: 8),
                  padding:
                      const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                  decoration: BoxDecoration(
                    color: row.color.withValues(alpha: 0.08),
                    borderRadius: BorderRadius.circular(14),
                    border:
                        Border(left: BorderSide(color: row.color, width: 3)),
                  ),
                  child: Column(
                    children: [
                      for (final entry in row.entries)
                        _BalanceEntryLine(
                          entry: entry,
                          converted:
                              _toUsd(row.rates, entry.amount, entry.currencyId),
                        ),
                    ],
                  ),
                ),
        ),
      ],
    );
  }
}

class _BalanceEntryLine extends StatelessWidget {
  final _BalanceEntry entry;
  final double? converted;
  const _BalanceEntryLine({required this.entry, required this.converted});

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(
            child: Text(entry.label,
                style: TextStyle(
                    fontSize: 13, color: colorScheme.onSurfaceVariant)),
          ),
          const SizedBox(width: 8),
          Column(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Text(_amountFormat.format(entry.amount),
                  style: const TextStyle(
                      fontSize: 13, fontWeight: FontWeight.w700)),
              if (converted != null)
                Text(_formatUsd(converted!),
                    style: TextStyle(
                        fontSize: 11.5, color: colorScheme.onSurfaceVariant)),
            ],
          ),
        ],
      ),
    );
  }
}

class _EmptyState extends StatelessWidget {
  const _EmptyState();

  @override
  Widget build(BuildContext context) {
    return ListView(
      children: const [
        Padding(
          padding: EdgeInsets.only(top: 120),
          child: Center(child: Text("Hozircha ma'lumot yo'q.")),
        ),
      ],
    );
  }
}

class _ErrorState extends StatelessWidget {
  final Object error;
  const _ErrorState(this.error);

  @override
  Widget build(BuildContext context) {
    return ListView(
      children: [
        const SizedBox(height: 100),
        Center(child: Text('$error', textAlign: TextAlign.center)),
      ],
    );
  }
}

/// Small "label: value" chip used for Kirim/Chiqim/Qoldiq and
/// Haqdorlik/Qarzdorlik figures - color-codes each figure the same way the
/// web app's .region-balance-figure classes do.
class _Figure extends StatelessWidget {
  final String label;
  final double value;
  final Color color;

  const _Figure(
      {required this.label, required this.value, required this.color});

  @override
  Widget build(BuildContext context) {
    return Text.rich(
      TextSpan(
        children: [
          TextSpan(
            text: '$label: ',
            style: TextStyle(
                color: Theme.of(context).colorScheme.onSurfaceVariant,
                fontSize: 12,
                fontWeight: FontWeight.w600),
          ),
          TextSpan(
            text: _amountFormat.format(value),
            style: TextStyle(
                color: color, fontSize: 12, fontWeight: FontWeight.bold),
          ),
        ],
      ),
    );
  }
}

/// "22.07.2026" for kunlik, "07.2026" for oylik - mirrors the web app's
/// cashFlowPeriodLabel (app.js).
String _cashFlowPeriodLabel(DateTime period, String granularity) {
  if (granularity == 'day') return DateFormat('dd.MM.yyyy').format(period);
  return DateFormat('MM.yyyy').format(period);
}

/// "Kassa oqimi" (vaqt bo'yicha) - mirrors the web app's Hisobotlar > Kassa
/// oqimi subtab: Kompaniya (majburiy) / Filial / Hudud kaskadi + sana
/// oralig'i + Oylik/Kunlik almashtirgich, so'ng har valyuta uchun alohida
/// Kirim/Chiqim bar-diagramma va davrlar ro'yxati. No opening balance here -
/// this is a period flow, not the running-balance snapshot [_RegionCashflowTab]
/// already shows.
class _CashFlowTimelineTab extends StatefulWidget {
  final UserAccount account;
  const _CashFlowTimelineTab({required this.account});

  @override
  State<_CashFlowTimelineTab> createState() => _CashFlowTimelineTabState();
}

class _CashFlowTimelineTabState extends State<_CashFlowTimelineTab>
    with AutomaticKeepAliveClientMixin {
  @override
  bool get wantKeepAlive => true;

  static final _displayDateFormat = DateFormat('dd.MM.yyyy');
  static final _apiDateFormat = DateFormat('yyyy-MM-dd');

  bool _filtersLoading = true;
  List<NamedItem> _companies = [];
  List<NamedItem> _branches = [];
  List<NamedItem> _regions = [];

  int? _companyId;
  int? _branchId;
  int? _regionId;
  String _granularity = 'month';
  DateTime? _from;
  DateTime? _to;

  Future<List<CashFlowPoint>>? _future;

  @override
  void initState() {
    super.initState();
    _loadFilters();
  }

  Future<void> _loadFilters() async {
    try {
      final results = await Future.wait([
        ApiClient.instance.getLookup('companies'),
        ApiClient.instance.getLookup('branches'),
        ApiClient.instance.getLookup('regions'),
      ]);
      _companies = results[0];
      _branches = results[1];
      _regions = results[2];
      _companyId = widget.account.companyId;
      _branchId = widget.account.branchId;
      _regionId = widget.account.regionId;
    } catch (_) {
      // Leave lists empty; dropdowns will just show no options.
    } finally {
      if (mounted) {
        setState(() {
          _filtersLoading = false;
          if (_companyId != null) _future = _load();
        });
      }
    }
  }

  Future<List<CashFlowPoint>> _load() {
    return ApiClient.instance.getCashFlowTimeline(
      companyId: _companyId!,
      branchId: _branchId,
      regionId: _regionId,
      granularity: _granularity,
      from: _from == null ? null : _apiDateFormat.format(_from!),
      to: _to == null ? null : _apiDateFormat.format(_to!),
    );
  }

  Future<void> _reload() async {
    if (_companyId == null) return;
    setState(() => _future = _load());
    await _future;
  }

  List<NamedItem> get _filteredBranches {
    if (_companyId == null) return const [];
    return _branches.where((b) => b.parentId == _companyId).toList();
  }

  List<NamedItem> get _filteredRegions {
    if (_branchId == null) return const [];
    return _regions.where((r) => r.parentId == _branchId).toList();
  }

  Future<void> _pickFrom() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _from ?? DateTime.now(),
      firstDate: DateTime(2020),
      lastDate: DateTime(2100),
    );
    if (picked != null) {
      setState(() {
        _from = picked;
        _future = _load();
      });
    }
  }

  Future<void> _pickTo() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _to ?? DateTime.now(),
      firstDate: DateTime(2020),
      lastDate: DateTime(2100),
    );
    if (picked != null) {
      setState(() {
        _to = picked;
        _future = _load();
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    if (_filtersLoading) {
      return const SkeletonList();
    }
    return RefreshIndicator(
      onRefresh: _reload,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          _buildFilters(),
          const SizedBox(height: 16),
          if (_companyId == null)
            const Padding(
              padding: EdgeInsets.only(top: 60),
              child: Center(
                child: Text(
                  "Kassa oqimini ko'rish uchun avval Kompaniyani tanlang.",
                  textAlign: TextAlign.center,
                ),
              ),
            )
          else
            FutureBuilder<List<CashFlowPoint>>(
              future: _future,
              builder: (context, snapshot) {
                if (snapshot.connectionState == ConnectionState.waiting) {
                  return const Padding(
                    padding: EdgeInsets.only(top: 8),
                    child: SkeletonList(),
                  );
                }
                if (snapshot.hasError) return _ErrorState(snapshot.error!);
                final points = snapshot.data ?? [];
                if (points.isEmpty) {
                  return const Padding(
                    padding: EdgeInsets.only(top: 60),
                    child: Center(child: Text("Hozircha ma'lumot yo'q.")),
                  );
                }
                return _CashFlowResult(
                    points: points, granularity: _granularity);
              },
            ),
        ],
      ),
    );
  }

  Widget _dateField({
    required String label,
    required DateTime? value,
    required VoidCallback onTap,
    required VoidCallback onClear,
  }) {
    return InkWell(
      onTap: onTap,
      child: InputDecorator(
        decoration: InputDecoration(
          labelText: label,
          prefixIcon: const Icon(Icons.calendar_today_rounded),
          suffixIcon: value == null
              ? null
              : IconButton(
                  icon: const Icon(Icons.close_rounded, size: 18),
                  onPressed: onClear,
                ),
        ),
        child: Text(
            value == null ? 'Tanlanmagan' : _displayDateFormat.format(value)),
      ),
    );
  }

  Widget _buildFilters() {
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
              _regionId = null;
              _future = value == null ? null : _load();
            });
          },
        ),
        const SizedBox(height: 12),
        DropdownButtonFormField<int>(
          initialValue: _branchId,
          isExpanded: true,
          decoration: const InputDecoration(
              labelText: 'Filial (ixtiyoriy)',
              prefixIcon: Icon(Icons.store_mall_directory_rounded)),
          items: _filteredBranches
              .map((b) => DropdownMenuItem(value: b.id, child: Text(b.name)))
              .toList(),
          onChanged: _companyId == null
              ? null
              : (value) {
                  setState(() {
                    _branchId = value;
                    _regionId = null;
                    _future = _load();
                  });
                },
        ),
        const SizedBox(height: 12),
        DropdownButtonFormField<int>(
          initialValue: _regionId,
          isExpanded: true,
          decoration: const InputDecoration(
              labelText: 'Hudud (ixtiyoriy)',
              prefixIcon: Icon(Icons.map_rounded)),
          items: _filteredRegions
              .map((r) => DropdownMenuItem(value: r.id, child: Text(r.name)))
              .toList(),
          onChanged: _branchId == null
              ? null
              : (value) {
                  setState(() {
                    _regionId = value;
                    _future = _load();
                  });
                },
        ),
        const SizedBox(height: 12),
        SegmentedButton<String>(
          segments: const [
            ButtonSegment(value: 'month', label: Text('Oylik')),
            ButtonSegment(value: 'day', label: Text('Kunlik')),
          ],
          selected: {_granularity},
          onSelectionChanged: (selection) {
            setState(() {
              _granularity = selection.first;
              _future = _companyId == null ? null : _load();
            });
          },
        ),
        const SizedBox(height: 12),
        Row(
          children: [
            Expanded(
              child: _dateField(
                label: 'Sanadan',
                value: _from,
                onTap: _pickFrom,
                onClear: () => setState(() {
                  _from = null;
                  _future = _companyId == null ? null : _load();
                }),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: _dateField(
                label: 'Sanagacha',
                value: _to,
                onTap: _pickTo,
                onClear: () => setState(() {
                  _to = null;
                  _future = _companyId == null ? null : _load();
                }),
              ),
            ),
          ],
        ),
      ],
    );
  }
}

/// Groups the loaded points by currency (a chart mixing currencies would be
/// meaningless) and shows a currency picker only when more than one is
/// present - keeps its own [_selectedCurrencyId] so switching currencies
/// doesn't need a round trip to the server.
class _CashFlowResult extends StatefulWidget {
  final List<CashFlowPoint> points;
  final String granularity;
  const _CashFlowResult({required this.points, required this.granularity});

  @override
  State<_CashFlowResult> createState() => _CashFlowResultState();
}

class _CashFlowResultState extends State<_CashFlowResult> {
  int? _selectedCurrencyId;

  Map<int, List<CashFlowPoint>> _groupByCurrency(List<CashFlowPoint> points) {
    final map = <int, List<CashFlowPoint>>{};
    for (final p in points) {
      map.putIfAbsent(p.currencyId, () => []).add(p);
    }
    return map;
  }

  @override
  Widget build(BuildContext context) {
    final grouped = _groupByCurrency(widget.points);
    final currencyIds = grouped.keys.toList();
    if (_selectedCurrencyId == null ||
        !grouped.containsKey(_selectedCurrencyId)) {
      _selectedCurrencyId = currencyIds.first;
    }
    final selectedPoints = grouped[_selectedCurrencyId]!;
    final currencyName = selectedPoints.first.currencyName;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (currencyIds.length > 1) ...[
          DropdownButtonFormField<int>(
            initialValue: _selectedCurrencyId,
            isExpanded: true,
            decoration: const InputDecoration(
                labelText: 'Valyuta',
                prefixIcon: Icon(Icons.attach_money_rounded)),
            items: currencyIds
                .map((id) => DropdownMenuItem(
                    value: id, child: Text(grouped[id]!.first.currencyName)))
                .toList(),
            onChanged: (value) => setState(() => _selectedCurrencyId = value),
          ),
          const SizedBox(height: 12),
        ],
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Kirim / Chiqim dinamikasi ($currencyName)',
                    style: const TextStyle(fontWeight: FontWeight.bold)),
                const SizedBox(height: 12),
                _CashFlowChart(
                    points: selectedPoints, granularity: widget.granularity),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),
        for (final p in selectedPoints)
          Card(
            margin: const EdgeInsets.only(bottom: 8),
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(_cashFlowPeriodLabel(p.period, widget.granularity),
                      style: const TextStyle(fontWeight: FontWeight.bold)),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 16,
                    runSpacing: 4,
                    children: [
                      _Figure(
                          label: 'Sof',
                          value: p.netTotal,
                          color: Theme.of(context).colorScheme.primary),
                      _Figure(
                          label: 'Kirim',
                          value: p.kirimTotal,
                          color: AppColors.income),
                      _Figure(
                          label: 'Chiqim',
                          value: p.chiqimTotal,
                          color: AppColors.expense),
                    ],
                  ),
                ],
              ),
            ),
          ),
      ],
    );
  }
}

/// Dependency-free bar chart (no charting package is used anywhere else in
/// this app) - a horizontally scrollable row of Kirim/Chiqim bar pairs, one
/// per period, mirroring the web app's inline-SVG version.
class _CashFlowChart extends StatelessWidget {
  final List<CashFlowPoint> points;
  final String granularity;
  const _CashFlowChart({required this.points, required this.granularity});

  static const double _maxBarHeight = 140;

  @override
  Widget build(BuildContext context) {
    final maxValue = points.fold<double>(
        1,
        (runningMax, p) => [runningMax, p.kirimTotal, p.chiqimTotal]
            .reduce((a, b) => a > b ? a : b));

    return SizedBox(
      height: _maxBarHeight + 40,
      child: SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.end,
          children: points.map((p) {
            final kirimHeight = ((p.kirimTotal / maxValue) * _maxBarHeight)
                .clamp(2.0, _maxBarHeight);
            final chiqimHeight = ((p.chiqimTotal / maxValue) * _maxBarHeight)
                .clamp(2.0, _maxBarHeight);
            return Padding(
              padding: const EdgeInsets.symmetric(horizontal: 8),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  SizedBox(
                    height: _maxBarHeight,
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.end,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Container(
                          width: 14,
                          height: kirimHeight,
                          decoration: const BoxDecoration(
                              color: AppColors.income,
                              borderRadius: BorderRadius.vertical(
                                  top: Radius.circular(4))),
                        ),
                        const SizedBox(width: 3),
                        Container(
                          width: 14,
                          height: chiqimHeight,
                          decoration: const BoxDecoration(
                              color: AppColors.expense,
                              borderRadius: BorderRadius.vertical(
                                  top: Radius.circular(4))),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(_cashFlowPeriodLabel(p.period, granularity),
                      style: const TextStyle(fontSize: 10)),
                ],
              ),
            );
          }).toList(),
        ),
      ),
    );
  }
}

class _CashflowCard extends StatelessWidget {
  final String title;
  final String currencyName;
  final double opening;
  final double kirim;
  final double chiqim;
  final Color color;

  const _CashflowCard({
    required this.title,
    required this.currencyName,
    required this.opening,
    required this.kirim,
    required this.chiqim,
    required this.color,
  });

  @override
  Widget build(BuildContext context) {
    final balance = opening + kirim - chiqim;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Container(
                  padding: const EdgeInsets.all(8),
                  decoration: BoxDecoration(
                      color: color.withValues(alpha: 0.12),
                      shape: BoxShape.circle),
                  child: Icon(Icons.account_balance_wallet_rounded,
                      color: color, size: 18),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(title,
                          style: const TextStyle(fontWeight: FontWeight.bold)),
                      Text(
                        '$currencyName · Boshlang\'ich: ${_amountFormat.format(opening)}',
                        style: TextStyle(
                            fontSize: 12,
                            color:
                                Theme.of(context).colorScheme.onSurfaceVariant),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            Wrap(
              spacing: 16,
              runSpacing: 4,
              children: [
                _Figure(
                    label: 'Qoldiq',
                    value: balance,
                    color: Theme.of(context).colorScheme.primary),
                _Figure(label: 'Kirim', value: kirim, color: AppColors.income),
                _Figure(
                    label: 'Chiqim', value: chiqim, color: AppColors.expense),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _RegionCashflowTab extends StatefulWidget {
  const _RegionCashflowTab();

  @override
  State<_RegionCashflowTab> createState() => _RegionCashflowTabState();
}

class _RegionCashflowTabState extends State<_RegionCashflowTab>
    with AutomaticKeepAliveClientMixin {
  late Future<List<RegionCashflow>> _future;

  @override
  bool get wantKeepAlive => true;

  @override
  void initState() {
    super.initState();
    _future = ApiClient.instance.getRegionCashflow();
  }

  Future<void> _reload() async {
    setState(() {
      _future = ApiClient.instance.getRegionCashflow();
    });
    await _future;
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    return RefreshIndicator(
      onRefresh: _reload,
      child: FutureBuilder<List<RegionCashflow>>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) {
            return const SkeletonList();
          }
          if (snapshot.hasError) return _ErrorState(snapshot.error!);
          final rows = snapshot.data ?? [];
          if (rows.isEmpty) return const _EmptyState();
          return ListView.separated(
            padding: const EdgeInsets.all(16),
            itemCount: rows.length,
            separatorBuilder: (_, __) => const SizedBox(height: 10),
            itemBuilder: (context, index) {
              final row = rows[index];
              return _CashflowCard(
                title: row.regionName,
                currencyName: row.currencyName,
                opening: row.openingTotal,
                kirim: row.kirimTotal,
                chiqim: row.chiqimTotal,
                color: AppColors.gradientAt(index).first,
              );
            },
          );
        },
      ),
    );
  }
}

class _RegionBalancesTab extends StatefulWidget {
  const _RegionBalancesTab();

  @override
  State<_RegionBalancesTab> createState() => _RegionBalancesTabState();
}

class _RegionBalancesTabState extends State<_RegionBalancesTab>
    with AutomaticKeepAliveClientMixin {
  late Future<List<RegionBalance>> _future;

  @override
  bool get wantKeepAlive => true;

  @override
  void initState() {
    super.initState();
    _future = ApiClient.instance.getRegionBalances();
  }

  Future<void> _reload() async {
    setState(() {
      _future = ApiClient.instance.getRegionBalances();
    });
    await _future;
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    return RefreshIndicator(
      onRefresh: _reload,
      child: FutureBuilder<List<RegionBalance>>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) {
            return const SkeletonList();
          }
          if (snapshot.hasError) return _ErrorState(snapshot.error!);
          final rows = snapshot.data ?? [];
          if (rows.isEmpty) return const _EmptyState();
          return ListView.separated(
            padding: const EdgeInsets.all(16),
            itemCount: rows.length,
            separatorBuilder: (_, __) => const SizedBox(height: 10),
            itemBuilder: (context, index) {
              final row = rows[index];
              final color = AppColors.gradientAt(index).first;
              return Card(
                child: Padding(
                  padding: const EdgeInsets.all(14),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Container(
                            padding: const EdgeInsets.all(8),
                            decoration: BoxDecoration(
                                color: color.withValues(alpha: 0.12),
                                shape: BoxShape.circle),
                            child:
                                Icon(Icons.map_rounded, color: color, size: 18),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(row.regionName,
                                    style: const TextStyle(
                                        fontWeight: FontWeight.bold)),
                                Text(row.currencyName,
                                    style: TextStyle(
                                        fontSize: 12,
                                        color: Theme.of(context)
                                            .colorScheme
                                            .onSurfaceVariant)),
                              ],
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 10),
                      Wrap(
                        spacing: 16,
                        runSpacing: 4,
                        children: [
                          _Figure(
                              label: 'Haqdorlik',
                              value: row.receivable,
                              color: AppColors.income),
                          _Figure(
                              label: 'Qarzdorlik',
                              value: row.payable,
                              color: AppColors.expense),
                        ],
                      ),
                    ],
                  ),
                ),
              );
            },
          );
        },
      ),
    );
  }
}

class _RegionReconciliationTab extends StatefulWidget {
  const _RegionReconciliationTab();

  @override
  State<_RegionReconciliationTab> createState() =>
      _RegionReconciliationTabState();
}

class _RegionReconciliationTabState extends State<_RegionReconciliationTab>
    with AutomaticKeepAliveClientMixin {
  late Future<List<RegionKassaReconciliation>> _future;

  @override
  bool get wantKeepAlive => true;

  @override
  void initState() {
    super.initState();
    _future = ApiClient.instance.getRegionKassaReconciliation();
  }

  Future<void> _reload() async {
    setState(() {
      _future = ApiClient.instance.getRegionKassaReconciliation();
    });
    await _future;
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    return RefreshIndicator(
      onRefresh: _reload,
      child: FutureBuilder<List<RegionKassaReconciliation>>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) {
            return const SkeletonList();
          }
          if (snapshot.hasError) return _ErrorState(snapshot.error!);
          final rows = snapshot.data ?? [];
          if (rows.isEmpty) return const _EmptyState();

          // Group while preserving first-seen region order, matching the web
          // app's rowsByRegion grouping (app.js loadRegionKassaReconciliation).
          final regionOrder = <int>[];
          final byRegion = <int, List<RegionKassaReconciliation>>{};
          for (final row in rows) {
            byRegion.putIfAbsent(row.regionId, () {
              regionOrder.add(row.regionId);
              return [];
            }).add(row);
          }

          return ListView.builder(
            padding: const EdgeInsets.all(16),
            itemCount: regionOrder.length,
            itemBuilder: (context, groupIndex) {
              final regionId = regionOrder[groupIndex];
              final group = byRegion[regionId]!;
              final color = AppColors.gradientAt(groupIndex).first;
              return Padding(
                padding: const EdgeInsets.only(bottom: 16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Padding(
                      padding: const EdgeInsets.only(bottom: 8, left: 2),
                      child: Text(group.first.regionName,
                          style: const TextStyle(
                              fontWeight: FontWeight.bold, fontSize: 16)),
                    ),
                    ...group.map((row) => Padding(
                          padding: const EdgeInsets.only(bottom: 10),
                          child: _CashflowCard(
                            title: row.cashRegisterName,
                            currencyName: row.currencyName,
                            opening: row.openingTotal,
                            kirim: row.kirimTotal,
                            chiqim: row.chiqimTotal,
                            color: color,
                          ),
                        )),
                  ],
                ),
              );
            },
          );
        },
      ),
    );
  }
}

double _num(dynamic value) => double.tryParse('${value ?? 0}') ?? 0;

String _isoToDisplay(String? value) =>
    value == null ? '' : value.split('-').reversed.join('.');

/// Partiya hisoboti: har bir partiyaning tannarx tarkibi (hayvon, yem,
/// xarajat turlari), bosh boshiga va sotuv. Mirrors the web app's
/// loadLivestockBatchesReport.
class _LivestockBatchesTab extends StatefulWidget {
  const _LivestockBatchesTab();

  @override
  State<_LivestockBatchesTab> createState() => _LivestockBatchesTabState();
}

class _LivestockBatchesTabState extends State<_LivestockBatchesTab>
    with AutomaticKeepAliveClientMixin {
  late Future<List<Map<String, dynamic>>> _future;

  @override
  bool get wantKeepAlive => true;

  @override
  void initState() {
    super.initState();
    _future = ApiClient.instance.getLivestockBatchesReport();
  }

  Future<void> _reload() async {
    setState(() => _future = ApiClient.instance.getLivestockBatchesReport());
    await _future;
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    return RefreshIndicator(
      onRefresh: _reload,
      child: FutureBuilder<List<Map<String, dynamic>>>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) {
            return const SkeletonList();
          }
          if (snapshot.hasError) return _ErrorState(snapshot.error!);
          final rows = snapshot.data ?? [];
          if (rows.isEmpty) return const _EmptyState();
          final colorScheme = Theme.of(context).colorScheme;
          return ListView.separated(
            padding: const EdgeInsets.all(16),
            itemCount: rows.length,
            separatorBuilder: (_, __) => const SizedBox(height: 10),
            itemBuilder: (context, index) {
              final r = rows[index];
              final currency = '${r['currency_name'] ?? ''}';
              final headCount = (r['head_count'] as num?)?.toInt() ?? 0;
              final totalCost = _num(r['total_cost']);
              final breakdown = (r['expense_breakdown'] as List? ?? [])
                  .cast<Map<String, dynamic>>();
              String money(double v) => '${_amountFormat.format(v)} $currency';
              return Card(
                child: ExpansionTile(
                  shape: const Border(),
                  title: Text('${r['animal_name']}',
                      style: const TextStyle(fontWeight: FontWeight.bold)),
                  subtitle: Text(
                      [
                        r['region_name'],
                        r['supplier_name'],
                        r['status'] == 'closed' ? 'Yopilgan' : 'Aktiv',
                        '${r['remaining_head_count']}/$headCount bosh',
                      ].where((p) => p != null && '$p'.isNotEmpty).join(' · '),
                      style: TextStyle(
                          fontSize: 13, color: colorScheme.onSurfaceVariant)),
                  trailing: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    crossAxisAlignment: CrossAxisAlignment.end,
                    children: [
                      Text(money(totalCost),
                          style: const TextStyle(
                              fontWeight: FontWeight.bold,
                              color: AppColors.expense)),
                      Text(
                          'bosh: ${money(headCount > 0 ? totalCost / headCount : 0)}',
                          style: const TextStyle(fontSize: 12)),
                    ],
                  ),
                  childrenPadding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
                  children: [
                    _Figure(
                        label: 'Hayvon tannarxi',
                        value: _num(r['purchase_amount']),
                        color: colorScheme.onSurface),
                    _Figure(
                        label: 'Yem (mahsulot)',
                        value: _num(r['product_expense_total']),
                        color: colorScheme.onSurface),
                    for (final item in breakdown)
                      _Figure(
                          label: '${item['label']}',
                          value: _num(item['amount']),
                          color: colorScheme.onSurface),
                    _Figure(
                        label: 'Jami xarajat',
                        value: totalCost,
                        color: AppColors.expense),
                    _Figure(
                        label: 'Sotuv (${r['sold_head_count']} bosh)',
                        value: _num(r['total_sale']),
                        color: AppColors.income),
                  ],
                ),
              );
            },
          );
        },
      ),
    );
  }
}

/// Hayvonlar hisoboti: har bir hayvonning tannarxi (xarid + xarajat
/// ulushi), sotuv, foyda/zarar, nechta tug'gani va qo'zilari. Qidiruv va
/// holat filtri bilan. Mirrors the web app's loadLivestockAnimalsReport.
class _AnimalsTab extends StatefulWidget {
  const _AnimalsTab();

  @override
  State<_AnimalsTab> createState() => _AnimalsTabState();
}

class _AnimalsTabState extends State<_AnimalsTab>
    with AutomaticKeepAliveClientMixin {
  late Future<List<Map<String, dynamic>>> _future;
  String _query = '';
  String _status = '';

  static const _statusFilters = {
    '': 'Hammasi',
    'alive': 'Partiyada',
    'sold': 'Sotilgan',
    'dead': 'Nobud',
    'lamb': "Qo'zilar",
  };

  @override
  bool get wantKeepAlive => true;

  @override
  void initState() {
    super.initState();
    _future = ApiClient.instance.getLivestockAnimalsReport();
  }

  Future<void> _reload() async {
    setState(() => _future = ApiClient.instance.getLivestockAnimalsReport());
    await _future;
  }

  bool _matches(Map<String, dynamic> r) {
    final dead = r['died_at'] != null;
    final sold = r['is_sold'] == true;
    if (_status == 'alive' && (dead || sold)) return false;
    if (_status == 'sold' && !sold) return false;
    if (_status == 'dead' && !dead) return false;
    if (_status == 'lamb' && r['is_lamb'] != true) return false;
    final q = _query.trim().toLowerCase();
    return q.isEmpty ||
        '${r['tag_number']}'.toLowerCase().contains(q) ||
        '${r['name'] ?? ''}'.toLowerCase().contains(q) ||
        '${r['batch_name'] ?? ''}'.toLowerCase().contains(q);
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    final colorScheme = Theme.of(context).colorScheme;
    return RefreshIndicator(
      onRefresh: _reload,
      child: FutureBuilder<List<Map<String, dynamic>>>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) {
            return const SkeletonList();
          }
          if (snapshot.hasError) return _ErrorState(snapshot.error!);
          final all = snapshot.data ?? [];
          if (all.isEmpty) return const _EmptyState();
          final rows = all.where(_matches).toList();
          final alive = rows
              .where((r) => r['died_at'] == null && r['is_sold'] != true)
              .toList();
          final profit = rows.fold<double>(0, (s, r) => s + _num(r['profit']));
          final stockCost =
              alive.fold<double>(0, (s, r) => s + _num(r['total_cost']));
          final currencies = rows
              .map((r) => _currencyCode('${r['currency_name'] ?? ''}'))
              .toSet();
          final currencySuffix =
              currencies.length == 1 ? ', ${currencies.first}' : '';
          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              TextField(
                decoration: const InputDecoration(
                    labelText: 'Qidirish (raqam, nom, partiya)',
                    prefixIcon: Icon(Icons.search_rounded)),
                onChanged: (value) => setState(() => _query = value),
              ),
              const SizedBox(height: 8),
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children: [
                    for (final entry in _statusFilters.entries)
                      Padding(
                        padding: const EdgeInsets.only(right: 6),
                        child: ChoiceChip(
                          label: Text(entry.value),
                          selected: _status == entry.key,
                          onSelected: (_) =>
                              setState(() => _status = entry.key),
                        ),
                      ),
                  ],
                ),
              ),
              const SizedBox(height: 8),
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(14),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                          "${rows.length} ta hayvon · partiyada ${alive.length} · tug'ish ${rows.fold<int>(0, (s, r) => s + ((r['birth_count'] as num?)?.toInt() ?? 0))} · qo'zi ${rows.fold<int>(0, (s, r) => s + ((r['lamb_count'] as num?)?.toInt() ?? 0))}",
                          style: const TextStyle(fontWeight: FontWeight.bold)),
                      const SizedBox(height: 6),
                      _Figure(
                          label: 'Qoldiq tannarxi$currencySuffix',
                          value: stockCost.roundToDouble(),
                          color: colorScheme.onSurface),
                      _Figure(
                          label: 'Foyda / zarar$currencySuffix',
                          value: profit.roundToDouble(),
                          color: profit < 0
                              ? AppColors.expense
                              : AppColors.income),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 4),
              for (final r in rows) _animalCard(r, colorScheme),
            ],
          );
        },
      ),
    );
  }

  Widget _animalCard(Map<String, dynamic> r, ColorScheme colorScheme) {
    final dead = r['died_at'] != null;
    final sold = r['is_sold'] == true;
    final pregnant = r['is_pregnant'] == true;
    final profit = r['profit'] == null ? null : _num(r['profit']);
    final (statusText, statusColor) = dead
        ? ('Nobud ${_isoToDisplay(r['died_at'] as String?)}', AppColors.expense)
        : sold
            ? (
                'Sotilgan ${_isoToDisplay(r['sold_on'] as String?)}',
                colorScheme.onSurfaceVariant
              )
            : pregnant
                ? ("Bo'g'oz", const Color(0xFFE29A1B))
                : ('Partiyada', AppColors.income);
    final isEwe = r['sex'] == 'qoy';
    final sired = (r['sired_count'] as num?)?.toInt() ?? 0;
    final meta = [
      isEwe ? "Qo'y" : "Qo'chqor",
      r['breed'],
      if (r['is_lamb'] == true) "qo'zi, onasi ${r['mother_tag'] ?? '—'}",
      r['batch_name'],
    ].where((p) => p != null && '$p'.isNotEmpty).join(' · ');
    final labelStyle =
        TextStyle(fontSize: 11.5, color: colorScheme.onSurfaceVariant);
    const valueStyle = TextStyle(fontSize: 15, fontWeight: FontWeight.bold);

    Widget figure(String label, String value, {Color? color, String? sub}) =>
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(label, style: labelStyle),
              const SizedBox(height: 2),
              Text(value, style: valueStyle.copyWith(color: color)),
              if (sub != null) Text(sub, style: labelStyle),
            ],
          ),
        );

    return Opacity(
      opacity: dead || sold ? 0.65 : 1,
      child: Card(
        margin: const EdgeInsets.only(top: 8),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Text.rich(
                        TextSpan(children: [
                          TextSpan(
                              text: '${r['tag_number']}',
                              style:
                                  const TextStyle(fontWeight: FontWeight.bold)),
                          if ('${r['name'] ?? ''}'.isNotEmpty)
                            TextSpan(text: '  ${r['name']}'),
                        ]),
                        style: const TextStyle(fontSize: 15.5)),
                  ),
                  const SizedBox(width: 8),
                  Container(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
                    decoration: BoxDecoration(
                      color: statusColor.withValues(alpha: 0.15),
                      borderRadius: BorderRadius.circular(20),
                    ),
                    child: Text(statusText,
                        style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: statusColor)),
                  ),
                ],
              ),
              const SizedBox(height: 2),
              Text(meta,
                  style: TextStyle(
                      fontSize: 13, color: colorScheme.onSurfaceVariant)),
              const Divider(height: 18),
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  figure('Tannarx', _money(r['total_cost']),
                      sub: 'xarajat ${_money(r['expense_cost'])}'),
                  if (sold || profit != null)
                    figure(profit != null && profit < 0 ? 'Zarar' : 'Foyda',
                        profit == null ? '—' : _money(profit),
                        color: (profit ?? 0) < 0
                            ? AppColors.expense
                            : AppColors.income,
                        sub: sold ? 'sotuv ${_money(r['sale_price'])}' : null)
                  else
                    figure('Xarid', _money(r['purchase_cost'])),
                  isEwe
                      ? figure("Tug'di / qo'zi",
                          '${r['birth_count']} / ${r['lamb_count']}')
                      : figure("Qo'zi otasi", sired > 0 ? '$sired ta' : '—'),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Katta summalar (so'm) tiyinsiz - kartochkada joy tejash uchun.
String _money(dynamic value) {
  final v = _num(value);
  return _amountFormat.format(v.abs() >= 1000 ? v.roundToDouble() : v);
}

/// "So'm (UZS)" -> "UZS".
String _currencyCode(String name) =>
    RegExp(r'\(([^)]+)\)').firstMatch(name)?.group(1) ?? name;

/// Ko'payish hisoboti: har bir qo'y - nechta qochirilgan, tug'gan, qo'zi
/// bergan, oxirgi qochirish va holati. Mirrors the web app's
/// loadLivestockBreedingReport.
class _BreedingTab extends StatefulWidget {
  const _BreedingTab();

  @override
  State<_BreedingTab> createState() => _BreedingTabState();
}

class _BreedingTabState extends State<_BreedingTab>
    with AutomaticKeepAliveClientMixin {
  late Future<List<LivestockBreedingRow>> _future;

  @override
  bool get wantKeepAlive => true;

  @override
  void initState() {
    super.initState();
    _future = ApiClient.instance.getLivestockBreedingReport();
  }

  Future<void> _reload() async {
    setState(() {
      _future = ApiClient.instance.getLivestockBreedingReport();
    });
    await _future;
  }

  String _date(String? value) =>
      value == null ? '' : value.split('-').reversed.join('.');

  @override
  Widget build(BuildContext context) {
    super.build(context);
    return RefreshIndicator(
      onRefresh: _reload,
      child: FutureBuilder<List<LivestockBreedingRow>>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) {
            return const SkeletonList();
          }
          if (snapshot.hasError) return _ErrorState(snapshot.error!);
          final rows = snapshot.data ?? [];
          if (rows.isEmpty) return const _EmptyState();
          final alive =
              rows.where((r) => r.diedAt == null && !r.isSold).toList();
          final summary = [
            "${alive.length} ta qo'y",
            "Bo'g'oz: ${alive.where((r) => r.expectedBirthDate != null).length}",
            "Tug'ish: ${rows.fold<int>(0, (s, r) => s + r.birthCount)}",
            "Qo'zi: ${rows.fold<int>(0, (s, r) => s + r.lambCount)}",
          ].join(' · ');
          final colorScheme = Theme.of(context).colorScheme;
          return ListView.separated(
            padding: const EdgeInsets.all(16),
            itemCount: rows.length + 1,
            separatorBuilder: (_, __) => const SizedBox(height: 8),
            itemBuilder: (context, index) {
              if (index == 0) {
                return Text(summary,
                    style: const TextStyle(fontWeight: FontWeight.bold));
              }
              final r = rows[index - 1];
              final status = r.diedAt != null
                  ? 'Nobud · ${_date(r.diedAt)}'
                  : r.isSold
                      ? 'Sotilgan'
                      : r.expectedBirthDate != null
                          ? "Bo'g'oz · tug'ish ${_date(r.expectedBirthDate)}"
                          : "Bo'sh";
              return Opacity(
                opacity: r.diedAt != null || r.isSold ? 0.55 : 1,
                child: Card(
                  child: Padding(
                    padding: const EdgeInsets.all(14),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text.rich(TextSpan(children: [
                          TextSpan(
                              text: r.tagNumber,
                              style:
                                  const TextStyle(fontWeight: FontWeight.bold)),
                          if (r.name.isNotEmpty) TextSpan(text: ' · ${r.name}'),
                          if (r.isLamb) const TextSpan(text: " · qo'zi"),
                        ])),
                        Text('${r.batchName} · $status',
                            style: TextStyle(
                                fontSize: 13,
                                color: colorScheme.onSurfaceVariant)),
                        const SizedBox(height: 6),
                        Text([
                          'Qochirilgan: ${r.matingCount}',
                          "Tug'di: ${r.birthCount}${r.failedCount > 0 ? ' (${r.failedCount} bekor)' : ''}",
                          "Qo'zi: ${r.lambCount}",
                          if (r.lastMatingDate != null)
                            'Oxirgi: ${_date(r.lastMatingDate)}',
                          if (r.lastRamTag != null) "Qo'chqor: ${r.lastRamTag}",
                        ].join(' · ')),
                      ],
                    ),
                  ),
                ),
              );
            },
          );
        },
      ),
    );
  }
}

class _CounterpartyBalancesTab extends StatefulWidget {
  const _CounterpartyBalancesTab();

  @override
  State<_CounterpartyBalancesTab> createState() =>
      _CounterpartyBalancesTabState();
}

class _CounterpartyBalancesTabState extends State<_CounterpartyBalancesTab>
    with AutomaticKeepAliveClientMixin {
  late Future<List<CounterpartyBalance>> _future;

  @override
  bool get wantKeepAlive => true;

  @override
  void initState() {
    super.initState();
    _future = ApiClient.instance.getCounterpartyBalances();
  }

  Future<void> _reload() async {
    setState(() {
      _future = ApiClient.instance.getCounterpartyBalances();
    });
    await _future;
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    return RefreshIndicator(
      onRefresh: _reload,
      child: FutureBuilder<List<CounterpartyBalance>>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) {
            return const SkeletonList();
          }
          if (snapshot.hasError) return _ErrorState(snapshot.error!);
          final rows = snapshot.data ?? [];
          if (rows.isEmpty) return const _EmptyState();
          return ListView.separated(
            padding: const EdgeInsets.all(16),
            itemCount: rows.length,
            separatorBuilder: (_, __) => const SizedBox(height: 10),
            itemBuilder: (context, index) {
              final row = rows[index];
              final color = AppColors.gradientAt(index).first;
              return Card(
                child: Padding(
                  padding: const EdgeInsets.all(14),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Container(
                            padding: const EdgeInsets.all(8),
                            decoration: BoxDecoration(
                                color: color.withValues(alpha: 0.12),
                                shape: BoxShape.circle),
                            child: Icon(Icons.person_outline_rounded,
                                color: color, size: 18),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(row.counterpartyName,
                                    style: const TextStyle(
                                        fontWeight: FontWeight.bold)),
                                Text(
                                  [
                                    row.currencyName,
                                    if (row.regionName != null &&
                                        row.regionName!.isNotEmpty)
                                      row.regionName!,
                                  ].join(' · '),
                                  style: TextStyle(
                                      fontSize: 12,
                                      color: Theme.of(context)
                                          .colorScheme
                                          .onSurfaceVariant),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 10),
                      Wrap(
                        spacing: 16,
                        runSpacing: 4,
                        children: [
                          _Figure(
                              label: 'Haqdorlik',
                              value: row.receivable,
                              color: AppColors.income),
                          _Figure(
                              label: 'Qarzdorlik',
                              value: row.payable,
                              color: AppColors.expense),
                        ],
                      ),
                    ],
                  ),
                ),
              );
            },
          );
        },
      ),
    );
  }
}

class _ProductStockTab extends StatefulWidget {
  const _ProductStockTab();

  @override
  State<_ProductStockTab> createState() => _ProductStockTabState();
}

class _ProductStockTabState extends State<_ProductStockTab>
    with AutomaticKeepAliveClientMixin {
  late Future<List<ProductStockLot>> _future;
  final _dateFormat = DateFormat('dd.MM.yyyy');

  @override
  bool get wantKeepAlive => true;

  @override
  void initState() {
    super.initState();
    _future = ApiClient.instance.getProductStockReport();
  }

  Future<void> _reload() async {
    setState(() {
      _future = ApiClient.instance.getProductStockReport();
    });
    await _future;
  }

  String _formatQuantity(double value) =>
      value == value.roundToDouble() ? value.toInt().toString() : '$value';

  @override
  Widget build(BuildContext context) {
    super.build(context);
    return RefreshIndicator(
      onRefresh: _reload,
      child: FutureBuilder<List<ProductStockLot>>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) {
            return const SkeletonList();
          }
          if (snapshot.hasError) return _ErrorState(snapshot.error!);
          final lots = snapshot.data ?? [];
          if (lots.isEmpty) return const _EmptyState();

          // Group by product, preserving the server's FIFO (oldest-first)
          // ordering within each product - mirrors the web app's Mahsulot
          // qoldig'i list, where each lot is its own line under the product.
          final productOrder = <int>[];
          final byProduct = <int, List<ProductStockLot>>{};
          for (final lot in lots) {
            byProduct.putIfAbsent(lot.productId, () {
              productOrder.add(lot.productId);
              return [];
            }).add(lot);
          }

          return ListView.builder(
            padding: const EdgeInsets.all(16),
            itemCount: productOrder.length,
            itemBuilder: (context, groupIndex) {
              final productId = productOrder[groupIndex];
              final group = byProduct[productId]!;
              final color = AppColors.gradientAt(groupIndex).first;
              final totalQuantity =
                  group.fold<double>(0, (s, l) => s + l.quantity);
              return Card(
                margin: const EdgeInsets.only(bottom: 10),
                child: Padding(
                  padding: const EdgeInsets.all(14),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Container(
                            padding: const EdgeInsets.all(8),
                            decoration: BoxDecoration(
                                color: color.withValues(alpha: 0.12),
                                shape: BoxShape.circle),
                            child: Icon(Icons.inventory_2_outlined,
                                color: color, size: 18),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Text(group.first.productName,
                                style: const TextStyle(
                                    fontWeight: FontWeight.bold)),
                          ),
                          Text(
                              '${_formatQuantity(totalQuantity)} ${group.first.unitName ?? ''}',
                              style: TextStyle(
                                  fontWeight: FontWeight.bold, color: color)),
                        ],
                      ),
                      const SizedBox(height: 10),
                      for (final lot in group)
                        Padding(
                          padding: const EdgeInsets.only(top: 6),
                          child: Row(
                            children: [
                              Expanded(
                                child: Text(
                                  [
                                    if (lot.warehouseName != null)
                                      lot.warehouseName!,
                                    _dateFormat.format(lot.transactionDate),
                                    if (lot.invoiceNumber != null)
                                      '№${lot.invoiceNumber}',
                                  ].join(' · '),
                                  style: TextStyle(
                                      fontSize: 12,
                                      color: Theme.of(context)
                                          .colorScheme
                                          .onSurfaceVariant),
                                ),
                              ),
                              Text(
                                  '${_formatQuantity(lot.quantity)} × ${_amountFormat.format(lot.purchasePrice)}',
                                  style: const TextStyle(fontSize: 12.5)),
                            ],
                          ),
                        ),
                    ],
                  ),
                ),
              );
            },
          );
        },
      ),
    );
  }
}

/// Shared date-range filter field for the ledger tabs below - identical
/// shape to [_CashFlowTimelineTab]'s private `_dateField`, factored out here
/// since it's needed by two separate State classes.
class _DateFilterField extends StatelessWidget {
  final String label;
  final DateTime? value;
  final VoidCallback onTap;
  final VoidCallback onClear;

  const _DateFilterField({
    required this.label,
    required this.value,
    required this.onTap,
    required this.onClear,
  });

  static final _displayDateFormat = DateFormat('dd.MM.yyyy');

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      child: InputDecorator(
        decoration: InputDecoration(
          labelText: label,
          prefixIcon: const Icon(Icons.calendar_today_rounded),
          suffixIcon: value == null
              ? null
              : IconButton(
                  icon: const Icon(Icons.close_rounded, size: 18),
                  onPressed: onClear,
                ),
        ),
        child: Text(
            value == null ? 'Tanlanmagan' : _displayDateFormat.format(value!)),
      ),
    );
  }
}

/// Bank-statement-style rendering shared by the product and cash ledger tabs
/// below - opening balance, one row per document (kirim in green / chiqim in
/// red), a totals row, then the closing balance. [formatAmount] lets each
/// caller format in its own unit (quantity + product unit vs. money).
class _LedgerList extends StatelessWidget {
  final double openingBalance;
  final List<LedgerRow> rows;
  final double totalKirim;
  final double totalChiqim;
  final double closingBalance;
  final Map<String, String> docTypeLabels;
  final String Function(double) formatAmount;

  static final _dateFormat = DateFormat('dd.MM.yyyy');

  const _LedgerList({
    required this.openingBalance,
    required this.rows,
    required this.totalKirim,
    required this.totalChiqim,
    required this.closingBalance,
    required this.docTypeLabels,
    required this.formatAmount,
  });

  Widget _balanceRow(BuildContext context, String label, double value) {
    final colorScheme = Theme.of(context).colorScheme;
    return Container(
      color: colorScheme.surfaceContainerHighest.withValues(alpha: 0.5),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      child: Row(
        children: [
          Expanded(
              child: Text(label,
                  style: const TextStyle(
                      fontWeight: FontWeight.w600, fontSize: 13.5))),
          Text(formatAmount(value),
              style:
                  const TextStyle(fontWeight: FontWeight.bold, fontSize: 14.5)),
        ],
      ),
    );
  }

  Widget _totalRow(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      child: Row(
        children: [
          const Expanded(
              child: Text('Jami',
                  style:
                      TextStyle(fontWeight: FontWeight.w600, fontSize: 13.5))),
          Text(formatAmount(totalKirim),
              style: const TextStyle(
                  color: AppColors.income,
                  fontWeight: FontWeight.bold,
                  fontSize: 13.5)),
          const SizedBox(width: 12),
          Text(formatAmount(totalChiqim),
              style: const TextStyle(
                  color: AppColors.expense,
                  fontWeight: FontWeight.bold,
                  fontSize: 13.5)),
        ],
      ),
    );
  }

  Widget _row(BuildContext context, LedgerRow row) {
    final colorScheme = Theme.of(context).colorScheme;
    final isKirim = row.kirim > 0;
    final color = isKirim ? AppColors.income : AppColors.expense;
    final label =
        '№${row.invoiceNumber ?? row.docId} ${docTypeLabels[row.docType] ?? row.docType}';
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 12),
      child: Row(
        children: [
          Container(
            width: 34,
            height: 34,
            decoration: BoxDecoration(
                color: color.withValues(alpha: 0.12), shape: BoxShape.circle),
            child: Icon(
                isKirim ? Icons.south_west_rounded : Icons.north_east_rounded,
                color: color,
                size: 16),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(label,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                        fontWeight: FontWeight.w600, fontSize: 13.5)),
                if (row.counterpartyName != null &&
                    row.counterpartyName!.isNotEmpty) ...[
                  const SizedBox(height: 2),
                  Text(row.counterpartyName!,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                          fontSize: 11.5, color: colorScheme.onSurfaceVariant)),
                ],
              ],
            ),
          ),
          const SizedBox(width: 8),
          Column(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Text(_dateFormat.format(row.transactionDate),
                  style: TextStyle(
                      fontSize: 11, color: colorScheme.onSurfaceVariant)),
              const SizedBox(height: 2),
              Text(formatAmount(isKirim ? row.kirim : row.chiqim),
                  style: TextStyle(
                      color: color,
                      fontWeight: FontWeight.bold,
                      fontSize: 13.5)),
            ],
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final divider = Divider(height: 1, color: colorScheme.outlineVariant);
    return Card(
      clipBehavior: Clip.antiAlias,
      margin: EdgeInsets.zero,
      child: Column(
        children: [
          _balanceRow(context, "Davr boshiga qoldiq", openingBalance),
          divider,
          if (rows.isEmpty)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 24),
              child: Center(child: Text("Bu davrda harakat yo'q.")),
            )
          else
            for (var i = 0; i < rows.length; i++) ...[
              _row(context, rows[i]),
              if (i < rows.length - 1)
                Divider(
                    height: 1, indent: 56, color: colorScheme.outlineVariant),
            ],
          divider,
          _totalRow(context),
          divider,
          _balanceRow(context, 'Davr oxiriga qoldiq', closingBalance),
        ],
      ),
    );
  }
}

String _formatLedgerQty(double value) =>
    value == value.roundToDouble() ? value.toInt().toString() : '$value';

/// Hisobotlar > Mahsulot sverkasi - a chosen Mahsulot's full movement
/// history (Mahsulot kirimi / Savdo / Partiyaga mahsulot xarajati), bank-
/// statement style, mirrors the web app's loadProductLedger.
class _ProductLedgerTab extends StatefulWidget {
  const _ProductLedgerTab();

  @override
  State<_ProductLedgerTab> createState() => _ProductLedgerTabState();
}

class _ProductLedgerTabState extends State<_ProductLedgerTab>
    with AutomaticKeepAliveClientMixin {
  @override
  bool get wantKeepAlive => true;

  static final _apiDateFormat = DateFormat('yyyy-MM-dd');

  bool _filtersLoading = true;
  Object? _filtersError;
  List<Product> _products = [];
  List<NamedItem> _warehouses = [];

  int? _productId;
  int? _warehouseId;
  DateTime? _from;
  DateTime? _to;

  Future<ProductLedgerReport>? _future;

  @override
  void initState() {
    super.initState();
    _loadFilters();
  }

  Future<void> _loadFilters() async {
    try {
      final results = await Future.wait([
        ApiClient.instance.getProducts(),
        ApiClient.instance.getLookup('warehouses'),
      ]);
      _products = results[0] as List<Product>;
      _warehouses = results[1] as List<NamedItem>;
    } catch (error) {
      // Xatoni yutib yubormaymiz: aks holda filtrlar bo'sh qoladi va
      // foydalanuvchi hech qanday tushuntirishsiz "o'lik" dropdownni ko'radi.
      _filtersError = error;
    } finally {
      if (mounted) setState(() => _filtersLoading = false);
    }
  }

  Future<ProductLedgerReport> _load() {
    return ApiClient.instance.getProductLedger(
      productId: _productId!,
      warehouseId: _warehouseId,
      from: _from == null ? null : _apiDateFormat.format(_from!),
      to: _to == null ? null : _apiDateFormat.format(_to!),
    );
  }

  Future<void> _reload() async {
    if (_productId == null) return;
    setState(() => _future = _load());
    await _future;
  }

  Future<void> _pickFrom() async {
    final picked = await showDatePicker(
        context: context,
        initialDate: _from ?? DateTime.now(),
        firstDate: DateTime(2020),
        lastDate: DateTime(2100));
    if (picked != null) {
      setState(() {
        _from = picked;
        _future = _productId == null ? null : _load();
      });
    }
  }

  Future<void> _pickTo() async {
    final picked = await showDatePicker(
        context: context,
        initialDate: _to ?? DateTime.now(),
        firstDate: DateTime(2020),
        lastDate: DateTime(2100));
    if (picked != null) {
      setState(() {
        _to = picked;
        _future = _productId == null ? null : _load();
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    if (_filtersLoading) {
      return const SkeletonList();
    }
    if (_filtersError != null) return _ErrorState(_filtersError!);
    return RefreshIndicator(
      onRefresh: _reload,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          _buildFilters(),
          const SizedBox(height: 16),
          if (_productId == null)
            const Padding(
              padding: EdgeInsets.only(top: 60),
              child: Center(
                child: Text(
                  "Sverkani ko'rish uchun avval Mahsulotni tanlang.",
                  textAlign: TextAlign.center,
                ),
              ),
            )
          else
            FutureBuilder<ProductLedgerReport>(
              future: _future,
              builder: (context, snapshot) {
                if (snapshot.connectionState == ConnectionState.waiting) {
                  return const Padding(
                    padding: EdgeInsets.only(top: 8),
                    child: SkeletonList(),
                  );
                }
                if (snapshot.hasError) return _ErrorState(snapshot.error!);
                final report = snapshot.data!;
                Product? product;
                for (final p in _products) {
                  if (p.id == _productId) {
                    product = p;
                    break;
                  }
                }
                final unitSuffix =
                    product?.unitName != null && product!.unitName!.isNotEmpty
                        ? ' ${product.unitName}'
                        : '';
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('${product?.name ?? ''} sverkasi',
                        style: const TextStyle(
                            fontWeight: FontWeight.bold, fontSize: 15)),
                    const SizedBox(height: 10),
                    _LedgerList(
                      openingBalance: report.openingBalance,
                      rows: report.rows,
                      totalKirim: report.totalKirim,
                      totalChiqim: report.totalChiqim,
                      closingBalance: report.closingBalance,
                      docTypeLabels: _productLedgerDocTypeLabels,
                      formatAmount: (v) => '${_formatLedgerQty(v)}$unitSuffix',
                    ),
                  ],
                );
              },
            ),
        ],
      ),
    );
  }

  Widget _buildFilters() {
    return Column(
      children: [
        DropdownButtonFormField<int>(
          initialValue: _productId,
          isExpanded: true,
          decoration: const InputDecoration(
              labelText: 'Mahsulot',
              prefixIcon: Icon(Icons.inventory_2_outlined)),
          items: _products
              .map((p) => DropdownMenuItem(value: p.id, child: Text(p.name)))
              .toList(),
          onChanged: (value) => setState(() {
            _productId = value;
            _future = value == null ? null : _load();
          }),
        ),
        const SizedBox(height: 12),
        DropdownButtonFormField<int>(
          initialValue: _warehouseId,
          isExpanded: true,
          decoration: const InputDecoration(
              labelText: 'Ombor (ixtiyoriy)',
              prefixIcon: Icon(Icons.warehouse_rounded)),
          items: _warehouses
              .map((w) => DropdownMenuItem(value: w.id, child: Text(w.name)))
              .toList(),
          onChanged: (value) => setState(() {
            _warehouseId = value;
            _future = _productId == null ? null : _load();
          }),
        ),
        const SizedBox(height: 12),
        Row(
          children: [
            Expanded(
              child: _DateFilterField(
                label: 'Sanadan',
                value: _from,
                onTap: _pickFrom,
                onClear: () => setState(() {
                  _from = null;
                  _future = _productId == null ? null : _load();
                }),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: _DateFilterField(
                label: 'Sanagacha',
                value: _to,
                onTap: _pickTo,
                onClear: () => setState(() {
                  _to = null;
                  _future = _productId == null ? null : _load();
                }),
              ),
            ),
          ],
        ),
      ],
    );
  }
}

/// Hisobotlar > Kassa sverkasi - a chosen Kassa's full movement history
/// (opening balance / Kirim / Chiqim), bank-statement style, mirrors the web
/// app's loadCashLedger.
class _CashLedgerTab extends StatefulWidget {
  const _CashLedgerTab();

  @override
  State<_CashLedgerTab> createState() => _CashLedgerTabState();
}

class _CashLedgerTabState extends State<_CashLedgerTab>
    with AutomaticKeepAliveClientMixin {
  @override
  bool get wantKeepAlive => true;

  static final _apiDateFormat = DateFormat('yyyy-MM-dd');

  bool _filtersLoading = true;
  Object? _filtersError;
  List<CashRegister> _cashRegisters = [];
  List<NamedItem> _regions = [];

  int? _cashRegisterId;
  int? _regionId;
  DateTime? _from;
  DateTime? _to;

  Future<CashLedgerReport>? _future;

  @override
  void initState() {
    super.initState();
    _loadFilters();
  }

  Future<void> _loadFilters() async {
    try {
      final results = await Future.wait([
        ApiClient.instance.getCashRegisters(),
        ApiClient.instance.getLookup('regions'),
      ]);
      _cashRegisters = results[0] as List<CashRegister>;
      _regions = results[1] as List<NamedItem>;
    } catch (error) {
      _filtersError = error;
    } finally {
      if (mounted) setState(() => _filtersLoading = false);
    }
  }

  Future<CashLedgerReport> _load() {
    return ApiClient.instance.getCashLedger(
      cashRegisterId: _cashRegisterId!,
      regionId: _regionId,
      from: _from == null ? null : _apiDateFormat.format(_from!),
      to: _to == null ? null : _apiDateFormat.format(_to!),
    );
  }

  Future<void> _reload() async {
    if (_cashRegisterId == null) return;
    setState(() => _future = _load());
    await _future;
  }

  Future<void> _pickFrom() async {
    final picked = await showDatePicker(
        context: context,
        initialDate: _from ?? DateTime.now(),
        firstDate: DateTime(2020),
        lastDate: DateTime(2100));
    if (picked != null) {
      setState(() {
        _from = picked;
        _future = _cashRegisterId == null ? null : _load();
      });
    }
  }

  Future<void> _pickTo() async {
    final picked = await showDatePicker(
        context: context,
        initialDate: _to ?? DateTime.now(),
        firstDate: DateTime(2020),
        lastDate: DateTime(2100));
    if (picked != null) {
      setState(() {
        _to = picked;
        _future = _cashRegisterId == null ? null : _load();
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    if (_filtersLoading) {
      return const SkeletonList();
    }
    if (_filtersError != null) return _ErrorState(_filtersError!);
    return RefreshIndicator(
      onRefresh: _reload,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          _buildFilters(),
          const SizedBox(height: 16),
          if (_cashRegisterId == null)
            const Padding(
              padding: EdgeInsets.only(top: 60),
              child: Center(
                child: Text(
                  "Sverkani ko'rish uchun avval Kassani tanlang.",
                  textAlign: TextAlign.center,
                ),
              ),
            )
          else
            FutureBuilder<CashLedgerReport>(
              future: _future,
              builder: (context, snapshot) {
                if (snapshot.connectionState == ConnectionState.waiting) {
                  return const Padding(
                    padding: EdgeInsets.only(top: 8),
                    child: SkeletonList(),
                  );
                }
                if (snapshot.hasError) return _ErrorState(snapshot.error!);
                final report = snapshot.data!;
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                        '${report.cashRegisterName} sverkasi (${report.currencyName})',
                        style: const TextStyle(
                            fontWeight: FontWeight.bold, fontSize: 15)),
                    const SizedBox(height: 10),
                    _LedgerList(
                      openingBalance: report.openingBalance,
                      rows: report.rows,
                      totalKirim: report.totalKirim,
                      totalChiqim: report.totalChiqim,
                      closingBalance: report.closingBalance,
                      docTypeLabels: _cashLedgerDocTypeLabels,
                      formatAmount: _amountFormat.format,
                    ),
                  ],
                );
              },
            ),
        ],
      ),
    );
  }

  Widget _buildFilters() {
    return Column(
      children: [
        DropdownButtonFormField<int>(
          initialValue: _cashRegisterId,
          isExpanded: true,
          decoration: const InputDecoration(
              labelText: 'Kassa',
              prefixIcon: Icon(Icons.point_of_sale_rounded)),
          items: _cashRegisters
              .map((c) => DropdownMenuItem(value: c.id, child: Text(c.name)))
              .toList(),
          onChanged: (value) => setState(() {
            _cashRegisterId = value;
            _future = value == null ? null : _load();
          }),
        ),
        const SizedBox(height: 12),
        DropdownButtonFormField<int>(
          initialValue: _regionId,
          isExpanded: true,
          decoration: const InputDecoration(
              labelText: 'Hudud (ixtiyoriy)',
              prefixIcon: Icon(Icons.map_rounded)),
          items: _regions
              .map((r) => DropdownMenuItem(value: r.id, child: Text(r.name)))
              .toList(),
          onChanged: (value) => setState(() {
            _regionId = value;
            _future = _cashRegisterId == null ? null : _load();
          }),
        ),
        const SizedBox(height: 12),
        Row(
          children: [
            Expanded(
              child: _DateFilterField(
                label: 'Sanadan',
                value: _from,
                onTap: _pickFrom,
                onClear: () => setState(() {
                  _from = null;
                  _future = _cashRegisterId == null ? null : _load();
                }),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: _DateFilterField(
                label: 'Sanagacha',
                value: _to,
                onTap: _pickTo,
                onClear: () => setState(() {
                  _to = null;
                  _future = _cashRegisterId == null ? null : _load();
                }),
              ),
            ),
          ],
        ),
      ],
    );
  }
}

/// Global search: every report as a destination.
List<SearchEntry> reportSearchDestinations(UserAccount account) {
  final entries = <SearchEntry>[];
  var index = 0;
  for (final section in _reportSections) {
    for (final report in section.reports) {
      entries.add(SearchEntry(
        title: report.label,
        subtitle: 'Hisobot · ${report.subtitle}',
        icon: report.icon,
        gradient: AppColors.gradientAt(index++),
        open: (context) => Navigator.of(context).push(MaterialPageRoute(
          builder: (_) => Scaffold(
            appBar: AppBar(title: Text(report.label)),
            body: report.builder(account),
          ),
        )),
      ));
    }
  }
  return entries;
}
