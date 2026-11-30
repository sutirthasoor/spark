import 'dart:async';
import 'dart:io';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:video_player/video_player.dart';
import '../services/db.dart';
import 'discovery_screen.dart';

/// Private ephemeral Snaps. Defaults: unopened expires 24h; photo view-once (maxViews=1).
const snapExpiryHours = 24;
const snapViewSeconds = 10;
const snapMaxViews = 1;
const snapMaxVideoSeconds = 30; // set 2 if you approve a replay policy

class SnapsScreen extends StatefulWidget {
  const SnapsScreen({super.key});
  @override
  State<SnapsScreen> createState() => _SnapsScreenState();
}

class _SnapsScreenState extends State<SnapsScreen> {
  Future<void> compose() async {
    final kind = await showModalBottomSheet<String>(context: context, builder: (c) => SafeArea(child: Column(mainAxisSize: MainAxisSize.min, children: [
      ListTile(leading: const Icon(Icons.photo_camera), title: const Text('Take photo'), onTap: () => Navigator.pop(c, 'photo-cam')),
      ListTile(leading: const Icon(Icons.videocam), title: const Text('Record video (max 30s)'), onTap: () => Navigator.pop(c, 'video-cam')),
      ListTile(leading: const Icon(Icons.photo_library), title: const Text('Choose photo'), onTap: () => Navigator.pop(c, 'photo-gal')),
      ListTile(leading: const Icon(Icons.video_library), title: const Text('Choose video'), onTap: () => Navigator.pop(c, 'video-gal')),
    ])));
    if (kind == null) return;
    final isVideo = kind.startsWith('video');
    final src = kind.endsWith('cam') ? ImageSource.camera : ImageSource.gallery;
    final x = isVideo ? await ImagePicker().pickVideo(source: src, maxDuration: const Duration(seconds: snapMaxVideoSeconds)) : await ImagePicker().pickImage(source: src, maxWidth: 1080, imageQuality: 80);
    if (x == null || !mounted) return;
    final fr = await fs.collection('friendships').where('users', arrayContains: uid).get();
    final friendIds = fr.docs.map((d) => (d['users'] as List).firstWhere((u) => u != uid) as String).toList();
    if (friendIds.isEmpty) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Add a friend first — Snaps go to accepted friends only')));
      return;
    }
    final names = <String, String>{};
    for (final id in friendIds) { names[id] = (await fs.doc('profiles/$id').get())['name']; }
    final selected = <String>{};
    final caption = TextEditingController();
    if (!mounted) return;
    final ok = await showDialog<bool>(
        context: context,
        builder: (_) => StatefulBuilder(
            builder: (c, set) => AlertDialog(
                  title: const Text('Send Snap to…'),
                  content: SingleChildScrollView(
                      child: Column(mainAxisSize: MainAxisSize.min, children: [
                    TextField(controller: caption, decoration: const InputDecoration(labelText: 'Caption')),
                    for (final id in friendIds)
                      CheckboxListTile(value: selected.contains(id), title: Text(names[id]!), onChanged: (v) => set(() => v! ? selected.add(id) : selected.remove(id))),
                  ])),
                  actions: [TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Cancel')), FilledButton(onPressed: selected.isEmpty ? null : () => Navigator.pop(c, true), child: const Text('Send'))],
                )));
    if (ok != true) return;
    final ref = fs.collection('snaps').doc();
    final ext = isVideo ? 'mp4' : 'jpg';
    await cloudUpload('snap', x.path, snapId: ref.id, video: isVideo);
    final now = DateTime.now();
    final b = fs.batch();
    b.set(ref, {
      'sender': uid,
      'recipients': selected.toList(),
      'mediaPath': 'snaps/${ref.id}/media', // Cloudinary asset is derived server-side from the snap id
      'mediaType': isVideo ? 'video' : 'photo',
      'caption': caption.text.trim(),
      'createdAt': FieldValue.serverTimestamp(),
      'status': 'sent',
    });
    for (final r in selected) {
      b.set(ref.collection('recipients').doc(r), {
        'state': 'delivered',
        'viewCount': 0,
        'maxViews': snapMaxViews,
        'expiresAt': Timestamp.fromDate(now.add(const Duration(hours: snapExpiryHours))),
      });
    }
    await b.commit();
    if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Snap sent')));
  }

