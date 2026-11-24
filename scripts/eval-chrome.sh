#!/usr/bin/env bash
# Starts a SEPARATE Chrome instance for automated evaluation. Your normal Chrome profile is untouched.
# - Dedicated profile: ~/.tell-eval-chrome (Gemini Nano is downloaded there once, a few GB)
# - Gemini Nano Prompt API + multimodal flags pre-enabled through the profile's "Local State"
# - Remote debugging on 127.0.0.1:9333 so scripts/eval.mjs can drive it
set -euo pipefail
PROFILE="${TELL_EVAL_PROFILE:-$HOME/.tell-eval-chrome}"
CHROME="${CHROME_BIN:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
mkdir -p "$PROFILE"
if [ ! -f "$PROFILE/Local State" ]; then
  cat > "$PROFILE/Local State" <<'EOF'
{"browser":{"enabled_labs_experiments":["prompt-api-for-gemini-nano@1","prompt-api-for-gemini-nano-multimodal-input@1","optimization-guide-on-device-model@1"]}}
EOF
fi
if curl -s http://127.0.0.1:9333/json/version >/dev/null; then
  echo "Eval Chrome already running on :9333"; exit 0
fi
"$CHROME" --user-data-dir="$PROFILE" --remote-debugging-port=9333 --no-first-run --no-default-browser-check about:blank \
  >/dev/null 2>&1 &
for _ in $(seq 1 20); do curl -s http://127.0.0.1:9333/json/version >/dev/null && { echo "Eval Chrome ready on :9333"; exit 0; }; sleep 0.5; done
echo "Chrome did not start" >&2; exit 1
