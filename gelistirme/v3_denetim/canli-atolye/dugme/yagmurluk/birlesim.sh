#!/usr/bin/env bash
set -euo pipefail

cd -- "$(dirname -- "$0")"
original=../eski/palm-raincoat
work=$(mktemp -d .birlesim.XXXXXX)
trap 'rm -rf "$work"' EXIT

# ImageGen ayrıntısını kaynakla eşleştir ve yalnız ön orta şeridi birleştir.
magick imagegen.png -resize 12.5% "$work/kayit.png"
magick "$work/kayit.png" -crop 27x100+48+92 +repage "$work/dugme.png"
magick "$work/kayit.png" -crop 27x4+48+188 +repage "$work/alt.png"
magick "$work/dugme.png" "$work/alt.png" -append "$work/dugme.png"

# Alt sınırda gövde tuvalin sonuna dek dolu. Geçişi üst ve yan kenarlarda yap.
magick -size 21x99 xc:white -gravity North -background black -splice 0x5 \
  -bordercolor black -border 3x0 \
  -blur 0x1.2 "$work/gecis.png"
magick "$work/dugme.png" "$work/gecis.png" -alpha off -compose CopyOpacity \
  -composite "$work/serit.png"
magick "${original}-body.webp" "$work/serit.png" -geometry +176+408 \
  -compose Over -composite -define webp:lossless=true -define webp:exact=true \
  palm-raincoat-body.webp

# Kumaş maskesindeki uzun boşluğu çevredeki beyaz maskeyle kapat.
# Kaynaktaki yuvarlak düğmelerin iki maske parçasını yeni konumlarına taşı.
magick "${original}-cloth-mask.webp" -crop 24x76+220+424 +repage "$work/kumas.png"
magick "${original}-cloth-mask.webp" -crop 23x25+185+324 +repage "$work/yuvarlak-1.png"
magick "${original}-cloth-mask.webp" -crop 24x25+183+368 +repage "$work/yuvarlak-2.png"
magick "${original}-cloth-mask.webp" "$work/kumas.png" -geometry +177+424 -compose Copy -composite \
  "$work/yuvarlak-1.png" -geometry +179+413 -compose Copy -composite \
  "$work/yuvarlak-2.png" -geometry +177+456 -compose Copy -composite \
  -define webp:lossless=true palm-raincoat-cloth-mask.webp
