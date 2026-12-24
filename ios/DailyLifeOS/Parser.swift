import Foundation

struct StockUpdate {
    enum Action { case add, consume, finish }
    var action: Action
    var name: String
    var quantity: Double
    var unit: String?
}

struct ParsedUpdate {
    var tasks: [TaskItem] = []
    var expenses: [Expense] = []
    var shopping: [ShoppingItem] = []
    var reminders: [ReminderItem] = []
    var health: [HealthNote] = []
    var stockUpdates: [StockUpdate] = []
}

enum Parser {
    static let healthWords = ["headache", "fever", "cold", "cough", "pain", "tired",
                              "sick", "medicine", "tablet", "doctor", "sleep", "slept",
                              "workout", "ran", "gym", "steps", "weight", "bp", "sugar level"]
    static let taskVerbs = ["call", "pay", "book", "pack", "send", "email", "finish",
                            "submit", "renew", "check", "fix", "clean", "water",
                            "charge", "download", "print", "sign", "visit", "meet",
                            "prepare", "write", "read", "complete", "arrange"]

    // MARK: regex helpers
    static func matches(_ pattern: String, _ text: String) -> [String]? {
        guard let re = try? NSRegularExpression(pattern: pattern, options: [.caseInsensitive]),
              let m = re.firstMatch(in: text, range: NSRange(text.startIndex..., in: text))
        else { return nil }
        return (0..<m.numberOfRanges).map { i in
            guard let r = Range(m.range(at: i), in: text) else { return "" }
            return String(text[r])
        }
    }
    static func test(_ pattern: String, _ text: String) -> Bool { matches(pattern, text) != nil }
    static func replace(_ pattern: String, _ text: String, with template: String = " ") -> String {
        guard let re = try? NSRegularExpression(pattern: pattern, options: [.caseInsensitive]) else { return text }
        return re.stringByReplacingMatches(in: text, range: NSRange(text.startIndex..., in: text),
                                           withTemplate: template)
    }

    static func detectDue(_ clause: String) -> String? {
        let l = clause.lowercased()
        if l.contains("today") || l.contains("tonight") { return "Today" }
        if l.contains("tomorrow") { return "Tomorrow" }
        if l.contains("next week") { return "Next week" }
        for day in ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
        where l.contains(day) { return day.capitalized }
        return nil
    }
    static func detectPriority(_ clause: String) -> String {
        let l = clause.lowercased()
        if ["urgent", "asap", "important", "immediately"].contains(where: { l.contains($0) }) { return "high" }
        if ["someday", "whenever", "low priority"].contains(where: { l.contains($0) }) { return "low" }
        return "medium"
    }

