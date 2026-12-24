/* Run: node tests/self-test.js */
const assert = require("assert");
const { parseReceiptText, parseUtteranceLocally, appendTranscript, escapeHtml, sanitizeState, SAMPLE_RECEIPT } = require("../app.js");

// Receipt parser
const items = parseReceiptText(SAMPLE_RECEIPT, "test");
assert.strictEqual(items.length, 11, "sample receipt = 11 items");
assert.ok(items.some(i => /milk/i.test(i.name) && i.quantity === 1000 && i.unit === "ml"), "milk 1000ml");
assert.ok(!items.some(i => /total|delivery|gst/i.test(i.name)), "noise filtered");

// Utterance parser
const u = parseUtteranceLocally("finished milk, used 2 eggs, bought 1kg tomatoes for ₹60, finish packing, buy bread");
assert.strictEqual(u.stockUpdates.length, 3);
assert.ok(u.expenses.length >= 1 && u.tasks.length >= 1 && u.shopping.length >= 1);

// Transcript dedupe (iOS re-emits finals across restarts)
assert.strictEqual(appendTranscript("buy eggs", "buy eggs"), "buy eggs");
assert.strictEqual(appendTranscript("buy eggs and", "and milk"), "buy eggs and milk");
assert.strictEqual(appendTranscript("buy eggs", "buy eggs and milk"), "buy eggs and milk");
assert.strictEqual(appendTranscript("", "hello"), "hello");
assert.strictEqual(appendTranscript("hello", ""), "hello");

// Escaping
assert.strictEqual(escapeHtml('<img src=x onerror="a">'), "&lt;img src=x onerror=&quot;a&quot;&gt;");

// Corrupt / hostile persisted state must not crash and must sanitise
for (const bad of [null, "x", 42, [], { tasklists: "no", inventory: "no" }, { inventory: [] },
  { tasklists: [{ id: '"><svg', title: "<b>x</b>", tasks: [{ text: "<script>", priority: 'x" onmouseover="y' }] }] }]) {
  const s = sanitizeState(bad);
  assert.ok(Array.isArray(s.tasklists) && Array.isArray(s.inventory));
}
assert.strictEqual(sanitizeState({ inventory: [] }).inventory.length, 0, "deleted stock stays deleted (no re-seed)");
assert.ok(sanitizeState({}).inventory.length > 0, "pre-Fridge-Brain state seeds once");
assert.strictEqual(sanitizeState({ tasklists: [{ tasks: [{ text: "a", priority: "evil" }] }] }).tasklists[0].tasks[0].priority, "medium");

console.log("self-test: all passed ✅");
