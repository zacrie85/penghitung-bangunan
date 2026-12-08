#!/usr/bin/env python3
"""Gabungkan frame video menjadi 3 lembar kontak (2 kolom x 3 baris) berlabel."""
import os, glob
from PIL import Image

FR = sorted(glob.glob('/home/z/my-project/scripts/frames/f_*.jpg'))
OUT = '/home/z/my-project/scripts/frames'
COLS, ROWS = 2, 3
PER = COLS * ROWS
sheets = [FR[i:i+PER] for i in range(0, len(FR), PER)]
for si, batch in enumerate(sheets, 1):
    ims = [Image.open(p) for p in batch]
    w = min(im.width for im in ims); h = min(im.height for im in ims)
    ims = [im.crop((0, 0, w, h)) for im in ims]
    sheet = Image.new('RGB', (COLS*w + 12*(COLS+1), ROWS*h + 12*(ROWS+1)), 'white')
    for k, im in enumerate(ims):
        r, c = divmod(k, COLS)
        sheet.paste(im, (12 + c*(w+12), 12 + r*(h+12)))
    path = f'{OUT}/sheet_{si}.jpg'
    sheet.save(path, quality=72)
    print(path, sheet.size, os.path.getsize(path)//1024, 'KB', [os.path.basename(p) for p in batch])
