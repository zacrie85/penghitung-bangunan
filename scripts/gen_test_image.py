#!/usr/bin/env python3
"""Generate synthetic aerial image (bright + dark roofs) with known ground truth.
Anchors: image px (100,100) <-> (-7.7600, 110.4000)
         image px (1100,800) <-> (-7.7650, 110.4060)
North-up, uniform scale (affine, no rotation)."""
from PIL import Image, ImageDraw
import random

W, H = 1200, 900
img = Image.new('RGB', (W, H), (110, 116, 104))  # ground greenish-gray
d = ImageDraw.Draw(img)
rnd = random.Random(42)

# roads (long -> should be rejected by aspect filter)
for x in (300, 700):
    d.rectangle([x, 0, x + 22, H], fill=(90, 90, 94))
d.rectangle([0, 430, W, 430 + 18], fill=(90, 90, 94))

# texture noise patches (should not form rectangles)
for _ in range(60):
    x, y = rnd.randint(0, W - 40), rnd.randint(0, H - 40)
    r = rnd.randint(12, 34)
    g = rnd.randint(96, 128)
    d.ellipse([x, y, x + r, y + r], fill=(g, g + 6, g - 8))

bright_roofs, dark_roofs = [], []
placed = []

def place(w, h):
    for _try in range(200):
        x = rnd.randint(30, W - w - 30)
        y = rnd.randint(30, H - h - 30)
        if 290 <= x <= 740:  # keep off vertical roads
            continue
        if 415 <= y <= 465:  # keep off horizontal road
            continue
        ok = True
        for (px, py, pw, ph) in placed:
            if x < px + pw + 14 and px < x + w + 14 and y < py + ph + 14 and py < y + h + 14:
                ok = False
                break
        if ok:
            placed.append((x, y, w, h))
            return x, y
    return None

def add_roof(kind):
    w = rnd.randint(26, 52)
    h = rnd.randint(24, 46)
    pos = place(w, h)
    if not pos:
        return
    x, y = pos
    if kind == 'bright':
        shade = rnd.randint(196, 232)
        col = (shade, shade, shade + rnd.randint(-6, 4))
        d.rectangle([x, y, x + w, y + h], fill=col, outline=(70, 70, 74))
        bright_roofs.append((x, y, w, h))
    else:
        shade = rnd.randint(48, 72)
        col = (shade, shade - 4, shade + 2)
        d.rectangle([x, y, x + w, y + h], fill=col, outline=(160, 158, 150))
        dark_roofs.append((x, y, w, h))

for _ in range(55):
    add_roof('bright')
for _ in range(25):
    add_roof('dark')

img.save('/home/z/my-project/scripts/test_aerial.png')
print('bright roofs:', len(bright_roofs))
print('dark roofs:', len(dark_roofs))
print('total:', len(bright_roofs) + len(dark_roofs))
