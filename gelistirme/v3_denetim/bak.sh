#!/bin/bash
# Önce: npx vite build && npx vite preview --port 5207 --strictPort  (8765/5193/5194/5196/5198 başka işlerin)
# look.sh <hash-query> <out.jpg> : denetimsiz bakış
cd /home/Edrow/ChatGPT/odev-rotasi
node gelistirme/v3_denetim/olc.mjs '{"url":"http://localhost:5207/#/denetim?'"$1"'","w":'"${W:-1300}"',"h":900,"flags":[],"steps":[{"until":"!!document.querySelector(\".dn-grid\")"},{"wait":1500},{"full":5000,"jpeg":72,"shot":"'"$2"'"}]}' >/dev/null
python3 -c "
from PIL import Image; im=Image.open('$2'); w,h=im.size; print(w,h)
for i in range(0,h,1300): im.crop((0,i,w,min(h,i+1300))).save('$2'.replace('.jpg','_%d.jpg'%(i//1300)))
"
