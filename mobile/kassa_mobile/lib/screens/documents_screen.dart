import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api_client.dart';
import '../format.dart';
import '../models/models.dart';
import '../search.dart';
import '../theme.dart';
import '../widgets/effects.dart';
import '../widgets/app_bottom_sheet.dart';
import '../widgets/cargo_trip_expense_form_sheet.dart';
import '../widgets/cargo_trip_form_sheet.dart';
import '../widgets/cash_conversion_form_sheet.dart';
import '../widgets/fixed_asset_opening_balance_form_sheet.dart';
import '../widgets/fixed_asset_purchase_form_sheet.dart';
import '../widgets/goods_receipt_form_sheet.dart';
import '../widgets/investor_offset_form_sheet.dart';
import '../widgets/investor_opening_balance_form_sheet.dart';
import '../widgets/livestock_birth_form_sheet.dart';
import '../widgets/livestock_expense_form_sheet.dart';
import '../widgets/livestock_grazing_log_form_sheet.dart';
import '../widgets/livestock_mating_form_sheet.dart';
import '../widgets/livestock_product_expense_form_sheet.dart';
import '../widgets/livestock_receipt_form_sheet.dart';
import '../widgets/livestock_sale_form_sheet.dart';
import '../widgets/opening_form_sheet.dart';
import '../widgets/profit_distribution_form_sheet.dart';
import '../widgets/region_transfer_form_sheet.dart';
import '../widgets/sale_form_sheet.dart';
import '../widgets/transaction_form_sheet.dart';

enum _DocType {
  transactions,
  paymentSupplier,
  paymentCustomer,
  paymentIndividual,
  paymentInvestor,
  expense,
  capitalContribution,
  cashConversion,
  regionTransfer,
  profitDistribution,
  investorOffset,
  opening,
  cashOpeningBalance,
  investorOpeningBalance,
  fixedAssetOpeningBalance,
  fixedAssetPurchase,
  goodsReceipt,
  sale,
  livestockReceipt,
  livestockExpense,
  livestockProductExpense,
  livestockMating,
  livestockBirth,
  livestockSale,
  livestockGrazing,
  cargoTrip,
  cargoTripExpense,
}

const _tabMeta = {
  _DocType.transactions: ('Amaliyotlar', Icons.swap_vert_rounded),
  _DocType.paymentSupplier: (
    "Yuk beruvchiga to'lov",
    Icons.local_shipping_rounded
  ),
  _DocType.paymentCustomer: ('Mijoz to\'lovi', Icons.storefront_rounded),
  _DocType.paymentIndividual: ("Jismoniy shaxs to'lovi", Icons.person_rounded),
  _DocType.paymentInvestor: ("Investor to'lovi", Icons.diversity_3_rounded),
  _DocType.expense: ('Xarajat', Icons.trending_down_rounded),
  _DocType.capitalContribution: ('Kapital kirim', Icons.savings_rounded),
  _DocType.cashConversion: ('Konvertatsiya', Icons.currency_exchange_rounded),
  _DocType.regionTransfer: ("Ichki o'tkazma", Icons.compare_arrows_rounded),
  _DocType.profitDistribution: ('Foyda taqsimoti', Icons.pie_chart_rounded),
  _DocType.investorOffset: (
    "Investor o'zaro hisobi",
    Icons.swap_horizontal_circle_rounded
  ),
  _DocType.opening: ('Kontragent qarzi', Icons.handshake_rounded),
  _DocType.cashOpeningBalance: (
    "Kassa qoldig'i",
    Icons.account_balance_wallet_rounded
  ),
  _DocType.investorOpeningBalance: (
    "Investor boshlang'ich qoldig'i",
    Icons.groups_2_rounded
  ),
  _DocType.fixedAssetOpeningBalance: (
    "Asosiy vosita boshlang'ich qoldig'i",
    Icons.inventory_rounded
  ),
  _DocType.fixedAssetPurchase: (
    'Asosiy vosita sotib olish',
    Icons.precision_manufacturing_rounded
  ),
  _DocType.goodsReceipt: ('Mahsulot kirimi', Icons.inventory_2_rounded),
  _DocType.sale: ('Savdo', Icons.point_of_sale_rounded),
  _DocType.livestockReceipt: ('Hayvon kirimi', Icons.pets_rounded),
  _DocType.livestockExpense: ('Partiya xarajati', Icons.request_quote_rounded),
  _DocType.livestockProductExpense: (
    'Partiyaga mahsulot xarajati',
    Icons.shopping_bag_rounded
  ),
  _DocType.livestockMating: ('Qochirish', Icons.favorite_border_rounded),
  _DocType.livestockBirth: ("Tug'ish", Icons.child_friendly_rounded),
  _DocType.livestockSale: ('Partiya sotuvi', Icons.sell_rounded),
  _DocType.livestockGrazing: ('Kunlik boquv', Icons.grass_rounded),
  _DocType.cargoTrip: ('Reys', Icons.local_shipping_rounded),
  _DocType.cargoTripExpense: ('Reys rasxodi', Icons.request_quote_rounded),
};

const _docTypeDescriptions = {
  _DocType.transactions: 'Kirim va chiqim tranzaksiyalari',
  _DocType.paymentSupplier: "Yuk beruvchiga to'langan mablag'",
  _DocType.paymentCustomer: "Mijozga to'langan mablag'",
  _DocType.paymentIndividual: "Jismoniy shaxsga to'langan mablag'",
  _DocType.paymentInvestor: "Investorga to'langan mablag'",
  _DocType.expense: 'Faqat chiqim hujjatlari',
  _DocType.capitalContribution: "Kapital sifatida kiritilgan mablag'",
  _DocType.cashConversion: "Kassadan kassaga pul o'tkazish",
  _DocType.regionTransfer: "Hududdan hududga pul o'tkazish",
  _DocType.profitDistribution: "Sof foyda/zararni investorlarga taqsimlash",
  _DocType.investorOffset: 'Kapital va qarzni bir-biriga hisobga olish',
  _DocType.opening: "Kontragentning boshlang'ich qarzi",
  _DocType.cashOpeningBalance: "Kassaning boshlang'ich qoldig'i",
  _DocType.investorOpeningBalance: "Investorning boshlang'ich qoldig'i",
  _DocType.fixedAssetOpeningBalance: "Asosiy vositaning boshlang'ich qoldig'i",
  _DocType.fixedAssetPurchase: 'Asosiy vositani sotib olish',
  _DocType.goodsReceipt: 'Yetkazib beruvchidan mahsulot kirimi',
  _DocType.sale: 'Ombordan mahsulot sotuvi',
  _DocType.livestockReceipt: 'Partiyaga hayvon kirimi, har biri o\'z narxi bilan',
  _DocType.livestockExpense: 'Partiyalarga taqsimlangan xarajat',
  _DocType.livestockProductExpense:
      'Partiyalarga taqsimlangan mahsulot xarajati',
  _DocType.livestockMating: "Qo'ylarni qo'chqorga qo'yish",
  _DocType.livestockBirth: "Qo'zilar tug'ilishi",
  _DocType.livestockSale: 'Partiyadan hayvon sotuvi',
  _DocType.livestockGrazing: "Yaylov partiyasining kunlik boquv yozuvi",
  _DocType.cargoTrip: "Moshinada yuk tashib tushgan pul",
  _DocType.cargoTripExpense: "Reysga bog'langan xarajat",
};

/// Mirrors the web app's "Hujjatlar" sidebar grouping.
const _docTypeGroups = <String, List<_DocType>>{
  "To'lov hujjatlari": [
    _DocType.paymentSupplier,
    _DocType.paymentCustomer,
    _DocType.paymentIndividual,
    _DocType.paymentInvestor,
  ],
  'Kassa': [
    _DocType.expense,
    _DocType.capitalContribution,
    _DocType.cashConversion,
    _DocType.regionTransfer,
    _DocType.profitDistribution,
    _DocType.investorOffset,
  ],
  'Asosiy vositalar': [_DocType.fixedAssetPurchase],
  'Ombor': [_DocType.goodsReceipt, _DocType.sale],
  'Chorvachilik': [
    _DocType.livestockReceipt,
    _DocType.livestockExpense,
    _DocType.livestockProductExpense,
    _DocType.livestockMating,
    _DocType.livestockBirth,
    _DocType.livestockSale,
    _DocType.livestockGrazing,
  ],
  'Yuk tashish': [_DocType.cargoTrip, _DocType.cargoTripExpense],
};

const _grazingSessionLabels = {
  'ertalab': 'Ertalabki boquv',
  'kechqurun': 'Kechki boquv',
};

const _docTypeGroupIcons = <String, IconData>{
  "To'lov hujjatlari": Icons.payments_rounded,
  'Kassa': Icons.point_of_sale_rounded,
  "Boshlang'ich holat": Icons.flag_rounded,
  'Asosiy vositalar': Icons.precision_manufacturing_rounded,
  'Ombor': Icons.warehouse_rounded,
  'Chorvachilik': Icons.pets_rounded,
  'Yuk tashish': Icons.local_shipping_rounded,
};

/// Level 1: a grouped list of document-type categories - mirrors the web
/// app's Hujjatlar sidebar groups, and the Ma'lumotlar tab's "category
/// first, detail screen second" pattern instead of switching between types
/// via an in-page tab bar. Tapping a row pushes [_DocTypeDetailScreen],
/// which owns everything specific to that type.
class DocumentsScreen extends StatelessWidget {
  final UserAccount account;
  const DocumentsScreen({super.key, required this.account});

  @override
  Widget build(BuildContext context) {
    final entries = _docTypeGroups.entries.toList();
    return ListView(
      physics:
          const AlwaysScrollableScrollPhysics(parent: BouncingScrollPhysics()),
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
      children: [
        GlassGroup(
          children: [
            for (var i = 0; i < entries.length; i++)
              GroupRow(
                icon: _docTypeGroupIcons[entries[i].key] ??
                    Icons.folder_rounded,
                gradient: AppColors.gradientAt(i),
                title: entries[i].key,
                // Which document types live inside - so the right group is
                // obvious without opening each one.
                subtitle:
                    entries[i].value.map((t) => _tabMeta[t]!.$1).join(', '),
                onTap: () {
                  final entry = entries[i];
                  // A group with a single type (e.g. Asosiy vositalar) opens
                  // straight to that type's list - an intermediate screen
                  // with only one row to tap would just be an extra step.
                  Navigator.of(context).push(
                    MaterialPageRoute(
                      builder: (_) => entry.value.length == 1
                          ? _DocTypeDetailScreen(
                              docType: entry.value.first, account: account)
                          : _DocTypeGroupScreen(
                              title: entry.key,
                              types: entry.value,
                              account: account),
                    ),
                  );
                },
              ),
          ],
        ),
      ],
    );
  }
}

/// Level 2: the document types within a single group (e.g. Yuk
/// beruvchiga/Mijoz/Jismoniy shaxs/Investor to'lovi under "To'lov
/// hujjatlari") - a vertical row list, same shape as Ma'lumotlar's
/// category-resource list.
class _DocTypeGroupScreen extends StatelessWidget {
  final String title;
  final List<_DocType> types;
  final UserAccount account;

  const _DocTypeGroupScreen(
      {required this.title, required this.types, required this.account});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(title)),
      body: ListView(
        physics: const AlwaysScrollableScrollPhysics(
            parent: BouncingScrollPhysics()),
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
        children: [
          _DocTypeRows(types: types, account: account),
        ],
      ),
    );
  }
}

/// Moved out of Hujjatlar into Sozlamalar per the user's request - renders
/// the four "Boshlang'ich holat" document types (Kassa qoldig'i,
/// Kontragent qarzi, Investor/Asosiy vosita boshlang'ich qoldig'i) as a
/// plain row list, embeddable directly inside [SettingsScreen] (no own
/// Scaffold/AppBar, unlike [_DocTypeGroupScreen]). Kassa qoldig'i and
/// Kontragent qarzi are kept as separate rows/lists (mirroring the web
/// app's separate 'opening-balance'/'opening-debt' doc types) rather than
/// merged into one combined list.
class OpeningBalanceSection extends StatelessWidget {
  final UserAccount account;
  const OpeningBalanceSection({super.key, required this.account});

  static const _types = [
    _DocType.cashOpeningBalance,
    _DocType.opening,
    _DocType.investorOpeningBalance,
    _DocType.fixedAssetOpeningBalance,
  ];

  @override
  Widget build(BuildContext context) {
    return ListView(
      physics:
          const AlwaysScrollableScrollPhysics(parent: BouncingScrollPhysics()),
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
      children: [
        _DocTypeRows(types: _types, account: account),
      ],
    );
  }
}

/// One glass panel listing several document types (title + description).
class _DocTypeRows extends StatelessWidget {
  final List<_DocType> types;
  final UserAccount account;
  const _DocTypeRows({required this.types, required this.account});

  @override
  Widget build(BuildContext context) {
    return GlassGroup(
      children: [
        for (var i = 0; i < types.length; i++)
          GroupRow(
            icon: _tabMeta[types[i]]!.$2,
            gradient: AppColors.gradientAt(i),
            title: _tabMeta[types[i]]!.$1,
            subtitle: _docTypeDescriptions[types[i]],
            onTap: () => Navigator.of(context).push(
              MaterialPageRoute(
                builder: (_) =>
                    _DocTypeDetailScreen(docType: types[i], account: account),
              ),
            ),
          ),
      ],
    );
  }
}

/// Level 2: the full add/edit/delete list for one document type - pushed on
/// top of [DocumentsScreen] with its own AppBar (title + back button) and
/// FAB, same shell shape as Ma'lumotlar's per-resource detail screen.
class _DocTypeDetailScreen extends StatefulWidget {
  final _DocType docType;
  final UserAccount account;

  /// Opened from the (+) "Yangi hujjat" sheet - show the add form at once.
  final bool openFormOnStart;

  /// Opened from the global search - prefill the list's search box.
  final String? initialQuery;

  const _DocTypeDetailScreen({
    required this.docType,
    required this.account,
    this.openFormOnStart = false,
    this.initialQuery,
  });

  @override
  State<_DocTypeDetailScreen> createState() => _DocTypeDetailScreenState();
}

class _DocTypeDetailScreenState extends State<_DocTypeDetailScreen> {
  final _amountFormat = appAmountFormat;
  final _dateFormat = DateFormat('dd.MM.yyyy');
  final _searchController = TextEditingController();

