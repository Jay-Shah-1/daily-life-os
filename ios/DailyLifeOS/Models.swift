import Foundation

struct TaskItem: Identifiable, Codable, Hashable {
    var id = UUID()
    var text: String
    var done = false
    var priority = "medium"
    var due: String? = nil
}

struct TaskList: Identifiable, Codable, Hashable {
    var id = UUID()
    var title: String
    var source: String
    var createdAt = Date()
    var tasks: [TaskItem] = []
    var progress: Double {
        tasks.isEmpty ? 0 : Double(tasks.filter(\.done).count) / Double(tasks.count)
    }
}

struct Expense: Identifiable, Codable, Hashable {
    var id = UUID()
    var label: String
    var amount: Double
    var at = Date()
}

struct ShoppingItem: Identifiable, Codable, Hashable {
    var id = UUID()
    var item: String
    var done = false
}

struct ReminderItem: Identifiable, Codable, Hashable {
    var id = UUID()
    var text: String
    var due: String? = nil
    var done = false
}

struct HealthNote: Identifiable, Codable, Hashable {
    var id = UUID()
    var text: String
    var at = Date()
}

struct StockItem: Identifiable, Codable, Hashable {
    var id = UUID()
    var name: String
    var category: String
    var quantity: Double
    var unit: String
    var expiryDate: Date
    var addedDate = Date()
    var source = "manual"
    var lowStockThreshold: Double = 1
    var notes = ""

    var isFinished: Bool { quantity <= 0 }
    var isLow: Bool { quantity > 0 && quantity <= lowStockThreshold }
    var expiryDays: Int {
        let cal = Calendar.current
        return cal.dateComponents([.day], from: cal.startOfDay(for: Date()),
                                  to: cal.startOfDay(for: expiryDate)).day ?? 0
    }
    var qtyLabel: String {
        let q = quantity == quantity.rounded() ? String(Int(quantity))
            : String(format: "%.2f", quantity)
        return "\(q) \(unit)"
    }
}

struct AppState: Codable {
    var taskLists: [TaskList] = []
    var expenses: [Expense] = []
    var shopping: [ShoppingItem] = []
    var reminders: [ReminderItem] = []
    var health: [HealthNote] = []
    var inventory: [StockItem] = []
    var seeded = false
}

enum Stock {
    static let categories = ["Fridge", "Vegetables", "Fruits", "Pantry/Groceries",
                             "Freezer", "Dairy", "Spices", "Household"]
    static let units = ["pc", "pack", "kg", "g", "L", "ml", "bunch", "dozen"]

    static func normalizeUnit(_ unit: String?) -> String {
        switch (unit ?? "pc").lowercased().replacingOccurrences(of: ".", with: "") {
        case "pc", "pcs", "piece", "pieces", "nos", "no", "count": return "pc"
        case "pack", "packet", "packets", "pkt", "box", "bottle", "jar", "can", "tin": return "pack"
        case "kg", "kgs", "kilogram", "kilograms": return "kg"
        case "g", "gm", "gms", "gram", "grams": return "g"
        case "l", "litre", "litres", "liter", "liters", "ltr": return "L"
        case "ml", "millilitre", "millilitres", "milliliter", "milliliters": return "ml"
        case "bunch", "bunches": return "bunch"
        case "dozen": return "dozen"
        default: return "pc"
        }
    }

