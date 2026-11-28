import XCTest

/// Walks every screen and saves screenshots (Simulator only). Set TEST_RUNNER_TELL_SHOTS=<dir> when running.
/// Uses the DEBUG launch switches: -recorded YES (no cloud call), -devSample, -devState.
final class ScreensUITests: XCTestCase {
    var dir: String { ProcessInfo.processInfo.environment["TELL_SHOTS"] ?? NSTemporaryDirectory() }

    override func setUp() { continueAfterFailure = false }

    func shot(_ name: String) {
        let png = XCUIScreen.main.screenshot().pngRepresentation
        try? FileManager.default.createDirectory(atPath: dir, withIntermediateDirectories: true)
        try? png.write(to: URL(fileURLWithPath: dir).appendingPathComponent("\(name).png"))
    }

    func shots(_ app: XCUIApplication, _ name: String, pages: Int) {
        shot("\(name)-1")
        for i in 2...max(2, pages) where pages >= 2 {
            app.swipeUp(velocity: .slow)
            sleep(1)
            shot("\(name)-\(i)")
        }
    }

    func launch(_ args: [String]) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = args
        app.launch()
        return app
    }

    func button(_ app: XCUIApplication, startingWith s: String) -> XCUIElement {
        app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", s)).firstMatch
    }

    func scrollTo(_ app: XCUIApplication, _ el: XCUIElement, max: Int = 8) {
        var n = 0
        while !(el.exists && el.isHittable) && n < max { app.swipeUp(); n += 1 }
    }

    func testWelcome() {
        let app = launch([])
        XCTAssert(app.staticTexts["See how close a stranger could get before you post."].waitForExistence(timeout: 20))
        sleep(3) // let the ring animation finish
        shots(app, "01-welcome", pages: 3)
    }

    /// The real on-device reader (Foundation Models in the Simulator) + recorded stranger results.
    func testZlinFullLoopRecorded() {
        let app = launch(["-devSample", "e02", "-recorded", "YES"])
        XCTAssert(app.staticTexts["Reading your photo on this device"].waitForExistence(timeout: 20))
        sleep(4)
        shot("02-reading")
        XCTAssert(app.staticTexts["What gives it away"].waitForExistence(timeout: 180))
        sleep(3)
        shots(app, "03-result-gps", pages: 4)
        let proof = app.buttons["See what was sent"]
        scrollTo(app, proof)
        proof.tap()
        XCTAssert(app.staticTexts["network requests while reading your photo"].waitForExistence(timeout: 10))
        shots(app, "06-proof", pages: 5)
        app.buttons["Back"].firstMatch.tap()
        let hide = button(app, startingWith: "Hide ")
        scrollTo(app, hide)
        hide.tap()
        XCTAssert(app.staticTexts["Hide what gives it away"].waitForExistence(timeout: 10))
        shots(app, "04-fix", pages: 3)
        let check = button(app, startingWith: "Hide ")
        scrollTo(app, check)
        XCTAssert(check.label.contains("check again"))
        check.tap()
        XCTAssert(app.staticTexts["Checking again with the hidden parts"].waitForExistence(timeout: 10))
        XCTAssert(app.staticTexts["After hiding"].waitForExistence(timeout: 180))
        sleep(3)
        shots(app, "05-after", pages: 4)
    }

    /// No GPS: clues + "can't measure", never a place or a distance.
    func testDoorNoGps() {
        let app = launch(["-devSample", "door", "-recorded", "YES"])
        XCTAssert(app.staticTexts["What gives it away"].waitForExistence(timeout: 180))
        sleep(2)
        shots(app, "07-result-nogps", pages: 3)
    }

    func testStates() {
        for s in ["nomodel", "download", "limit", "offline", "error"] {
            let app = launch(["-devState", s])
            sleep(2)
            shot("08-state-\(s)")
            app.terminate()
        }
    }

    /// One real stranger test through Firebase AI Logic (uses 1-2 free-tier calls). Run only on purpose.
    func testLiveZlin() throws {
        try XCTSkipUnless(ProcessInfo.processInfo.environment["TELL_LIVE"] == "1", "set TEST_RUNNER_TELL_LIVE=1 for a real cloud call")
        let app = launch(["-devSample", "e02"])
        XCTAssert(app.staticTexts["What gives it away"].waitForExistence(timeout: 240))
        sleep(3)
        shots(app, "09-live-result", pages: 3)
        let proof = app.buttons["See what was sent"]
        scrollTo(app, proof)
        proof.tap()
        // the monitor only counts when it saw the stranger's own request (URLSession.shared); otherwise it says so
        let counted = app.staticTexts["network requests while reading your photo"], notCounted = app.staticTexts["Your photo was read on this device"]
        XCTAssert(counted.waitForExistence(timeout: 10) || notCounted.exists)
        shots(app, "10-live-proof", pages: 5)
    }
}

