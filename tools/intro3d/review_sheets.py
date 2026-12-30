"""INTRO1 육안 검토용 이미지 생성(호스트 python3 + PIL).

usage:
  python3 tools/intro3d/review_sheets.py sheets  --frames out/intro1/frames --out out/intro1/review/r1
      → overview_*.png(매 5프레임, 6×4) + trans_*.png(샷 경계 ±12 매 프레임 / S3 매 2프레임 / S4 매 프레임, 3×3)
  python3 tools/intro3d/review_sheets.py crop    --frames DIR --out FILE --frame N --box x,y,w,h --scale 3
  python3 tools/intro3d/review_sheets.py triplet --frames DIR --out FILE --frame N [--box x,y,w,h --scale 2]
  python3 tools/intro3d/review_sheets.py strip   --frames DIR --out FILE --list 100,101,102,... [--box ...] (가로 나열)
칸마다 프레임 번호·샷 id 를 적고, 개요 시트에는 21:9 안전영역 선(세로 128/951)을 옅게 긋는다.
"""
import argparse, json, os, sys
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
_tl_arg = sys.argv[sys.argv.index('--timeline') + 1] if '--timeline' in sys.argv else os.path.join(ROOT, 'assets/intro3d/timeline.json')
TL = json.load(open(_tl_arg))


def shot_of(n):
    for s in TL['shots']:
        if s['start'] <= n <= s['end']:
            return s['id']
    return '?'


def font(sz):
    for p in ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf']:
        if os.path.exists(p):
            return ImageFont.truetype(p, sz)
    return ImageFont.load_default()


def load(d, n, prefix='f_'):
    fp = os.path.join(d, f'{prefix}{n:04d}.png')
    return Image.open(fp).convert('RGB') if os.path.exists(fp) else None


def label(img, text, fsz):
    dr = ImageDraw.Draw(img)
    f = font(fsz)
    tw = dr.textlength(text, font=f)
    dr.rectangle([0, 0, tw + 10, fsz + 8], fill=(0, 0, 0))
    dr.text((5, 3), text, fill=(255, 255, 0), font=f)


