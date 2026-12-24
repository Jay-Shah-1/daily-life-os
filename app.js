/**
 * Daily Life OS — static prototype
 *
 * Capture (voice/text/photo) -> structured streams -> dynamic widgets.
 *
 * NOTE: The "AI" here is a local, rule-based MOCK so the prototype runs
 * anywhere with no keys. Replace `MockAI` with real API calls that follow
 * the contracts in docs/ai-adapters.md — the UI does not need to change.
 */

"use strict";

/* ------------------------------------------------------------------ */
/* Mock AI adapters (replace with real LLM / vision API calls)         */
/* ------------------------------------------------------------------ */

const MockAI = {
  /**
   * TODO(real-ai): POST utterance to your backend, which calls an LLM and
   * returns the JSON contract in docs/ai-adapters.md#parse-utterance.
   * Never put an API key in this file.
   */
  async parseUtterance(text) {
    return parseUtteranceLocally(text);
  },

  /** TODO(real-ai): send the image to a vision model; see docs/ai-adapters.md. */
  async analyzeFood(/* file */) {
    await delay(650);
    return {
      demo: true,
      dish: "Masala dosa with sambar & coconut chutney",
      calories: 520,
      protein_g: 14,
      carbs_g: 72,
      fat_g: 19,
      confidence: 0.78,
      notes: ["Demo estimate — connect a vision model for real analysis."],
    };
  },

  /**
   * TODO(real-ai): POST the screenshot/bill/fridge photo to your backend
   * OCR/vision endpoint (docs/ai-adapters.md#receipt--screenshot-extraction).
   * It must return review items in the inventory shape below; the client
   * always shows them for editing before they enter stock.
   */
  async extractReceiptImage(/* file */) {
    await delay(650);
    return {
      demo: true,
      source: "Screenshot / bill photo (demo extraction)",
      items: [
        makeStockItem({ name: "Amul Taaza Milk", quantity: 1000, unit: "ml", category: "Dairy", source: "receipt-photo-demo" }),
        makeStockItem({ name: "Tomato", quantity: 500, unit: "g", category: "Vegetables", source: "receipt-photo-demo" }),
        makeStockItem({ name: "Onion", quantity: 1, unit: "kg", category: "Vegetables", source: "receipt-photo-demo" }),
        makeStockItem({ name: "Eggs", quantity: 12, unit: "pc", category: "Dairy", source: "receipt-photo-demo" }),
        makeStockItem({ name: "Paneer", quantity: 200, unit: "g", category: "Dairy", source: "receipt-photo-demo" }),
      ],
      notes: ["Demo extraction — connect OCR/vision for real screenshot reading. Edit anything wrong, then confirm."],
    };
  },

  /** Back-compat alias: fridge photos now go through the same review queue. */
  async analyzeFridge(file) {
    return this.extractReceiptImage(file);
  },
};

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/* ------------------------------------------------------------------ */
/* Local rule-based parser (mock LLM)                                  */
/* ------------------------------------------------------------------ */

const HEALTH_WORDS = ["headache", "fever", "pain", "tired", "sleep", "slept", "workout", "gym", "walked", "steps", "water", "medicine", "sick", "cold", "cough", "weight"];
const TASK_VERBS = ["finish", "book", "charge", "call", "send", "pay bill", "pack", "clean", "write", "fix", "prepare", "submit", "renew", "check", "arrange", "order", "print", "sign", "review", "complete", "do "];

