import 'dart:math';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart' show kIsWeb;

String get uid => FirebaseAuth.instance.currentUser!.uid;
final fs = FirebaseFirestore.instance;

/// Express server base URL. 
/// On Web: uses localhost:8080. 
/// On Mobile Emulator: uses 10.0.2.2:8080.
final String apiBase = kIsWeb 
    ? 'http://localhost:8080' 
    : 'http://10.0.2.2:8080';

class ApiException implements Exception {
  final String code, message;
  ApiException(this.code, this.message);
  @override
  String toString() => message;
}

/// POST /api/<name> with the current Firebase ID token.
Future<Map> api(String name, [Map<String, dynamic> body = const {}]) async {
  final token = await FirebaseAuth.instance.currentUser?.getIdToken();
  if (token == null) throw ApiException('unauthenticated', 'Login required');
  final http.Response r;
  try {
    r = await http
        .post(Uri.parse('$apiBase/api/$name'), headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer $token'}, body: jsonEncode(body))
        .timeout(const Duration(seconds: 20));
  } catch (_) {
    throw ApiException('unavailable', 'Cannot reach server. Check your connection.');
  }
  Map data = {};
  try { data = jsonDecode(r.body) as Map; } catch (_) {}
  if (r.statusCode >= 400) {
    final e = (data['error'] ?? {}) as Map;
    throw ApiException('${e['code'] ?? 'internal'}', '${e['message'] ?? 'Something went wrong'}');
  }
  return data;
}

String pair(String a, String b) => a.compareTo(b) < 0 ? '${a}_$b' : '${b}_$a';
int ageOf(DateTime dob) {
  final n = DateTime.now();
  var a = n.year - dob.year;
  if (n.month < dob.month || (n.month == dob.month && n.day < dob.day)) a--;
  return a;
}

// ---- Coarse location (geohash precision 5 ≈ 5 km). Exact coordinates are never stored. ----
const _b32 = '0123456789bcdefghjkmnpqrstuvwxyz';
String geohash(double lat, double lon, {int precision = 5}) {
  var latR = [-90.0, 90.0], lonR = [-180.0, 180.0];
  var hash = '', bit = 0, ch = 0, even = true;
  while (hash.length < precision) {
    final r = even ? lonR : latR;
    final v = even ? lon : lat;
    final mid = (r[0] + r[1]) / 2;
    if (v > mid) { ch = (ch << 1) | 1; r[0] = mid; } else { ch = ch << 1; r[1] = mid; }
    even = !even;
    if (++bit == 5) { hash += _b32[ch]; bit = 0; ch = 0; }
  }
  return hash;
}

List<double> geohashCenter(String h) {
  var latR = [-90.0, 90.0], lonR = [-180.0, 180.0];
  var even = true;
  for (final c in h.split('')) {
    final cd = _b32.indexOf(c);
    for (var m = 16; m > 0; m >>= 1) {
      final r = even ? lonR : latR;
      final mid = (r[0] + r[1]) / 2;
      if (cd & m != 0) { r[0] = mid; } else { r[1] = mid; }
      even = !even;
    }
  }
  return [(latR[0] + latR[1]) / 2, (lonR[0] + lonR[1]) / 2];
}

/// Approximate distance in km, rounded to 5 km so it never reveals precise location.
int approxKm(String a, String b) {
  final p = geohashCenter(a), q = geohashCenter(b);
  const r = 6371.0;
  double rad(double d) => d * pi / 180;
  final dLat = rad(q[0] - p[0]), dLon = rad(q[1] - p[1]);
  final h = pow(sin(dLat / 2), 2) + cos(rad(p[0])) * cos(rad(q[0])) * pow(sin(dLon / 2), 2);
  final km = 2 * r * asin(sqrt(h));
  return max(5, (km / 5).round() * 5);
}

/// Built-in fallback catalogue; the admin portal overrides it via config/regions.
const regions = <String, Map<String, List<String>>>{
  'IN': {'Odisha': ['Bhubaneswar', 'Cuttack', 'Puri'], 'Maharashtra': ['Mumbai', 'Pune'], 'Karnataka': ['Bengaluru', 'Mysuru'], 'Delhi': ['New Delhi']},
  'US': {'California': ['San Francisco', 'Los Angeles'], 'New York': ['New York City']},
  'GB': {'England': ['London', 'Manchester']},
};
Map<String, Map<String, List<String>>> liveRegions = regions;

Future<void> loadRegions() async {
  try {
    final d = (await fs.doc('config/regions').get()).data();
    if (d == null) return;
    final out = <String, Map<String, List<String>>>{};
    (d['countries'] as Map).forEach((code, c) {
      if (c['enabled'] != true) return;
      final st = <String, List<String>>{};
      ((c['states'] ?? {}) as Map).forEach((sn, s) {
        final cities = ((s['cities'] ?? []) as List).where((x) => x['enabled'] != false).map((x) => x['name'] as String).toList();
        if (s['enabled'] != false && cities.isNotEmpty) st[sn] = cities;
      });
      if (st.isNotEmpty) out[code] = st;
    });
    if (out.isNotEmpty) liveRegions = out;
  } catch (_) {}
}

class Db {
  static Future<bool> swipe(String other, String action) async {
    final r = await api('swipe', {'to': other, 'action': action});
    return (r['matched'] ?? false) as bool;
  }
  static Future<bool> like(String o) => swipe(o, 'like');
  static Future<void> pass(String o) => swipe(o, 'pass');
  static Future<void> rewind() => api('rewind');
  static Future<void> boost() => api('boost');
  static Future<Map> likesYou() async => api('likesYou');

  static Future<void> unmatch(String matchId) => fs.doc('matches/$matchId').update({'status': 'unmatched'});

  static Future<bool> isBlockedEither(String other) async => (await fs.doc('blocks/${uid}_$other').get()).exists;

  static Future<void> block(String other) async {
    await fs.doc('blocks/${uid}_$other').set({'blocker': uid, 'blocked': other, 'at': FieldValue.serverTimestamp()});
    final m = fs.doc('matches/${pair(uid, other)}');
    if ((await m.get()).exists) await m.update({'status': 'blocked'});
    final f = fs.doc('friendships/${pair(uid, other)}');
    if ((await f.get()).exists) await f.delete();
  }

  static Future<void> report(String target, String category, {String type = 'profile', String? ref}) =>
      fs.collection('reports').add({
        'reporter': uid, 'target': target, 'category': category, 'contentType': type, 'evidenceRef': ref,
        'status': 'open',
        'priority': ['underage', 'ncii', 'sexual exploitation'].contains(category) ? 'high' : 'normal',
        'at': FieldValue.serverTimestamp(),
      });

  static Future<void> sendFriendRequest(String other) => api('friendRequest', {'to': other});

  static Future<void> acceptFriend(String from) async {
    final b = fs.batch();
    b.update(fs.doc('friend_requests/${from}_$uid'), {'status': 'accepted'});
    final users = [from, uid]..sort();
    b.set(fs.doc('friendships/${pair(from, uid)}'), {'users': users, 'at': FieldValue.serverTimestamp()});
    await b.commit();
  }
  static Future<void> declineFriend(String from) => fs.doc('friend_requests/${from}_$uid').update({'status': 'declined'});
  static Future<void> removeFriend(String other) async {
    await fs.doc('friendships/${pair(uid, other)}').delete();
    await fs.doc('friend_requests/${uid}_$other').delete().catchError((_) {});
    await fs.doc('friend_requests/${other}_$uid').delete().catchError((_) {});
  }
  static Future<bool> areFriends(String other) async => (await fs.doc('friendships/${pair(uid, other)}').get()).exists;

  static Future<void> sendMessage(String matchId, String text) async {
    final m = fs.doc('matches/$matchId');
    final b = fs.batch();
    b.set(m.collection('messages').doc(), {'sender': uid, 'text': text, 'at': FieldValue.serverTimestamp(), 'readBy': [uid]});
    b.update(m, {'lastMessage': text, 'lastAt': FieldValue.serverTimestamp()});
    await b.commit();
  }
  static Future<void> markRead(DocumentReference ref) => ref.update({'readBy': FieldValue.arrayUnion([uid])});

  /// Server-authorised open: returns {url, mediaType, caption, seconds} or throws if expired/viewed.
  static Future<Map> openSnap(String snapId) async =>
      api('getSnapUrl', {'snapId': snapId});

  static Future<void> setNotifPref(String key, bool on) =>
      fs.doc('users/$uid').set({'notifPrefs': {key: on}}, SetOptions(merge: true));
}

/// ✅ FIXED: Direct upload to Cloudinary using the Unsigned preset `blog_app_videos`.
Future<Map> cloudUpload(String kind, dynamic file, {String? snapId, bool video = false}) async {
  const cloudName = 'p5ieb7zx'; 
  const uploadPreset = 'blog_app_videos'; // Your unsigned preset

  final resourceType = video ? 'video' : 'image';
  
  final req = http.MultipartRequest('POST', Uri.parse('https://api.cloudinary.com/v1_1/$cloudName/$resourceType/upload'))
    ..fields['upload_preset'] = uploadPreset;

  if (kIsWeb) {
    final bytes = await file.readAsBytes();
    final filename = file.name;
    req.files.add(http.MultipartFile.fromBytes('file', bytes, filename: filename));
  } else {
    req.files.add(await http.MultipartFile.fromPath('file', file as String));
  }

  final res = await http.Response.fromStream(await req.send().timeout(const Duration(minutes: 3)));
  Map j = {};
  try { j = jsonDecode(res.body) as Map; } catch (_) {}
  
  if (res.statusCode >= 400) {
    final errorMsg = j['error']?['message'] ?? 'Upload failed';
    throw ApiException('upload-failed', errorMsg.toString());
  }
  
  return j;
}