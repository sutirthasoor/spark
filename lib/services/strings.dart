import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

final lang = ValueNotifier<String>('en');
const _s = <String, Map<String, String>>{
  'en': {'discover': 'Discover', 'matches': 'Matches', 'friends': 'Friends', 'snaps': 'Snaps', 'me': 'Me', 'likesYou': 'Likes You', 'premium': 'Premium', 'filters': 'Filters', 'logout': 'Log out', 'noMore': 'No more profiles in your region', 'language': 'Language'},
  'hi': {'discover': 'खोजें', 'matches': 'मैच', 'friends': 'दोस्त', 'snaps': 'स्नैप', 'me': 'मैं', 'likesYou': 'आपको पसंद', 'premium': 'प्रीमियम', 'filters': 'फ़िल्टर', 'logout': 'लॉग आउट', 'noMore': 'आपके क्षेत्र में और प्रोफ़ाइल नहीं', 'language': 'भाषा'},
  'or': {'discover': 'ଖୋଜନ୍ତୁ', 'matches': 'ମ୍ୟାଚ୍', 'friends': 'ସାଥୀ', 'snaps': 'ସ୍ନାପ୍', 'me': 'ମୁଁ', 'likesYou': 'ଆପଣଙ୍କୁ ପସନ୍ଦ', 'premium': 'ପ୍ରିମିୟମ୍', 'filters': 'ଫିଲ୍ଟର', 'logout': 'ଲଗ୍ ଆଉଟ୍', 'noMore': 'ଆପଣଙ୍କ ଅଞ୍ଚଳରେ ଆଉ ପ୍ରୋଫାଇଲ୍ ନାହିଁ', 'language': 'ଭାଷା'},
};
String t(String k) => _s[lang.value]?[k] ?? _s['en']![k] ?? k;
Future<void> loadLang() async => lang.value = (await SharedPreferences.getInstance()).getString('lang') ?? 'en';
Future<void> setLang(String l) async { lang.value = l; (await SharedPreferences.getInstance()).setString('lang', l); }