function titleCase(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function detectDue(text) {
  const lower = text.toLowerCase();
  if (/\btoday\b|\btonight\b/.test(lower)) return "Today";
  if (/\btomorrow\b/.test(lower)) return "Tomorrow";
  if (/\bmonday|tuesday|wednesday|thursday|friday|saturday|sunday\b/.test(lower)) {
    return titleCase(lower.match(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/)[1]);
  }
  if (/\bthis week\b/.test(lower)) return "This week";
  return null;
}

function detectPriority(text) {
  const lower = text.toLowerCase();
  if (/\burgent|asap|important|must\b/.test(lower)) return "high";
  if (/\bwhen free|someday|later\b/.test(lower)) return "low";
  return "medium";
}

/**
 * Splits one messy utterance into structured streams.
 * Returns the same shape a real LLM adapter must return.
 */
function parseUtteranceLocally(rawText) {
  const result = { tasks: [], expenses: [], shopping: [], reminders: [], health: [], stockUpdates: [] };
  const clauses = rawText
    .split(/[,;\n]| and then | then /i)
    .map((c) => c.trim().replace(/\.$/, ""))
    .filter(Boolean);

  for (const clause of clauses) {
    const lower = clause.toLowerCase();

    // Stock: "finished milk", "used 2 eggs", "bought 1kg tomatoes"
    const stock = parseStockPhrase(clause);
    if (stock && stock.name && !/^(packing|work|homework|the|it|this)$/i.test(stock.name)
        && !HEALTH_WORDS.some((w) => stock.name.toLowerCase().includes(w))) {
      result.stockUpdates.push(stock);
      // "bought 1kg tomatoes for ₹60" also logs an expense below.
      if (!/(?:₹|rs\.?|rupees?)\s*[\d,]+/i.test(clause)) continue;
    }

    // Expense: "paid ₹450 for cab", "spent 300 on lunch", "450 rupees taxi"
    const money = clause.match(/(?:₹|rs\.?|rupees?)\s*([\d,]+(?:\.\d+)?)|([\d,]+(?:\.\d+)?)\s*(?:₹|rs\.?|rupees?)/i);
    if (money && /\b(paid|spent|bought|cost|charged)\b/i.test(clause)) {
      const amount = parseFloat((money[1] || money[2]).replace(/,/g, ""));
      const label = clause
        .replace(/(?:₹|rs\.?|rupees?)\s*[\d,]+(?:\.\d+)?/i, "")
        .replace(/[\d,]+(?:\.\d+)?\s*(?:₹|rs\.?|rupees?)/i, "")
        .replace(/^\s*(paid|spent|bought)\s*/i, "")
        .trim();
      result.expenses.push({ label: titleCase(label || "Expense"), amount });
      continue;
    }

    // Reminder: "remind me to call Mom tomorrow"
    if (/^remind me\b/i.test(clause)) {
      const text = clause.replace(/^remind me\s+(to\s+)?/i, "").trim();
      result.reminders.push({ text: titleCase(text), due: detectDue(clause) });
      continue;
    }

    // Shopping: "buy eggs and milk" / "get coffee"
    if (/^(buy|get|pick up)\b/i.test(clause)) {
      const items = clause
        .replace(/^(buy|get|pick up)\s+/i, "")
        .split(/\band\b/i)
        .map((i) => i.trim())
        .filter(Boolean);
      items.forEach((item) => result.shopping.push({ item: titleCase(item), done: false }));
      continue;
    }

    // Health note
    if (HEALTH_WORDS.some((w) => lower.includes(w))) {
      result.health.push({ text: titleCase(clause), at: new Date().toISOString() });
      continue;
    }

    // Everything else that looks like an action becomes a task.
    if (TASK_VERBS.some((v) => lower.startsWith(v) || lower.includes(" " + v))) {
      result.tasks.push({
        text: titleCase(clause),
        done: false,
        priority: detectPriority(clause),
        due: detectDue(clause),
      });
      continue;
    }

    // Fallback: treat short imperative-looking clauses as tasks too,
    // so a spoken list ("pack charger, water plants") still becomes a widget.
    if (clause.split(/\s+/).length <= 7) {
      result.tasks.push({
        text: titleCase(clause),
        done: false,
        priority: detectPriority(clause),
        due: detectDue(clause),
      });
    } else {
      result.health.push({ text: titleCase(clause), at: new Date().toISOString() });
    }
  }

  return result;
}

/* ------------------------------------------------------------------ */
/* Fridge Brain — stock / inventory model                              */
/* ------------------------------------------------------------------ */

const STOCK_CATEGORIES = ["Fridge", "Vegetables", "Fruits", "Pantry/Groceries", "Freezer", "Dairy", "Spices", "Household"];
const STOCK_UNITS = ["pc", "pack", "kg", "g", "L", "ml", "bunch", "dozen"];

const CATEGORY_KEYWORDS = [
  ["Vegetables", /\b(tomatoes?|onions?|potatoes?|aloo|bhindi|okra|brinjal|baingan|capsicum|carrot|beans|peas|cabbage|cauliflower|gobi|spinach|palak|coriander|dhania|mint|pudina|ginger|adrak|garlic|lehsun|chilli|mirchi|lemon|nimbu|cucumber|kheera|lauki|bottle gourd|pumpkin|kaddu|beetroot|radish|mooli|drumstick|curry leaves|vegetable|veggie|sabzi)\b/i],
  ["Fruits", /\b(apples?|bananas?|kela|mango|aam|orange|santra|grapes|angoor|papaya|pineapple|watermelon|tarbooz|guava|amrood|pear|peach|plum|kiwi|pomegranate|anar|fruit)\b/i],
  ["Dairy", /\b(milk|doodh|curd|dahi|yogurt|paneer|cheese|butter|makkhan|ghee|cream|malai|eggs?|anda|buttermilk|chaas|lassi)\b/i],
  ["Spices", /\b(haldi|turmeric|masala|jeera|cumin|dhaniya powder|chilli powder|garam|sambar powder|rasam|hing|asafoetida|mustard seeds|rai|elaichi|cardamom|dalchini|cinnamon|laung|cloves|kali mirch|black pepper|salt|namak|sugar|cheeni)\b/i],
  ["Freezer", /\b(frozen|ice cream|ice-cream|kulfi|french fries)\b/i],
  ["Household", /\b(soap|shampoo|detergent|dishwash|toothpaste|tissue|toilet|cleaner|phenyl|garbage bag|foil|cling|battery|bulb)\b/i],
  ["Pantry/Groceries", /\b(rice|chawal|atta|flour|maida|dal|lentil|chana|rajma|moong|toor|urad|besan|sooji|rava|poha|oats|pasta|noodles|maggi|bread|biscuit|cookie|tea|chai|coffee|oil|tel|honey|jam|peanut|almond|badam|cashew|kaju|raisin|kishmish|grocery|groceries)\b/i],
  ["Fridge", /\b(leftover|cooked|sabzi bowl|dal bowl|chutney|pickle|achar|sauce|ketchup|mayonnaise|mayo)\b/i],
];

function inferCategory(name) {
  for (const [category, pattern] of CATEGORY_KEYWORDS) {
    if (pattern.test(name)) return category;
  }
  return "Pantry/Groceries";
}

function defaultExpiryDays(name, category) {
  const n = name.toLowerCase();
  if (/leftover|cooked/.test(n)) return 1;
  if (/\bmilk\b|buttermilk|chaas/.test(n)) return 2;
  if (/bread/.test(n)) return 4;
  if (/paneer|curd|dahi|yogurt|cream|malai/.test(n)) return 4;
  if (/egg/.test(n)) return 14;
  if (/cheese|butter/.test(n)) return 30;
  if (category === "Vegetables") return 5;
  if (category === "Fruits") return 5;
  if (category === "Dairy") return 5;
  if (category === "Fridge") return 3;
  if (category === "Freezer") return 90;
  if (category === "Spices" || category === "Household") return 365;
  return 180; // pantry / groceries
}

function datePlusDays(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function defaultLowThreshold(unit) {
  if (unit === "g" || unit === "ml") return 250;
  if (unit === "kg" || unit === "L") return 1;
  if (unit === "pc") return 2;
  return 1;
}

function normalizeUnit(unit) {
  const u = String(unit || "pc").toLowerCase().replace(/\./g, "");
  if (["pc", "pcs", "piece", "pieces", "nos", "no", "count"].includes(u)) return "pc";
  if (["pack", "packet", "packets", "pkt", "box", "bottle", "jar", "can", "tin"].includes(u)) return "pack";
  if (["kg", "kgs", "kilogram", "kilograms"].includes(u)) return "kg";
  if (["g", "gm", "gms", "gram", "grams"].includes(u)) return "g";
  if (["l", "litre", "litres", "liter", "liters", "ltr"].includes(u)) return "L";
  if (["ml", "millilitre", "millilitres", "milliliter", "milliliters"].includes(u)) return "ml";
  if (["bunch", "bunches"].includes(u)) return "bunch";
  if (u === "dozen") return "dozen";
  return "pc";
}

/** Canonical inventory item. Every stock entry in state uses this shape. */
function makeStockItem(input) {
  const name = titleCase(String(input.name || "Item").trim());
  const category = STOCK_CATEGORIES.includes(input.category) ? input.category : inferCategory(name);
  let quantity = Number(input.quantity);
  if (!Number.isFinite(quantity) || quantity < 0) quantity = 1;
  let unit = normalizeUnit(input.unit);
  if (unit === "dozen") { quantity *= 12; unit = "pc"; }
  return {
    id: input.id || uid(),
    name,
    category,
    location: STOCK_CATEGORIES.includes(input.location) ? input.location : category,
    quantity: Math.round(quantity * 1000) / 1000,
    unit,
    expiryDate: input.expiryDate || datePlusDays(defaultExpiryDays(name, category)),
    addedDate: input.addedDate || new Date().toISOString().slice(0, 10),
    source: input.source || "manual",
    lowStockThreshold: Number.isFinite(Number(input.lowStockThreshold))
      ? Number(input.lowStockThreshold) : defaultLowThreshold(unit),
    notes: input.notes || "",
  };
}

function normalizeItemName(name) {
  return String(name).toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\b(fresh|desi|organic|premium|pack|packet)\b/g, " ")
    .replace(/\btomatoes\b/g, "tomato").replace(/\bpotatoes\b/g, "potato")
    .replace(/\beggs\b/g, "egg").replace(/\bonions\b/g, "onion")
    .replace(/ies\b/g, "y").replace(/oes\b/g, "o").replace(/s\b/g, "")
    .replace(/\s+/g, " ").trim();
}

function findStockItem(name, unit) {
  const key = normalizeItemName(name);
  return state.inventory.find((i) =>
    normalizeItemName(i.name) === key && (!unit || i.unit === normalizeUnit(unit)));
}

/** Add to stock, merging duplicates (same normalised name + unit). */
function addToStock(input) {
  const item = makeStockItem(input);
  const existing = findStockItem(item.name, item.unit);
  if (existing) {
    existing.quantity = Math.round((existing.quantity + item.quantity) * 1000) / 1000;
    // Keep the sooner expiry — that's the batch to use first.
    if (item.expiryDate && (!existing.expiryDate || item.expiryDate < existing.expiryDate)) {
      existing.expiryDate = item.expiryDate;
    }
    existing.source = item.source;
    return existing;
  }
  state.inventory.unshift(item);
  return item;
}

function seedInventory() {
  const seed = [
    ["Amul Taaza Milk", 1000, "ml", "Dairy", 2],
    ["Eggs", 10, "pc", "Dairy", 12],
    ["Curd", 400, "g", "Dairy", 4],
    ["Paneer", 200, "g", "Dairy", 3],
    ["Tomato", 500, "g", "Vegetables", 3],
    ["Onion", 1.5, "kg", "Vegetables", 10],
    ["Potato", 1, "kg", "Vegetables", 12],
    ["Coriander", 1, "bunch", "Vegetables", 2],
    ["Banana", 6, "pc", "Fruits", 3],
    ["Basmati Rice", 5, "kg", "Pantry/Groceries", 180],
    ["Whole Wheat Atta", 5, "kg", "Pantry/Groceries", 90],
    ["Toor Dal", 1, "kg", "Pantry/Groceries", 180],
    ["Turmeric Powder", 100, "g", "Spices", 365],
    ["Garam Masala", 100, "g", "Spices", 365],
  ];
  return seed.map(([name, quantity, unit, category, expiry]) =>
    makeStockItem({ name, quantity, unit, category, expiryDate: datePlusDays(expiry), source: "seed" }));
}

/* ------------------------------------------------------------------ */
/* Receipt / bill text parser (real, local)                            */
/* Handles Blinkit / Zepto / BigBasket / DMart style lines.           */
/* Prices are ignored for stock; totals/taxes/delivery are filtered.  */
/* ------------------------------------------------------------------ */

const RECEIPT_NOISE = /\b(grand total|sub ?total|total amount|amount payable|to pay|bill total|net amount|mrp total|delivery|handling|platform fee|convenience|packaging charge|small cart|tip|discount|savings?|you saved|coupon|offer applied|gst|cgst|sgst|igst|tax|round ?off|invoice|bill no|order id|order no|date|time|address|phone|mobile|thank you|payment|paid via|upi|cash|card|wallet|fssai|gstin|customer|store|blinkit|zepto|bigbasket|dmart|items? total|qty total|free delivery|delivery partner|arriving|delivered)\b/i;

const SAMPLE_RECEIPT = [
  "Blinkit Order Summary",
  "Amul Taaza Toned Milk 500 ml x 2   ₹66",
  "Farm Fresh Tomato Desi 500 g   ₹24",
  "Onion 1 kg   ₹38",
  "Potato 1kg x 1   ₹32",
  "Eggs 12 pc   ₹84",
  "Milky Mist Paneer 200 g   ₹95",
  "Curd Cup 400 g   ₹35",
  "Coriander Leaves 100 g   ₹12",
  "Banana Robusta 6 pc   ₹42",
  "Aashirvaad Whole Wheat Atta 5 kg   ₹245",
  "Tata Sampann Toor Dal 1 kg   ₹165",
  "Delivery charge   ₹25",
  "Handling charge   ₹5",
  "CGST   ₹12.40",
  "Grand Total   ₹880",
].join("\n");

function parseReceiptText(text, source) {
  const items = [];
  for (const rawLine of String(text || "").split(/\n/)) {
    let line = rawLine.trim().replace(/\s+/g, " ");
    if (!line || line.length < 3) continue;
    if (RECEIPT_NOISE.test(line) && !/\b(kg|g|ml|litre|pc|pcs|pack)\b/i.test(line.replace(RECEIPT_NOISE, ""))) continue;
    if (/^(total|subtotal|delivery|gst|tax|discount|savings|amount|invoice|order)\b/i.test(line)) continue;

    // Strip prices: ₹66, Rs. 66, 66.00 at end, (MRP ₹80), 20% OFF
    line = line
      .replace(/\(.*?\)/g, " ")
      .replace(/\d+(\.\d+)?\s*%\s*off/gi, " ")
      .replace(/(?:₹|rs\.?|inr)\s*[\d,]+(?:\.\d+)?/gi, " ")
      .replace(/\s+[\d,]+\.\d{2}\s*$/g, " ")
      .replace(/\s+/g, " ").trim();
    if (!line || RECEIPT_NOISE.test(line)) continue;

    let quantity = 1;
    let unit = "pc";
    let name = line;

    // Multiplier: "x 2", "×2", "2 x", "Qty: 2"
    let multiplier = 1;
    const multAfter = name.match(/\b[x×]\s*(\d+(?:\.\d+)?)\b/i);
    const multBefore = name.match(/^(\d+(?:\.\d+)?)\s*[x×]\s+/i);
    const qtyLabel = name.match(/\bqty[:\s]*(\d+(?:\.\d+)?)\b/i);
    if (multAfter) { multiplier = parseFloat(multAfter[1]); name = name.replace(multAfter[0], " "); }
    else if (multBefore) { multiplier = parseFloat(multBefore[1]); name = name.replace(multBefore[0], " "); }
    else if (qtyLabel) { multiplier = parseFloat(qtyLabel[1]); name = name.replace(qtyLabel[0], " "); }

    // Pack size / weight / volume / count anywhere in the line
    const size = name.match(/(\d+(?:\.\d+)?)\s*(kg|kgs|g|gm|gms|grams?|ml|litres?|liters?|ltr|l|pcs?|pieces?|nos?|packets?|packs?|dozen|bunch(?:es)?)\b/i);
    if (size) {
      quantity = parseFloat(size[1]) * multiplier;
      unit = normalizeUnit(size[2]);
      name = name.replace(size[0], " ");
    } else if (multiplier !== 1) {
      quantity = multiplier;
      unit = "pack";
    } else {
      // Leading count: "2 Amul Milk" / trailing count: "Eggs 12"
      const leading = name.match(/^(\d+(?:\.\d+)?)\s+(?=[A-Za-z])/);
      const trailing = name.match(/\s(\d+(?:\.\d+)?)\s*$/);
      if (leading) { quantity = parseFloat(leading[1]); name = name.replace(leading[0], " "); }
      else if (trailing) { quantity = parseFloat(trailing[1]); name = name.replace(trailing[0], " "); }
    }

    name = name
      .replace(/\b(pack of|combo|value pack|family pack)\b/gi, " ")
      .replace(/[-–—|:,]+$/g, "").replace(/^[-–—|:,]+/g, "")
      .replace(/\s+/g, " ").trim();
    if (!name || name.length < 2 || /^\d+$/.test(name)) continue;
    if (RECEIPT_NOISE.test(name)) continue;

    items.push(makeStockItem({
      name, quantity, unit,
      category: inferCategory(name),
      source: source || "receipt-text",
    }));
  }
  return items;
}

/**
 * Stock phrases from a pin update:
 * "finished milk" · "used 2 eggs" · "bought 1kg tomatoes" · "out of curd"
 * Returns {action: "finish"|"consume"|"add", name, quantity, unit} or null.
 */
function parseStockPhrase(clause) {
  const text = clause.trim();
  let m = text.match(/^(?:finished|out of|no more|khatam)\s+(?:the\s+)?(.+)$/i);
  if (m) return { action: "finish", name: cleanStockName(m[1]), quantity: 0, unit: null };

  m = text.match(/^(?:used|consumed|ate|drank|finished)\s+(\d+(?:\.\d+)?)\s*(kg|g|gm|ml|litres?|l|pcs?|pieces?)?\s*(?:of\s+)?(.+)$/i);
  if (m) return { action: "consume", name: cleanStockName(m[3]), quantity: parseFloat(m[1]), unit: m[2] ? normalizeUnit(m[2]) : "pc" };

  m = text.match(/^(?:bought|got|purchased|added)\s+(?:(\d+(?:\.\d+)?)\s*(kg|g|gm|ml|litres?|l|pcs?|pieces?|packets?|packs?|dozen)\s+(?:of\s+)?)?(.+?)(?:\s+for\s+(?:₹|rs\.?)\s*[\d,]+)?$/i);
  if (m && m[3] && !/^(a|an|the)\s+(cab|ticket|flight)/i.test(m[3])) {
    return {
      action: "add", name: cleanStockName(m[3]),
      quantity: m[1] ? parseFloat(m[1]) : 1,
      unit: m[2] ? normalizeUnit(m[2]) : "pc",
    };
  }
  return null;
}

function cleanStockName(name) {
  return titleCase(String(name).replace(/\b(today|yesterday|just now|please)\b/gi, "").replace(/\s+/g, " ").trim());
}

/** Apply one stock update to state. Returns a human summary or null. */
function applyStockUpdate(update) {
  if (!update || !update.name) return null;
  if (update.action === "add") {
    const item = addToStock({ name: update.name, quantity: update.quantity, unit: update.unit, source: "voice-pin" });
    return `stocked ${item.name} (${formatQty(item)})`;
  }
  const existing = findStockItem(update.name, update.unit) || findStockItem(update.name);
  if (!existing) {
    if (update.action === "finish") {
      addToStock({ name: update.name, quantity: 0, unit: update.unit || "pc", source: "voice-pin" });
      return `${update.name} marked finished`;
    }
    return null;
  }
  if (update.action === "finish") existing.quantity = 0;
  else existing.quantity = Math.max(0, Math.round((existing.quantity - update.quantity) * 1000) / 1000);
  return `${existing.name} now ${formatQty(existing)}`;
}

function formatQty(item) {
  const q = Number(item.quantity);
  const pretty = Number.isInteger(q) ? q : parseFloat(q.toFixed(2));
  return `${pretty} ${item.unit}`;
}

function expiryInfo(item) {
  if (!item.expiryDate) return { days: null, label: "", cls: "" };
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const exp = new Date(item.expiryDate + "T00:00:00");
  const days = Math.round((exp - today) / 86400000);
  if (days < 0) return { days, label: `Expired ${-days}d ago`, cls: "badge-expired" };
  if (days === 0) return { days, label: "Expires today", cls: "badge-expired" };
  if (days <= 2) return { days, label: `Expires in ${days}d`, cls: "badge-soon" };
  return { days, label: `Exp ${item.expiryDate}`, cls: "badge-ok" };
}

function isLowStock(item) {
  return item.quantity > 0 && item.quantity <= item.lowStockThreshold;
}


/* ------------------------------------------------------------------ */
/* State + persistence                                                 */
/* ------------------------------------------------------------------ */

const STORAGE_KEY = "daily-life-os-v1";

function seedState() {
  return {
    tasklists: [
      {
        id: uid(),
        title: "✈️ Sri Lanka trip prep",
        source: "Sample pin update",
        createdAt: new Date().toISOString(),
        tasks: [
          { text: "Finish packing", done: false, priority: "high", due: "Today" },
          { text: "Book airport cab", done: false, priority: "high", due: "Tomorrow" },
          { text: "Charge headphones and power bank", done: true, priority: "medium", due: "Today" },
          { text: "Download offline maps", done: false, priority: "low", due: null },
        ],
      },
    ],
    expenses: [{ label: "For cab", amount: 450 }],
    shopping: [
      { item: "Eggs", done: false },
      { item: "Milk", done: false },
    ],
    reminders: [{ text: "Call Mom", due: "Tomorrow" }],
    health: [{ text: "Headache since morning", at: new Date().toISOString() }],
    foodLog: [],
    fridgeCards: [],
    inventory: seedInventory(),
  };
}

/** Migrate older saved state (pre-Fridge-Brain) without losing anything. */
function migrateState(saved) {
  const base = seedState();
  const merged = { ...base, ...saved };
  if (!Array.isArray(saved.inventory)) {
    // First run of Fridge Brain on an existing dashboard: seed stock so
    // the widget is alive; after that, inventory is fully user-owned.
    merged.inventory = seedInventory();
  } else {
    merged.inventory = saved.inventory.map((i) => makeStockItem(i));
  }
  return merged;
}

let state = loadState();

function loadState() {
  try {
    if (typeof localStorage === "undefined") return seedState();
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return migrateState(JSON.parse(saved));
  } catch (err) {
    console.warn("Could not load saved state", err);
  }
  return seedState();
}

function saveState() {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    }
  } catch (err) {
    console.warn("Could not save state (photo previews are not persisted)", err);
  }
}

