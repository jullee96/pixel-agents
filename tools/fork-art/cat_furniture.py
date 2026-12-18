"""Fork art: furniture for the office cats. A cat tower (2x3: two sisal posts, a cubby
at the bottom, a platform and a bed on top; its bottom row is two seats a cat naps on)
a round cat cushion (1x1, drawn in place of a desk chair a cat sits at), and a part's
daily board (2x2 whiteboard on an easel; the office opens its summary from it).

    python3 -I tools/fork-art/cat_furniture.py [preview.png]
"""
import json
import os
import sys

from PIL import Image, ImageDraw

ROOT = os.getcwd()
FURN = os.path.join(ROOT, 'webview-ui/public/assets/furniture')


def hx(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5)) + (255,)


INK = hx('#2b2320')
SISAL, SISAL_D, SISAL_L = hx('#d9b98a'), hx('#b08a5a'), hx('#ecd5ad')
CARPET, CARPET_D, CARPET_L = hx('#7f8fb3'), hx('#5c6a8c'), hx('#a5b3d3')
BED, BED_D, BED_L = hx('#f2a6b3'), hx('#cf7f8f'), hx('#fbd2d9')
HOLE = hx('#3a3346')
CUSH, CUSH_D, CUSH_L = hx('#f4c7a1'), hx('#d79b6f'), hx('#fde3cc')
PAW = hx('#e7a17e')


class S:
    def __init__(self, w, h):
        self.im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
        self.d = ImageDraw.Draw(self.im)

    def r(self, x0, y0, x1, y1, fill, outline=None):
        self.d.rectangle((x0, y0, x1, y1), fill=fill, outline=outline)

    def e(self, x0, y0, x1, y1, fill, outline=None):
        self.d.ellipse((x0, y0, x1, y1), fill=fill, outline=outline)

    def p(self, x, y, c):
        self.d.point((x, y), fill=c)


def post(s, x, y0, y1):
    """A sisal-wrapped post, 4px wide."""
    s.r(x, y0, x + 3, y1, SISAL, INK)
    for y in range(y0 + 2, y1, 3):
        s.d.line((x + 1, y, x + 2, y), fill=SISAL_D)
    s.d.line((x + 1, y0 + 1, x + 1, y1 - 1), fill=SISAL_L)


def platform(s, x0, x1, y):
    """A carpeted platform, 4px thick."""
    s.r(x0, y, x1, y + 3, CARPET, INK)
    s.d.line((x0 + 1, y + 1, x1 - 1, y + 1), fill=CARPET_L)
    s.d.line((x0 + 1, y + 3, x1 - 1, y + 3), fill=CARPET_D)


def cat_tower():
    s = S(32, 48)
    # The cubby at the bottom: a carpeted box with a round door.
    s.r(1, 33, 30, 46, CARPET, INK)
    s.r(2, 34, 29, 35, CARPET_L)
    s.r(2, 45, 29, 45, CARPET_D)
    s.e(9, 37, 20, 47, HOLE)
    s.r(9, 43, 20, 45, HOLE)
    # Two posts up from the cubby.
    post(s, 4, 14, 33)
    post(s, 23, 4, 33)
    # A platform halfway up, the bed on top.
    platform(s, 1, 17, 18)
    s.r(15, 2, 30, 9, BED, INK)
    s.e(16, 0, 29, 6, BED_L, INK)
    s.e(18, 2, 27, 6, BED_D)
    s.r(15, 9, 30, 11, CARPET, INK)
    # A dangling toy.
    s.d.line((8, 22, 8, 27), fill=INK)
    s.e(6, 27, 10, 31, hx('#f6d55c'), INK)
    return s.im


def cat_cushion():
    s = S(16, 16)
    s.e(0, 5, 15, 15, CUSH_D, INK)
    s.e(1, 4, 14, 13, CUSH, INK)
    s.e(3, 5, 12, 10, CUSH_L)
    # A paw print in the middle.
    for x, y in ((6, 7), (8, 6), (10, 7)):
        s.p(x, y, PAW)
    s.r(7, 9, 9, 10, PAW)
    return s.im


def write(id_, name, category, im, fw, fh, bg):
    d = os.path.join(FURN, id_)
    os.makedirs(d, exist_ok=True)
    im.save(os.path.join(d, f'{id_}.png'))
    manifest = {'id': id_, 'name': name, 'category': category, 'type': 'asset',
                'canPlaceOnWalls': False, 'canPlaceOnSurfaces': False, 'backgroundTiles': bg,
                'width': im.width, 'height': im.height, 'footprintW': fw, 'footprintH': fh}
    with open(os.path.join(d, 'manifest.json'), 'w') as f:
        json.dump(manifest, f, indent=2)
        f.write('\n')


def part_board():
    """A whiteboard on an easel (2x2): a header strip, a little bar chart and two notes."""
    s = S(32, 32)
    # Legs and the tray.
    s.d.line((6, 22, 3, 31), fill=INK)
    s.d.line((25, 22, 28, 31), fill=INK)
    s.d.line((16, 22, 16, 30), fill=INK)
    # The board.
    s.r(2, 2, 29, 21, hx('#fbfbf8'), INK)
    s.r(3, 3, 28, 5, hx('#4a90e2'))
    for x in (5, 9, 13):
        s.p(x, 4, hx('#ffffff'))
    # Bars of the day.
    for i, (h, c) in enumerate(((7, '#f2994a'), (11, '#4a90e2'), (5, '#27ae60'), (9, '#9b51e0'))):
        s.r(5 + i * 4, 19 - h, 7 + i * 4, 19, hx(c))
    s.d.line((4, 19, 20, 19), fill=hx('#9aa0a6'))
    # Sticky notes.
    s.r(22, 8, 27, 12, hx('#fde293'))
    s.r(22, 14, 27, 18, hx('#f4a7b0'))
    s.r(2, 22, 29, 23, hx('#c7cbd1'), INK)
    return s.im


tower, cushion, board = cat_tower(), cat_cushion(), part_board()
if len(sys.argv) > 1:
    # Draft: both pieces, enlarged, with a cat from the office on each.
    cat = Image.open(os.path.join(ROOT, 'webview-ui/src/characters/art/body/cat_cheese_tabby.png')).convert('RGBA')
    sit = cat.crop((7 * 16, 0, 8 * 16, 32))
    canvas = Image.new('RGBA', (96, 56), (232, 234, 237, 255))
    canvas.alpha_composite(tower, (4, 4))
    canvas.alpha_composite(sit, (18, -10))      # napping in the top bed
    canvas.alpha_composite(tower, (40, 4))
    canvas.alpha_composite(cushion, (76, 36))
    canvas.alpha_composite(sit, (76, 22))       # on the cushion
    canvas.alpha_composite(cushion, (76, 8))
    canvas.resize((canvas.width * 6, canvas.height * 6), Image.NEAREST).save(sys.argv[1])
    print('preview', sys.argv[1])
else:
    write('CAT_TOWER', 'Cat Tower', 'chairs', tower, 2, 3, 2)
    write('CAT_CUSHION', 'Cat Cushion', 'chairs', cushion, 1, 1, 0)
    write('PART_BOARD', 'Part Board', 'decor', board, 2, 2, 1)
    print('wrote CAT_TOWER, CAT_CUSHION, PART_BOARD')
