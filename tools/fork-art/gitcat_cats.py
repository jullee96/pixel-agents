"""Fork art: the office cats, redrawn from the built-in Gitcat pet (same silhouette, same
walk) and recoloured per breed. Replaces the cats.py drawings. Run from the repo root:

    python3 -I tools/fork-art/gitcat_cats.py

Writes, per breed:
  webview-ui/src/characters/art/{body,under,utop}/cat_<breed>.png   128x96 sheets
  webview-ui/src/characters/catExtras/cat_<breed>.png               128x64: row 0 the
      cat-only poses (CAT_EXTRA_FRAMES), row 1 the 32px-wide side walk (3 frames)
and the cats' body entries (fur colourways) in art/wardrobe.json.

Body sheet rows are down / up / right, columns walk1-3, type1-2, read1-2, seated. The
walk columns hold the pet's frames as 1,0,2 so the office's walk cycle (columns 0,1,2,1)
plays the pet's own (0,1,0,2). The side row only backs up the extras' wide side walk.
"""
import colorsys
import json
import os

from PIL import Image

ROOT = os.getcwd()
PET = os.path.join(ROOT, 'webview-ui/public/assets/pets/gitcat/pet.png')
ART = os.path.join(ROOT, 'webview-ui/src/characters/art')
EXTRAS = os.path.join(ROOT, 'webview-ui/src/characters/catExtras')

SHEET = Image.open(PET).convert('RGBA')
# Gitcat's five colours, by role: outline (and eyes), fur, fur shade, inner ear, nose.
O, B, S, L, P = (18, 14, 20), (62, 54, 54), (34, 30, 30), (194, 177, 169), (202, 113, 159)
ROLE = {O: 'O', B: 'b', S: 's', L: 'L', P: 'p'}


def hx(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def pet_frames(view):
    """Walk frames 0-2, then (down/up) sitting frames 3-5, as role grids {(x, y): role}."""
    if view == 'right':
        crops = [(i * 32, 64, 32) for i in range(3)]
    else:
        row = 0 if view == 'down' else 32
        crops = [(i * 16, row, 16) for i in range(6)]
    out = []
    for x0, y0, w in crops:
        im = SHEET.crop((x0, y0, x0 + w, y0 + 32))
        out.append((w, {(x, y): ROLE[im.getpixel((x, y))[:3]]
                        for y in range(32) for x in range(w) if im.getpixel((x, y))[3]}))
    return out


def regions(px, view):
    xs = [x for x, _ in px]
    ys = [y for _, y in px]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    nose = next((xy for xy, r in px.items() if r == 'p'), None)
    reg = {'box': (x0, y0, x1, y1), 'paws': {xy for xy in px if xy[1] >= y1 - 1},
           'face': set(), 'chest': set(), 'belly': set(), 'ears': set(), 'tail': set(),
           'mask': set(), 'saddle': set(), 'eyes': set()}
    # Open eyes (two pixels tall), to colour; a shut one stays a dark line.
    open_eyes = {(x, y) for x, y in eyes(px) if (x, y - 1) in eyes(px) or (x, y + 1) in eyes(px)}
    if view == 'down' and nose:
        nx, ny = nose
        reg['face'] = {(x, y) for (x, y) in px
                       if (abs(x - nx) <= 3 and ny - 2 <= y <= ny - 1) or (abs(x - nx) <= 1 and y == ny)}
        reg['chest'] = {(x, y) for (x, y) in px if abs(x - nx) <= 2 and y >= ny + 1}
        reg['ears'] = {(x, y) for (x, y) in px if ny - 6 <= y <= ny - 4}
        reg['tail'] = {(x, y) for (x, y) in px if y < ny - 6}
        # A bicolour's mask: dark round the eyes, a white inverted V down the middle.
        reg['mask'] = {(x, y) for (x, y) in px
                       if ny - 3 <= y <= ny and abs(x - nx) > (0, 1, 1, 2)[y - ny + 3]}
        reg['eyes'] = {(x, y) for x, y in open_eyes if ny - 2 <= y <= ny - 1}
    elif view == 'up':
        reg['ears'] = {(x, y) for (x, y) in px if y <= y0 + 2}
        reg['mask'] = {(x, y) for (x, y) in px if y <= y0 + 5}  # the back of the head
        reg['saddle'] = {(x, y) for (x, y) in px if y0 + 7 <= y <= y0 + 9 and (x <= x0 + 3 or x >= x1 - 3)}
        # The tail lies down the back: fur between two outline pixels.
        reg['tail'] = {(x, y) for (x, y), r in px.items() if y > y0 + 6 and r in 'bs'
                       and px.get((x - 1, y)) == 'O' and px.get((x + 1, y)) == 'O'}
    elif view == 'right' and nose:
        nx, ny = nose
        reg['chest'] = {(x, y) for (x, y) in px if nx - 6 <= x <= nx - 1 and y >= ny + 2}
        # The underside between the legs: the body's two lowest rows above the legs.
        reg['belly'] = {(x, y) for (x, y) in px if x0 + 4 <= x <= nx - 5 and ny + 3 <= y <= ny + 5}
        reg['tail'] = {(x, y) for (x, y) in px if x <= x0 + 3}
        reg['ears'] = {(x, y) for (x, y) in px if x >= nx - 7 and y <= ny - 4}
        reg['mask'] = {(x, y) for (x, y) in px if nx - 6 <= x <= nx - 2 and ny - 3 <= y <= ny}
        back = min(y for x, y in px if x == (x0 + nx) // 2)
        reg['saddle'] = {(x, y) for (x, y) in px if x0 + 5 <= x <= nx - 8 and y <= back + 3}
        reg['eyes'] = {(x, y) for x, y in open_eyes if x >= nx - 5 and y < ny}
    return reg


def nbrs(x, y):
    return ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1))