function uid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

/* ------------------------------------------------------------------ */
/* Rendering                                                           */
/* ------------------------------------------------------------------ */

const els = typeof document === "undefined" ? {} : {
  grid: document.getElementById("widgetGrid"),
  expenses: document.getElementById("expenseList"),
  shopping: document.getElementById("shoppingList"),
  reminders: document.getElementById("reminderList"),
  health: document.getElementById("healthList"),
  photoResults: document.getElementById("photoResults"),
  toast: document.getElementById("toast"),
  stockGroups: document.getElementById("stockGroups"),
  reviewQueue: document.getElementById("reviewQueue"),
};

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

function formatINR(n) {
  return "₹" + Number(n).toLocaleString("en-IN");
}

function renderAll() {
  renderWidgets();
  renderStreams();
  renderStock();
  renderReview();
  renderStats();
  saveState();
}

/**
 * THE fancy bit: every tasklist from a pin update becomes its own
 * animated widget card with a progress ring, bar, chips and checkboxes.
 */
function renderWidgets() {
  if (!state.tasklists.length) {
    els.grid.innerHTML = `<div class="empty-state">No tasklist widgets yet.<br/>Say something like “finish packing, book cab, charge headphones” and watch one appear ✨</div>`;
    return;
  }

  els.grid.innerHTML = state.tasklists.map((list) => {
    const total = list.tasks.length;
    const done = list.tasks.filter((t) => t.done).length;
    const pct = total ? Math.round((done / total) * 100) : 0;
    const circumference = 2 * Math.PI * 26;
    const offset = circumference - (pct / 100) * circumference;

    const tasksHtml = list.tasks.map((task, i) => `
      <li class="task-item ${task.done ? "done" : ""}" style="animation-delay:${i * 60}ms">
        <input class="task-check" type="checkbox" ${task.done ? "checked" : ""}
               data-list="${list.id}" data-index="${i}" aria-label="Mark ${escapeHtml(task.text)} done" />
        <span class="task-text">${escapeHtml(task.text)}</span>
        ${task.due ? `<span class="chip chip-due">${escapeHtml(task.due)}</span>` : ""}
        <span class="chip chip-${task.priority}">${task.priority}</span>
      </li>`).join("");

    return `
    <article class="task-widget" data-widget="${list.id}">
      <div class="widget-head">
        <div>
          <h3 class="widget-title">${escapeHtml(list.title)}</h3>
          <div class="widget-source">🎙️ ${escapeHtml(list.source || "Pin update")} · ${new Date(list.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</div>
        </div>
        <button class="widget-delete" type="button" data-delete="${list.id}" aria-label="Delete widget">✕</button>
      </div>
      <div class="progress-wrap">
        <svg class="progress-ring" width="64" height="64" viewBox="0 0 64 64">
          <defs>
            <linearGradient id="ringGradient" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#8b5cf6" />
              <stop offset="55%" stop-color="#ec4899" />
              <stop offset="100%" stop-color="#22d3ee" />
            </linearGradient>
          </defs>
          <circle class="track" cx="32" cy="32" r="26" fill="none" stroke-width="7" />
          <circle class="bar" cx="32" cy="32" r="26" fill="none" stroke-width="7"
                  stroke-dasharray="${circumference}" stroke-dashoffset="${offset}" />
        </svg>
        <div class="progress-meta">
          <strong>${pct}%</strong>
          <span>${done} of ${total} done</span>
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
        </div>
      </div>
      <ul class="task-list">${tasksHtml}</ul>
      ${pct === 100 ? `<div class="widget-complete">🎉 All done — nice work!</div>` : ""}
    </article>`;
  }).join("");

  els.grid.querySelectorAll(".task-check").forEach((box) => {
    box.addEventListener("change", () => {
      const list = state.tasklists.find((l) => l.id === box.dataset.list);
      if (!list) return;
      list.tasks[Number(box.dataset.index)].done = box.checked;
      const allDone = list.tasks.every((t) => t.done);
      renderAll();
      if (allDone && box.checked) {
        launchConfetti();
        showToast("🎉 Tasklist complete!");
      }
    });
  });

  els.grid.querySelectorAll("[data-delete]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.tasklists = state.tasklists.filter((l) => l.id !== btn.dataset.delete);
      renderAll();
      showToast("Widget removed");
    });
  });
}