  _DocType get _docType => widget.docType;
  String _query = '';
  late Future<List<dynamic>> _future;

  /// Non-null for the four "To'lov hujjatlari" tabs - mirrors the web app's
  /// PAYMENT_COUNTERPARTY_TYPE preset lookup.
  String? get _paymentCounterpartyType {
    switch (_docType) {
      case _DocType.paymentSupplier:
        return 'supplier';
      case _DocType.paymentCustomer:
        return 'customer';
      case _DocType.paymentIndividual:
        return 'individual';
      case _DocType.paymentInvestor:
        return 'investor';
      default:
        return null;
    }
  }

  @override
  void initState() {
    super.initState();
    _future = _load();
    if (widget.initialQuery != null) {
      _searchController.text = widget.initialQuery!;
      _query = widget.initialQuery!.trim().toLowerCase();
    }
    _searchController.addListener(() {
      setState(() => _query = _searchController.text.trim().toLowerCase());
    });
    if (widget.openFormOnStart) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _openForm();
      });
    }
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  Future<List<dynamic>> _load() {
    switch (_docType) {
      case _DocType.transactions:
      case _DocType.paymentSupplier:
      case _DocType.paymentCustomer:
      case _DocType.paymentIndividual:
      case _DocType.paymentInvestor:
        return ApiClient.instance
            .getTransactions(counterpartyType: _paymentCounterpartyType);
      case _DocType.expense:
        return ApiClient.instance
            .getTransactions(type: 'chiqim', expenseOnly: true);
      case _DocType.capitalContribution:
        return ApiClient.instance.getCapitalContributions();
      case _DocType.cashConversion:
        return ApiClient.instance.getCashConversions();
      case _DocType.regionTransfer:
        return ApiClient.instance.getRegionTransfers();
      case _DocType.profitDistribution:
        return ApiClient.instance.getProfitDistributions();
      case _DocType.investorOffset:
        return ApiClient.instance.getInvestorOffsets();
      case _DocType.opening:
        return ApiClient.instance.getDebts();
      case _DocType.cashOpeningBalance:
        return ApiClient.instance.getCashOpeningBalances();
      case _DocType.investorOpeningBalance:
        return ApiClient.instance.getInvestorOpeningBalances();
      case _DocType.fixedAssetOpeningBalance:
        return ApiClient.instance.getFixedAssetOpeningBalances();
      case _DocType.fixedAssetPurchase:
        return ApiClient.instance.getFixedAssetPurchases();
      case _DocType.goodsReceipt:
        return ApiClient.instance.getGoodsReceipts();
      case _DocType.sale:
        return ApiClient.instance.getSales();
      case _DocType.livestockReceipt:
        return ApiClient.instance.getLivestockReceipts();
      case _DocType.livestockExpense:
        return ApiClient.instance.getLivestockExpenses();
      case _DocType.livestockProductExpense:
        return ApiClient.instance.getLivestockProductExpenses();
      case _DocType.livestockMating:
        return ApiClient.instance.getAllLivestockMatings();
      case _DocType.livestockBirth:
        return ApiClient.instance.getAllLivestockMatings(status: 'born');
      case _DocType.livestockSale:
        return ApiClient.instance.getLivestockSales();
      case _DocType.livestockGrazing:
        return ApiClient.instance.getLivestockGrazingLogs();
      case _DocType.cargoTrip:
        return ApiClient.instance.getCargoTrips();
      case _DocType.cargoTripExpense:
        return ApiClient.instance.getCargoTripExpenses();
    }
  }

  Future<void> _reload() async {
    setState(() {
      _future = _load();
    });
    await _future;
  }

  Future<void> _openForm({dynamic existing}) async {
    late final Widget sheet;
    switch (_docType) {
      case _DocType.transactions:
      case _DocType.paymentSupplier:
      case _DocType.paymentCustomer:
      case _DocType.paymentIndividual:
      case _DocType.paymentInvestor:
        sheet = TransactionFormSheet(
          existing: existing as CashTransaction?,
          defaultRegionId: widget.account.regionId,
          presetCounterpartyType: _paymentCounterpartyType,
        );
        break;
      case _DocType.expense:
        sheet = TransactionFormSheet(
          existing: existing as CashTransaction?,
          defaultRegionId: widget.account.regionId,
          expenseMode: true,
        );
        break;
      case _DocType.capitalContribution:
        sheet = TransactionFormSheet(
          existing: existing as CashTransaction?,
          defaultRegionId: widget.account.regionId,
          capitalMode: true,
        );
        break;
      case _DocType.cashConversion:
        sheet = CashConversionFormSheet(
          existing: existing as CashConversion?,
          defaultRegionId: widget.account.regionId,
        );
        break;
      case _DocType.regionTransfer:
        sheet = RegionTransferFormSheet(
          existing: existing as RegionTransfer?,
          defaultRegionId: widget.account.regionId,
        );
        break;
      case _DocType.profitDistribution:
        sheet = ProfitDistributionFormSheet(
          existing: existing as ProfitDistribution?,
          defaultRegionId: widget.account.regionId,
        );
        break;
      case _DocType.investorOffset:
        sheet = InvestorOffsetFormSheet(
          existing: existing as InvestorOffset?,
          defaultRegionId: widget.account.regionId,
        );
        break;
      case _DocType.opening:
        sheet = OpeningFormSheet(
          existing: existing,
          defaultRegionId: widget.account.regionId,
          kind: OpeningKind.debt,
        );
        break;
      case _DocType.cashOpeningBalance:
        sheet = OpeningFormSheet(
          existing: existing,
          defaultRegionId: widget.account.regionId,
          kind: OpeningKind.balance,
        );
        break;
      case _DocType.investorOpeningBalance:
        sheet = InvestorOpeningBalanceFormSheet(
          existing: existing as InvestorOpeningBalance?,
          defaultRegionId: widget.account.regionId,
        );
        break;
      case _DocType.fixedAssetOpeningBalance:
        sheet = FixedAssetOpeningBalanceFormSheet(
          existing: existing as FixedAssetOpeningBalance?,
          defaultRegionId: widget.account.regionId,
        );
        break;
      case _DocType.fixedAssetPurchase:
        sheet = FixedAssetPurchaseFormSheet(
          existing: existing as FixedAssetPurchase?,
          defaultRegionId: widget.account.regionId,
        );
        break;
      case _DocType.goodsReceipt:
        sheet = GoodsReceiptFormSheet(
          existing: existing as GoodsReceipt?,
          account: widget.account,
        );
        break;
      case _DocType.sale:
        sheet = SaleFormSheet(
          existing: existing as Sale?,
          account: widget.account,
        );
        break;
      case _DocType.livestockReceipt:
        sheet = LivestockReceiptFormSheet(existing: existing as LivestockReceipt?);
        break;
      case _DocType.livestockExpense:
        sheet = LivestockExpenseFormSheet(
          defaultRegionId: widget.account.regionId,
          existing: existing as LivestockExpense?,
        );
        break;
      case _DocType.livestockProductExpense:
        sheet = LivestockProductExpenseFormSheet(
          defaultRegionId: widget.account.regionId,
          existing: existing as LivestockProductExpense?,
        );
        break;
      case _DocType.livestockMating:
        sheet = const LivestockMatingFormSheet();
        break;
      case _DocType.livestockBirth:
        sheet = const LivestockBirthFormSheet();
        break;
      case _DocType.livestockSale:
        sheet = LivestockSaleFormSheet(
          defaultRegionId: widget.account.regionId,
        );
        break;
      case _DocType.livestockGrazing:
        sheet = LivestockGrazingLogFormSheet(
          defaultRegionId: widget.account.regionId,
        );
        break;
      case _DocType.cargoTrip:
        sheet = CargoTripFormSheet(
          defaultRegionId: widget.account.regionId,
          existing: existing as CargoTrip?,
        );
        break;
      case _DocType.cargoTripExpense:
        sheet = CargoTripExpenseFormSheet(
          defaultRegionId: widget.account.regionId,
          existing: existing as CargoTripExpense?,
        );
        break;
    }
    final saved = await showAppFormSheet<bool>(context, (_) => sheet);
    if (saved == true) _reload();
  }

  Future<void> _delete(dynamic item) async {
    String confirmMessage;
    if (item is LivestockGrazingLog) {
      confirmMessage = "Ushbu kunlik boquv yozuvi o'chirilsinmi?";
    } else if (item is LivestockMating) {
      confirmMessage = _docType == _DocType.livestockBirth
          ? "${item.eweTag} tug'ishi bekor qilinsinmi? ${item.lambs.length} ta qo'zi o'chiriladi, onaning narxi tiklanadi."
          : item.status == 'born'
              ? "${item.eweTag} qochirish yozuvi o'chirilsinmi? Tug'ish ham bekor bo'ladi, qo'zilar o'chiriladi."
              : "${item.eweTag} qochirish yozuvi o'chirilsinmi?";
    } else {
      final double amount = item is CashTransaction
          ? item.amount
          : item is CounterpartyDebt
              ? item.amount
              : item is CashOpeningBalance
                  ? item.amount
                  : item is CashConversion
                      ? item.fromAmount
                      : item is RegionTransfer
                          ? item.amount
                          : item is ProfitDistribution
                              ? item.profitAmount
                              : item is InvestorOffset
                          ? item.amount.abs()
                          : item is InvestorOpeningBalance
                          ? item.amount
                          : item is FixedAssetOpeningBalance
                              ? item.amount
                              : item is FixedAssetPurchase
                                  ? item.amount
                                  : item is GoodsReceipt
                                      ? item.totalAmount
                                      : item is Sale
                                          ? item.totalAmount
                                          : item is LivestockReceipt
                                              ? item.totalAmount
                                              : item is LivestockExpense
                                                  ? item.totalAmount
                                                  : item
                                                          is LivestockProductExpense
                                                      ? item.totalAmount
                                                      : item is LivestockSale
                                                          ? item.saleAmount
                                                          : item is CargoTrip
                                                              ? item.amount
                                                              : (item
                                                                      as CargoTripExpense)
                                                                  .amount;
      confirmMessage =
          '${_amountFormat.format(amount)} summali hujjat o\'chirilsinmi?';
    }

    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text("O'chirish"),
        content: Text(confirmMessage),
        actions: [
          TextButton(
              onPressed: () => Navigator.of(context).pop(false),
              child: const Text('Bekor qilish')),
          FilledButton(
              onPressed: () => Navigator.of(context).pop(true),
              child: const Text("O'chirish")),
        ],
      ),
    );
    if (confirmed != true) return;

    try {
      if (item is CashTransaction) {
        await ApiClient.instance.deleteTransaction(item.id);
      } else if (item is CounterpartyDebt) {
        await ApiClient.instance.deleteDebt(item.id);
      } else if (item is CashOpeningBalance) {
        await ApiClient.instance.deleteCashOpeningBalance(item.id);
      } else if (item is CashConversion) {
        await ApiClient.instance.deleteCashConversion(item.id);
      } else if (item is RegionTransfer) {
        await ApiClient.instance.deleteRegionTransfer(item.id);
      } else if (item is ProfitDistribution) {
        await ApiClient.instance.deleteProfitDistribution(item.id);
      } else if (item is InvestorOffset) {
        await ApiClient.instance.deleteInvestorOffset(item.id);
      } else if (item is InvestorOpeningBalance) {
        await ApiClient.instance.deleteInvestorOpeningBalance(item.id);
      } else if (item is FixedAssetOpeningBalance) {
        await ApiClient.instance.deleteFixedAssetOpeningBalance(item.id);
      } else if (item is FixedAssetPurchase) {
        await ApiClient.instance.deleteFixedAssetPurchase(item.id);
      } else if (item is GoodsReceipt) {
        await ApiClient.instance.deleteGoodsReceipt(item.id);
      } else if (item is Sale) {
        await ApiClient.instance.deleteSale(item.id);
      } else if (item is LivestockReceipt) {
        await ApiClient.instance.deleteLivestockReceipt(item.id);
      } else if (item is LivestockExpense) {
        await ApiClient.instance.deleteLivestockExpense(item.id);
      } else if (item is LivestockProductExpense) {
        await ApiClient.instance.deleteLivestockProductExpense(item.id);
      } else if (item is LivestockSale) {
        await ApiClient.instance.deleteLivestockSale(item.id);
      } else if (item is LivestockGrazingLog) {
        await ApiClient.instance.deleteLivestockGrazingLog(item.id);
      } else if (item is LivestockMating) {
        if (_docType == _DocType.livestockBirth) {
          await ApiClient.instance.undoLivestockBirth(item.id);
        } else {
          await ApiClient.instance.deleteLivestockMating(item.id);
        }
      } else if (item is CargoTrip) {
        await ApiClient.instance.deleteCargoTrip(item.id);
      } else if (item is CargoTripExpense) {
        await ApiClient.instance.deleteCargoTripExpense(item.id);
      }
      _reload();
    } on ApiException catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(error.message)));
    }
  }

  bool _matches(dynamic item) {
    if (_query.isEmpty) return true;
    final haystack = <String?>[];
    if (item is CashTransaction) {
      haystack.addAll([
        item.note,
        item.counterpartyName,
        item.expenseNameName,
        item.expenseTypeName,
        item.cashRegisterName,
        item.regionName,
        item.invoiceNumber?.toString(),
      ]);
    } else if (item is CounterpartyDebt) {
      haystack.addAll([
        item.note,
        item.counterpartyName,
        item.regionName,
        item.currencyName,
        item.invoiceNumber?.toString(),
      ]);
    } else if (item is CashOpeningBalance) {
      haystack.addAll([
        item.note,
        item.cashRegisterName,
        item.regionName,
        item.currencyName,
        item.invoiceNumber?.toString(),
      ]);
    } else if (item is CashConversion) {
      haystack.addAll([
        item.note,
        item.fromCashRegisterName,
        item.toCashRegisterName,
        item.regionName,
        item.invoiceNumber?.toString(),
      ]);
    } else if (item is RegionTransfer) {
      haystack.addAll([
        item.note,
        item.fromRegionName,
        item.toRegionName,
        item.fromCashRegisterName,
        item.toCashRegisterName,
        item.investorName,
        item.invoiceNumber?.toString(),
      ]);
    } else if (item is ProfitDistribution) {
      haystack.addAll([
        item.note,
        item.regionName,
        item.currencyName,
        item.investorNames,
        item.invoiceNumber?.toString(),
      ]);
    } else if (item is InvestorOffset) {
      haystack.addAll([
        item.note,
        item.investorName,
        item.regionName,
        item.currencyName,
        item.invoiceNumber?.toString(),
      ]);
    } else if (item is InvestorOpeningBalance) {
      haystack.addAll([
        item.note,
        item.investorName,
        item.regionName,
        item.currencyName,
        item.invoiceNumber?.toString(),
      ]);
    } else if (item is FixedAssetOpeningBalance) {
      haystack.addAll([
        item.note,
        item.fixedAssetName,
        item.regionName,
        item.invoiceNumber?.toString(),
      ]);
    } else if (item is FixedAssetPurchase) {
      haystack.addAll([
        item.note,
        item.fixedAssetName,
        item.counterpartyName,
        item.regionName,
        item.currencyName,
        item.invoiceNumber?.toString(),
      ]);
    } else if (item is GoodsReceipt) {
      haystack.addAll([
        item.note,
        item.supplierName,
        item.branchName,
        item.regionName,
        item.warehouseName,
        item.invoiceNumber?.toString(),
      ]);
    } else if (item is Sale) {
      haystack.addAll([
        item.note,
        item.counterpartyName,
        item.branchName,
        item.regionName,
        item.warehouseName,
        item.invoiceNumber?.toString(),
      ]);
    } else if (item is LivestockReceipt) {
      haystack.addAll([
        item.batchName,
        item.supplierName,
        item.regionName,
        item.warehouseName,
        item.note,
        item.invoiceNumber?.toString(),
        ...item.lines.map((l) => l.tagNumber),
      ]);
    } else if (item is LivestockExpense) {
      haystack.addAll([
        item.expenseTypeName,
        item.regionName,
        item.note,
        item.invoiceNumber?.toString(),
      ]);
    } else if (item is LivestockProductExpense) {
      haystack.addAll([
        item.productName,
        item.warehouseName,
        item.regionName,
        item.note,
        item.invoiceNumber?.toString(),
      ]);
    } else if (item is LivestockSale) {
      haystack.addAll([
        item.animalName,
        item.regionName,
        item.note,
        item.invoiceNumber?.toString(),
      ]);
    } else if (item is LivestockGrazingLog) {
      haystack.addAll([
        item.animalName,
        item.warehouseName,
        item.regionName,
        ...item.herders,
      ]);
    } else if (item is CargoTrip) {
      haystack.addAll([
        item.regionName,
        item.cashRegisterName,
        item.note,
        item.invoiceNumber?.toString(),
      ]);
    } else if (item is CargoTripExpense) {
      haystack.addAll([
        item.expenseTypeName,
        item.regionName,
        item.cashRegisterName,
        item.note,
        item.invoiceNumber?.toString(),
        item.cargoTripInvoiceNumber?.toString(),
      ]);
    }
    return haystack
        .whereType<String>()
        .any((s) => s.toLowerCase().contains(_query));
  }

  Widget _iconBadge(IconData icon, List<Color> gradient) {
    return Container(
      width: 44,
      height: 44,
      decoration: BoxDecoration(
        gradient: LinearGradient(
          colors: gradient,
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
        borderRadius: BorderRadius.circular(14),
      ),
      child: Icon(icon, color: Colors.white, size: 20),
    );
  }

  Widget _swipeAction(
      {required Alignment alignment,
      required Color color,
      required IconData icon,
      required String label}) {
    final isLeft = alignment == Alignment.centerLeft;
    return Container(
      decoration:
          BoxDecoration(color: color, borderRadius: BorderRadius.circular(18)),
      alignment: alignment,
      padding: const EdgeInsets.symmetric(horizontal: 22),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment:
            isLeft ? CrossAxisAlignment.start : CrossAxisAlignment.end,
        children: [
          Icon(icon, color: Colors.white, size: 22),
          const SizedBox(height: 4),
          Text(label,
              style: const TextStyle(
                  color: Colors.white,
                  fontSize: 11,
                  fontWeight: FontWeight.bold)),
        ],
      ),
    );
  }

  /// Shared row shell for every doc kind - a flat "bank statement" row
  /// (small tinted circle icon, title/subtitle on the left, amount bold on
  /// the right) instead of the previous floating shadow card, separated by
  /// hairline dividers rather than gaps. Swipe-to-edit/delete is unchanged.
  Widget _buildCompactRow({
    required Key key,
    required IconData icon,
    required Color color,
    required String title,
    String? subtitle,
    required String amountText,
    required VoidCallback onTap,
    required VoidCallback onEdit,
    required VoidCallback onDelete,
    int titleMaxLines = 1,
    int subtitleMaxLines = 1,
  }) {
    final colorScheme = Theme.of(context).colorScheme;
    return FadeSlideIn(
      offsetY: 14,
      child: Dismissible(
      key: key,
      direction: DismissDirection.horizontal,
      confirmDismiss: (direction) async {
        if (direction == DismissDirection.startToEnd) {
          onEdit();
        } else {
          onDelete();
        }
        return false;
      },
      background: _swipeAction(
          alignment: Alignment.centerLeft,
          color: colorScheme.primary,
          icon: Icons.edit_rounded,
          label: 'Tahrirlash'),
      secondaryBackground: _swipeAction(
          alignment: Alignment.centerRight,
          color: AppColors.expense,
          icon: Icons.delete_rounded,
          label: "O'chirish"),
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          onTap: onTap,
          onDoubleTap: onEdit,
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 13, horizontal: 4),
            child: Row(
              children: [
                Container(
                  width: 38,
                  height: 38,
                  decoration: BoxDecoration(
                      color: color.withValues(alpha: 0.12),
                      shape: BoxShape.circle),
                  child: Icon(icon, color: color, size: 18),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(title,
                          maxLines: titleMaxLines,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                              fontWeight: FontWeight.w600, fontSize: 14.5)),
                      if (subtitle != null && subtitle.isNotEmpty) ...[
                        const SizedBox(height: 2),
                        Text(subtitle,
                            maxLines: subtitleMaxLines,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                                fontSize: 12,
                                color: colorScheme.onSurfaceVariant)),
                      ],
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                Text(amountText,
                    style: TextStyle(
                        color: color,
                        fontWeight: FontWeight.bold,
                        fontSize: 15)),
              ],
            ),
          ),
        ),
      ),
      ),
    );
  }

  Widget _rowDivider() {
    final colorScheme = Theme.of(context).colorScheme;
    return Divider(height: 1, indent: 50, color: colorScheme.outlineVariant);
  }

  /// Groups already-sorted (server returns newest-first) transactions into
  /// "Bugun"/"Kecha"/date sections so a long history reads as a timeline
  /// instead of one undifferentiated list.
  String _dateSectionLabel(DateTime date) {
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    final target = DateTime(date.year, date.month, date.day);
    switch (today.difference(target).inDays) {
      case 0:
        return 'Bugun';
      case 1:
        return 'Kecha';
      default:
        return _dateFormat.format(date);
    }
  }

  List<MapEntry<String, List<CashTransaction>>> _groupByDate(
      List<CashTransaction> transactions) {
    final groups = <String, List<CashTransaction>>{};
    for (final t in transactions) {
      groups.putIfAbsent(_dateSectionLabel(t.transactionDate), () => []).add(t);
    }
    return groups.entries.toList();
  }

  Widget _sectionHeader(String label, {String? totalText}) {
    final colorScheme = Theme.of(context).colorScheme;
    return Padding(
      padding: const EdgeInsets.only(top: 4, bottom: 10),
      child: Row(
        children: [
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
            decoration: BoxDecoration(
              color: colorScheme.primaryContainer.withValues(alpha: 0.6),
              borderRadius: BorderRadius.circular(999),
            ),
            child: Text(label,
                style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.bold,
                    color: colorScheme.onPrimaryContainer)),
          ),
          const SizedBox(width: 10),
          Expanded(
              child: Divider(color: colorScheme.outlineVariant, height: 1)),
          if (totalText != null) ...[
            const SizedBox(width: 10),
            Text(totalText,
                style: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.bold,
                    color: AppColors.expense)),
          ],
        ],
      ),
    );
  }

  Widget _buildTransactionTile(CashTransaction t) {
    final color = t.isKirim ? AppColors.income : AppColors.expense;
    final sign = t.isKirim ? '+' : '−';
    final counterpartyOrExpense = t.counterpartyName ??
        t.investorName ??
        t.expenseNameName ??
        t.expenseTypeName ??
        '';
    final subtitle = [
      if (t.invoiceNumber != null) '№${t.invoiceNumber}',
      t.regionName ?? '',
      // Investor to'lovi Kapital yoki Foyda bo'lishi mumkin va ular butunlay
      // boshqa qoldiqqa tegadi - ro'yxatdan ham ajratib turishi kerak.
      if (t.investorPaymentType != null)
        t.investorPaymentType == 'kapital' ? 'Kapital' : 'Foyda',
      counterpartyOrExpense.isNotEmpty ? counterpartyOrExpense : (t.note ?? ''),
    ].where((c) => c.isNotEmpty).join(' · ');

    return _buildCompactRow(
      key: ValueKey('tx-${t.id}'),
      icon: t.isKirim ? Icons.call_received_rounded : Icons.call_made_rounded,
      color: color,
      title: t.cashRegisterName,
      subtitle: subtitle,
      amountText: '$sign${_amountFormat.format(t.amount)}',
      onTap: () => _showDetail(t),
      onEdit: () => _openForm(existing: t),
      onDelete: () => _delete(t),
    );
  }

  Widget _buildDebtTile(CounterpartyDebt d) {
    final color = d.theyOweUs ? AppColors.income : AppColors.expense;
    final subtitle = [
      if (d.invoiceNumber != null) '№${d.invoiceNumber}',
      d.currencyName,
      d.regionName ?? '',
      _dateFormat.format(d.transactionDate),
    ].where((c) => c.isNotEmpty).join(' · ');

    return _buildCompactRow(
      key: ValueKey('debt-${d.id}'),
      icon: d.theyOweUs ? Icons.call_received_rounded : Icons.call_made_rounded,
      color: color,
      title: d.counterpartyName ??
          (d.theyOweUs ? 'Bizga qarzdor' : 'Biz qarzdormiz'),
      subtitle: subtitle,
      amountText: _amountFormat.format(d.amount),
      onTap: () => _showDetail(d),
      onEdit: () => _openForm(existing: d),
      onDelete: () => _delete(d),
    );
  }

  Widget _buildBalanceTile(CashOpeningBalance b) {
    const color = AppColors.income;
    final subtitle = [
      if (b.invoiceNumber != null) '№${b.invoiceNumber}',
      b.regionName,
      _dateFormat.format(b.transactionDate),
    ].where((c) => c.isNotEmpty).join(' · ');

    return _buildCompactRow(
      key: ValueKey('bal-${b.id}'),
      icon: Icons.account_balance_wallet_rounded,
      color: color,
      title: b.cashRegisterName,
      subtitle: subtitle,
      amountText: '${_amountFormat.format(b.amount)} ${b.currencyName}',
      onTap: () => _showDetail(b),
      onEdit: () => _openForm(existing: b),
      onDelete: () => _delete(b),
    );
  }

  Widget _buildCashConversionTile(CashConversion c) {
    final color = AppColors.gradientAt(1).first;
    final subtitle = [
      if (c.invoiceNumber != null) '№${c.invoiceNumber}',
      c.regionName ?? '',
      _dateFormat.format(c.transactionDate),
    ].where((s) => s.isNotEmpty).join(' · ');

    return _buildCompactRow(
      key: ValueKey('cc-${c.id}'),
      icon: Icons.currency_exchange_rounded,
      color: color,
      title: '${c.fromCashRegisterName} → ${c.toCashRegisterName}',
      subtitle: subtitle,
      amountText: '${_amountFormat.format(c.fromAmount)} ${c.fromCurrencyName}',
      onTap: () => _showDetail(c),
      onEdit: () => _openForm(existing: c),
      onDelete: () => _delete(c),
    );
  }

  Widget _buildRegionTransferTile(RegionTransfer t) {
    final color = AppColors.gradientAt(1).first;
    final subtitle = [
      if (t.invoiceNumber != null) '№${t.invoiceNumber}',
      t.investorName,
      _dateFormat.format(t.transactionDate),
    ].where((s) => s.isNotEmpty).join(' · ');

    return _buildCompactRow(
      key: ValueKey('rt-${t.id}'),
      icon: Icons.compare_arrows_rounded,
      color: color,
      title: '${t.fromRegionName} → ${t.toRegionName}',
      subtitle: subtitle,
      amountText:
          '${_amountFormat.format(t.amount)} ${t.currencyName ?? ''}',
      onTap: () => _showDetail(t),
      onEdit: () => _openForm(existing: t),
      onDelete: () => _delete(t),
    );
  }

  Widget _buildProfitDistributionTile(ProfitDistribution p) {
    final isProfit = p.profitAmount >= 0;
    final color = isProfit ? AppColors.income : AppColors.expense;
    final subtitle = [
      if (p.invoiceNumber != null) '№${p.invoiceNumber}',
      p.investorNames.isNotEmpty ? p.investorNames : p.regionName ?? '',
      _dateFormat.format(p.transactionDate),
    ].where((s) => s.isNotEmpty).join(' · ');

    return _buildCompactRow(
      key: ValueKey('pd-${p.id}'),
      icon: Icons.pie_chart_rounded,
      color: color,
      title: isProfit ? 'Foyda' : 'Zarar',
      subtitle: subtitle,
      amountText: '${_amountFormat.format(p.profitAmount)} ${p.currencyName}',
      onTap: () => _showDetail(p),
      onEdit: () => _openForm(existing: p),
      onDelete: () => _delete(p),
    );
  }

  // Musbat summa - kapital ORTADI (qarzimiz kapitalga o'tdi), manfiy -
  // kapital KAMAYADI (qarz kapitaldan yopildi); shuning uchun rang ham
  // kapitalning yo'nalishi bo'yicha tanlanadi.
  Widget _buildInvestorOffsetTile(InvestorOffset o) {
    final color = o.toCapital ? AppColors.income : AppColors.expense;
    final subtitle = [
      if (o.invoiceNumber != null) '№${o.invoiceNumber}',
      o.investorName,
      o.regionName ?? '',
      _dateFormat.format(o.transactionDate),
    ].where((s) => s.isNotEmpty).join(' · ');

    return _buildCompactRow(
      key: ValueKey('io-${o.id}'),
      icon: Icons.swap_horizontal_circle_rounded,
      color: color,
      title: o.toCapital ? 'Qarz → Kapital' : 'Kapital → Qarz',
      subtitle: subtitle,
      amountText: '${_amountFormat.format(o.amount.abs())} ${o.currencyName}',
      onTap: () => _showDetail(o),
      onEdit: () => _openForm(existing: o),
      onDelete: () => _delete(o),
    );
  }

  Widget _buildInvestorOpeningBalanceTile(InvestorOpeningBalance b) {
    const color = AppColors.income;
    final subtitle = [
      if (b.invoiceNumber != null) '№${b.invoiceNumber}',
      b.regionName,
      _dateFormat.format(b.transactionDate),
    ].where((s) => s.isNotEmpty).join(' · ');

    return _buildCompactRow(
      key: ValueKey('iob-${b.id}'),
      icon: Icons.groups_2_rounded,
      color: color,
      title: b.investorName,
      subtitle: subtitle,
      amountText: '${_amountFormat.format(b.amount)} ${b.currencyName ?? ''}',
      onTap: () => _showDetail(b),
      onEdit: () => _openForm(existing: b),
      onDelete: () => _delete(b),
    );
  }

  Widget _buildFixedAssetOpeningBalanceTile(FixedAssetOpeningBalance b) {
    const color = AppColors.income;
    final subtitle = [
      if (b.invoiceNumber != null) '№${b.invoiceNumber}',
      b.regionName,
      '${b.usefulLifeMonths} oy',
    ].where((s) => s.isNotEmpty).join(' · ');

    return _buildCompactRow(
      key: ValueKey('faob-${b.id}'),
      icon: Icons.inventory_rounded,
      color: color,
      title: b.fixedAssetName,
      subtitle: subtitle,
      amountText: _amountFormat.format(b.amount),
      onTap: () => _showDetail(b),
      onEdit: () => _openForm(existing: b),
      onDelete: () => _delete(b),
    );
  }

  Widget _buildFixedAssetPurchaseTile(FixedAssetPurchase p) {
    const color = AppColors.expense;
    final subtitle = [
      if (p.invoiceNumber != null) '№${p.invoiceNumber}',
      p.counterpartyName,
      p.regionName,
    ].where((s) => s.isNotEmpty).join(' · ');

    return _buildCompactRow(
      key: ValueKey('fap-${p.id}'),
      icon: Icons.precision_manufacturing_rounded,
      color: color,
      title: p.fixedAssetName,
      subtitle: subtitle,
      amountText: '${_amountFormat.format(p.amount)} ${p.currencyName}',
      onTap: () => _showDetail(p),
      onEdit: () => _openForm(existing: p),
      onDelete: () => _delete(p),
    );
  }

  Widget _buildGoodsReceiptTile(GoodsReceipt r) {
    final color = AppColors.gradientAt(3).first;
    final subtitle = [
      if (r.invoiceNumber != null) '№${r.invoiceNumber}',
      r.branchName,
      '${r.items.length} mahsulot',
    ].where((c) => c.isNotEmpty).join(' · ');

    return _buildCompactRow(
      key: ValueKey('gr-${r.id}'),
      icon: Icons.inventory_2_rounded,
      color: color,
      title: r.supplierName,
      subtitle: subtitle,
      amountText: '${_amountFormat.format(r.totalAmount)} ${r.currencyName}',
      onTap: () => _showDetail(r),
      onEdit: () => _openForm(existing: r),
      onDelete: () => _delete(r),
    );
  }

  Widget _buildSaleTile(Sale s) {
    const color = AppColors.income;
    final subtitle = [
      if (s.invoiceNumber != null) '№${s.invoiceNumber}',
      s.counterpartyName ?? s.branchName,
      '${s.items.length} mahsulot',
    ].where((c) => c.isNotEmpty).join(' · ');

    return _buildCompactRow(
      key: ValueKey('sale-${s.id}'),
      icon: Icons.point_of_sale_rounded,
      color: color,
      title: s.counterpartyName ?? s.warehouseName,
      subtitle: subtitle,
      amountText: '${_amountFormat.format(s.totalAmount)} ${s.currencyName}',
      onTap: () => _showDetail(s),
      onEdit: () => _openForm(existing: s),
      onDelete: () => _delete(s),
    );
  }

  Widget _buildLivestockReceiptTile(LivestockReceipt r) {
    final color = AppColors.gradientAt(0).first;
    final subtitle = [
      if (r.invoiceNumber != null) '№${r.invoiceNumber}',
      r.supplierName,
      '${r.headCount} bosh',
      if (r.legacyHeadCount > 0) 'eski partiya',
    ].where((c) => c.isNotEmpty).join(' · ');

    return _buildCompactRow(
      key: ValueKey('lr-${r.id}'),
      icon: Icons.pets_rounded,
      color: color,
      title: r.batchName,
      subtitle: subtitle,
      amountText: '${_amountFormat.format(r.totalAmount)} ${r.currencyName}',
      onTap: () => _showDetail(r),
      onEdit: () => _openForm(existing: r),
      onDelete: () => _delete(r),
    );
  }

  Widget _buildLivestockExpenseTile(LivestockExpense e) {
    const color = AppColors.expense;
    final subtitle = [
      if (e.invoiceNumber != null) '№${e.invoiceNumber}',
      e.regionName,
      '${e.allocations.length} partiya',
    ].where((c) => c.isNotEmpty).join(' · ');

    return _buildCompactRow(
      key: ValueKey('le-${e.id}'),
      icon: Icons.request_quote_rounded,
      color: color,
      title: e.expenseNameName == null || e.expenseNameName!.isEmpty
          ? e.expenseTypeName
          : '${e.expenseTypeName} · ${e.expenseNameName}',
      subtitle: subtitle,
      amountText: _amountFormat.format(e.totalAmount),
      onTap: () => _showDetail(e),
      onEdit: () => _openForm(existing: e),
      onDelete: () => _delete(e),
    );
  }

  Widget _buildCargoTripTile(CargoTrip t) {
    final subtitle = [
      t.regionName,
      t.cashRegisterName,
    ].where((c) => c.isNotEmpty).join(' · ');

    return _buildCompactRow(
      key: ValueKey('cgt-${t.id}'),
      icon: Icons.local_shipping_rounded,
      color: AppColors.income,
      title: t.invoiceNumber != null ? '№${t.invoiceNumber}' : 'Reys',
      subtitle: subtitle,
      amountText:
          '+${_amountFormat.format(t.amount)} ${t.currencyName ?? ''}'.trim(),
      onTap: () => _showDetail(t),
      onEdit: () => _openForm(existing: t),
      onDelete: () => _delete(t),
    );
  }

  Widget _buildCargoTripExpenseTile(CargoTripExpense e) {
    final subtitle = [
      if (e.cargoTripInvoiceNumber != null) 'Reys №${e.cargoTripInvoiceNumber}',
      e.regionName,
      e.cashRegisterName,
    ].where((c) => c.isNotEmpty).join(' · ');

    return _buildCompactRow(
      key: ValueKey('cte-${e.id}'),
      icon: Icons.request_quote_rounded,
      color: AppColors.expense,
      title: e.expenseTypeName,
      subtitle: subtitle,
      amountText:
          '−${_amountFormat.format(e.amount)} ${e.currencyName ?? ''}'.trim(),
      onTap: () => _showDetail(e),
      onEdit: () => _openForm(existing: e),
      onDelete: () => _delete(e),
    );
  }

  void _showNoEditMessage() {
    ScaffoldMessenger.of(context).showSnackBar(const SnackBar(
        content: Text(
            "Bu hujjat turini tahrirlab bo'lmaydi, faqat o'chirish mumkin.")));
  }

  Widget _buildLivestockProductExpenseTile(LivestockProductExpense e) {
    final color = AppColors.gradientAt(2).first;
    final subtitle = [
      if (e.invoiceNumber != null) '№${e.invoiceNumber}',
      e.warehouseName,
      '${e.allocations.length} partiya',
    ].where((c) => c.isNotEmpty).join(' · ');

    return _buildCompactRow(
      key: ValueKey('lpe-${e.id}'),
      icon: Icons.shopping_bag_rounded,
      color: color,
      title: e.productName,
      subtitle: subtitle,
      amountText: _amountFormat.format(e.totalAmount),
      onTap: () => _showDetail(e),
      onEdit: () => _openForm(existing: e),
      onDelete: () => _delete(e),
    );
  }

  Widget _buildLivestockSaleTile(LivestockSale s) {
    const color = AppColors.income;
    final subtitle = [
      if (s.invoiceNumber != null) '№${s.invoiceNumber}',
      s.regionName,
      '${s.headCount} bosh',
      s.animalTags.join(', '),
    ].where((c) => c.isNotEmpty).join(' · ');

    return _buildCompactRow(
      key: ValueKey('ls-${s.id}'),
      icon: Icons.sell_rounded,
      color: color,
      title: s.animalName,
      subtitle: subtitle,
      amountText: _amountFormat.format(s.saleAmount),
      onTap: () => _showDetail(s),
      onEdit: () => _showNoEditMessage(),
      onDelete: () => _delete(s),
    );
  }

  String _isoDate(String? value) =>
      value == null ? '' : value.split('-').reversed.join('.');

  /// Bo'g'oz qo'yni o'ngga surish - "bo'g'oz bo'lmadi" (tahrirlash yo'q).
  Future<void> _failMating(LivestockMating m) async {
    if (m.status != 'pregnant') {
      _showNoEditMessage();
      return;
    }
    final ok = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text("${m.eweTag} bo'g'oz bo'lmadimi?"),
        content: const Text("Yozuv \"Bekor qilingan\" bo'ladi va ogohlantirishdan chiqadi."),
        actions: [
          TextButton(
              onPressed: () => Navigator.of(context).pop(false),
              child: const Text('Yo\'q')),
          FilledButton(
              onPressed: () => Navigator.of(context).pop(true),
              child: const Text('Ha')),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await ApiClient.instance.failLivestockMating(m.id);
      _reload();
    } on ApiException catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(error.message)));
      }
    }
  }

  Widget _buildLivestockMatingTile(LivestockMating m) {
    const statusLabels = {
      'pregnant': "Bo'g'oz",
      'born': "Tug'di",
      'failed': 'Bekor qilingan',
    };
    final isBirth = _docType == _DocType.livestockBirth;
    final subtitle = isBirth
        ? [
            m.batchName,
            "Tug'ilgan: ${_isoDate(m.birthDate)}",
            m.lambs.map((l) => l.tagNumber).join(', '),
          ].where((c) => c.isNotEmpty).join(' · ')
        : [
            [
              "Qo'chqor ${m.ramTag ?? '—'}",
              m.batchName,
            ].where((c) => c.isNotEmpty).join(' · '),
            "${_isoDate(m.matingDate)} → ${m.status == 'born' ? "tug'di ${_isoDate(m.birthDate)}" : "tug'ish ${_isoDate(m.expectedBirthDate)}"}",
          ].join('\n');
    return _buildCompactRow(
      key: ValueKey('lm-${_docType.name}-${m.id}'),
      icon: isBirth ? Icons.child_friendly_rounded : Icons.favorite_border_rounded,
      color: AppColors.gradientAt(isBirth ? 2 : 3).first,
      title: isBirth
          ? '${m.eweTag} ${m.eweName} ← ${m.ramTag ?? '—'}'
          : '${m.eweTag} ${m.eweName}',
      subtitle: subtitle,
      titleMaxLines: 2,
      subtitleMaxLines: 2,
      amountText: isBirth
          ? "${m.lambs.length} qo'zi"
          : statusLabels[m.status] ?? m.status,
      onTap: () => _showDetail(m),
      onEdit: () => isBirth ? _showNoEditMessage() : _failMating(m),
      onDelete: () => _delete(m),
    );
  }

  Widget _buildLivestockGrazingLogTile(LivestockGrazingLog g) {
    const color = AppColors.income;
    final subtitle = [
      g.regionName,
      _grazingSessionLabels[g.session] ?? g.session,
      if (g.herders.isNotEmpty) g.herders.join(', '),
    ].where((c) => c.isNotEmpty).join(' · ');

    return _buildCompactRow(
      key: ValueKey('lgl-${g.id}'),
      icon: Icons.grass_rounded,
      color: color,
      title: g.animalName,
      subtitle: subtitle,
      amountText: '${_formatQuantity(g.hours)} soat',
      onTap: () => _showDetail(g),
      onEdit: () => _showNoEditMessage(),
      onDelete: () => _delete(g),
    );
  }

  String _formatQuantity(double value) =>
      value == value.roundToDouble() ? value.toInt().toString() : '$value';

  /// Mahsulot kirimi/Partiya `exchangeRate` maydoni "1 hujjat valyutasi = ?
  /// kompaniya valyutasi" ma'nosini bildiradi - kompaniya valyutasi
  /// hujjatnikidan "qimmat" bo'lsa (masalan Dollar-yu hujjat So'mda) bu son
  /// tabiiy ravishda kichik kasr bo'ladi. Shuning uchun bu yerda har doim
  /// "katta son" tomoni ko'rsatiladi (mirrors GoodsReceiptFormSheet's
  /// _rateInverted / the web app's grRateInverted).
  String _formatExchangeRate(double rate, int docCurrencyId, String docCurrencyName) {
    if (appBaseCurrencyId == null || docCurrencyId == appBaseCurrencyId) {
      return _amountFormat.format(rate);
    }
    final baseName = appBaseCurrencyName ?? 'kompaniya valyutasi';
    if (rate > 0 && rate < 1) {
      return '1 $baseName = ${_amountFormat.format(1 / rate)} $docCurrencyName';
    }
    return '1 $docCurrencyName = ${_amountFormat.format(rate)} $baseName';
  }

  Widget _detailRow(String label, String value) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SizedBox(
          width: 112,
          child: Text(label,
              style: TextStyle(
                  color: Theme.of(context).colorScheme.onSurfaceVariant,
                  fontSize: 13)),
        ),
        Expanded(
            child: Text(value,
                style: const TextStyle(
                    fontWeight: FontWeight.w600, fontSize: 13.5))),
      ],
    );
  }

  /// Full-detail bottom sheet opened by tapping a row - the primary way to
  /// inspect a document now that the inline text is trimmed down to chips.
  /// Also carries the Tahrirlash/O'chirish actions, mirroring the swipe
  /// gestures for anyone who doesn't discover those.
  Future<void> _showDetail(dynamic item) async {
    late final IconData icon;
    late final List<Color> gradient;
    late final Color color;
    late final String amountText;
    late final List<MapEntry<String, String>> rows;

    if (item is CashTransaction) {
      color = item.isKirim ? AppColors.income : AppColors.expense;
      gradient =
          item.isKirim ? AppColors.incomeGradient : AppColors.expenseGradient;
      icon =
          item.isKirim ? Icons.call_received_rounded : Icons.call_made_rounded;
      amountText =
          '${item.isKirim ? '+' : '−'}${_amountFormat.format(item.amount)}';
      rows = [
        MapEntry('Sana', _dateFormat.format(item.transactionDate)),
        MapEntry('Kassa', item.cashRegisterName),
        if (item.regionName != null && item.regionName!.isNotEmpty)
          MapEntry('Hudud', item.regionName!),
        if (item.counterpartyName != null && item.counterpartyName!.isNotEmpty)
          MapEntry('Kontragent', item.counterpartyName!),
        if (item.investorName != null && item.investorName!.isNotEmpty)
          MapEntry('Investor', item.investorName!),
        if (item.investorPaymentType != null)
          MapEntry(
              "To'lov turi",
              item.investorPaymentType == 'kapital'
                  ? 'Kapital (investitsiyani qaytarish)'
                  : 'Foyda (foyda ulushi)'),
        if (item.debtAmount != null)
          MapEntry(
              'Summa (qarz bo\'yicha)',
              '${_amountFormat.format(item.debtAmount!)} ${item.currencyName ?? ''}'
                  .trim()),
        if (item.expenseTypeName != null && item.expenseTypeName!.isNotEmpty)
          MapEntry('Xarajat turi', item.expenseTypeName!),
        if (item.expenseNameName != null && item.expenseNameName!.isNotEmpty)
          MapEntry('Xarajat nomi', item.expenseNameName!),
        if (item.invoiceNumber != null)
          MapEntry('Faktura', '№${item.invoiceNumber}'),
        if (item.note != null && item.note!.isNotEmpty)
          MapEntry('Izoh', item.note!),
      ];
    } else if (item is CounterpartyDebt) {
      color = item.theyOweUs ? AppColors.income : AppColors.expense;
      gradient =
          item.theyOweUs ? AppColors.incomeGradient : AppColors.expenseGradient;
      icon = item.theyOweUs
          ? Icons.call_received_rounded
          : Icons.call_made_rounded;
      amountText = '${_amountFormat.format(item.amount)} ${item.currencyName}';
      rows = [
        MapEntry('Sana', _dateFormat.format(item.transactionDate)),
        MapEntry(
            "Yo'nalish", item.theyOweUs ? 'Bizga qarzdor' : 'Biz qarzdormiz'),
        if (item.counterpartyName != null && item.counterpartyName!.isNotEmpty)
          MapEntry('Kontragent', item.counterpartyName!),
        if (item.regionName != null && item.regionName!.isNotEmpty)
          MapEntry('Hudud', item.regionName!),
        if (item.invoiceNumber != null)
          MapEntry('Faktura', '№${item.invoiceNumber}'),
        if (item.note != null && item.note!.isNotEmpty)
          MapEntry('Izoh', item.note!),
      ];
    } else if (item is CashOpeningBalance) {
      final b = item;
      color = AppColors.income;
      gradient = AppColors.incomeGradient;
      icon = Icons.account_balance_wallet_rounded;
      amountText = '${_amountFormat.format(b.amount)} ${b.currencyName}';
      rows = [
        MapEntry('Sana', _dateFormat.format(b.transactionDate)),
        MapEntry('Kassa', b.cashRegisterName),
        MapEntry('Hudud', b.regionName),
        if (b.invoiceNumber != null) MapEntry('Faktura', '№${b.invoiceNumber}'),
        if (b.note != null && b.note!.isNotEmpty) MapEntry('Izoh', b.note!),
      ];
    } else if (item is CashConversion) {
      final c = item;
      color = AppColors.gradientAt(1).first;
      gradient = AppColors.gradientAt(1);
      icon = Icons.currency_exchange_rounded;
      amountText =
          '${_amountFormat.format(c.fromAmount)} ${c.fromCurrencyName}';
      rows = [
        MapEntry('Sana', _dateFormat.format(c.transactionDate)),
        if (c.regionName != null && c.regionName!.isNotEmpty)
          MapEntry('Hudud', c.regionName!),
        MapEntry('Qaysi kassadan',
            '${c.fromCashRegisterName} (${_amountFormat.format(c.fromAmount)} ${c.fromCurrencyName})'),
        MapEntry('Qaysi kassaga',
            '${c.toCashRegisterName} (${_amountFormat.format(c.toAmount)} ${c.toCurrencyName})'),
        if (c.invoiceNumber != null) MapEntry('Faktura', '№${c.invoiceNumber}'),
        if (c.note != null && c.note!.isNotEmpty) MapEntry('Izoh', c.note!),
      ];
    } else if (item is RegionTransfer) {
      final t = item;
      color = AppColors.gradientAt(1).first;
      gradient = AppColors.gradientAt(1);
      icon = Icons.compare_arrows_rounded;
      amountText = '${_amountFormat.format(t.amount)} ${t.currencyName ?? ''}';
      rows = [
        MapEntry('Sana', _dateFormat.format(t.transactionDate)),
        MapEntry('Investor', t.investorName),
        MapEntry('Qayerdan',
            '${t.fromRegionName} · ${t.fromCashRegisterName}'),
        MapEntry('Qayerga', '${t.toRegionName} · ${t.toCashRegisterName}'),
        if (t.invoiceNumber != null) MapEntry('Faktura', '№${t.invoiceNumber}'),
        if (t.note != null && t.note!.isNotEmpty) MapEntry('Izoh', t.note!),
      ];
    } else if (item is ProfitDistribution) {
      final p = item;
      final isProfit = p.profitAmount >= 0;
      color = isProfit ? AppColors.income : AppColors.expense;
      gradient = isProfit ? AppColors.incomeGradient : AppColors.expenseGradient;
      icon = Icons.pie_chart_rounded;
      amountText = '${_amountFormat.format(p.profitAmount)} ${p.currencyName}';
      rows = [
        MapEntry('Sana', _dateFormat.format(p.transactionDate)),
        if (p.regionName != null && p.regionName!.isNotEmpty)
          MapEntry('Hudud', p.regionName!),
        if (p.investorNames.isNotEmpty)
          MapEntry('Investorlar', p.investorNames),
        if (p.invoiceNumber != null) MapEntry('Faktura', '№${p.invoiceNumber}'),
        if (p.note != null && p.note!.isNotEmpty) MapEntry('Izoh', p.note!),
      ];
    } else if (item is InvestorOffset) {
      final o = item;
      color = o.toCapital ? AppColors.income : AppColors.expense;
      gradient =
          o.toCapital ? AppColors.incomeGradient : AppColors.expenseGradient;
      icon = Icons.swap_horizontal_circle_rounded;
      amountText =
          '${_amountFormat.format(o.amount.abs())} ${o.currencyName}';
      rows = [
        MapEntry('Sana', _dateFormat.format(o.transactionDate)),
        MapEntry('Investor', o.investorName),
        if (o.regionName != null && o.regionName!.isNotEmpty)
          MapEntry('Hudud', o.regionName!),
        MapEntry(
            "Yo'nalish",
            o.toCapital
                ? "Qarzimiz kapitalga o'tadi"
                : 'Kapitaldan qarz yopiladi'),
        MapEntry('Kapitalga ta’siri',
            '${o.toCapital ? '+' : '−'}${_amountFormat.format(o.amount.abs())} ${o.currencyName}'),
        if (o.invoiceNumber != null) MapEntry('Faktura', '№${o.invoiceNumber}'),
        if (o.note != null && o.note!.isNotEmpty) MapEntry('Izoh', o.note!),
      ];
    } else if (item is InvestorOpeningBalance) {
      final b = item;
      color = AppColors.income;
      gradient = AppColors.incomeGradient;
      icon = Icons.groups_2_rounded;
      amountText = '${_amountFormat.format(b.amount)} ${b.currencyName ?? ''}';
      rows = [
        MapEntry('Sana', _dateFormat.format(b.transactionDate)),
        MapEntry('Investor', b.investorName),
        MapEntry('Hudud', b.regionName),
        if (b.invoiceNumber != null) MapEntry('Faktura', '№${b.invoiceNumber}'),
        if (b.note != null && b.note!.isNotEmpty) MapEntry('Izoh', b.note!),
      ];
    } else if (item is FixedAssetOpeningBalance) {
      final b = item;
      color = AppColors.income;
      gradient = AppColors.incomeGradient;
      icon = Icons.inventory_rounded;
      amountText = _amountFormat.format(b.amount);
      rows = [
        MapEntry('Sana', _dateFormat.format(b.transactionDate)),
        MapEntry('Asosiy vosita', b.fixedAssetName),
        MapEntry('Hudud', b.regionName),
        MapEntry('Foydalanish muddati', '${b.usefulLifeMonths} oy'),
        if (b.invoiceNumber != null) MapEntry('Faktura', '№${b.invoiceNumber}'),
        if (b.note != null && b.note!.isNotEmpty) MapEntry('Izoh', b.note!),
      ];
    } else if (item is FixedAssetPurchase) {
      final p = item;
      color = AppColors.expense;
      gradient = AppColors.expenseGradient;
      icon = Icons.precision_manufacturing_rounded;
      amountText = '${_amountFormat.format(p.amount)} ${p.currencyName}';
      rows = [
        MapEntry('Sana', _dateFormat.format(p.transactionDate)),
        MapEntry('Asosiy vosita', p.fixedAssetName),
        MapEntry('Hudud', p.regionName),
        MapEntry('Kontragent', p.counterpartyName),
        MapEntry('Foydalanish muddati', '${p.usefulLifeMonths} oy'),
        if (p.invoiceNumber != null) MapEntry('Faktura', '№${p.invoiceNumber}'),
        if (p.note != null && p.note!.isNotEmpty) MapEntry('Izoh', p.note!),
      ];
    } else if (item is GoodsReceipt) {
      final r = item;
      color = AppColors.gradientAt(3).first;
      gradient = AppColors.gradientAt(3);
      icon = Icons.inventory_2_rounded;
      amountText = '${_amountFormat.format(r.totalAmount)} ${r.currencyName}';
      rows = [
        MapEntry('Sana', _dateFormat.format(r.transactionDate)),
        MapEntry('Filial', r.branchName),
        MapEntry('Hudud', r.regionName),
        MapEntry('Ombor', r.warehouseName),
        MapEntry('Yuk beruvchi', r.supplierName),
        MapEntry('Kurs',
            _formatExchangeRate(r.exchangeRate, r.currencyId, r.currencyName)),
        if (r.invoiceNumber != null) MapEntry('Faktura', '№${r.invoiceNumber}'),
        for (final line in r.items)
          MapEntry(line.productName,
              '${_formatQuantity(line.quantity)} × ${_amountFormat.format(line.purchasePrice)} = ${_amountFormat.format(line.purchaseAmount)}'),
        if (r.note != null && r.note!.isNotEmpty) MapEntry('Izoh', r.note!),
      ];
    } else if (item is Sale) {
      final s = item;
      color = AppColors.income;
      gradient = AppColors.incomeGradient;
      icon = Icons.point_of_sale_rounded;
      amountText = '${_amountFormat.format(s.totalAmount)} ${s.currencyName}';
      rows = [
        MapEntry('Sana', _dateFormat.format(s.transactionDate)),
        MapEntry('Filial', s.branchName),
        MapEntry('Hudud', s.regionName),
        MapEntry('Ombor', s.warehouseName),
        if (s.counterpartyName != null && s.counterpartyName!.isNotEmpty)
          MapEntry('Mijoz', s.counterpartyName!),
        MapEntry('Tannarx', _amountFormat.format(s.totalCost)),
        MapEntry('Foyda', _amountFormat.format(s.totalProfit)),
        if (s.invoiceNumber != null) MapEntry('Faktura', '№${s.invoiceNumber}'),
        for (final line in s.items)
          MapEntry(line.productName,
              '${_formatQuantity(line.quantity)} × ${_amountFormat.format(line.salePrice)} = ${_amountFormat.format(line.saleAmount)}'),
        if (s.note != null && s.note!.isNotEmpty) MapEntry('Izoh', s.note!),
      ];
    } else if (item is LivestockReceipt) {
      final r = item;
      color = AppColors.gradientAt(0).first;
      gradient = AppColors.gradientAt(0);
      icon = Icons.pets_rounded;
      amountText =
          '${_amountFormat.format(r.totalAmount)} ${r.currencyName}';
      rows = [
        MapEntry('Sana', _dateFormat.format(r.transactionDate)),
        MapEntry('Partiya', r.batchName),
        MapEntry('Ombor', r.warehouseName),
        MapEntry('Yuk beruvchi', r.supplierName),
        MapEntry('Bosh soni', '${r.headCount}'),
        for (final line in r.lines)
          MapEntry(
              [line.tagNumber, line.name].where((p) => p.isNotEmpty).join(' · '),
              '${_amountFormat.format(line.price)}${line.sold ? ' · sotilgan' : ''}'),
        if (r.legacyHeadCount > 0)
          MapEntry('Eski partiyadan raqamsiz',
              '${r.legacyHeadCount} bosh · ${_amountFormat.format(r.legacyAmount)}'),
        if (r.invoiceNumber != null) MapEntry('Faktura', '№${r.invoiceNumber}'),
        if (r.note != null && r.note!.isNotEmpty) MapEntry('Izoh', r.note!),
      ];
    } else if (item is LivestockExpense) {
      final e = item;
      color = AppColors.expense;
      gradient = AppColors.expenseGradient;
      icon = Icons.request_quote_rounded;
      amountText = _amountFormat.format(e.totalAmount);
      rows = [
        MapEntry('Sana', _dateFormat.format(e.transactionDate)),
        MapEntry('Hudud', e.regionName),
        MapEntry('Xarajat turi', e.expenseTypeName),
        if (e.expenseNameName != null && e.expenseNameName!.isNotEmpty)
          MapEntry('Xarajat nomi', e.expenseNameName!),
        MapEntry('Taqsimlash', e.splitMethod),
        MapEntry('Partiyalar soni', '${e.allocations.length}'),
        if (e.invoiceNumber != null) MapEntry('Faktura', '№${e.invoiceNumber}'),
        if (e.note != null && e.note!.isNotEmpty) MapEntry('Izoh', e.note!),
      ];
    } else if (item is LivestockProductExpense) {
      final e = item;
      color = AppColors.gradientAt(2).first;
      gradient = AppColors.gradientAt(2);
      icon = Icons.shopping_bag_rounded;
      amountText = _amountFormat.format(e.totalAmount);
      rows = [
        MapEntry('Sana', _dateFormat.format(e.transactionDate)),
        MapEntry('Hudud', e.regionName),
        MapEntry('Ombor', e.warehouseName),
        MapEntry('Mahsulot', e.productName),
        MapEntry('Miqdor', _formatQuantity(e.quantity)),
        MapEntry('Taqsimlash', e.splitMethod),
        MapEntry('Partiyalar soni', '${e.allocations.length}'),
        if (e.invoiceNumber != null) MapEntry('Faktura', '№${e.invoiceNumber}'),
        if (e.note != null && e.note!.isNotEmpty) MapEntry('Izoh', e.note!),
      ];
    } else if (item is LivestockMating) {
      final m = item;
      color = AppColors.gradientAt(3).first;
      gradient = AppColors.gradientAt(3);
      icon = Icons.favorite_border_rounded;
      amountText = '${m.eweTag} ${m.eweName}';
      rows = [
        MapEntry('Partiya', m.batchName),
        MapEntry("Qo'chqor", m.ramTag ?? '—'),
        MapEntry("Qo'yilgan", _isoDate(m.matingDate)),
        MapEntry("Taxminiy tug'ish", _isoDate(m.expectedBirthDate)),
        if (m.birthDate != null) MapEntry("Tug'ilgan", _isoDate(m.birthDate)),
        for (final l in m.lambs)
          MapEntry(l.tagNumber,
              "${l.sex == 'qochqor' ? "Qo'chqor" : "Qo'y"}${l.birthWeight != null ? ' · ${l.birthWeight} kg' : ''}${l.diedAt != null ? ' · nobud' : ''}"),
      ];
    } else if (item is LivestockGrazingLog) {
      final g = item;
      color = AppColors.income;
      gradient = AppColors.incomeGradient;
      icon = Icons.grass_rounded;
      amountText = '${_formatQuantity(g.hours)} soat';
      rows = [
        MapEntry('Sana', _dateFormat.format(g.logDate)),
        MapEntry('Hudud', g.regionName),
        MapEntry('Partiya', '${g.animalName} (${g.warehouseName})'),
        MapEntry('Vaqti', _grazingSessionLabels[g.session] ?? g.session),
        if (g.herders.isNotEmpty)
          MapEntry('Kimlar boqqan', g.herders.join(', ')),
      ];
    } else if (item is LivestockSale) {
      final s = item;
      color = AppColors.income;
      gradient = AppColors.incomeGradient;
      icon = Icons.sell_rounded;
      amountText = _amountFormat.format(s.saleAmount);
      rows = [
        MapEntry('Sana', _dateFormat.format(s.transactionDate)),
        MapEntry('Hudud', s.regionName),
        MapEntry('Hayvon', s.animalName),
        MapEntry('Bosh soni', '${s.headCount}'),
        if (s.invoiceNumber != null) MapEntry('Faktura', '№${s.invoiceNumber}'),
        if (s.note != null && s.note!.isNotEmpty) MapEntry('Izoh', s.note!),
      ];
    } else if (item is CargoTrip) {
      final t = item;
      color = AppColors.income;
      gradient = AppColors.incomeGradient;
      icon = Icons.local_shipping_rounded;
      amountText =
          '${_amountFormat.format(t.amount)} ${t.currencyName ?? ''}'.trim();
      rows = [
        MapEntry('Sana', _dateFormat.format(t.transactionDate)),
        MapEntry('Hudud', t.regionName),
        MapEntry('Kassa', t.cashRegisterName),
        if (t.expenseTotal != 0)
          MapEntry('Bog\'langan rasxodlar',
              '${_amountFormat.format(t.expenseTotal)} ${t.currencyName ?? ''}'
                  .trim()),
        if (t.invoiceNumber != null) MapEntry('Faktura', '№${t.invoiceNumber}'),
        if (t.note != null && t.note!.isNotEmpty) MapEntry('Izoh', t.note!),
      ];
    } else {
      final e = item as CargoTripExpense;
      color = AppColors.expense;
      gradient = AppColors.expenseGradient;
      icon = Icons.request_quote_rounded;
      amountText =
          '${_amountFormat.format(e.amount)} ${e.currencyName ?? ''}'.trim();
      rows = [
        MapEntry('Sana', _dateFormat.format(e.transactionDate)),
        MapEntry('Hudud', e.regionName),
        MapEntry('Kassa', e.cashRegisterName),
        if (e.cargoTripInvoiceNumber != null)
          MapEntry('Reys', '№${e.cargoTripInvoiceNumber}'),
        MapEntry('Xarajat turi', e.expenseTypeName),
        if (e.expenseNameName != null && e.expenseNameName!.isNotEmpty)
          MapEntry('Xarajat nomi', e.expenseNameName!),
        if (e.invoiceNumber != null) MapEntry('Faktura', '№${e.invoiceNumber}'),
        if (e.note != null && e.note!.isNotEmpty) MapEntry('Izoh', e.note!),
      ];
    }

    final bool editable =
        item is! LivestockSale && item is! LivestockGrazingLog;

    if (!mounted) return;
    await showAppFormSheet<void>(context, (sheetContext) {
      return Padding(
        padding: const EdgeInsets.fromLTRB(20, 4, 20, 24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                _iconBadge(icon, gradient),
                const SizedBox(width: 14),
                Expanded(
                  child: Text(amountText,
                      style: TextStyle(
                          fontSize: 22,
                          fontWeight: FontWeight.bold,
                          color: color)),
                ),
              ],
            ),
            const SizedBox(height: 20),
            for (final r in rows) ...[
              _detailRow(r.key, r.value),
              const SizedBox(height: 12),
            ],
            const SizedBox(height: 8),
            Row(
              children: [
                if (editable) ...[
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: () {
                        Navigator.of(sheetContext).pop();
                        _openForm(existing: item);
                      },
                      icon: const Icon(Icons.edit_rounded, size: 18),
                      label: const Text('Tahrirlash'),
                    ),
                  ),
                  const SizedBox(width: 12),
                ],
                Expanded(
                  child: FilledButton.icon(
                    style: FilledButton.styleFrom(
                        backgroundColor: AppColors.expense),
                    onPressed: () {
                      Navigator.of(sheetContext).pop();
                      _delete(item);
                    },
                    icon: const Icon(Icons.delete_outline_rounded, size: 18),
                    label: const Text("O'chirish"),
                  ),
                ),
              ],
            ),
          ],
        ),
      );
    });
  }

  Widget _summaryStat(
      {required String label,
      required String value,
      required IconData icon,
      required List<Color> gradient}) {
    return Expanded(
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        decoration: BoxDecoration(
          gradient: LinearGradient(
              colors: gradient,
              begin: Alignment.topLeft,
              end: Alignment.bottomRight),
          borderRadius: BorderRadius.circular(16),
          boxShadow: [
            BoxShadow(
                color: gradient.last.withValues(alpha: 0.28),
                blurRadius: 14,
                offset: const Offset(0, 6)),
          ],
        ),
        child: Row(
          children: [
            Container(
              padding: const EdgeInsets.all(7),
              decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: 0.22),
                  shape: BoxShape.circle),
              child: Icon(icon, color: Colors.white, size: 16),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(label,
                      style: TextStyle(
                          color: Colors.white.withValues(alpha: 0.85),
                          fontSize: 11,
                          fontWeight: FontWeight.w600)),
                  const SizedBox(height: 2),
                  // Long sums shrink to fit instead of being cut to "...".
                  FittedBox(
                    fit: BoxFit.scaleDown,
                    alignment: Alignment.centerLeft,
                    child: Text(value,
                        maxLines: 1,
                        style: const TextStyle(
                            color: Colors.white,
                            fontSize: 15,
                            fontWeight: FontWeight.bold)),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  /// Adapts to the active type: Kirim/Chiqim totals for Amaliyotlar, a total
  /// + count for Xarajat, and document counts for Boshlang'ich holat (its
  /// two resources carry different currencies, so summing raw amounts there
  /// would be misleading). Reflects the current search filter so it doubles
  /// as live feedback while typing.
  Widget _buildSummary(List<dynamic> rows) {
    switch (_docType) {
      case _DocType.transactions:
      case _DocType.paymentSupplier:
      case _DocType.paymentCustomer:
      case _DocType.paymentIndividual:
      case _DocType.paymentInvestor:
        final txs = rows.cast<CashTransaction>();
        final kirim =
            txs.where((t) => t.isKirim).fold<double>(0, (s, t) => s + t.amount);
        final chiqim = txs
            .where((t) => !t.isKirim)
            .fold<double>(0, (s, t) => s + t.amount);
        return Row(children: [
          _summaryStat(
              label: 'Kirim',
              value: _amountFormat.format(kirim),
              icon: Icons.call_received_rounded,
              gradient: AppColors.incomeGradient),
          const SizedBox(width: 10),
          _summaryStat(
              label: 'Chiqim',
              value: _amountFormat.format(chiqim),
              icon: Icons.call_made_rounded,
              gradient: AppColors.expenseGradient),
        ]);
      case _DocType.expense:
        final txs = rows.cast<CashTransaction>();
        final total = txs.fold<double>(0, (s, t) => s + t.amount);
        return Row(children: [
          _summaryStat(
              label: 'Jami xarajat',
              value: _amountFormat.format(total),
              icon: Icons.trending_down_rounded,
              gradient: AppColors.expenseGradient),
          const SizedBox(width: 10),
          _summaryStat(
              label: 'Hujjatlar',
              value: '${txs.length} ta',
              icon: Icons.description_rounded,
              gradient: AppColors.gradientAt(2)),
        ]);
      case _DocType.capitalContribution:
        final txs = rows.cast<CashTransaction>();
        final total = txs.fold<double>(0, (s, t) => s + t.amount);
        return Row(children: [
          _summaryStat(
              label: 'Jami kapital',
              value: _amountFormat.format(total),
              icon: Icons.savings_rounded,
              gradient: AppColors.incomeGradient),
          const SizedBox(width: 10),
          _summaryStat(
              label: 'Hujjatlar',
              value: '${txs.length} ta',
              icon: Icons.description_rounded,
              gradient: AppColors.gradientAt(1)),
        ]);
      case _DocType.cashConversion:
        final list = rows.cast<CashConversion>();
        return Row(children: [
          _summaryStat(
              label: 'Hujjatlar',
              value: '${list.length} ta',
              icon: Icons.currency_exchange_rounded,
              gradient: AppColors.gradientAt(1)),
        ]);
      case _DocType.regionTransfer:
        final list = rows.cast<RegionTransfer>();
        return Row(children: [
          _summaryStat(
              label: 'Hujjatlar',
              value: '${list.length} ta',
              icon: Icons.compare_arrows_rounded,
              gradient: AppColors.gradientAt(1)),
        ]);
      case _DocType.profitDistribution:
        final list = rows.cast<ProfitDistribution>();
        final total = list.fold<double>(0, (s, p) => s + p.profitAmount);
        return Row(children: [
          _summaryStat(
              label: 'Jami',
              value: _amountFormat.format(total),
              icon: Icons.pie_chart_rounded,
              gradient:
                  total >= 0 ? AppColors.incomeGradient : AppColors.expenseGradient),
          const SizedBox(width: 10),
          _summaryStat(
              label: 'Hujjatlar',
              value: '${list.length} ta',
              icon: Icons.description_rounded,
              gradient: AppColors.gradientAt(0)),
        ]);
      case _DocType.investorOffset:
        final list = rows.cast<InvestorOffset>();
        // Jami - kapitalning SOF siljishi (musbat qatorlar kapitalni
        // oshiradi, manfiylari kamaytiradi).
        final total = list.fold<double>(0, (s, o) => s + o.amount);
        return Row(children: [
          _summaryStat(
              label: 'Kapitalga sof',
              value: _amountFormat.format(total),
              icon: Icons.swap_horizontal_circle_rounded,
              gradient: total >= 0
                  ? AppColors.incomeGradient
                  : AppColors.expenseGradient),
          const SizedBox(width: 10),
          _summaryStat(
              label: 'Hujjatlar',
              value: '${list.length} ta',
              icon: Icons.description_rounded,
              gradient: AppColors.gradientAt(0)),
        ]);
      case _DocType.opening:
        final list = rows.cast<CounterpartyDebt>();
        return Row(children: [
          _summaryStat(
              label: 'Hujjatlar',
              value: '${list.length} ta',
              icon: Icons.handshake_rounded,
              gradient: AppColors.gradientAt(0)),
        ]);
      case _DocType.cashOpeningBalance:
        final list = rows.cast<CashOpeningBalance>();
        return Row(children: [
          _summaryStat(
              label: 'Hujjatlar',
              value: '${list.length} ta',
              icon: Icons.account_balance_wallet_rounded,
              gradient: AppColors.incomeGradient),
        ]);
      case _DocType.investorOpeningBalance:
        final list = rows.cast<InvestorOpeningBalance>();
        return Row(children: [
          _summaryStat(
              label: 'Hujjatlar',
              value: '${list.length} ta',
              icon: Icons.groups_2_rounded,
              gradient: AppColors.incomeGradient),
        ]);
      case _DocType.fixedAssetOpeningBalance:
        final list = rows.cast<FixedAssetOpeningBalance>();
        return Row(children: [
          _summaryStat(
              label: 'Hujjatlar',
              value: '${list.length} ta',
              icon: Icons.inventory_rounded,
              gradient: AppColors.incomeGradient),
        ]);
      case _DocType.fixedAssetPurchase:
        final list = rows.cast<FixedAssetPurchase>();
        final total = list.fold<double>(0, (s, p) => s + p.amount);
        return Row(children: [
          _summaryStat(
              label: 'Jami summa',
              value: _amountFormat.format(total),
              icon: Icons.precision_manufacturing_rounded,
              gradient: AppColors.expenseGradient),
          const SizedBox(width: 10),
          _summaryStat(
              label: 'Hujjatlar',
              value: '${list.length} ta',
              icon: Icons.description_rounded,
              gradient: AppColors.gradientAt(2)),
        ]);
      case _DocType.goodsReceipt:
        final receipts = rows.cast<GoodsReceipt>();
        final total = receipts.fold<double>(0, (s, r) => s + r.totalAmount);
        return Row(children: [
          _summaryStat(
              label: 'Jami summa',
              value: _amountFormat.format(total),
              icon: Icons.inventory_2_rounded,
              gradient: AppColors.gradientAt(3)),
          const SizedBox(width: 10),
          _summaryStat(
              label: 'Hujjatlar',
              value: '${receipts.length} ta',
              icon: Icons.description_rounded,
              gradient: AppColors.gradientAt(1)),
        ]);
      case _DocType.sale:
        final sales = rows.cast<Sale>();
        final total = sales.fold<double>(0, (s, r) => s + r.totalAmount);
        final profit = sales.fold<double>(0, (s, r) => s + r.totalProfit);
        return Row(children: [
          _summaryStat(
              label: 'Jami savdo',
              value: _amountFormat.format(total),
              icon: Icons.point_of_sale_rounded,
              gradient: AppColors.incomeGradient),
          const SizedBox(width: 10),
          _summaryStat(
              label: 'Foyda',
              value: _amountFormat.format(profit),
              icon: Icons.trending_up_rounded,
              gradient: AppColors.gradientAt(1)),
        ]);
      case _DocType.livestockReceipt:
        final receipts = rows.cast<LivestockReceipt>();
        final heads = receipts.fold<int>(0, (s, r) => s + r.headCount);
        return Row(children: [
          _summaryStat(
              label: 'Kirimlar',
              value: '${receipts.length} ta',
              icon: Icons.pets_rounded,
              gradient: AppColors.gradientAt(0)),
          const SizedBox(width: 10),
          _summaryStat(
              label: 'Kirim qilingan bosh',
              value: '$heads ta',
              icon: Icons.numbers_rounded,
              gradient: AppColors.gradientAt(1)),
        ]);
      case _DocType.livestockExpense:
        final expenses = rows.cast<LivestockExpense>();
        final total = expenses.fold<double>(0, (s, e) => s + e.totalAmount);
        return Row(children: [
          _summaryStat(
              label: 'Jami xarajat',
              value: _amountFormat.format(total),
              icon: Icons.request_quote_rounded,
              gradient: AppColors.expenseGradient),
          const SizedBox(width: 10),
          _summaryStat(
              label: 'Hujjatlar',
              value: '${expenses.length} ta',
              icon: Icons.description_rounded,
              gradient: AppColors.gradientAt(2)),
        ]);
      case _DocType.livestockProductExpense:
        final expenses = rows.cast<LivestockProductExpense>();
        final total = expenses.fold<double>(0, (s, e) => s + e.totalAmount);
        return Row(children: [
          _summaryStat(
              label: 'Jami summa',
              value: _amountFormat.format(total),
              icon: Icons.shopping_bag_rounded,
              gradient: AppColors.gradientAt(2)),
          const SizedBox(width: 10),
          _summaryStat(
              label: 'Hujjatlar',
              value: '${expenses.length} ta',
              icon: Icons.description_rounded,
              gradient: AppColors.gradientAt(3)),
        ]);
      case _DocType.livestockMating:
      case _DocType.livestockBirth:
        final matings = rows.cast<LivestockMating>();
        final isBirth = _docType == _DocType.livestockBirth;
        return Row(children: [
          _summaryStat(
              label: isBirth ? "Tug'ishlar" : 'Qochirilgan',
              value: '${matings.length} ta',
              icon: isBirth
                  ? Icons.child_friendly_rounded
                  : Icons.favorite_border_rounded,
              gradient: AppColors.gradientAt(2)),
          const SizedBox(width: 10),
          _summaryStat(
              label: isBirth ? "Qo'zilar" : "Bo'g'oz",
              value: isBirth
                  ? '${matings.fold<int>(0, (s, m) => s + m.lambs.length)} ta'
                  : '${matings.where((m) => m.status == 'pregnant').length} ta',
              icon: Icons.pets_rounded,
              gradient: AppColors.gradientAt(3)),
        ]);
      case _DocType.livestockSale:
        final sales = rows.cast<LivestockSale>();
        final total = sales.fold<double>(0, (s, e) => s + e.saleAmount);
        return Row(children: [
          _summaryStat(
              label: 'Jami savdo',
              value: _amountFormat.format(total),
              icon: Icons.sell_rounded,
              gradient: AppColors.incomeGradient),
          const SizedBox(width: 10),
          _summaryStat(
              label: 'Hujjatlar',
              value: '${sales.length} ta',
              icon: Icons.description_rounded,
              gradient: AppColors.gradientAt(0)),
        ]);
      case _DocType.livestockGrazing:
        final logs = rows.cast<LivestockGrazingLog>();
        final totalHours = logs.fold<double>(0, (s, g) => s + g.hours);
        return Row(children: [
          _summaryStat(
              label: 'Jami soat',
              value: _formatQuantity(totalHours),
              icon: Icons.grass_rounded,
              gradient: AppColors.incomeGradient),
          const SizedBox(width: 10),
          _summaryStat(
              label: 'Yozuvlar',
              value: '${logs.length} ta',
              icon: Icons.description_rounded,
              gradient: AppColors.gradientAt(0)),
        ]);
      case _DocType.cargoTrip:
        final trips = rows.cast<CargoTrip>();
        final total = trips.fold<double>(0, (s, t) => s + t.amount);
        return Row(children: [
          _summaryStat(
              label: 'Jami kirim',
              value: _amountFormat.format(total),
              icon: Icons.local_shipping_rounded,
              gradient: AppColors.incomeGradient),
          const SizedBox(width: 10),
          _summaryStat(
              label: 'Reyslar',
              value: '${trips.length} ta',
              icon: Icons.description_rounded,
              gradient: AppColors.gradientAt(0)),
        ]);
      case _DocType.cargoTripExpense:
        final expenses = rows.cast<CargoTripExpense>();
        final total = expenses.fold<double>(0, (s, e) => s + e.amount);
        return Row(children: [
          _summaryStat(
              label: 'Jami rasxod',
              value: _amountFormat.format(total),
              icon: Icons.request_quote_rounded,
              gradient: AppColors.expenseGradient),
          const SizedBox(width: 10),
          _summaryStat(
              label: 'Hujjatlar',
              value: '${expenses.length} ta',
              icon: Icons.description_rounded,
              gradient: AppColors.gradientAt(2)),
        ]);
    }
  }

  Widget _buildSearchField() {
    return TextField(
      controller: _searchController,
      decoration: InputDecoration(
        hintText: 'Qidirish: kontragent, izoh, faktura...',
        prefixIcon: const Icon(Icons.search_rounded),
        suffixIcon: _query.isEmpty
            ? null
            : IconButton(
                icon: const Icon(Icons.close_rounded),
                onPressed: () => _searchController.clear(),
              ),
      ),
    );
  }

  IconData _emptyIconFor(_DocType type) {
    switch (type) {
      case _DocType.transactions:
      case _DocType.paymentSupplier:
      case _DocType.paymentCustomer:
      case _DocType.paymentIndividual:
      case _DocType.paymentInvestor:
        return Icons.receipt_long_rounded;
      case _DocType.expense:
        return Icons.trending_down_rounded;
      case _DocType.capitalContribution:
        return Icons.savings_rounded;
      case _DocType.cashConversion:
        return Icons.currency_exchange_rounded;
      case _DocType.regionTransfer:
        return Icons.compare_arrows_rounded;
      case _DocType.profitDistribution:
        return Icons.pie_chart_rounded;
      case _DocType.investorOffset:
        return Icons.swap_horizontal_circle_rounded;
      case _DocType.opening:
        return Icons.handshake_rounded;
      case _DocType.cashOpeningBalance:
        return Icons.account_balance_wallet_rounded;
      case _DocType.investorOpeningBalance:
        return Icons.groups_2_rounded;
      case _DocType.fixedAssetOpeningBalance:
        return Icons.inventory_rounded;
      case _DocType.fixedAssetPurchase:
        return Icons.precision_manufacturing_rounded;
      case _DocType.goodsReceipt:
        return Icons.inventory_2_rounded;
      case _DocType.sale:
        return Icons.point_of_sale_rounded;
      case _DocType.livestockReceipt:
        return Icons.pets_rounded;
      case _DocType.livestockExpense:
        return Icons.request_quote_rounded;
      case _DocType.livestockProductExpense:
        return Icons.shopping_bag_rounded;
      case _DocType.livestockMating:
        return Icons.favorite_border_rounded;
      case _DocType.livestockBirth:
        return Icons.child_friendly_rounded;
      case _DocType.livestockSale:
        return Icons.sell_rounded;
      case _DocType.livestockGrazing:
        return Icons.grass_rounded;
      case _DocType.cargoTrip:
        return Icons.local_shipping_rounded;
      case _DocType.cargoTripExpense:
        return Icons.request_quote_rounded;
    }
  }

  String _emptyMessageFor(_DocType type) {
    switch (type) {
      case _DocType.transactions:
        return "Hozircha amaliyotlar yo'q.";
      case _DocType.paymentSupplier:
      case _DocType.paymentCustomer:
      case _DocType.paymentIndividual:
      case _DocType.paymentInvestor:
        return "Hozircha to'lov hujjatlari yo'q.";
      case _DocType.expense:
        return "Hozircha xarajatlar yo'q.";
      case _DocType.capitalContribution:
        return "Hozircha kapital kirim yo'q.";
      case _DocType.cashConversion:
        return "Hozircha konvertatsiya hujjatlari yo'q.";
      case _DocType.regionTransfer:
        return "Hozircha ichki o'tkazma hujjatlari yo'q.";
      case _DocType.profitDistribution:
        return "Hozircha foyda taqsimoti hujjatlari yo'q.";
      case _DocType.investorOffset:
        return "Hozircha investor o'zaro hisobi hujjatlari yo'q.";
      case _DocType.opening:
        return "Hozircha kontragent qarzi yo'q.";
      case _DocType.cashOpeningBalance:
        return "Hozircha kassa qoldig'i yo'q.";
      case _DocType.investorOpeningBalance:
        return "Hozircha investor boshlang'ich qoldig'i yo'q.";
      case _DocType.fixedAssetOpeningBalance:
        return "Hozircha asosiy vosita boshlang'ich qoldig'i yo'q.";
      case _DocType.fixedAssetPurchase:
        return "Hozircha asosiy vosita sotib olish hujjatlari yo'q.";
      case _DocType.goodsReceipt:
        return "Hozircha mahsulot kirimi yo'q.";
      case _DocType.sale:
        return "Hozircha savdo hujjatlari yo'q.";
      case _DocType.livestockReceipt:
        return "Hozircha hayvon kirimi yo'q.";
      case _DocType.livestockExpense:
        return "Hozircha partiya xarajatlari yo'q.";
      case _DocType.livestockProductExpense:
        return "Hozircha partiyaga mahsulot xarajatlari yo'q.";
      case _DocType.livestockMating:
        return "Hozircha qochirish yozuvlari yo'q.";
      case _DocType.livestockBirth:
        return "Hozircha tug'ish yozuvlari yo'q.";
      case _DocType.livestockSale:
        return "Hozircha partiya sotuvlari yo'q.";
      case _DocType.livestockGrazing:
        return "Hozircha kunlik boquv yozuvlari yo'q.";
      case _DocType.cargoTrip:
        return "Hozircha reys hujjatlari yo'q.";
      case _DocType.cargoTripExpense:
        return "Hozircha reys rasxodi hujjatlari yo'q.";
    }
  }

  Widget _emptyState({required IconData icon, required String message}) {
    final colorScheme = Theme.of(context).colorScheme;
    return ListView(
      children: [
        const SizedBox(height: 100),
        Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                padding: const EdgeInsets.all(20),
                decoration: BoxDecoration(
                    color: colorScheme.primaryContainer,
                    shape: BoxShape.circle),
                child:
                    Icon(icon, color: colorScheme.onPrimaryContainer, size: 36),
              ),
              const SizedBox(height: 16),
              Text(message,
                  style: TextStyle(
                      color: colorScheme.onSurfaceVariant,
                      fontWeight: FontWeight.w600)),
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildBody(List<dynamic> rows, List<dynamic> filtered) {
    if (rows.isEmpty) {
      return _emptyState(
          icon: _emptyIconFor(_docType), message: _emptyMessageFor(_docType));
    }
    if (filtered.isEmpty) {
      return _emptyState(
          icon: Icons.search_off_rounded,
          message: 'Qidiruv natijasi topilmadi.');
    }

    if (_docType == _DocType.opening) {
      final list = filtered.cast<CounterpartyDebt>();
      return ListView.separated(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
        itemCount: list.length,
        separatorBuilder: (_, __) => _rowDivider(),
        itemBuilder: (context, index) => _buildDebtTile(list[index]),
      );
    }

    if (_docType == _DocType.cashOpeningBalance) {
      final list = filtered.cast<CashOpeningBalance>();
      return ListView.separated(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
        itemCount: list.length,
        separatorBuilder: (_, __) => _rowDivider(),
        itemBuilder: (context, index) => _buildBalanceTile(list[index]),
      );
    }

    if (_docType == _DocType.cashConversion) {
      final list = filtered.cast<CashConversion>();
      return ListView.separated(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
        itemCount: list.length,
        separatorBuilder: (_, __) => _rowDivider(),
        itemBuilder: (context, index) => _buildCashConversionTile(list[index]),
      );
    }

    if (_docType == _DocType.regionTransfer) {
      final list = filtered.cast<RegionTransfer>();
      return ListView.separated(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
        itemCount: list.length,
        separatorBuilder: (_, __) => _rowDivider(),
        itemBuilder: (context, index) => _buildRegionTransferTile(list[index]),
      );
    }

    if (_docType == _DocType.profitDistribution) {
      final list = filtered.cast<ProfitDistribution>();
      return ListView.separated(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
        itemCount: list.length,
        separatorBuilder: (_, __) => _rowDivider(),
        itemBuilder: (context, index) =>
            _buildProfitDistributionTile(list[index]),
      );
    }

    if (_docType == _DocType.investorOffset) {
      final list = filtered.cast<InvestorOffset>();
      return ListView.separated(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
        itemCount: list.length,
        separatorBuilder: (_, __) => _rowDivider(),
        itemBuilder: (context, index) => _buildInvestorOffsetTile(list[index]),
      );
    }

    if (_docType == _DocType.investorOpeningBalance) {
      final list = filtered.cast<InvestorOpeningBalance>();
      return ListView.separated(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
        itemCount: list.length,
        separatorBuilder: (_, __) => _rowDivider(),
        itemBuilder: (context, index) =>
            _buildInvestorOpeningBalanceTile(list[index]),
      );
    }

    if (_docType == _DocType.fixedAssetOpeningBalance) {
      final list = filtered.cast<FixedAssetOpeningBalance>();
      return ListView.separated(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
        itemCount: list.length,
        separatorBuilder: (_, __) => _rowDivider(),
        itemBuilder: (context, index) =>
            _buildFixedAssetOpeningBalanceTile(list[index]),
      );
    }

    if (_docType == _DocType.fixedAssetPurchase) {
      final list = filtered.cast<FixedAssetPurchase>();
      return ListView.separated(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
        itemCount: list.length,
        separatorBuilder: (_, __) => _rowDivider(),
        itemBuilder: (context, index) =>
            _buildFixedAssetPurchaseTile(list[index]),
      );
    }

    if (_docType == _DocType.goodsReceipt) {
      final receipts = filtered.cast<GoodsReceipt>();
      return ListView.separated(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
        itemCount: receipts.length,
        separatorBuilder: (_, __) => _rowDivider(),
        itemBuilder: (context, index) =>
            _buildGoodsReceiptTile(receipts[index]),
      );
    }

    if (_docType == _DocType.sale) {
      final sales = filtered.cast<Sale>();
      return ListView.separated(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
        itemCount: sales.length,
        separatorBuilder: (_, __) => _rowDivider(),
        itemBuilder: (context, index) => _buildSaleTile(sales[index]),
      );
    }

    if (_docType == _DocType.livestockReceipt) {
      final receipts = filtered.cast<LivestockReceipt>();
      return ListView.separated(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
        itemCount: receipts.length,
        separatorBuilder: (_, __) => _rowDivider(),
        itemBuilder: (context, index) =>
            _buildLivestockReceiptTile(receipts[index]),
      );
    }

    if (_docType == _DocType.livestockExpense) {
      final expenses = filtered.cast<LivestockExpense>();
      return ListView.separated(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
        itemCount: expenses.length,
        separatorBuilder: (_, __) => _rowDivider(),
        itemBuilder: (context, index) =>
            _buildLivestockExpenseTile(expenses[index]),
      );
    }

    if (_docType == _DocType.livestockProductExpense) {
      final expenses = filtered.cast<LivestockProductExpense>();
      return ListView.separated(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
        itemCount: expenses.length,
        separatorBuilder: (_, __) => _rowDivider(),
        itemBuilder: (context, index) =>
            _buildLivestockProductExpenseTile(expenses[index]),
      );
    }

    if (_docType == _DocType.livestockSale) {
      final sales = filtered.cast<LivestockSale>();
      return ListView.separated(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
        itemCount: sales.length,
        separatorBuilder: (_, __) => _rowDivider(),
        itemBuilder: (context, index) => _buildLivestockSaleTile(sales[index]),
      );
    }

    if (_docType == _DocType.livestockMating ||
        _docType == _DocType.livestockBirth) {
      final matings = filtered.cast<LivestockMating>();
      return ListView.separated(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
        itemCount: matings.length,
        separatorBuilder: (_, __) => _rowDivider(),
        itemBuilder: (context, index) =>
            _buildLivestockMatingTile(matings[index]),
      );
    }

    if (_docType == _DocType.livestockGrazing) {
      final logs = filtered.cast<LivestockGrazingLog>();
      return ListView.separated(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
        itemCount: logs.length,
        separatorBuilder: (_, __) => _rowDivider(),
        itemBuilder: (context, index) =>
            _buildLivestockGrazingLogTile(logs[index]),
      );
    }

    if (_docType == _DocType.cargoTrip) {
      final trips = filtered.cast<CargoTrip>();
      return ListView.separated(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
        itemCount: trips.length,
        separatorBuilder: (_, __) => _rowDivider(),
        itemBuilder: (context, index) => _buildCargoTripTile(trips[index]),
      );
    }

    if (_docType == _DocType.cargoTripExpense) {
      final expenses = filtered.cast<CargoTripExpense>();
      return ListView.separated(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
        itemCount: expenses.length,
        separatorBuilder: (_, __) => _rowDivider(),
        itemBuilder: (context, index) =>
            _buildCargoTripExpenseTile(expenses[index]),
      );
    }

    final grouped = _groupByDate(filtered.cast<CashTransaction>());
    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
      children: [
        for (final group in grouped) ...[
          _sectionHeader(
            group.key,
            totalText: _docType == _DocType.expense
                ? 'Jami: ${_amountFormat.format(group.value.fold<double>(0, (s, t) => s + t.amount))}'
                : null,
          ),
          for (var i = 0; i < group.value.length; i++) ...[
            _buildTransactionTile(group.value[i]),
            if (i < group.value.length - 1) _rowDivider(),
          ],
          const SizedBox(height: 20),
        ],
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(_tabMeta[_docType]!.$1)),
      body: RefreshIndicator(
        onRefresh: _reload,
        child: FutureBuilder<List<dynamic>>(
          future: _future,
          builder: (context, snapshot) {
            if (snapshot.connectionState == ConnectionState.waiting) {
              return const SkeletonList();
            }
            if (snapshot.hasError) {
              return ListView(
                children: [
                  const SizedBox(height: 100),
                  Center(
                      child: Text('${snapshot.error}',
                          textAlign: TextAlign.center)),
                ],
              );
            }
            final rows = snapshot.data ?? [];
            final filtered = rows.where(_matches).toList();
            return Column(
              children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
                  child: _buildSummary(filtered),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
                  child: _buildSearchField(),
                ),
                Expanded(child: _buildBody(rows, filtered)),
              ],
            );
          },
        ),
      ),
      floatingActionButton: GradientFab(onPressed: () => _openForm()),
    );
  }
}


// ---------------------------------------------------------------------------
// Public entry points: (+) "Yangi hujjat" sheet and global search sources.
// They live here because _DocType and _DocTypeDetailScreen are private.
// ---------------------------------------------------------------------------

void _openDocType(BuildContext context, _DocType type, UserAccount account,
    {bool openForm = false, String? query}) {
  Navigator.of(context).push(
    MaterialPageRoute(
      builder: (_) => _DocTypeDetailScreen(
        docType: type,
        account: account,
        openFormOnStart: openForm,
        initialQuery: query,
      ),
    ),
  );
}

/// The center (+) button: every document type, grouped like Hujjatlar, as
/// big tap targets - picking one opens that type's add form straight away.
Future<void> showNewDocumentSheet(BuildContext context, UserAccount account) {
  final groups = _docTypeGroups.entries.toList();
  return showModalBottomSheet(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (sheetContext) {
      final colorScheme = Theme.of(sheetContext).colorScheme;
      return DraggableScrollableSheet(
        expand: false,
        initialChildSize: 0.78,
        minChildSize: 0.4,
        maxChildSize: 0.95,
        builder: (context, scrollController) => ListView(
          controller: scrollController,
          padding: const EdgeInsets.fromLTRB(16, 10, 16, 24),
          children: [
            Center(
              child: Container(
                width: 40,
                height: 4,
                decoration: BoxDecoration(
                  color: colorScheme.outlineVariant,
                  borderRadius: BorderRadius.circular(999),
                ),
              ),
            ),
            const SizedBox(height: 14),
            Text('Yangi hujjat',
                style: Theme.of(context)
                    .textTheme
                    .headlineSmall
                    ?.copyWith(fontWeight: FontWeight.w800)),
            const SizedBox(height: 2),
            Text("Qaysi hujjatni kiritasiz?",
                style: TextStyle(color: colorScheme.onSurfaceVariant)),
            for (var g = 0; g < groups.length; g++) ...[
              Padding(
                padding: const EdgeInsets.fromLTRB(2, 20, 2, 10),
                child: Text(groups[g].key.toUpperCase(),
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                      letterSpacing: 1,
                      color: colorScheme.onSurfaceVariant,
                    )),
              ),
              GridView.count(
                crossAxisCount: 3,
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                mainAxisSpacing: 10,
                crossAxisSpacing: 10,
                // Tall enough for a 3-line label ("Yuk beruvchiga to'lov")
                // even with Katta shrift on.
                childAspectRatio: 0.8,
                children: [
                  for (final type in groups[g].value)
                    Pressable(
                      onTap: () {
                        Navigator.of(sheetContext).pop();
                        _openDocType(context, type, account, openForm: true);
                      },
                      child: GlassContainer(
                        radius: 20,
                        shadow: false,
                        padding: const EdgeInsets.symmetric(
                            horizontal: 6, vertical: 10),
                        child: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            GradientIconBadge(
                              icon: _tabMeta[type]!.$2,
                              gradient: AppColors.gradientAt(g),
                              size: 44,
                            ),
                            const SizedBox(height: 8),
                            Text(
                              _tabMeta[type]!.$1,
                              textAlign: TextAlign.center,
                              maxLines: 3,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                  fontSize: 12.5,
                                  height: 1.15,
                                  fontWeight: FontWeight.w700),
                            ),
                          ],
                        ),
                      ),
                    ),
                ],
              ),
            ],
          ],
        ),
      );
    },
  );
}

