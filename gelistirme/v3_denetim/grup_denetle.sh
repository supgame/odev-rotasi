#!/bin/bash
# Önce: npx vite build && npx vite preview --port 5207 --strictPort  (8765/5193/5194/5196/5198 başka işlerin)
# run.sh <grup> <out.json>  : grubu denetler, şüphelileri yazar
cd /home/Edrow/ChatGPT/odev-rotasi
node gelistirme/v3_denetim/olc.mjs '{"url":"http://localhost:'${PORT:-5207}'/#/denetim?g='$1'","w":1200,"h":900,"flags":[],"steps":[{"until":"!!window.__denetim"},{"js":"window.__denetim.run(\"'$1'\")","save":"'$2'"}]}' >/dev/null
python3 -c "
import json;d=json.load(open('$2')); bad=[x for x in d if x['findings']]
print('$1', len(d), 'şüpheli', len(bad))
from collections import Counter; print(Counter(f['kind'] for x in bad for f in x['findings']))
"
