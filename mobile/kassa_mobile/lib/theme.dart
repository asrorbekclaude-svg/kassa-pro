import 'package:flutter/material.dart';

/// Brand colors and the shared design tokens used across every screen -
/// centralized here so the app reads as one colorful, consistent system
/// instead of each screen inlining its own greys/borders.
class AppColors {
  AppColors._();

  /// The brand emerald/teal (still used for the login logo mark).
  static const seed = Color(0xFF0D9488);

  /// Cycled through for dashboard stat cards and other "one accent per item"
  /// spots (e.g. Ma'lumotlar tab icons), so a list of items reads as lively
  /// rather than a wall of identical cards. The brand gradient leads the
  /// cycle so the first card of any list matches the app's own accent.
  static const cardGradients = <List<Color>>[
    [Color(0xFF0D9488), Color(0xFF10B981)], // teal -> emerald (brand)
    [Color(0xFF0EA5E9), Color(0xFF22D3EE)], // sky -> cyan
    [Color(0xFFF59E0B), Color(0xFFFBBF24)], // amber -> gold
    [Color(0xFFDB2777), Color(0xFFF472B6)], // pink -> rose
    [Color(0xFF4F46E5), Color(0xFF9333EA)], // indigo -> purple
  ];

  static List<Color> gradientAt(int index) =>
      cardGradients[index % cardGradients.length];

  /// Brand hero gradient - login screen, primary CTA button and the active
  /// tab pill in the bottom nav all pull from this so those three moments
  /// read as one deliberate accent rather than separate color choices.
  static const heroGradient = <Color>[Color(0xFF0F766E), Color(0xFF10B981)];

  /// Fixed app bar color - same in light and dark mode, so the top bar
  /// always reads as an intentional brand color instead of clashing with
  /// whichever scheme the rest of the screen is using.
  static const appBarColor = Color(0xFF115E59);

  /// Semantic colors for Kirim/Chiqim and "they owe us"/"we owe them" - every
  /// screen should reference these instead of inlining Colors.green/red.
  static const income = Color(0xFF059669);
  static const expense = Color(0xFFDC2626);

  /// Two-tone versions of [income]/[expense] for gradient icon badges in
  /// the Hujjatlar (Kirim/Chiqim, qarz) lists.
  static const incomeGradient = <Color>[Color(0xFF047857), Color(0xFF10B981)];
  static const expenseGradient = <Color>[Color(0xFFB91C1C), Color(0xFFF87171)];

  static const scaffoldBackground = Color(0xFFF3FBF8);
}

ThemeData buildAppTheme({bool dark = false}) {
  final colorScheme = ColorScheme.fromSeed(
    seedColor: AppColors.seed,
    brightness: dark ? Brightness.dark : Brightness.light,
  );

  return ThemeData(
    useMaterial3: true,
    colorScheme: colorScheme,
    scaffoldBackgroundColor: dark ? null : AppColors.scaffoldBackground,
    // A fixed dark brand color instead of colorScheme.primary, which swings
    // from a light teal in the light scheme to a near-white tone in the dark
    // scheme (Material's dark ColorScheme.primary is meant for text/icons on
    // dark surfaces, not as a fill) - that swing is what made the app bar
    // look mismatched against the rest of the screen in dark mode.
    appBarTheme: const AppBarThemeData(
      backgroundColor: AppColors.appBarColor,
      foregroundColor: Colors.white,
      elevation: 0,
      centerTitle: false,
      titleTextStyle: TextStyle(
        color: Colors.white,
        fontSize: 20,
        fontWeight: FontWeight.bold,
      ),
    ),
    cardTheme: const CardThemeData(
      elevation: 2,
      margin: EdgeInsets.zero,
      shadowColor: Color(0x1A000000),
      shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.all(Radius.circular(20))),
    ),
    inputDecorationTheme: InputDecorationThemeData(
      filled: true,
      fillColor: colorScheme.surfaceContainerHighest.withValues(alpha: 0.4),
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: BorderSide.none,
      ),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
        padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 20),
        textStyle: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
      ),
    ),
    chipTheme: ChipThemeData(
      shape: const StadiumBorder(),
      selectedColor: colorScheme.primaryContainer,
      labelStyle:
          TextStyle(color: colorScheme.onSurface, fontWeight: FontWeight.w600),
      side: BorderSide.none,
      backgroundColor:
          colorScheme.surfaceContainerHighest.withValues(alpha: 0.5),
    ),
  );
}
