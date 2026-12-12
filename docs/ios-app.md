# iOS App (Capacitor wrapper around `game/web/`)

Status: **scaffolded and synced.** Three ways onto an iPhone: PWA home-screen install and cloud-built `.ipa` + AltStore (below — no Xcode needed on this Mac, whose macOS Sonoma 14.6.1 cannot install current Xcode), or the Xcode route after a macOS upgrade. The Capacitor project root is `game/` (config + `package.json` there, `webDir: "web"`); the native Xcode project lives in `game/ios/`, the web game in `game/web/`. Android (`game/android/`) follows the same pattern later. No game code is duplicated: Capacitor copies `game/web/` into the app, so every browser fix applies to the app after a re-sync (run app commands from the `game/` folder).

## Decisions baked in

| Choice | Value |
| --- | --- |
| App display name | Extreme Boost Racing |
| Bundle ID | `com.sagarpyakurel.extremeboostracing` |
| Wrapper | Capacitor 9 (Swift Package Manager — no CocoaPods needed) |
| Min iOS | 16.0 (deployment target in the Xcode project) |
| Orientation | Landscape only (`UISupportedInterfaceOrientations` in `game/ios/App/App/Info.plist`) — the web rotate-overlay still applies in browsers |
| Libraries | Three.js 0.160.0 + PeerJS 1.5.4 bundled locally in `game/web/vendor/` — single-player works offline; multiplayer still needs internet (PeerJS cloud signalling), exactly as in the browser |
| Content | `ios.contentInset: "never"` (full-bleed, safe-area CSS in the game handles notch/home-indicator), app background `#05070f` so no white flash |

Owner decisions (confirmed before scaffolding): install Xcode on this Mac, test with free Apple ID signing in Xcode, standard Capacitor layout at repo root, bundle the two libraries locally.

## Easiest test today: PWA home-screen install (no Xcode, no signing)

The game page is an installable web app (`game/web/manifest.webmanifest`, icons in `game/web/icons/` from the Countryside preview, offline shell cached by `game/sw.js`):

1. On your iPhone, open the live game page in **Safari** (not Chrome/Firefox — iOS only installs PWAs from Safari) and rotate to landscape.
2. Tap **Share → Add to Home Screen** → Add.
3. Launch **Extreme Boost Racing** from the home screen: it opens standalone with its icon; touch controls, worlds, and multiplayer behave as in the browser. Single-player then also works offline from the service-worker cache.

Notes: iOS gives PWAs no hard orientation lock (the in-game rotate overlay covers portrait), and the service worker caches the shell — bump `CACHE_VERSION` in `game/web/sw.js` when game assets change materially.

## Cloud build: real `.ipa` file without Xcode (GitHub Actions + AltStore)

`.github/workflows/ios-app.yml` builds the app on GitHub's macOS runners and uploads an **unsigned** `.ipa` artifact (manual *Run workflow* from the repo's Actions tab, or automatically on pushes touching `game/web/`, `game/ios/`, or the Capacitor config/package files in `game/`):

1. Push this repo, open the **Actions** tab, open the run, download the `extreme-boost-racing-unsigned-ipa` artifact and unzip it to get `extreme-boost-racing-unsigned.ipa`.
2. Install **AltServer** on this Mac and **AltStore** on your iPhone from [altstore.io](https://altstore.io) (AltServer installs AltStore over the local network; trust the developer profile on the phone when prompted). No Xcode is involved.
3. Keep this Mac and the iPhone on the same Wi-Fi with AltServer running. In AltStore: **My Apps → ＋**, choose the `.ipa`, sign in with your free Apple ID — AltStore signs and installs it.
4. Free Apple ID limits apply: the app expires after **7 days** (refresh in AltStore while AltServer runs on the network) and at most **3** sideloaded apps at once. A paid Apple Developer membership ($99/yr) removes both via TestFlight/App Store instead.

## Build & test on your iPhone with Xcode (if macOS is upgraded later)

You need full **Xcode** installed on this Mac (App Store, ~12 GB; Command Line Tools alone cannot build apps), then:

1. Open `game/ios/App/App.xcodeproj` in Xcode (note: `.xcodeproj`, not a workspace — Capacitor 9 + SPM has no Pods workspace).
2. In Xcode: **Settings → Accounts → add your Apple ID** (free is fine for testing).
3. Select the **App** target → **Signing & Capabilities**: tick *Automatically manage signing*, choose your **Personal Team**.
4. On your iPhone: **Settings → Privacy & Security → Developer Mode → ON** (iOS 16+, restarts the phone).
5. Connect the iPhone by cable (or same Wi-Fi with pairing), trust the computer if prompted, and pick your iPhone as the run destination in Xcode's toolbar.
6. Press **Run ▶**. First launch: iPhone may warn about the developer — **Settings → General → VPN & Device Management → trust your Apple ID profile**, then open the app.
7. Free-signing builds **expire after 7 days** — just press Run in Xcode again to refresh. A paid Apple Developer membership ($99/yr) removes the expiry and enables TestFlight/App Store.

The game then runs exactly as on the web: name → world select → menu → race, with the on-screen touch controls; multiplayer rooms work the same (both phones need internet for PeerJS signalling — test 2-player over two phones/networks to prove internet play).

## After every game change

```bash
cd game && npx cap sync ios   # copies web/ into the app + refreshes native config
```

Then press Run in Xcode again. Never edit files inside `game/ios/App/App/public/` directly — that folder is generated from `game/web/` on every sync. Native-only edits (plist, icons) live in `game/ios/App/App/` and are safe.

## Android later (same pattern)

```bash
npm install @capacitor/android
npx cap add android
npx cap sync android
```

Then open `android/` in Android Studio and run on a device/emulator — no signing needed for testing (debug builds install freely).

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| White/blank app screen | Run `npx cap sync ios` (assets not copied), then rebuild |
| "Developer Mode" blocks launch | Enable it on the iPhone (step 4) and reboot |
| Signing error in Xcode | Re-select your Personal Team under Signing & Capabilities; register the connected iPhone |
| App expired (free signing) | Press Run in Xcode again |
| Multiplayer room won't connect | Both devices need internet; same router/NAT limits as the browser version apply (see [Multiplayer](multiplayer.md)) |
| Game change not in app | `npx cap sync ios`, then Run — edits to `game/` alone don't reach the phone |
