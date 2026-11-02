import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api_client.dart';
import '../models/models.dart';
import 'inline_create_dialog.dart';
import 'org_cascade_fields.dart';

/// Add/edit form for a Kirim/Chiqim document, shown in a modal bottom sheet.
/// Mirrors the web app's unified transaction form: the document type is
/// picked inside the form (not via separate tabs). In [expenseMode] (the
/// dedicated "Xarajat" tab) Kontragent is hidden and Xarajat turi/nomi are
/// shown and required instead - mirrors the web app's separate Xarajat form,
/// which has no counterparty concept at all.
class TransactionFormSheet extends StatefulWidget {
  final CashTransaction? existing;

  /// The logged-in user's assigned Hudud, if any - pre-selected for new
  /// records only (mirrors the web app's auto-select), still changeable.
  final int? defaultRegionId;

  /// When true, Xarajat turi/nomi are shown and required (and doc type is
  /// locked to Chiqim) - used by the dedicated "Xarajat" tab. Mirrors the
  /// web app's separate, stricter Xarajat form vs. the general Amaliyotlar
  /// form, which keeps these fields optional.
  final bool expenseMode;

  /// When true, this is the dedicated "Kapital kirim" tab: doc type is
  /// locked to Kirim, Kontragent/Xarajat fields are hidden, and the saved
  /// payload carries incomeCategory: 'kapital' - mirrors the web app's
  /// separate Kapital kirim form, which is really just a Kirim document
  /// tagged with that income category (same /api/cash-transactions
  /// endpoint, filtered on read via ?incomeCategory=kapital).
  final bool capitalMode;

  /// When set (e.g. 'supplier', 'investor'), locks Kontragent turi to this
  /// value and hides the type picker - used by the dedicated "To'lov
  /// hujjatlari" tabs (Yuk beruvchiga/Mijozga/Jismoniy shaxsga/Investorga
  /// to'lov), mirrors the web app's PAYMENT_COUNTERPARTY_TYPE preset.
  final String? presetCounterpartyType;

  const TransactionFormSheet({
    super.key,
    this.existing,
    this.defaultRegionId,
    this.expenseMode = false,
    this.capitalMode = false,
    this.presetCounterpartyType,
  });

  @override
  State<TransactionFormSheet> createState() => _TransactionFormSheetState();
}

class _TransactionFormSheetState extends State<TransactionFormSheet> {
  final _formKey = GlobalKey<FormState>();
  String _docType = 'kirim';
  DateTime _date = DateTime.now();
  int? _cashRegisterId;
  int? _regionId;
  int? _branchId;
  String? _counterpartyType;
  int? _counterpartyId;

  /// "Investor to'lovi"ning turi: 'foyda' (foyda ulushi bo'yicha hisob-kitob,
  /// kontragent qarziga ta'sir qiladi) yoki 'kapital' (investitsiyani
  /// qaytarish, qarzga tegmaydi - investorning kapital qoldig'i kamayadi).
  /// Investor tanlanmagan bo'lsa payload'ga umuman qo'shilmaydi. Standart
  /// qiymat 'foyda' - shu maydon paydo bo'lgunga qadar barcha investor
  /// to'lovlari aynan shunday ishlagan.
  String _investorPaymentType = 'foyda';

  /// "Kapital kirim" hujjatida kapitalni kim kiritgani. Web'dagidek majburiy
  /// EMAS, lekin ko'rsatilmasa kapital hech qaysi investorga bog'lanmaydi va
  /// Balansdagi "Investorlar kapitali" qatorida ko'rinmaydi - shuning uchun
  /// forma uni doim taklif qiladi.
  int? _investorId;
  List<NamedItem> _investors = [];
  int? _expenseTypeId;
  int? _expenseNameId;
  int? _currencyId;
  final _amountController = TextEditingController();
  final _debtAmountController = TextEditingController();
  final _rateController = TextEditingController();
  final _debtAmountFocusNode = FocusNode();
  final _noteController = TextEditingController();

  List<NamedItem> _cashRegisters = [];
  List<NamedItem> _branches = [];
  List<NamedItem> _counterpartyOptions = [];
  List<NamedItem> _expenseTypes = [];
  List<NamedItem> _expenseNames = [];
  List<NamedItem> _currencies = [];
  List<CurrencyRate> _currencyRates = [];
  String? _balanceHint;
  bool _showRate = false;

