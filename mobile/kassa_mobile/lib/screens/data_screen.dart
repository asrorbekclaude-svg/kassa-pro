import 'package:flutter/material.dart';

import '../api_client.dart';
import '../format.dart';
import '../models/models.dart';
import '../search.dart';
import '../theme.dart';
import '../widgets/effects.dart';
import '../widgets/app_bottom_sheet.dart';
import '../widgets/cash_register_form_sheet.dart';
import '../widgets/currency_rate_form_sheet.dart';
import '../widgets/livestock_animal_form_sheet.dart';
import '../widgets/livestock_batch_form_sheet.dart';
import '../widgets/lookup_form_sheet.dart';
import '../widgets/product_form_sheet.dart';
import '../widgets/tg_account_form_sheet.dart';
import '../widgets/user_form_sheet.dart';
import 'livestock_pedigree_screen.dart';

enum _ResourceKind {
  lookup,
  cashRegister,
  user,
  product,
  investor,
  currencyRate,
  tgAccount,
  livestockBatch,
  livestockAnimal,
}

class _ResourceConfig {
  final String route;
  final String label;
  final IconData icon;
  final _ResourceKind kind;
  final String? parentRoute;
  final String? parentLabel;
  final bool parentRequired;
  final String? secondParentRoute;
  final String? secondParentLabel;
  final bool hasWarehouseType;
  final bool hasTgAccountsLinker;

  /// "Passiv" checkbox - only meaningful for `_ResourceKind.lookup`/
  /// `.investor` rows here (Kassa and Mahsulot carry it unconditionally in
  /// their own dedicated form sheets). Mirrors the web app's RESOURCE_CONFIG
  /// `passive: true` flag.
  final bool hasPassive;

  const _ResourceConfig({
    required this.route,
    required this.label,
    required this.icon,
    this.kind = _ResourceKind.lookup,
    this.parentRoute,
    this.parentLabel,
    this.parentRequired = true,
    this.secondParentRoute,
    this.secondParentLabel,
    this.hasWarehouseType = false,
    this.hasTgAccountsLinker = false,
    this.hasPassive = false,
  });
}

class _Category {
  final String key;
  final String label;
  final IconData icon;
  final List<_ResourceConfig> resources;

  const _Category({
    required this.key,
    required this.label,
    required this.icon,
    required this.resources,
  });
}

