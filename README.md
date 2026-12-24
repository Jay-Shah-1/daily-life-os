# Daily Life OS

> Capture life by voice and photo. Let AI turn it into a dashboard you actually use.

Daily Life OS is a capture-first personal dashboard built around three inputs:

1. **🎙️ Life Capture Pin** — press, speak naturally, and one utterance becomes tasks, expenses, shopping, reminders and health notes.
   - *“Paid ₹450 for cab, remind me to call Mom tomorrow, buy eggs and milk, headache since morning, finish packing, book cab, charge headphones”*
   - When the update contains a **tasklist**, the dashboard dynamically creates a fancy animated **tasklist widget** for it.
2. **🍽️ Food Snapshot** — snap a meal → estimated calories, protein, carbs and fat.
3. **🧊 Fridge Brain** — upload a screenshot, bill or receipt (or paste bill text) → review extracted items → it keeps a live **stock** of groceries, vegetables, dairy, pantry and more, with expiry/low-stock warnings and an auto shopping list.

This repo currently ships a **working static web prototype** (no build step, GitHub Pages ready) plus an ESP32-S3 pin firmware plan. The “AI” in the prototype is a clearly-labelled local mock/parser with adapter stubs, so you can plug in a real LLM/vision API without changing the UI.

## ✨ Features in the prototype

- Dark glassmorphism dashboard, animated gradient orbs, responsive grid
- Voice capture via the **Web Speech API** (Chrome/Edge) with text fallback
- Rule-based mock parser that splits one utterance into:
  - ✅ Tasks → **dynamic fancy tasklist widgets** (gradient border, progress ring, priority chips, due labels, confetti on completion)
  - 💸 Expenses (₹ amounts)
  - 🛒 Shopping items
  - ⏰ Reminders
  - ❤️ Health notes
- Food snapshot upload with image preview + demo nutrition estimate card
- **Fridge Brain stock system**
  - Paste Blinkit/Zepto/BigBasket/DMart-style bill text → real local parser extracts items, quantities (`500 g`, `1 kg`, `12 pc`, `500 ml x 2`), filters totals/GST/delivery, ignores prices
  - Upload a screenshot/bill/fridge photo → preview + labelled demo extraction (OCR/vision adapter stub)
  - **Review-before-add queue**: edit name/qty/unit/category/expiry, remove rows, confirm merges duplicates, cancel discards
  - Stock dashboard grouped by Fridge / Vegetables / Fruits / Pantry-Groceries / Freezer / Dairy / Spices / Household, with search + category filter
  - Quantity `+`/`−` consume controls, mark finished, expiry badges (expired / today / ≤2 days), low-stock badges
  - Auto shopping list generated from low + finished items; manual add-item form; sample receipt button
  - Voice/text pin stock updates: *“finished milk”*, *“used 2 eggs”*, *“bought 1kg tomatoes”*
  - Inventory persisted in `localStorage` (migrates older saved state; seeded Indian stock on first run/reset)
- State persisted in `localStorage`
- Sample data seeded on first load so it looks alive immediately

## 🏗️ Architecture

```mermaid
flowchart LR
    subgraph Capture
        PIN["🎙️ ESP32-S3 AI Pin<br/>button + mic + battery"]
        PHONE["📱 Phone / Browser<br/>voice + camera"]
    end

    subgraph Intelligence
        STT["Speech-to-Text"]
        LLM["LLM Parser<br/>utterance → structured JSON"]
        VIS["Vision Model<br/>food / fridge → JSON"]
    end

    subgraph Dashboard
        WIDGETS["✨ Dynamic Widgets<br/>tasklists · expenses · shopping"]
        STORE[("Local / Cloud Store")]
    end

    PIN -->|BLE / Wi-Fi audio| STT
    PHONE --> STT
    PHONE -->|food / fridge photo| VIS
    STT --> LLM
    LLM --> WIDGETS
    VIS --> WIDGETS
    WIDGETS <--> STORE
```

In this prototype, STT uses the browser, and LLM/Vision are local mocks behind the adapter contracts in [`docs/ai-adapters.md`](docs/ai-adapters.md).

## 🚀 Run locally

No build step, no dependencies.

```bash
cd daily-life-os
python3 -m http.server 8000
# open http://localhost:8000
```

Or simply open `index.html` in a browser. Voice recognition needs a secure context (`localhost` or HTTPS) and works best in Chrome/Edge; text input always works.

