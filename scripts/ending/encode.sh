#!/bin/sh
# Publish only after every frame and both streams have been verified.
set -eu
cd "$(dirname "$0")/../.."
scratch=.cache/ending
target=public/assets/videos/endings
mkdir -p "$target"
if [ "$#" = 0 ]; then set -- paladin mercenary witchhunter cleric mage; fi
probe() {
  ffprobe -v error -of default=noprint_wrappers=1:nokey=1 -select_streams "$1" -show_entries "stream=$2" "$movie"
}
for id do
  case "$id" in
    paladin) title='새벽의 서약' ;;
    mercenary) title='함께 가는 길' ;;
    witchhunter) title='남은 반쪽' ;;
    cleric) title='안식의 종소리' ;;
    mage) title='다섯 번째 별' ;;
    *) echo "Unknown hero $id" >&2; exit 1 ;;
  esac
  movie="$scratch/$id.mp4"
  ffmpeg -v error -y -framerate 24 -i "$scratch/$id/frames/%04d.jpg" -i "$scratch/$id.wav" \
    -map 0:v:0 -map 1:a:0 -t 24 \
    -vf 'scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p' \
    -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
    -c:v libx264 -profile:v high -level:v 4.1 -crf 23 -g 72 -preset slow \
    -c:a aac -b:a 192k -movflags +faststart \
    -metadata title="붉은 일식의 성채 · $title" -metadata:s:a:0 language=kor "$movie"
  ffmpeg -v error -xerror -i "$movie" -f null -
  test "$(probe v:0 nb_frames)" = 576
  test "$(probe v:0 width)" = 1920
  test "$(probe v:0 height)" = 1080
  test "$(probe a:0 channels)" = 2
  test "$(probe a:0 sample_rate)" = 48000
  test "$(probe a:0 duration)" = 24.000000
  mv "$movie" "$target/$id.mp4"
  ls -lh "$target/$id.mp4"
done
