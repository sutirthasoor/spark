import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/foundation.dart';

/// Web config is from your Firebase project (blog-app-55355).
/// For Android/iOS run `flutterfire configure --project=blog-app-55355`
/// which will overwrite this file with all platform configs.
class DefaultFirebaseOptions {
  static FirebaseOptions get currentPlatform {
    if (kIsWeb) return web;
    // Android/iOS: register apps in Firebase console, then run flutterfire configure.
    return web;
  }

  static const FirebaseOptions web = FirebaseOptions(
    apiKey: 'AIzaSyBaZFjbTWUdIZktZkqmtu1dvmoHMYygMew',
    authDomain: 'blog-app-55355.firebaseapp.com',
    projectId: 'blog-app-55355',
    storageBucket: 'blog-app-55355.firebasestorage.app',
    messagingSenderId: '170320183967',
    appId: '1:170320183967:web:0225aad733b3894fd698aa',
    measurementId: 'G-NJKVDJN5TV',
  );
}
