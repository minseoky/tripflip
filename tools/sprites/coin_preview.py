#!/usr/bin/env python3
"""코인 합성 미리보기(검수용) → out/art/coin_spin_preview.png, coin_hand_mock.png, coin_all_sheet.png
엔진의 합성 규칙(ART_BIBLE §5.3)을 흉내낸다: 엠블럼은 세로만 nearest 압축, 0.5 이하(f2,f4,f8,f10)는 중심 점만."""
import os
import sys

from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pxlib  # noqa: E402
from pxlib import PAL, ROOT  # noqa: E402
import coin  # noqa: E402
import coin_emblems  # noqa: E402
import ui_fx  # noqa: E402

BG = PAL[2] + (255,)
ASSETS = os.path.join(ROOT, "assets", "coins")


def body_frames(name="coin_body.png", row=0):
    sh = Image.open(os.path.join(ASSETS, name)).convert("RGBA")
    return [sh.crop((i * 32, row * 32, i * 32 + 32, row * 32 + 32)) for i in range(13)]


def emblem_img(cid, face):
    return Image.open(os.path.join(ASSETS, "%s_%s.png" % (coin_emblems.slug(cid), face))).convert("RGBA")


def compose(frames, k, cid, tails_up=None):
    """프레임 k 의 몸체 위에 엠블럼을 얹은 32×32."""
    im = frames[k].copy()
    kind = coin.TABLE[k][0] if k < 12 else "edge"
    if kind in ("edge",) or k == 12:
        return im
    face = "h" if kind == "heads" else "t"
    em = emblem_img(cid, face)
    F, E, M, fcy = coin._frame_masks(k)
    vs = abs(__import__("math").cos(__import__("math").radians(30 * k)))
    cx = 16
    cyy = int(round(fcy + 0.0))
    if vs > 0.99:
        im.alpha_composite(em, (cx - 8, cyy - 8))
    elif vs > 0.8:
        sq = em.resize((16, 14), Image.NEAREST)
        im.alpha_composite(sq, (cx - 8, cyy - 7))
    else:
        c = em.crop((5, 5, 11, 11)).resize((6, 3), Image.NEAREST)   # 중심 점만
        im.alpha_composite(c, (cx - 3, cyy - 1))
    return im


def scaled(im, k):
    return im.resize((im.width * k, im.height * k), Image.NEAREST)


def spin_preview():
    body = body_frames()
    edge = [body_frames("coin_body_edge.png", p) for p in range(6)]
    K = 3
    ims = []
    W = 12 * (32 * K + 6) + 12
    sheet = Image.new("RGBA", (W, 760), BG)
    d = ImageDraw.Draw(sheet)

    def row(y, label, cid, fr):
        d.text((6, y), label, fill=(242, 238, 250))
        for k in range(12):
            f = compose(fr, k, cid)
            sheet.alpha_composite(scaled(f, K), (6 + k * (32 * K + 6), y + 14))
            d.text((6 + k * (32 * K + 6), y + 14 + 32 * K + 1), "f%d" % k, fill=(154, 147, 184))
    row(2, "BAS_jab (앞=주먹 / 뒤=주먹 반전) ×3", "BAS_jab", body)
    row(130, "RAR_chain_lightning ×3", "RAR_chain_lightning", body)
    # 에지 무지개: 한 코인의 f3/f9/f12 위상 6개
    y = 258
    d.text((6, y), "에지(무지개) f3 · f9 · f12 × 위상 0~5  (×3)", fill=(242, 238, 250))
    for p in range(6):
        for j, k in enumerate((3, 9, 12)):
            sheet.alpha_composite(scaled(edge[p][k], 2), (6 + (p * 3 + j) * 70, y + 14))
    # 그림자 + 비행 높이별
    y = 358
    d.text((6, y), "비행: 높이 0/12/30/50/72/50/30/12/0 · 그림자(void 타원) ×2 — 프레임은 블러 구간 순서", fill=(242, 238, 250))
    hs = [0, 12, 30, 50, 72, 50, 30, 12, 0]
    ks = [0, 1, 2, 3, 4, 5, 6, 7, 8]
    base = y + 14 + 72 * 2 + 20
    for i, (h, k) in enumerate(zip(hs, ks)):
        x = 8 + i * 140
        sh_im = ui_fx.shadow_frame(h)
        sheet.alpha_composite(scaled(sh_im, 2), (x + 0, base - 8))
        c = compose(body, k, "RAR_chain_lightning")
        sheet.alpha_composite(scaled(c, 2), (x, base - 16 - h * 2 - 24 + 0))
        d.text((x, base + 10), "h=%d f%d" % (h, k), fill=(154, 147, 184))
    # ×1 연속 재생 띠(실제 크기), 앞→뒤→앞
    y = base + 34
    d.text((6, y), "×1 실제 크기: 앞면 코인 12프레임 / 뒷면 코인 12프레임", fill=(242, 238, 250))
    for k in range(12):
        sheet.alpha_composite(compose(body, k, "COM_lucky_clover"), (6 + k * 36, y + 14))
        sheet.alpha_composite(compose(body, k, "UNC_hot_streak"), (6 + k * 36, y + 50))
        sheet.alpha_composite(compose(body, (k + 6) % 12, "ZIZ_pulse"), (6 + k * 36 + 450, y + 14))
        sheet.alpha_composite(compose(body, k, "NUL_void_drum"), (6 + k * 36 + 450, y + 50))
    out = os.path.join(ROOT, "out", "art", "coin_spin_preview.png")
    sheet.crop((0, 0, W, y + 90)).convert("RGB").save(out)
    return out