  /// True bo'lsa, _rateController'dagi son "1 [Kassa valyutasi] = ?
  /// [Qarz valyutasi]" ma'nosini bildiradi (aks holda teskarisi). Kurs
  /// maydonida har doim "katta son" ko'rsatiladi - "0.0000833" kabi kasrni
  /// na o'qib, na tekshirib bo'lmaydi. Mirrors the web app's rateInverted
  /// (app.js > renderTransactionFormFields).
  bool _rateInverted = false;

  bool _loading = true;
  bool _saving = false;
  String? _error;

  bool get _hasCounterparty => !widget.expenseMode && !widget.capitalMode;

  bool get _isInvestorPayment =>
      _hasCounterparty && _counterpartyType == 'investor';

  bool get _isCapitalPayment =>
      _isInvestorPayment && _investorPaymentType == 'kapital';

  @override
  void initState() {
    super.initState();
    if (widget.expenseMode && widget.existing == null) _docType = 'chiqim';
    if (widget.capitalMode && widget.existing == null) _docType = 'kirim';
    if (widget.presetCounterpartyType != null && widget.existing == null) {
      _counterpartyType = widget.presetCounterpartyType;
    }
    _debtAmountFocusNode.addListener(() {
      if (!_debtAmountFocusNode.hasFocus) _handleDebtAmountBlur();
    });
    _loadInitialData();
  }

  @override
  void dispose() {
    _amountController.dispose();
    _debtAmountController.dispose();
    _rateController.dispose();
    _debtAmountFocusNode.dispose();
    _noteController.dispose();
    super.dispose();
  }

  Future<List<NamedItem>> _fetchCounterpartyOptions(String? type) async {
    switch (type) {
      case 'supplier':
        return ApiClient.instance.getSuppliers();
      case 'customer':
        return ApiClient.instance.getCustomers();
      case 'individual':
        return ApiClient.instance.getIndividuals();
      case 'investor':
        return ApiClient.instance.getLookup('investors');
      default:
        return [];
    }
  }

