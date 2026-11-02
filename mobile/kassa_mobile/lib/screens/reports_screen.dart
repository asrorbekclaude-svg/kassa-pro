import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api_client.dart';
import '../format.dart';
import '../models/models.dart';
import '../theme.dart';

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

/// Hisobotlar: three read-only region reports, mirroring the web app's
/// Hisobotlar tab (Hudud bo'yicha kassa oqimi / haqdorlik-qarzdorlik / kassa
/// sverkasi) one-for-one, including section order and labels.
class ReportsScreen extends StatelessWidget {
  final UserAccount account;
  const ReportsScreen({super.key, required this.account});

  @override
  Widget build(BuildContext context) {
    return DefaultTabController(
      length: 9,
      child: Column(
        children: [
          Material(
            color: Theme.of(context).scaffoldBackgroundColor,
            child: const TabBar(
              isScrollable: true,
              tabs: [
                Tab(text: 'Balans'),
                Tab(text: 'Kassa oqimi'),
                Tab(text: "Hudud bo'yicha kassa oqimi"),
                Tab(text: 'Hudud haqdorlik/qarzdorlik'),
                Tab(text: "Hudud bo'yicha kassa sverkasi"),
                Tab(text: 'Kontragent haqdorlik/qarzdorlik'),
                Tab(text: "Mahsulot qoldig'i"),
                Tab(text: 'Mahsulot sverkasi'),
                Tab(text: 'Kassa sverkasi'),
              ],
            ),
          ),
          Expanded(
            child: TabBarView(
              children: [
                _FinancialBalanceTab(account: account),
                _CashFlowTimelineTab(account: account),
                const _RegionCashflowTab(),
                const _RegionBalancesTab(),
                const _RegionReconciliationTab(),
                const _CounterpartyBalancesTab(),
                const _ProductStockTab(),
                const _ProductLedgerTab(),
                const _CashLedgerTab(),
              ],
            ),
          ),
        ],
      ),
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
      return const Center(child: CircularProgressIndicator());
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
                    padding: EdgeInsets.only(top: 60),
                    child: Center(child: CircularProgressIndicator()),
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
            label: "Ochilish qoldig'i${r.currencyName.isNotEmpty ? ' (${r.currencyName})' : ''}",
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

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: _FinancialBalanceColumn(
                title: 'Aktiv',
                color: AppColors.income,
                rowsData: aktivRowsData,
                ratesByCurrencyId: ratesByCurrencyId),
          ),
        ),
        const SizedBox(height: 12),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: _FinancialBalanceColumn(
                title: 'Passiv',
                color: AppColors.expense,
                rowsData: passivRowsData,
                ratesByCurrencyId: ratesByCurrencyId),
          ),
        ),
        const SizedBox(height: 12),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text('Aktiv jami',
                        style: TextStyle(
                            fontWeight: FontWeight.bold,
                            color: AppColors.income)),
                    Text(hasRate ? _formatUsd(aktivTotal) : "Kurs yo'q",
                        style: const TextStyle(
                            fontWeight: FontWeight.bold,
                            color: AppColors.income)),
                  ],
                ),
                const SizedBox(height: 6),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text('Passiv jami',
                        style: TextStyle(
                            fontWeight: FontWeight.bold,
                            color: AppColors.expense)),
                    Text(hasRate ? _formatUsd(passivTotal) : "Kurs yo'q",
                        style: const TextStyle(
                            fontWeight: FontWeight.bold,
                            color: AppColors.expense)),
                  ],
                ),
                if (hasRate) ...[
                  const Divider(height: 20),
                  Text(
                    isBalanced
                        ? "Balans to'g'ri: Aktiv = Passiv"
                        : 'Balans farqi (hisobga olinmagan summa): '
                            '${_formatUsd(balanceDiff)}',
                    style: TextStyle(
                      fontWeight: FontWeight.bold,
                      color: isBalanced ? AppColors.income : AppColors.expense,
                    ),
                    textAlign: TextAlign.center,
                  ),
                ],
              ],
            ),
          ),
        ),
      ],
    );
  }
}

