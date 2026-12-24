# Daily Life OS — native iOS app

SwiftUI app (iOS 17+) with **real native voice capture** (Speech framework,
tap to start / tap to stop, no auto-stop) and **real on-device receipt OCR**
(Vision framework) — the two things the PWA couldn't do reliably on iPhone.

## Run it on your iPhone (free, no developer account needed)

1. On your Mac: `git pull` in the `daily-life-os` repo (or clone it).
2. Open `ios/DailyLifeOS.xcodeproj` in Xcode (15 or newer).
3. Select the **DailyLifeOS** target → **Signing & Capabilities** →
   check *Automatically manage signing* → **Team:** choose your personal
   Apple ID team (add it via Xcode → Settings → Accounts if it's not there).
   If Xcode complains the bundle ID is taken, change
   `com.jayshah.dailylifeos` to something unique, e.g.
   `com.jayshah.dailylifeos2`.
4. Plug in your iPhone 14 Plus (or pair over Wi-Fi), select it as the run
   destination, press **▶ Run**.
5. First launch: iPhone → Settings → General → VPN & Device Management →
   trust your developer certificate. Then open the app and grant
   microphone, speech recognition, camera and photo permissions when asked.

**Free personal-team signing expires after 7 days** — just re-run from
Xcode to renew. **TestFlight / App Store** distribution needs the paid
Apple Developer Program ($99/yr); not required for your own phone.

## What's inside

| Tab | What it does |
|---|---|
| 🎙️ Capture | Big mic button, live partial transcript, tap-to-stop, segment auto-restart appending (never auto-stops). Text fallback. Parser sorts into tasklist widget, ₹ expenses, shopping, reminders, health, stock updates (`finished milk`, `used 2 eggs`, `bought 1kg tomatoes`). |
| ✨ Dashboard | Fancy tasklist cards (progress ring + bar, checkboxes, priority/due badges), expenses, shopping, reminders, health, stats. |
| 🧊 Fridge Brain | Stock grouped by Fridge/Vegetables/Fruits/Pantry/Dairy/Freezer/Spices/Household, qty +/−, mark finished, expiry + low-stock badges, search, add item, auto shopping list. Seeded Indian stock on first launch. |
| 🧾 Scan | Camera or screenshot → Vision OCR → receipt parser (Blinkit/Zepto/BigBasket/DMart lines, qty units, totals/GST/delivery filtered) → editable review → confirm merges into stock. Paste-text and sample receipt too. Food photo with demo nutrition card. |

Persistence is a Codable JSON file in the app's Documents folder
(`daily-life-os.json`) — deliberately chosen over SwiftData for reliability
in a hand-authored project. Data lives only on the phone; no sync yet.

## Honest build-risk notes

This project was authored on Linux — **it has not been compiled yet.**
The Swift is written conservatively (iOS 17 APIs, no exotic generics) and
the `project.pbxproj` is hand-generated with a flat file list, but the
first Xcode build may surface small issues. Likely spots, in order:

1. **Signing team** — `DEVELOPMENT_TEAM` is empty on purpose; pick yours
   in Signing & Capabilities (step 3 above).
2. **`AVAudioApplication.requestRecordPermission()`** — iOS 17 API; if your
   Xcode/iOS target differs, the fallback is
   `AVAudioSession.sharedInstance().requestRecordPermission { … }`.
3. **Speech segment restart** (`Speech.swift`) — error-code handling for
   segment boundaries (1110/203/216) may need tuning on a real device;
   watch the status line, it shows what happened.
4. **PhotosPicker `loadTransferable`** and **Vision OCR** are standard,
   but OCR quality depends on photo sharpness — the paste-text path is the
   fallback.
5. No app icon asset catalog is included (Xcode shows a placeholder);
   add one via Assets.xcassets when you care.

Food-photo nutrition is a labelled demo estimate; the adapter stub for a
real vision model is marked in `ScanView.swift` (contract in
`../docs/ai-adapters.md`). Receipt OCR, voice transcription, parsing and
stock are all real and on-device.