  Future<void> _loadInitialData() async {
    try {
      final results = await Future.wait([
        ApiClient.instance.getMyCashRegisters(),
        ApiClient.instance.getExpenseTypes(),
        ApiClient.instance.getExpenseNames(),
        ApiClient.instance.getLookup('currencies'),
        ApiClient.instance.getCurrencyRates(),
        ApiClient.instance.getLookup('branches'),
      ]);
      _cashRegisters = results[0] as List<NamedItem>;
      _expenseTypes = results[1] as List<NamedItem>;
      _expenseNames = results[2] as List<NamedItem>;
      _currencies = results[3] as List<NamedItem>;
      _currencyRates = results[4] as List<CurrencyRate>;
      _branches = results[5] as List<NamedItem>;
      if (widget.capitalMode) {
        _investors = await ApiClient.instance.getLookup('investors');
      }

      final existing = widget.existing;
      if (existing != null) {
        _docType = existing.docType;
        _date = existing.transactionDate;
        _cashRegisterId = existing.cashRegisterId;
        _regionId = existing.regionId;
        _counterpartyType = existing.counterpartyType;
        _counterpartyId = existing.counterpartyId;
        _investorPaymentType = existing.investorPaymentType ?? 'foyda';
        _investorId = existing.investorId;
        _expenseTypeId = existing.expenseTypeId;
        _expenseNameId = existing.expenseNameId;
        _currencyId = existing.currencyId;
        _amountController.text = existing.amount.toStringAsFixed(0);
        _noteController.text = existing.note ?? '';
        if (_counterpartyType != null) {
          _counterpartyOptions =
              await _fetchCounterpartyOptions(_counterpartyType);
        }
      } else {
        _regionId = widget.defaultRegionId;
        if (_counterpartyType != null) {
          _counterpartyOptions =
              await _fetchCounterpartyOptions(_counterpartyType);
        }
      }
      // refreshAutoRate first decides the Kurs field's default/visibility;
      // when editing an existing counterparty payment its stored rate/debt
      // amount then take priority over that freshly-computed market rate
      // (mirrors the web app's render order for row != null).
      _refreshAutoRate();
      if (existing != null &&
          existing.debtAmount != null &&
          existing.debtAmount! > 0 &&
          existing.amount > 0) {
        // Saqlangan hujjatda kurs ikki summadan tiklanadi -
        // _refreshAutoRate() yuqorida tanlagan yo'nalishda (_rateInverted).
        _rateController.text = _fmtNum(_rateInverted
            ? existing.debtAmount! / existing.amount
            : existing.amount / existing.debtAmount!);
        _debtAmountController.text = _fmtNum(existing.debtAmount!);
      } else {
        _refreshAutoDebtAmount();
      }
      await _refreshBalanceHint();
    } catch (error) {
      _error = '$error';
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _onCounterpartyTypeChanged(String? type) async {
    setState(() {
      _counterpartyType = type;
      _counterpartyId = null;
      _counterpartyOptions = [];
      _balanceHint = null;
    });
    final options = await _fetchCounterpartyOptions(type);
    if (mounted) setState(() => _counterpartyOptions = options);
  }

  List<NamedItem> get _filteredExpenseNames {
    if (_expenseTypeId == null) return _expenseNames;
    return _expenseNames.where((e) => e.parentId == _expenseTypeId).toList();
  }

  /// Selected Filial's own Yo'nalish - narrows the Xarajat turi picker below
  /// to types tagged with that direction, mirroring the web app's
  /// filterByDirection (app.js:4080).
  int? get _branchDirectionId {
    for (final b in _branches) {
      if (b.id == _branchId) return b.directionId;
    }
    return null;
  }

  List<NamedItem> get _filteredExpenseTypes =>
      filterByDirection(_expenseTypes, _branchDirectionId);

  /// The already-selected Xarajat turi must always stay in its options list
  /// even if it falls outside the current direction filter (e.g. the Filial
  /// changed after the type was picked, or on an existing document).
  List<NamedItem> get _expenseTypeOptions {
    final base = _filteredExpenseTypes;
    if (_expenseTypeId == null || base.any((e) => e.id == _expenseTypeId)) {
      return base;
    }
    for (final e in _expenseTypes) {
      if (e.id == _expenseTypeId) return [...base, e];
    }
    return base;
  }

  String? get _counterpartyResourceKey {
    switch (_counterpartyType) {
      case 'supplier':
        return 'suppliers';
      case 'customer':
        return 'customers';
      case 'individual':
        return 'individuals';
      case 'investor':
        return 'investors';
      default:
        return null;
    }
  }

  Future<void> _createCounterpartyInline() async {
    final resource = _counterpartyResourceKey;
    if (resource == null) return;
    final created = await showInlineCreateDialog(context, resource);
    if (created == null || !mounted) return;
    setState(() {
      _counterpartyOptions = [..._counterpartyOptions, created];
      _counterpartyId = created.id;
    });
    _refreshBalanceHint();
  }

  Future<void> _createInvestorInline() async {
    final created = await showInlineCreateDialog(context, 'investors');
    if (created == null || !mounted) return;
    setState(() {
      _investors = [..._investors, created];
      _investorId = created.id;
    });
  }

  Future<void> _createExpenseTypeInline() async {
    final created = await showInlineCreateDialog(context, 'expense-types');
    if (created == null || !mounted) return;
    setState(() {
      _expenseTypes = [..._expenseTypes, created];
      _expenseTypeId = created.id;
      _expenseNameId = null;
    });
  }

  Future<void> _createExpenseNameInline() async {
    final created = await showInlineCreateDialog(context, 'expense-names',
        prefillParent: {'parentId': _expenseTypeId});
    if (created == null || !mounted) return;
    setState(() {
      _expenseNames = [..._expenseNames, created];
      _expenseNameId = created.id;
    });
  }

  Future<void> _pickDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _date,
      firstDate: DateTime(2020),
      lastDate: DateTime(2100),
    );
    if (picked != null) {
      setState(() => _date = picked);
      _refreshAutoRate();
      _refreshAutoDebtAmount();
    }
  }

  /// The currency of the currently selected Kassa - looked up from
  /// [_cashRegisters] (populated from `/api/my/cash-registers`, which
  /// includes each register's `currency_id`).
  int? get _cashCurrencyId {
    for (final c in _cashRegisters) {
      if (c.id == _cashRegisterId) return c.currencyId;
    }
    return null;
  }

  /// Converts [amount] from [fromCurrencyId] to [toCurrencyId] as of [date],
  /// trying a direct rate then an inverse one - mirrors the web app's
  /// convertWithRatesList.
  double? _convert(
          double amount, int fromCurrencyId, int toCurrencyId, DateTime date) =>
      convertWithCurrencyRates(
          _currencyRates, amount, fromCurrencyId, toCurrencyId, date);