function renderStreams() {
  els.expenses.innerHTML = state.expenses.length
    ? state.expenses.map((e) => `<li><span>${escapeHtml(e.label)}</span><span class="amount">${formatINR(e.amount)}</span></li>`).join("")
    : `<li class="empty">No expenses logged yet</li>`;

  els.shopping.innerHTML = state.shopping.length
    ? state.shopping.map((s, i) => `<li><span>${s.done ? "✅" : "🛒"} ${escapeHtml(s.item)}</span><button class="ghost-btn" style="padding:4px 10px" data-shop="${i}" type="button">${s.done ? "Undo" : "Bought"}</button></li>`).join("")
    : `<li class="empty">Shopping list is clear</li>`;

  els.shopping.querySelectorAll("[data-shop]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const item = state.shopping[Number(btn.dataset.shop)];
      item.done = !item.done;
      renderAll();
    });
  });

  els.reminders.innerHTML = state.reminders.length
    ? state.reminders.map((r) => `<li><span>${escapeHtml(r.text)}</span>${r.due ? `<span class="chip chip-due">${escapeHtml(r.due)}</span>` : ""}</li>`).join("")
    : `<li class="empty">No reminders</li>`;

  els.health.innerHTML = state.health.length
    ? state.health.map((h) => `<li><span>${escapeHtml(h.text)}</span></li>`).join("")
    : `<li class="empty">No health notes</li>`;
}