/// Mirrors the web app's DATA_CATEGORIES (app.js) - same grouping, same
/// order: too many flat tabs/tiles (17 of them) became hard to scan, so
/// they're now grouped into a handful of categories first.
const _categories = <_Category>[
  _Category(
    key: 'org',
    label: 'Tashkiliy tuzilma',
    icon: Icons.account_tree_rounded,
    resources: [
      _ResourceConfig(
        route: 'companies',
        label: 'Kompaniya',
        icon: Icons.apartment_rounded,
        parentRoute: 'currencies',
        parentLabel: 'Asosiy valyuta',
        parentRequired: false,
      ),
      _ResourceConfig(
        route: 'branches',
        label: 'Filial',
        icon: Icons.store_mall_directory_rounded,
        parentRoute: 'companies',
        parentLabel: 'Kompaniya',
        secondParentRoute: 'directions',
        secondParentLabel: "Yo'nalish",
      ),
      _ResourceConfig(
        route: 'regions',
        label: 'Hudud',
        icon: Icons.map_rounded,
        parentRoute: 'branches',
        parentLabel: 'Filial',
      ),
      _ResourceConfig(
        route: 'warehouses',
        label: 'Ombor',
        icon: Icons.warehouse_rounded,
        parentRoute: 'regions',
        parentLabel: 'Hudud',
        hasWarehouseType: true,
      ),
      _ResourceConfig(
        route: 'directions',
        label: "Yo'nalish",
        icon: Icons.alt_route_rounded,
      ),
    ],
  ),
  _Category(
    key: 'currency',
    label: 'Valyuta',
    icon: Icons.currency_exchange_rounded,
    resources: [
      _ResourceConfig(
          route: 'currencies',
          label: 'Valyuta',
          icon: Icons.attach_money_rounded),
      _ResourceConfig(
          route: 'currency-rates',
          label: 'Kurs',
          icon: Icons.currency_exchange_rounded,
          kind: _ResourceKind.currencyRate),
    ],
  ),
  _Category(
    key: 'cash',
    label: 'Kassa',
    icon: Icons.point_of_sale_rounded,
    resources: [
      _ResourceConfig(
          route: 'cash-register-types',
          label: 'Kassa turi',
          icon: Icons.category_rounded),
      _ResourceConfig(
          route: 'cash-registers',
          label: 'Kassa',
          icon: Icons.point_of_sale_rounded,
          kind: _ResourceKind.cashRegister),
    ],
  ),
  _Category(
    key: 'expense',
    label: 'Xarajat',
    icon: Icons.receipt_long_rounded,
    resources: [
      _ResourceConfig(
        route: 'expense-types',
        label: 'Xarajat turi',
        icon: Icons.receipt_long_rounded,
        secondParentRoute: 'directions',
        secondParentLabel: "Yo'nalish",
      ),
      _ResourceConfig(
        route: 'expense-names',
        label: 'Xarajat nomi',
        icon: Icons.label_rounded,
        parentRoute: 'expense-types',
        parentLabel: 'Xarajat turi',
        hasPassive: true,
      ),
    ],
  ),
  _Category(
    key: 'counterparties',
    label: 'Kontragentlar',
    icon: Icons.groups_rounded,
    resources: [
      _ResourceConfig(
        route: 'suppliers',
        label: 'Yuk beruvchi',
        icon: Icons.local_shipping_rounded,
        parentRoute: 'regions',
        parentLabel: 'Hudud',
        parentRequired: false,
        secondParentRoute: 'directions',
        secondParentLabel: "Yo'nalish",
        hasTgAccountsLinker: true,
        hasPassive: true,
      ),
      _ResourceConfig(
        route: 'customers',
        label: 'Mijoz',
        icon: Icons.person_rounded,
        parentRoute: 'regions',
        parentLabel: 'Hudud',
        parentRequired: false,
        secondParentRoute: 'directions',
        secondParentLabel: "Yo'nalish",
        hasTgAccountsLinker: true,
        hasPassive: true,
      ),
      _ResourceConfig(
        route: 'individuals',
        label: 'Jismoniy shaxs',
        icon: Icons.badge_rounded,
        parentRoute: 'regions',
        parentLabel: 'Hudud',
        parentRequired: false,
        hasTgAccountsLinker: true,
        hasPassive: true,
      ),
    ],
  ),
  _Category(
    key: 'investors',
    label: 'Investorlar',
    icon: Icons.savings_rounded,
    resources: [
      _ResourceConfig(
        route: 'investors',
        label: 'Investor',
        icon: Icons.savings_rounded,
        kind: _ResourceKind.investor,
        parentRoute: 'regions',
        parentLabel: 'Hudud',
        parentRequired: false,
        hasTgAccountsLinker: true,
        hasPassive: true,
      ),
    ],
  ),
  _Category(
    key: 'fixed-assets',
    label: 'Asosiy vositalar',
    icon: Icons.precision_manufacturing_rounded,
    resources: [
      _ResourceConfig(
          route: 'fixed-asset-types',
          label: 'Vosita turi',
          icon: Icons.category_rounded),
      _ResourceConfig(
        route: 'fixed-assets',
        label: 'Asosiy vosita',
        icon: Icons.precision_manufacturing_rounded,
        parentRoute: 'fixed-asset-types',
        parentLabel: 'Turi',
        parentRequired: false,
        hasPassive: true,
      ),
    ],
  ),
  _Category(
    key: 'products',
    label: 'Mahsulotlar',
    icon: Icons.inventory_2_rounded,
    resources: [
      _ResourceConfig(
          route: 'product-types',
          label: 'Mahsulot turi',
          icon: Icons.category_rounded),
      _ResourceConfig(
          route: 'brands', label: 'Brend', icon: Icons.local_offer_outlined),
      _ResourceConfig(
          route: 'units',
          label: "O'lchov birligi",
          icon: Icons.straighten_rounded),
      _ResourceConfig(
          route: 'products',
          label: 'Mahsulot',
          icon: Icons.inventory_2_rounded,
          kind: _ResourceKind.product),
    ],
  ),
  _Category(
    key: 'livestock',
    label: 'Chorvachilik',
    icon: Icons.pets_rounded,
    resources: [
      _ResourceConfig(
          route: 'livestock-batches',
          label: 'Partiyalar',
          icon: Icons.pets_rounded,
          kind: _ResourceKind.livestockBatch),
      _ResourceConfig(
          route: 'livestock-animals',
          label: 'Hayvonlar',
          icon: Icons.pets_rounded,
          kind: _ResourceKind.livestockAnimal),
    ],
  ),
  _Category(
    key: 'users',
    label: 'Foydalanuvchilar',
    icon: Icons.people_alt_rounded,
    resources: [
      _ResourceConfig(
          route: 'users',
          label: 'Foydalanuvchilar',
          icon: Icons.people_alt_rounded,
          kind: _ResourceKind.user),
    ],
  ),
  _Category(
    key: 'tg-accounts',
    label: 'Tg Account',
    icon: Icons.send_rounded,
    resources: [
      _ResourceConfig(
          route: 'tg-accounts',
          label: 'Tg Account',
          icon: Icons.send_rounded,
          kind: _ResourceKind.tgAccount),
    ],
  ),
];

