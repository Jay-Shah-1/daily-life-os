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
  "health":    [{ "text": "Headache since morning", "at": "2026-12-25T01:41:00+05:30" }]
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

## 3. Fridge snapshot

`POST /api/fridge` (multipart image) →

```json
{
  "items": [{ "name": "Milk", "qty": "1 pack", "expires_in_days": 1 }],
  "cook_first": ["Leftover dal + rice"],
  "shopping": ["Curd", "Onions"],
  "notes": ["Expiry is an estimate from visible dates/freshness."]
}
```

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
  // analyzeFood / analyzeFridge: FormData with the image file
};
```

Swap `MockAI` for `RealAI` in `app.js` — rendering, widgets and persistence
stay exactly the same.