function renderStats() {
  const openTasks = state.tasklists.reduce((n, l) => n + l.tasks.filter((t) => !t.done).length, 0);
  const spend = state.expenses.reduce((n, e) => n + Number(e.amount || 0), 0);
  const toBuy = state.shopping.filter((s) => !s.done).length;
  const calories = state.foodLog.reduce((n, f) => n + Number(f.calories || 0), 0);
  const protein = state.foodLog.reduce((n, f) => n + Number(f.protein_g || 0), 0);

  document.getElementById("statTasks").textContent = openTasks;
  document.getElementById("statSpend").textContent = formatINR(spend);
  document.getElementById("statShopping").textContent = toBuy;
  document.getElementById("statCalories").textContent = calories.toLocaleString("en-IN");
  document.getElementById("statProtein").textContent = protein + "g";
  const inStock = state.inventory.filter((i) => i.quantity > 0).length;
  document.getElementById("statStock").textContent = inStock;
  document.getElementById("stockCountPill").textContent = `${inStock} in stock`;
  const expiring = state.inventory.filter((i) => i.quantity > 0 && expiryInfo(i).days !== null && expiryInfo(i).days <= 2).length;
  const low = state.inventory.filter(isLowStock).length;
  document.getElementById("stockExpiryPill").textContent = `${expiring} expiring ≤2d`;
  document.getElementById("stockLowPill").textContent = `${low} low`;
}

/* ------------------------------------------------------------------ */
/* Fridge Brain UI: stock dashboard + review-before-add queue          */
/* ------------------------------------------------------------------ */

let pendingReview = null; // {source, demo, notes, previewUrl, items[]}
let stockSearchTerm = "";
let stockFilterCategory = "All";

function consumeStep(item) {
  if (item.unit === "g" || item.unit === "ml") return 100;
  if (item.unit === "kg" || item.unit === "L") return 0.25;
  return 1;
}

function renderStock() {
  if (!els.stockGroups) return;
  const term = stockSearchTerm.toLowerCase();
  const visible = state.inventory.filter((i) =>
    (stockFilterCategory === "All" || i.location === stockFilterCategory || i.category === stockFilterCategory) &&
    (!term || i.name.toLowerCase().includes(term) || i.category.toLowerCase().includes(term)));

  if (!visible.length) {
    els.stockGroups.innerHTML = `<div class="empty-state">No stock matches. Paste a bill above, upload a screenshot, or add an item manually 🧊</div>`;
    return;
  }

  const groups = {};
  for (const item of visible) (groups[item.location] = groups[item.location] || []).push(item);
  const order = STOCK_CATEGORIES.filter((c) => groups[c]);

  els.stockGroups.innerHTML = order.map((location) => {
    const items = groups[location].slice().sort((a, b) =>
      (expiryInfo(a).days ?? 9999) - (expiryInfo(b).days ?? 9999) || a.name.localeCompare(b.name));
    const rows = items.map((item) => {
      const exp = expiryInfo(item);
      const finished = item.quantity <= 0;
      return `
      <li class="stock-item ${finished ? "finished" : ""}">
        <div class="stock-main">
          <strong>${escapeHtml(item.name)}</strong>
          <span class="stock-meta">${escapeHtml(item.category)} · ${escapeHtml(item.source)} · added ${escapeHtml(item.addedDate)}</span>
          <span class="stock-badges">
            ${finished ? `<span class="badge badge-expired">Finished</span>` : ""}
            ${!finished && isLowStock(item) ? `<span class="badge badge-soon">Low stock</span>` : ""}
            ${exp.label ? `<span class="badge ${exp.cls}">${escapeHtml(exp.label)}</span>` : ""}
          </span>
        </div>
        <div class="stock-controls-row">
          <button type="button" class="qty-btn" data-stock-dec="${item.id}" aria-label="Use some ${escapeHtml(item.name)}">−</button>
          <span class="stock-qty">${escapeHtml(formatQty(item))}</span>
          <button type="button" class="qty-btn" data-stock-inc="${item.id}" aria-label="Add more ${escapeHtml(item.name)}">+</button>
          ${finished ? "" : `<button type="button" class="ghost-btn mini-btn" data-stock-finish="${item.id}">Finished</button>`}
          <button type="button" class="widget-delete" data-stock-delete="${item.id}" aria-label="Remove ${escapeHtml(item.name)}">✕</button>
        </div>
      </li>`;
    }).join("");
    return `<div class="stock-group"><h3>${groupEmoji(location)} ${escapeHtml(location)} <span class="group-count">${items.length}</span></h3><ul class="stock-list">${rows}</ul></div>`;
  }).join("");

  const adjust = (id, delta) => {
    const item = state.inventory.find((i) => i.id === id);
    if (!item) return;
    item.quantity = Math.max(0, Math.round((item.quantity + delta) * 1000) / 1000);
    renderAll();
    if (item.quantity === 0) showToast(`🧊 ${item.name} finished — added to auto shopping candidates`);
  };
  els.stockGroups.querySelectorAll("[data-stock-inc]").forEach((b) =>
    b.addEventListener("click", () => { const i = state.inventory.find((x) => x.id === b.dataset.stockInc); adjust(b.dataset.stockInc, consumeStep(i)); }));
  els.stockGroups.querySelectorAll("[data-stock-dec]").forEach((b) =>
    b.addEventListener("click", () => { const i = state.inventory.find((x) => x.id === b.dataset.stockDec); adjust(b.dataset.stockDec, -consumeStep(i)); }));
  els.stockGroups.querySelectorAll("[data-stock-finish]").forEach((b) =>
    b.addEventListener("click", () => {
      const item = state.inventory.find((i) => i.id === b.dataset.stockFinish);
      if (item) { item.quantity = 0; renderAll(); showToast(`🧊 ${item.name} marked finished`); }
    }));
  els.stockGroups.querySelectorAll("[data-stock-delete]").forEach((b) =>
    b.addEventListener("click", () => {
      state.inventory = state.inventory.filter((i) => i.id !== b.dataset.stockDelete);
      renderAll(); showToast("Removed from stock");
    }));
}

function groupEmoji(location) {
  return { Fridge: "🧊", Vegetables: "🥦", Fruits: "🍎", "Pantry/Groceries": "🛒", Freezer: "❄️", Dairy: "🥛", Spices: "🌶️", Household: "🧼" }[location] || "📦";
}

