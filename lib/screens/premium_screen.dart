import 'package:flutter/material.dart';
import 'package:purchases_flutter/purchases_flutter.dart';
import '../services/db.dart';

/// Billing via RevenueCat (wraps Apple/Google billing). Entitlements are written server-side
/// by the revenuecatWebhook Cloud Function, never by the client.
class PremiumScreen extends StatefulWidget {
  const PremiumScreen({super.key});
  @override
  State<PremiumScreen> createState() => _PremiumScreenState();
}

class _PremiumScreenState extends State<PremiumScreen> {
  List<Package> pkgs = [];
  String? msg;
  @override
  void initState() {
    super.initState();
    Purchases.getOfferings().then((o) => setState(() => pkgs = o.current?.availablePackages ?? [])).catchError((e) => setState(() => msg = 'Store not configured yet'));
  }
  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Spark Premium')),
        body: ListView(padding: const EdgeInsets.all(16), children: [
          const ListTile(leading: Icon(Icons.all_inclusive), title: Text('Expanded daily likes')),
          const ListTile(leading: Icon(Icons.favorite), title: Text('See who likes you')),
          const ListTile(leading: Icon(Icons.undo), title: Text('Rewind last swipe')),
          const ListTile(leading: Icon(Icons.bolt), title: Text('Boost your profile')),
          const ListTile(leading: Icon(Icons.star), title: Text('5 Super Likes a day')),
          const ListTile(leading: Icon(Icons.tune), title: Text('Advanced filters')),
          const ListTile(leading: Icon(Icons.block), title: Text('Ad-free')),
          const Text('Snaps stay free for everyone.', style: TextStyle(color: Colors.black54)),
          if (msg != null) Text(msg!),
          for (final p in pkgs)
            Card(child: ListTile(title: Text(p.storeProduct.title), subtitle: Text(p.storeProduct.priceString), trailing: FilledButton(
              onPressed: () async { try { await Purchases.purchasePackage(p); if (mounted) setState(() => msg = 'Thanks! Premium activates in a few seconds.'); } catch (_) {} },
              child: const Text('Subscribe')))),
          TextButton(onPressed: () async { try { await Purchases.restorePurchases(); setState(() => msg = 'Restore requested'); } catch (_) {} }, child: const Text('Restore purchases')),
        ]),
      );
}

class LikesYouScreen extends StatelessWidget {
  const LikesYouScreen({super.key});
  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Likes You')),
        body: FutureBuilder<Map>(
          future: Db.likesYou(),
          builder: (c, s) {
            if (!s.hasData) return const Center(child: CircularProgressIndicator());
            final d = s.data!;
            if (d['premium'] != true) {
              return Center(child: Column(mainAxisSize: MainAxisSize.min, children: [
                Text('${d['count']} people like you', style: const TextStyle(fontSize: 22)),
                const SizedBox(height: 8),
                FilledButton(onPressed: () => Navigator.push(c, MaterialPageRoute(builder: (_) => const PremiumScreen())), child: const Text('Go Premium to see them')),
              ]));
            }
            final list = (d['profiles'] as List);
            return GridView.count(crossAxisCount: 2, padding: const EdgeInsets.all(8), children: [
              for (final p in list)
                Card(clipBehavior: Clip.antiAlias, child: Stack(fit: StackFit.expand, children: [
                  Image.network((p['photos'] as List).first, fit: BoxFit.cover),
                  Positioned(bottom: 0, left: 0, right: 0, child: Container(color: Colors.black54, padding: const EdgeInsets.all(6), child: Text('${p['name']}, ${p['age']}', style: const TextStyle(color: Colors.white)))),
                  Positioned(right: 4, bottom: 36, child: IconButton.filled(icon: const Icon(Icons.favorite), onPressed: () async { final m = await Db.like(p['uid']); if (c.mounted) ScaffoldMessenger.of(c).showSnackBar(SnackBar(content: Text(m ? "It's a match!" : 'Liked'))); })),
                ])),
            ]);
          },
        ),
      );
}
