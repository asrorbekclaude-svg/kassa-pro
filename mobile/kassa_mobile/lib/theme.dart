import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'widgets/effects.dart';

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

  /// Deep brand color (drawer avatar text and similar small accents).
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

  /// Glass + gradient backdrop (see widgets/effects.dart AppBackdrop): a soft
  /// base gradient plus three large faded color blobs.
  static const backdropLight = <Color>[Color(0xFFEFFAF6), Color(0xFFE6F4F8)];
  static const backdropDark = <Color>[Color(0xFF071417), Color(0xFF0B1B24)];
  static const blobsLight = <Color>[
    Color(0x5534D399), // emerald
    Color(0x4438BDF8), // sky
    Color(0x3399F6E4), // teal
  ];
  static const blobsDark = <Color>[
    Color(0x550D9488),
    Color(0x332563EB),
    Color(0x3310B981),
  ];

  /// Frosted glass surface fill/border.
  static const glassFillLight = Color(0xC7FFFFFF);
  static const glassFillDark = Color(0x99132529);
  static const glassBorderLight = Color(0xCCFFFFFF);
  static const glassBorderDark = Color(0x1FFFFFFF);
}

ThemeData buildAppTheme({bool dark = false}) {
  final colorScheme = ColorScheme.fromSeed(
    seedColor: AppColors.seed,
    brightness: dark ? Brightness.dark : Brightness.light,
  );

  return ThemeData(
    useMaterial3: true,
    colorScheme: colorScheme,
    // Transparent: every route paints AppBackdrop itself inside its page
    // transition (GlassPageTransitionsBuilder), so scaffolds just sit on it.
    scaffoldBackgroundColor: Colors.transparent,
    pageTransitionsTheme: const PageTransitionsTheme(builders: {
      TargetPlatform.android: GlassPageTransitionsBuilder(),
      TargetPlatform.iOS: GlassPageTransitionsBuilder(),
      TargetPlatform.windows: GlassPageTransitionsBuilder(),
      TargetPlatform.linux: GlassPageTransitionsBuilder(),
      TargetPlatform.macOS: GlassPageTransitionsBuilder(),
      TargetPlatform.fuchsia: GlassPageTransitionsBuilder(),
    }),
    // The bar is transparent over the gradient backdrop (glass style), so
    // its text/icons follow the scheme's onSurface instead of fixed white.
    appBarTheme: AppBarThemeData(
      backgroundColor: Colors.transparent,
      surfaceTintColor: Colors.transparent,
      foregroundColor: colorScheme.onSurface,
      elevation: 0,
      scrolledUnderElevation: 0,
      centerTitle: false,
      systemOverlayStyle:
          (dark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark)
              .copyWith(statusBarColor: Colors.transparent),
      titleTextStyle: TextStyle(
        color: colorScheme.onSurface,
        fontSize: 22,
        fontWeight: FontWeight.w800,
        letterSpacing: -0.3,
      ),
    ),
    cardTheme: CardThemeData(
      elevation: 0,
      margin: EdgeInsets.zero,
      color: dark ? AppColors.glassFillDark : AppColors.glassFillLight,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(
        borderRadius: const BorderRadius.all(Radius.circular(20)),
        side: BorderSide(
            color:
                dark ? AppColors.glassBorderDark : AppColors.glassBorderLight),
      ),
    ),
    bottomSheetTheme: const BottomSheetThemeData(
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(top: Radius.circular(28))),
    ),
    dialogTheme: const DialogThemeData(
      shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.all(Radius.circular(26))),
    ),
    snackBarTheme: SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
    ),
    drawerTheme: const DrawerThemeData(
      shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.horizontal(right: Radius.circular(28))),
    ),
    inputDecorationTheme: InputDecorationThemeData(
      filled: true,
      fillColor: colorScheme.surfaceContainerHighest.withValues(alpha: 0.4),
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 17),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(16),
        borderSide: BorderSide.none,
      ),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        // Big thumb-friendly buttons ("katta tugmalar").
        minimumSize: const Size(64, 52),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
        padding: const EdgeInsets.symmetric(vertical: 16, horizontal: 22),
        textStyle: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        minimumSize: const Size(48, 46),
        textStyle: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15),
      ),
    ),
    listTileTheme: const ListTileThemeData(
      minVerticalPadding: 12,
      contentPadding: EdgeInsets.symmetric(horizontal: 16, vertical: 2),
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
