import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/material.dart';
import '../services/ads.dart';
import '../services/db.dart';
import '../services/strings.dart';
import 'premium_screen.dart';
import 'onboarding_screen.dart'; // ✅ Added to handle users without a profile

const reportCategories = ['harassment', 'impersonation', 'scam/fraud', 'spam', 'sexual exploitation', 'ncii', 'underage', 'other'];

Future<void> reportDialog(BuildContext c, String target, {String type = 'profile', String? ref}) async {
  final cat = await showDialog<String>(
      context: c,
      builder: (_) => SimpleDialog(title: const Text('Report'), children: reportCategories.map((e) => SimpleDialogOption(onPressed: () => Navigator.pop(c, e), child: Text(e))).toList()));
  if (cat != null) {
    await Db.report(target, cat, type: type, ref: ref);
    if (c.mounted) ScaffoldMessenger.of(c).showSnackBar(const SnackBar(content: Text('Report sent to moderators')));
  }
}

void toast(BuildContext c, Object e) {
  final m = e is ApiException ? e.message : '$e';
  ScaffoldMessenger.of(c).showSnackBar(SnackBar(content: Text(m)));
}

class DiscoveryScreen extends StatefulWidget {
  const DiscoveryScreen({super.key});
  @override
  State<DiscoveryScreen> createState() => _DiscoveryScreenState();
}

class _DiscoveryScreenState extends State<DiscoveryScreen> {
  List<Map<String, dynamic>> queue = [];
  Map<String, dynamic> me = {};
  bool loading = true, premium = false;
  int seen = 0, photoIdx = 0;
  // filters
  RangeValues ages = const RangeValues(18, 60);
  double maxKm = 200;
  String intentionF = 'any';
  bool verifiedOnly = false;

  @override
  void initState() { super.initState(); load(); }

  Future<void> load() async {
    setState(() => loading = true);
    
    try {
      // ✅ SAFE CHECK: Handle missing profile
      final myDoc = await fs.doc('profiles/$uid').get();
      if (!myDoc.exists) {
        if (mounted) {
          Navigator.pushReplacement(context, MaterialPageRoute(builder: (_) => const OnboardingScreen()));
        }
        return;
      }
      me = myDoc.data()!;

      // ✅ SAFE CHECK: Handle missing user record
      final userDoc = await fs.doc('users/$uid').get();
      premium = userDoc.exists ? (userDoc.data()?['premium'] == true) : false;

      final region = me['discoveryRegion'] as Map;
      final q = await fs.collection('profiles')
          .where('status', isEqualTo: 'active')
          .where('discoveryRegion.country', isEqualTo: region['country'])
          .limit(150)
          .get();

      final acted = <String>{};
      for (final c in ['likes', 'passes']) {
        for (final d in (await fs.collection(c).where('from', isEqualTo: uid).get()).docs) { acted.add(d['to']); }
      }
      for (final d in (await fs.collection('blocks').where('blocker', isEqualTo: uid).get()).docs) { acted.add(d['blocked']); }
      for (final d in (await fs.collection('blocks').where('blocked', isEqualTo: uid).get()).docs) { acted.add(d['blocker']); }

      bool wants(String pref, String g) => pref == 'everyone' || (pref == 'women' && g == 'woman') || (pref == 'men' && g == 'man') || (pref == 'non-binary' && g == 'non-binary');
      final now = DateTime.now();
      
      queue = q.docs.map((d) => d.data()).where((p) {
        if (p['uid'] == uid || acted.contains(p['uid']) || p['complete'] != true) return false;
        if (!wants(me['interestedIn'], p['gender']) || !wants(p['interestedIn'], me['gender'])) return false;
        if (p['age'] < ages.start || p['age'] > ages.end) return false;
        if (p['discoveryRegion']?['state'] != null && region['state'] != null && region['state'] != p['discoveryRegion']['state'] && me['geohash'] == null) { /* broader pool allowed within country */ }
        if (me['geohash'] != null && p['geohash'] != null && approxKm(me['geohash'], p['geohash']) > maxKm) return false;
        if (premium && intentionF != 'any' && p['intention'] != intentionF) return false;
        if (premium && verifiedOnly && p['verifiedPhoto'] != true) return false;
        return true;
      }).toList()
        ..sort((a, b) {
          final ba = (a['boostUntil'] as Timestamp?)?.toDate().isAfter(now) ?? false;
          final bb = (b['boostUntil'] as Timestamp?)?.toDate().isAfter(now) ?? false;
          return bb == ba ? 0 : (bb ? 1 : -1);
        });
        
      if (mounted) setState(() { loading = false; photoIdx = 0; });
    } catch (e) {
      if (mounted) {
        setState(() => loading = false);
        toast(context, e);
      }
    }
  }