/// Level 1: a grid of category tiles - grouping the 17 underlying resources
/// into 7 categories first, instead of a flat 17-wide grid, mirrors the web
/// app's Ma'lumotlar redesign and keeps this screen scannable at a glance.
class DataScreen extends StatelessWidget {
  const DataScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return GridView.builder(
      padding: const EdgeInsets.all(16),
      gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
        crossAxisCount: 3,
        mainAxisSpacing: 12,
        crossAxisSpacing: 12,
        childAspectRatio: 0.95,
      ),
      itemCount: _categories.length,
      itemBuilder: (context, index) {
        final category = _categories[index];
        final gradient = AppColors.gradientAt(index);
        return _CategoryTile(
          label: category.label,
          icon: category.icon,
          gradient: gradient,
          onTap: () {
            // A category with a single resource (e.g. Foydalanuvchilar) opens
            // straight to that resource's list - an intermediate screen with
            // only one tile to tap would just be an extra step.
            if (category.resources.length == 1) {
              Navigator.of(context).push(
                MaterialPageRoute(
                  builder: (_) => _ResourceDetailScreen(
                      config: category.resources.first, color: gradient.first),
                ),
              );
              return;
            }
            Navigator.of(context).push(
              MaterialPageRoute(
                builder: (_) => _CategoryResourceScreen(category: category),
              ),
            );
          },
        );
      },
    );
  }
}

/// Level 2: the resources within a single category (e.g. Kompaniya, Filial,
/// Hudud, Ombor under "Tashkiliy tuzilma") - a vertical row list, same shape
/// as the Hujjatlar tab's top-level list (icon badge, title/subtitle,
/// trailing chevron), rather than a grid of square tiles.
class _CategoryResourceScreen extends StatelessWidget {
  final _Category category;
  const _CategoryResourceScreen({required this.category});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(category.label)),
      body: ListView(
        physics: const AlwaysScrollableScrollPhysics(
            parent: BouncingScrollPhysics()),
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
        children: [
          GlassGroup(
            children: [
              for (var i = 0; i < category.resources.length; i++)
                GroupRow(
                  icon: category.resources[i].icon,
                  gradient: AppColors.gradientAt(i),
                  title: category.resources[i].label,
                  subtitle: category.resources[i].parentLabel != null
                      ? "${category.resources[i].parentLabel} bo'yicha"
                      : null,
                  onTap: () => Navigator.of(context).push(
                    MaterialPageRoute(
                        builder: (_) => _ResourceDetailScreen(
                            config: category.resources[i],
                            color: AppColors.gradientAt(i).first)),
                  ),
                ),
            ],
          ),
        ],
      ),
    );
  }
}

/// A "floating" card - soft tinted shadow instead of a hard border, a
/// two-tone gradient icon badge instead of a flat pastel circle, and a
/// press-scale for tactile feedback - reads as considerably more premium
/// than the flat grey chips this replaced.
class _CategoryTile extends StatefulWidget {
  final String label;
  final IconData icon;
  final List<Color> gradient;
  final VoidCallback onTap;

  const _CategoryTile({
    required this.label,
    required this.icon,
    required this.gradient,
    required this.onTap,
  });

  @override
  State<_CategoryTile> createState() => _CategoryTileState();
}

class _CategoryTileState extends State<_CategoryTile> {