  Future<void> open(String snapId, Map<String, dynamic> snap) async {
    Map v;
    try { v = await Db.openSnap(snapId); } catch (_) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('This Snap has expired or was already viewed')));
      return;
    }
    if (!mounted) return;
    await Navigator.of(context, rootNavigator: true).push(MaterialPageRoute(builder: (_) => SnapViewer(data: v, snapId: snapId, sender: snap['sender'])));
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      floatingActionButton: FloatingActionButton.extended(onPressed: compose, icon: const Icon(Icons.send), label: const Text('New Snap')),
      body: ListView(children: [
        const Padding(padding: EdgeInsets.all(12), child: Text('Inbox', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 18))),
        const Padding(padding: EdgeInsets.symmetric(horizontal: 12), child: Text('Snaps are private and expire, but screenshots or external recording can’t be prevented.', style: TextStyle(fontSize: 12, color: Colors.black54))),
        StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
          stream: fs.collection('snaps').where('recipients', arrayContains: uid).snapshots(),
          builder: (c, s) => Column(children: [
            for (final d in s.data?.docs ?? [])
              StreamBuilder<DocumentSnapshot<Map<String, dynamic>>>(
                stream: fs.doc('snaps/${d.id}/recipients/$uid').snapshots(),
                builder: (c, r) {
                  final st = r.data?.data();
                  if (st == null) return const SizedBox();
                  final dead = st['state'] == 'expired' || (st['viewCount'] ?? 0) >= (st['maxViews'] ?? 1) || DateTime.now().isAfter((st['expiresAt'] as Timestamp).toDate());
                  if (dead) return const SizedBox(); // hidden from normal access once expired / viewed
                  return ListTile(leading: const Icon(Icons.mark_email_unread, color: Colors.pink), title: const Text('New Snap'), subtitle: const Text('Tap to view'), onTap: () => open(d.id, d.data()));
                },
              )
          ]),
        ),
        const Padding(padding: EdgeInsets.all(12), child: Text('Sent', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 18))),
        StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
          stream: fs.collection('snaps').where('sender', isEqualTo: uid).snapshots(),
          builder: (c, s) => Column(children: [
            for (final d in s.data?.docs ?? [])
              ListTile(
                leading: const Icon(Icons.outbox),
                title: Text('To ${(d['recipients'] as List).length} friend(s)'),
                subtitle: StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
                    stream: d.reference.collection('recipients').snapshots(),
                    builder: (c, r) => Text((r.data?.docs.map((x) => x['state']).join(', ')) ?? '')),
                trailing: IconButton(icon: const Icon(Icons.delete_outline), tooltip: 'Unsend', onPressed: () async {
                  await api('deleteSnap', {'snapId': d.id}); // sender unsend (server removes media + docs)
                }),
              )
          ]),
        ),
      ]),
    );
  }
}

class SnapViewer extends StatefulWidget {
  final Map data; final String snapId, sender;
  const SnapViewer({super.key, required this.data, required this.snapId, required this.sender});
  @override
  State<SnapViewer> createState() => _SnapViewerState();
}

class _SnapViewerState extends State<SnapViewer> {
  VideoPlayerController? vc;
  Timer? timer;
  @override
  void initState() {
    super.initState();
    if (widget.data['mediaType'] == 'video') {
      vc = VideoPlayerController.networkUrl(Uri.parse(widget.data['url']))..initialize().then((_) { setState(() {}); vc!.play(); });
    }
    timer = Timer(Duration(seconds: widget.data['seconds'] ?? 10), () { if (mounted) Navigator.of(context).maybePop(); });
  }
  @override
  void dispose() { timer?.cancel(); vc?.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) => Scaffold(
        backgroundColor: Colors.black, // never show ads in the Snap viewer
        appBar: AppBar(backgroundColor: Colors.black, foregroundColor: Colors.white, actions: [
          IconButton(icon: const Icon(Icons.flag), tooltip: 'Report Snap', onPressed: () => reportDialog(context, widget.sender, type: 'snap', ref: widget.snapId)),
        ]),
        body: Stack(fit: StackFit.expand, children: [
          vc != null ? (vc!.value.isInitialized ? Center(child: AspectRatio(aspectRatio: vc!.value.aspectRatio, child: VideoPlayer(vc!))) : const Center(child: CircularProgressIndicator())) : Image.network(widget.data['url'], fit: BoxFit.contain),
          if ((widget.data['caption'] ?? '') != '') Positioned(bottom: 40, left: 0, right: 0, child: Container(color: Colors.black54, padding: const EdgeInsets.all(8), child: Text(widget.data['caption'], textAlign: TextAlign.center, style: const TextStyle(color: Colors.white, fontSize: 18)))),
        ]),
      );
}
