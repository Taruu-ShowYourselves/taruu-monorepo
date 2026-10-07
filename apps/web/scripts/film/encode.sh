#!/bin/sh
# Web deliverables from the master render (docs/SITE_BENTO.md §4.3): H.264 and
# VP9 at WIDTH px wide, no audio track, and a poster frame.
#   sh encode.sh [master.mp4] [destination dir]
# POSTER_FRAME is a frame of the 30 fps cut; the default is the desk shot with
# the first topic lifted and step one beside it (timeline.js: desk.from + 150).
set -eu
MASTER="${1:-out/taruu-film-master.mp4}"
DEST="${2:-../../public/press/film}"
WIDTH="${WIDTH:-1600}"
POSTER_FRAME="${POSTER_FRAME:-345}"
mkdir -p "$DEST"
SCALE="scale=${WIDTH}:-2:flags=lanczos"
ffmpeg -y -v error -i "$MASTER" -an -vf "$SCALE" -c:v libx264 -preset veryslow -crf "${H264_CRF:-24}" \
  -pix_fmt yuv420p -profile:v high -movflags +faststart "$DEST/taruu-film.mp4"
ffmpeg -y -v error -i "$MASTER" -an -vf "$SCALE" -c:v libvpx-vp9 -b:v 0 -crf "${VP9_CRF:-38}" \
  -row-mt 1 -deadline good -cpu-used 1 -pix_fmt yuv420p "$DEST/taruu-film.webm"
ffmpeg -y -v error -i "$MASTER" -vf "select=eq(n\,${POSTER_FRAME}),$SCALE" -frames:v 1 -q:v "${POSTER_Q:-5}" "$DEST/taruu-film-poster.jpg"
ls -l "$DEST"
