"""Fork art: year-end decor drawn in the office's style (flat fills, light top-left, 1px dark outline).

    WREATH         wall  1x2  holly wreath with a red bow
    XMAS_LIGHTS    wall  1x2  a strand of bulbs; segments join up side by side; 8-frame colour chase
    BUNTING_2027   wall  2x2  four pennants spelling 2027
    SNOWMAN        decor 1x2  hat, scarf, carrot nose
    GIFT_PILE      decor 1x1  three wrapped boxes
    POINSETTIA     decor 1x1  potted, also fits on a desk

Writes only those folders. Run from the repo root (optional arg: a preview sheet path):

    python3 -I tools/fork-art/xmas_decor.py [preview.png]
"""
import json
import math
import os
import sys

from PIL import Image

FURN = os.path.join(os.getcwd(), 'webview-ui/public/assets/furniture')


def hx(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


class Canvas:
    def __init__(self, w, h):
        self.w, self.h, self.px = w, h, {}

    def dot(self, x, y, c):
        x, y = int(math.floor(x)), int(math.floor(y))
        if 0 <= x < self.w and 0 <= y < self.h:
            self.px[(x, y)] = c

    def rect(self, x0, y0, x1, y1, c):  # inclusive
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                self.dot(x, y, c)

    def ell(self, cx, cy, rx, ry, c, inner=0.0):
        for y in range(int(cy - ry) - 1, int(cy + ry) + 2):
            for x in range(int(cx - rx) - 1, int(cx + rx) + 2):
                d = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2
                if inner ** 2 <= d <= 1:
                    self.dot(x, y, c)

    def poly(self, pts, c):
        ys = [p[1] for p in pts]
        xs = [p[0] for p in pts]
        for y in range(int(min(ys)), int(max(ys)) + 1):
            for x in range(int(min(xs)), int(max(xs)) + 1):
                inside, j = False, len(pts) - 1
                for i in range(len(pts)):
                    (xi, yi), (xj, yj) = pts[i], pts[j]
                    if (yi > y + 0.5) != (yj > y + 0.5) and x + 0.5 < (xj - xi) * (y + 0.5 - yi) / (yj - yi) + xi:
                        inside = not inside
                    j = i
                if inside:
                    self.dot(x, y, c)

    def image(self, outline=None):
        im = Image.new('RGBA', (self.w, self.h), (0, 0, 0, 0))
        if outline:
            for (x, y) in list(self.px):
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    p = (x + dx, y + dy)
                    if p not in self.px and 0 <= p[0] < self.w and 0 <= p[1] < self.h:
                        im.putpixel(p, outline + (255,))
        for p, c in self.px.items():
            im.putpixel(p, c + (255,))
        return im


RED, RED_D, RED_L = hx('#d63b3b'), hx('#a52a2f'), hx('#f0645f')
GOLD, GOLD_D, GOLD_L = hx('#f2b632'), hx('#c58a1c'), hx('#ffe08a')
GREEN, GREEN_D, GREEN_L = hx('#3f8f4a'), hx('#2b6636'), hx('#63b36a')
BLUE, BLUE_L = hx('#4f7fe0'), hx('#8fb2ff')
WHITE, SNOW_S = hx('#f7f9fc'), hx('#c9d6ea')
INK = hx('#3a2e2e')


def wreath():
    c = Canvas(16, 32)
    c.ell(8, 18, 6.6, 6.6, GREEN_D, inner=0.42)
    c.ell(7.6, 17.6, 6.0, 6.0, GREEN, inner=0.5)
    for a in range(0, 360, 45):  # lighter needles catching the light, upper left
        x, y = 8 + 5.2 * math.cos(math.radians(a)), 18 + 5.2 * math.sin(math.radians(a))
        c.dot(x, y, GREEN_L if 135 <= a <= 270 else GREEN)
    for x, y in ((4, 15), (11, 14), (12, 20), (5, 21)):
        c.dot(x, y, RED)
    c.poly([(8, 23.5), (4, 21.5), (4, 25.5)], RED)  # bow loops
    c.poly([(8, 23.5), (12, 21.5), (12, 25.5)], RED_D)
    c.rect(7, 22, 8, 24, RED_L)
    c.dot(6, 25, RED)
    c.dot(5, 26, RED)
    c.dot(9, 25, RED_D)
    c.dot(10, 26, RED_D)
    return c.image(INK)


BULB_CYCLE = [RED, GOLD, GREEN_L, BLUE]


def lights(f):
    c = Canvas(16, 32)
    sag = lambda x: 9 + 2.6 * math.sin(math.pi * (x + 0.5) / 16)
    for x in range(16):
        c.dot(x, sag(x), hx('#2f4a34'))
    for i, bx in enumerate((2, 7, 12)):
        y = int(sag(bx)) + 1
        col = BULB_CYCLE[(i + f // 2) % 4]
        c.rect(bx, y, bx + 1, y, hx('#59606b'))  # socket
        c.rect(bx, y + 1, bx + 1, y + 2, col)
        c.dot(bx, y + 1, tuple(min(255, v + 90) for v in col))  # glint
    return c.image()  # thin strand: no outline


DIGITS = {'2': ['111', '001', '111', '100', '111'], '0': ['111', '101', '101', '101', '111'],
          '7': ['111', '001', '010', '010', '010']}


def bunting():
    c = Canvas(32, 32)
    sag = lambda x: 9 + 2 * math.sin(math.pi * (x + 0.5) / 32)
    for x in range(32):
        c.dot(x, sag(x), hx('#8a6a4a'))
    for i, (ch, col) in enumerate(zip('2027', (RED, GREEN, GOLD, BLUE))):
        x0 = 2 + i * 7
        top = int(sag(x0 + 3)) + 1
        c.poly([(x0, top), (x0 + 7, top), (x0 + 3.5, top + 11)], col)
        for gy, row in enumerate(DIGITS[ch]):
            for gx, b in enumerate(row):
                if b == '1':
                    c.dot(x0 + 2 + gx, top + 1 + gy, WHITE)
    return c.image(INK)


def snowman():
    c = Canvas(16, 32)
    c.ell(8, 25, 6.2, 5.6, SNOW_S)
    c.ell(7.6, 24.6, 5.6, 5.0, WHITE)
    c.ell(8, 16, 4.6, 4.2, SNOW_S)
    c.ell(7.7, 15.7, 4.1, 3.7, WHITE)
    c.ell(8, 9.5, 3.4, 3.2, SNOW_S)
    c.ell(7.8, 9.3, 3.0, 2.8, WHITE)
    c.rect(5, 2, 10, 5, hx('#2b2b33'))  # hat
    c.rect(4, 6, 11, 6, hx('#2b2b33'))
    c.rect(5, 5, 10, 5, RED)
    c.dot(6, 9, INK)
    c.dot(9, 9, INK)
    c.rect(8, 10, 10, 10, hx('#f08a24'))  # carrot
    c.rect(4, 12, 11, 13, RED)  # scarf
    c.rect(9, 14, 10, 17, RED_D)
    for y in (15, 18, 23):
        c.dot(8, y, INK)
    c.dot(3, 15, hx('#7a5230'))  # twig arms
    c.dot(2, 14, hx('#7a5230'))
    c.dot(12, 15, hx('#7a5230'))
    c.dot(13, 14, hx('#7a5230'))
    return c.image(hx('#5d6b85'))


def gift_pile():
    c = Canvas(16, 16)
    c.rect(1, 8, 9, 14, RED)  # big box
    c.rect(1, 8, 9, 8, RED_L)
    c.rect(5, 8, 5, 14, GOLD)
    c.rect(1, 11, 9, 11, GOLD)
    c.rect(10, 10, 14, 14, BLUE)  # right box
    c.rect(10, 10, 14, 10, BLUE_L)
    c.rect(12, 10, 12, 14, WHITE)
    c.rect(3, 3, 8, 7, GREEN)  # small box on top
    c.rect(3, 3, 8, 3, GREEN_L)
    c.rect(5, 3, 6, 7, RED)
    c.dot(4, 2, RED)
    c.dot(7, 2, RED)
    return c.image(INK)


def poinsettia():
    c = Canvas(16, 16)
    c.poly([(4, 11), (12, 11), (11, 15), (5, 15)], hx('#b8693d'))  # pot
    c.rect(4, 11, 12, 11, hx('#d4844f'))
    c.rect(5, 12, 11, 12, GOLD)
    for a in range(0, 360, 60):  # green leaves behind
        x, y = 8 + 5 * math.cos(math.radians(a + 30)), 6.5 + 3.6 * math.sin(math.radians(a + 30))
        c.ell(x, y, 1.6, 1.2, GREEN_D)
    for a in range(0, 360, 72):  # red bracts
        x, y = 8 + 3.4 * math.cos(math.radians(a - 90)), 6.5 + 3 * math.sin(math.radians(a - 90))
        c.ell(x, y, 2.0, 1.6, RED if 90 < a < 300 else RED_L)
    c.rect(7, 6, 8, 7, GOLD_L)
    return c.image(INK)


def asset(fid, w, h, fw, fh, **extra):
    return {'type': 'asset', 'id': fid, 'file': f'{fid}.png', 'width': w, 'height': h,
            'footprintW': fw, 'footprintH': fh, **extra}


ITEMS = [  # id, name, category, wall, surface, background rows, images, footprint
    ('WREATH', 'Wreath', 'wall', True, False, 0, [wreath()], (1, 2)),
    ('XMAS_LIGHTS', 'String Lights', 'wall', True, False, 0, [lights(f) for f in range(8)], (1, 2)),
    ('BUNTING_2027', 'Bunting 2027', 'wall', True, False, 0, [bunting()], (2, 2)),
    ('SNOWMAN', 'Snowman', 'decor', False, False, 1, [snowman()], (1, 2)),
    ('GIFT_PILE', 'Gift Pile', 'decor', False, False, 0, [gift_pile()], (1, 1)),
    ('POINSETTIA', 'Poinsettia', 'decor', False, True, 0, [poinsettia()], (1, 1)),
]

if len(sys.argv) > 1:
    tiles = [im for it in ITEMS for im in it[6][:1]] + ITEMS[1][6][1:]
    sheet = Image.new('RGBA', (sum(t.width + 4 for t in tiles), 32), (232, 234, 237, 255))
    x = 0
    for t in tiles:
        sheet.alpha_composite(t, (x, 32 - t.height))
        x += t.width + 4
    sheet.resize((sheet.width * 8, sheet.height * 8), Image.NEAREST).save(sys.argv[1])
    print('preview', sys.argv[1])
    sys.exit()

for fid, name, cat, wall, surf, bg, ims, (fw, fh) in ITEMS:
    d = os.path.join(FURN, fid)
    os.makedirs(d, exist_ok=True)
    w, h = ims[0].size
    base = {'id': fid, 'name': name, 'category': cat}
    flags = {'canPlaceOnWalls': wall, 'canPlaceOnSurfaces': surf, 'backgroundTiles': bg}
    if len(ims) == 1:
        ims[0].save(os.path.join(d, f'{fid}.png'))
        manifest = {**base, 'type': 'asset', **flags, 'width': w, 'height': h, 'footprintW': fw, 'footprintH': fh}
    else:
        members = []
        for f, im in enumerate(ims):
            mid = fid if f == 0 else f'{fid}_{f + 1}'  # frame 0 keeps the placed id
            im.save(os.path.join(d, f'{mid}.png'))
            members.append(asset(mid, w, h, fw, fh, frame=f))
        manifest = {**base, 'type': 'group', 'groupType': 'animation', **flags, 'members': members}
    with open(os.path.join(d, 'manifest.json'), 'w') as fh_:
        json.dump(manifest, fh_, indent=2)
        fh_.write('\n')
    print('wrote', fid)
