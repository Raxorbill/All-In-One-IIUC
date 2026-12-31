import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../data/repository.dart';
import '../models/catalog.dart';

class Store extends ChangeNotifier {
  final Repository repo;
  Catalog data;
  Store(this.repo, this.data);
  static Future<Store> open() async {
    final repo = Repository(await SharedPreferences.getInstance());
    return Store(repo, await repo.load());
  }

  SharedPreferences get prefs => repo.prefs;
  bool get dark => prefs.getBool('dark') ?? false;
  String get player => prefs.getString('player') ?? '';
  Resource? get recent =>
      data.all[Uri.tryParse(prefs.getString('recent') ?? '')];
  List<String> get saved => prefs.getStringList('saved') ?? [];
  bool marked(Resource r) => saved.contains(r.uri.toString());
  Future<void> update(Future<bool> write) async {
    if (!await write) throw StateError('Save failed');
    notifyListeners();
  }

  Future<void> toggle(Resource r) {
    final a = saved;
    if (!a.remove(r.uri.toString())) a.insert(0, r.uri.toString());
    return update(prefs.setStringList('saved', a));
  }

  Future<void> sync() async {
    data = await repo.refresh();
    notifyListeners();
  }
}