def grow(px, cells, w):
    """Fur at `cells` (empty, or on the outer outline), the outline pushed out around it;
    an old edge pixel the new fur encloses turns to shade, a strand in the coat."""
    edge = {xy for xy, r in px.items() if r == 'O' and any(n not in px for n in nbrs(*xy))}
    out = dict(px)
    new = [(x, y) for x, y in cells if ((x, y) not in px or (x, y) in edge) and 1 <= x < w - 1 and 1 <= y < 31]
    for c in new:
        out[c] = 'b'
    for c in new:
        for n in nbrs(*c):
            out.setdefault(n, 'O')
    for xy in edge:
        if out[xy] == 'O' and all(n in out for n in nbrs(*xy)):
            out[xy] = 's'
    return out


def tufts(px, rows, w):
    """The outline at both ends of these rows pushed out a pixel: fur sticking out."""
    cells = []
    for y in rows:
        xs = [x for x, yy in px if yy == y]
        if xs:
            cells += [(min(xs), y), (max(xs), y)]
    return grow(px, cells, w)


def fluff(px, view, w):
    """A long coat, not a fat cat: a plume of a tail and tufts down the cheeks and sides."""
    fur = lambda: [xy for xy, r in px.items() if r in 'bs']  # noqa: E731
    nose = next((xy for xy, r in px.items() if r == 'p'), None)
    if view == 'down' and nose:
        nx, ny = nose
        px = grow(px, [(x + d, y) for x, y in fur() if y < ny - 6 for d in (-1, 1)], w)
        px = tufts(px, range(ny - 1, ny + 4, 2), w)
    elif view == 'up':
        y0, y1 = min(y for _, y in px), max(y for _, y in px)
        px = tufts(px, range(y0 + 5, y1 - 2, 2), w)
    elif view == 'right' and nose:
        x0 = min(x for x, _ in px)
        px = grow(px, [(x + d, y) for x, y in fur() if x <= x0 + 3 for d in (-1, 1)], w)
    return px


def coarse_noise(u, v, seed):
    """Stable 0-1 noise on a coarse body-relative grid (the same patches every frame)."""
    n = (int(u * 4) * 73856093) ^ (int(v * 4) * 19349663) ^ (seed * 83492791)
    return (n & 0xFFFF) / 0xFFFF


