import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data' show BytesBuilder;
import 'package:flutter/services.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../models/catalog.dart';

class Repository {
  final SharedPreferences prefs;
  Repository(this.prefs);
  static const endpoint = String.fromEnvironment('CATALOG_URL');
  String get key => 'catalog:$endpoint';
  Future<Catalog> load() async {
    final cached = prefs.getString(key);
    if (endpoint.isNotEmpty && cached != null) {
      try {
        return Catalog.parse(cached);
      } catch (_) {
        await prefs.remove(key);
      }
    }
    return Catalog.parse(
      await rootBundle.loadString('assets/data/iiuc_data.json'),
    );
  }

  Future<Catalog> refresh() async {
    final url = Uri.parse(endpoint);
    if (url.scheme != 'https') throw FormatException();
    final client = HttpClient()..connectionTimeout = const Duration(seconds: 6);
    try {
      final req = await client.getUrl(url);
      req.followRedirects = false;
      final reply = await req.close().timeout(const Duration(seconds: 8));
      if (reply.statusCode != 200) throw HttpException('Catalog unavailable');
      final bytes = BytesBuilder();
      await for (final chunk in reply.timeout(const Duration(seconds: 8))) {
        bytes.add(chunk);
        if (bytes.length > 2000000) throw FormatException();
      }
      final raw = utf8.decode(bytes.takeBytes());
      final catalog = Catalog.parse(raw);
      if (!await prefs.setString(key, raw)) throw FileSystemException();
      return catalog;
    } finally {
      client.close(force: true);
    }
  }
}
