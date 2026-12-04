#!/bin/bash
# Erkeksi yüz, sonra erkeksi hayvanlar: tek Codex, sırayla.
cd /home/Edrow/ChatGPT/odev-rotasi
M=$(python3 -c "import json,re,sys;d=json.load(open('/home/Edrow/.codex/models_cache.json'));d=d.get('models',d) if isinstance(d,dict) else d;c=[m['slug'] for m in d if m.get('visibility')=='list' and m['slug'].endswith('-'+sys.argv[1])];print(max(c,key=lambda s:tuple(map(int,re.findall(r'\\d+',s)))))" sol)
for p in erkeksi_yuz erkeksi_hayvan; do
  [ -f gelistirme/avatar_uretim/$p.bitti ] && continue
  codex exec -m "$M" -c model_reasoning_effort="medium" -C /home/Edrow/ChatGPT/odev-rotasi -s workspace-write \
    -o gelistirme/avatar_uretim/codex_yanit_$p.md \
    "gelistirme/avatar_uretim/BRIEF_$p.md dosyasını oku ve uygula. Her çizim built-in image_gen ile. Tarayıcı açma, commit atma." \
    < /dev/null > gelistirme/avatar_uretim/codex_$p.log 2>&1
  rc=$?
  echo "$p bitti rc=$rc $(date +%H:%M)" >> gelistirme/avatar_uretim/ilerleme.txt
  [ $rc -eq 0 ] && [ -f gelistirme/avatar_uretim/$p.bitti ] || exit 1
done
