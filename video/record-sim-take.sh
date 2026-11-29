#!/usr/bin/env bash
# Records one scripted iOS Simulator take for the demo video.
#
#   video/record-sim-take.sh <output name> <test>      e.g.  video/record-sim-take.sh sim01-picker testPicker
#                                                             video/record-sim-take.sh sim02-ondevice testOnDevice
# The taps come from video/sim-driver (a throwaway XcodeGen UI-test project that drives the INSTALLED Tell app by its
# bundle id; nothing in ios/ is changed). It only uses -cloudOff / -devSample: no DEV pill or banner. No cloud request.
# Recording: video/record-sim.sh (clean 9:41 status bar) → videos/inbox/<name>.mov, markers → videos/inbox/<name>.marks.tsv
# (seconds from the start of the recording, for "in" values in video/edl.json).
set -euo pipefail
export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
name="$1"; test="$2"
export SIM_NAME="${SIM_NAME:-iPhone 18 Pro Max}"   # two Simulators can be booted: always name the device
root="$(cd "$(dirname "$0")/.." && pwd)"
drv="$root/video/sim-driver"; dd="$root/videos/sim-dd-${SIM_NAME// /-}"; inbox="$root/videos/inbox"; mkdir -p "$inbox"  # sim-dd: outside videos/build, which assemble.mjs wipes
if [[ ! -d "$dd/Build/Products" ]]; then
  (cd "$drv" && xcodegen generate -q && xcodebuild build-for-testing -project TellRec.xcodeproj -scheme RecUITests \
    -destination "platform=iOS Simulator,name=$SIM_NAME" -derivedDataPath "$dd" -quiet)
fi
xctestrun="$(ls "$dd"/Build/Products/*.xctestrun | head -1)"
raw="$root/videos/build/$name.marks.raw"; rm -f "$raw"; log="$root/videos/build/$name.rec.log"
set -m  # job control: the recorder must NOT inherit an ignored SIGINT, or it can't be stopped cleanly
"$root/video/record-sim.sh" "$name" >"$log" 2>&1 &
rec=$!
n=0; until grep -q "Recording started" "$log" 2>/dev/null || [ $n -ge 50 ]; do sleep 0.2; n=$((n+1)); kill -0 $rec 2>/dev/null || { cat "$log"; exit 1; }; done
t0=$(python3 -c 'import time; print(time.time())')
TEST_RUNNER_REC_MARKS="$raw" xcodebuild test-without-building -xctestrun "$xctestrun" \
  -destination "platform=iOS Simulator,name=$SIM_NAME" -only-testing:"RecUITests/RecUITests/$test" -quiet || echo "TEST FAILED (keeping the recording)"
sleep 8  # simctl drops the last seconds of a recording: keep filming after the test ends
pkill -INT -f "simctl io .* recordVideo" || true
wait $rec || true
cat "$log"
python3 - "$raw" "$t0" "$inbox/$name.marks.tsv" <<'PY'
import sys
raw, t0, out = sys.argv[1], float(sys.argv[2]), sys.argv[3]
rows = [l.split('\t', 1) for l in open(raw).read().splitlines() if l.strip()] if __import__('os').path.exists(raw) else []
open(out, 'w').write(''.join(f"{float(t) - t0:.2f}\t{label}\n" for t, label in rows))
print(open(out).read())
PY
