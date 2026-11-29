#!/bin/bash
# tabaka.sh '<hash sorgusu>' <out.jpg> : denetim ızgarasını z=240 (profil boyu), 2x DPR çeker, 1300 px yükseklikli dilimlere böler.
# Önce: vite build --outDir <dist> && vite preview --outDir <dist> --port 5209 --bypass-lock
cd /home/Edrow/ChatGPT/odev-rotasi
node gelistirme/v3_denetim/olc.mjs '{"url":"http://localhost:'"${PORT:-5209}"'/#/denetim?'"$1"'&z=240","w":'"${W:-1300}"',"h":900,"fulldpr":2,"flags":[],"steps":[{"until":"!!document.querySelector(\".dn-grid\")"},{"js":"(async()=>{for(let y=0;y<document.body.scrollHeight;y+=600){scrollTo(0,y);await new Promise(r=>setTimeout(r,250))}scrollTo(0,0);return 1})()"},{"wait":2500},{"full":4000,"jpeg":80,"shot":"'"$2"'"}]}' >/dev/null
python3 - "$2" <<'P'
import sys
from PIL import Image
p=sys.argv[1]; im=Image.open(p); w,h=im.size; print(w,h)
for i in range(0,h,2000): im.crop((0,i,w,min(h,i+2000))).save(p.replace('.jpg','_%d.jpg'%(i//2000)),quality=80)
P
