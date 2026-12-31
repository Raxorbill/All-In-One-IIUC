import 'package:flutter/material.dart';

const pine = Color(0xff003716), emerald = Color(0xff10b981);
ThemeData theme(bool dark) {
  final surface = Color(dark ? 0xff16201b : 0xffffffff),
      ink = Color(dark ? 0xffeffbf4 : 0xff102018),
      primary = dark ? const Color(0xff59e5b1) : const Color(0xff0a5c36);
  final colors =
      ColorScheme.fromSeed(
        seedColor: pine,
        brightness: dark ? Brightness.dark : Brightness.light,
      ).copyWith(
        surface: surface,
        primary: primary,
        onSurface: ink,
        outlineVariant: Color(dark ? 0xff293f34 : 0xffdce8e1),
        primaryContainer: Color(dark ? 0xff174535 : 0xffdff6eb),
        onPrimaryContainer: primary,
      );
  return ThemeData(
    useMaterial3: true,
    colorScheme: colors,
    fontFamily: 'Inter',
    scaffoldBackgroundColor: Color(dark ? 0xff0e1411 : 0xfff6f9f7),
    appBarTheme: AppBarTheme(
      backgroundColor: Colors.transparent,
      scrolledUnderElevation: 0,
      titleTextStyle: TextStyle(
        fontFamily: 'Jakarta',
        fontSize: 20,
        fontWeight: FontWeight.w800,
        color: ink,
      ),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: surface,
      indicatorColor: colors.primaryContainer,
      height: 72,
      labelTextStyle: WidgetStatePropertyAll(
        TextStyle(fontWeight: FontWeight.w600, fontSize: 12, color: ink),
      ),
    ),
  );
}
