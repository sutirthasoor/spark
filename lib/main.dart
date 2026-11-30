import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/material.dart';
import 'firebase_options.dart';
import 'screens/auth_screen.dart';
import 'screens/onboarding_screen.dart';
import 'screens/home_screen.dart';
import 'services/strings.dart';
import 'services/db.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await Firebase.initializeApp(options: DefaultFirebaseOptions.currentPlatform);
  await loadLang();
  await loadRegions();
  runApp(const SparkApp());
}

class SparkApp extends StatelessWidget {
  const SparkApp({super.key});
  @override
  Widget build(BuildContext context) => ValueListenableBuilder<String>(
        valueListenable: lang,
        builder: (_, l, __) => MaterialApp(
          title: 'Spark',
          debugShowCheckedModeBanner: false,
          locale: Locale(l),
          supportedLocales: const [Locale('en'), Locale('hi'), Locale('or')],
          localizationsDelegates: const [DefaultMaterialLocalizations.delegate, DefaultWidgetsLocalizations.delegate],
          theme: ThemeData(useMaterial3: true, colorSchemeSeed: const Color(0xFFE8456B)),
          home: const Gate(),
        ),
      );
}

class Gate extends StatelessWidget {
  const Gate({super.key});
  @override
  Widget build(BuildContext context) {
    return StreamBuilder<User?>(
      stream: FirebaseAuth.instance.authStateChanges(),
      builder: (c, s) {
        if (s.connectionState == ConnectionState.waiting) return const _Splash();
        final u = s.data;
        if (u == null) return const AuthScreen();
        return StreamBuilder<DocumentSnapshot<Map<String, dynamic>>>(
          stream: FirebaseFirestore.instance.doc('profiles/${u.uid}').snapshots(),
          builder: (c, p) {
            if (!p.hasData) return const _Splash();
            final d = p.data!.data();
            if (d == null || d['complete'] != true) return const OnboardingScreen();
            if (d['status'] == 'suspended' || d['status'] == 'banned') {
              return AppealScreen(status: d['status']);
            }
            return const HomeScreen();
          },
        );
      },
    );
  }
}

class _Splash extends StatelessWidget {
  const _Splash();
  @override
  Widget build(BuildContext context) =>
      const Scaffold(body: Center(child: CircularProgressIndicator()));
}

class AppealScreen extends StatefulWidget {
  final String status;
  const AppealScreen({super.key, required this.status});
  @override
  State<AppealScreen> createState() => _AppealScreenState();
}

class _AppealScreenState extends State<AppealScreen> {
  final c = TextEditingController();
  bool sent = false;
  @override
  Widget build(BuildContext context) => Scaffold(
        body: SafeArea(child: Padding(padding: const EdgeInsets.all(24), child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
          Text('Your account is ${widget.status}.', style: const TextStyle(fontSize: 20)),
          const SizedBox(height: 12),
          if (!sent) ...[
            TextField(controller: c, maxLines: 4, decoration: const InputDecoration(labelText: 'Appeal – tell us what happened', border: OutlineInputBorder())),
            FilledButton(onPressed: () async { await fs.collection('appeals').add({'uid': uid, 'text': c.text, 'status': 'open', 'at': FieldValue.serverTimestamp()}); setState(() => sent = true); }, child: const Text('Submit appeal')),
          ] else const Text('Appeal submitted. We will review it.'),
          TextButton(onPressed: () => FirebaseAuth.instance.signOut(), child: const Text('Log out')),
        ]))),
      );
}
