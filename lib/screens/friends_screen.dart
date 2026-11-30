import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/material.dart';
import '../services/db.dart';
import 'discovery_screen.dart';

class FriendsScreen extends StatelessWidget {
  const FriendsScreen({super.key});

  Widget _person(String id, Widget Function(Map<String, dynamic>) builder) =>
      FutureBuilder<DocumentSnapshot<Map<String, dynamic>>>(
          future: fs.doc('profiles/$id').get(),
          builder: (c, s) => s.data?.data() == null ? const SizedBox() : builder(s.data!.data()!));

  @override
  Widget build(BuildContext context) {
    return ListView(children: [
      const Padding(padding: EdgeInsets.all(12), child: Text('Friend requests', style: TextStyle(fontWeight: FontWeight.bold))),
      StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
        stream: fs.collection('friend_requests').where('to', isEqualTo: uid).where('status', isEqualTo: 'pending').snapshots(),
        builder: (c, s) => Column(children: [
          for (final d in s.data?.docs ?? [])
            _person(d['from'], (p) => ListTile(
                  title: Text(p['name']),
                  trailing: Row(mainAxisSize: MainAxisSize.min, children: [
                    IconButton(icon: const Icon(Icons.check, color: Colors.green), onPressed: () => Db.acceptFriend(d['from'])),
                    IconButton(icon: const Icon(Icons.close, color: Colors.red), onPressed: () => Db.declineFriend(d['from'])),
                  ]),
                ))
        ]),
      ),
      const Padding(padding: EdgeInsets.all(12), child: Text('Friends', style: TextStyle(fontWeight: FontWeight.bold))),
      StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
        stream: fs.collection('friendships').where('users', arrayContains: uid).snapshots(),
        builder: (c, s) {
          final docs = s.data?.docs ?? [];
          if (docs.isEmpty) return const Padding(padding: EdgeInsets.all(16), child: Text('No friends yet. Send a request from a match chat.'));
          return Column(children: [
            for (final d in docs)
              _person((d['users'] as List).firstWhere((u) => u != uid), (p) => ListTile(
                    leading: CircleAvatar(backgroundImage: (p['photos'] as List).isNotEmpty ? NetworkImage(p['photos'][0]) : null),
                    title: Text(p['name']),
                    trailing: PopupMenuButton<String>(
                      onSelected: (v) async {
                        if (v == 'remove') await Db.removeFriend(p['uid']);
                        if (v == 'block') await Db.block(p['uid']);
                        if (v == 'report') await reportDialog(context, p['uid']);
                      },
                      itemBuilder: (_) => const [PopupMenuItem(value: 'remove', child: Text('Remove')), PopupMenuItem(value: 'report', child: Text('Report')), PopupMenuItem(value: 'block', child: Text('Block'))],
                    ),
                  ))
          ]);
        },
      ),
    ]);
  }
}
