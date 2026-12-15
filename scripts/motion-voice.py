"""Synthesize reviewed narration only. Requires edge-tts and FFmpeg."""
import asyncio
import hashlib
import json
import pathlib
import re
import subprocess
import sys

import edge_tts

root = pathlib.Path(__file__).resolve().parents[1]
dest = root / 'public/motion'
dest.mkdir(parents=True, exist_ok=True)
cache = root / 'node_modules/.cache/motion'
cache.mkdir(parents=True, exist_ok=True)
limit = asyncio.Semaphore(3)
VOICE = 'tr-TR-AhmetNeural'
RATE = '-3%'
PITCH = '+4Hz'
SAMPLE_RATE = 24000


def natural_pauses(source, output):
    """Shorten long TTS silences without changing the speed of spoken words."""
    decoded = subprocess.run(
        ['ffmpeg', '-hide_banner', '-nostats', '-i', str(source), '-ac', '1',
         '-ar', str(SAMPLE_RATE), '-af', 'silencedetect=n=-48dB:d=0.25', '-f', 's16le', '-'],
        check=True, capture_output=True)
    pcm = decoded.stdout
    spans = [float(n) for n in re.findall(r'silence_(?:start|end): ([\d.]+)', decoded.stderr.decode())]
    out = bytearray()
    offset = 0
    duration = len(pcm) / (2 * SAMPLE_RATE)
    for start, end in zip(spans[::2], spans[1::2]):
        # Keep the attack, breath and final consonant, trim only the silent middle.
        before, after = (.26, .16)
        if start < .03:
            before, after = (0, .08)
        elif end >= duration - .05:
            before, after = (.28, 0)
        if end - start > before + after:
            out.extend(pcm[offset:round((start + before) * SAMPLE_RATE) * 2])
            offset = round((end - after) * SAMPLE_RATE) * 2
    out.extend(pcm[offset:])
    if len(out) < SAMPLE_RATE // 2:
        raise ValueError('missing speech')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ac', '1', '-ar',
                    str(SAMPLE_RATE), '-i', '-', '-codec:a', 'libmp3lame', '-b:a', '80k',
                    str(output)], input=out, check=True)


async def render(key, text):
    file = dest / (key + '.mp3')
    marker = cache / key
    digest = hashlib.sha256((text + VOICE + RATE + PITCH + 'pace1').encode()).hexdigest()
    if file.exists() and marker.exists() and marker.read_text() == digest:
        return
    async with limit:
        raw = cache / (key + '.raw.mp3')
        tmp = cache / (key + '.mp3')
        for n in range(4):
            try:
                clip = edge_tts.Communicate(text, VOICE, rate=RATE, pitch=PITCH)
                await asyncio.wait_for(clip.save(str(raw)), 40)
                await asyncio.to_thread(natural_pauses, raw, tmp)
                tmp.replace(file)
                marker.write_text(digest)
                print(key, flush=True)
                return
            except Exception as e:
                print(key, type(e), flush=True)
                if n == 3:
                    raise
                await asyncio.sleep(3 * (n + 1))
            finally:
                raw.unlink(missing_ok=True)


async def main():
    for name in sys.argv[1:] or ['lessons', 'questions']:
        doc = json.loads((root / ('src/motion/' + name + '.json')).read_text())
        await asyncio.gather(*(render(f'{k}-{i}', f['say']) for k, group in doc.items()
                               for i, f in enumerate(group)))


if __name__ == '__main__':
    asyncio.run(main())