def paint(w, px, breed, view):
    if breed.get('long'):
        px = fluff(px, view, w)
    reg = regions(px, view)
    x0, y0, x1, y1 = reg['box']
    im = Image.new('RGBA', (w, 32), (0, 0, 0, 0))
    pal = breed['pal']
    for (x, y), r in px.items():
        role = r
        if r == 'O' and 'e' in pal and (x, y) in reg['eyes']:
            role = 'e'
        if r in 'bs':
            u = (x - x0) / max(1, x1 - x0)
            v = (y - y0) / max(1, y1 - y0)
            for key, cond in breed.get('marks', []):
                if cond((x, y), u, v, reg):
                    role = key + ('s' if r == 's' else '')
                    break
        im.putpixel((x, y), (pal.get(role) or pal[r]) + (255,))
    return im


def solid(base, shade, outline, ear=L):
    return {'O': outline, 'b': base, 's': shade, 'L': ear, 'p': P}


WHITE, WHITE_S = hx('#f4f1ec'), hx('#d2ccc4')
BREEDS = {
    'black': ('Black Cat', {'pal': solid(B, S, O)}),
    'cheese_tabby': ('Cheese Tabby Cat', {
        'pal': {**solid(hx('#f0a04a'), hx('#c8702c'), hx('#5c3016'), hx('#ffd0c4')), 'w': WHITE, 'ws': WHITE_S},
        'marks': [('w', lambda xy, u, v, r: xy in r['chest'] or xy in r['belly'])],
    }),
    'mackerel': ('Mackerel Tabby Cat', {'pal': solid(hx('#9a9284'), hx('#4e4842'), hx('#2a2622'))}),
    'british_blue': ('British Shorthair Cat', {'pal': solid(hx('#8a98ac'), hx('#66748a'), hx('#2e3644'))}),
    'white': ('White Cat', {'pal': solid(hx('#f6f3ee'), hx('#d6d0c8'), hx('#6e6660'), hx('#ffc8c8'))}),
    'tuxedo': ('Tuxedo Cat', {
        'pal': {**solid(B, S, O), 'w': WHITE, 'ws': WHITE_S},
        'marks': [('w', lambda xy, u, v, r: xy in r['chest'] or xy in r['paws'] or xy in r['belly'])],
    }),
    'calico': ('Calico Cat', {
        'pal': {**solid(hx('#f6f3ee'), hx('#d6d0c8'), hx('#3a3230'), hx('#ffc8c8')),
                'o': hx('#ec9a46'), 'os': hx('#c26e2a'), 'k': hx('#3e3634'), 'ks': hx('#26201f')},
        'marks': [('o', lambda xy, u, v, r: xy not in r['chest'] and coarse_noise(u, v, 7) < 0.33),
                  ('k', lambda xy, u, v, r: xy not in r['chest'] and coarse_noise(u, v, 7) > 0.72)],
    }),
    'tortie': ('Tortoiseshell Cat', {
        'pal': {**solid(B, S, O), 'o': hx('#c8783a'), 'os': hx('#9a5422')},
        'marks': [('o', lambda xy, u, v, r: coarse_noise(u * 1.6, v * 1.6, 3) < 0.4)],
    }),
    'ragdoll': ('Ragdoll Cat', {  # a seal bicolour: white, a masked face, dark ears and tail, blue eyes
        'long': True,
        'pal': {**solid(WHITE, WHITE_S, hx('#3e2e26'), hx('#8a6a58')),
                'k': hx('#6b4c3b'), 'ks': hx('#4e3628'), 'e': hx('#5b8fd6')},
        'marks': [('k', lambda xy, u, v, r: any(xy in r[k] for k in ('mask', 'ears', 'tail', 'saddle')))],
    }),
}


# ── Cat-only poses, from the front sitting frames ───────────────

def eyes(px):
    """The eye pixels: outline-coloured pixels inside the face (fur on both sides)."""
    return {(x, y) for (x, y), r in px.items()
            if r == 'O' and px.get((x - 1, y)) in ('b', 's') and px.get((x + 1, y)) in ('b', 's')}


def shut_eyes(px):
    """Eyes closed: keep only each eye's lower pixel."""
    out = dict(px)
    for x, y in eyes(px):
        if (x, y + 1) in eyes(px):
            out[(x, y)] = 'b'
    return out


def below_nose(px, role):
    out = dict(px)
    nx, ny = next(xy for xy, r in px.items() if r == 'p')
    out[(nx, ny + 1)] = role
    return out


