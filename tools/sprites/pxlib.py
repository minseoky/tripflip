"""ASCII 픽셀 맵 → 팔레트 PNG 공용 라이브러리 (trip32 정본 팔레트).

문자 규칙: '.' = 투명, '0'-'9' = T00~T09, 'a'-'v' = T10~T31 (a=P10 … v=P31).
사용:
    from pxlib import img_from_rows, save, PAL
    im = img_from_rows(["..aa..", ".a99a."])      # RGBA Image
    save(im, "assets/icons/icon_x.png")           # 팔레트(P 모드) PNG 로 저장(알파 0/255)
"""
import os, re
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))


def _load_palette():
    """trip32 정본(palette/trip32.hex, 한 줄 한 색, T00~T31)."""
    rows = [l.strip().lower() for l in open(os.path.join(ROOT, "palette", "trip32.hex"), encoding="utf-8") if l.strip()]
    assert len(rows) == 32, "trip32 32색이 아니다: %d" % len(rows)
    return [tuple(int(h[i:i + 2], 16) for i in (0, 2, 4)) for h in rows]


PAL = _load_palette()
CHARS = "0123456789abcdefghijklmnopqrstuv"  # 32자 → P00..P31
CHAR2IDX = {c: i for i, c in enumerate(CHARS)}
TRANSPARENT = "."


def char_for(pid):
    """팔레트 번호(0~31) → 문자"""
    return CHARS[pid]


def img_from_rows(rows, w=None, h=None):
    """문자열 행 리스트 → RGBA 이미지. 모든 행의 길이가 같아야 한다(w,h 를 주면 검증)."""
    hh = len(rows)
    ww = len(rows[0]) if rows else 0
    if w is not None and ww != w:
        raise ValueError("폭 불일치: %d != %d" % (ww, w))
    if h is not None and hh != h:
        raise ValueError("높이 불일치: %d != %d" % (hh, h))
    im = Image.new("RGBA", (ww, hh), (0, 0, 0, 0))
    px = im.load()
    for y, row in enumerate(rows):
        if len(row) != ww:
            raise ValueError("행 %d 길이 %d != %d" % (y, len(row), ww))
        for x, c in enumerate(row):
            if c == TRANSPARENT or c == " ":
                continue
            if c not in CHAR2IDX:
                raise ValueError("알 수 없는 문자 %r (행 %d)" % (c, y))
            r, g, b = PAL[CHAR2IDX[c]]
            px[x, y] = (r, g, b, 255)
    return im


def to_palette_png(im):
    """RGBA(팔레트 색 + 알파 0/255) → P 모드(투명 인덱스 32)."""
    im = im.convert("RGBA")
    out = Image.new("P", im.size, 32)
    flat = []
    for r, g, b in PAL:
        flat += [r, g, b]
    flat += [0, 0, 0] + [0] * (768 - 99)
    out.putpalette(flat[:768])
    src, dst = im.load(), out.load()
    lut = {PAL[i]: i for i in range(32)}
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = src[x, y]
            if a < 128:
                dst[x, y] = 32
            else:
                if (r, g, b) not in lut:
                    raise ValueError("팔레트 밖 색 %s (%d,%d)" % ((r, g, b), x, y))
                dst[x, y] = lut[(r, g, b)]
    out.info["transparency"] = 32
    return out


def save(im, path):
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    to_palette_png(im).save(path, optimize=True, transparency=32)


def check_png(path, w=None, h=None, trip32=True):
    """저장된 PNG 가 규격(크기·팔레트 색·알파 이진)을 지키는지 검사. 오류 문자열 리스트.
    trip32=False: 확장 팔레트(pixelcore 장면 배경) — 색이 trip32 밖이어도 되고 알파만 본다."""
    errs = []
    im = Image.open(path).convert("RGBA")
    if w and im.width != w:
        errs.append("폭 %d != %d" % (im.width, w))
    if h and im.height != h:
        errs.append("높이 %d != %d" % (im.height, h))
    allowed = set(PAL)
    for (r, g, b, a) in set(im.getdata()):
        if a not in (0, 255):
            errs.append("반투명 알파 %d" % a)
            break
        if trip32 and a == 255 and (r, g, b) not in allowed:
            errs.append("팔레트 밖 색 %s" % ((r, g, b),))
            break
    return errs


def paste(dst, src, x, y):
    """투명 유지 합성 (알파 0/255 가정)."""
    dst.alpha_composite(src, (x, y))
    return dst


def flip_h(im):
    return im.transpose(Image.FLIP_LEFT_RIGHT)


def recolor(im, mapping):
    """{P번호:P번호} 팔레트 치환."""
    m = {PAL[a]: PAL[b] for a, b in mapping.items()}
    out = im.copy()
    px = out.load()
    for y in range(out.height):
        for x in range(out.width):
            r, g, b, a = px[x, y]
            if a and (r, g, b) in m:
                nr, ng, nb = m[(r, g, b)]
                px[x, y] = (nr, ng, nb, 255)
    return out


def upscale(im, k):
    return im.resize((im.width * k, im.height * k), Image.NEAREST)


def contact_sheet(images, labels=None, scale=4, cols=8, bg=(40, 44, 68, 255)):
    """확대 시트(눈 검수용). images: RGBA 리스트."""
    from PIL import ImageDraw
    if not images:
        return Image.new("RGBA", (1, 1))
    cw = max(i.width for i in images) * scale + 8
    ch = max(i.height for i in images) * scale + (20 if labels else 8)
    rows = (len(images) + cols - 1) // cols
    sheet = Image.new("RGBA", (cw * cols, ch * rows), bg)
    d = ImageDraw.Draw(sheet)
    for n, im in enumerate(images):
        cx, cy = (n % cols) * cw, (n // cols) * ch
        sheet.alpha_composite(upscale(im, scale), (cx + 4, cy + 4))
        if labels:
            d.text((cx + 4, cy + ch - 16), str(labels[n])[:22], fill=(220, 220, 230, 255))
    return sheet
