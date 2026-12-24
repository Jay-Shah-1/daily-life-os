import SwiftUI

struct CaptureView: View {
    @EnvironmentObject var store: Store
    @StateObject private var speech = SpeechCapture()
    @State private var typed = ""
    @State private var summary: [String] = []

    private var combined: String {
        [speech.transcript, typed].filter { !$0.isEmpty }.joined(separator: " ")
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    Card {
                        VStack(spacing: 14) {
                            Text("🎙️ Life Capture Pin").font(.title2.bold())
                            Text("Speak one messy update. Tasks become a fancy widget; expenses, shopping, reminders, health and stock sort themselves.")
                                .font(.subheadline).foregroundStyle(.secondary)

                            Button { speech.toggle() } label: {
                                ZStack {
                                    Circle().fill(Theme.gradient)
                                        .frame(width: 110, height: 110)
                                        .shadow(color: .pink.opacity(speech.isRecording ? 0.7 : 0.3),
                                                radius: speech.isRecording ? 26 : 12)
                                    Image(systemName: speech.isRecording ? "stop.fill" : "mic.fill")
                                        .font(.system(size: 42)).foregroundStyle(.white)
                                }
                                .scaleEffect(speech.isRecording && speech.hearingSpeech ? 1.06 : 1)
                                .animation(.easeInOut(duration: 0.3), value: speech.hearingSpeech)
                            }
                            .accessibilityLabel(speech.isRecording ? "Stop recording" : "Start recording")

                            if speech.isRecording {
                                Text(String(format: "🔴 %d:%02d — tap mic to stop (no auto-stop)",
                                            speech.elapsed / 60, speech.elapsed % 60))
                                    .font(.subheadline.bold()).foregroundStyle(.red)
                            }
                            Text(speech.status).font(.footnote).foregroundStyle(.secondary)
                                .multilineTextAlignment(.center)

                            if !speech.transcript.isEmpty {
                                Text(speech.transcript)
                                    .frame(maxWidth: .infinity, alignment: .leading)
                                    .padding(12)
                                    .background(Color.white.opacity(0.08),
                                                in: RoundedRectangle(cornerRadius: 12))
                            }
                        }
                    }

                    Card {
                        VStack(alignment: .leading, spacing: 10) {
                            Text("Or type it").font(.headline)
                            TextField("e.g. call Mom, paid ₹450 for cab, buy eggs, finished milk",
                                      text: $typed, axis: .vertical)
                                .lineLimit(2...5)
                                .padding(12)
                                .background(Color.white.opacity(0.08),
                                            in: RoundedRectangle(cornerRadius: 12))
                            GradientButton(title: "✨ Sort it") { submit() }
                                .disabled(combined.isEmpty)
                                .opacity(combined.isEmpty ? 0.5 : 1)
                            Button("Try a sample update") {
                                typed = "call Mom tomorrow, pack charger, paid ₹450 for cab, buy eggs and milk, remind me to book airport cab, finished curd, used 2 eggs"
                            }.font(.footnote)
                        }
                    }

                    if !summary.isEmpty {
                        Card {
                            VStack(alignment: .leading, spacing: 8) {
                                Text("Sorted ✅").font(.headline)
                                ForEach(summary, id: \.self) { Text($0).font(.subheadline) }
                            }
                        }
                    }
                }
                .padding()
            }
            .navigationTitle("Daily Life OS")
            .screenBackground()
        }
    }

    private func submit() {
        if speech.isRecording { speech.stop() }
        let text = combined.trimmingCharacters(in: .whitespaces)
        guard !text.isEmpty else { return }
        summary = store.apply(Parser.parseUtterance(text), sourceText: text)
        if summary.isEmpty { summary = ["Nothing recognised — try rephrasing."] }
        typed = ""
        speech.clear()
    }
}
