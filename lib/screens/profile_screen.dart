import 'dart:io';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import 'package:image_picker/image_picker.dart';
import '../services/db.dart';
import '../services/strings.dart';
import 'premium_screen.dart';

class ProfileScreen extends StatelessWidget {
  const ProfileScreen({super.key});
  @override
  Widget build(BuildContext context) {
    return StreamBuilder<DocumentSnapshot<Map<String, dynamic>>>(
      stream: fs.doc('profiles/$uid').snapshots(),
      builder: (c, s) {
        final p = s.data?.data();
        if (p == null) return const SizedBox();
        final photos = List<String>.from(p['photos'] ?? []);
        return ListView(padding: const EdgeInsets.all(16), children: [
          Center(child: Text('${p['name']}, ${p['age']}', style: const TextStyle(fontSize: 22, fontWeight: FontWeight.bold))),
          Wrap(alignment: WrapAlignment.center, spacing: 6, children: [
            if (p['verifiedPhoto'] == true) const Chip(avatar: Icon(Icons.verified, size: 16), label: Text('Photo verified')),
            if (p['verifiedId'] == true) const Chip(avatar: Icon(Icons.badge, size: 16), label: Text('ID verified')),
          ]),
          const SizedBox(height: 8),
          const Text('Photos (long-press to make main)', style: TextStyle(fontWeight: FontWeight.bold)),
          SizedBox(height: 96, child: ListView(scrollDirection: Axis.horizontal, children: [
            for (var i = 0; i < photos.length; i++) Padding(padding: const EdgeInsets.only(right: 8), child: GestureDetector(
              onLongPress: () { final l = [...photos]; l.insert(0, l.removeAt(i)); fs.doc('profiles/$uid').update({'photos': l}); },
              child: Stack(children: [
                ClipRRect(borderRadius: BorderRadius.circular(8), child: Image.network(photos[i], width: 80, height: 96, fit: BoxFit.cover)),
                if (photos.length > 1) Positioned(right: 0, child: InkWell(onTap: () { final l = [...photos]..removeAt(i); fs.doc('profiles/$uid').update({'photos': l}); }, child: const Icon(Icons.cancel, color: Colors.white))),
              ]))),
            if (photos.length < 6) InkWell(
              onTap: () async {
                final x = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 1080, imageQuality: 85);
                if (x == null) return;
                final up = await cloudUpload('profile', x.path);
                await fs.doc('profiles/$uid').update({'photos': FieldValue.arrayUnion(['${up['secure_url']}'])});
              },
              child: Container(width: 80, height: 96, decoration: BoxDecoration(border: Border.all(), borderRadius: BorderRadius.circular(8)), child: const Icon(Icons.add_a_photo))),
          ])),
          const Divider(),
          const Text('Discovery region', style: TextStyle(fontWeight: FontWeight.bold)),
          _Region(current: Map<String, dynamic>.from(p['discoveryRegion'])),
          SwitchListTile(
            contentPadding: EdgeInsets.zero, title: const Text('Use device location for distance'), value: p['locationSource'] == 'device_location',
            onChanged: (on) async {
              if (on) {
                final perm = await Geolocator.requestPermission();
                if (perm == LocationPermission.denied || perm == LocationPermission.deniedForever) return;
                final pos = await Geolocator.getCurrentPosition(locationSettings: const LocationSettings(accuracy: LocationAccuracy.low));
                await fs.doc('profiles/$uid').update({'geohash': geohash(pos.latitude, pos.longitude), 'locationSource': 'device_location'});
              } else {
                await fs.doc('profiles/$uid').update({'geohash': FieldValue.delete(), 'locationSource': 'manual_selection'});
              }
            }),
          const Divider(),
          Card(color: Colors.amber.shade50, child: ListTile(leading: const Icon(Icons.workspace_premium), title: Text(t('premium')), subtitle: const Text('Likes You, rewind, boost, advanced filters, ad-free'), trailing: const Icon(Icons.chevron_right), onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const PremiumScreen())))),
          ListTile(
            leading: const Icon(Icons.verified_user), title: const Text('Get photo-verified'),
            subtitle: Text(p['verifiedPhoto'] == true ? 'Verified' : 'Take a selfie – a moderator will review it'),
            onTap: () async {
              final x = await ImagePicker().pickImage(source: ImageSource.camera, preferredCameraDevice: CameraDevice.front, maxWidth: 1080);
              if (x == null) return;
              await cloudUpload('selfie', x.path);
              await fs.doc('verifications/$uid').set({'uid': uid, 'type': 'photo', 'status': 'pending', 'at': FieldValue.serverTimestamp()});
              if (c.mounted) ScaffoldMessenger.of(c).showSnackBar(const SnackBar(content: Text('Submitted for review')));
            }),
          ExpansionTile(leading: const Icon(Icons.notifications), title: const Text('Notifications'), children: [
            for (final k in ['match', 'like', 'chat', 'friend', 'snap', 'service'])
              StreamBuilder<DocumentSnapshot<Map<String, dynamic>>>(
                stream: fs.doc('users/$uid').snapshots(),
                builder: (c, u) => SwitchListTile(title: Text(k[0].toUpperCase() + k.substring(1)), value: (u.data?.data()?['notifPrefs']?[k] ?? true) == true, onChanged: (v) => Db.setNotifPref(k, v))),
          ]),
          ListTile(leading: const Icon(Icons.language), title: Text(t('language')), trailing: DropdownButton<String>(value: lang.value, items: const [DropdownMenuItem(value: 'en', child: Text('English')), DropdownMenuItem(value: 'hi', child: Text('हिन्दी')), DropdownMenuItem(value: 'or', child: Text('ଓଡ଼ିଆ'))], onChanged: (v) => setLang(v!))),
          ListTile(leading: const Icon(Icons.logout), title: Text(t('logout')), onTap: () => FirebaseAuth.instance.signOut()),
          ListTile(
            leading: const Icon(Icons.delete_forever, color: Colors.red), title: const Text('Delete account', style: TextStyle(color: Colors.red)),
            onTap: () async {
              final ok = await showDialog<bool>(context: context, builder: (_) => AlertDialog(title: const Text('Delete account?'), content: const Text('Your profile, matches and media will be permanently erased.'), actions: [TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Cancel')), TextButton(onPressed: () => Navigator.pop(context, true), child: const Text('Delete'))]));
              if (ok == true) { await fs.doc('profiles/$uid').update({'status': 'deletion_requested'}); await FirebaseAuth.instance.signOut(); }
            }),
        ]);
      },
    );
  }
}

