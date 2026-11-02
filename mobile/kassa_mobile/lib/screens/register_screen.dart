import 'package:flutter/material.dart';

import '../api_client.dart';
import '../config.dart';
import '../models/models.dart';
import '../theme.dart';
import '../widgets/auth_widgets.dart';

/// Yangi mijoz o'z kompaniyasini ochadi va uning birinchi Admini bo'ladi
/// (web ilovadagi kirish oynasining "Ro'yxatdan o'tish" rejimi bilan bir xil).
/// Server hisobni yaratgan zahoti sessiyani ham ochib beradi, shuning uchun
/// bu ekran muvaffaqiyatda [UserAccount] qaytaradi va chaqiruvchi
/// (LoginScreen) to'g'ridan-to'g'ri HomeShell'ga o'tkazadi - qayta kirish
/// so'ralmaydi.
class RegisterScreen extends StatefulWidget {
  const RegisterScreen({super.key});

  @override
  State<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends State<RegisterScreen> {
  final _formKey = GlobalKey<FormState>();
  final _companyController = TextEditingController();
  final _nameController = TextEditingController();
  final _loginController = TextEditingController();
  final _passwordController = TextEditingController();
  bool _obscurePassword = true;
  bool _submitting = false;
  String? _errorText;

  /// Kompaniya qaysi valyutada ish yuritishi - server buni MAJBURIY talab
  /// qiladi. Ro'yxat autentifikatsiyasiz `/api/session` javobidan keladi.
  List<NamedItem> _currencies = [];
  int? _baseCurrencyId;

  @override
  void initState() {
    super.initState();
    _loadCurrencies();
  }

  Future<void> _loadCurrencies() async {
    final currencies = await ApiClient.instance.getRegistrationCurrencies();
    if (!mounted) return;
    setState(() {
      _currencies = currencies;
      // Ro'yxatda bittagina valyuta bo'lsa tanlab o'tirishning hojati yo'q.
      if (currencies.length == 1) _baseCurrencyId = currencies.first.id;
    });
  }

  @override
  void dispose() {
    _companyController.dispose();
    _nameController.dispose();
    _loginController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    final baseCurrencyId = _baseCurrencyId;
    if (baseCurrencyId == null) {
      setState(() => _errorText = 'Kompaniya valyutasi tanlanishi shart.');
      return;
    }

    final login = _loginController.text.trim();
    // Parol ham trim qilinadi - kirish ekrani ham shunday qiladi, aks holda
    // oxirida bo'sh joy bilan ro'yxatdan o'tgan odam keyin kira olmay qolardi.
    final password = _passwordController.text.trim();

    setState(() {
      _submitting = true;
      _errorText = null;
    });

    try {
      final account = await ApiClient.instance.register(
        companyName: _companyController.text.trim(),
        displayName: _nameController.text.trim(),
        login: login,
        password: password,
        baseCurrencyId: baseCurrencyId,
      );
      await LastLoginConfig.update(login);
      if (!mounted) return;
      Navigator.of(context).pop(account);
    } on ApiException catch (error) {
      setState(() => _errorText = error.message);
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.scaffoldBackground,
      body: SafeArea(
        bottom: false,
        child: Column(
          children: [
            AuthHeroHeader(
              subtitle: 'Kompaniyangizni oching va ishni boshlang',
              onBack: _submitting ? null : () => Navigator.of(context).pop(),
            ),
            Expanded(
              child: _RegisterFormCard(
                formKey: _formKey,
                companyController: _companyController,
                nameController: _nameController,
                loginController: _loginController,
                passwordController: _passwordController,
                currencies: _currencies,
                baseCurrencyId: _baseCurrencyId,
                onCurrencyChanged: (value) =>
                    setState(() => _baseCurrencyId = value),
                obscurePassword: _obscurePassword,
                onToggleObscure: () =>
                    setState(() => _obscurePassword = !_obscurePassword),
                submitting: _submitting,
                errorText: _errorText,
                onSubmit: _submit,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _RegisterFormCard extends StatelessWidget {
  final GlobalKey<FormState> formKey;
  final TextEditingController companyController;
  final TextEditingController nameController;
  final TextEditingController loginController;
  final TextEditingController passwordController;
  final List<NamedItem> currencies;
  final int? baseCurrencyId;
  final ValueChanged<int?> onCurrencyChanged;
  final bool obscurePassword;
  final VoidCallback onToggleObscure;
  final bool submitting;
  final String? errorText;
  final VoidCallback onSubmit;

  const _RegisterFormCard({
    required this.formKey,
    required this.companyController,
    required this.nameController,
    required this.loginController,
    required this.passwordController,
    required this.currencies,
    required this.baseCurrencyId,
    required this.onCurrencyChanged,
    required this.obscurePassword,
    required this.onToggleObscure,
    required this.submitting,
    required this.errorText,
    required this.onSubmit,
  });

  // Server tomondagi tekshiruvlarning (validateLogin / validatePassword)
  // aynan o'zi - odam so'rov yuborishdan oldin xatoni ko'rsin. Yakuniy
  // qaror baribir serverniki.
  static String? _validateLogin(String? value) {
    final login = (value ?? '').trim();
    if (login.isEmpty) return 'Login kiritilishi shart.';
    if (login.length < 3 || login.length > 50) {
      return 'Login 3 tadan 50 tagacha belgidan iborat bo‘lishi kerak.';
    }
    if (!RegExp(r'^[a-zA-Z0-9._-]+$').hasMatch(login)) {
      return 'Faqat lotin harflari, raqamlar va . _ - belgilari.';
    }
    return null;
  }

  static String? _validatePassword(String? value) {
    final password = (value ?? '').trim();
    if (password.isEmpty) return 'Parol kiritilishi shart.';
    if (password.length < 4) {
      return 'Parol kamida 4 belgidan iborat bo‘lishi kerak.';
    }
    return null;
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Container(
      width: double.infinity,
      decoration: BoxDecoration(
        color: theme.colorScheme.surface,
        borderRadius: const BorderRadius.only(
          topLeft: Radius.circular(32),
          topRight: Radius.circular(32),
        ),
        boxShadow: [
          BoxShadow(
              color: Colors.black.withValues(alpha: 0.06),
              blurRadius: 24,
              offset: const Offset(0, -4)),
        ],
      ),
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(28, 32, 28, 28),
        child: Form(
          key: formKey,
          autovalidateMode: AutovalidateMode.onUserInteraction,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                'Yangi kompaniya',
                style: TextStyle(
                    fontSize: 22,
                    fontWeight: FontWeight.bold,
                    color: theme.colorScheme.onSurface),
              ),
              const SizedBox(height: 6),
              Text(
                'Siz ochgan kompaniyaning birinchi Admini bo‘lasiz - '
                'xodimlarni keyin Sozlamalar bo‘limidan qo‘shasiz.',
                style: TextStyle(color: theme.colorScheme.onSurfaceVariant),
              ),
              const SizedBox(height: 24),
              TextFormField(
                controller: companyController,
                decoration: const InputDecoration(
                  labelText: 'Kompaniya nomi',
                  prefixIcon: Icon(Icons.business_rounded),
                ),
                textInputAction: TextInputAction.next,
                validator: (value) => (value == null || value.trim().isEmpty)
                    ? 'Kompaniya nomi kiritilishi shart.'
                    : null,
              ),
              const SizedBox(height: 14),
              TextFormField(
                controller: nameController,
                decoration: const InputDecoration(
                  labelText: 'Ismingiz',
                  prefixIcon: Icon(Icons.badge_outlined),
                ),
                textInputAction: TextInputAction.next,
                validator: (value) => (value == null || value.trim().isEmpty)
                    ? 'Ism kiritilishi shart.'
                    : null,
              ),
              const SizedBox(height: 14),
              // Kompaniya balansi va tannarxlari shu valyutada yuritiladi.
              // Keyinchalik Ma'lumotlar > Kompaniyalardan o'zgartirsa
              // bo'ladi, lekin boshidanoq tanlanmasa kurslar nimaga nisbatan
              // yuritilishi noma'lum bo'lib qolardi.
              DropdownButtonFormField<int>(
                initialValue: baseCurrencyId,
                isExpanded: true,
                decoration: const InputDecoration(
                  labelText: 'Kompaniya valyutasi',
                  helperText: 'Balans va tannarx hisobi shu valyutada yuriladi.',
                  prefixIcon: Icon(Icons.payments_outlined),
                ),
                items: currencies
                    .map((currency) => DropdownMenuItem(
                        value: currency.id, child: Text(currency.name)))
                    .toList(),
                onChanged: currencies.isEmpty ? null : onCurrencyChanged,
                validator: (value) =>
                    value == null ? 'Kompaniya valyutasi tanlanishi shart.' : null,
              ),
              const SizedBox(height: 14),
              TextFormField(
                controller: loginController,
                autocorrect: false,
                decoration: const InputDecoration(
                  labelText: 'Login',
                  prefixIcon: Icon(Icons.person_outline_rounded),
                ),
                textInputAction: TextInputAction.next,
                validator: _validateLogin,
              ),
              const SizedBox(height: 14),
              TextFormField(
                controller: passwordController,
                obscureText: obscurePassword,
                decoration: InputDecoration(
                  labelText: 'Parol',
                  helperText: 'Kamida 4 belgi.',
                  prefixIcon: const Icon(Icons.lock_outline_rounded),
                  suffixIcon: IconButton(
                    icon: Icon(obscurePassword
                        ? Icons.visibility_outlined
                        : Icons.visibility_off_outlined),
                    onPressed: onToggleObscure,
                  ),
                ),
                textInputAction: TextInputAction.done,
                onFieldSubmitted: (_) => onSubmit(),
                validator: _validatePassword,
              ),
              const SizedBox(height: 26),
              AuthGradientButton(
                label: 'Ro‘yxatdan o‘tish',
                loading: submitting,
                onPressed: onSubmit,
              ),
              if (errorText != null) ...[
                const SizedBox(height: 14),
                Text(
                  errorText!,
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                      color: Colors.red, fontWeight: FontWeight.w600),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
