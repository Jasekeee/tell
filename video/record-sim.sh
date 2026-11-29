#!/usr/bin/env bash
# Records the booted iOS Simulator screen for the demo video (Phase B).
#
#   video/record-sim.sh shot06-iphone-airplane      -> videos/inbox/shot06-iphone-airplane.mov
#   Press Ctrl+C to stop. The previous file with the same name is moved to videos/inbox/old/.
#
# Before recording it sets a clean status bar (9:41, full battery, full signal) so no real time, carrier or
# notification shows. It is restored when you stop.
# NOTE: the Simulator can't show a real Airplane mode. The airplane shot (shot06) must be a real iPhone
# screen recording (Control Center -> Screen Recording), AirDropped and saved to videos/inbox/ with that name.
set -euo pipefail
export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer

name="${1:-}"
if [[ -z "$name" ]]; then
  echo "Usage: video/record-sim.sh <shot name, as the \"file\" field in video/edl.json>"; exit 1
fi
root="$(cd "$(dirname "$0")/.." && pwd)"
inbox="$root/videos/inbox"
mkdir -p "$inbox/old"
out="$inbox/$name.mov"
SIM_NAME="${SIM_NAME:-iPhone 18 Pro Max}"
dev="$(xcrun simctl list devices booted | grep -F "    $SIM_NAME (" | head -1 | sed -E 's/.*\(([0-9A-F-]{36})\).*/\1/')"
[[ -n "$dev" ]] || { echo "Simulator \"$SIM_NAME\" is not booted."; exit 1; }

if ! xcrun simctl list devices booted | grep -q Booted; then
  echo "No Simulator is booted. Start the app in Xcode (or: xcrun simctl boot <device>) first."; exit 1
fi
[[ -f "$out" ]] && mv "$out" "$inbox/old/$name.$(date +%Y%m%d-%H%M%S).mov"

xcrun simctl status_bar "$dev" override --time "9:41" --batteryState charged --batteryLevel 100 \
  --cellularMode active --cellularBars 4 --wifiBars 3 --operatorName "" || true
restore() { xcrun simctl status_bar "$dev" clear >/dev/null 2>&1 || true; }
trap restore EXIT

echo "Recording the Simulator to ${out#$root/}. Press Ctrl+C to stop."
# --force overwrites; h264 so ffmpeg and QuickTime both read it. SIGINT makes simctl finish the file cleanly.
trap 'echo' INT   # a handler (not ignore), so simctl still gets Ctrl+C but this script carries on
xcrun simctl io "$dev" recordVideo --codec=h264 --force "$out" || true
trap - INT
if [[ -s "$out" ]]; then
  echo "Saved ${out#$root/} ($(ffprobe -v error -show_entries format=duration -of csv=p=0 "$out" | cut -d. -f1) s). Run: node video/assemble.mjs"
else
  echo "Nothing was recorded."; exit 1
fi
