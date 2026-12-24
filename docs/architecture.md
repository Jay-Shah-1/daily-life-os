# Architecture

Daily Life OS is **capture-first**: the user speaks or snaps; the system structures.
Every capture becomes typed JSON, and every JSON type renders as a widget/stream.

## Data flow

```mermaid
sequenceDiagram
    participant U as User
    participant Pin as ESP32-S3 Pin
    participant App as Phone / Web Dashboard
    participant API as Backend (keys live here)
    participant AI as STT + LLM + Vision

    U->>Pin: Hold button, speak update
    Pin->>App: Audio over BLE / Wi-Fi
    App->>API: Upload audio / photo
    API->>AI: Transcribe, parse, analyse
    AI-->>API: Structured JSON (tasks, expenses, …)
    API-->>App: JSON
    App->>App: Create fancy tasklist widget + update streams
```

## Layers

| Layer | Prototype (this repo) | Production |
|---|---|---|
| Capture | Browser mic (Web Speech API), file upload | ESP32-S3 pin + mobile app camera |
| Speech-to-text | Browser | Whisper-class model via backend |
| Parsing | Local rule-based mock (`MockAI.parseUtterance`) | LLM with JSON-schema output |
| Vision | Demo cards (`MockAI.analyzeFood/Fridge`) | Vision LLM via backend |
| Storage | `localStorage` | Local-first DB + optional encrypted sync |
| UI | Static HTML/CSS/JS, GitHub Pages | Same web UI + Expo mobile app + home-screen widgets |

## Core entities

- **Tasklist** — created dynamically whenever a pin update contains tasks. Rendered as a fancy widget (progress ring/bar, priority chips, due labels). Multiple updates → multiple widgets.
- **Expense** — label + amount (₹).
- **ShoppingItem** — item + done flag. Fridge Brain can append items.
- **Reminder** — text + optional due label/date.
- **HealthNote** — free text + timestamp.
- **FoodLog** — dish + calories/protein/carbs/fat estimate.
- **FridgeScan** — inventory items with expiry, cook-first ideas, shopping suggestions.

## Design principles

1. **One messy input, many structured outputs.** Never make the user open five apps.
2. **Widgets, not lists.** A tasklist is a glanceable card with progress, not a row in a database.
3. **Push-to-talk only.** No always-listening; recording LED on the pin.
4. **Local-first, keys server-side.** The client never holds AI API keys.
5. **Mock → real without UI changes.** Adapters follow `ai-adapters.md` contracts.
