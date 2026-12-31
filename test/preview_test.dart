import 'dart:io';
import 'dart:ui' as ui;
import 'package:companion/main.dart';
import 'package:companion/services/store.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:provider/provider.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUpAll(() async {
    for (final name in ['Inter', 'Jakarta', 'Pieces', 'MaterialIcons']) {
      await (FontLoader(name)..addFont(
            rootBundle.load(
              name == 'MaterialIcons'
                  ? 'fonts/MaterialIcons-Regular.otf'
                  : 'assets/$name.ttf',
            ),
          ))
          .load();
    }
  });
  testWidgets('Phone renders', (t) async {
    t.view.physicalSize = const Size(390, 844);
    t.view.devicePixelRatio = 1;
    addTearDown(t.view.resetPhysicalSize);
    addTearDown(t.view.resetDevicePixelRatio);
    SharedPreferences.setMockInitialValues({'player': 'Student'});
    final s = (await t.runAsync(Store.open))!;
    final key = GlobalKey();
    await t.pumpWidget(
      RepaintBoundary(
        key: key,
        child: ChangeNotifierProvider.value(
          value: s,
          child: const StudentApp(),
        ),
      ),
    );
    Future<void> snap(String name) async {
      await t.pumpAndSettle();
      await t.runAsync(() async {
        await Future<void>.delayed(const Duration(milliseconds: 200));
      });
      await t.pumpAndSettle();
      await t.runAsync(() async {
        final image =
            await (key.currentContext!.findRenderObject()
                    as RenderRepaintBoundary)
                .toImage(pixelRatio: 2);
        final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
        await Directory('build/previews').create(recursive: true);
        await File(
          'build/previews/$name.png',
        ).writeAsBytes(bytes!.buffer.asUint8List());
        image.dispose();
      });
    }

    await t.runAsync(() async {
      await precacheImage(
        const AssetImage('assets/crest.png'),
        t.element(find.byType(NavigationBar)),
      );
    });
    await snap('home');
    for (final tab in ['Lessons', 'Apps', 'Arena', 'Chess']) {
      await t.tap(find.text(tab).last);
      await snap(tab);
    }
    await t.pageBack();
    await t.pumpAndSettle();
    await t.tap(find.text('Home'));
    await s.update(s.prefs.setBool('dark', true));
    await snap('night');
  });
}