    static func inferCategory(_ name: String) -> String {
        let n = name.lowercased()
        let table: [(String, [String])] = [
            ("Vegetables", ["tomato", "onion", "potato", "aloo", "bhindi", "okra", "brinjal", "baingan", "capsicum", "carrot", "beans", "peas", "cabbage", "cauliflower", "gobi", "spinach", "palak", "coriander", "dhania", "mint", "pudina", "ginger", "adrak", "garlic", "lehsun", "chilli", "mirchi", "lemon", "nimbu", "cucumber", "kheera", "lauki", "pumpkin", "kaddu", "beetroot", "radish", "mooli", "curry leaves", "sabzi"]),
            ("Fruits", ["apple", "banana", "kela", "mango", "aam", "orange", "santra", "grapes", "angoor", "papaya", "pineapple", "watermelon", "tarbooz", "guava", "amrood", "pear", "peach", "plum", "kiwi", "pomegranate", "anar", "fruit"]),
            ("Dairy", ["milk", "doodh", "curd", "dahi", "yogurt", "paneer", "cheese", "butter", "makkhan", "ghee", "cream", "malai", "egg", "anda", "buttermilk", "chaas", "lassi"]),
            ("Spices", ["haldi", "turmeric", "masala", "jeera", "cumin", "hing", "mustard seeds", "elaichi", "cardamom", "dalchini", "cinnamon", "laung", "cloves", "kali mirch", "black pepper", "salt", "namak", "sugar", "cheeni"]),
            ("Freezer", ["frozen", "ice cream", "ice-cream", "kulfi", "french fries"]),
            ("Household", ["soap", "shampoo", "detergent", "dishwash", "toothpaste", "tissue", "toilet", "cleaner", "phenyl", "garbage bag", "foil", "battery", "bulb"]),
            ("Pantry/Groceries", ["rice", "chawal", "atta", "flour", "maida", "dal", "lentil", "chana", "rajma", "moong", "toor", "urad", "besan", "sooji", "rava", "poha", "oats", "pasta", "noodles", "maggi", "bread", "biscuit", "cookie", "tea", "chai", "coffee", "oil", "tel", "honey", "jam", "peanut", "almond", "badam", "cashew", "kaju", "raisin", "kishmish"]),
            ("Fridge", ["leftover", "cooked", "chutney", "pickle", "achar", "sauce", "ketchup", "mayonnaise", "mayo"]),
        ]
        for (cat, words) in table where words.contains(where: { n.contains($0) }) { return cat }
        return "Pantry/Groceries"
    }

    static func defaultExpiryDays(name: String, category: String) -> Int {
        let n = name.lowercased()
        if n.contains("leftover") || n.contains("cooked") { return 1 }
        if n.contains("milk") || n.contains("buttermilk") || n.contains("chaas") { return 2 }
        if n.contains("bread") { return 4 }
        if ["paneer", "curd", "dahi", "yogurt", "cream", "malai"].contains(where: { n.contains($0) }) { return 4 }
        if n.contains("egg") { return 14 }
        if n.contains("cheese") || n.contains("butter") { return 30 }
        switch category {
        case "Vegetables", "Fruits", "Dairy": return 5
        case "Fridge": return 3
        case "Freezer": return 90
        case "Spices", "Household": return 365
        default: return 180
        }
    }

    static func defaultLowThreshold(unit: String) -> Double {
        switch unit {
        case "g", "ml": return 250
        case "kg", "L": return 1
        case "pc": return 2
        default: return 1
        }
    }

    static func makeItem(name: String, quantity: Double, unit: String,
                         category: String? = nil, source: String = "manual",
                         expiryDays: Int? = nil) -> StockItem {
        let cleanName = name.trimmingCharacters(in: .whitespaces).capitalized
        let cat = category.flatMap { categories.contains($0) ? $0 : nil } ?? inferCategory(cleanName)
        var qty = max(0, quantity)
        var u = normalizeUnit(unit)
        if u == "dozen" { qty *= 12; u = "pc" }
        let days = expiryDays ?? defaultExpiryDays(name: cleanName, category: cat)
        return StockItem(name: cleanName, category: cat, quantity: (qty * 1000).rounded() / 1000,
                         unit: u,
                         expiryDate: Calendar.current.date(byAdding: .day, value: days, to: Date()) ?? Date(),
                         source: source, lowStockThreshold: defaultLowThreshold(unit: u))
    }

    static func normalizeName(_ name: String) -> String {
        var s = name.lowercased()
        for (a, b) in [("tomatoes", "tomato"), ("potatoes", "potato"), ("eggs", "egg"), ("onions", "onion")] {
            s = s.replacingOccurrences(of: a, with: b)
        }
        let drop: Set<String> = ["fresh", "desi", "organic", "premium", "pack", "packet"]
        var words = s.components(separatedBy: CharacterSet.alphanumerics.inverted)
            .filter { !$0.isEmpty && !drop.contains($0) }
        words = words.map { w in
            if w.hasSuffix("ies") { return String(w.dropLast(3)) + "y" }
            if w.hasSuffix("oes") { return String(w.dropLast(2)) }
            if w.hasSuffix("s"), w.count > 3 { return String(w.dropLast()) }
            return w
        }
        return words.joined(separator: " ")
    }
}
