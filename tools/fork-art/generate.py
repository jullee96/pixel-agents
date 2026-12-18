"""Fork art: the Google-style office furniture. Run from the repo root (the cats are
gitcat_cats.py's, the cat furniture cat_furniture.py's):

    python3 -I tools/fork-art/generate.py

Writes:
  webview-ui/public/assets/furniture/<ID>/       new furniture (PNG + manifest.json)
"""
import json
import os

from PIL import Image, ImageDraw

ROOT = os.getcwd()
FURN = os.path.join(ROOT, 'webview-ui/public/assets/furniture')


def hx(s):
    s = s.lstrip('#')
    return tuple(int(s[i:i + 2], 16) for i in (0, 2, 4)) + (255,)


BLUE, RED, YELLOW, GREEN = hx('#4285f4'), hx('#ea4335'), hx('#fbbc05'), hx('#34a853')
BLUE_D, RED_D, YELLOW_D, GREEN_D = hx('#1a5fd0'), hx('#b9281d'), hx('#d69a00'), hx('#1e7e3a')
BLUE_L, RED_L, YELLOW_L, GREEN_L = hx('#a8c7fa'), hx('#f6aea9'), hx('#fde293'), hx('#a8dab5')
INK, G7, G5, G4, G3, G2, G1, WHT = (hx(c) for c in
                                     ('#202124', '#3c4043', '#5f6368', '#9aa0a6', '#bdc1c6', '#dadce0', '#f1f3f4', '#ffffff'))
SILVER, SILVER_L, SILVER_D = hx('#cfd3d8'), hx('#e9ebee'), hx('#9ea3aa')
SCREEN_OFF, SCREEN, SCREEN_L = hx('#2b2f36'), hx('#1b2a4a'), hx('#8ab4f8')
WOOD, WOOD_D = hx('#e3c79b'), hx('#c9a774')


class S:
    def __init__(self, w, h):
        self.im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
        self.d = ImageDraw.Draw(self.im)

    def r(self, x0, y0, x1, y1, fill, outline=None):
        self.d.rectangle((x0, y0, x1, y1), fill=fill, outline=outline)

    def p(self, x, y, c):
        if 0 <= x < self.im.width and 0 <= y < self.im.height:
            self.im.putpixel((x, y), c)

    def h(self, x0, x1, y, c):
        self.d.line((x0, y, x1, y), fill=c)

    def v(self, x, y0, y1, c):
        self.d.line((x, y0, x, y1), fill=c)


# ── Furniture sprites ───────────────────────────────────────

def desk_front():
    s = S(48, 32)
    s.r(0, 11, 47, 24, WHT, G4)
    s.h(1, 46, 12, G1)
    s.r(0, 25, 47, 26, G2, G4)
    for x in (3, 43):
        s.r(x, 27, x + 1, 31, G5)
    return s.im


def desk_side():
    s = S(16, 64)
    s.r(1, 11, 12, 58, WHT, G4)
    s.v(2, 12, 57, G1)
    s.r(13, 11, 14, 58, G2, G4)
    for y in (13, 54):
        s.r(13, y, 15, y + 1, G5)
    return s.im


