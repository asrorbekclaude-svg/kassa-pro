import 'package:flutter/material.dart';

import '../api_client.dart';
import '../config.dart';
import '../models/models.dart';
import '../widgets/auth_widgets.dart';
import 'home_shell.dart';
import 'register_screen.dart';

class LoginScreen extends StatefulWidget {
  /// Multi account: mavjud sessiyaga yana bitta akkaunt qo'shish rejimi -
  /// orqaga qaytish mumkin, ro'yxatdan o'tish havolasi yashiriladi.
  final bool addAccount;
  const LoginScreen({super.key, this.addAccount = false});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _formKey = GlobalKey<FormState>();
  final _loginController = TextEditingController();
  final _passwordController = TextEditingController();
  bool _obscurePassword = true;
  bool _submitting = false;
  String? _errorText;
  // Serverda ochiq ro'yxatdan o'tish yoqilganda ko'rinadi. Ilovani istalgan
  // serverga qaratish mumkin bo'lgani uchun bu qurish vaqtidagi doimiy
  // qiymat emas - har safar serverdan so'raladi.
  bool _registrationEnabled = false;

  @override
  void initState() {
    super.initState();
    if (!widget.addAccount) _prefillLastLogin();
    _loadRegistrationEnabled();
  }

  Future<void> _loadRegistrationEnabled() async {
    final enabled = await ApiClient.instance.isRegistrationEnabled();
    if (!mounted) return;
    setState(() => _registrationEnabled = enabled);
  }

  Future<void> _prefillLastLogin() async {
    await LastLoginConfig.load();
    final lastLogin = LastLoginConfig.current;
    if (lastLogin == null || !mounted) return;
    _loginController.text = lastLogin;
  }

