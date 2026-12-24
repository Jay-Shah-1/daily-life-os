import SwiftUI

struct FridgeView: View {
    @EnvironmentObject var store: Store
    @State private var search = ""
    @State private var showAdd = false
    @State private var toast = ""

    private var filtered: [StockItem] {
        search.isEmpty ? store.state.inventory
            : store.state.inventory.filter { $0.name.localizedCaseInsensitiveContains(search) }
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    Card {
                        VStack(alignment: .leading, spacing: 10) {
                            Text("🧊 Fridge Brain").font(.title2.bold())
                            Text("\(store.state.inventory.count) items stocked · \(store.state.inventory.filter { $0.expiryDays <= 2 && !$0.isFinished }.count) expiring soon · \(store.state.inventory.filter { $0.isLow || $0.isFinished }.count) low/finished")
                                .font(.subheadline).foregroundStyle(.secondary)
                            GradientButton(title: "🛒 Auto shopping list from low / finished") {
                                let n = store.autoShoppingList()
                                toast = n == 0 ? "Nothing low right now." : "Added \(n) item(s) to shopping."
                            }
                            if !toast.isEmpty { Text(toast).font(.footnote).foregroundStyle(.green) }
                        }
                    }

                    ForEach(Stock.categories, id: \.self) { category in
                        let items = filtered.filter { $0.category == category }
                        if !items.isEmpty {
                            Card {
                                VStack(alignment: .leading, spacing: 12) {
                                    Text(category).font(.headline)
                                    ForEach(items) { item in stockRow(item) }
                                }
                            }
                        }
                    }
                    if filtered.isEmpty {
                        Text("No stock matches. Scan a receipt in the Scan tab.")
                            .foregroundStyle(.secondary)
                    }
                }
                .padding()
            }
            .navigationTitle("Stock")
            .searchable(text: $search, prompt: "Search stock")
            .toolbar {
                Button { showAdd = true } label: { Image(systemName: "plus.circle.fill") }
            }
            .sheet(isPresented: $showAdd) { AddStockView() }
            .screenBackground()
        }
    }

    private func step(for item: StockItem) -> Double {
        switch item.unit {
        case "g", "ml": return 100
        case "kg", "L": return 0.5
        default: return 1
        }
    }

    private func stockRow(_ item: StockItem) -> some View {
        HStack(spacing: 10) {
            VStack(alignment: .leading, spacing: 4) {
                Text(item.name).font(.subheadline.bold())
                    .strikethrough(item.isFinished)
                HStack(spacing: 6) {
                    Text(item.qtyLabel).font(.caption).foregroundStyle(.secondary)
                    if item.isFinished {
                        Badge(text: "FINISHED", color: .red)
                    } else if item.isLow {
                        Badge(text: "LOW", color: .orange)
                    }
                    if item.expiryDays < 0 {
                        Badge(text: "Expired \(-item.expiryDays)d ago", color: .red)
                    } else if item.expiryDays == 0 {
                        Badge(text: "Expires today", color: .red)
                    } else if item.expiryDays <= 2 {
                        Badge(text: "Expires in \(item.expiryDays)d", color: .orange)
                    }
                }
            }
            Spacer()
            Button { store.adjustStock(id: item.id, delta: -step(for: item)) } label: {
                Image(systemName: "minus.circle.fill").font(.title3)
            }
            Button { store.adjustStock(id: item.id, delta: step(for: item)) } label: {
                Image(systemName: "plus.circle.fill").font(.title3)
            }
            Menu {
                Button("Mark finished") { store.setFinished(id: item.id) }
                Button("Delete", role: .destructive) { store.deleteStock(id: item.id) }
            } label: {
                Image(systemName: "ellipsis.circle").font(.title3).foregroundStyle(.secondary)
            }
        }
    }
}

struct AddStockView: View {
    @EnvironmentObject var store: Store
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var quantity = "1"
    @State private var unit = "pc"
    @State private var category = "Pantry/Groceries"
    @State private var expiry = Calendar.current.date(byAdding: .day, value: 7, to: Date()) ?? Date()

    var body: some View {
        NavigationStack {
            Form {
                TextField("Item name", text: $name)
                    .onChange(of: name) { _, new in category = Stock.inferCategory(new) }
                HStack {
                    TextField("Qty", text: $quantity).keyboardType(.decimalPad)
                    Picker("Unit", selection: $unit) {
                        ForEach(Stock.units, id: \.self) { Text($0) }
                    }
                }
                Picker("Category", selection: $category) {
                    ForEach(Stock.categories, id: \.self) { Text($0) }
                }
                DatePicker("Expiry", selection: $expiry, displayedComponents: .date)
            }
            .navigationTitle("Add stock")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Add") {
                        var item = Stock.makeItem(name: name,
                                                  quantity: Double(quantity) ?? 1,
                                                  unit: unit, category: category)
                        item.expiryDate = expiry
                        store.addToStock(item)
                        dismiss()
                    }.disabled(name.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
        }
        .preferredColorScheme(.dark)
    }
}
