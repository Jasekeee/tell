#!/bin/zsh
# Owner's voice-over on top of the final cut (v2).
# Input: videos/inbox/vo-full.m4a, one continuous read with pauses between takes.
# Each row below cuts one piece of the read (src start/end, seconds) and places it at a time in the film (at),
# lined up with that scene's caption. The pieces were found with silence detection and checked with a local
# speech-to-text pass (whisper.cpp, on this Mac). The end card is held 2.8 s before its fade (film 2:40.3) so the URL is spoken over it.
# Voice: high-pass, light denoise, gentle compression, -16 LUFS. The generated sound bed ducks under the voice.
set -euo pipefail
cd "${0:A:h}/.."
VO=videos/inbox/vo-full.m4a
IN=videos/final/tell-demo-final.mp4
OUT=${1:-videos/final/tell-demo-final-v2.mp4}
HOLD=1.5
#        src_start src_end  at     what
PIECES=(
  "1.58  15.15   0.30"  # T1 hook: you turned off location … where it was taken
  "16.27 22.70  18.40"  # T2 parents, sellers, renters … can be enough
  "23.26 34.60  25.00"  # T3 in twelve runs … only words go to the cloud
  "35.69 40.95  37.20"  # T4a let's try … reads it right here, on the device ("while it reads" dropped: the stranger can start during the closer look)
  "42.27 45.05  45.30"  # T4b Tell sends nothing, zero requests
  "46.55 53.55  48.60"  # T5 only three lines of text … no GPS
  "53.78 64.45  55.90"  # T6 the cloud guesses … never learns the real place
  "64.51 72.20  66.60"  # T7a prefer on-device … Tell never uses it ("only the words may fall back" dropped: caption 17 says it)
  "74.66 76.95  74.90"  # T7b no local model? Tell refuses (on the refusal screen)
  "77.88 85.55  78.00"  # T8a now offline … falls back to Gemini Nano
  "87.60 91.65  86.00"  # T8b it's weaker, so Tell never says safe to post ("on the device too" dropped)
  "92.83 103.40 93.30"  # T9 back to 491 metres … check again
  "104.45 113.35 105.80" # T10a Tell reads it again … not faces
  "114.14 116.65 117.00" # T10b save it, and the location data is gone
  "118.16 126.10 121.20" # T11 the proof page …
  "127.42 136.70 131.70" # T12a there's an iOS app too … reads on the device
  "137.30 140.85 141.10" # T12b and sends only words through Firebase AI Logic
  "141.45 155.60 145.00" # T13 Tell. Built with Firebase AI Logic … tell hybrid dot web dot app
)
F=""; L=""; i=0
for p in $PIECES; do
  set -- ${=p}
  i=$((i+1)); d=$(( $2 - $1 )); ms=$(printf %.0f $(( $3 * 1000 )))
  F+="[1:a]atrim=start=${1}:end=${2},asetpts=PTS-STARTPTS,afade=t=in:d=0.06,afade=t=out:st=$(( d - 0.12 )):d=0.12,adelay=${ms}|${ms}[p${i}];"
  L+="[p${i}]"
done
F+="${L}amix=inputs=${i}:normalize=0:dropout_transition=0,highpass=f=80,lowpass=f=13000,afftdn=nr=10:nf=-48,acompressor=threshold=-22dB:ratio=3:attack=8:release=120:makeup=2,loudnorm=I=-16:TP=-1.5:LRA=8,aresample=48000,apad=whole_dur=160.3,asplit=2[vo][sc];"
F+="[0:a]apad=pad_dur=${HOLD},aresample=48000[bed0];"
F+="[bed0][sc]sidechaincompress=threshold=0.015:ratio=10:attack=30:release=600:makeup=1[bed];"
F+="[bed][vo]amix=inputs=2:normalize=0:duration=first,alimiter=limit=0.79,loudnorm=I=-15:TP=-2:LRA=11,aresample=48000[a];"
F+="[0:v]trim=0:157.5,setpts=PTS-STARTPTS,tpad=stop_mode=clone:stop_duration=2.8,fade=t=out:st=159.5:d=0.8[v]"  # hold the end card before its fade, then fade
ffmpeg -v error -y -i $IN -i $VO -filter_complex "$F" -map "[v]" -map "[a]" \
  -c:v libx264 -preset slow -crf 12 -pix_fmt yuv420p -r 30 -c:a aac -b:a 256k -movflags +faststart $OUT
ffprobe -v error -show_entries format=duration -of default=nw=1 $OUT