HAND = ["BAS_jab", "BAS_shell", "COM_lucky_clover", "UNC_hot_streak", "COM_mushroom_tea",
        "ZIZ_pulse", "RAR_third_eye", "UNC_time_warp", "NUL_shade_blade", "COM_glow_worm"]


def hand_mock():
    body = body_frames()
    off = body_frames("coin_body_off.png")
    cur = body_frames("coin_body_curse.png")
    plus = Image.open(os.path.join(ROOT, "assets", "ui", "ui_coin_plus.png")).convert("RGBA")
    W, H = 1280, 700
    im = Image.new("RGBA", (W, H), BG)
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, W, 290], fill=PAL[1] + (255,))
    faces = [0, 6, 6, 0, 0, 6, 0, 6, 6, 0]

    def put(img, x, y, k, cid, scale, fr=None):
        img.alpha_composite(scaled(compose(fr or body, k, cid), scale), (x, y))

    # --- ×1: 테이블 2줄×5, 손패 앞 10, 손패 뒤 10
    d.text((16, 8), "x1 실제 크기: 테이블(앞/뒤 섞임) / 손패 앞면 / 손패 뒷면", fill=(242, 238, 250))
    for i, cid in enumerate(HAND):
        row, col = divmod(i, 5)
        x, y = 24 + col * 36, 28 + row * 40
        im.alpha_composite(ui_fx.shadow_frame(0), (x, y + 26))
        put(im, x, y, faces[i], cid, 1)
    for i, cid in enumerate(HAND):
        put(im, 16 + i * 40, 120, 0, cid, 1)
        put(im, 16 + i * 40, 160, 6, cid, 1)
    # --- ×2
    d.text((460, 8), "x2 (비행 중/도감)", fill=(242, 238, 250))
    for i, cid in enumerate(HAND):
        row, col = divmod(i, 5)
        x, y = 460 + col * 76, 28 + row * 76
        im.alpha_composite(scaled(ui_fx.shadow_frame(0), 2), (x, y + 52))
        put(im, x, y, faces[i], cid, 2)
    for i, cid in enumerate(HAND):
        put(im, 860 + (i % 5) * 76, 28 + (i // 5) * 76, 0 if i < 5 else 6, cid, 2)
    # --- ×3
    d.text((8, 298), "x3 — 앞면 10 / 뒷면 10 (강화 + 배지 예: 2·5·8 번째)", fill=(242, 238, 250))
    for i, cid in enumerate(HAND):
        put(im, 8 + i * 126, 316, 0, cid, 3)
        put(im, 8 + i * 126, 420, 6, cid, 3)
    for i in (1, 4, 7):
        im.alpha_composite(scaled(plus, 3), (8 + i * 126 + 92, 308))
        im.alpha_composite(scaled(plus, 3), (8 + i * 126 + 92, 412))
    d.text((8, 526), "비활성(mauve, 던질 수 없음) 5 · 저주 몸체 4(앞/뒤)", fill=(242, 238, 250))
    for i, cid in enumerate(HAND[:5]):
        put(im, 8 + i * 126, 544, 0, cid, 3, off)
    for i, cid in enumerate(("CUR_lead_slug", "CUR_bad_vibe")):
        put(im, 8 + (5 + i * 2) * 126, 544, 0, cid, 3, cur)
        put(im, 8 + (6 + i * 2) * 126, 544, 6, cid, 3, cur)
    out = os.path.join(ROOT, "out", "art", "coin_hand_mock.png")
    im.convert("RGB").save(out)
    return out


def all_sheet():
    body = body_frames()
    ids = list(coin_emblems.COINS)
    cols = 6
    K = 2
    cw = 32 * K * 2 + 16
    rows = (len(ids) + cols - 1) // cols
    sh = Image.new("RGBA", (cols * cw + 8, rows * (32 * K + 12) + 8), BG)
    d = ImageDraw.Draw(sh)
    for n, cid in enumerate(ids):
        x, y = 4 + (n % cols) * cw, 4 + (n // cols) * (32 * K + 12)
        sh.alpha_composite(scaled(compose(body, 0, cid), K), (x, y))
        sh.alpha_composite(scaled(compose(body, 6, cid), K), (x + 32 * K + 4, y))
        d.text((x, y + 32 * K), cid[:22], fill=(154, 147, 184))
    out = os.path.join(ROOT, "out", "art", "coin_all_sheet.png")
    sh.convert("RGB").save(out)
    return out


if __name__ == "__main__":
    print(spin_preview())
    print(hand_mock())
    print(all_sheet())
