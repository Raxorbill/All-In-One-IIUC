import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../models/catalog.dart';
import '../services/store.dart';
import '../data/repository.dart';
import '../widgets/common.dart';
import 'lessons.dart';

class Home extends StatelessWidget {
  final ValueChanged<int> select;
  const Home(this.select, {super.key});
  @override
  Widget build(BuildContext context) {
    final s = context.watch<Store>(), r = s.recent;
    final colors = palette(context);
    return feed([
      Row(
        children: [
          Image.asset('assets/crest.png', width: 34),
          const SizedBox(width: 10),
          Expanded(child: heading('All-In-One IIUC', size: 17)),
          IconButton(
            tooltip: 'Settings',
            onPressed: () => push(context, const Settings()),
            icon: const Icon(Icons.tune_rounded),
          ),
        ],
      ),
      const SizedBox(height: 24),
      heading('Assalamu Alaikum', size: 27),
      const SizedBox(height: 4),
      const Text('What would you like to study today?'),
      const SizedBox(height: 20),
      Panel(
        Row(
          children: [
            Icon(Icons.search, color: colors.primary),
            const SizedBox(width: 10),
            const Expanded(child: Text('Search courses, notes, apps…')),
          ],
        ),
        tap: () => push(context, const Finder()),
      ),
      const SizedBox(height: 20),
      Material(
        borderRadius: BorderRadius.circular(20),
        clipBehavior: Clip.antiAlias,
        color: const Color(0xff003716),
        child: InkWell(
          onTap: () => r == null ? select(1) : visit(context, r),
          child: Stack(
            children: [
              Positioned(
                right: -35,
                bottom: -44,
                child: Transform.rotate(
                  angle: -.25,
                  child: const Icon(
                    Icons.auto_stories_rounded,
                    size: 204,
                    color: Color(0x2469ffd2),
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.all(22),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        const Icon(
                          Icons.menu_book_outlined,
                          color: Color(0xff91f4cd),
                          size: 18,
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            r == null
                                ? 'CSE  /  STUDY LIBRARY'
                                : 'CONTINUE STUDYING',
                            style: const TextStyle(
                              color: Color(0xff91f4cd),
                              fontSize: 11,
                              fontWeight: FontWeight.w700,
                              letterSpacing: 1.5,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 15),
                    heading(
                      r?.title ?? 'Your eight semesters',
                      size: 22,
                      color: Colors.white,
                    ),
                    const SizedBox(height: 20),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 14,
                        vertical: 10,
                      ),
                      decoration: BoxDecoration(
                        color: const Color(0xffc5f7df),
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(
                            r == null ? 'Browse lessons' : 'Open again',
                            style: const TextStyle(
                              color: Color(0xff003716),
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          const SizedBox(width: 6),
                          const Icon(
                            Icons.arrow_forward_rounded,
                            size: 18,
                            color: Color(0xff003716),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
      section(
        'Quick access',
        TextButton(onPressed: () => select(2), child: const Text('All apps')),
      ),
      SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            for (final a in s.data.apps.where((e) => e.pinned))
              SizedBox(
                width: 86,
                child: InkWell(
                  onTap: () => visit(context, a),
                  child: Column(
                    children: [
                      favicon(context, a),
                      const SizedBox(height: 7),
                      Text(
                        a.title,
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                        ),
                        textAlign: TextAlign.center,
                      ),
                    ],
                  ),
                ),
              ),
          ],
        ),
      ),
      section('Your library'),
      Panel(
        Row(
          children: [
            badge(context, Icons.bookmark_outline),
            const SizedBox(width: 12),
            Expanded(child: heading('Bookmarks', size: 16)),
            Text('${s.saved.length} saved'),
            const Icon(Icons.chevron_right_rounded),
          ],
        ),
        tap: () => push(context, const Bookmarks()),
      ),
      const SizedBox(height: 12),
      for (final item in s.data.extras) LinkCard(item),
    ]);
  }
}

class Apps extends StatelessWidget {
  const Apps({super.key});
  @override
  Widget build(BuildContext context) {
    final apps = context.watch<Store>().data.apps;
    return feed([
      heading('Apps & portals', size: 28),
      for (final g in apps.map((a) => a.group).toSet()) ...[
        section(g),
        LayoutBuilder(
          builder: (ctx, b) {
            final n = b.maxWidth > 610
                ? 3
                : b.maxWidth < 275 ||
                      MediaQuery.textScalerOf(ctx).scale(14) > 19
                ? 1
                : 2;
            return Wrap(
              runSpacing: 10,
              spacing: 10,
              children: [
                for (final a in apps.where((e) => e.group == g))
                  SizedBox(
                    width: (b.maxWidth - 10 * (n - 1)) / n,
                    child: Panel(
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              favicon(ctx, a),
                              const Spacer(),
                              IconButton(
                                tooltip: 'Details and bookmarks',
                                icon: const Icon(Icons.more_horiz),
                                onPressed: () => showModalBottomSheet(
                                  context: ctx,
                                  builder: (_) => SafeArea(
                                    child: Padding(
                                      padding: const EdgeInsets.all(16),
                                      child: LinkCard(a),
                                    ),
                                  ),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 12),
                          heading(a.title, size: 15),
                          const SizedBox(height: 4),
                          Text(
                            a.description,
                            style: const TextStyle(fontSize: 12),
                            strutStyle: const StrutStyle(height: 1.4),
                          ),
                        ],
                      ),
                      pad: 12,
                      tap: () => visit(ctx, a),
                    ),
                  ),
              ],
            );
          },
        ),
      ],
    ]);
  }
}

class Bookmarks extends StatelessWidget {
  const Bookmarks({super.key});
  @override
  Widget build(BuildContext context) {
    final s = context.watch<Store>();
    final items = s.saved
        .map((v) => s.data.all[Uri.tryParse(v)])
        .whereType<Resource>();
    return Scaffold(
      appBar: AppBar(title: const Text('Bookmarks')),
      body: feed([
        if (items.isEmpty)
          empty(
            context,
            'Nothing saved yet',
            'Tap a bookmark on a resource or open an app’s menu.',
            Icons.bookmark_outline,
          ),
        for (final r in items) LinkCard(r),
      ]),
    );
  }
}

class Settings extends StatelessWidget {
  const Settings({super.key});
  @override
  Widget build(BuildContext context) {
    final s = context.watch<Store>();
    return Scaffold(
      appBar: AppBar(title: const Text('Settings')),
      body: feed([
        Panel(
          SwitchListTile(
            value: s.dark,
            onChanged: (v) =>
                save(context, s.update(s.prefs.setBool('dark', v))),
            title: const Text('Dark mode'),
            secondary: const Icon(Icons.dark_mode_outlined),
          ),
          pad: 0,
        ),
        if (Repository.endpoint.isNotEmpty)
          ListTile(
            title: const Text('Refresh course catalog'),
            onTap: () async {
              try {
                await s.sync();
                if (context.mounted) message(context, 'Updated');
              } catch (_) {
                if (context.mounted)
                  message(context, 'Update failed. Using the saved catalog.');
              }
            },
          ),
        section('About'),
        const Text(
          'All-In-One IIUC is an independent student project for IIUC CSE. Course listings follow the CSE-61 curriculum overview. Check official notices for changes.',
        ),
        section('Privacy & offline use'),
        const Text(
          'Your Arena ID, bookmarks and recent study link stay on this device. Opening links requires internet access. Icons load through Google’s favicon service.',
        ),
        section('Credits'),
        const Text(
          'Study collection compiled by Humaira Afroja. University branding belongs to IIUC.',
        ),
        TextButton(
          onPressed: () => showLicensePage(
            context: context,
            applicationName: 'All-In-One IIUC',
          ),
          child: const Text('Open-source licenses'),
        ),
      ]),
    );
  }
}
