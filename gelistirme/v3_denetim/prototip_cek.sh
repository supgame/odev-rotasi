#!/bin/bash
# Kucak · tavşan v2 kıyafet prototipi: 4 kıyafet × 2 renk × 2 saç + tişört v2 referansı.
# Önce: vite build + vite preview --port 5211 (bkz. gelistirme/avatar_uretim/v2_kiyafet/uyarla.py).
cd "$(dirname "$0")"
OUT=telefon/prototip
mkdir -p "$OUT"
export PORT=${PORT:-5211}
for cl in striped_tee winter_coat knight overalls; do
  for col in red blue; do
    for hair in braids short; do
      ./tel.sh kucak-tavsan '{"clothes":"clothes_'$cl'","ccolor":"ccolor_'$col'","hair":"hair_'$hair'"}' "$PWD/$OUT/${cl}_${col}_${hair}.png"
    done
  done
done
./tel.sh kucak-tavsan '{"clothes":"clothes_tshirt","ccolor":"ccolor_red","hair":"hair_braids"}' "$PWD/$OUT/REFERANS_tshirt_v2_red_braids.png"