Try the **“Try a sample update”** button, or say/type:

```text
Paid 450 rupees for cab, remind me to call Mom tomorrow, buy eggs and milk,
headache since morning, finish packing, book airport cab, charge headphones
```

Watch a new tasklist widget appear in the widget grid. Tick tasks off to fill the progress ring — complete the list for confetti. 🎉

**Fridge Brain demo:** scroll to 🧊 Fridge Brain → **“Try a sample receipt”** → review the extracted groceries/vegetables (edit anything) → **Confirm — add to stock**. Then use `−` to consume, mark items finished, and hit **“Auto shopping list”**. Or type `finished milk, used 2 eggs, bought 1kg tomatoes` into the pin and watch stock update.

## 🌐 Deploy to GitHub Pages

1. Create a new GitHub repository, e.g. `daily-life-os`.
2. Push this folder:
   ```bash
   git init
   git add .
   git commit -m "Daily Life OS prototype"
   git branch -M main
   git remote add origin https://github.com/<you>/daily-life-os.git
   git push -u origin main
   ```
3. In the repo: **Settings → Pages → Source: Deploy from a branch → `main` / `(root)` → Save**.
4. Your dashboard will be live at `https://<you>.github.io/daily-life-os/`.

> ⚠️ Never commit real API keys. When you add a real LLM/vision backend, keep keys server-side (see `docs/ai-adapters.md`).

## 📱 Install on your phone (PWA)

Daily Life OS is a Progressive Web App — no App Store / Play Store needed.
Open the live site on your phone, then:

- **iPhone (Safari):** tap **Share** → **Add to Home Screen** → **Add**.
  It opens full-screen from your home screen like a native app.
- **Android (Chrome):** tap the **Install app** button in the banner, or
  menu **⋮** → **Install app / Add to Home screen**.

Notes:

- **Your data lives on that device/browser** (`localStorage`) — stock, tasks
  and logs on your phone are separate from your laptop. There is **no sync
  yet**; a backend is on the roadmap.
- The app shell is cached by a service worker, so it opens offline after
  the first visit. Updates are picked up automatically (network-first).
- **Voice on iOS Safari can be limited/flaky** (permission and
  single-utterance quirks). Tap the mic to start and tap again to stop —
  there is no auto-stop; if iOS ends a session by itself, the app restarts
  it and keeps appending until you tap stop. If voice misbehaves,
  text input and camera/photo upload are the reliable primary paths.

## 🗺️ Roadmap

- [x] Static dashboard prototype with dynamic tasklist widgets
- [x] Voice capture (Web Speech API, tap-to-stop) + text fallback
- [x] Installable PWA (manifest, icons, offline service worker)
- [x] Food snapshot demo card
- [x] Fridge Brain stock: receipt-text parser, review queue, inventory dashboard, expiry/low-stock, auto shopping
- [ ] Real OCR/vision adapter for screenshot/bill photos (contract in `docs/ai-adapters.md`)
- [ ] Real LLM parser adapter (utterance → JSON)
- [ ] Real vision adapter (food photo → JSON)
- [ ] ESP32-S3 pin firmware: push-to-talk, BLE/Wi-Fi audio streaming
- [ ] Mobile app (Expo/React Native) with widgets + notifications
- [ ] Receipt Brain, Wardrobe Mirror, Packing Camera modules
- [ ] Optional cloud sync with end-to-end encrypted storage

## 🔒 Privacy notes

- Prototype data stays in your browser (`localStorage`); photos are previewed locally and never uploaded.
- Voice recognition in Chrome may use a cloud speech service — check your browser’s policy.
- A production version should process audio/photos with explicit consent, minimise retention, and keep API keys on a backend you control.
- The pin should be **push-to-talk only** (no always-listening), with a clear recording LED.

## 📁 Repo layout

```text
daily-life-os/
├── index.html          # dashboard
├── styles.css          # glassmorphism theme + widget animations
├── app.js              # parser, widgets, persistence, mock AI adapters
├── manifest.webmanifest # PWA manifest (installable on iOS/Android)
├── sw.js               # service worker: offline shell, network-first updates
├── icons/              # app icon (SVG)
├── docs/
│   ├── architecture.md
│   └── ai-adapters.md  # LLM/vision JSON contracts
├── firmware/
│   └── README.md       # ESP32-S3 AI pin plan + BOM
├── LICENSE
└── README.md
```

## License

MIT — see [LICENSE](LICENSE).
