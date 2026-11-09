import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Per-device display preferences (Sozlamalar > Ko'rinish): light/dark/system
/// theme and the larger text size. Kept as ValueNotifiers so MaterialApp
/// rebuilds the moment the user flips one - no restart needed.
class AppSettings {
  AppSettings._();

  static const _themeKey = 'app_theme_mode';
  static const _largeTextKey = 'app_large_text';

  static final themeMode = ValueNotifier<ThemeMode>(ThemeMode.system);

  /// Bigger text and touch targets - on by default (user request: "katta
  /// shrift/tugmalar").
  static final largeText = ValueNotifier<bool>(true);

  /// Extra text scale applied on top of the phone's own font size setting.
  static const largeTextScale = 1.1;

  static Future<void> load() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      switch (prefs.getString(_themeKey)) {
        case 'light':
          themeMode.value = ThemeMode.light;
          break;
        case 'dark':
          themeMode.value = ThemeMode.dark;
          break;
        default:
          themeMode.value = ThemeMode.system;
      }
      largeText.value = prefs.getBool(_largeTextKey) ?? true;
    } catch (_) {
      // Preferences unavailable (e.g. tests) - keep the defaults.
    }
  }

  static Future<void> setThemeMode(ThemeMode mode) async {
    themeMode.value = mode;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(
        _themeKey,
        switch (mode) {
          ThemeMode.light => 'light',
          ThemeMode.dark => 'dark',
          ThemeMode.system => 'system',
        });
  }

  static Future<void> setLargeText(bool value) async {
    largeText.value = value;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool(_largeTextKey, value);
  }
}