  Future<void> act(String action) async {
    final p = queue.first;
    try {
      final matched = await Db.swipe(p['uid'], action);
      setState(() { queue.removeAt(0); seen++; photoIdx = 0; });
      if (matched && mounted) {
        showDialog(context: context, builder: (_) => AlertDialog(title: const Text("It's a match! 🎉"), content: Text('You and ${p['name']} liked each other.'), actions: [TextButton(onPressed: () => Navigator.pop(context), child: const Text('OK'))]));
      }
    } catch (e) { if (mounted) toast(context, e); }
  }

  void filters() {
    showModalBottomSheet(context: context, builder: (_) => StatefulBuilder(builder: (c, set) => Padding(padding: const EdgeInsets.all(16), child: Column(mainAxisSize: MainAxisSize.min, children: [
      Text('Age ${ages.start.round()}–${ages.end.round()}'),
      RangeSlider(values: ages, min: 18, max: 80, onChanged: (v) => set(() => ages = v)),
      Text('Max distance ${maxKm.round()} km (needs location)'),
      Slider(value: maxKm, min: 5, max: 500, onChanged: (v) => set(() => maxKm = v)),
      Row(children: [Text('Advanced ${premium ? '' : '(Premium)'}'), const Spacer()]),
      IgnorePointer(ignoring: !premium, child: Opacity(opacity: premium ? 1 : .4, child: Column(children: [
        DropdownButton<String>(isExpanded: true, value: intentionF, items: ['any', 'long-term', 'short-term', 'friends', 'not sure yet'].map((e) => DropdownMenuItem(value: e, child: Text(e))).toList(), onChanged: (v) => set(() => intentionF = v!)),
        SwitchListTile(title: const Text('Photo-verified only'), value: verifiedOnly, onChanged: (v) => set(() => verifiedOnly = v)),
      ]))),
      FilledButton(onPressed: () { Navigator.pop(c); load(); }, child: const Text('Apply')),
    ]))));
  }

