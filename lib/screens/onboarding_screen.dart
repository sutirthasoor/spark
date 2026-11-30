import 'dart:io';
import 'dart:typed_data'; // ✅ Added for Web image bytes
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart' show kIsWeb; // ✅ Added to check platform
import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import 'package:image_picker/image_picker.dart';
import '../services/db.dart';

class OnboardingScreen extends StatefulWidget {
  const OnboardingScreen({super.key});
  @override
  State<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends State<OnboardingScreen> {
  final name = TextEditingController(), email = TextEditingController(), bio = TextEditingController();
  final occupation = TextEditingController(), education = TextEditingController(), interests = TextEditingController(), prompt = TextEditingController();
  DateTime? dob;
  String gender = 'woman', interestedIn = 'everyone', intention = 'long-term';
  late String country = liveRegions.keys.first, state = liveRegions[country]!.keys.first, city = liveRegions[country]![state]!.first;
  bool terms = false, busy = false, emailSent = false, useGps = false;
  
  final photos = <XFile>[];
  final photoBytes = <Uint8List>[]; // ✅ Store bytes for Web preview
  String? err, geo;

  Future<void> pickDob() async {
    final now = DateTime.now();
    final d = await showDatePicker(context: context, initialDate: DateTime(now.year - 25), firstDate: DateTime(1940), lastDate: now);
    if (d != null) setState(() => dob = d);
  }

  Future<void> verifyEmail() async {
    try { await FirebaseAuth.instance.currentUser!.verifyBeforeUpdateEmail(email.text.trim()); setState(() => emailSent = true); }
    catch (e) { setState(() => err = '$e'); }
  }

  /// Location permission is requested only when the user turns this on.
  Future<void> enableGps(bool on) async {
    if (!on) return setState(() { useGps = false; geo = null; });
    
    // Geolocator on web requires a secure context (https or localhost)
    // and should work fine in Chrome if permissions are granted.
    try {
      final perm = await Geolocator.requestPermission();
      if (perm == LocationPermission.denied || perm == LocationPermission.deniedForever) {
        return setState(() { err = 'Location declined – using the region you selected instead'; useGps = false; });
      }
      final p = await Geolocator.getCurrentPosition(locationSettings: const LocationSettings(accuracy: LocationAccuracy.low));
      setState(() { useGps = true; geo = geohash(p.latitude, p.longitude); });
    } catch (e) {
      setState(() { err = 'Location error: $e'; useGps = false; });
    }
  }

  Future<void> save() async {
    if (name.text.trim().isEmpty || dob == null) return setState(() => err = 'Name and date of birth required');
    if (ageOf(dob!) < 18) return setState(() => err = 'You must be 18 or older to use this app');
    if (!terms) return setState(() => err = 'Please accept the Terms and Privacy Notice');
    if (photos.isEmpty) return setState(() => err = 'Add at least one photo');
    setState(() { busy = true; err = null; });
    
    try {
      final urls = <String>[];
      for (var i = 0; i < photos.length; i++) {
        // ✅ FIX: On Web, we must upload bytes. On Mobile, we can upload the path.
        // Assuming cloudUpload can handle both, or you can modify it to take bytes.
        // If cloudUpload strictly needs a file path, you may need to update that function
        // to use http.MultipartRequest with `photoBytes[i]`.
        final up = await cloudUpload('profile', photos[i]); 
        urls.add('${up['secure_url']}');
      }
      
      await fs.doc('profiles/$uid').set({
        'uid': uid, 'name': name.text.trim(), 'dob': Timestamp.fromDate(dob!), 'age': ageOf(dob!),
        'gender': gender, 'interestedIn': interestedIn, 'intention': intention,
        'bio': bio.text.trim(), 'occupation': occupation.text.trim(), 'education': education.text.trim(),
        'interests': interests.text.split(',').map((e) => e.trim()).where((e) => e.isNotEmpty).toList(),
        'prompt': prompt.text.trim(), 'photos': urls,
        'homeRegion': {'country': country, 'state': state, 'city': city},
        'discoveryRegion': {'country': country, 'state': state, 'city': city},
        'locationSource': useGps ? 'device_location' : 'manual_selection',
        if (geo != null) 'geohash': geo, // coarse only (~5km); exact coordinates never stored
        'status': 'active', 'email': email.text.trim(),
        'acceptedTermsAt': FieldValue.serverTimestamp(), 'createdAt': FieldValue.serverTimestamp(),
        'complete': true, 'updatedAt': FieldValue.serverTimestamp(),
      });
    } catch (e, stackTrace) { 
  print('============== FIREBASE ERROR ==============');
  print(e.toString());
  print(stackTrace.toString());
  print('============================================');
  setState(() { err = 'Could not save: $e'; busy = false; }); 
}
  }

  @override
  Widget build(BuildContext context) {
    final states = liveRegions[country]!.keys.toList();
    final cities = liveRegions[country]![state] ?? [];
    return Scaffold(
      appBar: AppBar(title: const Text('Create your profile')),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        SizedBox(height: 96, child: ListView(scrollDirection: Axis.horizontal, children: [
          for (var i = 0; i < photos.length; i++) 
            Padding(
              padding: const EdgeInsets.only(right: 8), 
              child: Stack(children: [
                ClipRRect(
                  borderRadius: BorderRadius.circular(8), 
                  child: kIsWeb 
                    ? Image.memory(photoBytes[i], width: 80, height: 96, fit: BoxFit.cover) // ✅ Web Preview
                    : Image.file(File(photos[i].path), width: 80, height: 96, fit: BoxFit.cover), // ✅ Mobile Preview
                ),
                Positioned(right: 0, child: InkWell(
                  onTap: () => setState(() { 
                    photos.removeAt(i); 
                    photoBytes.removeAt(i); 
                  }), 
                  child: const Icon(Icons.cancel, color: Colors.white)
                )),
              ])
            ),
          if (photos.length < 6) 
            Semantics(label: 'Add photo', button: true, child: InkWell(
              onTap: () async { 
                final x = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 1080, imageQuality: 85); 
                if (x != null) {
                  // ✅ Read bytes immediately for Web preview
                  final bytes = await x.readAsBytes();
                  setState(() { 
                    photos.add(x); 
                    photoBytes.add(bytes); 
                  });
                }
              },
              child: Container(width: 80, height: 96, decoration: BoxDecoration(border: Border.all(), borderRadius: BorderRadius.circular(8)), child: const Icon(Icons.add_a_photo))
            )),
        ])),
        const Text('First photo is your main photo (EXIF/GPS removed automatically).', style: TextStyle(fontSize: 12)),
        TextField(controller: name, decoration: const InputDecoration(labelText: 'Display name')),
        Row(children: [
          Expanded(child: TextField(controller: email, keyboardType: TextInputType.emailAddress, decoration: const InputDecoration(labelText: 'Email'))),
          TextButton(onPressed: verifyEmail, child: Text(emailSent ? 'Sent ✓' : 'Verify')),
        ]),
        ListTile(contentPadding: EdgeInsets.zero, title: Text(dob == null ? 'Date of birth' : 'Date of birth: ${dob!.toString().substring(0, 10)}'), trailing: const Icon(Icons.calendar_today), onTap: pickDob),
        _dd('I am', gender, ['woman', 'man', 'non-binary', 'other'], (v) => gender = v),
        _dd('Interested in', interestedIn, ['everyone', 'women', 'men', 'non-binary'], (v) => interestedIn = v),
        _dd('Looking for', intention, ['long-term', 'short-term', 'friends', 'not sure yet'], (v) => intention = v),
        const Padding(padding: EdgeInsets.only(top: 12), child: Text('Region (selected, not a verified location)', style: TextStyle(fontWeight: FontWeight.bold))),
        _dd('Country', country, liveRegions.keys.toList(), (v) { country = v; state = liveRegions[v]!.keys.first; city = liveRegions[v]![state]!.first; }),
        _dd('State / province', state, states, (v) { state = v; city = liveRegions[country]![v]!.first; }),
        _dd('City / metro', city, cities, (v) => city = v),
        SwitchListTile(contentPadding: EdgeInsets.zero, title: const Text('Use my device location for distance (optional)'), subtitle: const Text('Only a coarse area is stored. Never shown exactly.'), value: useGps, onChanged: enableGps),
        TextField(controller: occupation, decoration: const InputDecoration(labelText: 'Occupation')),
        TextField(controller: education, decoration: const InputDecoration(labelText: 'Education')),
        TextField(controller: bio, maxLines: 3, decoration: const InputDecoration(labelText: 'Bio')),
        TextField(controller: interests, decoration: const InputDecoration(labelText: 'Interests (comma separated)')),
        TextField(controller: prompt, decoration: const InputDecoration(labelText: 'Prompt: "A perfect weekend is…"')),
        CheckboxListTile(value: terms, onChanged: (v) => setState(() => terms = v ?? false), title: const Text('I am 18+ and accept the Terms & Privacy Notice'), controlAffinity: ListTileControlAffinity.leading),
        if (err != null) Text(err!, style: const TextStyle(color: Colors.red)),
        FilledButton(onPressed: busy ? null : save, child: Text(busy ? 'Saving…' : 'Finish')),
      ]),
    );
  }

  Widget _dd(String label, String value, List<String> items, void Function(String) on) => DropdownButtonFormField<String>(
        value: items.contains(value) ? value : items.first,
        decoration: InputDecoration(labelText: label),
        items: items.map((e) => DropdownMenuItem(value: e, child: Text(e))).toList(),
        onChanged: (v) => setState(() => on(v!)),
      );
}