  String _fmtNum(double value) {
    var text = value.toStringAsFixed(6);
    if (text.contains('.')) {
      text = text.replaceFirst(RegExp(r'0+$'), '');
      text = text.replaceFirst(RegExp(r'\.$'), '');
    }
    return text;
  }

  double? _parseNum(String text) =>
      double.tryParse(text.trim().replaceAll(',', '.'));

  String _currencyName(int? id) {
    if (id == null) return '';
    for (final c in _currencies) {
      if (c.id == id) return c.name;
    }
    return '';
  }

  String _currencyCode(String name) =>
      RegExp(r'\(([A-Z]{3})\)').firstMatch(name)?.group(1) ??
      (name.isEmpty ? 'valyuta' : name);

  /// Kurs maydoni yorlig'i - qaysi yo'nalishda (_rateInverted) son
  /// kiritilayotgani ko'rinib tursin (mirrors the web app's rateLabelEl).
  String get _rateLabel {
    final debtCode = _currencyCode(_currencyName(_currencyId));
    final cashCode = _currencyCode(_currencyName(_cashCurrencyId));
    return _rateInverted
        ? 'Kurs (1 $cashCode = ? $debtCode)'
        : 'Kurs (1 $debtCode = ? $cashCode)';
  }

  /// Kurs maydonida har doim "katta son" tomoni ko'rsatiladi: yo'nalish
  /// shunday tanlanadiki, maydonda "12000" kabi son tursin, "0.0000833" kabi
  /// kasr emas - oxirgisini na o'qib, na tekshirib bo'lmaydi. _rateInverted
  /// shu tanlovni eslab qoladi. Ikkala yo'nalish ham currencyRates
  /// ro'yxatidan ALOHIDA so'raladi (biri ikkinchisini 1/x qilib emas) - shunda
  /// 12000 aynan 12000 bo'lib chiqadi. Mirrors the web app's refreshAutoRate.
  void _refreshAutoRate() {
    final cashCurrencyId = _cashCurrencyId;
    if (_currencyId == null ||
        cashCurrencyId == null ||
        cashCurrencyId == _currencyId) {
      if (mounted) {
        setState(() {
          _showRate = false;
          _rateInverted = false;
          _rateController.text = '';
        });
      }
      return;
    }
    final debtToCash = _convert(1, _currencyId!, cashCurrencyId, _date);
    final cashToDebt = _convert(1, cashCurrencyId, _currencyId!, _date);
    final inverted = debtToCash != null && debtToCash < 1 && cashToDebt != null;
    final rate = inverted ? cashToDebt : debtToCash;
    if (mounted) {
      setState(() {
        _showRate = true;
        _rateInverted = inverted;
        _rateController.text = rate == null ? '' : _fmtNum(rate);
      });
    }
  }

  /// Kurs maydonidagi (_rateInverted yo'nalishidagi) sonni Kassa summasiga
  /// qo'llaydi - 1/x hisoblanmaydi, o'rniga ko'paytirish/bo'lish yo'nalishi
  /// almashtiriladi (mirrors the web app's cashToDebtAmount).
  double? _cashToDebtAmount(double cashAmount, double rate) =>
      _rateInverted ? cashAmount * rate : cashAmount / rate;

  double? _debtToCashAmount(double debtAmount, double rate) =>
      _rateInverted ? debtAmount / rate : debtAmount * rate;

  /// To'lov summa (Kassaga ta'sir qiladi) o'zgarganda Summa (qarz valyutasidagi
  /// summa) ni kurs orqali qayta hisoblaydi. Mirrors refreshAutoDebtAmount.
  void _refreshAutoDebtAmount() {
    final cashCurrencyId = _cashCurrencyId;
    final amountValue = _parseNum(_amountController.text) ?? 0;
    if (_currencyId == null || amountValue <= 0) {
      _debtAmountController.text = '';
      return;
    }
    if (cashCurrencyId == _currencyId) {
      _debtAmountController.text = _fmtNum(amountValue);
      return;
    }
    final rate = _parseNum(_rateController.text);
    final debtValue = (rate != null && rate > 0)
        ? _cashToDebtAmount(amountValue, rate)
        : null;
    _debtAmountController.text = debtValue == null ? '' : _fmtNum(debtValue);
  }