def grid(d, frames, cols, rows, cw, ch, out, safe=False, title=''):
    W, H = cols * cw + (cols + 1) * 4, rows * ch + (rows + 1) * 4 + 30
    sheet = Image.new('RGB', (W, H), (40, 40, 40))
    dr = ImageDraw.Draw(sheet)
    dr.text((6, 6), title, fill=(230, 230, 230), font=font(18))
    for i, n in enumerate(frames):
        im = load(d, n)
        if im is None:
            continue
        im = im.resize((cw, ch), Image.LANCZOS)
        if safe:
            di = ImageDraw.Draw(im)
            y0, y1 = round(128 / 1080 * ch), round(951 / 1080 * ch)
            for y in (y0, y1):
                di.line([(0, y), (cw, y)], fill=(255, 80, 80), width=1)
        label(im, f'{n} {shot_of(n)}', max(12, ch // 14))
        c, r = i % cols, i // cols
        sheet.paste(im, (4 + c * (cw + 4), 34 + r * (ch + 4)))
    sheet.save(out)
    return out


def cmd_sheets(a):
    os.makedirs(a.out, exist_ok=True)
    made = []
    every5 = list(range(0, 450, 5))
    for k in range(0, len(every5), 24):
        chunk = every5[k:k + 24]
        made.append(grid(a.frames, chunk, 6, 4, 320, 180, os.path.join(a.out, f'overview_{k // 24 + 1}.png'), safe=True,
                         title=f'overview {chunk[0]}-{chunk[-1]} (every 5; red = 21:9 safe)'))
    sets = []
    for s in TL['shots'][1:]:
        b = s['start']
        sets.append((f'cut{b}', list(range(b - 12, b + 13))))
    # INTRO2: lofi 램프(녹기 시작 ±) 매 프레임
    lr = next((c for c in TL.get('intendedChanges', []) if c['name'] == 'lofi_ramp'), None)
    if lr:
        sets.append(('lofi', list(range(lr['frames'][0] - 4, lr['frames'][1] + 5))))
    s3 = next(s for s in TL['shots'] if s['id'].startswith('S3'))
    sets.append(('s3', list(range(s3['start'], s3['end'] + 1, 2))))
    s4 = next(s for s in TL['shots'] if s['id'].startswith('S4'))
    sets.append(('s4', list(range(s4['start'], s4['end'] + 1))))
    for name, fr in sets:
        for k in range(0, len(fr), 9):
            chunk = fr[k:k + 9]
            made.append(grid(a.frames, chunk, 3, 3, 640, 360, os.path.join(a.out, f'trans_{name}_{k // 9 + 1:02d}.png'),
                             title=f'{name} {chunk[0]}-{chunk[-1]}'))
    print('\n'.join(made))


def box_of(a, im):
    if not a.box:
        return im
    x, y, w, h = map(int, a.box.split(','))
    return im.crop((x, y, x + w, y + h))


def cmd_crop(a):
    im = box_of(a, load(a.frames, a.frame))
    im = im.resize((im.width * a.scale, im.height * a.scale), Image.NEAREST)
    label(im, f'{a.frame} {shot_of(a.frame)} x{a.scale}', 20)
    im.save(a.out); print(a.out)


def cmd_strip(a, frames):
    ims = []
    for n in frames:
        im = load(a.frames, n)
        if im is None:
            continue
        im = box_of(a, im)
        if a.scale != 1:
            im = im.resize((int(im.width * a.scale), int(im.height * a.scale)), Image.NEAREST if a.scale > 1 else Image.LANCZOS)
        label(im, f'{n}', 20)
        ims.append(im)
    W = sum(i.width for i in ims) + 4 * (len(ims) + 1)
    H = max(i.height for i in ims) + 8
    sheet = Image.new('RGB', (W, H), (40, 40, 40))
    x = 4
    for i in ims:
        sheet.paste(i, (x, 4)); x += i.width + 4
    sheet.save(a.out); print(a.out)


def cmd_handsheet(a):
    """INTRO2 손·젓가락 매 프레임 확대 시트(3×4, 프레임 번호). 12프레임 묶음마다 상자(rig_check.json 의 손/손가락/컵라면 상자)를
    합집합으로 고정해 같은 창에서 움직임을 본다. 배율 2–4(창이 크면 900 px 폭에 맞춰 낮추고 제목에 적는다)."""
    rig = json.load(open(a.rig))
    byf = {r['f']: r for r in rig['frames']}
    lo, hi = map(int, a.range.split('-'))
    frames = []
    for f in range(lo, hi + 1):
        r = byf.get(f)
        if not r:
            continue
        if a.kind == 'ramen':
            b = r.get('ramen_box')
        else:
            h = r['hands'].get(a.hand)
            b = h and (h['fingers_box'] if a.kind == 'fingers' else h['box'])
        if b:
            frames.append((f, b))
    os.makedirs(a.out, exist_ok=True)
    made = []
    for k in range(0, len(frames), 12):
        chunk = frames[k:k + 12]
        x0 = min(b[0] for _, b in chunk); y0 = min(b[1] for _, b in chunk)
        x1 = max(b[2] for _, b in chunk); y1 = max(b[3] for _, b in chunk)
        mx, my = (x1 - x0) * 0.12 + 8, (y1 - y0) * 0.12 + 8
        x0, y0, x1, y1 = int(max(x0 - mx, 0)), int(max(y0 - my, 0)), int(min(x1 + mx, 1920)), int(min(y1 + my, 1080))
        w, h = max(x1 - x0, 16), max(y1 - y0, 16)
        sc = max(2.0, min(4.0, 560 / w))
        if w * sc > 900:
            sc = 900 / w
        cw, ch = int(w * sc), int(h * sc)
        W, H = 3 * cw + 16, 4 * ch + 20 + 34
        sheet = Image.new('RGB', (W, H), (40, 40, 40))
        dr = ImageDraw.Draw(sheet)
        dr.text((6, 6), f'{a.name} {a.hand if a.kind != "ramen" else ""} {chunk[0][0]}-{chunk[-1][0]} box {x0},{y0},{w}x{h} x{sc:.2f} (nearest)', fill=(230, 230, 230), font=font(18))
        for i, (f, _) in enumerate(chunk):
            im = load(a.frames, f)
            if im is None:
                continue
            c = im.crop((x0, y0, x0 + w, y0 + h)).resize((cw, ch), Image.NEAREST)
            label(c, f'{f}', 20)
            sheet.paste(c, (4 + (i % 3) * (cw + 4), 34 + (i // 3) * (ch + 4)))
        p = os.path.join(a.out, f'{a.name}_{chunk[0][0]:04d}.png')
        sheet.save(p); made.append(p)
    print('\n'.join(made))


def cmd_lookcmp(a):
    """INTRO2 룩 비교: --dir 안 v<값>_f_NNNN.png 를 행 = 프레임, 열 = lofi 값으로. --box 로 일부만(최근접 확대)."""
    vals = a.values.split(',')
    fr = [int(x) for x in a.list.split(',')]
    cells = []
    for f in fr:
        row = []
        for v in vals:
            im = Image.open(os.path.join(a.frames, f'v{v}_f_{f:04d}.png')).convert('RGB')
            im = box_of(a, im)
            sc = a.scale
            im = im.resize((int(im.width * sc), int(im.height * sc)), Image.NEAREST if sc >= 1 else Image.LANCZOS)
            label(im, f'f{f} lofi {v}', 22)
            row.append(im)
        cells.append(row)
    cw, ch = cells[0][0].size
    W, H = len(vals) * (cw + 4) + 4, len(fr) * (ch + 4) + 38
    sheet = Image.new('RGB', (W, H), (40, 40, 40))
    ImageDraw.Draw(sheet).text((6, 8), a.title or 'lofi look compare', fill=(230, 230, 230), font=font(20))
    for r, row in enumerate(cells):
        for c, im in enumerate(row):
            sheet.paste(im, (4 + c * (cw + 4), 34 + r * (ch + 4)))
    sheet.save(a.out); print(a.out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('cmd')
    ap.add_argument('--frames', default='out/intro1/frames')
    ap.add_argument('--out', required=True)
    ap.add_argument('--frame', type=int)
    ap.add_argument('--box')
    ap.add_argument('--scale', type=float, default=1)
    ap.add_argument('--list')
    ap.add_argument('--timeline')
    ap.add_argument('--rig', default='out/intro2/rig_check.json')
    ap.add_argument('--hand', default='R')
    ap.add_argument('--range')
    ap.add_argument('--kind', default='hand')
    ap.add_argument('--name', default='hand')
    ap.add_argument('--values')
    ap.add_argument('--title')
    a = ap.parse_args()
    if a.cmd == 'handsheet':
        return cmd_handsheet(a)
    if a.cmd == 'lookcmp':
        return cmd_lookcmp(a)
    if a.cmd == 'sheets':
        cmd_sheets(a)
    elif a.cmd == 'crop':
        a.scale = int(a.scale); cmd_crop(a)
    elif a.cmd == 'triplet':
        cmd_strip(a, [a.frame, a.frame + 1, a.frame + 2])
    elif a.cmd == 'strip':
        cmd_strip(a, [int(x) for x in a.list.split(',')])
    else:
        sys.exit('unknown cmd')


if __name__ == '__main__':
    main()
