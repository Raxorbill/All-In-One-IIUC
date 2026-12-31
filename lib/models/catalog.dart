import 'dart:convert';

typedef Json = Map<String, dynamic>;
String semester(int n) =>
    '$n${['', 'st', 'nd', 'rd', 'th', 'th', 'th', 'th', 'th'][n]} Semester';

class Resource {
  final String title, group, description, icon, type, thumbnail, asset;
  final Uri uri;
  final bool pinned;
  Resource(Json j)
    : title = j['title'],
      group = j['group'] ?? '',
      description = j['description'] ?? '',
      icon = j['favicon'] ?? '',
      asset = j['asset'] ?? '',
      type = j['type'] ?? '',
      thumbnail = j['thumbnail'] ?? '',
      pinned = j['pinned'] ?? false,
      uri = Uri.parse(j['url']) {
    if (title.trim().isEmpty ||
        uri.scheme != 'https' ||
        uri.host.isEmpty ||
        uri.userInfo.isNotEmpty)
      throw FormatException('Invalid link');
  }
  bool get app => group.isNotEmpty;
  bool get video => type == 'video' || type == 'playlist';
}

List<Resource> links(List rows) => rows.map((e) => Resource(e)).toList();

class Course {
  final int term;
  final String code, title, credits;
  final List<Resource> notes, videos;
  Course(this.term, Json j)
    : code = j['code'],
      title = j['title'],
      credits = j['credits'] ?? '',
      notes = links(j['notes']),
      videos = links(j['youtube']) {
    for (final v in videos) {
      if (!v.video ||
          !{
            'www.youtube.com',
            'youtube.com',
            'youtu.be',
            'm.youtube.com',
            'music.youtube.com',
          }.contains(v.uri.host))
        throw FormatException('Invalid video');
    }
  }
}

class Term {
  final int number;
  final List<Course> courses;
  final List<Resource> syllabus, extras;
  Term(this.number, Json j)
    : courses = [for (final c in j['courses']) Course(number, c)],
      syllabus = links(j['syllabus']),
      extras = links(j['resources']);
}

class Catalog {
  final List<Term> terms;
  final List<Resource> apps, extras, syllabus;
  factory Catalog.parse(String raw) => Catalog._(jsonDecode(raw));
  Catalog._(Json j)
    : apps = links(j['apps']),
      extras = links(j['resources']),
      syllabus = links(j['syllabus']),
      terms = [for (int i = 0; i < 8; i++) Term(i + 1, j['semesters'][i])] {
    if (j['version'] != 1 ||
        j['semesters'].length != 8 ||
        terms.any((s) => s.courses.isEmpty) ||
        apps.isEmpty)
      throw FormatException('Invalid catalog');
  }
  late final courses = terms.expand((s) => s.courses).toList();
  late final all = <Uri, Resource>{
    for (final r in [
      ...apps,
      ...extras,
      ...syllabus,
      for (final t in terms) ...[...t.extras, ...t.syllabus],
      for (final c in courses) ...[...c.notes, ...c.videos],
    ])
      r.uri: r,
  };
}
