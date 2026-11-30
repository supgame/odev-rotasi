#!/bin/bash
# izgara.sh <çıkış klasörü> <grup> <süzgeç...> : denetim ızgarasını her süzgeç için çeker (tabaka.sh), sonra baş bölgelerini
# kırpıp 280 px hücreli sayfalara dizer (bas/kirp.py). PORT ortam değişkeni (varsayılan 5211).
set -e
OUT=$1; G=$2; shift 2
mkdir -p "$OUT/ham"
HERE=$(cd "$(dirname "$0")" && pwd)
PY=/home/Edrow/ChatGPT/odev-rotasi/gelistirme/.venv/bin/python3
for K in "$@"; do
  P=0
  while :; do
    F="$OUT/ham/${G}_${K//%2B/+}_p$P.jpg"
    PORT=${PORT:-5211} W=${W:-1300} bash "$HERE/../../v3_denetim/tabaka.sh" "g=$G&p=$P${K:+&k=$K}" "$F" >/dev/null
    N=$($PY "$HERE/kirp.py" "$F" "$OUT/${G}_${K//%2B/+}_p$P")
    echo "$K p$P: $N hücre"
    [ "$N" -lt 120 ] && break
    P=$((P+1))
  done
done
