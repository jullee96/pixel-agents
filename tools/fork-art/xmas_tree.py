"""Fork art: an ASCII-art Christmas tree (2x3 decor). Each character is a 3x5 hand-made
pixel glyph (a real font blurs at this size) on a 4x6 grid, with a dark 1px outline so it
reads on light floors. Writes only XMAS_TREE/. Run from the repo root:

    python3 -I tools/fork-art/xmas_tree.py [preview.png]
"""
import json
import os
import sys

from PIL import Image

ROOT = os.getcwd()
FURN = os.path.join(ROOT, 'webview-ui/public/assets/furniture')

ART = [
    '   *',
    '  /^\\',
    ' /o*o\\',
    '/^^^^^\\',
    ' /o*o\\',
    '/*^o^*\\',
    '  |||',
    ' [___]',
]

# 3x5 glyphs; a 4th column bleeds into the gap so '_' joins up like a terminal's.
FONT = {
    '*': ['...', '.#.', '###', '.#.', '...'],
    '/': ['..#', '..#', '.#.', '#..', '#..'],
    '\\': ['#..', '#..', '.#.', '..#', '..#'],
    '^': ['.#.', '#.#', '...', '...', '...'],
    'o': ['...', '.#.', '#.#', '.#.', '...'],
    '|': ['.#.', '.#.', '.#.', '.#.', '.#.'],
    '[': ['##', '#.', '#.', '#.', '####'],
    '_': ['', '', '', '', '####'],
    ']': ['.##', '..#', '..#', '..#', '.##'],
}


def hx(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5)) + (255,)


INK = hx('#202124')
GOLD = hx('#fbbc05')
COLORS = {'*': hx('#fde293'), 'o': hx('#ea4335'), '/': hx('#34a853'), '\\': hx('#34a853'),
          '^': hx('#5bb974'), '|': hx('#8d5a2b'), '[': hx('#5f6368'), '_': hx('#5f6368'),
          ']': hx('#5f6368')}


def xmas_tree():
    im = Image.new('RGBA', (32, 48), (0, 0, 0, 0))
    lit = {}
    for row, line in enumerate(ART):
        for col, ch in enumerate(line):
            color = GOLD if row == 0 else COLORS.get(ch)
            for gy, bits in enumerate(FONT.get(ch, ())):
                for gx, b in enumerate(bits):
                    if b == '#':
                        lit[(2 + col * 4 + gx, row * 6 + gy)] = color
    # Outline: every empty pixel touching a glyph pixel (8 ways) goes dark.
    for x, y in list(lit):
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                p = (x + dx, y + dy)
                assert 0 <= p[0] < im.width and 0 <= p[1] < im.height, f'art off the sprite at {p}'
                if p not in lit:
                    im.putpixel(p, INK)
    for p, c in lit.items():
        im.putpixel(p, c)
    return im


tree = xmas_tree()
if len(sys.argv) > 1:
    # Draft: on a light and a dark floor, enlarged 8x.
    canvas = Image.new('RGBA', (80, 56), (232, 234, 237, 255))
    canvas.paste((60, 64, 72, 255), (40, 0, 80, 56))
    canvas.alpha_composite(tree, (4, 4))
    canvas.alpha_composite(tree, (44, 4))
    canvas.resize((canvas.width * 8, canvas.height * 8), Image.NEAREST).save(sys.argv[1])
    print('preview', sys.argv[1])
else:
    d = os.path.join(FURN, 'XMAS_TREE')
    os.makedirs(d, exist_ok=True)
    tree.save(os.path.join(d, 'XMAS_TREE.png'))
    manifest = {'id': 'XMAS_TREE', 'name': 'Christmas Tree', 'category': 'decor', 'type': 'asset',
                'canPlaceOnWalls': False, 'canPlaceOnSurfaces': False, 'backgroundTiles': 2,
                'width': 32, 'height': 48, 'footprintW': 2, 'footprintH': 3}
    with open(os.path.join(d, 'manifest.json'), 'w') as f:
        json.dump(manifest, f, indent=2)
        f.write('\n')
    print('wrote XMAS_TREE')
