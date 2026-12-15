"""Run in a venv with edge-tts. Only the reviewed narration is sent for synthesis."""
import asyncio, hashlib, json, pathlib, sys
import edge_tts
root = pathlib.Path(__file__).resolve().parents[1]
dest = root / 'public/motion'
dest.mkdir(parents=True,exist_ok=True)
cache = root / 'node_modules/.cache/motion'
cache.mkdir(parents=True,exist_ok=True)
limit = asyncio.Semaphore(3)
async def render(key, text):
    file = dest / (key + '.mp3')
    marker = cache / key
    voice = 'tr-TR-EmelNeural'
    rate = '-9%'
    digest = hashlib.sha256((text+voice+rate).encode()).hexdigest()
    if file.exists() and marker.exists() and marker.read_text()==digest: return
    async with limit:
        tmp = cache / (key+'.mp3')
        for n in range(4):
            try:
                await asyncio.wait_for(edge_tts.Communicate(text,voice,rate=rate).save(str(tmp)),40)
                if tmp.stat().st_size < 1800: raise ValueError('short audio')
                tmp.replace(file)
                marker.write_text(digest)
                print(key,flush=True)
                return
            except Exception as e:
                print(key,type(e),flush=True)
                if n==3: raise
                await asyncio.sleep(3*(n+1))
async def main():
    for name in sys.argv[1:] or ['lessons','questions']:
        doc=json.loads((root / ('src/motion/'+name+'.json')).read_text())
        await asyncio.gather(*(render(f'{k}-{i}',f['say']) for k,group in doc.items() for i,f in enumerate(group)))
asyncio.run(main())
