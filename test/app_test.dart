import 'package:flutter/services.dart';
import 'package:companion/main.dart';
import 'package:companion/models/line_game.dart';
import 'package:companion/models/catalog.dart';
import 'package:companion/services/store.dart';
import 'package:companion/screens/arena.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:provider/provider.dart';
import 'package:chess/chess.dart' as ch;

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUpAll(() async {
    for (final name in ['Inter', 'Jakarta', 'Pieces']) {
      await (FontLoader(
        name,
      )..addFont(rootBundle.load('assets/$name.ttf'))).load();
    }
  });
  setUp(() => SharedPreferences.setMockInitialValues({}));
  test('Curriculum, links, offline saves and shared labs', () async {
    final s = await Store.open();
    expect(s.data.terms.map((t) => t.courses.length), [
      8,
      10,
      9,
      12,
      9,
      11,
      12,
      10,
    ]);
    expect(s.data.apps.length, 14);
    expect(s.data.courses.where((c) => c.notes.isNotEmpty).length, 18);
    expect(s.data.courses.every((c) => c.videos.isEmpty), isTrue);
    final r = s.data.courses.first.notes.first;
    await s.toggle(r);
    await s.update(s.prefs.setString('recent', r.uri.toString()));
    final next = await Store.open();
    expect(next.marked(r), isTrue);
    expect(next.recent?.uri, r.uri);
    expect(
      () => Resource({'title': 'Bad', 'url': 'file:///bad'}),
      throwsFormatException,
    );
  });
  test(
    'Connect four gravity, vertical, horizontal, diagonal and full column',
    () {
      for (final seq in [
        [0, 1, 0, 1, 0, 1, 0],
        [0, 0, 1, 1, 2, 2, 3],
        [0, 1, 1, 2, 4, 2, 2, 3, 4, 3, 5, 3, 3],
      ]) {
        final g = LineGame(true);
        for (final i in seq) {
          expect(g.play(i), true);
        }
        expect(g.result, 1);
        expect(g.play(6), false);
      }
      final full = LineGame(true);
      for (int i = 0; i < 6; i++) {
        full.play(2);
      }
      expect(full.play(2), false);
    },
  );
  test('Tic-tac-toe draw, illegal play and win', () {
    final g = LineGame(false);
    for (final i in [0, 1, 2, 4, 3, 5, 7, 6, 8]) {
      g.play(i);
    }
    expect(g.result, 0);
    final h = LineGame(false);
    h.play(0);
    expect(h.play(0), false);
    for (final i in [1, 4, 2, 8]) {
      h.play(i);
    }
    expect(h.result, 1);
  });
  test('Chess enforces turns and checkmate', () {
    final g = ch.Chess();
    expect(g.move('e5'), false);
    for (final m in ['f3', 'e5', 'g4', 'Qh4#']) {
      expect(g.move(m), true);
    }
    expect(g.in_checkmate, true);
  });
  testWidgets('Home, lessons, video empty state and saved ID', (t) async {
    t.view.physicalSize = const Size(360, 780);
    t.view.devicePixelRatio = 1;
    addTearDown(t.view.resetPhysicalSize);
    addTearDown(t.view.resetDevicePixelRatio);
    final s = (await t.runAsync(Store.open))!;
    await t.pumpWidget(
      ChangeNotifierProvider.value(value: s, child: const StudentApp()),
    );
    await t.pumpAndSettle();
    Future<void> tap(String label) async {
      await t.ensureVisible(find.text(label).last);
      await t.pumpAndSettle();
      await t.tap(find.text(label).last);
      await t.pumpAndSettle();
    }

    await tap('Lessons');
    await tap('1st Semester');
    await tap('CSE-1121');
    await tap('Notes');
    await t.tap(find.byTooltip('Bookmark').first);
    await t.pumpAndSettle();
    expect(s.saved.length, 1);
    await tap('YouTube');
    expect(find.text('Lectures coming soon'), findsOneWidget);
    for (int i = 0; i < 2; i++) {
      await t.pageBack();
      await t.pumpAndSettle();
    }
    await tap('Apps');
    await tap('Arena');
    await t.enterText(find.byType(TextFormField), 'Player');
    await tap('Save');
    await tap('Home');
    await tap('Bookmarks');
    expect(find.textContaining('Class materials'), findsOneWidget);
    await t.pageBack();
    await t.pumpAndSettle();
    await t.drag(find.byType(ListView).first, const Offset(0, 750));
    await t.pumpAndSettle();
    await t.tap(find.byTooltip('Settings'));
    await t.pumpAndSettle();
    await tap('Dark mode');
    expect(s.dark, true);
    await t.pageBack();
    await t.pumpAndSettle();
    await tap('Search courses, notes, apps…');
    await t.enterText(find.byType(TextField), 'CSE 1121');
    await t.pumpAndSettle();
    expect(find.text('CSE-1121'), findsOneWidget);
    await t.pageBack();
    await t.pumpAndSettle();
    await tap('Arena');
    expect(find.byType(TextFormField), findsNothing);
    await tap('Chess');
    expect(find.text('Player • White'), findsOneWidget);
  });
  for (int i = 0; i < 3; i++) {
    testWidgets('Small screen game $i', (t) async {
      t.view.physicalSize = const Size(320, 560);
      t.view.devicePixelRatio = 1;
      addTearDown(t.view.resetPhysicalSize);
      addTearDown(t.view.resetDevicePixelRatio);
      await t.pumpWidget(MaterialApp(home: MatchPage(i, 'Student')));
      await t.pumpAndSettle();
      expect(t.takeException(), isNull);
    });
  }
}
