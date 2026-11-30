import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/material.dart';
import 'package:purchases_flutter/purchases_flutter.dart';
import '../services/ads.dart';
import '../services/db.dart';
import '../services/strings.dart';
import 'discovery_screen.dart';
import 'matches_screen.dart';
import 'friends_screen.dart';
import 'snaps_screen.dart';
import 'profile_screen.dart';

const revenueCatKey = 'YOUR_REVENUECAT_PUBLIC_SDK_KEY';

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});
  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  int i = 0;
  @override
  void initState() {
    super.initState();
    _setup();
  }

  Future<void> _setup() async {
    Ads.init();
    try {
      await Purchases.configure(PurchasesConfiguration(revenueCatKey)..appUserID = uid);
    } catch (_) {}
    try {
      final m = FirebaseMessaging.instance;
      await m.requestPermission();
      final tk = await m.getToken();
      if (tk != null) await fs.doc('users/$uid').set({'fcmToken': tk}, SetOptions(merge: true));
      m.onTokenRefresh.listen((t) => fs.doc('users/$uid').set({'fcmToken': t}, SetOptions(merge: true)));
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    final pages = const [DiscoveryScreen(), MatchesScreen(), FriendsScreen(), SnapsScreen(), ProfileScreen()];
    return ValueListenableBuilder<String>(
      valueListenable: lang,
      builder: (_, __, ___) => Scaffold(
        body: SafeArea(child: Column(children: [
          // Admin-published announcements (CMS)
          StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
            stream: fs.collection('cms').where('type', isEqualTo: 'announcement').where('published', isEqualTo: true).limit(1).snapshots(),
            builder: (c, s) => (s.data?.docs.isEmpty ?? true) ? const SizedBox() : Container(width: double.infinity, color: Colors.blue.shade50, padding: const EdgeInsets.all(8), child: Text(s.data!.docs.first['title'], textAlign: TextAlign.center)),
          ),
          Expanded(child: pages[i]),
        ])),
        bottomNavigationBar: NavigationBar(
          selectedIndex: i,
          onDestinationSelected: (v) => setState(() => i = v),
          destinations: [
            NavigationDestination(icon: const Icon(Icons.explore), label: t('discover')),
            NavigationDestination(icon: const Icon(Icons.chat_bubble), label: t('matches')),
            NavigationDestination(icon: const Icon(Icons.people), label: t('friends')),
            NavigationDestination(icon: const Icon(Icons.photo_camera), label: t('snaps')),
            NavigationDestination(icon: const Icon(Icons.person), label: t('me')),
          ],
        ),
      ),
    );
  }
}