  @override
  Widget build(BuildContext context) {
    if (loading) return const Center(child: CircularProgressIndicator());
    final bar = Row(children: [
      IconButton(tooltip: t('filters'), icon: const Icon(Icons.tune), onPressed: filters),
      TextButton.icon(onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const LikesYouScreen())), icon: const Icon(Icons.favorite_border), label: Text(t('likesYou'))),
      const Spacer(),
      IconButton(tooltip: 'Rewind', icon: const Icon(Icons.undo), onPressed: () async { try { await Db.rewind(); load(); } catch (e) { if (mounted) premiumGate(e); } }),
      IconButton(tooltip: 'Boost', icon: const Icon(Icons.bolt), onPressed: () async { try { await Db.boost(); if (mounted) toast(context, 'Boosted for 30 minutes'); } catch (e) { if (mounted) premiumGate(e); } }),
    ]);
    if (queue.isEmpty) return Column(children: [bar, Expanded(child: Center(child: Column(mainAxisSize: MainAxisSize.min, children: [Text(t('noMore')), TextButton(onPressed: load, child: const Text('Refresh'))])))]);
    final p = queue.first;
    final photos = (p['photos'] as List?) ?? [];
    final dist = (me['geohash'] != null && p['geohash'] != null) ? ' · ~${approxKm(me['geohash'], p['geohash'])} km' : '';
    return Column(children: [
      bar,
      if (seen > 0 && seen % Ads.frequency == 0) const AdBanner(),
      Expanded(child: GestureDetector(
        onHorizontalDragEnd: (d) => act((d.primaryVelocity ?? 0) > 0 ? 'like' : 'pass'),
        onTapUp: (d) { if (photos.length > 1) setState(() => photoIdx = (photoIdx + 1) % photos.length); },
        child: Semantics(label: 'Profile of ${p['name']}, ${p['age']}. Swipe right to like, left to pass.', child: Card(
          margin: const EdgeInsets.all(12), clipBehavior: Clip.antiAlias,
          child: Stack(fit: StackFit.expand, children: [
            photos.isNotEmpty ? Image.network(photos[photoIdx % photos.length], fit: BoxFit.cover) : const ColoredBox(color: Colors.grey),
            if (photos.length > 1) Positioned(top: 6, left: 12, right: 12, child: Row(children: [for (var i = 0; i < photos.length; i++) Expanded(child: Container(height: 3, margin: const EdgeInsets.symmetric(horizontal: 2), color: i == photoIdx % photos.length ? Colors.white : Colors.white38))])),
            Positioned(left: 0, right: 0, bottom: 0, child: Container(color: Colors.black54, padding: const EdgeInsets.all(16), child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
              Row(children: [
                Text('${p['name']}, ${p['age']}', style: const TextStyle(color: Colors.white, fontSize: 24, fontWeight: FontWeight.bold)),
                if (p['verifiedPhoto'] == true) const Padding(padding: EdgeInsets.only(left: 6), child: Icon(Icons.verified, color: Colors.lightBlueAccent, semanticLabel: 'Photo verified')),
                if (p['verifiedId'] == true) const Padding(padding: EdgeInsets.only(left: 4), child: Icon(Icons.badge, color: Colors.greenAccent, semanticLabel: 'ID verified')),
              ]),
              Text('${p['discoveryRegion']?['city']} (selected region)$dist · ${p['occupation'] ?? ''}', style: const TextStyle(color: Colors.white70)),
              Text('Looking for: ${p['intention']}${(p['education'] ?? '') != '' ? ' · ${p['education']}' : ''}', style: const TextStyle(color: Colors.white70)),
              if ((p['bio'] ?? '').toString().isNotEmpty) Text(p['bio'], style: const TextStyle(color: Colors.white)),
              if ((p['prompt'] ?? '').toString().isNotEmpty) Text('“${p['prompt']}”', style: const TextStyle(color: Colors.white, fontStyle: FontStyle.italic)),
              Wrap(spacing: 4, children: [for (final i in (p['interests'] as List? ?? [])) Chip(label: Text(i, style: const TextStyle(fontSize: 11)), visualDensity: VisualDensity.compact)]),
            ]))),
            Positioned(top: 4, right: 4, child: PopupMenuButton<String>(iconColor: Colors.white, onSelected: (v) async {
              if (v == 'report') await reportDialog(context, p['uid']);
              if (v == 'block') { await Db.block(p['uid']); setState(() => queue.removeAt(0)); }
            }, itemBuilder: (_) => const [PopupMenuItem(value: 'report', child: Text('Report')), PopupMenuItem(value: 'block', child: Text('Block'))])),
          ]),
        )),
      )),
      Padding(padding: const EdgeInsets.only(bottom: 12), child: Row(mainAxisAlignment: MainAxisAlignment.spaceEvenly, children: [
        IconButton.filledTonal(tooltip: 'Pass', iconSize: 34, onPressed: () => act('pass'), icon: const Icon(Icons.close)),
        IconButton.filledTonal(tooltip: 'Super Like', iconSize: 34, onPressed: () => act('superlike'), icon: const Icon(Icons.star, color: Colors.blue)),
        IconButton.filled(tooltip: 'Like', iconSize: 34, onPressed: () => act('like'), icon: const Icon(Icons.favorite)),
      ])),
    ]);
  }

  void premiumGate(Object e) {
    toast(context, e);
    Navigator.push(context, MaterialPageRoute(builder: (_) => const PremiumScreen()));
  }
}