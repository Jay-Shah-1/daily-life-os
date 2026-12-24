import PhotosUI
import SwiftUI

struct ReviewItem: Identifiable {
    var id = UUID()
    var name: String
    var quantity: String
    var unit: String
    var category: String
    var include = true
}

struct ScanView: View {
    @EnvironmentObject var store: Store
    @State private var photoItem: PhotosPickerItem?
    @State private var cameraImage: UIImage?
    @State private var showCamera = false
    @State private var ocrText = ""
    @State private var pasteText = ""
    @State private var review: [ReviewItem] = []
    @State private var status = ""
    @State private var scanning = false
    // Food snapshot (demo nutrition — see adapter note below)
    @State private var foodItem: PhotosPickerItem?
    @State private var foodImage: UIImage?

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    receiptCard
                    if !review.isEmpty { reviewCard }
                    foodCard
                }
                .padding()
            }
            .navigationTitle("Scan")
            .screenBackground()
            .sheet(isPresented: $showCamera) {
                CameraPicker(image: $cameraImage)
            }
            .onChange(of: cameraImage) { _, image in
                if let image { Task { await scan(image) } }
            }
            .onChange(of: photoItem) { _, item in
                Task {
                    if let data = try? await item?.loadTransferable(type: Data.self),
                       let image = UIImage(data: data) {
                        await scan(image)
                    }
                }
            }
            .onChange(of: foodItem) { _, item in
                Task {
                    if let data = try? await item?.loadTransferable(type: Data.self) {
                        foodImage = UIImage(data: data)
                    }
                }
            }
        }
    }

    private var receiptCard: some View {
        Card {
            VStack(alignment: .leading, spacing: 12) {
                Text("🧾 Receipt / bill / screenshot → stock").font(.headline)
                Text("On-device Vision OCR reads the bill; the parser extracts groceries & vegetables, filters totals/GST/delivery, and you review before anything is stocked.")
                    .font(.footnote).foregroundStyle(.secondary)
                HStack {
                    Button { showCamera = true } label: {
                        Label("Camera", systemImage: "camera.fill")
                    }.buttonStyle(.borderedProminent)
                    PhotosPicker(selection: $photoItem, matching: .images) {
                        Label("Screenshot / photo", systemImage: "photo.on.rectangle")
                    }.buttonStyle(.bordered)
                }
                if scanning { ProgressView("Reading bill on-device…") }
                if !status.isEmpty {
                    Text(status).font(.footnote).foregroundStyle(.secondary)
                }
                Text("…or paste bill text").font(.subheadline.bold())
                TextField("Paste Blinkit / Zepto / BigBasket / DMart bill text",
                          text: $pasteText, axis: .vertical)
                    .lineLimit(3...8)
                    .padding(10)
                    .background(Color.white.opacity(0.08), in: RoundedRectangle(cornerRadius: 12))
                HStack {
                    Button("Parse pasted text") { startReview(from: pasteText, source: "receipt-text") }
                        .buttonStyle(.borderedProminent)
                        .disabled(pasteText.isEmpty)
                    Button("Try sample receipt") {
                        pasteText = Parser.sampleReceipt
                        startReview(from: Parser.sampleReceipt, source: "sample-receipt")
                    }.buttonStyle(.bordered)
                }
                if !ocrText.isEmpty {
                    DisclosureGroup("OCR text") {
                        Text(ocrText).font(.caption.monospaced())
                            .frame(maxWidth: .infinity, alignment: .leading)
                    }
                }
            }
        }
    }

    private var reviewCard: some View {
        Card {
            VStack(alignment: .leading, spacing: 12) {
                Text("Review before adding (\(review.filter(\.include).count) selected)")
                    .font(.headline)
                ForEach($review) { $item in
                    HStack(spacing: 8) {
                        Toggle("", isOn: $item.include).labelsHidden()
                        VStack(spacing: 6) {
                            TextField("Name", text: $item.name)
                            HStack {
                                TextField("Qty", text: $item.quantity)
                                    .keyboardType(.decimalPad).frame(width: 70)
                                Picker("", selection: $item.unit) {
                                    ForEach(Stock.units, id: \.self) { Text($0) }
                                }.labelsHidden()
                                Picker("", selection: $item.category) {
                                    ForEach(Stock.categories, id: \.self) { Text($0) }
                                }.labelsHidden()
                            }
                        }
                    }
                    Divider()
                }
                GradientButton(title: "Confirm — add to stock") { confirmReview() }
                Button("Discard", role: .destructive) { review = [] }
            }
        }
    }

    private var foodCard: some View {
        Card {
            VStack(alignment: .leading, spacing: 12) {
                Text("🍽️ Food snapshot").font(.headline)
                PhotosPicker(selection: $foodItem, matching: .images) {
                    Label("Pick food photo", systemImage: "fork.knife")
                }.buttonStyle(.bordered)
                if let foodImage {
                    Image(uiImage: foodImage).resizable().scaledToFit()
                        .frame(maxHeight: 220)
                        .clipShape(RoundedRectangle(cornerRadius: 16))
                    // DEMO nutrition. Adapter stub: replace with a vision LLM call
                    // returning {calories, protein, carbs, fat, items[]} — see
                    // docs/ai-adapters.md in the repo. No key is bundled.
                    HStack(spacing: 16) {
                        Text("🔥 ~520 kcal").bold()
                        Text("💪 ~24 g protein").bold()
                    }
                    Text("Demo estimate — real vision model plugs in here.")
                        .font(.caption).foregroundStyle(.secondary)
                }
            }
        }
    }

    private func scan(_ image: UIImage) async {
        scanning = true
        status = ""
        let text = await OCR.recognizeText(in: image)
        ocrText = text
        scanning = false
        if text.isEmpty {
            status = "OCR found no text — try a sharper, straight-on photo, or paste the bill text."
        } else {
            startReview(from: text, source: "receipt-photo-ocr")
        }
    }

    private func startReview(from text: String, source: String) {
        let items = Parser.parseReceipt(text, source: source)
        review = items.map {
            ReviewItem(name: $0.name,
                       quantity: $0.quantity == $0.quantity.rounded()
                           ? String(Int($0.quantity)) : String($0.quantity),
                       unit: $0.unit, category: $0.category)
        }
        status = items.isEmpty
            ? "No grocery lines recognised — check the text and try again."
            : "Found \(items.count) item(s). Review, edit, then confirm."
    }

    private func confirmReview() {
        var added = 0
        for item in review where item.include {
            store.addToStock(Stock.makeItem(name: item.name,
                                            quantity: Double(item.quantity) ?? 1,
                                            unit: item.unit, category: item.category,
                                            source: "receipt"))
            added += 1
        }
        review = []
        status = "✅ Added \(added) item(s) to stock (duplicates merged)."
    }
}
