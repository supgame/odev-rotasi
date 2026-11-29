"""kirp.py <ızgara.jpg> <çıkış öneki> : tabaka.sh ızgarasındaki hücreleri bulur, baş bölgesini (+ etiket) kırpar,
280 px genişlikli hücrelerle 5 sütun × 5 satırlık sayfalara dizer. Hücre sayısını yazar."""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage

src, pre = sys.argv[1], sys.argv[2]
im = Image.open(src).convert('RGB')
a = np.asarray(im)
white = (a > 247).all(2)
lab, n = ndimage.label(white)
boxes = []
for sl in ndimage.find_objects(lab):
    h, w = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
    if w > 300 and h > 300 and 0.6 < h / w < 1.2:
        boxes.append((sl[0].start, sl[1].start, sl[0].stop, sl[1].stop))
boxes.sort(key=lambda b: (b[0] // 50, b[1]))
CW, COLS, ROWS = 280, 5, 5
cells = []
for y0, x0, y1, x1 in boxes:
    w, h = x1 - x0, y1 - y0
    head = im.crop((x0 + int(w * .14), y0 + int(h * .03), x1 - int(w * .14), y0 + int(h * .70)))
    head = head.resize((CW, round(head.height * CW / head.width)), Image.LANCZOS)
    label = im.crop((x0, y1 - int(h * .075), x1, y1))
    label = label.resize((CW, max(1, round(label.height * CW / label.width))), Image.LANCZOS)
    c = Image.new('RGB', (CW, head.height + label.height), 'white')
    c.paste(head, (0, 0)); c.paste(label, (0, head.height))
    cells.append(c)
per = COLS * ROWS
for p in range(0, len(cells), per):
    chunk = cells[p:p + per]
    ch = max(c.height for c in chunk)
    sheet = Image.new('RGB', (COLS * (CW + 4), ((len(chunk) + COLS - 1) // COLS) * (ch + 4)), (40, 40, 60))
    for i, c in enumerate(chunk):
        sheet.paste(c, ((i % COLS) * (CW + 4), (i // COLS) * (ch + 4)))
    sheet.save(f'{pre}_{p // per}.jpg', quality=85)
print(len(cells))