  TextStyle _labelStyle(ColorScheme colorScheme) => TextStyle(
        fontWeight: FontWeight.w700,
        fontSize: 12.5,
        height: 1.2,
        color: colorScheme.onSurface,
      );

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    return FadeSlideIn(
      child: Pressable(
        onTap: widget.onTap,
        pressedScale: 0.94,
        child: GlassContainer(
          radius: 24,
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 12),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              GradientIconBadge(
                  icon: widget.icon, gradient: widget.gradient, size: 46),
              const SizedBox(height: 10),
              // A single long word ("Kontragentlar", "Foydalanuvchilar")
              // used to wrap mid-word - shrink it onto one line instead.
              // Multi-word labels may still wrap at a space.
              if (!widget.label.contains(' '))
                FittedBox(
                  fit: BoxFit.scaleDown,
                  child: Text(widget.label,
                      maxLines: 1, style: _labelStyle(colorScheme)),
                )
              else
                Text(
                  widget.label,
                  textAlign: TextAlign.center,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: _labelStyle(colorScheme),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Level 2: the add/edit/delete list for a single resource, pushed on top of
/// the category grid - has its own AppBar (with a back button) and FAB.
class _ResourceDetailScreen extends StatefulWidget {
  final _ResourceConfig config;
  final Color color;

  /// Opened from the global search - prefill the list's search box.
  final String? initialQuery;
  const _ResourceDetailScreen(
      {required this.config, required this.color, this.initialQuery});

  @override
  State<_ResourceDetailScreen> createState() => _ResourceDetailScreenState();
}

class _ResourceDetailScreenState extends State<_ResourceDetailScreen> {
  late Future<List<dynamic>> _future;

  /// "Passivlarni ko'rsatish" - o'chiq bo'lsa (standart holat) passiv
  /// yozuvlar ro'yxatda UMUMAN ko'rinmaydi, faqat shu belgi yoqilganda
  /// (masalan qaytadan aktiv qilish uchun) ko'rinadi. Mirrors the web app's
  /// showPassiveItems.
  bool _showPassive = false;

  final _searchController = TextEditingController();
  String _query = '';

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  /// "Passivlar" on/off chip - replaces the old unlabeled eye icon in the
  /// AppBar, which users couldn't tell the meaning of.
  Widget _passiveToggle(BuildContext context) {
    return Align(
      alignment: Alignment.centerRight,
      child: FilterChip(
        label: const Text('Passivlar'),
        avatar: Icon(
            _showPassive
                ? Icons.visibility_rounded
                : Icons.visibility_off_rounded,
            size: 16),
        showCheckmark: false,
        selected: _showPassive,
        visualDensity: VisualDensity.compact,
        onSelected: (value) => setState(() => _showPassive = value),
      ),
    );
  }

  /// Everything a row shows, lower-cased - what the search box matches on.
  String _searchText(dynamic item) {
    final List<String?> parts;
    switch (_config.kind) {
      case _ResourceKind.lookup:
      case _ResourceKind.investor:
        final row = item as NamedItem;
        parts = [row.name, row.parentName, row.directionName];
        break;
      case _ResourceKind.cashRegister:
        final row = item as CashRegister;
        parts = [row.name, row.typeName, row.currencyName];
        break;
      case _ResourceKind.user:
        final row = item as UserAccount;
        parts = [
          row.displayName,
          row.login,
          row.companyName,
          row.branchName,
          row.regionName,
          row.warehouseName,
        ];
        break;
      case _ResourceKind.product:
        final row = item as Product;
        parts = [
          row.name,
          row.artikul,
          row.productTypeName,
          row.brandName,
          row.unitName,
        ];
        break;
      case _ResourceKind.currencyRate:
        final row = item as CurrencyRate;
        parts = [row.baseCurrencyName, row.currencyName];
        break;
      case _ResourceKind.tgAccount:
        final row = item as TgAccount;
        parts = [
          row.displayLabel,
          row.phoneNumber,
          row.telegramUsername,
          row.counterpartyName,
        ];
        break;
      case _ResourceKind.livestockBatch:
        final row = item as LivestockBatch;
        parts = [row.animalName, row.warehouseName, row.supplierName];
        break;
      case _ResourceKind.livestockAnimal:
        final row = item as LivestockAnimalCard;
        parts = [row.tagNumber, row.name, row.breed, row.color];
        break;
    }
    return parts.whereType<String>().join(' ').toLowerCase();
  }

  _ResourceConfig get _config => widget.config;

  /// Kassa va Mahsulot o'z alohida formasida "Passiv" checkbox'ini har doim
  /// ko'rsatadi (hasPassive faqat LookupFormSheet uchun ishlatiladi), shuning
  /// uchun bu yerda ularni ham hisobga olish kerak.
  bool get _supportsPassive =>
      _config.hasPassive ||
      _config.kind == _ResourceKind.cashRegister ||
      _config.kind == _ResourceKind.product;

  List<dynamic> _visibleRows(List<dynamic> rows) {
    if (!_supportsPassive || _showPassive) return rows;
    return rows
        .where((item) => item is! PassivatableItem || !item.isPassive)
        .toList();
  }

  @override
  void initState() {
    super.initState();
    _future = _load();
    if (widget.initialQuery != null) {
      _searchController.text = widget.initialQuery!;
      _query = widget.initialQuery!.trim().toLowerCase();
    }
  }

  Future<List<dynamic>> _load() {
    switch (_config.kind) {
      case _ResourceKind.lookup:
      case _ResourceKind.investor:
        return ApiClient.instance.getLookup(_config.route);
      case _ResourceKind.cashRegister:
        return ApiClient.instance.getCashRegisters();
      case _ResourceKind.user:
        return ApiClient.instance.getUsers();
      case _ResourceKind.product:
        return ApiClient.instance.getProducts();
      case _ResourceKind.currencyRate:
        return ApiClient.instance.getCurrencyRates();
      case _ResourceKind.tgAccount:
        return ApiClient.instance.getTgAccounts();
      case _ResourceKind.livestockBatch:
        return ApiClient.instance.getLivestockBatches();
      case _ResourceKind.livestockAnimal:
        return ApiClient.instance.getLivestockAnimalCards().then((rows) {
          // Qatorda "onasi A0003" ko'rsatish uchun.
          _animalTags = {for (final row in rows) row.id: row.tagNumber};
          return rows;
        });
    }
  }

  Map<int?, String> _animalTags = {};

  Future<void> _reload() async {
    setState(() {
      _future = _load();
    });
    await _future;
  }

  Future<void> _openForm({dynamic existing}) async {
    // Tg Account records are created by the bot's /start flow, not by hand -
    // mirrors the web app's isTgAccount check that hides the add button and
    // no-ops openDataForm(null) for this resource.
    if (_config.kind == _ResourceKind.tgAccount && existing == null) return;

    final Widget sheet;
    switch (_config.kind) {
      case _ResourceKind.lookup:
      case _ResourceKind.investor:
        sheet = LookupFormSheet(
          route: _config.route,
          label: _config.label,
          existing: existing as NamedItem?,
          parentRoute: _config.parentRoute,
          parentLabel: _config.parentLabel,
          parentRequired: _config.parentRequired,
          secondParentRoute: _config.secondParentRoute,
          secondParentLabel: _config.secondParentLabel,
          hasWarehouseType: _config.hasWarehouseType,
          hasSharePercent: _config.kind == _ResourceKind.investor,
          hasTgAccountsLinker: _config.hasTgAccountsLinker,
          hasPassive: _config.hasPassive,
        );
        break;
      case _ResourceKind.cashRegister:
        sheet = CashRegisterFormSheet(existing: existing as CashRegister?);
        break;
      case _ResourceKind.user:
        sheet = UserFormSheet(existing: existing as UserAccount?);
        break;
      case _ResourceKind.product:
        sheet = ProductFormSheet(existing: existing as Product?);
        break;
      case _ResourceKind.currencyRate:
        sheet = CurrencyRateFormSheet(existing: existing as CurrencyRate?);
        break;
      case _ResourceKind.tgAccount:
        sheet = TgAccountFormSheet(existing: existing as TgAccount);
        break;
      case _ResourceKind.livestockBatch:
        sheet = LivestockBatchFormSheet(existing: existing as LivestockBatch?);
        break;
      case _ResourceKind.livestockAnimal:
        sheet =
            LivestockAnimalFormSheet(existing: existing as LivestockAnimalCard?);
        break;
    }
    final saved = await showAppFormSheet<bool>(context, (_) => sheet);
    if (saved == true) _reload();
  }

  Future<void> _delete(dynamic item) async {
    final String title;
    final Future<void> Function() action;
    switch (_config.kind) {
      case _ResourceKind.lookup:
      case _ResourceKind.investor:
        title = (item as NamedItem).name;
        action = () => ApiClient.instance.deleteLookup(_config.route, item.id);
        break;
      case _ResourceKind.cashRegister:
        title = (item as CashRegister).name;
        action = () => ApiClient.instance.deleteCashRegister(item.id);
        break;
      case _ResourceKind.user:
        title = (item as UserAccount).displayName;
        action = () => ApiClient.instance.deleteUser(item.id);
        break;
      case _ResourceKind.product:
        title = (item as Product).name;
        action = () => ApiClient.instance.deleteProduct(item.id);
        break;
      case _ResourceKind.livestockBatch:
        title = (item as LivestockBatch).animalName;
        action = () => ApiClient.instance.deleteLivestockBatch(item.id);
        break;
      case _ResourceKind.livestockAnimal:
        title = (item as LivestockAnimalCard).tagNumber;
        action = () => ApiClient.instance.deleteLookup(_config.route, item.id);
        break;
      case _ResourceKind.currencyRate:
        title = (item as CurrencyRate).name;
        action = () => ApiClient.instance.deleteCurrencyRate(item.id);
        break;
      case _ResourceKind.tgAccount:
        final row = item as TgAccount;
        title = row.phoneNumber.isNotEmpty
            ? row.phoneNumber
            : (row.telegramUsername ?? 'Tg Account');
        action = () => ApiClient.instance.deleteTgAccount(row.id);
        break;
    }

    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text("O'chirish"),
        content: Text('"$title" o\'chirilsinmi?'),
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
      await action();
      _reload();
    } on ApiException catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(error.message)));
    }
  }