function renderReview() {
  if (!els.reviewQueue) return;
  if (!pendingReview) { els.reviewQueue.innerHTML = ""; return; }
  const rows = pendingReview.items.map((item, idx) => `
    <div class="review-row" data-review-row="${idx}">
      <input type="text" value="${escapeHtml(item.name)}" data-rf="name" aria-label="Item name" />
      <input type="number" min="0" step="any" value="${item.quantity}" data-rf="quantity" aria-label="Quantity" />
      <select data-rf="unit" aria-label="Unit">${STOCK_UNITS.map((u) => `<option ${u === item.unit ? "selected" : ""}>${u}</option>`).join("")}</select>
      <select data-rf="category" aria-label="Category">${STOCK_CATEGORIES.map((c) => `<option ${c === item.category ? "selected" : ""}>${c}</option>`).join("")}</select>
      <input type="date" value="${item.expiryDate || ""}" data-rf="expiryDate" aria-label="Expiry date" />
      <button type="button" class="widget-delete" data-review-remove="${idx}" aria-label="Remove row">✕</button>
    </div>`).join("");
  els.reviewQueue.innerHTML = `
    <div class="review-box">
      <div class="review-head">
        <div>
          <strong>🧾 Review before adding to stock</strong>
          <span class="stock-meta">${escapeHtml(pendingReview.source)} · ${pendingReview.items.length} item(s)${pendingReview.demo ? " · demo extraction" : ""}</span>
        </div>
        ${pendingReview.demo ? `<span class="demo-badge">Demo extraction</span>` : ""}
      </div>
      ${pendingReview.previewUrl ? `<img class="review-preview" src="${pendingReview.previewUrl}" alt="Uploaded bill or screenshot preview" />` : ""}
      ${pendingReview.notes && pendingReview.notes.length ? `<p class="status">${pendingReview.notes.map(escapeHtml).join(" ")}</p>` : ""}
      <div class="review-rows">${rows || `<p class="status">No items extracted — paste clearer bill text or add manually.</p>`}</div>
      <div class="capture-actions">
        <button type="button" class="primary-btn" id="confirmReviewBtn">✅ Confirm — add to stock</button>
        <button type="button" class="ghost-btn" id="cancelReviewBtn">Cancel</button>
      </div>
    </div>`;

  els.reviewQueue.querySelectorAll("[data-review-remove]").forEach((b) =>
    b.addEventListener("click", () => { readReviewInputs(); pendingReview.items.splice(Number(b.dataset.reviewRemove), 1); renderReview(); }));
  const confirmBtn = document.getElementById("confirmReviewBtn");
  if (confirmBtn) confirmBtn.addEventListener("click", confirmReview);
  const cancelBtn = document.getElementById("cancelReviewBtn");
  if (cancelBtn) cancelBtn.addEventListener("click", () => { pendingReview = null; renderReview(); showToast("Review discarded — stock unchanged"); });
}

function readReviewInputs() {
  if (!pendingReview) return;
  els.reviewQueue.querySelectorAll("[data-review-row]").forEach((row) => {
    const item = pendingReview.items[Number(row.dataset.reviewRow)];
    if (!item) return;
    row.querySelectorAll("[data-rf]").forEach((input) => {
      const field = input.dataset.rf;
      item[field] = field === "quantity" ? Number(input.value) : input.value;
    });
    item.location = item.category;
  });
}

function confirmReview() {
  readReviewInputs();
  const items = pendingReview.items.filter((i) => i.name && i.name.trim() && Number(i.quantity) > 0);
  items.forEach((i) => addToStock({ ...i, source: pendingReview.demo ? "receipt-photo-demo" : "receipt-text" }));
  const count = items.length;
  pendingReview = null;
  renderAll();
  showToast(`🧊 ${count} item(s) added to stock (duplicates merged)`);
  document.getElementById("fridgeBrain").scrollIntoView({ behavior: "smooth", block: "start" });
}

function startReview(items, source, opts) {
  pendingReview = { items, source, demo: !!(opts && opts.demo), notes: (opts && opts.notes) || [], previewUrl: (opts && opts.previewUrl) || null };
  renderReview();
  if (els.reviewQueue) els.reviewQueue.scrollIntoView({ behavior: "smooth", block: "center" });
}

function autoShoppingFromStock() {
  const needed = state.inventory.filter((i) => i.quantity <= 0 || isLowStock(i));
  let added = 0;
  for (const item of needed) {
    if (!state.shopping.some((s) => !s.done && normalizeItemName(s.item) === normalizeItemName(item.name))) {
      state.shopping.unshift({ item: item.name, done: false });
      added++;
    }
  }
  renderAll();
  showToast(added ? `🛒 Added ${added} low/finished item(s) to shopping` : "🛒 Nothing low or finished right now");
  return added;
}

function setupFridgeBrain() {
  const categorySelect = document.getElementById("stockCategory");
  categorySelect.innerHTML = STOCK_CATEGORIES.map((c) => `<option>${c}</option>`).join("");
  const filter = document.getElementById("stockFilter");
  filter.innerHTML = `<option value="All">All categories</option>` + STOCK_CATEGORIES.map((c) => `<option>${c}</option>`).join("");
  filter.addEventListener("change", () => { stockFilterCategory = filter.value; renderStock(); });
  document.getElementById("stockSearch").addEventListener("input", (e) => { stockSearchTerm = e.target.value; renderStock(); });
  document.getElementById("autoShoppingBtn").addEventListener("click", autoShoppingFromStock);

  document.getElementById("parseReceiptBtn").addEventListener("click", () => {
    const text = document.getElementById("receiptText").value;
    const items = parseReceiptText(text, "receipt-text");
    if (!items.length) { showToast("No items found in that bill text — try the sample receipt"); return; }
    startReview(items, "Pasted bill / receipt text");
  });
  document.getElementById("sampleReceiptBtn").addEventListener("click", () => {
    document.getElementById("receiptText").value = SAMPLE_RECEIPT;
    startReview(parseReceiptText(SAMPLE_RECEIPT, "sample-receipt"), "Sample Blinkit-style receipt");
  });

  document.getElementById("addStockForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const name = document.getElementById("stockName").value.trim();
    if (!name) return;
    const expiry = document.getElementById("stockExpiry").value;
    addToStock({
      name,
      quantity: Number(document.getElementById("stockQty").value) || 1,
      unit: document.getElementById("stockUnit").value,
      category: categorySelect.value,
      expiryDate: expiry || undefined,
      source: "manual",
    });
    e.target.reset();
    document.getElementById("stockQty").value = 1;
    renderAll();
    showToast(`🧊 ${name} added to stock`);
  });
}


/* ------------------------------------------------------------------ */
/* Capture flow                                                        */
/* ------------------------------------------------------------------ */

function tasklistTitle(tasks) {
  const joined = tasks.map((t) => t.text.toLowerCase()).join(" ");
  if (/pack|flight|airport|trip|travel|cab/.test(joined)) return "✈️ Trip tasklist";
  if (/clean|home|kitchen|laundry/.test(joined)) return "🏠 Home tasklist";
  if (/gym|workout|run/.test(joined)) return "💪 Fitness tasklist";
  return "✨ Pin tasklist";
}

async function handleUtterance(text) {
  const clean = text.trim();
  if (!clean) {
    showToast("Say or type an update first 🎙️");
    return;
  }

  const parsed = await MockAI.parseUtterance(clean);
  const created = [];

  if (parsed.tasks.length) {
    state.tasklists.unshift({
      id: uid(),
      title: tasklistTitle(parsed.tasks),
      source: clean.length > 90 ? clean.slice(0, 90) + "…" : clean,
      createdAt: new Date().toISOString(),
      tasks: parsed.tasks,
    });
    created.push(`tasklist widget (${parsed.tasks.length} tasks)`);
  }
  if (parsed.expenses.length) {
    state.expenses.unshift(...parsed.expenses);
    created.push(`${parsed.expenses.length} expense(s)`);
  }
  if (parsed.shopping.length) {
    state.shopping.unshift(...parsed.shopping);
    created.push(`${parsed.shopping.length} shopping item(s)`);
  }
  if (parsed.reminders.length) {
    state.reminders.unshift(...parsed.reminders);
    created.push(`${parsed.reminders.length} reminder(s)`);
  }
  if (parsed.health.length) {
    state.health.unshift(...parsed.health);
    created.push(`${parsed.health.length} health note(s)`);
  }
  if (parsed.stockUpdates && parsed.stockUpdates.length) {
    const summaries = parsed.stockUpdates.map(applyStockUpdate).filter(Boolean);
    if (summaries.length) created.push(`stock: ${summaries.join(", ")}`);
  }

  renderAll();
  showToast(created.length ? `✨ Created: ${created.join(" · ")}` : "Nothing recognised — try a sample update");
  document.getElementById("widgetGrid").scrollIntoView({ behavior: "smooth", block: "start" });
}