/// Global search: every document type as a destination.
List<SearchEntry> documentSearchDestinations(UserAccount account) {
  final entries = <SearchEntry>[];
  var index = 0;
  for (final group in _docTypeGroups.entries) {
    for (final type in group.value) {
      final gradient = AppColors.gradientAt(index++);
      entries.add(SearchEntry(
        title: _tabMeta[type]!.$1,
        subtitle: 'Hujjat · ${group.key}',
        icon: _tabMeta[type]!.$2,
        gradient: gradient,
        open: (context) => _openDocType(context, type, account),
      ));
    }
  }
  return entries;
}

/// Global search over the main document lists (kirim/chiqim/to'lovlar,
/// savdo, mahsulot kirimi) - by number, counterparty, note, cash register.
/// Tapping a hit opens that document type's list filtered to it.
Future<List<SearchEntry>> searchDocuments(
    String lowerQuery, UserAccount account) async {
  final dateFormat = DateFormat('dd.MM.yyyy');
  final results = await Future.wait([
    ApiClient.instance.getTransactions().catchError((_) => <CashTransaction>[]),
    ApiClient.instance.getSales().catchError((_) => <Sale>[]),
    ApiClient.instance.getGoodsReceipts().catchError((_) => <GoodsReceipt>[]),
  ]);
  final hits = <SearchEntry>[];

  for (final t in results[0] as List<CashTransaction>) {
    if (!anyFieldMatches([
      t.invoiceNumber?.toString(),
      t.counterpartyName,
      t.note,
      t.expenseNameName,
      t.expenseTypeName,
      t.cashRegisterName,
      t.investorName,
    ], lowerQuery)) {
      continue;
    }
    final type = switch (t.counterpartyType) {
      'supplier' => _DocType.paymentSupplier,
      'customer' => _DocType.paymentCustomer,
      'individual' => _DocType.paymentIndividual,
      'investor' => _DocType.paymentInvestor,
      _ => t.expenseTypeId != null ? _DocType.expense : _DocType.transactions,
    };
    final isKirim = t.docType == 'kirim';
    hits.add(SearchEntry(
      title: [
        if (t.invoiceNumber != null) '№${t.invoiceNumber}',
        t.counterpartyName ?? t.expenseNameName ?? t.cashRegisterName,
      ].join(' · '),
      subtitle:
          '${_tabMeta[type]!.$1} · ${dateFormat.format(t.transactionDate)}',
      icon: isKirim ? Icons.south_west_rounded : Icons.north_east_rounded,
      gradient: isKirim ? AppColors.incomeGradient : AppColors.expenseGradient,
      trailing: '${isKirim ? '+' : '−'}${appAmountFormat.format(t.amount)}',
      open: (context) => _openDocType(context, type, account,
          query: t.invoiceNumber?.toString() ?? lowerQuery),
    ));
  }

  for (final s in results[1] as List<Sale>) {
    if (!anyFieldMatches([
      s.invoiceNumber?.toString(),
      s.counterpartyName,
      s.note,
      s.warehouseName,
    ], lowerQuery)) {
      continue;
    }
    hits.add(SearchEntry(
      title: [
        if (s.invoiceNumber != null) '№${s.invoiceNumber}',
        s.counterpartyName ?? s.warehouseName,
      ].join(' · '),
      subtitle: 'Savdo · ${dateFormat.format(s.transactionDate)}',
      icon: _tabMeta[_DocType.sale]!.$2,
      gradient: AppColors.incomeGradient,
      trailing: appAmountFormat.format(s.totalAmount),
      open: (context) => _openDocType(context, _DocType.sale, account,
          query: s.invoiceNumber?.toString() ?? lowerQuery),
    ));
  }

  for (final r in results[2] as List<GoodsReceipt>) {
    if (!anyFieldMatches([
      r.invoiceNumber?.toString(),
      r.supplierName,
      r.note,
      r.warehouseName,
    ], lowerQuery)) {
      continue;
    }
    hits.add(SearchEntry(
      title: [
        if (r.invoiceNumber != null) '№${r.invoiceNumber}',
        r.supplierName,
      ].join(' · '),
      subtitle: 'Mahsulot kirimi · ${dateFormat.format(r.transactionDate)}',
      icon: _tabMeta[_DocType.goodsReceipt]!.$2,
      gradient: AppColors.gradientAt(1),
      trailing: appAmountFormat.format(r.totalAmount),
      open: (context) => _openDocType(context, _DocType.goodsReceipt, account,
          query: r.invoiceNumber?.toString() ?? lowerQuery),
    ));
  }
  return hits;
}