  /// Summa (qarz summasi) qo'lda tahrirlanganda (fokusdan chiqqanda): agar
  /// To'lov summa hali bo'sh bo'lsa shuni to'ldiradi, aks holda Kursni
  /// ikkalasi mos kelishi uchun qayta hisoblaydi. Mirrors handleDebtAmountInput.
  void _handleDebtAmountBlur() {
    final cashCurrencyId = _cashCurrencyId;
    final debtValue = _parseNum(_debtAmountController.text) ?? 0;
    if (debtValue <= 0 || _currencyId == null) return;
    if (cashCurrencyId == _currencyId) {
      setState(() => _amountController.text = _fmtNum(debtValue));
      return;
    }
    final amountValue = _parseNum(_amountController.text) ?? 0;
    if (amountValue <= 0) {
      final rate = _parseNum(_rateController.text);
      if (rate != null && rate > 0) {
        final cashValue = _debtToCashAmount(debtValue, rate);
        if (cashValue != null) {
          setState(() => _amountController.text = _fmtNum(cashValue));
        }
      }
    } else {
      setState(() => _rateController.text = _fmtNum(
          _rateInverted ? debtValue / amountValue : amountValue / debtValue));
    }
  }

  /// Mirrors the web app's updateCounterpartyBalanceHint: shows the
  /// counterparty's existing balance in the selected currency as a
  /// read-only hint - purely informational, not sent in the payload.
  ///
  /// "Investor to'lovi"da to'lov turi Kapital bo'lsa qarz emas, investorning
  /// KAPITAL qoldig'i ko'rsatiladi - aynan o'sha summa kamayadi, qarzga esa
  /// bunday to'lov umuman tegmaydi.
  Future<void> _refreshBalanceHint() async {
    if (_counterpartyType == null ||
        _counterpartyId == null ||
        _currencyId == null) {
      if (mounted) setState(() => _balanceHint = null);
      return;
    }
    try {
      final detail = await ApiClient.instance
          .getCounterpartyBalance(_counterpartyType!, _counterpartyId!);
      if (!mounted) return;
      if (_isCapitalPayment) {
        final row =
            CounterpartyBalanceDetail.forCurrency(detail.capital, _currencyId);
        setState(() => _balanceHint = row == null
            ? "Bu valyutada kapitali yo'q."
            : 'Kiritilgan kapitali: ${row.balance.toStringAsFixed(0)} ${row.currencyName}');
        return;
      }
      final row =
          CounterpartyBalanceDetail.forCurrency(detail.debts, _currencyId);
      if (row == null) {
        setState(() => _balanceHint = "Joriy qarzi yo'q.");
        return;
      }
      final abs = row.balance.abs().toStringAsFixed(0);
      setState(() => _balanceHint = row.balance > 0
          ? 'Sizga qarzdor: $abs ${row.currencyName}'
          : 'Siz qarzdor: $abs ${row.currencyName}');
    } catch (_) {
      if (mounted) setState(() => _balanceHint = null);
    }
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    final amount = double.parse(_amountController.text.replaceAll(',', '.'));
    final counterpartyType = _hasCounterparty ? _counterpartyType : null;

    setState(() {
      _saving = true;
      _error = null;
    });

    final payload = {
      'docType': _docType,
      'transactionDate': DateFormat('yyyy-MM-dd').format(_date),
      'cashRegisterId': _cashRegisterId,
      'regionId': _regionId,
      'counterpartyType': counterpartyType,
      'counterpartyId': counterpartyType == null ? null : _counterpartyId,
      'expenseTypeId': widget.expenseMode ? _expenseTypeId : null,
      'expenseNameId': widget.expenseMode ? _expenseNameId : null,
      'amount': amount,
      'currencyId': counterpartyType == null ? null : _currencyId,
      'debtAmount': counterpartyType == null
          ? null
          : _parseNum(_debtAmountController.text),
      'note': _noteController.text.trim().isEmpty
          ? null
          : _noteController.text.trim(),
      if (widget.capitalMode) 'incomeCategory': 'kapital',
      if (widget.capitalMode) 'investorId': _investorId,
      if (counterpartyType == 'investor')
        'investorPaymentType': _investorPaymentType,
    };

    try {
      if (widget.existing != null) {
        await ApiClient.instance
            .updateTransaction(widget.existing!.id, payload);
      } else {
        await ApiClient.instance.createTransaction(payload);
      }
      if (mounted) Navigator.of(context).pop(true);
    } on ApiException catch (error) {
      setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const SizedBox(
          height: 220, child: Center(child: CircularProgressIndicator()));
    }

    return Padding(
      padding: EdgeInsets.only(
        left: 20,
        right: 20,
        top: 20,
        bottom: MediaQuery.of(context).viewInsets.bottom + 20,
      ),
      child: Form(
        key: _formKey,
        autovalidateMode: AutovalidateMode.onUserInteraction,
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                widget.existing != null
                    ? (widget.expenseMode
                        ? 'Xarajat — tahrirlash'
                        : widget.capitalMode
                            ? 'Kapital kirim — tahrirlash'
                            : 'Amaliyot — tahrirlash')
                    : (widget.expenseMode
                        ? "Xarajat qo'shish"
                        : widget.capitalMode
                            ? "Kapital kirim qo'shish"
                            : "Amaliyot qo'shish"),
                style:
                    const TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
              ),
              if (widget.existing?.invoiceNumber != null) ...[
                const SizedBox(height: 12),
                InputDecorator(
                  decoration: const InputDecoration(
                      labelText: 'Faktura raqami',
                      prefixIcon: Icon(Icons.confirmation_number_outlined)),
                  child: Text('№${widget.existing!.invoiceNumber}'),
                ),
              ],
              const SizedBox(height: 16),
              if (!widget.expenseMode && !widget.capitalMode) ...[
                SegmentedButton<String>(
                  segments: const [
                    ButtonSegment(value: 'kirim', label: Text('Kirim')),
                    ButtonSegment(value: 'chiqim', label: Text('Chiqim')),
                  ],
                  selected: {_docType},
                  onSelectionChanged: (value) =>
                      setState(() => _docType = value.first),
                ),
                const SizedBox(height: 16),
              ],
              InkWell(
                onTap: _pickDate,
                child: InputDecorator(
                  decoration: const InputDecoration(
                      labelText: 'Sana',
                      prefixIcon: Icon(Icons.calendar_today_rounded)),
                  child: Text(DateFormat('dd.MM.yyyy').format(_date)),
                ),
              ),
              const SizedBox(height: 12),
              OrgCascadeFields(
                regionId: _regionId,
                defaultRegionId: widget.defaultRegionId,
                onRegionChanged: (value) => setState(() => _regionId = value),
                onBranchChanged: (value) =>
                    setState(() => _branchId = value),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<int>(
                initialValue: _cashRegisterId,
                isExpanded: true,
                decoration: const InputDecoration(
                    labelText: 'Kassa',
                    prefixIcon: Icon(Icons.point_of_sale_rounded)),
                items: passiveOptions(_cashRegisters, _cashRegisterId)
                    .map((c) =>
                        DropdownMenuItem(value: c.id, child: Text(c.name)))
                    .toList(),
                onChanged: (value) {
                  setState(() => _cashRegisterId = value);
                  _refreshAutoRate();
                  _refreshAutoDebtAmount();
                },
                validator: (value) =>
                    value == null ? 'Kassa tanlanishi shart.' : null,
              ),
              if (widget.capitalMode) ...[
                const SizedBox(height: 12),
                DropdownButtonFormField<int>(
                  initialValue: _investorId,
                  isExpanded: true,
                  decoration: const InputDecoration(
                      labelText: 'Investor',
                      helperText:
                          "Kapital shu investorga bog'lanadi (Balansdagi \"Investorlar kapitali\")",
                      prefixIcon: Icon(Icons.diversity_3_rounded)),
                  items: [
                    ...passiveOptions(_investors, _investorId).map((c) =>
                        DropdownMenuItem(value: c.id, child: Text(c.name))),
                    const DropdownMenuItem(
                        value: inlineCreateSentinel,
                        child: Text("+ Yangi qo'shish")),
                  ],
                  onChanged: (value) {
                    if (value == inlineCreateSentinel) {
                      _createInvestorInline();
                      return;
                    }
                    setState(() => _investorId = value);
                  },
                  validator: (value) =>
                      value == null ? 'Investor tanlanishi shart.' : null,
                ),
              ],
              if (!widget.expenseMode && !widget.capitalMode) ...[
                if (widget.presetCounterpartyType == null) ...[
                  const SizedBox(height: 12),
                  DropdownButtonFormField<String>(
                    initialValue: _counterpartyType,
                    isExpanded: true,
                    decoration: const InputDecoration(
                        labelText: 'Kontragent turi',
                        prefixIcon: Icon(Icons.groups_outlined)),
                    items: const [
                      DropdownMenuItem(value: null, child: Text('Tanlanmagan')),
                      DropdownMenuItem(
                          value: 'supplier', child: Text('Yuk beruvchi')),
                      DropdownMenuItem(value: 'customer', child: Text('Mijoz')),
                      DropdownMenuItem(
                          value: 'individual', child: Text('Jismoniy shaxs')),
                      DropdownMenuItem(
                          value: 'investor', child: Text('Investor')),
                    ],
                    onChanged: _onCounterpartyTypeChanged,
                  ),
                ],
                // Investor to'lovi ikki xil bo'ladi - qaysi biri ekani
                // hujjatning qayerga tushishini butunlay o'zgartiradi,
                // shuning uchun yashirin dropdown emas, ko'rinib turadigan
                // tanlov (mirrors the web app's "To'lov turi" select).
                if (_isInvestorPayment) ...[
                  const SizedBox(height: 12),
                  Align(
                    alignment: Alignment.centerLeft,
                    child: Text("To'lov turi",
                        style: TextStyle(
                            fontSize: 12.5,
                            fontWeight: FontWeight.w600,
                            color: Theme.of(context).colorScheme.onSurfaceVariant)),
                  ),
                  const SizedBox(height: 6),
                  SegmentedButton<String>(
                    segments: const [
                      ButtonSegment(value: 'foyda', label: Text('Foyda')),
                      ButtonSegment(value: 'kapital', label: Text('Kapital')),
                    ],
                    selected: {_investorPaymentType},
                    onSelectionChanged: (value) {
                      setState(() => _investorPaymentType = value.first);
                      _refreshBalanceHint();
                    },
                  ),
                  const SizedBox(height: 6),
                  Text(
                    _isCapitalPayment
                        ? "Investitsiyani qaytarish - qarzga tegmaydi, kapital qoldig'i kamayadi."
                        : 'Foyda ulushi bo‘yicha hisob-kitob - qarz balansiga ta’sir qiladi.',
                    style: TextStyle(
                        fontSize: 12,
                        color: Theme.of(context).colorScheme.onSurfaceVariant),
                  ),
                ],
                const SizedBox(height: 12),
                DropdownButtonFormField<int>(
                  initialValue: _counterpartyId,
                  isExpanded: true,
                  decoration: const InputDecoration(
                      labelText: 'Kontragent',
                      prefixIcon: Icon(Icons.person_outline_rounded)),
                  items: [
                    ...passiveOptions(_counterpartyOptions, _counterpartyId)
                        .map((c) =>
                            DropdownMenuItem(value: c.id, child: Text(c.name))),
                    if (_counterpartyType != null)
                      const DropdownMenuItem(
                          value: inlineCreateSentinel,
                          child: Text("+ Yangi qo'shish")),
                  ],
                  onChanged: _counterpartyType == null
                      ? null
                      : (value) {
                          if (value == inlineCreateSentinel) {
                            _createCounterpartyInline();
                            return;
                          }
                          setState(() => _counterpartyId = value);
                          _refreshBalanceHint();
                        },
                  validator: (value) =>
                      (_counterpartyType != null && value == null)
                          ? 'Kontragent tanlanishi shart.'
                          : null,
                ),
                if (_counterpartyType != null) ...[
                  const SizedBox(height: 12),
                  DropdownButtonFormField<int>(
                    initialValue: _currencyId,
                    isExpanded: true,
                    decoration: const InputDecoration(
                        labelText: 'Valyuta',
                        prefixIcon: Icon(Icons.attach_money_rounded)),
                    items: _currencies
                        .map((c) =>
                            DropdownMenuItem(value: c.id, child: Text(c.name)))
                        .toList(),
                    onChanged: (value) {
                      setState(() => _currencyId = value);
                      _refreshAutoRate();
                      _refreshAutoDebtAmount();
                      _refreshBalanceHint();
                    },
                    validator: (value) =>
                        (_counterpartyType != null && value == null)
                            ? 'Valyuta tanlanishi shart.'
                            : null,
                  ),
                  const SizedBox(height: 12),
                  TextFormField(
                    controller: _debtAmountController,
                    focusNode: _debtAmountFocusNode,
                    decoration: const InputDecoration(
                        labelText: 'Summa',
                        helperText:
                            "Kontragent bilan hisob-kitobga ta'sir qiladi",
                        prefixIcon: Icon(Icons.request_quote_outlined)),
                    keyboardType:
                        const TextInputType.numberWithOptions(decimal: true),
                    onFieldSubmitted: (_) => _handleDebtAmountBlur(),
                    validator: (value) {
                      if (_counterpartyType == null) return null;
                      final amount = _parseNum(value ?? '');
                      return (amount == null || amount <= 0)
                          ? 'Summa (qarz bo‘yicha) noto‘g‘ri kiritildi.'
                          : null;
                    },
                  ),
                  if (_balanceHint != null) ...[
                    const SizedBox(height: 8),
                    Text(_balanceHint!,
                        style: TextStyle(
                            color: Theme.of(context).colorScheme.primary,
                            fontWeight: FontWeight.w600,
                            fontSize: 12.5)),
                  ],
                ],
              ],
              if (widget.expenseMode) ...[
                const SizedBox(height: 12),
                DropdownButtonFormField<int>(
                  initialValue: _expenseTypeId,
                  isExpanded: true,
                  decoration: const InputDecoration(
                      labelText: 'Xarajat turi',
                      prefixIcon: Icon(Icons.receipt_long_rounded)),
                  items: [
                    ..._expenseTypeOptions.map((e) =>
                        DropdownMenuItem(value: e.id, child: Text(e.name))),
                    const DropdownMenuItem(
                        value: inlineCreateSentinel,
                        child: Text("+ Yangi qo'shish")),
                  ],
                  onChanged: (value) {
                    if (value == inlineCreateSentinel) {
                      _createExpenseTypeInline();
                      return;
                    }
                    setState(() {
                      _expenseTypeId = value;
                      _expenseNameId = null;
                    });
                  },
                  validator: (value) =>
                      value == null ? 'Xarajat turi tanlanishi shart.' : null,
                ),
                const SizedBox(height: 12),
                DropdownButtonFormField<int>(
                  initialValue: _expenseNameId,
                  isExpanded: true,
                  decoration: const InputDecoration(
                      labelText: 'Xarajat nomi',
                      prefixIcon: Icon(Icons.label_outline_rounded)),
                  items: [
                    ...passiveOptions(_filteredExpenseNames, _expenseNameId)
                        .map((e) =>
                            DropdownMenuItem(value: e.id, child: Text(e.name))),
                    const DropdownMenuItem(
                        value: inlineCreateSentinel,
                        child: Text("+ Yangi qo'shish")),
                  ],
                  onChanged: (value) {
                    if (value == inlineCreateSentinel) {
                      _createExpenseNameInline();
                      return;
                    }
                    setState(() => _expenseNameId = value);
                  },
                  validator: (value) =>
                      value == null ? 'Xarajat nomi tanlanishi shart.' : null,
                ),
              ],
              const SizedBox(height: 12),
              TextFormField(
                controller: _amountController,
                decoration: InputDecoration(
                    labelText: _hasCounterparty ? "To'lov summa" : 'Summa',
                    prefixIcon: const Icon(Icons.payments_outlined)),
                keyboardType:
                    const TextInputType.numberWithOptions(decimal: true),
                onChanged: (_) => _refreshAutoDebtAmount(),
                validator: (value) {
                  final amount = _parseNum(value ?? '');
                  return (amount == null || amount <= 0)
                      ? 'Summa noto‘g‘ri kiritildi.'
                      : null;
                },
              ),
              if (_hasCounterparty &&
                  _counterpartyType != null &&
                  _showRate) ...[
                const SizedBox(height: 12),
                TextFormField(
                  controller: _rateController,
                  decoration: InputDecoration(
                      labelText: _rateLabel,
                      prefixIcon: const Icon(Icons.currency_exchange_rounded)),
                  keyboardType:
                      const TextInputType.numberWithOptions(decimal: true),
                  onChanged: (_) => _refreshAutoDebtAmount(),
                ),
              ],
              const SizedBox(height: 12),
              TextFormField(
                controller: _noteController,
                decoration: const InputDecoration(
                    labelText: 'Izoh', prefixIcon: Icon(Icons.notes_rounded)),
              ),
              if (_error != null) ...[
                const SizedBox(height: 12),
                Text(_error!,
                    style: const TextStyle(
                        color: Colors.red, fontWeight: FontWeight.w600)),
              ],
              const SizedBox(height: 20),
              FilledButton(
                onPressed: _saving ? null : _save,
                style: FilledButton.styleFrom(
                    padding: const EdgeInsets.symmetric(vertical: 16)),
                child: _saving
                    ? const SizedBox(
                        width: 20,
                        height: 20,
                        child: CircularProgressIndicator(strokeWidth: 2))
                    : const Text('Saqlash'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
