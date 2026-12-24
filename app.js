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

  /** TODO(real-ai): send the image to a vision model; see docs/ai-adapters.md. */
  async analyzeFridge(/* file */) {
    await delay(650);
    return {
      demo: true,
      items: [
        { name: "Milk", qty: "1 pack", expires_in_days: 1 },
        { name: "Eggs", qty: "6 left", expires_in_days: 5 },
        { name: "Paneer", qty: "200 g", expires_in_days: 2 },
        { name: "Tomatoes", qty: "4", expires_in_days: 3 },
        { name: "Leftover dal", qty: "1 bowl", expires_in_days: 1 },
      ],
      cook_first: ["Leftover dal + rice", "Paneer bhurji before paneer expires"],
      shopping: ["Curd", "Onions", "Coffee"],
      notes: ["Demo inventory — connect a vision model for real analysis."],
    };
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
  const result = { tasks: [], expenses: [], shopping: [], reminders: [], health: [] };
  const clauses = rawText
    .split(/[,;\n]| and then | then /i)
    .map((c) => c.trim().replace(/\.$/, ""))
    .filter(Boolean);

  for (const clause of clauses) {
    const lower = clause.toLowerCase();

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
  };
}

let state = loadState();

function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return JSON.parse(saved);
  } catch (err) {
    console.warn("Could not load saved state", err);
  }
  return seedState();
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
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

const els = {
  grid: document.getElementById("widgetGrid"),
  expenses: document.getElementById("expenseList"),
  shopping: document.getElementById("shoppingList"),
  reminders: document.getElementById("reminderList"),
  health: document.getElementById("healthList"),
  photoResults: document.getElementById("photoResults"),
  toast: document.getElementById("toast"),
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

  renderAll();
  showToast(created.length ? `✨ Created: ${created.join(" · ")}` : "Nothing recognised — try a sample update");
  document.getElementById("widgetGrid").scrollIntoView({ behavior: "smooth", block: "start" });
}

/* Voice: Web Speech API with graceful fallback */
function setupVoice() {
  const micBtn = document.getElementById("micBtn");
  const status = document.getElementById("voiceStatus");
  const input = document.getElementById("utteranceInput");
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    status.textContent = "Voice recognition isn't available in this browser — type your update instead (Chrome/Edge support voice).";
    micBtn.addEventListener("click", () => showToast("Voice not supported here — text works great ⌨️"));
    return;
  }

  const recognition = new SpeechRecognition();
  recognition.lang = "en-IN";
  recognition.interimResults = true;
  recognition.continuous = false;
  let listening = false;

  recognition.onresult = (event) => {
    let transcript = "";
    for (const result of event.results) transcript += result[0].transcript;
    input.value = transcript;
    status.textContent = "Listening… “" + transcript + "”";
  };
  recognition.onend = () => {
    listening = false;
    micBtn.classList.remove("listening");
    status.textContent = "Got it — tap “Create widgets” or press the mic again.";
    if (input.value.trim()) handleUtterance(input.value);
  };
  recognition.onerror = (event) => {
    listening = false;
    micBtn.classList.remove("listening");
    status.textContent = "Voice error (" + event.error + ") — type your update instead.";
  };

  micBtn.addEventListener("click", () => {
    if (listening) {
      recognition.stop();
      return;
    }
    try {
      recognition.start();
      listening = true;
      micBtn.classList.add("listening");
      status.textContent = "Listening… speak your update 🎙️";
    } catch (err) {
      status.textContent = "Could not start voice capture — type your update instead.";
    }
  });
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
    const result = await MockAI.analyzeFridge(file);
    result.shopping.forEach((item) => {
      if (!state.shopping.some((s) => s.item.toLowerCase() === item.toLowerCase())) {
        state.shopping.unshift({ item, done: false });
      }
    });
    renderAll();
    prependPhotoCard(`
      <span class="demo-badge">Demo inventory</span>
      <h3>🧊 Fridge Brain</h3>
      <ul>
        ${result.items.map((i) => `<li class="${i.expires_in_days <= 1 ? "expiry-soon" : ""}">${escapeHtml(i.name)} · ${escapeHtml(i.qty)} · expires in ${i.expires_in_days}d</li>`).join("")}
      </ul>
      <p><strong>Cook first:</strong> ${result.cook_first.map(escapeHtml).join(" · ")}</p>
      <p><strong>Added to shopping:</strong> ${result.shopping.map(escapeHtml).join(", ")}</p>
      <ul>${result.notes.map((n) => `<li>${escapeHtml(n)}</li>`).join("")}</ul>
    `, previewUrl);
    showToast("🧊 Fridge scanned (demo) — shopping updated");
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
  renderAll();
  showToast("Demo reset ✨");
});

setupVoice();
setupSnapshots();
renderAll();
