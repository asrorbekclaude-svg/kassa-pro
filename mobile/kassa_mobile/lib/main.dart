import 'package:flutter/material.dart';

import 'api_client.dart';
import 'app_settings.dart';
import 'models/models.dart';
import 'screens/home_shell.dart';
import 'screens/login_screen.dart';
import 'theme.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await AppSettings.load();
  runApp(const KassaMobileApp());
}

class KassaMobileApp extends StatelessWidget {
  const KassaMobileApp({super.key});

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<ThemeMode>(
      valueListenable: AppSettings.themeMode,
      builder: (context, themeMode, _) => MaterialApp(
        title: 'Kassa Pro',
        debugShowCheckedModeBanner: false,
        navigatorKey: ApiClient.alice.getNavigatorKey(),
        theme: buildAppTheme(),
        darkTheme: buildAppTheme(dark: true),
        themeMode: themeMode,
        // "Katta shrift" - scales on top of the phone's own font size.
        builder: (context, child) => ValueListenableBuilder<bool>(
          valueListenable: AppSettings.largeText,
          builder: (context, large, _) {
            if (!large) return child!;
            final base = MediaQuery.textScalerOf(context).scale(1);
            return MediaQuery(
              data: MediaQuery.of(context).copyWith(
                textScaler: TextScaler.linear(
                    base * AppSettings.largeTextScale),
              ),
              child: child!,
            );
          },
        ),
        home: const _SessionGate(),
      ),
    );
  }
}

/// Checks for an existing (persisted) session on launch, same as the web
/// app's initializeApp() - if the session cookie is still valid, skip
/// straight to the home shell instead of showing the login screen.
class _SessionGate extends StatefulWidget {
  const _SessionGate();

  @override
  State<_SessionGate> createState() => _SessionGateState();
}

class _SessionGateState extends State<_SessionGate> {
  late Future<UserAccount?> _future;

  @override
  void initState() {
    super.initState();
    _future = ApiClient.instance.checkSession();
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<UserAccount?>(
      future: _future,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Scaffold(
              body: Center(child: CircularProgressIndicator()));
        }
        final account = snapshot.data;
        if (account != null) {
          return HomeShell(account: account);
        }
        return const LoginScreen();
      },
    );
  }
}
