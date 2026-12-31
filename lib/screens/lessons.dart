import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../models/catalog.dart';
import '../services/store.dart';
import '../widgets/common.dart';

class Lessons extends StatelessWidget {
  const Lessons({super.key});
  @override
  Widget build(BuildContext context) {
    final d = context.watch<Store>().data;
    return feed([
      heading('Lessons', size: 28),
      const SizedBox(height: 6),
      const Text('Computer Science & Engineering'),
      const SizedBox(height: 20),
      LayoutBuilder(
        builder: (c, b) {
          final count = b.maxWidth > 650
              ? 4
              : b.maxWidth < 280 || MediaQuery.textScalerOf(c).scale(16) > 22
              ? 1
              : 2;
          return Wrap(
            spacing: 12,
            runSpacing: 12,
            children: [
              for (final t in d.terms)
                SizedBox(
                  width: (b.maxWidth - 12 * (count - 1)) / count,
                  child: Panel(
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            heading(
                              '0${t.number}',
                              size: 25,
                              color: palette(context).primary,
                            ),
                            const Spacer(),
                            const Icon(Icons.arrow_outward_rounded, size: 18),
                          ],
                        ),
                        const SizedBox(height: 18),
                        heading(semester(t.number), size: 15),
                        Text(
                          '${t.courses.length} courses',
                          style: const TextStyle(fontSize: 12),
                        ),
                      ],
                    ),
                    tap: () => push(context, TermPage(t)),
                  ),
                ),
            ],
          );
        },
      ),
      section('Study resources'),
      for (final r in [...d.syllabus, ...d.extras]) LinkCard(r),
    ]);
  }
}

class TermPage extends StatelessWidget {
  final Term term;
  const TermPage(this.term, {super.key});
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(semester(term.number))),
    body: feed([
      if (term.number == 8)
        const Text(
          'Option slots follow the curriculum overview. Check your registration for elective titles.',
        ),
      for (final c in term.courses) CourseRow(c),
      if (term.extras.isNotEmpty || term.syllabus.isNotEmpty)
        section('Semester resources'),
      for (final r in [...term.syllabus, ...term.extras]) LinkCard(r),
    ]),
  );
}

class CourseRow extends StatelessWidget {
  final Course course;
  const CourseRow(this.course, {super.key});
  @override
  Widget build(BuildContext context) {
    final c = course;
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Panel(
        Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    c.code,
                    style: TextStyle(
                      color: palette(context).primary,
                      fontWeight: FontWeight.w800,
                      fontSize: 12,
                    ),
                  ),
                  const SizedBox(height: 6),
                  heading(c.title, size: 16),
                ],
              ),
            ),
            const SizedBox(width: 8),
            if (c.credits.isNotEmpty)
              Container(
                decoration: BoxDecoration(
                  color: palette(context).primaryContainer,
                  borderRadius: BorderRadius.circular(9),
                ),
                padding: const EdgeInsets.all(8),
                child: Text(
                  '${c.credits} cr',
                  style: TextStyle(
                    fontSize: 12,
                    color: palette(context).primary,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
          ],
        ),
        tap: () => push(context, CoursePage(c)),
      ),
    );
  }
}

class CoursePage extends StatelessWidget {
  final Course course;
  const CoursePage(this.course, {super.key});
  @override
  Widget build(BuildContext context) {
    final c = course, d = context.watch<Store>().data;
    return DefaultTabController(
      length: 3,
      child: Scaffold(
        appBar: AppBar(title: Text(c.code)),
        body: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(18, 6, 18, 18),
              child: heading(c.title, size: 21),
            ),
            TabBar(
              isScrollable: MediaQuery.textScalerOf(context).scale(13) > 16,
              labelStyle: const TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w600,
              ),
              labelPadding: const EdgeInsets.symmetric(horizontal: 4),

              tabs: [
                Tab(text: 'Syllabus'),
                Tab(text: 'Notes'),
                Tab(text: 'YouTube'),
              ],
            ),
            Expanded(
              child: TabBarView(
                children: [
                  feed([
                    for (final r in [
                      ...d.terms[c.term - 1].syllabus,
                      ...d.syllabus,
                    ])
                      LinkCard(r),
                  ]),
                  feed([
                    if (c.notes.isEmpty)
                      empty(
                        context,
                        'No sheets yet',
                        'Course materials will appear here when added.',
                        Icons.description_outlined,
                      ),
                    for (final r in c.notes) LinkCard(r),
                  ]),
                  feed([
                    if (c.videos.isEmpty)
                      empty(
                        context,
                        'Lectures coming soon',
                        'Videos and playlists for ${c.code} will appear here.',
                        Icons.smart_display_outlined,
                      ),
                    for (final r in c.videos) LinkCard(r),
                  ]),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class Finder extends StatefulWidget {
  const Finder({super.key});
  @override
  State<Finder> createState() => _FinderState();
}

class _FinderState extends State<Finder> {
  String query = '';
  @override
  Widget build(BuildContext context) {
    final d = context.watch<Store>().data;
    String clean(String x) =>
        x.toLowerCase().replaceAll(RegExp('[^a-z0-9]'), '');
    final q = clean(query);
    bool match(String t) => clean(t).contains(q);
    final terms = d.terms.where(
      (s) => match('${semester(s.number)} semester ${s.number}'),
    );
    final courses = d.courses.where((s) => match('${s.code} ${s.title}'));
    final links = d.all.values.where(
      (r) => match('${r.title} ${r.group} ${r.description} ${r.type}'),
    );
    return Scaffold(
      appBar: AppBar(
        title: TextField(
          autofocus: true,
          decoration: const InputDecoration(
            hintText: 'Search everything',
            border: InputBorder.none,
          ),
          onChanged: (v) => setState(() => query = v),
        ),
      ),
      body: feed([
        if (q.isEmpty)
          const Text('Try a course code, semester, lecture or portal.')
        else ...[
          if (terms.isEmpty && courses.isEmpty && links.isEmpty)
            empty(
              context,
              'No matches',
              'Try fewer words or a course code.',
              Icons.search_off,
            ),
          for (final t in terms)
            ListTile(
              title: Text(semester(t.number)),
              leading: const Icon(Icons.school_outlined),
              onTap: () => push(context, TermPage(t)),
            ),
          if (links.isNotEmpty) section('Resources & apps'),
          for (final r in links) LinkCard(r),
          if (courses.isNotEmpty) section('Courses'),
          for (final c in courses) CourseRow(c),
        ],
      ]),
    );
  }
}
