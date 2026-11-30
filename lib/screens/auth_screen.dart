import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'home_screen.dart'; // Make sure this import path matches your project

/// Email & Password login (temporarily replacing Phone OTP).
class AuthScreen extends StatefulWidget {
  const AuthScreen({super.key});
  @override
  State<AuthScreen> createState() => _AuthScreenState();
}

class _AuthScreenState extends State<AuthScreen> {
  final email = TextEditingController();
  final password = TextEditingController();
  bool busy = false;
  String? err;
  bool isLogin = true; // Toggle between Log In and Sign Up

  Future<void> submit() async {
    final e = email.text.trim();
    final p = password.text.trim();

    if (e.isEmpty || p.isEmpty) {
      return setState(() => err = 'Please enter both email and password');
    }

    setState(() {
      busy = true;
      err = null;
    });

    try {
      if (isLogin) {
        // Log In
        await FirebaseAuth.instance.signInWithEmailAndPassword(
          email: e,
          password: p,
        );
      } else {
        // Sign Up
        await FirebaseAuth.instance.createUserWithEmailAndPassword(
          email: e,
          password: p,
        );
      }

      // On success, navigate to Home
      if (mounted) {
        Navigator.pushReplacement(
          context,
          MaterialPageRoute(builder: (_) => const HomeScreen()), 
          // If your app uses OnboardingScreen first, change HomeScreen to OnboardingScreen
        );
      }
    } on FirebaseAuthException catch (ex) {
      String message = ex.message ?? 'An error occurred';
      if (ex.code == 'user-not-found') message = 'No user found for that email.';
      if (ex.code == 'wrong-password') message = 'Wrong password provided.';
      if (ex.code == 'email-already-in-use') message = 'Account already exists.';
      if (ex.code == 'invalid-email') message = 'The email address is badly formatted.';
      
      setState(() {
        err = message;
        busy = false;
      });
    } catch (ex) {
      setState(() {
        err = 'Something went wrong.';
        busy = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                // Header exactly as before
                Icon(Icons.favorite, size: 64, color: Theme.of(context).colorScheme.primary),
                const SizedBox(height: 8),
                const Text('Spark', style: TextStyle(fontSize: 32, fontWeight: FontWeight.bold)),
                const Text('18+ only. Meet people in your region.', style: TextStyle(color: Colors.grey)),
                const SizedBox(height: 32),

                // Email input
                TextField(
                  controller: email,
                  keyboardType: TextInputType.emailAddress,
                  decoration: const InputDecoration(
                    labelText: 'Email',
                    border: OutlineInputBorder(),
                    prefixIcon: Icon(Icons.email_outlined),
                  ),
                ),
                const SizedBox(height: 16),

                // Password input
                TextField(
                  controller: password,
                  obscureText: true,
                  decoration: const InputDecoration(
                    labelText: 'Password',
                    border: OutlineInputBorder(),
                    prefixIcon: Icon(Icons.lock_outline),
                  ),
                ),

                // Error message
                if (err != null)
                  Padding(
                    padding: const EdgeInsets.only(top: 12),
                    child: Text(
                      err!,
                      style: const TextStyle(color: Colors.red, fontSize: 13),
                      textAlign: TextAlign.center,
                    ),
                  ),

                const SizedBox(height: 24),

                // Submit Button
                SizedBox(
                  width: double.infinity,
                  height: 50,
                  child: FilledButton(
                    onPressed: busy ? null : submit,
                    child: Text(busy ? 'Please wait…' : (isLogin ? 'Log In' : 'Sign Up')),
                  ),
                ),
                const SizedBox(height: 12),

                // Toggle Login/Signup
                TextButton(
                  onPressed: busy ? null : () {
                    setState(() {
                      isLogin = !isLogin;
                      err = null;
                    });
                  },
                  child: Text(
                    isLogin ? "Don't have an account? Sign Up" : "Already have an account? Log In",
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  @override
  void dispose() {
    email.dispose();
    password.dispose();
    super.dispose();
  }
}