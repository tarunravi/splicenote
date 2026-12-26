#!/bin/bash
set -euo pipefail
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
ffmpeg -v error -f lavfi -i "nullsrc=s=320x180:r=24:d=4,geq=lum='24+2*N':cb=128:cr=128" \
  -f lavfi -i "sine=frequency=440:sample_rate=48000:duration=4" -c:v libx264 -g 96 -crf 10 -c:a aac "$dir/source.mp4"
"$1" "$dir"
"$1" "$dir" reopen
ffmpeg -v error -i "$dir/result.mp4" -vf "signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-" -an -f null - |
  awk -F= '/YAVG/ {expected=50+2*n; if ($2 < expected-0.9 || $2 > expected+0.9) {print n,$2,expected; bad++} n++} END {print n,"frames checked"; exit (n!=72 || bad>0)}'
ffprobe -v error -select_streams a:0 -show_entries stream=duration -of csv=p=0 "$dir/result.mp4" |
  awk '{print $1,"seconds audio"; ok=($1>2.95 && $1<3.05)} END {exit !ok}'
"$2" "$dir"
