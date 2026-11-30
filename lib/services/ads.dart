import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/material.dart';
import 'package:google_mobile_ads/google_mobile_ads.dart';
import 'db.dart';

/// Ads: consent-aware (UMP), labelled, admin-configurable (config/ads), hidden for Premium.
/// NEVER place AdBanner inside chat or the Snap viewer.
class Ads {
  static bool enabled = true;
  static int frequency = 8;
  static String? country;
  static bool premium = false;

  static Future<void> init() async {
    try {
      final c = (await fs.doc('config/ads').get()).data();
      if (c != null) { enabled = c['enabled'] != false; frequency = (c['frequencyCap'] ?? 8) as int; }
      ConsentInformation.instance.requestConsentInfoUpdate(ConsentRequestParameters(), () async {
        await ConsentForm.loadAndShowConsentFormIfRequired((_) {});
        if (await ConsentInformation.instance.canRequestAds()) MobileAds.instance.initialize();
      }, (_) {});
      final u = (await fs.doc('users/$uid').get()).data();
      premium = u?['premium'] == true;
      final p = (await fs.doc('profiles/$uid').get()).data();
      country = p?['homeRegion']?['country'];
      final off = (c?['disabledCountries'] ?? []) as List;
      if (off.contains(country)) enabled = false;
    } catch (_) {}
  }
  static bool get show => enabled && !premium;
}

class AdBanner extends StatefulWidget {
  const AdBanner({super.key});
  @override
  State<AdBanner> createState() => _AdBannerState();
}

class _AdBannerState extends State<AdBanner> {
  BannerAd? ad;
  @override
  void initState() {
    super.initState();
    if (!Ads.show) return;
    ad = BannerAd(
      adUnitId: 'ca-app-pub-3940256099942544/6300978111', // TEST id — replace with your AdMob unit
      size: AdSize.banner,
      request: const AdRequest(),
      listener: BannerAdListener(onAdLoaded: (_) => setState(() {}), onAdFailedToLoad: (a, e) => a.dispose()),
    )..load();
  }
  @override
  void dispose() { ad?.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) {
    if (!Ads.show || ad == null) return const SizedBox();
    return Column(mainAxisSize: MainAxisSize.min, children: [
      const Text('Advertisement', style: TextStyle(fontSize: 10, color: Colors.black54)),
      SizedBox(width: ad!.size.width.toDouble(), height: ad!.size.height.toDouble(), child: AdWidget(ad: ad!)),
    ]);
  }
}
