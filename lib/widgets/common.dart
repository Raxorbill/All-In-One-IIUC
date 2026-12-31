import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';
import '../models/catalog.dart';
import '../services/store.dart';

ColorScheme palette(BuildContext c) => Theme.of(c).colorScheme;
void push(BuildContext c, Widget page) =>
    Navigator.of(c).push(MaterialPageRoute(builder: (_) => page));
void message(BuildContext c, String s) {
  if (c.mounted)
    ScaffoldMessenger.of(c)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(s)));
}

Future<void> save(BuildContext c, Future<void> action) async {
  try {
    await action;
  } catch (_) {
    if (c.mounted) message(c, 'Could not save on this device.');
  }
}

Future<void> visit(BuildContext c, Resource r) async {
  final store = c.read<Store>();
  final external = !r.app || r.group == 'Android apps';
  for (final mode in [
    if (!external) LaunchMode.inAppBrowserView,
    LaunchMode.externalApplication,
    LaunchMode.platformDefault,
  ]) {
    try {
      if (await launchUrl(r.uri, mode: mode)) {
        if (!r.app && c.mounted)
          await save(
            c,
            store.update(store.prefs.setString('recent', r.uri.toString())),
          );
        return;
      }
    } catch (_) {
      continue;
    }
  }
  if (c.mounted)
    message(c, 'No browser available. Use the menu to copy the link.');
}

class Panel extends StatelessWidget {
  final Widget child;
  final VoidCallback? tap;
  final double pad;
  const Panel(this.child, {super.key, this.tap, this.pad = 16});
  @override
  Widget build(BuildContext context) => Material(
    color: palette(context).surface,
    elevation: 2,
    shadowColor: const Color(0x1a003716),
    shape: RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(18),
      side: BorderSide(color: palette(context).outlineVariant),
    ),
    clipBehavior: Clip.antiAlias,
    child: InkWell(
      onTap: tap,
      child: Padding(padding: EdgeInsets.all(pad), child: child),
    ),
  );
}

Widget heading(String t, {double size = 18, Color? color}) => Text(
  t,
  style: TextStyle(
    fontFamily: 'Jakarta',
    fontWeight: FontWeight.w800,
    fontSize: size,
    letterSpacing: -.4,
    color: color,
  ),
);
Widget section(String t, [Widget? action]) => Padding(
  padding: const EdgeInsets.only(top: 22, bottom: 12),
  child: Row(
    children: [
      Expanded(child: heading(t)),
      ?action,
    ],
  ),
);
Widget badge(BuildContext c, IconData icon) => Container(
  width: 44,
  height: 44,
  decoration: BoxDecoration(
    color: palette(c).primaryContainer,
    borderRadius: BorderRadius.circular(14),
  ),
  child: Icon(icon, color: palette(c).primary),
);
Widget favicon(BuildContext c, Resource r) => Container(
  width: 44,
  height: 44,
  padding: const EdgeInsets.all(9),
  decoration: BoxDecoration(
    color: Colors.white,
    border: Border.all(color: palette(c).outlineVariant),
    borderRadius: BorderRadius.circular(14),
  ),
  child: r.asset.isNotEmpty
      ? Image.asset(r.asset, errorBuilder: (_, e, t) => fallback(r))
      : Image.network(r.icon, errorBuilder: (_, x, y) => fallback(r)),
);
Widget fallback(Resource r) => Icon(switch (r.group) {
  'Library' => Icons.library_books_outlined,
  'Transport' => Icons.directions_bus_outlined,
  'Campus tools' => Icons.explore_outlined,
  'Android apps' => Icons.android_rounded,
  _ => Icons.language,
}, color: const Color(0xff0a5c36));
Widget empty(BuildContext c, String title, String hint, IconData icon) =>
    Padding(
      padding: const EdgeInsets.symmetric(vertical: 22),
      child: Panel(
        Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Center(child: badge(c, icon)),
            const SizedBox(height: 12),
            Center(child: heading(title, size: 16)),
            const SizedBox(height: 5),
            Text(hint, textAlign: TextAlign.center),
          ],
        ),
      ),
    );
Widget feed(List<Widget> children) => ListView(
  padding: const EdgeInsets.fromLTRB(18, 12, 18, 32),
  children: children,
);

class LinkCard extends StatelessWidget {
  final Resource item;
  const LinkCard(this.item, {super.key});
  @override
  Widget build(BuildContext context) {
    final r = item, s = context.watch<Store>();
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Panel(
        Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (r.video)
              AspectRatio(
                aspectRatio: 16 / 9,
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    ColoredBox(color: palette(context).primaryContainer),
                    if (r.thumbnail.isNotEmpty)
                      Image.network(
                        r.thumbnail,
                        fit: BoxFit.cover,
                        errorBuilder: (_, e, t) => const SizedBox(),
                      ),
                    const Center(
                      child: CircleAvatar(
                        backgroundColor: Colors.white,
                        child: Icon(
                          Icons.play_arrow_rounded,
                          color: Colors.red,
                        ),
                      ),
                    ),
                    Positioned(
                      left: 12,
                      bottom: 10,
                      child: Chip(
                        label: Text(r.type == 'video' ? 'Video' : 'Playlist'),
                      ),
                    ),
                  ],
                ),
              ),
            Padding(
              padding: const EdgeInsets.fromLTRB(12, 12, 0, 12),
              child: Row(
                children: [
                  if (!r.video) ...[
                    r.app
                        ? favicon(context, r)
                        : badge(
                            context,
                            r.uri.path.contains('/file/')
                                ? Icons.picture_as_pdf_outlined
                                : Icons.folder_open_rounded,
                          ),
                    const SizedBox(width: 10),
                  ],
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          r.title,
                          style: const TextStyle(fontWeight: FontWeight.bold),
                        ),
                        if (r.description.isNotEmpty)
                          Text(
                            r.description,
                            style: const TextStyle(fontSize: 12),
                          ),
                      ],
                    ),
                  ),
                  IconButton(
                    tooltip: s.marked(r) ? 'Remove bookmark' : 'Bookmark',
                    onPressed: () => save(context, s.toggle(r)),
                    icon: Icon(
                      s.marked(r) ? Icons.bookmark : Icons.bookmark_border,
                      color: palette(context).primary,
                    ),
                  ),
                  PopupMenuButton<String>(
                    onSelected: (v) async {
                      final report = v == 'report';
                      await Clipboard.setData(
                        ClipboardData(
                          text: report
                              ? 'All-In-One IIUC • Broken link\n${r.title}\n${r.uri}\nIssue: '
                              : r.uri.toString(),
                        ),
                      );
                      if (context.mounted)
                        message(
                          context,
                          report
                              ? 'Report copied. Paste it into a message to the maintainer.'
                              : 'Link copied',
                        );
                    },
                    itemBuilder: (_) => const [
                      PopupMenuItem(value: 'copy', child: Text('Copy link')),
                      PopupMenuItem(
                        value: 'report',
                        child: Text('Report broken link'),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
        pad: 0,
        tap: () => visit(context, r),
      ),
    );
  }
}
