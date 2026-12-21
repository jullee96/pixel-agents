"""Fork art: a spinning pixel Christmas tree (3x4 decor, 24-frame loop).

A cone of points spins in place: tiered branches lit from the upper left, a gold garland and a
red ribbon spiralling up, baubles, blinking lights, a star on top and three gifts on the floor.
Each frame projects the points with a little perspective into a 48x64 z-buffer, one point per
pixel, front wins. The office plays furniture animations at 0.2 s a frame, so a turn is 4.8 s.
Writes only XMAS_TREE/. Run from the repo root:

    python3 -I tools/fork-art/xmas_tree.py
"""
import json
import math
import os

from PIL import Image

ROOT = os.getcwd()
OUT = os.path.join(ROOT, 'webview-ui/public/assets/furniture/XMAS_TREE')
FW, FH, N, TIERS = 3, 4, 24, 8
W, H = FW * 16, FH * 16

STAR_R = W * 0.1
YTOP = STAR_R * 1.6  # cone tip
GIFT_H = H // 10
YB = H - GIFT_H + 1  # cone base (h = 0)
HG = YB - YTOP  # cone height
BR = W / 2 - 2.5  # base radius
CX, CY = W / 2, YB - HG * 0.47  # perspective centre
DIST = BR * 6.35  # camera distance
U = BR / 378  # the design was drawn with a 378-unit base radius
LN = math.sqrt(0.25 + 0.2025 + 0.5476)
LX, LZ, LYC = -0.5 / LN / 1.06, 0.74 / LN / 1.06, 0.35 * 0.45 / LN / 1.06  # light, upper left