  int _itemId(dynamic item) {
    if (item is NamedItem) return item.id;
    if (item is CashRegister) return item.id;
    if (item is UserAccount) return item.id;
    if (item is Product) return item.id;
    if (item is CurrencyRate) return item.id;
    if (item is TgAccount) return item.id;
    if (item is LivestockAnimalCard) return item.id;
    if (item is LivestockBatch) return item.id;
    throw StateError('Unknown item type: $item');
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

  /// Swipe-to-edit (right) / swipe-to-delete (left) - mirrors Hujjatlar's
  /// row gesture so both tabs behave the same way.
  Widget _wrapSwipe(dynamic item, Widget child) {
    return Dismissible(
      key: ValueKey('${_config.route}-${_itemId(item)}'),
      direction: DismissDirection.horizontal,
      confirmDismiss: (direction) async {
        if (direction == DismissDirection.startToEnd) {
          _openForm(existing: item);
        } else {
          _delete(item);
        }
        return false;
      },
      background: _swipeAction(
          alignment: Alignment.centerLeft,
          color: Theme.of(context).colorScheme.primary,
          icon: Icons.edit_rounded,
          label: 'Tahrirlash'),
      secondaryBackground: _swipeAction(
          alignment: Alignment.centerRight,
          color: AppColors.expense,
          icon: Icons.delete_rounded,
          label: "O'chirish"),
      child: child,
    );
  }

  Widget get _leadingIcon {
    return Container(
      padding: const EdgeInsets.all(8),
      decoration: BoxDecoration(
          color: widget.color.withValues(alpha: 0.12), shape: BoxShape.circle),
      child: Icon(_config.icon, color: widget.color, size: 18),
    );
  }

  /// Mirrors the web app's `.doc-type-badge.passive` - uses the Material
  /// error role (NOT AppColors.expense), since this is a UI-danger accent,
  /// not a money-direction one.
  Widget _passiveBadge(BuildContext context) {
    final error = Theme.of(context).colorScheme.error;
    return Container(
      margin: const EdgeInsets.only(left: 8),
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
      decoration: BoxDecoration(
        color: error.withValues(alpha: 0.1),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text('Passiv',
          style: TextStyle(
              color: error, fontSize: 11, fontWeight: FontWeight.bold)),
    );
  }

  Widget _titleWithPassiveBadge(
      BuildContext context, String name, bool isPassive) {
    if (!isPassive) return Text(name);
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Flexible(child: Text(name, overflow: TextOverflow.ellipsis)),
        _passiveBadge(context),
      ],
    );
  }