/* Voice: Web Speech API, tap-to-start / tap-to-stop ONLY.
   No auto-stop timeout: recording continues until Jay taps stop.
   iOS Safari ends recognition sessions on its own (silence/session
   limits, continuous=false) — when that happens and the user hasn't
   tapped stop, we seamlessly start a fresh session and keep
   appending to the same transcript, so it feels continuous.
   Permission/service errors stop the restart loop with a fallback. */
function setupVoice() {
  const micBtn = document.getElementById("micBtn");
  const micIcon = micBtn.querySelector(".mic-icon");
  const status = document.getElementById("voiceStatus");
  const input = document.getElementById("utteranceInput");
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const isIOS =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  if (!SpeechRecognition) {
    status.textContent =
      "Voice recognition isn't available in this browser — type your update instead (Safari/Chrome support voice where permitted).";
    micBtn.addEventListener("click", () => {
      showToast("Voice not supported here — text works great ⌨️");
      input.focus();
    });
    return;
  }

  const STOP_FALLBACK_MS = 1200; // if onend never fires after stop()
  const RESTART_DELAY_MS = 250; // gap between iOS sessions
  const MAX_FAST_FAILURES = 5; // restart-loop guard (instant failures only)

  let recognition = null; // current session's object (replaced on restart)
  let listening = false; // user intent: recording until manual stop
  let stopping = false;
  let session = null; // survives restarts: {base, finalText, interimText, done, processed, fastFailures}
  let startedAt = 0; // elapsed timer runs across restarts
  let recStartedAt = 0;
  let tickTimer = null;
  let restartTimer = null;
  let stopFallbackTimer = null;

  const elapsed = () => {
    const secs = Math.floor((Date.now() - startedAt) / 1000);
    return Math.floor(secs / 60) + ":" + String(secs % 60).padStart(2, "0");
  };

  function renderStatus() {
    if (!listening || !session) return;
    const heard = (session.finalText + " " + session.interimText).trim();
    status.textContent =
      "🔴 Listening… " + elapsed() + " — tap the mic to stop" +
      (heard ? " · “" + heard + "”" : "");
  }

  function syncInput() {
    if (!session) return;
    input.value = [session.base, session.finalText.trim(), session.interimText.trim()]
      .filter(Boolean)
      .join(" ");
  }

  function setListeningUI(on) {
    micBtn.classList.toggle("listening", on);
    micBtn.classList.remove("stopping");
    micBtn.disabled = false; // never leave it disabled/stuck
    micBtn.setAttribute("aria-pressed", on ? "true" : "false");
    micBtn.setAttribute("aria-label", on ? "Stop voice capture" : "Start voice capture");
    if (micIcon) micIcon.textContent = on ? "⏹️" : "🎙️";
  }

  function clearTimers() {
    [tickTimer, restartTimer, stopFallbackTimer].forEach((t) => t && clearTimeout(t));
    tickTimer = restartTimer = stopFallbackTimer = null;
  }

  /* Single exit path: manual stop, fatal error, page hide. Idempotent.
     Recognition ending on its own does NOT come here — it restarts. */
  function finishSession(message, opts) {
    opts = opts || {};
    if (!session || session.done) return;
    session.done = true;
    // Preserve any interim words not yet finalised.
    if (session.interimText.trim()) {
      session.finalText = (session.finalText + " " + session.interimText).trim();
      session.interimText = "";
      syncInput();
    }
    const heard = session.finalText.trim();
    const fullText = input.value.trim();
    clearTimers();
    listening = false;
    stopping = false;
    recognition = null;
    setListeningUI(false);
    if (message) status.textContent = message;
    if (opts.focusInput) input.focus();
    if (!opts.skipProcess && heard && fullText && !session.processed) {
      session.processed = true;
      handleUtterance(fullText);
    }
    session = null;
  }

  function scheduleRestart() {
    if (!listening || stopping || !session || session.done) return;
    clearTimeout(restartTimer);
    restartTimer = setTimeout(() => {
      restartTimer = null;
      if (listening && !stopping && session && !session.done) startRecognition();
    }, RESTART_DELAY_MS);
  }

  /* iOS ended the session by itself: commit interim, restart, keep going. */
  function handleSessionEnd(rec) {
    if (rec !== recognition) return; // stale object
    recognition = null;
    if (!session || session.done) return;
    if (session.interimText.trim()) {
      session.finalText = (session.finalText + " " + session.interimText).trim();
      session.interimText = "";
      syncInput();
    }
    if (stopping) {
      finishSession("Got it — widgets created. Tap the mic to add more.");
      return;
    }
    if (!listening) return;
    // Restart-loop guard: only instant, result-less failures count.
    // Normal silence/session ends (seconds long) restart forever,
    // until Jay taps stop — no auto-stop timeout.
    const ranMs = Date.now() - recStartedAt;
    if (ranMs < 800) {
      session.fastFailures += 1;
      if (session.fastFailures > MAX_FAST_FAILURES) {
        finishSession(
          "🎙️ Voice keeps failing to start here — type your update below instead.",
          { focusInput: true }
        );
        return;
      }
    } else {
      session.fastFailures = 0;
    }
    renderStatus();
    scheduleRestart();
  }

  function startRecognition() {
    if (!session || session.done) return;
    // Fresh object every (re)start — a reused one wedges on iOS Safari.
    const rec = new SpeechRecognition();
    recognition = rec;
    rec.lang = "en-IN";
    rec.interimResults = true;
    rec.continuous = !isIOS; // iOS: single-utterance; we restart manually
    rec.maxAlternatives = 1;

    rec.onspeechstart = () => {
      if (session) session.fastFailures = 0;
    };

    rec.onresult = (event) => {
      if (rec !== recognition || !session || session.done) return;
      session.fastFailures = 0;
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) {
          session.finalText = (session.finalText + " " + result[0].transcript).trim();
        } else {
          interim += result[0].transcript;
        }
      }
      session.interimText = interim;
      syncInput(); // live interim results, appended across restarts
      renderStatus();
    };

    rec.onnomatch = () => {
      // Not fatal: onend follows and we restart, still listening.
      renderStatus();
    };

    rec.onerror = (event) => {
      if (rec !== recognition || !session || session.done) return;
      const err = event.error || "unknown";
      if (err === "aborted" && stopping) return; // our own stop
      // Fatal: never restart-loop on permission/service problems.
      const fatal = {
        "not-allowed": "🎙️ Mic permission denied — allow microphone access, or just type your update below.",
        "service-not-allowed": "🎙️ Voice service isn't allowed here — type your update below instead.",
        "audio-capture": "🎙️ No microphone found — type your update below instead.",
      }[err];
      if (fatal) {
        finishSession(fatal, { focusInput: true });
        return;
      }
      // Recoverable (no-speech, network, aborted, …): onend normally
      // follows and restarts. If it doesn't, restart ourselves.
      clearTimeout(restartTimer);
      restartTimer = setTimeout(() => {
        restartTimer = null;
        if (rec === recognition) handleSessionEnd(rec);
      }, 800);
    };

    rec.onend = () => handleSessionEnd(rec);

    try {
      recStartedAt = Date.now();
      rec.start();
    } catch (err) {
      // InvalidStateError etc.: treat like an instant session end.
      handleSessionEnd(rec);
    }
  }

  function startListening() {
    if (listening || stopping) return; // guard double-start
    session = {
      base: input.value.trim(),
      finalText: "",
      interimText: "",
      done: false,
      processed: false,
      fastFailures: 0,
    };
    listening = true;
    startedAt = Date.now();
    setListeningUI(true);
    renderStatus();
    tickTimer = setInterval(renderStatus, 500);
    startRecognition();
  }

  function stopListening() {
    if (!listening) return;
    if (stopping) {
      // Second tap while stopping: force-abort and reset now.
      try { recognition && recognition.abort(); } catch (e) { /* already dead */ }
      finishSession("Stopped — your words are in the box above.");
      return;
    }
    stopping = true;
    clearTimeout(restartTimer); // manual stop cancels any pending restart
    restartTimer = null;
    micBtn.classList.add("stopping");
    status.textContent = "Stopping…";
    if (!recognition) {
      // Between iOS sessions: nothing to stop, finish immediately.
      finishSession("Got it — widgets created. Tap the mic to add more.");
      return;
    }
    try {
      recognition.stop(); // lets final results flush, then onend
    } catch (e) {
      try { recognition.abort(); } catch (e2) { /* ignore */ }
      finishSession("Stopped — your words are in the box above.");
      return;
    }
    // iOS sometimes never fires onend after stop(): don't wedge.
    stopFallbackTimer = setTimeout(() => {
      try { recognition && recognition.abort(); } catch (e) { /* ignore */ }
      finishSession("Stopped — your words are in the box above.");
    }, STOP_FALLBACK_MS);
  }

  // Cleanup if the page goes away mid-recording (no restart after).
  function cleanupOnHide() {
    if (!listening) return;
    stopping = true;
    clearTimeout(restartTimer);
    try { recognition && recognition.abort(); } catch (e) { /* ignore */ }
    finishSession("Voice stopped — your words are in the box above.", { skipProcess: true });
  }
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") cleanupOnHide();
  });
  window.addEventListener("pagehide", cleanupOnHide);

  micBtn.addEventListener("click", () => {
    if (listening) stopListening(); // tap again = the only stop
    else startListening();
  });
}

