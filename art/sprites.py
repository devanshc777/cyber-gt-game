"""Cut the character sheet into sprites that share one scale and one ground line, with a paper edge so black clothes
read on the dark scene.

usage: uv run --with pillow --with numpy --with scipy python -I art/sprites.py art/raw/c2-sprites.png public/art
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

PALETTE = np.array([(232, 231, 225), (17, 19, 18), (19, 145, 125), (217, 81, 44)], dtype=np.int32)
NAMES = ['thief-0', 'thief-1', 'thief-2', 'thief-3', 'thief-hide', 'thief-work', 'thief-run', 'thief-fall',
         'guard-0', 'guard-1', 'shutter', 'file']
SIDE, EDGE = 300, 5

sheet, out = Path(sys.argv[1]), Path(sys.argv[2])
rgb = np.asarray(Image.open(sheet).convert('RGB')).astype(np.int32)
idx = ((rgb[:, :, None] - PALETTE) ** 2).sum(-1).argmin(-1)
H, W = idx.shape
lab, _ = ndimage.label(ndimage.binary_dilation(idx != 0, iterations=7))
boxes = {}
for i, s in enumerate(ndimage.find_objects(lab), 1):
    if (lab[s] == i).sum() < 700:
        continue
    cy, cx = (s[0].start + s[0].stop) / 2, (s[1].start + s[1].stop) / 2
    boxes.setdefault((int(cy * 3 / H), int(cx * 4 / W)), []).append(i)
assert len(boxes) == 12, sorted(boxes)
for name, (_, ids) in zip(NAMES, sorted(boxes.items())):
    cell = np.where(np.isin(lab, ids), idx, 0)
    ys, xs = np.where(cell != 0)
    art = np.pad(cell[ys.min():ys.max() + 1, xs.min():xs.max() + 1], EDGE + 2)
    ink = art != 0
    paper, _ = ndimage.label(~ink)
    solid = ink | ((paper != paper[0, 0]) & ~ink)              # paper enclosed by lines belongs to the figure
    edge = ndimage.binary_dilation(solid, iterations=EDGE)
    rgba = np.zeros(art.shape + (4,), np.uint8)
    rgba[..., :3] = PALETTE[art]
    rgba[..., 3] = edge * 255
    h, w = art.shape
    im = Image.fromarray(rgba)
    side = max(SIDE, w, h)
    canvas = Image.new('RGBA', (side, side))
    canvas.paste(im, ((side - w) // 2, side - h))              # feet on the bottom edge
    canvas.resize((160, 160) if side == SIDE else (round(160 * side / SIDE),) * 2, Image.LANCZOS).save(out / f'{name}.png', optimize=True)
    print(name, (w, h), side)