class _Region extends StatefulWidget {
  final Map<String, dynamic> current;
  const _Region({required this.current});
  @override
  State<_Region> createState() => _RegionState();
}

class _RegionState extends State<_Region> {
  late String country = widget.current['country'], state = widget.current['state'], city = widget.current['city'];
  @override
  Widget build(BuildContext context) {
    final cs = liveRegions.containsKey(country) ? country : liveRegions.keys.first;
    final states = liveRegions[cs]!.keys.toList();
    final st = states.contains(state) ? state : states.first;
    final cities = liveRegions[cs]![st]!;
    final ct = cities.contains(city) ? city : cities.first;
    DropdownButton<String> dd(String v, List<String> items, void Function(String) f) => DropdownButton<String>(isExpanded: true, value: v, items: items.map((e) => DropdownMenuItem(value: e, child: Text(e))).toList(), onChanged: (x) => setState(() => f(x!)));
    return Column(children: [
      dd(cs, liveRegions.keys.toList(), (v) { country = v; state = liveRegions[v]!.keys.first; city = liveRegions[v]![state]!.first; }),
      dd(st, states, (v) { country = cs; state = v; city = liveRegions[cs]![v]!.first; }),
      dd(ct, cities, (v) { country = cs; state = st; city = v; }),
      FilledButton(
        onPressed: () async {
          final last = await fs.collection('region_changes').where('uid', isEqualTo: uid).get();
          final recent = last.docs.where((d) => DateTime.now().difference((d['at'] as Timestamp).toDate()).inHours < 24).length;
          if (recent >= 3) { if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Region change limit reached (3/day)'))); return; }
          final r = {'country': cs, 'state': st, 'city': ct};
          await fs.doc('profiles/$uid').update({'discoveryRegion': r});
          await fs.collection('region_changes').add({'uid': uid, ...r, 'at': Timestamp.now()});
          if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Discovery region updated')));
        },
        child: const Text('Save discovery region'),
      ),
    ]);
  }
}
