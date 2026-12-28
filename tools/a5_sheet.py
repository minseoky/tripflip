import json, os, sys
sys.path.insert(0, 'tools/sprites')
from PIL import Image, ImageDraw
import coin_emblems as ce
import coin_preview as cp

spec = json.load(open('data/v2/coin_pool_spec.json'))
ids = [c['id'] for c in spec['coins'] if c['id'] in spec['glyphs']] + list(spec['rewritten'])
names = {c['id']: c['name'] for c in spec['coins']}
body = cp.body_frames()
K = 3
cw = 32 * K * 2 + 14
ch = 32 * K + 16
os.makedirs('out/art', exist_ok=True)
for si in range(0, len(ids), 16):
    chunk = ids[si:si + 16]
    sh = Image.new('RGBA', (4 * cw + 8, 4 * ch + 8), cp.BG)
    d = ImageDraw.Draw(sh)
    for n, cid in enumerate(chunk):
        x, y = 4 + (n % 4) * cw, 4 + (n // 4) * ch
        sh.alpha_composite(cp.scaled(cp.compose(body, 0, cid), K), (x, y))
        sh.alpha_composite(cp.scaled(cp.compose(body, 6, cid), K), (x + 32 * K + 4, y))
        d.text((x, y + 32 * K + 2), cid[:16] + ' ' + names.get(cid, ''), fill=(220, 214, 240))
    path = 'out/art/coins_v2_new_sheet_%d.png' % (si // 16 + 1)
    sh.convert('RGB').save(path)
    print(path, len(chunk))
