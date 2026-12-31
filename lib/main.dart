import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';
import 'core/theme.dart';
import 'screens/arena.dart';
import 'screens/home.dart';
import 'screens/lessons.dart';
import 'services/store.dart';
import 'widgets/common.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  LicenseRegistry.addLicense(() async* {
    for (final f in ['Inter', 'PlusJakartaSans', 'Pieces']) {
      yield LicenseEntryWithLineBreaks([
        f,
      ], await rootBundle.loadString('assets/$f.txt'));
    }
  });
  runApp(const Companion());
}

class Companion extends StatefulWidget {
  const Companion({super.key});
  @override
  State<Companion> createState() => _CompanionState();
}

class _CompanionState extends State<Companion> {
  late Future<Store> pending;
  bool intro = true;
  @override
  void initState() {
    super.initState();
    pending = Store.open();
    Future.delayed(const Duration(milliseconds: 1150), () {
      if (mounted) setState(() => intro = false);
    });
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<Store>(
    future: pending,
    builder: (context, snapshot) {
      final store = snapshot.data;
      if (intro || store == null)
        return MaterialApp(
          debugShowCheckedModeBanner: false,
          theme: theme(false),
          home: Scaffold(
            body: Center(
              child: intro
                  ? TweenAnimationBuilder<double>(
                      tween: Tween(begin: 0, end: 1),
                      duration: const Duration(milliseconds: 700),
                      builder: (_, v, child) => Opacity(
                        opacity: v,
                        child: Transform.scale(
                          scale: .9 + .1 * v,
                          child: child,
                        ),
                      ),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Image.asset('assets/crest.png', height: 112),
                          const SizedBox(height: 20),
                          heading('All-In-One IIUC', size: 26),
                          const Text('CSE Student Companion'),
                        ],
                      ),
                    )
                  : snapshot.hasError
                  ? FilledButton(
                      onPressed: () => setState(() => pending = Store.open()),
                      child: const Text('Could not load. Retry'),
                    )
                  : const Loading(),
            ),
          ),
        );
      return ChangeNotifierProvider.value(
        value: store,
        child: const StudentApp(),
      );
    },
  );
}

class Loading extends StatefulWidget {
  const Loading({super.key});
  @override
  State<Loading> createState() => _LoadingState();
}

class _LoadingState extends State<Loading> with SingleTickerProviderStateMixin {
  late final AnimationController anim = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 850),
  )..repeat();
  @override
  void dispose() {
    anim.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: anim,
    builder: (c, _) => ShaderMask(
      shaderCallback: (b) => LinearGradient(
        begin: Alignment(-3 + 4 * anim.value, 0),
        end: Alignment(-1 + 4 * anim.value, 0),
        colors: const [Colors.grey, Colors.white, Colors.grey],
      ).createShader(b),
      child: feed([
        for (final h in [64, 160, 86, 86])
          Container(
            height: h.toDouble(),
            margin: const EdgeInsets.only(top: 14),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(18),
            ),
          ),
      ]),
    ),
  );
}

class StudentApp extends StatelessWidget {
  const StudentApp({super.key});
  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'All-In-One IIUC',
    debugShowCheckedModeBanner: false,
    theme: theme(context.select<Store, bool>((s) => s.dark)),
    home: const Shell(),
  );
}

class Shell extends StatefulWidget {
  const Shell({super.key});
  @override
  State<Shell> createState() => _ShellState();
}

class _ShellState extends State<Shell> {
  int index = 0;
  void go(int i) => setState(() => index = i);
  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 820),
          child: AnimatedSwitcher(
            duration: const Duration(milliseconds: 200),
            child: [
              Home(go),
              const Lessons(),
              const Apps(),
              const Arena(),
            ][index],
          ),
        ),
      ),
    ),
    bottomNavigationBar: NavigationBar(
      selectedIndex: index,
      onDestinationSelected: go,
      destinations: const [
        NavigationDestination(
          icon: Icon(Icons.home_outlined),
          selectedIcon: Icon(Icons.home_rounded),
          label: 'Home',
        ),
        NavigationDestination(
          icon: Icon(Icons.menu_book_outlined),
          label: 'Lessons',
        ),
        NavigationDestination(
          icon: Icon(Icons.grid_view_outlined),
          label: 'Apps',
        ),
        NavigationDestination(
          icon: Icon(Icons.sports_esports_outlined),
          label: 'Arena',
        ),
      ],
    ),
  );
}
