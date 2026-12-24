import SwiftUI

struct DashboardView: View {
    @EnvironmentObject var store: Store

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    stats
                    ForEach(store.state.taskLists) { list in taskCard(list) }
                    if !store.state.expenses.isEmpty {
                        Card {
                            VStack(alignment: .leading, spacing: 8) {
                                Text("💸 Expenses").font(.headline)
                                ForEach(store.state.expenses) { e in
                                    HStack {
                                        Text(e.label)
                                        Spacer()
                                        Text("₹\(Int(e.amount))").bold()
                                    }.font(.subheadline)
                                }
                            }
                        }
                    }
                    if !store.state.shopping.isEmpty {
                        Card {
                            VStack(alignment: .leading, spacing: 8) {
                                Text("🛒 Shopping").font(.headline)
                                ForEach(store.state.shopping) { s in
                                    Button {
                                        toggleShopping(s.id)
                                    } label: {
                                        HStack {
                                            Image(systemName: s.done ? "checkmark.circle.fill" : "circle")
                                            Text(s.item).strikethrough(s.done)
                                            Spacer()
                                        }.font(.subheadline).foregroundStyle(.primary)
                                    }
                                }
                            }
                        }
                    }
                    if !store.state.reminders.isEmpty {
                        Card {
                            VStack(alignment: .leading, spacing: 8) {
                                Text("⏰ Reminders").font(.headline)
                                ForEach(store.state.reminders) { r in
                                    HStack {
                                        Text(r.text)
                                        Spacer()
                                        if let due = r.due { Badge(text: due, color: .cyan) }
                                    }.font(.subheadline)
                                }
                            }
                        }
                    }
                    if !store.state.health.isEmpty {
                        Card {
                            VStack(alignment: .leading, spacing: 8) {
                                Text("❤️ Health notes").font(.headline)
                                ForEach(store.state.health) { h in
                                    Text(h.text).font(.subheadline)
                                }
                            }
                        }
                    }
                }
                .padding()
            }
            .navigationTitle("✨ Your widgets")
            .screenBackground()
        }
    }

    private var stats: some View {
        let open = store.state.taskLists.flatMap(\.tasks).filter { !$0.done }.count
        let spent = store.state.expenses.reduce(0) { $0 + $1.amount }
        let toBuy = store.state.shopping.filter { !$0.done }.count
        let low = store.state.inventory.filter { $0.isLow || $0.isFinished }.count
        return LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 12) {
            stat("✅ Tasks open", "\(open)")
            stat("💸 Spent logged", "₹\(Int(spent))")
            stat("🛒 To buy", "\(toBuy)")
            stat("🧊 Low / finished", "\(low)")
        }
    }

    private func stat(_ label: String, _ value: String) -> some View {
        Card {
            VStack(alignment: .leading, spacing: 4) {
                Text(value).font(.title2.bold())
                Text(label).font(.caption).foregroundStyle(.secondary)
            }
        }
    }

    private func taskCard(_ list: TaskList) -> some View {
        Card {
            VStack(alignment: .leading, spacing: 12) {
                HStack {
                    Text(list.title).font(.headline).lineLimit(1)
                    Spacer()
                    ZStack {
                        Circle().stroke(Color.white.opacity(0.15), lineWidth: 5)
                        Circle().trim(from: 0, to: list.progress)
                            .stroke(Theme.gradient, style: StrokeStyle(lineWidth: 5, lineCap: .round))
                            .rotationEffect(.degrees(-90))
                        Text("\(Int(list.progress * 100))%").font(.caption2.bold())
                    }.frame(width: 44, height: 44)
                }
                ProgressView(value: list.progress).tint(.pink)
                ForEach(list.tasks) { task in
                    Button { toggleTask(listID: list.id, taskID: task.id) } label: {
                        HStack(spacing: 10) {
                            Image(systemName: task.done ? "checkmark.circle.fill" : "circle")
                                .foregroundStyle(task.done ? .green : .secondary)
                            Text(task.text).strikethrough(task.done)
                                .foregroundStyle(task.done ? .secondary : .primary)
                            Spacer()
                            if task.priority == "high" { Badge(text: "HIGH", color: .red) }
                            if let due = task.due { Badge(text: due, color: .cyan) }
                        }.font(.subheadline)
                    }
                }
                if list.progress == 1 {
                    Text("🎉 All done. Tiny victory, wildly celebrated.").font(.footnote)
                }
            }
        }
    }

    private func toggleTask(listID: UUID, taskID: UUID) {
        guard let li = store.state.taskLists.firstIndex(where: { $0.id == listID }),
              let ti = store.state.taskLists[li].tasks.firstIndex(where: { $0.id == taskID })
        else { return }
        store.state.taskLists[li].tasks[ti].done.toggle()
        store.save()
    }
    private func toggleShopping(_ id: UUID) {
        guard let i = store.state.shopping.firstIndex(where: { $0.id == id }) else { return }
        store.state.shopping[i].done.toggle()
        store.save()
    }
}