extension ScreensUITests {
    /// The system photo picker + EXIF GPS read on the device. Needs a GPS-tagged photo in the Simulator's library
    /// (`xcrun simctl addmedia booted photo.jpg`). Recorded stranger results, so no cloud call.
    func testPickerWithGps() throws {
        let app = launch(["-recorded", "YES"])
        let choose = app.buttons["Check a photo"]
        XCTAssert(choose.waitForExistence(timeout: 20))
        choose.tap()
        sleep(4)
        shot("11-picker")
        // The picker runs out of process, so its cells can't be queried: tap the first photo (newest) by position.
        app.coordinate(withNormalizedOffset: CGVector(dx: 0.165, dy: 0.42)).tap()
        sleep(2)
        let add = app.buttons["Add"]
        if add.exists { add.tap() }
        XCTAssert(app.staticTexts["What gives it away"].waitForExistence(timeout: 180))
        sleep(2)
        shots(app, "12-picked-gps", pages: 2)
        // with GPS read from the file, the verdict is a measured distance
        XCTAssert(app.staticTexts["The stranger’s best guess landed"].exists, "GPS from the picked file was not read")
    }
}

extension ScreensUITests {
    /// The hybrid fallback: no cloud request at all (-cloudOff), so Apple's on-device model runs the text-only stranger.
    func testOnDeviceStranger() {
        let app = launch(["-devSample", "e02", "-cloudOff", "YES"])
        XCTAssert(app.staticTexts["What gives it away"].waitForExistence(timeout: 240))
        sleep(3)
        shots(app, "13-ondevice-stranger", pages: 3)
        let proof = app.buttons["See what was sent"]
        scrollTo(app, proof)
        proof.tap()
        sleep(2)
        shots(app, "14-ondevice-proof", pages: 5)
    }

    /// One part fails to read (-failPart): never green, never "Safe to post".
    func testIncompleteRead() {
        let app = launch(["-devSample", "door", "-recorded", "YES", "-failPart", "YES"])
        XCTAssert(app.staticTexts["What gives it away"].waitForExistence(timeout: 180))
        sleep(2)
        shots(app, "15-incomplete", pages: 2)
    }

    /// No image input (-noVision): Vision reads the text, the model sorts it, text only. Labelled on the proof page.
    func testTextOnlyMode() {
        let app = launch(["-devSample", "e02", "-recorded", "YES", "-noVision", "YES"])
        XCTAssert(app.staticTexts["What gives it away"].waitForExistence(timeout: 180))
        sleep(2)
        shot("16-textonly-result")
        let proof = app.buttons["See what was sent"]
        scrollTo(app, proof)
        proof.tap()
        sleep(2)
        shots(app, "17-textonly-proof", pages: 5)
    }
}

extension ScreensUITests {
    /// Hide screen: scrolling over the photo never paints; the brush paints only when switched on; Undo removes a stroke.
    func testBrushAndUndo() {
        let app = launch(["-devSample", "e02", "-recorded", "YES", "-standIn", "YES", "-devGoTo", "fix"])
        XCTAssert(app.staticTexts["Hide what gives it away"].waitForExistence(timeout: 120))
        let check = button(app, startingWith: "Hide ")
        XCTAssert(check.waitForExistence(timeout: 5))
        let before = check.label
        // the photo itself (its label starts with the sample's description)
        let photo = app.images.matching(NSPredicate(format: "label BEGINSWITH %@", "Street sign")).firstMatch
        XCTAssert(photo.waitForExistence(timeout: 5))
        // a swipe over the photo with the brush off scrolls; it must not paint
        photo.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.92))
            .press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.1)))
        sleep(1)
        XCTAssertEqual(check.label, before, "a scroll painted the photo")
        app.swipeDown(); app.swipeDown(); sleep(1)
        app.buttons["Brush"].tap()
        // a stroke along the bottom edge of the photo, where nothing is hidden: one new part
        photo.coordinate(withNormalizedOffset: CGVector(dx: 0.1, dy: 0.95))
            .press(forDuration: 0.1, thenDragTo: photo.coordinate(withNormalizedOffset: CGVector(dx: 0.6, dy: 0.95)))
        sleep(1)
        XCTAssertNotEqual(check.label, before, "the brush didn't paint")
        shot("18-brush")
        app.buttons["Undo the last change"].tap()
        sleep(1)
        XCTAssertEqual(check.label, before, "Undo didn't remove the stroke")
    }
}