  Widget _buildTile(dynamic item) {
    final Widget tile;
    switch (_config.kind) {
      case _ResourceKind.lookup:
        final row = item as NamedItem;
        final lookupSubtitleParts = [
          if (row.parentName != null) row.parentName!,
          if (row.directionName != null) "Yo'nalish: ${row.directionName!}",
          if (row.warehouseType != null)
            row.warehouseType == 'partiya' ? 'Partiya ombori' : 'Tovar ombori',
        ];
        tile = Card(
          child: ListTile(
            leading: _leadingIcon,
            title: _titleWithPassiveBadge(context, row.name, row.isPassive),
            subtitle: lookupSubtitleParts.isNotEmpty
                ? Text(lookupSubtitleParts.join(' · '))
                : null,
          ),
        );
        break;
      case _ResourceKind.investor:
        final row = item as NamedItem;
        final parts = [
          if (row.sharePercent != null)
            '${formatSharePercent(row.sharePercent!)}%',
          if (row.parentName != null) row.parentName!,
        ];
        tile = Card(
          child: ListTile(
            leading: _leadingIcon,
            title: _titleWithPassiveBadge(context, row.name, row.isPassive),
            subtitle: parts.isNotEmpty ? Text(parts.join(' · ')) : null,
          ),
        );
        break;
      case _ResourceKind.cashRegister:
        final row = item as CashRegister;
        tile = Card(
          child: ListTile(
            leading: _leadingIcon,
            title: _titleWithPassiveBadge(context, row.name, row.isPassive),
            subtitle: Text('${row.typeName} · ${row.currencyName}'),
          ),
        );
        break;
      case _ResourceKind.user:
        final row = item as UserAccount;
        final orgParts = [
          row.companyName,
          row.branchName,
          row.regionName,
          row.warehouseName
        ].where((p) => p != null && p.isNotEmpty).join(' · ');
        final subtitleParts =
            [row.login, orgParts].where((p) => p.isNotEmpty).join(' · ');
        tile = Card(
          child: ListTile(
            leading: _leadingIcon,
            title: Text(row.displayName),
            subtitle: Text(subtitleParts),
          ),
        );
        break;
      case _ResourceKind.livestockBatch:
        final row = item as LivestockBatch;
        final subtitleParts = [
          if (row.status == 'closed') 'Yopilgan',
          '${row.remainingHeadCount}/${row.headCount} bosh',
          '${appAmountFormat.format(row.purchaseAmount)} ${row.currencyName}',
          row.warehouseName,
          row.supplierName,
        ].where((p) => p.isNotEmpty).join(' · ');
        tile = Card(
          child: ListTile(
            leading: _leadingIcon,
            title: Text(row.animalName),
            subtitle: Text(subtitleParts),
          ),
        );
        break;
      case _ResourceKind.livestockAnimal:
        final row = item as LivestockAnimalCard;
        final motherTag = _animalTags[row.motherId];
        final fatherTag = _animalTags[row.fatherId];
        final subtitleParts = [
          row.sex == 'qochqor' ? "Qo'chqor" : "Qo'y",
          row.breed,
          row.color,
          row.arrivalDate?.split('-').reversed.join('.'),
          if (motherTag != null) 'onasi $motherTag',
          if (fatherTag != null) 'otasi $fatherTag',
        ].where((p) => p != null && p.isNotEmpty).join(' · ');
        tile = Card(
          child: ListTile(
            leading: _leadingIcon,
            title: Text('${row.tagNumber} · ${row.name}'),
            subtitle: Text(subtitleParts),
            trailing: IconButton(
              tooltip: 'Shajara',
              icon: Icon(Icons.account_tree_rounded, color: widget.color),
              onPressed: () => openLivestockPedigreeAnimal(context, row.id),
            ),
          ),
        );
        break;
      case _ResourceKind.product:
        final row = item as Product;
        final subtitleParts = [
          row.artikul,
          row.productTypeName,
          row.brandName,
          row.unitName,
        ].where((p) => p != null && p.isNotEmpty).join(' · ');
        tile = Card(
          child: ListTile(
            leading: _leadingIcon,
            title: _titleWithPassiveBadge(context, row.name, row.isPassive),
            subtitle: Text(subtitleParts),
          ),
        );
        break;
      case _ResourceKind.currencyRate:
        final row = item as CurrencyRate;
        final lockLabel = row.isLocked ? ' · Asosiy valyuta (qulflangan)' : '';
        final dateLabel =
            '${row.rateDate.day.toString().padLeft(2, '0')}.${row.rateDate.month.toString().padLeft(2, '0')}.${row.rateDate.year}';
        // Bazada har doim "1 currencyName(kompaniya valyutasi) = rate
        // baseCurrencyName(tanlangan valyuta)" saqlanadi - kompaniya
        // valyutasi "arzon" bo'lsa (masalan So'm) bu tabiiy ravishda kichik
        // kasr bo'ladi. Shuning uchun har doim "katta son" tomoni
        // ko'rsatiladi (mirrors the web app's getRowMeta).
        final showInverse = row.rate > 0 && row.rate < 1;
        final fromName = showInverse ? row.baseCurrencyName : row.currencyName;
        final toName = showInverse ? row.currencyName : row.baseCurrencyName;
        final displayRate = showInverse ? 1 / row.rate : row.rate;
        tile = Card(
          child: ListTile(
            leading: _leadingIcon,
            title: Text(row.baseCurrencyName),
            subtitle: Text(
                'Kurs: 1 $fromName = ${appAmountFormat.format(displayRate)} $toName · $dateLabel$lockLabel'),
          ),
        );
        break;
      case _ResourceKind.tgAccount:
        final row = item as TgAccount;
        final createdAt = row.createdAt;
        final subtitleParts = [
          row.phoneNumber,
          if (row.telegramUsername != null && row.telegramUsername!.isNotEmpty)
            '@${row.telegramUsername}',
          'Chat ID: ${row.telegramChatId}',
          if (row.counterpartyName != null) row.counterpartyName!,
          if (!row.isActive) 'Nofaol',
          if (createdAt != null)
            '${createdAt.day.toString().padLeft(2, '0')}.${createdAt.month.toString().padLeft(2, '0')}.${createdAt.year}',
        ];
        tile = Card(
          child: ListTile(
            leading: _leadingIcon,
            title: Text(row.displayLabel),
            subtitle: Text(subtitleParts.join(' · ')),
          ),
        );
        break;
    }
    return ClipRRect(
      borderRadius: BorderRadius.circular(12),
      child: GestureDetector(
        onTap: () => _openForm(existing: item),
        child: _wrapSwipe(item, tile),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(_config.label),
      ),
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
            final rows = _visibleRows(snapshot.data ?? []);
            if (rows.isEmpty) {
              final colorScheme = Theme.of(context).colorScheme;
              return ListView(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
                children: [
                  if (_supportsPassive) _passiveToggle(context),
                  const SizedBox(height: 90),
                  Center(
                    child: FadeSlideIn(
                      child: Column(
                        children: [
                          Container(
                            width: 84,
                            height: 84,
                            decoration: BoxDecoration(
                              shape: BoxShape.circle,
                              color: widget.color.withValues(alpha: 0.14),
                            ),
                            child: Icon(_config.icon,
                                size: 38, color: widget.color),
                          ),
                          const SizedBox(height: 16),
                          const Text("Hozircha ma'lumot yo'q",
                              style: TextStyle(
                                  fontSize: 16, fontWeight: FontWeight.w700)),
                          if (_config.kind != _ResourceKind.tgAccount) ...[
                            const SizedBox(height: 6),
                            Text("Birinchisini «Qo'shish» tugmasi bilan kiriting",
                                textAlign: TextAlign.center,
                                style: TextStyle(
                                    color: colorScheme.onSurfaceVariant)),
                          ],
                        ],
                      ),
                    ),
                  ),
                ],
              );
            }
            final filtered = _query.isEmpty
                ? rows
                : rows
                    .where((row) => _searchText(row).contains(_query))
                    .toList();
            final colorScheme = Theme.of(context).colorScheme;
            // Item 0 is the search header; an empty result adds one
            // "nothing found" item after it.
            final extra = filtered.isEmpty ? 2 : 1;
            return ListView.builder(
              physics: const AlwaysScrollableScrollPhysics(
                  parent: BouncingScrollPhysics()),
              // Bottom room so the FAB never covers the last row.
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
              itemCount: filtered.length + extra,
              itemBuilder: (context, index) {
                if (index == 0) {
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 6),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        GlassSearchField(
                          controller: _searchController,
                          hint: '${_config.label} ichidan qidirish',
                          onChanged: (value) => setState(
                              () => _query = value.trim().toLowerCase()),
                        ),
                        Padding(
                          padding: const EdgeInsets.fromLTRB(6, 6, 0, 0),
                          child: Row(
                            children: [
                              Expanded(
                                child: Text(
                                  _query.isEmpty
                                      ? '${rows.length} ta yozuv'
                                      : '${filtered.length} / ${rows.length} ta topildi',
                                  style: TextStyle(
                                    fontSize: 12.5,
                                    fontWeight: FontWeight.w600,
                                    color: colorScheme.onSurfaceVariant,
                                  ),
                                ),
                              ),
                              if (_supportsPassive) _passiveToggle(context),
                            ],
                          ),
                        ),
                      ],
                    ),
                  );
                }
                if (filtered.isEmpty) {
                  return Padding(
                    padding: const EdgeInsets.only(top: 60),
                    child: Column(
                      children: [
                        Icon(Icons.search_off_rounded,
                            size: 44, color: colorScheme.onSurfaceVariant),
                        const SizedBox(height: 10),
                        Text('Hech narsa topilmadi',
                            style: TextStyle(
                                color: colorScheme.onSurfaceVariant,
                                fontWeight: FontWeight.w600)),
                      ],
                    ),
                  );
                }
                return Padding(
                  padding: const EdgeInsets.only(top: 10),
                  child: FadeSlideIn(
                      offsetY: 14, child: _buildTile(filtered[index - 1])),
                );
              },
            );
          },
        ),
      ),
      floatingActionButton: _config.kind == _ResourceKind.tgAccount
          ? null
          : GradientFab(onPressed: () => _openForm()),
    );
  }
}

