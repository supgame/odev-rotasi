#!/bin/bash
# tel.sh <sahne> '<eq json>' <out.png> [z=240] : tek kombini 360 px telefon genişliğinde, 2x DPR, gerçek boyutta çeker (vite preview 5209, build: vite build --outDir <scratch>/dist).
cd /home/Edrow/ChatGPT/odev-rotasi
EQ=$(python3 -c "import urllib.parse,sys;print(urllib.parse.quote(sys.argv[1]))" "$2")
node gelistirme/v3_denetim/olc.mjs '{"url":"http://localhost:'"${PORT:-5209}"'/#/denetim?tek='"$1"'&z='"${4:-240}"'&eq='"$EQ"'","w":360,"h":300,"dpr":2,"mobile":true,"flags":[],"steps":[{"until":"!!document.querySelector(\".dn-tek img.av-kid\")"},{"wait":1500},{"shot":"'"$3"'"}]}' >/dev/null
