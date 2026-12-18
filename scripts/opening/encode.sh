#!/bin/sh
# Mux the completed 24 fps sequence and 48 kHz mix. Verify both streams before
# replacing the public asset, so Vite never serves a half-written movie.
set -eu
cd "$(dirname "$0")/../.."
scratch=.cache/opening
movie=$scratch/opening.mp4
# Two passes reserve detail for the hero cuts without flooding the initial
# buffer. Keep the MP4 index before the first frame for progressive playback.
encode() {
  pass=$1
  shift
  ffmpeg -v error -y -framerate 24 -i "$scratch/frames/%04d.jpg" -i "$scratch/score.wav" \
    -map 0:v:0 -t 32 \
    -vf 'scale=1280:720:in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p' \
    -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
    -c:v libx264 -profile:v high -level:v 3.1 -b:v 640k -maxrate 1050k -bufsize 1400k \
    -pass "$pass" -passlogfile "$scratch/web" -g 72 -preset slow -tune animation "$@"
}
encode 1 -an -f null /dev/null
encode 2 -map 1:a:0 -c:a aac -b:a 104k -movflags +faststart \
  -metadata title='붉은 일식의 성채' -metadata:s:a:0 language=kor "$movie"
ffmpeg -v error -xerror -i "$movie" -f null -
probe() {
  ffprobe -v error -of default=noprint_wrappers=1:nokey=1 -select_streams "$1" -show_entries "stream=$2" "$movie"
}
test "$(probe v:0 nb_frames)" = 768
test "$(probe v:0 width)" = 1280
test "$(probe v:0 height)" = 720
test "$(probe a:0 channels)" = 2
test "$(probe a:0 sample_rate)" = 48000
test "$(probe a:0 duration)" = 32.000000
mkdir -p public/assets/videos
mv "$movie" public/assets/videos/opening.mp4
ls -lh public/assets/videos/opening.mp4