// ---------------------------------------------------------------------------
// Global search sources (Umumiy qidiruv) - here because _ResourceConfig and
// _ResourceDetailScreen are private to this file.
// ---------------------------------------------------------------------------

void _openResource(BuildContext context, _ResourceConfig config, Color color,
    {String? query}) {
  Navigator.of(context).push(
    MaterialPageRoute(
      builder: (_) => _ResourceDetailScreen(
          config: config, color: color, initialQuery: query),
    ),
  );
}

/// Every Ma'lumotlar resource (Kontragent turlari, Mahsulot, Kassa...) as a
/// destination.
List<SearchEntry> dataSearchDestinations() {
  final entries = <SearchEntry>[];
  for (var c = 0; c < _categories.length; c++) {
    final category = _categories[c];
    final gradient = AppColors.gradientAt(c);
    for (final resource in category.resources) {
      entries.add(SearchEntry(
        title: resource.label,
        subtitle: "Ma'lumot · ${category.label}",
        icon: resource.icon,
        gradient: gradient,
        open: (context) => _openResource(context, resource, gradient.first),
      ));
    }
  }
  return entries;
}

_ResourceConfig? _resourceByRoute(String route) {
  for (final category in _categories) {
    for (final resource in category.resources) {
      if (resource.route == route) return resource;
    }
  }
  return null;
}

