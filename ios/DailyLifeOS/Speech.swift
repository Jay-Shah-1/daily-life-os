import AVFoundation
import Foundation
import Speech

/// Native speech capture. Tap to start, tap to stop — NO auto-stop.
/// iOS ends recognition segments on its own; we commit the segment and
/// immediately start a new task, appending to the same transcript.
@MainActor
final class SpeechCapture: ObservableObject {
    @Published var transcript = ""
    @Published var isRecording = false
    @Published var status = "Tap the mic and speak"
    @Published var elapsed = 0
    @Published var hearingSpeech = false

    private let recognizer = SFSpeechRecognizer(locale: Locale(identifier: "en-IN"))
    private let engine = AVAudioEngine()
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?
    private var committed = ""
    private var timer: Timer?
    private var restartFailures = 0

    func toggle() {
        if isRecording { stop() } else { Task { await start() } }
    }

    func start() async {
        // Permissions first, with visible states.
        let speechAuth = await withCheckedContinuation { cont in
            SFSpeechRecognizer.requestAuthorization { cont.resume(returning: $0) }
        }
        guard speechAuth == .authorized else {
            status = "Speech recognition permission denied — enable it in Settings, or type below."
            return
        }
        let micGranted = await AVAudioApplication.requestRecordPermission()
        guard micGranted else {
            status = "Microphone permission denied — enable it in Settings, or type below."
            return
        }
        guard let recognizer, recognizer.isAvailable else {
            status = "Speech recognizer unavailable right now — type below instead."
            return
        }

        committed = transcript.isEmpty ? "" : transcript + " "
        elapsed = 0
        restartFailures = 0
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.record, mode: .measurement, options: .duckOthers)
            try session.setActive(true, options: .notifyOthersOnDeactivation)

            let input = engine.inputNode
            let format = input.outputFormat(forBus: 0)
            input.removeTap(onBus: 0)
            input.installTap(onBus: 0, bufferSize: 1024, format: format) { [weak self] buffer, _ in
                // Runs on audio thread; request append is thread-safe.
                self?.request?.append(buffer)
            }
            engine.prepare()
            try engine.start()
        } catch {
            status = "Couldn't start microphone: \(error.localizedDescription)"
            return
        }

        isRecording = true
        status = "🔴 Listening… tap the mic to stop"
        timer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in
            Task { @MainActor in self?.elapsed += 1 }
        }
        startTask()
    }

    private func startTask() {
        guard isRecording, let recognizer else { return }
        let req = SFSpeechAudioBufferRecognitionRequest()
        req.shouldReportPartialResults = true
        req.requiresOnDeviceRecognition = recognizer.supportsOnDeviceRecognition
        request = req
        task = recognizer.recognitionTask(with: req) { [weak self] result, error in
            Task { @MainActor in self?.handle(result: result, error: error) }
        }
    }

    private func handle(result: SFSpeechRecognitionResult?, error: Error?) {
        guard isRecording else { return }
        if let result {
            hearingSpeech = true
            restartFailures = 0
            let segment = result.bestTranscription.formattedString
            transcript = committed + segment
            if result.isFinal {
                committed = transcript + " "
                restartSegment()
            }
            return
        }
        if let error {
            let nsError = error as NSError
            // 1110 = no speech detected, 203 = retry, 216 = cancelled-ish segment end.
            // These are normal segment boundaries — restart and keep going.
            let recoverable: Set<Int> = [1110, 203, 216, 1101, 1107]
            if recoverable.contains(nsError.code) || nsError.domain == "kAFAssistantErrorDomain" {
                restartFailures += 1
                if restartFailures > 8 {
                    status = "Not hearing speech — check mic, or tap stop and type."
                    restartFailures = 0
                }
                restartSegment()
            } else {
                status = "Speech error: \(error.localizedDescription)"
                restartSegment()
            }
        }
    }

    private func restartSegment() {
        guard isRecording else { return }
        task?.cancel()
        task = nil
        request?.endAudio()
        request = nil
        hearingSpeech = false
        // Brief pause so the old task fully tears down before the new one.
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { [weak self] in
            guard let self, self.isRecording else { return }
            self.startTask()
        }
    }

    func stop() {
        isRecording = false
        hearingSpeech = false
        timer?.invalidate()
        timer = nil
        engine.stop()
        engine.inputNode.removeTap(onBus: 0)
        request?.endAudio()
        task?.cancel()
        task = nil
        request = nil
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        status = transcript.isEmpty ? "Nothing captured — try again or type below."
                                    : "Captured. Review, then tap Sort it."
    }

    func clear() {
        transcript = ""
        committed = ""
        status = "Tap the mic and speak"
    }
}