def loaf(px):
    """Lying down: the front legs tucked in (the two rows above the bottom outline go), the
    rest lowered onto the floor, its bottom closed with outline."""
    bottom = max(y for _, y in px)
    out = {}
    for (x, y), r in px.items():
        if y < bottom - 2:
            out[(x, y + 2)] = r
    new_bottom = max(y for _, y in out)
    for (x, y) in [xy for xy in out if xy[1] == new_bottom]:
        out[(x, y + 1)] = 'O'
    return out


def main():
    down, up, right = pet_frames('down'), pet_frames('up'), pet_frames('right')
    os.makedirs(EXTRAS, exist_ok=True)
    with open(os.path.join(ART, 'wardrobe.json')) as f:
        wardrobe = json.load(f)
    bodies = [b for b in wardrobe['parts']['body'] if not b['id'].startswith('cat_')]
    values = {k: v for k, v in wardrobe['palettes']['body']['values'].items() if not k.startswith('cat_')}
    blank = Image.new('RGBA', (128, 96), (0, 0, 0, 0))
    variants = {'Light': (0.12, 0.8), 'Deep': (-0.1, 1.15), 'Dark': (-0.25, 0.9)}
    zero = {'h': 0, 's': 0, 'b': 0, 'c': 0}

    for breed, (label, spec) in BREEDS.items():
        pid = f'cat_{breed}'
        d = lambda i, g=None: paint(16, g if g is not None else down[i][1], spec, 'down')  # noqa: E731
        u = lambda i: paint(16, up[i][1], spec, 'up')  # noqa: E731
        body = Image.new('RGBA', (128, 96), (0, 0, 0, 0))
        # walk (pet frames 1,0,2) | type (sit 3,4) | read (sit 3,5) | seated (sit 3)
        order = [1, 0, 2, 3, 4, 3, 5, 3]
        for col, i in enumerate(order):
            body.alpha_composite(d(i), (col * 16, 0))
            body.alpha_composite(u(i), (col * 16, 32))
            body.alpha_composite(d(i), (col * 16, 64))  # side row: front-facing stand-in
        body.save(os.path.join(ART, 'body', f'{pid}.png'))
        blank.save(os.path.join(ART, 'under', f'{pid}.png'))
        blank.save(os.path.join(ART, 'utop', f'{pid}.png'))

        sit3, sit4 = down[3][1], down[4][1]
        poses = [shut_eyes(sit3), shut_eyes(sit4),                         # purr
                 below_nose(shut_eyes(sit3), 'p'), shut_eyes(sit4),        # groom (a lick)
                 loaf(shut_eyes(sit3)), loaf(shut_eyes(sit4)),             # nap
                 below_nose(sit3, 'O')]                                    # meow
        extras = Image.new('RGBA', (128, 64), (0, 0, 0, 0))
        for col, g in enumerate(poses):
            extras.alpha_composite(d(0, g), (col * 16, 0))
        for i in range(3):
            extras.alpha_composite(paint(32, right[i][1], spec, 'right'), (i * 32, 32))
        extras.save(os.path.join(EXTRAS, f'{pid}.png'))

        colors = sorted({px[:3] for px in body.getdata() if px[3] > 0} - {P})
        swaps = {name: {'#%02x%02x%02x' % c: shade(c, *adj) for c in colors} for name, adj in variants.items()}
        bodies.append({'id': pid, 'label': label, 'swaps': swaps})
        values[pid] = [{**zero, 'palette': 'Light'}, dict(zero), {**zero, 'palette': 'Deep'}, {**zero, 'palette': 'Dark'}]

    wardrobe['parts']['body'] = bodies
    wardrobe['palettes']['body']['values'] = values
    with open(os.path.join(ART, 'wardrobe.json'), 'w') as f:
        json.dump(wardrobe, f, ensure_ascii=False, indent=2)
        f.write('\n')


def shade(rgb, light, sat):
    h, lt, s = colorsys.rgb_to_hls(*(c / 255 for c in rgb))
    lt = min(1.0, max(0.0, lt + light))
    s = min(1.0, max(0.0, s * sat))
    return '#%02x%02x%02x' % tuple(round(c * 255) for c in colorsys.hls_to_rgb(h, lt, s))


if __name__ == '__main__':
    main()