def rng(seed):
    a = seed

    def nxt():
        nonlocal a
        a = (a + 0x6D2B79F5) & 0xFFFFFFFF
        t = ((a ^ (a >> 15)) * (a | 1)) & 0xFFFFFFFF
        t ^= (t + (((t ^ (t >> 7)) * (t | 61)) & 0xFFFFFFFF)) & 0xFFFFFFFF
        return ((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296

    return nxt


def rmax(h):
    """Branch-tip radius at height h (0 base, 1 tip): tiers that flare out at the bottom."""
    if h >= 1:
        return 0.0
    tt = (1 - h) * TIERS
    f = tt - math.floor(tt)
    return BR * (1 - h) ** 0.9 * (0.5 + 0.5 * f ** 0.75) + 4 * U


r = rng(1225)


def gs():
    return (r() + r() + r() - 1.5) / 1.5


# Points: (radius, angle, height, shade, colour, depth into the branch)
pts = []
GREENS = [(28, 118, 50), (36, 140, 60), (24, 104, 46), (48, 158, 72)]
wsum = sum((k + 1) ** 1.5 for k in range(TIERS))
for k in range(TIERS):
    n, nb = round(9000 * (k + 1) ** 1.5 / wsum), 7 + 3 * k
    hT, hB, off = 1 - k / TIERS - 0.006, 1 - (k + 1) / TIERS + 0.004, r() * 6.283
    for i in range(n):
        s = r() ** 0.6
        h = hT - (hT - hB) * (0.25 * s + 0.75 * s * s) + gs() * 0.004
        ang = off + (i % nb) / nb * 6.283 + (r() - 0.5) * (6.283 / nb) * 0.95 * s ** 0.7
        rm = rmax(h)
        rad = max(0.0, s * rm + gs() * 5 * U)
        m = (0.42 + 0.58 * min(1.0, rad / rm)) * (0.9 + 0.2 * r()) + 0.08 * s
        c = (74, 172, 92) if s > 0.86 and r() < 0.5 else GREENS[int(r() * 4)]
        pts.append((rad, ang, h, m, c, s))
for i in range(2000):  # dark inner needles fill the gaps
    h = r() ** 1.3 * 0.98
    pts.append((rmax(h) * math.sqrt(r()) * 0.8, r() * 6.283, h, 0.45, (20, 92, 40), 0.3))
for i in range(200):  # trunk, peeking between the gifts
    pts.append((r() * 48 * U, r() * 6.283, -0.06 * r(), 0.7, (112, 72, 40), 0))
tips = [i for i, p in enumerate(pts) if p[5] > 0.9 and p[0] > 0.75 * rmax(p[2])]


def helix(ph, turns=3.5):
    return [(0.03 + i / 419 * 0.9, i / 419 * turns * 6.283 + ph) for i in range(420)]


garland, ribbon = helix(0.4), helix(0.4 + math.pi)
PAINT = [(225, 35, 50), (255, 196, 61), (70, 130, 255), (230, 236, 250), (255, 105, 180), (160, 92, 235)]
balls = []
for n, a0 in ((14, 0.3), (10, 1.7)):
    for j in range(n):
        h = 0.07 + 0.8 * (j + 0.2 + 0.6 * r()) / n
        balls.append((h, rmax(h) + 3 * U, a0 + j * 2.39996 + r() * 0.3, PAINT[j % 6]))
LIGHTS = [(255, 236, 170), (255, 236, 170), (255, 96, 96), (130, 220, 255), (150, 255, 150), (255, 214, 80)]
lights = []
for i in range(36):
    h = 0.05 + 0.86 * r()
    # Blink rate is a whole number of cycles per turn, so the loop is seamless.
    lights.append((h, rmax(h) + 2 * U, r() * 6.283, LIGHTS[i % 6], 2 + int(r() * 4), r() * 6.283))

# Star polygon and gifts don't turn.
STAR = []
for k in range(10):
    rr, an = STAR_R * (0.42 if k % 2 else 1.0), -math.pi / 2 + k * math.pi / 5
    STAR.append((CX + rr * math.cos(an), STAR_R + 0.5 + rr * math.sin(an)))
GW = [round(W * 0.2), round(W * 0.26), round(W * 0.2)]
GH = [GIFT_H - 1, GIFT_H + 1, GIFT_H - 1]
GX = [round(CX - GW[1] / 2 - GW[0] + 1), round(CX - GW[1] / 2), round(CX + GW[1] / 2 - 1)]
GC = [((225, 35, 50), (255, 214, 80)), ((70, 130, 255), (238, 243, 255)), ((255, 196, 61), (225, 35, 50))]


def hsh(a, b):
    s = math.sin(a * 12.9898 + b * 78.233) * 43758.5453
    return s - math.floor(s)


def inside_star(x, y):
    c = False
    for i in range(10):
        (xi, yi), (xj, yj) = STAR[i], STAR[i - 1]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            c = not c
    return c


def frame(f):
    th = 2 * math.pi * f / N
    zb = [[-1e9] * W for _ in range(H)]
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0))

    def emit(x, y, z, sh, c):
        ix, iy = math.floor(x), math.floor(y)
        if 0 <= ix < W and 0 <= iy < H and z > zb[iy][ix]:
            zb[iy][ix] = z
            k = 0.4 + 0.8 * sh
            im.putpixel((ix, iy), tuple(min(255, int(v * k)) for v in c) + (255,))

    def p3(rad, ang, h):
        a = ang + th
        nx, nz = math.cos(a), math.sin(a)
        z = rad * nz
        pf = DIST / (DIST - z)
        return CX + rad * nx * pf, CY + (YB - h * HG - CY) * pf, z, max(0.0, nx * LX + nz * LZ + LYC)

    for rad, ang, h, m, c, _ in pts:
        x, y, z, d = p3(rad, ang, h)
        emit(x, y, z, (0.16 + 0.84 * d) * m, c)
    for line, c1, c2 in ((garland, (255, 196, 61), (255, 232, 150)), (ribbon, (225, 35, 50), (255, 92, 104))):
        for j, (h, a) in enumerate(line):
            x, y, z, d = p3(rmax(h) + 5 * U, a, h)
            emit(x, y, z + 3 * U, 0.6 + 0.5 * d, c1 if j % 3 else c2)
    for h, rad, a, c in balls:  # 2x2, with a highlight when facing the light
        x, y, z, d = p3(rad, a, h)
        sh = 0.55 + 0.6 * d
        for ox, oy in ((0, 0), (1, 0), (0, 1), (1, 1)):
            hi = (ox, oy) == (0, 0) and d > 0.5
            emit(x + ox, y + oy, z + 2, sh * (0.8 if oy else 1), (255, 255, 255) if hi else c)
    for h, rad, a, c, k, p in lights:
        x, y, z, d = p3(rad, a, h)
        on = math.sin(th * k + p) > -0.15
        emit(x, y, z + 2.5, 1.05 if on else 0.35, c if on else tuple(int(v * 0.35) for v in c))
    for i in tips:  # a few branch tips sparkle each frame
        if hsh(i, f) <= 0.012:
            x, y, z, d = p3(*pts[i][:3])
            if z > 0:
                emit(x, y, z + 10 * U, 1.2, (255, 255, 255))
    for yy in range(H):
        for xx in range(W):
            if inside_star(xx + 0.5, yy + 0.5):
                q = math.hypot(xx + 0.5 - CX, yy + 0.5 - STAR_R - 0.5) / STAR_R
                emit(xx, yy, 1e6, 1.05 - 0.25 * q, (255, 246, 196) if q < 0.35 else (255, 208, 64))
    for i in range(3):
        x0, y0, mid = GX[i], H - GH[i], GX[i] + GW[i] // 2
        for yy in range(y0, H):
            for xx in range(x0, x0 + GW[i]):
                band = xx in (mid, mid - 1) if GW[i] > 9 else xx == mid
                band = band or yy == y0 + GH[i] // 3
                shade = 1.05 if yy == y0 else 0.62 if xx >= x0 + GW[i] * 0.74 else 0.85
                emit(xx, yy, 5e5 + i, shade, GC[i][1] if band else GC[i][0])
    return im


os.makedirs(OUT, exist_ok=True)
for name in os.listdir(OUT):
    if name.endswith('.png'):
        os.remove(os.path.join(OUT, name))
members = []
for f in range(N):
    fid = 'XMAS_TREE' if f == 0 else f'XMAS_TREE_{f + 1}'  # frame 0 keeps the placed id
    frame(f).save(os.path.join(OUT, f'{fid}.png'))
    members.append({'type': 'asset', 'id': fid, 'file': f'{fid}.png', 'width': W, 'height': H,
                    'footprintW': FW, 'footprintH': FH, 'frame': f})
manifest = {'id': 'XMAS_TREE', 'name': 'Christmas Tree', 'category': 'decor', 'type': 'group',
            'groupType': 'animation', 'canPlaceOnWalls': False, 'canPlaceOnSurfaces': False,
            'backgroundTiles': 2, 'members': members}
with open(os.path.join(OUT, 'manifest.json'), 'w') as fh:
    json.dump(manifest, fh, indent=2)
    fh.write('\n')
print(f'wrote XMAS_TREE: {N} frames, {W}x{H}')
