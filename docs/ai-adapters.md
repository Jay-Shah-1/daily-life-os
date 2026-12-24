# AI Adapter Contracts

The prototype's `MockAI` object in `app.js` implements these contracts locally.
To go real, stand up a small backend that holds your API keys and exposes the
endpoints below; then replace each mock method with a `fetch()` to your backend.
**Never put API keys in client code or commit them to GitHub.**

## 1. Parse utterance

`POST /api/parse` — turns one spoken update into structured streams.

Request:

```json
{ "text": "Paid ₹450 for cab, remind me to call Mom tomorrow, buy eggs and milk, headache since morning, finish packing, book airport cab" }
```

Response (JSON schema):

```json
{
  "tasks":     [{ "text": "Finish packing", "done": false, "priority": "high|medium|low", "due": "Today|Tomorrow|2026-12-26|null" }],
  "expenses":  [{ "label": "Cab", "amount": 450, "currency": "INR" }],
  "shopping":  [{ "item": "Eggs", "done": false }],
  "reminders": [{ "text": "Call Mom", "due": "Tomorrow" }],
  "health":    [{ "text": "Headache since morning", "at": "2026-12-25T01:41:00+05:30" }],
  "stockUpdates": [
    { "action": "finish",  "name": "Milk",     "quantity": 0, "unit": null },
    { "action": "consume", "name": "Eggs",     "quantity": 2, "unit": "pc" },
    { "action": "add",     "name": "Tomatoes", "quantity": 1, "unit": "kg" }
  ]
}
```

Rules for the LLM prompt:

- Return **only** JSON matching the schema (use structured outputs / JSON mode).
- If `tasks` is non-empty, the client creates a new tasklist widget automatically.
- Amounts are numbers, no currency symbols. Default currency INR.
- Do not invent items that were not said. Empty arrays are fine.

## 2. Food snapshot

`POST /api/food` (multipart image) →

```json
{
  "dish": "Masala dosa with sambar & coconut chutney",
  "calories": 520,
  "protein_g": 14,
  "carbs_g": 72,
  "fat_g": 19,
  "confidence": 0.78,
  "notes": ["Estimate only; portion size assumed standard."]
}
```

## 3. Receipt / screenshot extraction (Fridge Brain)

`POST /api/receipt` (multipart image: Blinkit/Zepto/BigBasket/DMart screenshot,
paper bill, or fridge/pantry photo) → items for the **review-before-add queue**.
The client never adds extracted items to stock without user confirmation.

```json
{
  "source": "Blinkit screenshot",
  "demo": false,
  "items": [
    {
      "name": "Amul Taaza Toned Milk",
      "category": "Dairy",
      "location": "Dairy",
      "quantity": 1000,
      "unit": "ml",
      "expiryDate": "2026-12-27",
      "addedDate": "2026-12-25",
      "source": "receipt-photo",
      "lowStockThreshold": 250,
      "notes": ""
    },
    {
      "name": "Tomato",
      "category": "Vegetables",
      "location": "Vegetables",
      "quantity": 500,
      "unit": "g",
      "expiryDate": "2026-12-30",
      "addedDate": "2026-12-25",
      "source": "receipt-photo",
      "lowStockThreshold": 250,
      "notes": ""
    }
  ],
  "notes": ["Prices, totals, GST and delivery charges are not stock items."]
}
```

Contract rules:

- `category`/`location` ∈ `Fridge | Vegetables | Fruits | Pantry/Groceries | Freezer | Dairy | Spices | Household`.
- `unit` ∈ `pc | pack | kg | g | L | ml | bunch` (convert `dozen` → 12 `pc`;
  `500 ml x 2` → `quantity: 1000, unit: "ml"`).
- Exclude totals, subtotals, GST/taxes, delivery/handling/platform fees,
  discounts and payment lines. Prices may be returned separately for an
  expense module, but are ignored for stock.
- Estimate `expiryDate` from item type when no date is visible
  (milk ~2d, vegetables/fruit ~5d, eggs ~14d, pantry ~180d); the user can
  edit it in the review queue.
- On confirm, the client merges duplicates (same normalised name + unit
  adds quantity, keeps the sooner expiry).

### Pasted bill text (already real, local)

Pasting receipt **text** needs no backend: `parseReceiptText()` in `app.js`
parses Indian grocery bill lines locally (quantities, multipliers, noise
filtering) and feeds the same review queue. A backend OCR step only needs
to turn a screenshot into text, or return the JSON above directly.

## Client wiring (sketch)

```js
const RealAI = {
  async parseUtterance(text) {
    const res = await fetch("/api/parse", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    if (!res.ok) throw new Error("parse failed");
    return res.json();
  },
  // analyzeFood / extractReceiptImage: FormData with the image file
};
```

Swap `MockAI` for `RealAI` in `app.js` — rendering, widgets and persistence
stay exactly the same.

## 4. Audio transcription (voice-note fallback)

`POST /api/transcribe` (multipart audio: m4a/webm/ogg from MediaRecorder) →
Whisper (or equivalent) →

```json
{ "text": "Paid 450 for cab, buy eggs and milk, finish packing", "language": "en", "duration_s": 12.4 }
```

Why this exists: iOS Safari's `webkitSpeechRecognition` is unreliable in
installed PWAs and in-app webviews (no results / `service-not-allowed`),
and auto-restarts outside a user gesture can be silently refused. The
client therefore (a) shows live voice diagnostics, (b) falls back to a
real MediaRecorder audio note, and (c) prompts iOS keyboard dictation
into the text box. With this endpoint wired into
`MockAI.transcribeAudio(blob)`, audio notes transcribe automatically and
feed the same parse-utterance flow. Until then the demo stub returns no
text — it never invents a transcript.
