# Spark – Dating & Social Connection Platform
Flutter app + Express.js server (Firebase Admin SDK) + React admin portal. Firebase project: `blog-app-55355`.

## Structure
- `lib/` Flutter app (Android/iOS)  - `server/` Express.js API + listeners + schedulers (Node 20+)  - `admin/` React admin (Vite+Tailwind)
- `firestore.rules`, `storage.rules`, `firestore.indexes.json`, `firebase.json`, `scripts/setAdmin.js`

## Setup
1. Firebase console: enable Auth (**Phone** + **Email/Password** for admins), Firestore and Cloud Messaging (all work on the free Spark plan). **No Firebase Storage** - files live on Cloudinary (free plan). (Blaze plan is no longer required for Functions; you host the server yourself.)
2. Flutter: `flutter create . --platforms=android,ios` then `flutterfire configure --project=blog-app-55355`, `flutter pub get`.
   Android: add SHA-1/256 to Firebase, location+camera permissions. iOS: push capability + APNs key, Info.plist strings for camera/photos/location.
3. Backend:
   `firebase deploy --only firestore` (rules + indexes), then
   `cd server && cp .env.example .env` (set the service-account path, the 3 `CLOUDINARY_*` values from your Cloudinary dashboard, `REVENUECAT_AUTH`, `CORS_ORIGINS`), `npm i && npm start`.
   Host it anywhere Node 20+ runs (VPS, Render, Railway, Fly) behind HTTPS. Run **one** instance with `RUN_BACKGROUND=true`
   (it runs the Firestore listeners and cron workers); extra instances should set `RUN_BACKGROUND=false`.
   Point the apps at it: Flutter `--dart-define=API_BASE=https://api.example.com`, admin `VITE_API_BASE` (see `admin/.env.example`).
4. Admin: create an admin user in Firebase Auth, then
   `GOOGLE_APPLICATION_CREDENTIALS=key.json node scripts/setAdmin.js you@email.com`
   `cd admin && npm i && npm run build && firebase deploy --only hosting`   (dev: `npm run dev`)
5. Billing: create a RevenueCat project (Apple + Google), put the public SDK key in `lib/screens/home_screen.dart`,
   set webhook -> `https://<your-server>/webhooks/revenuecat` with header `Authorization: Bearer <secret>`,
   and set `REVENUECAT_AUTH` in `server/.env`. Create matching plans in Admin > Subscriptions.
6. Ads: replace the AdMob TEST ids (`lib/services/ads.dart`, AndroidManifest/Info.plist app id) with yours.

## Feature map (SRS)
| SRS area | Where |
|---|---|
| Phone OTP, email verify, 18+ (server-enforced in rules), consent | auth_screen, onboarding, firestore.rules |
| Region hierarchy, home vs discovery, manual/GPS(coarse geohash), change limit | onboarding, profile_screen, db.dart, admin/Regions |
| Profiles: multi-photo, reorder, prompts, EXIF stripped by re-encode | onboarding, profile_screen |
| Discovery, filters (age/distance + Premium advanced), pass/like/Super Like, boost, rewind, Likes You | discovery_screen, `POST /api/swipe, rewind, boost, likesYou` |
| Server-enforced daily like & Super Like quotas, single match, block checks | `/api/swipe` |
| Chat: realtime, read receipts, unmatch/block/report, push | matches_screen, `listeners.js` |
| Friends (separate from matches), rate-limited | friends_screen, `/api/friendRequest` |
| Snaps: photo+video(30s), view-once, 24h expiry, signed 60s URLs, unsend, report, retention, purge worker | snaps_screen, `/api/getSnapUrl`, `listeners.js` (snap checks), `workers.js` (snapWorker) |
| Push (FCM/APNs) with per-type prefs, generic Snap previews | home_screen, profile_screen, server |
| Premium via RevenueCat + webhook + reconcile; ads (AdMob+UMP consent, labelled, never in chat/Snaps) | premium_screen, ads.dart, server |
| Verification (photo selfie review, ID via provider ref), badges | profile_screen, admin/Verification |
| Reports, auto keyword scan, moderation queue, actions, appeals, evidence access logging | admin/Moderation, `/api/adminAction` |
| Admin: dashboard, users, regions, subscriptions, ads, CMS, roles, audit | admin/ |
| Account deletion workflow, i18n (en/hi/or), accessibility labels, localization-ready | profile_screen, workers.js, strings.dart |

## Still needs YOUR action before public launch (cannot be done in code)
- Legal review per market (SRS §29), store policy re-check, privacy notice & community guidelines pages (use Admin > CMS).
- Real ID verification provider integration (Persona/Onfido/DigiLocker): admin reviews & stores only provider reference.
- Stronger media scanning (e.g. Cloud Vision SafeSearch) – current scan is keyword-based for text only.
- Penetration test, load test, App Check enabling, backups/RPO-RTO, moderator staffing & escalation runbook.
- Screenshot detection is best-effort/OS-dependent and not implemented; the UI states Snaps can't be copy-proof.
- Snap media is not end-to-end encrypted (matches SRS MVP baseline).

## Cloud Functions -> Express mapping
| Was | Now |
|---|---|
| `onCall` functions (swipe, rewind, boost, likesYou, friendRequest, getSnapUrl, adminAction) | `POST /api/<name>` with `Authorization: Bearer <Firebase ID token>`; same request/response bodies; errors `{error:{code,message}}` |
| `onRequest` revenuecatWebhook | `POST /webhooks/revenuecat` |
| Firestore triggers (onSnapCreated, onMessage, onMatch, onLikeNotify, onFriendReq, onFriendAccepted, onProfileText, onReportCreated) | Admin-SDK realtime listeners in `server/src/listeners.js` (checkpointed in `system/listeners`; a restart may replay <=30s of pushes) |
| `onSchedule` snapWorker / deletionWorker / reconcileSubs | `node-cron` in `server/src/workers.js` |
Notes: the service account must be able to sign URLs (use a key file or grant "Service Account Token Creator"). Local Android dev over plain `http://` needs `android:usesCleartextTraffic="true"`; use HTTPS in production.

## Media on Cloudinary (replaces Firebase Storage)
- App asks `POST /api/uploadSign`, then uploads straight to Cloudinary with the signed params (API secret stays on the server).
- Profile photos: public URLs saved in `profiles/{uid}.photos` as before. Snaps and verification selfies: `authenticated` (private) assets, only viewable via 60s/120s signed URLs from `getSnapUrl` / admin `verificationImage` / `snapEvidence`.
- Unsend, expiry purge and account deletion remove the assets via the server.
