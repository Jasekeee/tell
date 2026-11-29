#!/bin/zsh
# Owner's voice-over on top of the final cut (v2).
# Input: videos/inbox/vo-full.m4a, one continuous read with pauses between takes.
# Each row below cuts one piece of the read (src start/end, seconds) and places it at a time in the film (at),
# lined up with that scene's caption. The pieces were found with silence detection and checked with a local
# speech-to-text pass (whisper.cpp, on this Mac). The video is held 1.5 s longer on the end card so the last line fits.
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
  "35.69 42.20  36.40"  # T4a let's try … while it reads
  "42.27 45.05  45.30"  # T4b Tell sends nothing, zero requests
  "46.55 53.55  48.60"  # T5 only three lines of text … no GPS
  "53.78 64.45  55.90"  # T6 the cloud guesses … never learns the real place
  "64.51 76.95  66.60"  # T7 prefer on-device … Tell refuses
  "77.88 91.65  79.10"  # T8 now offline … never says safe to post
  "92.83 103.40 93.30"  # T9 back to 491 metres … check again
  "104.45 113.35 105.20" # T10a Tell reads it again … not faces
  "114.14 116.65 117.00" # T10b save it, and the location data is gone
  "118.16 126.10 121.20" # T11 the proof page …
  "127.42 140.85 131.40" # T12 there's an iOS app too …
  "141.45 155.60 145.00" # T13 Tell. Built with Firebase AI Logic … tell hybrid dot web dot app
)
F=""; L=""; i=0
for p in $PIECES; do
  set -- ${=p}
  i=$((i+1)); d=$(( $2 - $1 )); ms=$(printf %.0f $(( $3 * 1000 )))
  F+="[1:a]atrim=start=${1}:end=${2},asetpts=PTS-STARTPTS,afade=t=in:d=0.06,afade=t=out:st=$(( d - 0.12 )):d=0.12,adelay=${ms}|${ms}[p${i}];"
  L+="[p${i}]"
done
F+="${L}amix=inputs=${i}:normalize=0:dropout_transition=0,highpass=f=80,lowpass=f=13000,afftdn=nr=10:nf=-48,acompressor=threshold=-22dB:ratio=3:attack=8:release=120:makeup=2,loudnorm=I=-16:TP=-1.5:LRA=8,aresample=48000,asplit=2[vo][sc];"
F+="[0:a]apad=pad_dur=${HOLD},aresample=48000[bed0];"
F+="[bed0][sc]sidechaincompress=threshold=0.015:ratio=10:attack=30:release=600:makeup=1[bed];"
F+="[bed][vo]amix=inputs=2:normalize=0:duration=first,alimiter=limit=0.89[a];"
F+="[0:v]tpad=stop_mode=clone:stop_duration=${HOLD}[v]"
ffmpeg -v error -y -i $IN -i $VO -filter_complex "$F" -map "[v]" -map "[a]" \
  -c:v libx264 -preset slow -crf 12 -pix_fmt yuv420p -r 30 -c:a aac -b:a 256k -movflags +faststart $OUT
ffprobe -v error -show_entries format=duration -of default=nw=1 $OUT