/* ------------------------------------------------------------------ */
/* PWA: service worker + install hint                                  */
/* ------------------------------------------------------------------ */

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  const isLocal = ["localhost", "127.0.0.1"].includes(window.location.hostname);
  if (window.location.protocol !== "https:" && !isLocal) return;
  window.addEventListener("load", () => {
    // Relative path: scope resolves to /daily-life-os/ on GitHub Pages.
    navigator.serviceWorker.register("sw.js").catch(() => {
      /* offline support is a bonus; never break the app for it */
    });
  });
}

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true // iOS Safari home-screen app
  );
}

function setupInstallHint() {
  const hint = document.getElementById("installHint");
  if (!hint) return;
  const DISMISS_KEY = "daily-life-os-install-hint-dismissed";
  let dismissed = false;
  try { dismissed = localStorage.getItem(DISMISS_KEY) === "1"; } catch (e) { /* private mode */ }
  if (isStandalone() || dismissed) {
    hint.hidden = true;
    return;
  }
  hint.hidden = false;

  document.getElementById("installDismiss").addEventListener("click", () => {
    hint.hidden = true;
    try { localStorage.setItem(DISMISS_KEY, "1"); } catch (e) { /* ignore */ }
  });

  // Android/Chrome: offer the real install prompt when available.
  let deferredPrompt = null;
  const installBtn = document.getElementById("installBtn");
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event;
    installBtn.hidden = false;
    document.getElementById("installHintSteps").textContent =
      "Add Daily Life OS to your home screen — it opens full-screen like an app and works offline.";
  });
  installBtn.addEventListener("click", async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice.catch(() => null);
    deferredPrompt = null;
    installBtn.hidden = true;
    hint.hidden = true;
  });
  window.addEventListener("appinstalled", () => { hint.hidden = true; });
}


/* ------------------------------------------------------------------ */
/* Photo snapshots (demo analysis)                                     */
/* ------------------------------------------------------------------ */

function setupSnapshots() {
  document.getElementById("foodInput").addEventListener("change", async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    const previewUrl = URL.createObjectURL(file);
    const result = await MockAI.analyzeFood(file);
    state.foodLog.unshift(result);
    renderAll();
    prependPhotoCard(`
      <span class="demo-badge">Demo estimate</span>
      <h3>🍽️ ${escapeHtml(result.dish)}</h3>
      <div class="macro-row">
        <div class="macro"><strong>${result.calories}</strong><span>kcal</span></div>
        <div class="macro"><strong>${result.protein_g}g</strong><span>protein</span></div>
        <div class="macro"><strong>${result.carbs_g}g</strong><span>carbs</span></div>
        <div class="macro"><strong>${result.fat_g}g</strong><span>fat</span></div>
      </div>
      <ul>${result.notes.map((n) => `<li>${escapeHtml(n)}</li>`).join("")}</ul>
    `, previewUrl);
    showToast("🍽️ Meal logged (demo estimate)");
    event.target.value = "";
  });

  document.getElementById("fridgeInput").addEventListener("change", async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    const previewUrl = URL.createObjectURL(file);
    const result = await MockAI.extractReceiptImage(file);
    startReview(result.items, result.source || "Screenshot / bill photo", {
      demo: result.demo, notes: result.notes, previewUrl,
    });
    showToast("🧾 Screenshot received — review extracted items before adding to stock");
    event.target.value = "";
  });
}

function prependPhotoCard(innerHtml, previewUrl) {
  const card = document.createElement("article");
  card.className = "photo-card glass";
  card.innerHTML = `<img src="${previewUrl}" alt="Uploaded snapshot preview" />` + innerHtml;
  els.photoResults.prepend(card);
  card.scrollIntoView({ behavior: "smooth", block: "center" });
}

/* ------------------------------------------------------------------ */
/* Toast + confetti                                                    */
/* ------------------------------------------------------------------ */

let toastTimer;
function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove("show"), 3200);
}

function launchConfetti() {
  const canvas = document.getElementById("confettiCanvas");
  const ctx = canvas.getContext("2d");
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  const colors = ["#8b5cf6", "#ec4899", "#22d3ee", "#34d399", "#fbbf24"];
  const pieces = Array.from({ length: 140 }, () => ({
    x: Math.random() * canvas.width,
    y: -20 - Math.random() * canvas.height * 0.4,
    size: 5 + Math.random() * 7,
    speed: 2 + Math.random() * 3.5,
    drift: -1.5 + Math.random() * 3,
    color: colors[Math.floor(Math.random() * colors.length)],
    rotation: Math.random() * Math.PI,
  }));
  const start = performance.now();
  (function frame(now) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const p of pieces) {
      p.y += p.speed;
      p.x += p.drift;
      p.rotation += 0.08;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
      ctx.restore();
    }
    if (now - start < 2200) requestAnimationFrame(frame);
    else ctx.clearRect(0, 0, canvas.width, canvas.height);
  })(start);
}

/* ------------------------------------------------------------------ */
/* Boot                                                                */
/* ------------------------------------------------------------------ */

if (typeof document !== "undefined") {
  document.getElementById("todayLabel").textContent = new Date().toLocaleDateString("en-IN", {
    weekday: "short", day: "numeric", month: "short", year: "numeric",
  });

  document.getElementById("parseBtn").addEventListener("click", () => {
    handleUtterance(document.getElementById("utteranceInput").value);
  });

  document.getElementById("sampleBtn").addEventListener("click", () => {
    const sample = "Paid ₹450 for cab, remind me to call Mom tomorrow, buy eggs and milk, headache since morning, finish packing, book airport cab, charge headphones";
    document.getElementById("utteranceInput").value = sample;
    handleUtterance(sample);
  });

  document.getElementById("resetBtn").addEventListener("click", () => {
    localStorage.removeItem(STORAGE_KEY);
    state = seedState();
    els.photoResults.innerHTML = "";
    pendingReview = null;
    renderAll();
    showToast("Demo reset ✨");
  });

  setupVoice();
  registerServiceWorker();
  setupInstallHint();
  setupSnapshots();
  setupFridgeBrain();
  renderAll();
}

/* Node export for parser tests (ignored in browser) */
if (typeof module !== "undefined" && module.exports) {
  module.exports = { parseReceiptText, parseStockPhrase, parseUtteranceLocally, makeStockItem, inferCategory, SAMPLE_RECEIPT };
}
