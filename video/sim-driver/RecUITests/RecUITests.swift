import XCTest

/// Drives the INSTALLED Tell app (com.jasekeee.tell) for the demo video. Writes time markers to REC_MARKS (host path).
/// Only -cloudOff / -devSample / -devGoTo: no -recorded or -standIn, so no DEV pill or banner appears.
final class RecUITests: XCTestCase {
    override func setUp() { continueAfterFailure = false }
    var marks: [String] = []
    let t0 = Date()
    func mark(_ s: String) {
        marks.append(String(format: "%.2f\t%@", Date().timeIntervalSince1970, s))
        if let p = ProcessInfo.processInfo.environment["REC_MARKS"] { try? marks.joined(separator: "\n").write(toFile: p, atomically: true, encoding: .utf8) }
    }
    func tell(_ args: [String]) -> XCUIApplication {
        let app = XCUIApplication(bundleIdentifier: "com.jasekeee.tell")
        app.launchArguments = args
        app.launch()
        return app
    }
    func button(_ app: XCUIApplication, startingWith s: String) -> XCUIElement {
        app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", s)).firstMatch
    }
    /// a gentle scroll: drag by `fraction` of the screen height
    func scroll(_ app: XCUIApplication, _ fraction: CGFloat) {
        let a = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.75))
        let b = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.75 - fraction))
        a.press(forDuration: 0.05, thenDragTo: b, withVelocity: 450, thenHoldForDuration: 0.4)
    }
    func scrollTo(_ app: XCUIApplication, _ el: XCUIElement, max: Int = 12) {
        var n = 0
        while !(el.exists && el.isHittable) && n < max { scroll(app, 0.3); sleep(1); n += 1 }
    }

    /// Welcome → system photo picker → pick the newest photo → reading on the device.
    func testPicker() {
        let app = tell(["-cloudOff", "YES"])
        let choose = app.buttons["Check a photo"]
        XCTAssert(choose.waitForExistence(timeout: 30))
        sleep(3); mark("welcome")
        choose.tap(); mark("picker tapped")
        sleep(4)
        app.coordinate(withNormalizedOffset: CGVector(dx: 0.165, dy: 0.42)).tap(); mark("photo tapped")
        sleep(2)
        let add = app.buttons["Add"]
        if add.exists { add.tap(); mark("add") }
        _ = app.staticTexts["Reading your photo on this device"].waitForExistence(timeout: 20); mark("reading")
        XCTAssert(app.staticTexts["What gives it away"].waitForExistence(timeout: 300)); mark("result")
        sleep(4); mark("end")
    }

    /// Zlín sample ONLINE: the real cloud stranger (Firebase AI Logic), distance measured on the phone → proof page.
    /// Uses 1–2 cloud calls. No dev pill: only -devSample (it just auto-picks the bundled sample).
    func testOnline() {
        let app = tell(["-devSample", "e02"])
        _ = app.staticTexts["Reading your photo on this device"].waitForExistence(timeout: 30); mark("reading")
        XCTAssert(app.staticTexts["What gives it away"].waitForExistence(timeout: 300)); mark("result")
        sleep(5)
        for _ in 0..<3 { scroll(app, 0.28); sleep(2) }
        mark("result scrolled")
        let proof = app.buttons["See what was sent"]
        scrollTo(app, proof); sleep(1)
        proof.tap(); mark("proof")
        sleep(4)
        for _ in 0..<7 { scroll(app, 0.3); sleep(2) }
        mark("end")
    }

    /// FINAL film (Nov 29): Zlín sample ONLINE (1 stranger check through Firebase AI Logic): reading → result (held) →
    /// scroll to the clues → Hide (the numbered boxes, held). No Proof page. -devSample only: no DEV pill.
    func testFinal() {
        let app = tell(["-devSample", "e02"])
        _ = app.staticTexts["Reading your photo on this device"].waitForExistence(timeout: 30); mark("reading")
        XCTAssert(app.staticTexts["What gives it away"].waitForExistence(timeout: 300)); mark("result")
        sleep(8)
        scroll(app, 0.25); sleep(3); mark("result scrolled")
        let hide = button(app, startingWith: "Hide ")
        scrollTo(app, hide); sleep(2)
        hide.tap(); mark("fix")
        XCTAssert(app.staticTexts["Hide what gives it away"].waitForExistence(timeout: 10))
        sleep(7)
        mark("end")
    }

    /// FINAL film, hide screen only: Zlín sample with -cloudOff YES (no cloud call; the covers come from the on-device
    /// reading, the same either way) → Hide → hold. Held long because simctl drops the last seconds of a recording.
    func testFix() {
        let app = tell(["-devSample", "e02", "-cloudOff", "YES"])
        XCTAssert(app.staticTexts["What gives it away"].waitForExistence(timeout: 300)); mark("result")
        sleep(2)
        let hide = button(app, startingWith: "Hide ")
        scrollTo(app, hide); sleep(1)
        hide.tap(); mark("fix")
        XCTAssert(app.staticTexts["Hide what gives it away"].waitForExistence(timeout: 10))
        sleep(25)
        mark("end")
    }

    /// Zlín sample, no cloud at all: real Apple on-device reader + on-device stranger → result → proof → hide.
    func testOnDevice() {
        let app = tell(["-devSample", "e02", "-cloudOff", "YES"])
        _ = app.staticTexts["Reading your photo on this device"].waitForExistence(timeout: 30); mark("reading")
        XCTAssert(app.staticTexts["What gives it away"].waitForExistence(timeout: 300)); mark("result")
        sleep(5)
        for _ in 0..<3 { scroll(app, 0.28); sleep(2) }
        mark("result scrolled")
        let proof = app.buttons["See what was sent"]
        scrollTo(app, proof); sleep(1)
        proof.tap(); mark("proof")
        sleep(4)
        for _ in 0..<7 { scroll(app, 0.3); sleep(2) }
        mark("proof scrolled")
        app.buttons["Back"].firstMatch.tap(); mark("back"); sleep(2)
        let hide = button(app, startingWith: "Hide ")
        scrollTo(app, hide); sleep(1)
        hide.tap(); mark("fix")
        XCTAssert(app.staticTexts["Hide what gives it away"].waitForExistence(timeout: 10))
        sleep(5)
        scroll(app, 0.3); sleep(3)
        mark("end")
    }
}