    static func parseUtterance(_ raw: String) -> ParsedUpdate {
        var result = ParsedUpdate()
        let clauses = replace(#" and then | then "#, raw, with: ",")
            .components(separatedBy: CharacterSet(charactersIn: ",;\n"))
            .map { $0.trimmingCharacters(in: .whitespaces) }
            .filter { !$0.isEmpty }

        for clause in clauses {
            let lower = clause.lowercased()

            if let stock = parseStockPhrase(clause),
               !["packing", "work", "homework", "the", "it", "this"].contains(stock.name.lowercased()),
               !healthWords.contains(where: { stock.name.lowercased().contains($0) }) {
                result.stockUpdates.append(stock)
                if !test(#"(₹|rs\.?|rupees?)\s*[\d,]+"#, clause) { continue }
            }

            if let money = matches(#"(?:₹|rs\.?|rupees?)\s*([\d,]+(?:\.\d+)?)|([\d,]+(?:\.\d+)?)\s*(?:₹|rs\.?|rupees?)"#, clause),
               test(#"\b(paid|spent|bought|cost|charged)\b"#, clause) {
                let rawAmount = money[1].isEmpty ? money[2] : money[1]
                let amount = Double(rawAmount.replacingOccurrences(of: ",", with: "")) ?? 0
                var label = replace(#"(?:₹|rs\.?|rupees?)\s*[\d,]+(?:\.\d+)?"#, clause)
                label = replace(#"[\d,]+(?:\.\d+)?\s*(?:₹|rs\.?|rupees?)"#, label)
                label = replace(#"^\s*(paid|spent|bought)\s*"#, label)
                    .trimmingCharacters(in: .whitespaces)
                result.expenses.append(Expense(label: (label.isEmpty ? "Expense" : label).capitalized,
                                               amount: amount))
                continue
            }

            if test(#"^remind me\b"#, clause) {
                let text = replace(#"^remind me\s+(to\s+)?"#, clause).trimmingCharacters(in: .whitespaces)
                result.reminders.append(ReminderItem(text: text.capitalized, due: detectDue(clause)))
                continue
            }

            if test(#"^(buy|get|pick up)\b"#, clause) {
                let rest = replace(#"^(buy|get|pick up)\s+"#, clause)
                for item in rest.components(separatedBy: " and ") {
                    let t = item.trimmingCharacters(in: .whitespaces)
                    if !t.isEmpty { result.shopping.append(ShoppingItem(item: t.capitalized)) }
                }
                continue
            }

            if healthWords.contains(where: { lower.contains($0) }) {
                result.health.append(HealthNote(text: clause.capitalized))
                continue
            }

            if taskVerbs.contains(where: { lower.hasPrefix($0) || lower.contains(" " + $0) })
                || clause.split(separator: " ").count <= 7 {
                result.tasks.append(TaskItem(text: clause.capitalized,
                                             priority: detectPriority(clause),
                                             due: detectDue(clause)))
            } else {
                result.health.append(HealthNote(text: clause.capitalized))
            }
        }
        return result
    }

    static func cleanStockName(_ name: String) -> String {
        replace(#"\b(today|yesterday|just now|please)\b"#, name)
            .trimmingCharacters(in: .whitespaces).capitalized
    }

    static func parseStockPhrase(_ clause: String) -> StockUpdate? {
        let text = clause.trimmingCharacters(in: .whitespaces)
        if let m = matches(#"^(?:finished|out of|no more|khatam)\s+(?:the\s+)?(.+)$"#, text) {
            return StockUpdate(action: .finish, name: cleanStockName(m[1]), quantity: 0, unit: nil)
        }
        if let m = matches(#"^(?:used|consumed|ate|drank)\s+(\d+(?:\.\d+)?)\s*(kg|g|gm|ml|litres?|l|pcs?|pieces?)?\s*(?:of\s+)?(.+)$"#, text) {
            return StockUpdate(action: .consume, name: cleanStockName(m[3]),
                               quantity: Double(m[1]) ?? 1,
                               unit: m[2].isEmpty ? "pc" : Stock.normalizeUnit(m[2]))
        }
        if let m = matches(#"^(?:bought|got|purchased|added)\s+(?:(\d+(?:\.\d+)?)\s*(kg|g|gm|ml|litres?|l|pcs?|pieces?|packets?|packs?|dozen)\s+(?:of\s+)?)?(.+?)(?:\s+for\s+(?:₹|rs\.?)\s*[\d,]+)?$"#, text),
           !m[3].isEmpty, !test(#"^(a|an|the)\s+(cab|ticket|flight)"#, m[3]) {
            return StockUpdate(action: .add, name: cleanStockName(m[3]),
                               quantity: m[1].isEmpty ? 1 : (Double(m[1]) ?? 1),
                               unit: m[2].isEmpty ? "pc" : Stock.normalizeUnit(m[2]))
        }
        return nil
    }

    // MARK: - Receipt parser (ported from web app.js)

    static let noisePattern = #"\b(grand total|sub ?total|total amount|amount payable|to pay|bill total|net amount|mrp total|delivery|handling|platform fee|convenience|packaging charge|small cart|tip|discount|savings?|you saved|coupon|offer applied|gst|cgst|sgst|igst|tax|round ?off|invoice|bill no|order id|order no|date|time|address|phone|mobile|thank you|payment|paid via|upi|cash|card|wallet|fssai|gstin|customer|store|blinkit|zepto|bigbasket|dmart|items? total|qty total|free delivery|delivery partner|arriving|delivered)\b"#

    static let sampleReceipt = """
    Blinkit Order Summary
    Amul Taaza Toned Milk 500 ml x 2   ₹66
    Farm Fresh Tomato Desi 500 g   ₹24
    Onion 1 kg   ₹38
    Potato 1kg x 1   ₹32
    Eggs 12 pc   ₹84
    Milky Mist Paneer 200 g   ₹95
    Curd Cup 400 g   ₹35
    Coriander Leaves 100 g   ₹12
    Banana Robusta 6 pc   ₹42
    Aashirvaad Whole Wheat Atta 5 kg   ₹245
    Tata Sampann Toor Dal 1 kg   ₹165
    Delivery charge   ₹25
    Handling charge   ₹5
    CGST   ₹12.40
    Grand Total   ₹880
    """

    static func parseReceipt(_ text: String, source: String = "receipt") -> [StockItem] {
        var items: [StockItem] = []
        for rawLine in text.components(separatedBy: "\n") {
            var line = rawLine.trimmingCharacters(in: .whitespaces)
            line = replace(#"\s+"#, line)
            if line.count < 3 { continue }
            if test(noisePattern, line),
               !test(#"\b(kg|g|ml|litre|pc|pcs|pack)\b"#, replace(noisePattern, line)) { continue }
            if test(#"^(total|subtotal|delivery|gst|tax|discount|savings|amount|invoice|order)\b"#, line) { continue }

            line = replace(#"\(.*?\)"#, line)
            line = replace(#"\d+(\.\d+)?\s*%\s*off"#, line)
            line = replace(#"(?:₹|rs\.?|inr)\s*[\d,]+(?:\.\d+)?"#, line)
            line = replace(#"\s+[\d,]+\.\d{2}\s*$"#, line)
            line = replace(#"\s+"#, line).trimmingCharacters(in: .whitespaces)
            if line.isEmpty || test(noisePattern, line) { continue }

            var quantity = 1.0
            var unit = "pc"
            var name = line
            var multiplier = 1.0
            if let m = matches(#"\b[x×]\s*(\d+(?:\.\d+)?)\b"#, name) {
                multiplier = Double(m[1]) ?? 1; name = replace(#"\b[x×]\s*\d+(?:\.\d+)?\b"#, name)
            } else if let m = matches(#"^(\d+(?:\.\d+)?)\s*[x×]\s+"#, name) {
                multiplier = Double(m[1]) ?? 1; name = replace(#"^\d+(?:\.\d+)?\s*[x×]\s+"#, name)
            } else if let m = matches(#"\bqty[:\s]*(\d+(?:\.\d+)?)\b"#, name) {
                multiplier = Double(m[1]) ?? 1; name = replace(#"\bqty[:\s]*\d+(?:\.\d+)?\b"#, name)
            }

            if let m = matches(#"(\d+(?:\.\d+)?)\s*(kg|kgs|g|gm|gms|grams?|ml|litres?|liters?|ltr|l|pcs?|pieces?|nos?|packets?|packs?|dozen|bunch(?:es)?)\b"#, name) {
                quantity = (Double(m[1]) ?? 1) * multiplier
                unit = Stock.normalizeUnit(m[2])
                name = replace(#"\d+(?:\.\d+)?\s*(kg|kgs|g|gm|gms|grams?|ml|litres?|liters?|ltr|l|pcs?|pieces?|nos?|packets?|packs?|dozen|bunch(?:es)?)\b"#, name)
            } else if multiplier != 1 {
                quantity = multiplier; unit = "pack"
            } else if let m = matches(#"^(\d+(?:\.\d+)?)\s+(?=[A-Za-z])"#, name) {
                quantity = Double(m[1]) ?? 1; name = replace(#"^\d+(?:\.\d+)?\s+"#, name)
            } else if let m = matches(#"\s(\d+(?:\.\d+)?)\s*$"#, name) {
                quantity = Double(m[1]) ?? 1; name = replace(#"\s\d+(?:\.\d+)?\s*$"#, name)
            }

            name = replace(#"\b(pack of|combo|value pack|family pack)\b"#, name)
            name = name.trimmingCharacters(in: CharacterSet(charactersIn: " -–—|:,"))
            name = replace(#"\s+"#, name).trimmingCharacters(in: .whitespaces)
            if name.count < 2 || test(#"^\d+$"#, name) || test(noisePattern, name) { continue }

            items.append(Stock.makeItem(name: name, quantity: quantity, unit: unit, source: source))
        }
        return items
    }
}
