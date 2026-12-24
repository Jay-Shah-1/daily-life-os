import Foundation

/// Codable JSON file store in Documents. Chosen over SwiftData for
/// hand-authored-project reliability — no macros, no schema migration traps.
@MainActor
final class Store: ObservableObject {
    @Published var state = AppState()

    private var fileURL: URL {
        FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("daily-life-os.json")
    }

    init() { load() }

    func load() {
        if let data = try? Data(contentsOf: fileURL),
           let decoded = try? JSONDecoder().decode(AppState.self, from: data) {
            state = decoded
        }
        if !state.seeded { seed(); save() }
    }

    func save() {
        if let data = try? JSONEncoder().encode(state) {
            try? data.write(to: fileURL, options: .atomic)
        }
    }

    private func seed() {
        state.seeded = true
        state.taskLists = [TaskList(title: "✈️ Sri Lanka trip prep", source: "Sample pin update", tasks: [
            TaskItem(text: "Finish packing", priority: "high", due: "Today"),
            TaskItem(text: "Book airport cab", priority: "high", due: "Tomorrow"),
            TaskItem(text: "Charge headphones and power bank", done: true, due: "Today"),
            TaskItem(text: "Download offline maps", priority: "low"),
        ])]
        state.expenses = [Expense(label: "For cab", amount: 450)]
        state.shopping = [ShoppingItem(item: "Eggs"), ShoppingItem(item: "Coffee")]
        let seed: [(String, Double, String, String, Int)] = [
            ("Amul Taaza Milk", 1000, "ml", "Dairy", 2), ("Eggs", 10, "pc", "Dairy", 12),
            ("Curd", 400, "g", "Dairy", 4), ("Paneer", 200, "g", "Dairy", 3),
            ("Tomato", 500, "g", "Vegetables", 3), ("Onion", 1.5, "kg", "Vegetables", 10),
            ("Potato", 1, "kg", "Vegetables", 12), ("Coriander", 1, "bunch", "Vegetables", 2),
            ("Banana", 6, "pc", "Fruits", 3), ("Basmati Rice", 5, "kg", "Pantry/Groceries", 180),
            ("Whole Wheat Atta", 5, "kg", "Pantry/Groceries", 90),
            ("Toor Dal", 1, "kg", "Pantry/Groceries", 180),
            ("Turmeric Powder", 100, "g", "Spices", 365), ("Garam Masala", 100, "g", "Spices", 365),
        ]
        state.inventory = seed.map {
            Stock.makeItem(name: $0.0, quantity: $0.1, unit: $0.2, category: $0.3,
                           source: "seed", expiryDays: $0.4)
        }
    }

    // MARK: - Stock operations

    @discardableResult
    func addToStock(_ input: StockItem) -> StockItem {
        let key = Stock.normalizeName(input.name)
        if let i = state.inventory.firstIndex(where: {
            Stock.normalizeName($0.name) == key && $0.unit == input.unit
        }) {
            state.inventory[i].quantity = ((state.inventory[i].quantity + input.quantity) * 1000).rounded() / 1000
            if input.expiryDate < state.inventory[i].expiryDate {
                state.inventory[i].expiryDate = input.expiryDate
            }
            state.inventory[i].source = input.source
            save()
            return state.inventory[i]
        }
        state.inventory.insert(input, at: 0)
        save()
        return input
    }

    func findStock(name: String, unit: String? = nil) -> Int? {
        let key = Stock.normalizeName(name)
        return state.inventory.firstIndex {
            Stock.normalizeName($0.name) == key && (unit == nil || $0.unit == Stock.normalizeUnit(unit))
        }
    }

    func adjustStock(id: UUID, delta: Double) {
        guard let i = state.inventory.firstIndex(where: { $0.id == id }) else { return }
        state.inventory[i].quantity = max(0, ((state.inventory[i].quantity + delta) * 1000).rounded() / 1000)
        save()
    }

    func setFinished(id: UUID) {
        guard let i = state.inventory.firstIndex(where: { $0.id == id }) else { return }
        state.inventory[i].quantity = 0
        save()
    }

    func deleteStock(id: UUID) {
        state.inventory.removeAll { $0.id == id }
        save()
    }

    /// Adds low/finished items to shopping (deduped). Returns count added.
    func autoShoppingList() -> Int {
        var added = 0
        for item in state.inventory where item.isFinished || item.isLow {
            let key = Stock.normalizeName(item.name)
            if !state.shopping.contains(where: { Stock.normalizeName($0.item) == key && !$0.done }) {
                state.shopping.append(ShoppingItem(item: item.name))
                added += 1
            }
        }
        save()
        return added
    }

    // MARK: - Capture

    /// Applies a parsed utterance. Returns human summary lines.
    func apply(_ parsed: ParsedUpdate, sourceText: String) -> [String] {
        var summary: [String] = []
        if !parsed.tasks.isEmpty {
            state.taskLists.insert(TaskList(
                title: "✨ \(parsed.tasks.first?.text ?? "Tasklist")",
                source: sourceText, tasks: parsed.tasks), at: 0)
            summary.append("📋 Tasklist created with \(parsed.tasks.count) task(s)")
        }
        for e in parsed.expenses {
            state.expenses.insert(e, at: 0)
            summary.append("💸 ₹\(Int(e.amount)) — \(e.label)")
        }
        for s in parsed.shopping {
            state.shopping.append(s)
            summary.append("🛒 Shopping: \(s.item)")
        }
        for r in parsed.reminders {
            state.reminders.insert(r, at: 0)
            summary.append("⏰ Reminder: \(r.text)")
        }
        for h in parsed.health {
            state.health.insert(h, at: 0)
            summary.append("❤️ Health note saved")
        }
        for u in parsed.stockUpdates {
            if let line = applyStockUpdate(u) { summary.append(line) }
        }
        save()
        return summary
    }

    private func applyStockUpdate(_ u: StockUpdate) -> String? {
        switch u.action {
        case .add:
            let item = addToStock(Stock.makeItem(name: u.name, quantity: u.quantity,
                                                 unit: u.unit ?? "pc", source: "voice-pin"))
            return "🧊 Stocked \(item.name) (\(item.qtyLabel))"
        case .finish, .consume:
            guard let i = findStock(name: u.name, unit: u.unit) ?? findStock(name: u.name) else {
                if u.action == .finish {
                    addToStock(Stock.makeItem(name: u.name, quantity: 0, unit: u.unit ?? "pc", source: "voice-pin"))
                    return "🧊 \(u.name) marked finished"
                }
                return nil
            }
            if u.action == .finish {
                state.inventory[i].quantity = 0
            } else {
                state.inventory[i].quantity = max(0, state.inventory[i].quantity - u.quantity)
            }
            save()
            return "🧊 \(state.inventory[i].name) now \(state.inventory[i].qtyLabel)"
        }
    }
}
