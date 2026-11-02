import 'package:shared_preferences/shared_preferences.dart';

// Backend server address.
//
// This is only the fallback used the first time the app runs - after that,
// the address the user enters on the login screen (persisted via
// [ServerConfig]) takes over.
//
// Local development:
//   - Android emulator  -> http://10.0.2.2:3000 (emulator's alias for the host)
//   - iOS simulator     -> http://localhost:3000
//   - Physical phone    -> the host machine's LAN IP (e.g. http://192.168.1.23:3000),
//                          on the same Wi-Fi network
//
// PRODUCTION: must be https://. Over plain http:// the login and password are
// sent across the network in the clear and anyone on the path (Wi-Fi, ISP) can
// read them or steal the session cookie.
//
// Oracle Cloud VM'dagi jonli server Caddy orqali HTTPS'da ishlaydi
// (deploy/HTTPS-SETUP.md). Ilova to'g'ridan-to'g'ri shu manzilga ulanadi -
// eski `http://79.72.92.57:3000` manzili ENDI ISHLAMAYDI, chunki 3000-port
// tashqaridan yopilgan (server faqat 127.0.0.1'da tinglaydi, tashqariga
// faqat 80/443 ochiq).
const String _defaultApiBaseUrl = 'https://kassapro.duckdns.org';

const String _prefsKey = 'server_base_url';

/// Persists the user-editable server address across app restarts.
class ServerConfig {
  ServerConfig._();

  static String _current = _defaultApiBaseUrl;

  static String get current => _current;

  static Future<void> load() async {
    final prefs = await SharedPreferences.getInstance();
    _current = prefs.getString(_prefsKey) ?? _defaultApiBaseUrl;
  }

  static Future<void> update(String url) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_prefsKey, url);
    _current = url;
  }
}

const String _lastLoginPrefsKey = 'last_login';

/// Remembers the last login the user typed in successfully, so the login
/// field is pre-filled on the next app launch instead of starting empty
/// every time.
class LastLoginConfig {
  LastLoginConfig._();

  static String? _current;

  static String? get current => _current;

  static Future<void> load() async {
    final prefs = await SharedPreferences.getInstance();
    _current = prefs.getString(_lastLoginPrefsKey);
  }

  static Future<void> update(String login) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_lastLoginPrefsKey, login);
    _current = login;
  }
}