class _FinancialBalanceColumn extends StatelessWidget {
  final String title;
  final Color color;
  final List<(String, List<_BalanceEntry>)> rowsData;
  final Map<int, double?> ratesByCurrencyId;

  const _FinancialBalanceColumn(
      {required this.title,
      required this.color,
      required this.rowsData,
      required this.ratesByCurrencyId});

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(title,
            style: TextStyle(fontWeight: FontWeight.bold, color: color)),
        const SizedBox(height: 6),
        for (final row in rowsData)
          _CollapsibleBalanceRow(
            label: row.$1,
            entries: row.$2,
            ratesByCurrencyId: ratesByCurrencyId,
          ),
      ],
    );
  }
}

/// A single Aktiv/Passiv row - mirrors the web app's collapsibleBalanceRowHtml:
/// shows a collapsed USD total (or the raw amount when there's only one entry
/// and no rate), and expands on tap to list every underlying entry with its
/// own amount and USD conversion. Entry-less rows render a static "0".
class _CollapsibleBalanceRow extends StatefulWidget {
  final String label;
  final List<_BalanceEntry> entries;
  final Map<int, double?> ratesByCurrencyId;

  const _CollapsibleBalanceRow(
      {required this.label,
      required this.entries,
      required this.ratesByCurrencyId});

  @override
  State<_CollapsibleBalanceRow> createState() => _CollapsibleBalanceRowState();
}

class _CollapsibleBalanceRowState extends State<_CollapsibleBalanceRow> {
  bool _expanded = false;

  @override
  Widget build(BuildContext context) {
    final entries = widget.entries;
    if (entries.isEmpty) {
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: 6),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Expanded(
                child:
                    Text(widget.label, style: const TextStyle(fontSize: 12.5))),
            const Text('0',
                style: TextStyle(fontWeight: FontWeight.bold, fontSize: 13)),
          ],
        ),
      );
    }

    double usdTotal = 0;
    bool hasRate = true;
    for (final entry in entries) {
      final usd =
          _toUsd(widget.ratesByCurrencyId, entry.amount, entry.currencyId);
      if (usd == null) {
        hasRate = false;
      } else {
        usdTotal += usd;
      }
    }
    final amountText = hasRate
        ? _formatUsd(usdTotal)
        : _amountFormat.format(entries.first.amount);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        InkWell(
          onTap: () => setState(() => _expanded = !_expanded),
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 6),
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
                Text(amountText,
                    style: const TextStyle(
                        fontWeight: FontWeight.bold, fontSize: 13)),
              ],
            ),
          ),
        ),
        if (_expanded)
          Padding(
            padding: const EdgeInsets.only(left: 20, bottom: 4),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: entries.map((entry) {
                final usd = _toUsd(
                    widget.ratesByCurrencyId, entry.amount, entry.currencyId);
                return Padding(
                  padding: const EdgeInsets.symmetric(vertical: 2),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Expanded(
                        child: Text(entry.label,
                            style: TextStyle(
                                fontSize: 11.5,
                                color: Theme.of(context)
                                    .colorScheme
                                    .onSurfaceVariant)),
                      ),
                      Text(
                        usd != null
                            ? '${_amountFormat.format(entry.amount)} (${_formatUsd(usd)})'
                            : _amountFormat.format(entry.amount),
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
      return const Center(child: CircularProgressIndicator());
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
                    padding: EdgeInsets.only(top: 60),
                    child: Center(child: CircularProgressIndicator()),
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
            return const Center(child: CircularProgressIndicator());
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
            return const Center(child: CircularProgressIndicator());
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
            return const Center(child: CircularProgressIndicator());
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
            return const Center(child: CircularProgressIndicator());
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
            return const Center(child: CircularProgressIndicator());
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
      return const Center(child: CircularProgressIndicator());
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
                    padding: EdgeInsets.only(top: 60),
                    child: Center(child: CircularProgressIndicator()),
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
      return const Center(child: CircularProgressIndicator());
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
                    padding: EdgeInsets.only(top: 60),
                    child: Center(child: CircularProgressIndicator()),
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