def screen_content(s, x0, y0, x1, y1, frame):
    """A lit screen: a window, a text column and a moving highlight line (frame 0-2)."""
    s.r(x0, y0, x1, y1, SCREEN)
    s.r(x0 + 1, y0 + 1, x0 + (x1 - x0) // 2, y0 + (y1 - y0) // 2, SCREEN_L)
    for i, c in enumerate((hx('#c2e7ff'), hx('#81c995'), hx('#fde293'))):
        y = y0 + 1 + i * 2
        if y < y1:
            s.h(x0 + (x1 - x0) // 2 + 2, x1 - 1, y, c)
    ly = y0 + 1 + (frame * 2) % max(1, (y1 - y0 - 1))
    s.h(x0 + 1, x0 + (x1 - x0) // 2, min(ly + (y1 - y0) // 2, y1 - 1), hx('#ffffff'))


def aio_front(chin, back, frame=None):
    s = S(16, 32)
    s.r(0, 1, 15, 14, WHT, G4)
    if frame is None:
        s.r(1, 2, 14, 10, SCREEN_OFF)
    else:
        screen_content(s, 1, 2, 14, 10, frame)
    s.r(0, 11, 15, 14, chin, G4)
    s.r(6, 15, 9, 20, chin)
    s.v(9, 15, 20, back)
    s.r(4, 21, 11, 22, chin, G5)
    return s.im


def aio_back(chin, back):
    s = S(16, 32)
    s.r(0, 1, 15, 14, chin, back)
    s.h(1, 14, 2, WHT)
    s.d.ellipse((5, 5, 10, 10), fill=back)
    s.r(6, 11, 9, 20, chin)
    s.v(9, 11, 20, back)
    s.r(4, 21, 11, 22, chin, back)
    return s.im


def aio_side(chin, back):
    s = S(16, 32)
    s.r(7, 1, 8, 14, chin, back)
    s.r(6, 15, 7, 20, chin)
    s.r(4, 21, 11, 22, chin, back)
    return s.im


def laptop_front(frame=None):
    s = S(16, 32)
    s.r(2, 12, 13, 19, G7, INK)
    if frame is None:
        s.r(3, 13, 12, 18, SCREEN_OFF)
    else:
        screen_content(s, 3, 13, 12, 18, frame)
    s.r(0, 20, 15, 22, SILVER, SILVER_D)
    s.h(1, 14, 20, SILVER_L)
    s.r(6, 21, 9, 21, SILVER_D)
    return s.im


def laptop_back():
    s = S(16, 32)
    s.r(2, 12, 13, 19, SILVER, SILVER_D)
    s.h(3, 12, 13, SILVER_L)
    s.r(0, 20, 15, 22, SILVER_D, G5)
    return s.im


def laptop_side():
    s = S(16, 32)
    s.d.line((5, 12, 7, 20), fill=SILVER_D, width=2)
    s.r(4, 20, 12, 22, SILVER, SILVER_D)
    return s.im


def studio_front(frame=None):
    s = S(16, 32)
    s.r(0, 2, 15, 13, SILVER, SILVER_D)
    if frame is None:
        s.r(1, 3, 14, 12, SCREEN_OFF)
    else:
        screen_content(s, 1, 3, 14, 12, frame)
    s.r(7, 14, 8, 18, SILVER_D)
    s.r(4, 19, 11, 19, SILVER, SILVER_D)
    s.r(10, 18, 15, 22, SILVER, SILVER_D)
    s.h(11, 14, 19, SILVER_L)
    s.p(12, 21, INK)
    s.p(14, 21, INK)
    return s.im


def studio_back():
    s = S(16, 32)
    s.r(0, 2, 15, 13, SILVER, SILVER_D)
    s.h(1, 14, 3, SILVER_L)
    s.r(7, 14, 8, 18, SILVER_D)
    s.r(4, 19, 11, 19, SILVER, SILVER_D)
    s.r(0, 18, 5, 22, SILVER, SILVER_D)
    return s.im


def studio_side():
    s = S(16, 32)
    s.r(7, 2, 8, 13, SILVER, SILVER_D)
    s.r(7, 14, 8, 18, SILVER_D)
    s.r(4, 19, 11, 19, SILVER, SILVER_D)
    s.r(9, 18, 14, 22, SILVER, SILVER_D)
    return s.im


def mesh(s, x0, y0, x1, y1):
    s.r(x0, y0, x1, y1, G7, INK)
    for y in range(y0 + 1, y1, 2):
        for x in range(x0 + 1 + (y // 2) % 2, x1, 2):
            s.p(x, y, G5)


def chair_front(accent):  # faces down: the backrest behind the seat
    s = S(16, 16)
    mesh(s, 3, 0, 12, 6)
    s.r(2, 7, 13, 9, G7, INK)
    s.h(3, 12, 7, accent)
    s.r(7, 10, 8, 12, G5)
    s.h(3, 12, 13, G5)
    for x in (3, 7, 12):
        s.p(x, 14, INK)
    return s.im


def chair_back(accent):  # faces up: the backrest towards us
    s = S(16, 16)
    mesh(s, 3, 1, 12, 9)
    s.h(4, 11, 9, accent)
    s.r(2, 10, 13, 11, G7, INK)
    s.r(7, 12, 8, 13, G5)
    s.h(3, 12, 14, G5)
    return s.im


def chair_side(accent):
    s = S(16, 16)
    mesh(s, 3, 0, 5, 9)
    s.r(3, 8, 12, 10, G7, INK)
    s.h(4, 11, 8, accent)
    s.r(7, 11, 8, 13, G5)
    s.h(4, 11, 14, G5)
    return s.im


def sofa_front():
    s = S(32, 16)
    s.r(0, 0, 31, 7, GREEN, GREEN_D)
    s.h(1, 30, 1, hx('#5bbf73'))
    s.r(0, 7, 31, 12, hx('#2e9a4b'), GREEN_D)
    s.v(15, 8, 11, GREEN_D)
    s.r(0, 3, 3, 13, GREEN_D)
    s.r(28, 3, 31, 13, GREEN_D)
    s.r(2, 14, 3, 15, G5)
    s.r(28, 14, 29, 15, G5)
    return s.im


def sofa_back():
    s = S(32, 16)
    s.r(0, 2, 31, 13, GREEN, GREEN_D)
    s.h(1, 30, 3, hx('#5bbf73'))
    s.r(2, 14, 3, 15, G5)
    s.r(28, 14, 29, 15, G5)
    return s.im


def sofa_side():
    s = S(16, 32)
    s.r(2, 0, 7, 31, GREEN, GREEN_D)
    s.r(7, 4, 13, 27, hx('#2e9a4b'), GREEN_D)
    s.r(2, 0, 13, 3, GREEN_D)
    s.r(2, 28, 13, 31, GREEN_D)
    return s.im


def beanbag(c, dark, light):
    s = S(16, 16)
    s.d.ellipse((0, 4, 15, 15), fill=c, outline=dark)
    s.d.ellipse((3, 2, 12, 10), fill=c, outline=dark)
    s.d.ellipse((4, 4, 8, 7), fill=light)
    return s.im


def monstera():
    s = S(16, 32)
    leaves = [(2, 6, 9, 13), (7, 4, 15, 11), (0, 12, 7, 19), (8, 11, 15, 18), (4, 9, 11, 17)]
    shades = [hx('#1e8e3e'), hx('#34a853'), hx('#188038'), hx('#2b9a4a'), hx('#5bb974')]
    for (x0, y0, x1, y1), c in zip(leaves, shades):
        s.d.ellipse((x0, y0, x1, y1), fill=c, outline=hx('#0d652d'))
    for x, y in ((5, 9), (11, 7), (3, 15), (12, 14), (8, 12)):
        s.p(x, y, hx('#0d652d'))
    s.v(8, 17, 22, hx('#0d652d'))
    s.r(3, 22, 12, 31, WHT, G3)
    s.h(3, 12, 23, G1)
    return s.im


def counter():
    s = S(48, 32)
    s.r(0, 14, 47, 17, WHT, G4)
    s.r(0, 18, 47, 31, WOOD, WOOD_D)
    for x in (16, 32):
        s.v(x, 19, 30, WOOD_D)
    s.p(14, 24, G5)
    s.p(30, 24, G5)
    s.r(4, 3, 15, 14, G7, INK)
    s.r(6, 5, 13, 7, SILVER)
    s.r(8, 9, 10, 13, INK)
    s.p(12, 10, RED)
    s.r(9, 12, 10, 13, WHT)
    s.d.ellipse((28, 9, 40, 15), fill=WHT, outline=G4)
    for x, c in ((30, RED), (33, YELLOW), (36, GREEN), (34, hx('#fb8c00'))):
        s.d.ellipse((x, 7, x + 3, 11), fill=c)
    return s.im


def note_board():
    s = S(32, 32)
    s.r(0, 6, 31, 22, WHT, G4)
    for (x, y), c in zip(((3, 9), (9, 8), (15, 10), (21, 9), (5, 15), (12, 15), (19, 16)),
                         (YELLOW_L, BLUE_L, GREEN_L, RED_L, YELLOW_L, GREEN_L, BLUE_L)):
        s.r(x, y, x + 4, y + 4, c)
    s.h(25, 29, 11, BLUE)
    s.h(25, 28, 14, RED)
    s.h(25, 29, 17, GREEN)
    s.r(2, 23, 29, 23, G3)
    return s.im


def glass_window():
    s = S(32, 32)
    s.r(0, 3, 31, 28, WHT, G3)
    for x0 in (2, 17):
        s.r(x0, 5, x0 + 12, 26, hx('#d2e3fc'))
        for i in range(8):
            s.p(x0 + 2 + i, 7 + i, hx('#eef4ff'))
            s.p(x0 + 3 + i, 7 + i, hx('#eef4ff'))
        s.r(x0, 20, x0 + 12, 26, hx('#bcd3f5'))
        for bx, bh in ((1, 4), (4, 6), (8, 3), (10, 5)):
            s.r(x0 + bx, 26 - bh, x0 + bx + 2, 26, hx('#9bb6e0'))
    return s.im


def elevator():
    """A lift set in the wall (building layout): steel doors, the floor display above."""
    s = S(32, 32)
    s.r(1, 2, 30, 31, SILVER_D)                      # the frame
    s.r(9, 3, 22, 6, INK)                            # floor display
    s.h(12, 15, 4, hx('#fbbc05'))
    s.p(18, 4, hx('#fbbc05'))
    s.h(17, 19, 5, hx('#fbbc05'))
    s.r(3, 8, 28, 31, SILVER, SILVER_D)              # the doors
    s.v(15, 8, 31, G5)                               # where they meet
    s.v(16, 8, 31, SILVER_L)
    for x in (5, 19):
        s.v(x, 10, 29, SILVER_L)
    s.r(27, 16, 29, 20, G7)                          # call buttons
    s.p(28, 17, hx('#fbbc05'))
    s.p(28, 19, G3)
    return s.im


def color_stripe(offset):
    s = S(16, 32)
    colors = (BLUE, RED, YELLOW, GREEN)
    for i in range(2):
        s.r(i * 8, 25, i * 8 + 7, 27, colors[(offset * 2 + i) % 4])
    return s.im


def wall_clock():
    s = S(16, 32)
    s.d.ellipse((2, 9, 13, 20), fill=WHT, outline=G5)
    s.v(7, 11, 15, INK)
    s.h(7, 10, 15, RED)
    return s.im


def floor_lamp():
    s = S(16, 32)
    s.d.polygon(((5, 2), (10, 2), (12, 8), (3, 8)), fill=YELLOW_L, outline=YELLOW_D)
    s.v(8, 9, 30, G5)
    s.h(5, 11, 31, G5)
    return s.im


def round_table():
    s = S(16, 16)
    s.d.ellipse((0, 3, 15, 10), fill=WHT, outline=G4)
    s.r(7, 10, 8, 14, G5)
    s.h(5, 10, 15, G5)
    return s.im


# ── Manifests ───────────────────────────────────────────────

def save(folder, files):
    os.makedirs(folder, exist_ok=True)
    for name, im in files.items():
        im.save(os.path.join(folder, f'{name}.png'))


def asset(id_, name, category, im, *, walls=False, surfaces=False, bg=0):
    folder = os.path.join(FURN, id_)
    save(folder, {id_: im})
    write_manifest(folder, {
        'id': id_, 'name': name, 'category': category, 'type': 'asset',
        'canPlaceOnWalls': walls, 'canPlaceOnSurfaces': surfaces, 'backgroundTiles': bg,
        'width': im.width, 'height': im.height,
        'footprintW': im.width // 16, 'footprintH': im.height // 16,
    })


def member(id_, im, **extra):
    return {'type': 'asset', 'id': id_, 'file': f'{id_}.png', 'width': im.width, 'height': im.height,
            'footprintW': im.width // 16, 'footprintH': im.height // 16, **extra}


def write_manifest(folder, manifest):
    with open(os.path.join(folder, 'manifest.json'), 'w') as f:
        json.dump(manifest, f, indent=2)
        f.write('\n')


def rotation_group(id_, name, category, scheme, members, files, *, surfaces=False, bg=0):
    folder = os.path.join(FURN, id_)
    save(folder, files)
    write_manifest(folder, {
        'id': id_, 'name': name, 'category': category, 'type': 'group', 'groupType': 'rotation',
        'rotationScheme': scheme, 'canPlaceOnWalls': False, 'canPlaceOnSurfaces': surfaces,
        'backgroundTiles': bg, 'members': members,
    })


def computer(id_, name, front, back, side):
    """An electronics rotation group like PC: a front with on (3 animated frames) / off states."""
    files = {f'{id_}_FRONT_ON_{i + 1}': front(i) for i in range(3)}
    files[f'{id_}_FRONT_OFF'] = front(None)
    files[f'{id_}_BACK'] = back()
    files[f'{id_}_SIDE'] = side()
    members = [
        {'type': 'group', 'groupType': 'state', 'orientation': 'front', 'members': [
            {'type': 'group', 'groupType': 'animation', 'state': 'on', 'members': [
                member(f'{id_}_FRONT_ON_{i + 1}', files[f'{id_}_FRONT_ON_{i + 1}'], frame=i) for i in range(3)]},
            member(f'{id_}_FRONT_OFF', files[f'{id_}_FRONT_OFF'], state='off'),
        ]},
        member(f'{id_}_BACK', files[f'{id_}_BACK'], orientation='back'),
        member(f'{id_}_SIDE', files[f'{id_}_SIDE'], orientation='side', mirrorSide=True),
    ]
    rotation_group(id_, name, 'electronics', '3-way-mirror', members, files, surfaces=True, bg=1)


def three_way(id_, name, category, front, back, side, bg=0):
    files = {f'{id_}_FRONT': front, f'{id_}_BACK': back, f'{id_}_SIDE': side}
    members = [member(f'{id_}_FRONT', front, orientation='front'),
               member(f'{id_}_BACK', back, orientation='back'),
               member(f'{id_}_SIDE', side, orientation='side', mirrorSide=True)]
    rotation_group(id_, name, category, '3-way-mirror', members, files, bg=bg)


rotation_group('GDESK', 'White Desk', 'desks', '2-way',
               [member('GDESK_FRONT', desk_front(), orientation='front'),
                member('GDESK_SIDE', desk_side(), orientation='side')],
               {'GDESK_FRONT': desk_front(), 'GDESK_SIDE': desk_side()}, bg=1)
for key, label, chin, back in (('AIO_BLUE', 'All-in-one (Blue)', BLUE, BLUE_D),
                               ('AIO_GREEN', 'All-in-one (Green)', GREEN, GREEN_D),
                               ('AIO_YELLOW', 'All-in-one (Yellow)', YELLOW, YELLOW_D),
                               ('AIO_RED', 'All-in-one (Red)', RED, RED_D)):
    computer(key, label, lambda f, c=chin, b=back: aio_front(c, b, f),
             lambda c=chin, b=back: aio_back(c, b), lambda c=chin, b=back: aio_side(c, b))
computer('LAPTOP', 'Laptop', laptop_front, laptop_back, laptop_side)
computer('STUDIO_PC', 'Compact Desktop', studio_front, studio_back, studio_side)
three_way('MESH_CHAIR', 'Mesh Chair', 'chairs', chair_front(BLUE), chair_back(BLUE), chair_side(BLUE))
three_way('GREEN_SOFA', 'Green Sofa', 'chairs', sofa_front(), sofa_back(), sofa_side())
asset('BEANBAG_RED', 'Beanbag (Red)', 'decor', beanbag(RED, RED_D, RED_L))
asset('BEANBAG_YELLOW', 'Beanbag (Yellow)', 'decor', beanbag(YELLOW, YELLOW_D, YELLOW_L))
asset('BEANBAG_BLUE', 'Beanbag (Blue)', 'decor', beanbag(BLUE, BLUE_D, BLUE_L))
asset('MONSTERA', 'Monstera', 'decor', monstera(), bg=1)
asset('FLOOR_LAMP', 'Floor Lamp', 'decor', floor_lamp(), bg=1)
asset('ROUND_TABLE', 'Round Table', 'desks', round_table())
asset('KITCHEN_COUNTER', 'Kitchen Counter', 'misc', counter(), bg=1)
asset('NOTE_BOARD', 'Note Board', 'wall', note_board(), walls=True)
asset('GLASS_WINDOW', 'Window', 'wall', glass_window(), walls=True)
asset('WALL_CLOCK', 'Wall Clock', 'wall', wall_clock(), walls=True)
asset('ELEVATOR', 'Elevator', 'wall', elevator(), walls=True)
for i in range(2):
    asset(f'COLOR_STRIPE_{i + 1}', f'Color Stripe {i + 1}', 'wall', color_stripe(i), walls=True)
print('ok:', len(os.listdir(FURN)), 'furniture folders')
