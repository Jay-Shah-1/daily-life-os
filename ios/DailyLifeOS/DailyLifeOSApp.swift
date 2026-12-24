import SwiftUI

@main
struct DailyLifeOSApp: App {
    @StateObject private var store = Store()
    var body: some Scene {
        WindowGroup {
            ContentView().environmentObject(store)
        }
    }
}

struct ContentView: View {
    var body: some View {
        TabView {
            CaptureView()
                .tabItem { Label("Capture", systemImage: "mic.circle.fill") }
            DashboardView()
                .tabItem { Label("Dashboard", systemImage: "square.grid.2x2.fill") }
            FridgeView()
                .tabItem { Label("Fridge Brain", systemImage: "refrigerator.fill") }
            ScanView()
                .tabItem { Label("Scan", systemImage: "doc.text.viewfinder") }
        }
        .tint(Color(red: 0.93, green: 0.28, blue: 0.60))
        .screenBackground()
    }
}
