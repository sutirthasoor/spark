import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/material.dart';
import '../services/db.dart';
import 'discovery_screen.dart';

class MatchesScreen extends StatelessWidget {
  const MatchesScreen({super.key});
  @override
  Widget build(BuildContext context) {
    return StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
      stream: fs.collection('matches').where('users', arrayContains: uid).snapshots(),
      builder: (c, s) {
        if (!s.hasData) return const Center(child: CircularProgressIndicator());
        final docs = s.data!.docs.where((d) => d['status'] == 'active').toList();
        if (docs.isEmpty) return const Center(child: Text('No matches yet — keep swiping!'));
        return ListView(children: [
          for (final d in docs)
            FutureBuilder<DocumentSnapshot<Map<String, dynamic>>>(
              future: fs.doc('profiles/${(d['users'] as List).firstWhere((u) => u != uid)}').get(),
              builder: (c, p) {
                final pr = p.data?.data();
                if (pr == null) return const SizedBox();
                return ListTile(
                  leading: CircleAvatar(backgroundImage: (pr['photos'] as List).isNotEmpty ? NetworkImage(pr['photos'][0]) : null),
                  title: Text(pr['name']),
                  subtitle: Text(d['lastMessage'] == '' ? 'Say hello 👋' : d['lastMessage'], maxLines: 1, overflow: TextOverflow.ellipsis),
                  onTap: () => Navigator.push(c, MaterialPageRoute(builder: (_) => ChatScreen(matchId: d.id, other: pr))),
                );
              },
            )
        ]);
      },
    );
  }
}

class ChatScreen extends StatefulWidget {
  final String matchId;
  final Map<String, dynamic> other;
  const ChatScreen({super.key, required this.matchId, required this.other});
  @override
  State<ChatScreen> createState() => _ChatScreenState();
}

class _ChatScreenState extends State<ChatScreen> {
  final ctl = TextEditingController();
  @override
  Widget build(BuildContext context) {
    final ouid = widget.other['uid'] as String;
    return Scaffold(
      appBar: AppBar(title: Text(widget.other['name']), actions: [
        PopupMenuButton<String>(
          onSelected: (v) async {
            if (v == 'unmatch') { await Db.unmatch(widget.matchId); if (context.mounted) Navigator.pop(context); }
            if (v == 'block') { await Db.block(ouid); if (context.mounted) Navigator.pop(context); }
            if (v == 'report') await reportDialog(context, ouid, type: 'chat');
            if (v == 'friend') { await Db.sendFriendRequest(ouid); if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Friend request sent'))); }
          },
          itemBuilder: (_) => const [
            PopupMenuItem(value: 'friend', child: Text('Send friend request (for Snaps)')),
            PopupMenuItem(value: 'unmatch', child: Text('Unmatch')),
            PopupMenuItem(value: 'report', child: Text('Report')),
            PopupMenuItem(value: 'block', child: Text('Block')),
          ],
        ),
      ]),
      body: Column(children: [
        Expanded(
          // Firestore snapshots = real-time, persisted, auto-reconnecting.  No ads here by design.
          child: StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
            stream: fs.collection('matches/${widget.matchId}/messages').orderBy('at', descending: true).limit(100).snapshots(),
            builder: (c, s) {
              if (!s.hasData) return const Center(child: CircularProgressIndicator());
              return ListView(reverse: true, children: [
                for (final m in s.data!.docs)
                  Builder(builder: (_) {
                    final readBy = List.from(m['readBy'] ?? []);
                    if (m['sender'] != uid && !readBy.contains(uid)) Db.markRead(m.reference);
                    return Align(
                    alignment: m['sender'] == uid ? Alignment.centerRight : Alignment.centerLeft,
                    child: Container(
                      margin: const EdgeInsets.all(6),
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(color: m['sender'] == uid ? Theme.of(c).colorScheme.primaryContainer : Colors.grey.shade200, borderRadius: BorderRadius.circular(12)),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                        Text(m['text']),
                        Text('${m['at'] == null ? '' : (m['at'] as Timestamp).toDate().toString().substring(11, 16)}${m['sender'] == uid ? (readBy.length > 1 ? '  ✓✓ read' : '  ✓ delivered') : ''}', style: const TextStyle(fontSize: 10, color: Colors.black54)),
                      ]),
                    ),
                  );
                  })
              ]);
            },
          ),
        ),
        Padding(
          padding: const EdgeInsets.all(8),
          child: Row(children: [
            Expanded(child: TextField(controller: ctl, decoration: const InputDecoration(hintText: 'Message', border: OutlineInputBorder()))),
            IconButton(
                icon: const Icon(Icons.send),
                onPressed: () async {
                  final t = ctl.text.trim();
                  if (t.isEmpty) return;
                  ctl.clear();
                  await Db.sendMessage(widget.matchId, t);
                }),
          ]),
        ),
      ]),
    );
  }
}
