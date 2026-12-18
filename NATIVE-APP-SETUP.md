# Game Night: iOS and Android app setup

The apps are a Capacitor shell around the live site. They open the in-app menu at
`https://thankful-ebon.vercel.app/app/`, and every game is the same page the website serves.
Web changes you push to Vercel show up in the apps right away, so there's no store update needed.
You only rebuild the apps when native things change (plugins, icon, version).

Bundle ID / package name: `com.treetopbusiness.gamenight`

What the app adds on top of the website (`native.js`):
- Haptics on taps (the games' existing vibrate calls)
- The native share sheet for invites, TV links and "Copy link" buttons
- The screen stays on while the app is open
- A "‹ Games" link back to the menu, safe areas for the notch, and the Android back button
- New games added to the GitHub Pages menu (MBurleson33/games) show up in the app menu automatically.
  A brand-new *category* has to be added to `CATS` in `app/index.html` too.

---

## 1. Apple Developer portal (developer.apple.com → Certificates, Identifiers & Profiles)

**Identifiers → + → App IDs → App**: description `Game Night`, Bundle ID (explicit)
`com.treetopbusiness.gamenight`. Under **Capabilities**, tick **Associated Domains** (so invite links
open the app). If the App ID already exists, edit it and tick it before the next build. Without it
the build fails at signing.

## 2. App Store Connect (appstoreconnect.apple.com)

**Apps → + → New App**: iOS, the name you want in the store, bundle ID from step 1, SKU `gamenight`.
Store names have to be unique, so if `Game Night` is taken, try something like
`Game Night: Party Games`. The name under the icon stays "Game Night" either way.

## 3. GitHub secrets (MBurleson33/thankful → Settings → Secrets and variables → Actions)

Same values as the Still Waters repo. GitHub won't show you secrets once saved, so copy them
from wherever you kept them.

| Secret | Value |
|---|---|
| `APPLE_TEAM_ID` | `7QD66T6W9F` |
| `ASC_KEY_ID` | App Store Connect API Key ID |
| `ASC_ISSUER_ID` | Issuer ID |
| `ASC_KEY_P8` | Full contents of the App Store Connect `.p8` file, including the BEGIN/END lines |
| `CERTIFICATE_PRIVATE_KEY` | The same private key the Still Waters build uses |

If you no longer have the `.p8`, make a new key under **Users and Access → Integrations →
App Store Connect API** (access: Admin) and use its values here.

## 4. iOS build

GitHub → **Actions → iOS → TestFlight → Run workflow**. About 15 minutes later the build shows up
in App Store Connect → TestFlight. Add yourself as an internal tester and install with TestFlight.

## 5. Before submitting for review (App Store)

- **Privacy policy URL**: `https://thankful-ebon.vercel.app/privacy/` · **Support URL**: `https://mburleson33.github.io/games/`
- **App Privacy**: Name and Other User Content (answers, drawings), used for App Functionality,
  not linked to identity, not used for tracking. Nothing else is collected.
- **Age rating**: answer the questionnaire (no violence, mature themes, gambling, etc.).
- **Screenshots**: 6.9" iPhone (1320 × 2868), at least 3. The menu, a game in progress and a reveal work well.
- **Review notes** (reviewers play alone, so tell them how):
  > Game Night is a set of party games where everyone in the room plays on their own phone. No account
  > is needed. To try it with one device: tap Host a game night, then open the same 4-letter code on a
  > second device or in a browser at thankful-ebon.vercel.app/party/. Dirty Santa Dice works on a single
  > phone. Everything players type is only visible to people in the same private room code and is
  > deleted automatically after 24 hours. Hosts can remove players.

---

# Android (Google Play)

## A. GitHub secrets (once)

| Secret | Value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | From "Game Night Android upload key.txt" |
| `ANDROID_KEYSTORE_PASSWORD` | From the same file |

Keep a backup of that file somewhere safe, like a password manager. Then delete the copy in Downloads.

## B. First build

GitHub → Actions → **Android → Google Play** → Run workflow. When it finishes, open the run →
**Artifacts** → download the zip → inside is `app-release.aab`.

## C. Play Console (play.google.com/console, Treetop Business Solutions account)

1. **Create app**: name `Game Night` (or your store name), English (US), Game, Free; accept declarations.
2. **App content** (Policy → App content):
   - Privacy policy: `https://thankful-ebon.vercel.app/privacy/`
   - App access: *All functionality is available without special access*
   - Ads: No · Content rating: questionnaire · Target audience: 13+ is simplest
     (choosing under-13 brings in Google's Families policy requirements)
   - Data safety: collects **Name** and **Other user-generated content**, for App functionality,
     not shared, encrypted in transit, deleted automatically (no account to delete)
   - Government apps, financial features, health: No
3. **Test and release → Testing → Internal testing** → Create release → upload `app-release.aab`
   → accept **Play App Signing** → add yourself as a tester → roll out. Install from the opt-in link.
4. **Store listing**: short and full description, 512×512 icon (`resources/play-icon-512.png`),
   1024×500 feature graphic, 2+ phone screenshots.
5. When ready: **Production** → create release from the internal one → send for review.
6. **Invite links open the app**: Play Console → Test and release → Setup → **App signing** → copy the
   *App signing key certificate* SHA-256 fingerprint. Put it in `.well-known/assetlinks.json` in place of
   `REPLACE_WITH_PLAY_APP_SIGNING_SHA256` (or send it to Claude). Until then, links open in the browser.

## D. Automatic uploads (optional, after the first manual upload)

Play Console → Setup → API access → service account with Release permissions →
GitHub secret `PLAY_SERVICE_ACCOUNT_JSON`. Each build then uploads to Internal testing by itself.

---

## Changing the icon or splash

Replace the PNGs in `resources/`, then run (Node 24+):

```
npm ci
npx capacitor-assets generate --ios --android
npx cap sync
```

Commit the changes in `ios/` and `android/`, then run both workflows.
