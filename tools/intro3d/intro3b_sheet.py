"""INTRO3B 검토 시트: 프레임 목록을 격자로(라벨 = 프레임·샷), 선택 확대(크롭 상자 = rig_check 손 상자 또는 고정).

usage:
  python3 tools/intro3d/intro3b_sheet.py grid  --frames DIR --list 0,60,120 [--cols 4] [--w 480] --out FILE [--timeline T]
  python3 tools/intro3d/intro3b_sheet.py hands --frames DIR --range 330-509 --rig out/intro3/b/guard/rig_check.json --out PREFIX
        [--per 30 --cols 6 --cell 300] — 매 프레임 손 확대(손 상자 + 여백, 정사각), 시트 한 장에 per 장
목록 문법: "0-179:5" 간격, 쉼표 결합.
"""
import argparse, json, os, sys
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))


def font(sz):
    for p in ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf']:
        if os.path.exists(p):
            return ImageFont.truetype(p, sz)
    return ImageFont.load_default()


def parse(spec):
    out = []
    for part in spec.split(','):
        step = 1
        if ':' in part:
            part, s = part.split(':'); step = int(s)
        if '-' in part:
            a, b = part.split('-'); out += list(range(int(a), int(b) + 1, step))
        elif part:
            out.append(int(part))
    return out


def shots(tlp):
    if not tlp or not os.path.exists(tlp):
        return []
    return json.load(open(tlp)).get('shots', [])


def shot_of(sh, n):
    for s in sh:
        if s['start'] <= n <= s['end']:
            return s['id']
    return ''


def tag(img, text, f):
    d = ImageDraw.Draw(img)
    w = d.textlength(text, font=f)
    d.rectangle([0, 0, w + 8, f.size + 6], fill=(0, 0, 0))
    d.text((4, 2), text, fill=(255, 235, 120), font=f)


def cmd_grid(a):
    fr = parse(a.list)
    sh = shots(a.timeline)
    ims = []
    for n in fr:
        p = os.path.join(a.frames, f'f_{n:04d}.png')
        if not os.path.exists(p):
            continue
        im = Image.open(p).convert('RGB')
        h = round(a.w * im.height / im.width)
        im = im.resize((a.w, h), Image.NEAREST)
        tag(im, f'{n} {shot_of(sh, n)}', font(14))
        ims.append(im)
    if not ims:
        sys.exit('no frames')
    cols = a.cols
    rows = (len(ims) + cols - 1) // cols
    W, H = ims[0].width, ims[0].height
    sheet = Image.new('RGB', (cols * W + (cols - 1) * 4, rows * H + (rows - 1) * 4), (40, 40, 40))
    for i, im in enumerate(ims):
        sheet.paste(im, ((i % cols) * (W + 4), (i // cols) * (H + 4)))
    os.makedirs(os.path.dirname(a.out) or '.', exist_ok=True)
    sheet.save(a.out)
    print(a.out, sheet.size)


def cmd_hands(a):
    rig = json.load(open(a.rig))
    rows = {r['f']: r for r in rig['frames']}
    fr = parse(a.range)
    f = font(13)
    cells = []
    for n in fr:
        p = os.path.join(a.frames, f'f_{n:04d}.png')
        if not os.path.exists(p):
            continue
        im = Image.open(p).convert('RGB')
        sx = im.width / rig.get('w', 1920)
        boxes = []
        r = rows.get(n, {}).get('hands', {})
        for hid in (a.hand.split(',') if a.hand else ['R', 'L']):
            h = r.get(hid)
            if h and h.get('box'):
                boxes.append(h['box'])
        if boxes:
            x0 = min(b[0] for b in boxes); y0 = min(b[1] for b in boxes); x1 = max(b[2] for b in boxes); y1 = max(b[3] for b in boxes)
            x0, y0, x1, y1 = [v * sx for v in (x0, y0, x1, y1)]
            cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
            s = max(x1 - x0, y1 - y0) * 1.35 + 40 * sx
            s = min(max(s, 200 * sx), im.height)
        else:
            cx, cy, s = im.width / 2, im.height / 2, im.height
        bx0 = int(max(0, min(im.width - s, cx - s / 2))); by0 = int(max(0, min(im.height - s, cy - s / 2)))
        crop = im.crop((bx0, by0, bx0 + int(s), by0 + int(s))).resize((a.cell, a.cell), Image.NEAREST)
        tag(crop, str(n) + ('' if boxes else ' (no hand)'), f)
        cells.append(crop)
    per, cols = a.per, a.cols
    outs = []
    for k in range(0, len(cells), per):
        chunk = cells[k:k + per]
        rws = (len(chunk) + cols - 1) // cols
        sheet = Image.new('RGB', (cols * a.cell + (cols - 1) * 3, rws * a.cell + (rws - 1) * 3), (40, 40, 40))
        for i, c in enumerate(chunk):
            sheet.paste(c, ((i % cols) * (a.cell + 3), (i // cols) * (a.cell + 3)))
        o = f'{a.out}_{fr[0] + 0 if False else (k // per):02d}.png'
        sheet.save(o)
        outs.append(o)
    print('\n'.join(outs))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('cmd')
    ap.add_argument('--frames', required=True)
    ap.add_argument('--list')
    ap.add_argument('--range')
    ap.add_argument('--cols', type=int, default=4)
    ap.add_argument('--w', type=int, default=480)
    ap.add_argument('--out', required=True)
    ap.add_argument('--timeline', default=os.path.join(ROOT, 'out/intro3/b/timeline_resolved.json'))
    ap.add_argument('--rig', default=os.path.join(ROOT, 'out/intro3/b/guard/rig_check.json'))
    ap.add_argument('--hand', default='')
    ap.add_argument('--per', type=int, default=30)
    ap.add_argument('--cell', type=int, default=300)
    a = ap.parse_args()
    {'grid': cmd_grid, 'hands': cmd_hands}[a.cmd](a)


if __name__ == '__main__':
    main()