  @override
  void dispose() {
    _loginController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  /// Kiritilgan matnni to'liq manzilga aylantiradi: sxema yozilmagan bo'lsa
  /// https:// qo'shiladi (jonli server HTTPS'da), oxiridagi "/" olib
  /// tashlanadi. Mahalliy ishlab chiqish uchun http:// ni qo'lda yozish
  /// mumkin (masalan `http://localhost:3000`).
  static String? _normalizeServerUrl(String raw) {
    var text = raw.trim();
    if (text.isEmpty) return null;
    if (!text.contains('://')) text = 'https://$text';
    while (text.endsWith('/')) {
      text = text.substring(0, text.length - 1);
    }
    final uri = Uri.tryParse(text);
    if (uri == null || uri.host.isEmpty) return null;
    if (uri.scheme != 'http' && uri.scheme != 'https') return null;
    return text;
  }

  Future<void> _editServerUrl() async {
    // Avval "IP" + "Port" alohida maydon edi va manzil doim
    // `http://IP:port` ko'rinishida yig'ilardi - jonli server HTTPS'ga
    // (kassapro.duckdns.org, portsiz) o'tgach bu manzilni umuman kiritib
    // bo'lmay qoldi. Shuning uchun bitta to'liq URL maydoni.
    final urlController =
        TextEditingController(text: ApiClient.instance.serverUrl);
    final dialogFormKey = GlobalKey<FormState>();

    final result = await showDialog<String>(
      context: context,
      builder: (context) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: const Text('Server manzili'),
        content: Form(
          key: dialogFormKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextFormField(
                controller: urlController,
                autofocus: true,
                keyboardType: TextInputType.url,
                autocorrect: false,
                decoration: const InputDecoration(
                  labelText: 'Manzil',
                  hintText: 'https://kassapro.duckdns.org',
                ),
                validator: (value) => _normalizeServerUrl(value ?? '') == null
                    ? "Manzil noto'g'ri kiritildi."
                    : null,
              ),
              const SizedBox(height: 10),
              const Text(
                "Sxema yozilmasa https:// qo'shiladi. Mahalliy server uchun "
                "to'liq yozing: http://localhost:3000",
                style: TextStyle(fontSize: 11.5),
              ),
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Bekor qilish'),
          ),
          FilledButton(
            onPressed: () {
              if (!dialogFormKey.currentState!.validate()) return;
              Navigator.pop(context, _normalizeServerUrl(urlController.text));
            },
            child: const Text('Saqlash'),
          ),
        ],
      ),
    );
    if (result == null || !mounted) return;
    await ApiClient.instance.setServerUrl(result);
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text('Server manzili saqlandi: $result')),
    );
    // Yangi server ro'yxatdan o'tishga ruxsat beradimi - qaytadan so'raymiz.
    _loadRegistrationEnabled();
  }

  Future<void> _openRegister() async {
    final account = await Navigator.of(context).push<UserAccount>(
      MaterialPageRoute(builder: (_) => const RegisterScreen()),
    );
    // Ro'yxatdan o'tish serverda sessiyani ham ochib beradi - qaytib
    // kelgan hisob bilan to'g'ridan-to'g'ri ilovaga kiramiz.
    if (account == null || !mounted) return;
    Navigator.of(context).pushReplacement(
      MaterialPageRoute(builder: (_) => HomeShell(account: account)),
    );
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;

    final login = _loginController.text.trim();
    final password = _passwordController.text.trim();

    setState(() {
      _submitting = true;
      _errorText = null;
    });

    try {
      final account = await ApiClient.instance
          .login(login, password, addAccount: widget.addAccount);
      await LastLoginConfig.update(login);
      if (!mounted) return;
      Navigator.of(context).pushAndRemoveUntil(
        MaterialPageRoute(
            builder: (_) =>
                HomeShell(key: ValueKey(account.id), account: account)),
        (route) => false,
      );
    } on ApiException catch (error) {
      setState(() => _errorText = error.message);
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.transparent,
      body: SafeArea(
        bottom: false,
        child: Stack(
          children: [
            Column(
              children: [
                AuthHeroHeader(
                  subtitle: 'Kassa va hisobotlarni boshqarish',
                  onServerTap: _editServerUrl,
                ),
                Expanded(
                  child: _LoginFormCard(
                    formKey: _formKey,
                    loginController: _loginController,
                    passwordController: _passwordController,
                    obscurePassword: _obscurePassword,
                    onToggleObscure: () =>
                        setState(() => _obscurePassword = !_obscurePassword),
                    submitting: _submitting,
                    errorText: _errorText,
                    onSubmit: _submit,
                    registrationEnabled:
                        _registrationEnabled && !widget.addAccount,
                    addAccount: widget.addAccount,
                    onRegisterTap: _openRegister,
                  ),
                ),
              ],
            ),
            // "Akkaunt qo'shish" rejimi: joriy akkauntga qaytish tugmasi.
            if (widget.addAccount)
              Positioned(
                top: 4,
                left: 4,
                child: IconButton(
                  tooltip: 'Bekor qilish',
                  icon: const Icon(Icons.close_rounded, color: Colors.white),
                  onPressed: () => Navigator.of(context).maybePop(),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

/// White sheet that overlaps the hero's bottom edge - the familiar
/// "peeking card" layout modern fintech apps use instead of a small
/// floating card centered over a full-screen gradient.
class _LoginFormCard extends StatelessWidget {
  final GlobalKey<FormState> formKey;
  final TextEditingController loginController;
  final TextEditingController passwordController;
  final bool obscurePassword;
  final VoidCallback onToggleObscure;
  final bool submitting;
  final String? errorText;
  final VoidCallback onSubmit;
  final bool registrationEnabled;
  final bool addAccount;
  final VoidCallback onRegisterTap;

  const _LoginFormCard({
    required this.formKey,
    required this.loginController,
    required this.passwordController,
    required this.obscurePassword,
    required this.onToggleObscure,
    required this.submitting,
    required this.errorText,
    required this.onSubmit,
    required this.registrationEnabled,
    this.addAccount = false,
    required this.onRegisterTap,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      decoration: BoxDecoration(
        color: Theme.of(context).colorScheme.surface,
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
                addAccount ? "Akkaunt qo'shish" : 'Xush kelibsiz!',
                style: TextStyle(
                    fontSize: 22,
                    fontWeight: FontWeight.bold,
                    color: Theme.of(context).colorScheme.onSurface),
              ),
              const SizedBox(height: 6),
              Text(
                addAccount
                    ? "Boshqa akkaunt login va parolini kiriting - keyin ular orasida parolsiz almashasiz."
                    : 'Davom etish uchun login va parolni kiriting.',
                style: TextStyle(
                    color: Theme.of(context).colorScheme.onSurfaceVariant),
              ),
              const SizedBox(height: 24),
              TextFormField(
                controller: loginController,
                decoration: const InputDecoration(
                  labelText: 'Login',
                  prefixIcon: Icon(Icons.person_outline_rounded),
                ),
                textInputAction: TextInputAction.next,
                validator: (value) => (value == null || value.trim().isEmpty)
                    ? 'Login kiritilishi shart.'
                    : null,
              ),
              const SizedBox(height: 14),
              TextFormField(
                controller: passwordController,
                obscureText: obscurePassword,
                decoration: InputDecoration(
                  labelText: 'Parol',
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
                validator: (value) => (value == null || value.trim().isEmpty)
                    ? 'Parol kiritilishi shart.'
                    : null,
              ),
              const SizedBox(height: 26),
              AuthGradientButton(
                  label: 'Kirish', loading: submitting, onPressed: onSubmit),
              if (errorText != null) ...[
                const SizedBox(height: 14),
                Text(
                  errorText!,
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                      color: Colors.red, fontWeight: FontWeight.w600),
                ),
              ],
              if (registrationEnabled) ...[
                const SizedBox(height: 18),
                Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Text(
                      'Hisobingiz yo‘qmi?',
                      style: TextStyle(
                          color:
                              Theme.of(context).colorScheme.onSurfaceVariant),
                    ),
                    TextButton(
                      onPressed: submitting ? null : onRegisterTap,
                      child: const Text('Ro‘yxatdan o‘tish'),
                    ),
                  ],
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
