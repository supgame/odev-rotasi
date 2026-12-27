#!/usr/bin/env bash
set -euo pipefail

cd -- "$(dirname -- "$0")"
original=../eski/palm-doctor-body.webp
work=$(mktemp -d .birlesim.XXXXXX)
trap 'rm -rf "$work"' EXIT

# ImageGen ayrıntısını kaynakla eşleştir ve dikişler arasındaki şeridi birleştir.
magick imagegen.png -resize 128x128 -crop 22x79+54+49 +repage "$work/dugme.png"
magick -size 22x79 xc:white -shave 3x5 -bordercolor black -border 3x5 \
  -blur 0x1.2 "$work/gecis.png"
magick "$work/dugme.png" "$work/gecis.png" -alpha off -compose CopyOpacity \
  -composite "$work/serit.png"
magick "$original" "$work/serit.png" -geometry +180+433 \
  -compose Over -composite -define webp:lossless=true -define webp:exact=true \
  palm-doctor-body.webp