/// Global search over the records people look up most: kontragentlar
/// (yuk beruvchi, mijoz, jismoniy shaxs), investorlar, mahsulotlar, kassalar.
/// Tapping a hit opens that list already filtered to it.
Future<List<SearchEntry>> searchDataRecords(String lowerQuery) async {
  const lookupRoutes = ['suppliers', 'customers', 'individuals', 'investors'];
  final results = await Future.wait([
    for (final route in lookupRoutes)
      ApiClient.instance.getLookup(route).catchError((_) => <NamedItem>[]),
    ApiClient.instance.getProducts().catchError((_) => <Product>[]),
    ApiClient.instance.getCashRegisters().catchError((_) => <CashRegister>[]),
  ]);
  final hits = <SearchEntry>[];

  void add(String route, String title, String? subtitle) {
    final config = _resourceByRoute(route);
    if (config == null) return;
    final gradient = AppColors.gradientAt(hits.length);
    hits.add(SearchEntry(
      title: title,
      subtitle: [config.label, if (subtitle != null && subtitle.isNotEmpty) subtitle]
          .join(' · '),
      icon: config.icon,
      gradient: gradient,
      open: (context) =>
          _openResource(context, config, gradient.first, query: title),
    ));
  }

  for (var i = 0; i < lookupRoutes.length; i++) {
    for (final item in results[i] as List<NamedItem>) {
      if (anyFieldMatches([item.name, item.parentName], lowerQuery)) {
        add(lookupRoutes[i], item.name, item.parentName);
      }
    }
  }
  for (final p in results[lookupRoutes.length] as List<Product>) {
    if (anyFieldMatches([p.name, p.artikul, p.brandName], lowerQuery)) {
      add('products', p.name,
          [p.artikul, p.brandName].whereType<String>().join(' · '));
    }
  }
  for (final r in results[lookupRoutes.length + 1] as List<CashRegister>) {
    if (anyFieldMatches([r.name, r.currencyName], lowerQuery)) {
      add('cash-registers', r.name, r.currencyName);
    }
  }
  return hits;
}
