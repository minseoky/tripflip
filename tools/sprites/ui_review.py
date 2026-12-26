#!/usr/bin/env python3
"""UI 검수 시트: assets/ui 를 읽어 9-slice 를 실제 크기로 펼쳐 보여 준다 → out/art/ui_review.png"""
import json
import os
import sys

from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import uikit as K  # noqa: E402
from uikit import Idx, ROOT  # noqa: E402


def load(aid, sub="ui"):
    im = Image.open(os.path.join(ROOT, "assets", sub, aid + ".png")).convert("RGBA")
    meta = json.load(open(os.path.join(ROOT, "assets", sub, aid + ".json"), encoding="utf-8"))
    return im, meta


def to_idx(im):
    pal = {tuple(c): i for i, c in enumerate(K.PAL)}
    o = Idx(im.width, im.height)
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if a:
                o.a[y, x] = pal[(r, g, b)]
    return o


def frame(im, meta, i):
    fw = meta["size"][0]
    return to_idx(im.crop((i * fw, 0, (i + 1) * fw, im.height)))


def items():
    out = []
    for aid in ["panel", "popup", "tooltip", "neon", "dark", "warm", "cool", "danger"]:
        im, m = load("ui_frame_" + aid)
        s = to_idx(im)
        out.append((aid + " 24", s.to_rgba(), 4))
        out.append((aid + " 64x40", K.nine_patch(s, 0, 0, 24, 24, 8, 64, 40).to_rgba(), 3))
        out.append((aid + " 140x70", K.nine_patch(s, 0, 0, 24, 24, 8, 140, 70).to_rgba(), 2))
    im, m = load("ui_button")
    for i, st in enumerate(m["states"]):
        s = frame(im, m, i)
        out.append((st, K.nine_patch(s, 0, 0, 24, 24, 8, 72, 24).to_rgba(), 3))
        out.append((st + " 40", K.nine_patch(s, 0, 0, 24, 24, 8, 40, 24).to_rgba(), 3))
    for aid in ["hp", "block", "mojo", "luck", "trip"]:
        im, m = load("ui_bar_" + aid)
        bg, fl = frame(im, m, 0), frame(im, m, 1)
        b = K.nine_patch(bg, 0, 0, 8, 8, 3, 100, 8)
        f = K.nine_patch(fl, 0, 0, 8, 8, 2, 60, 6)
        b.blit(f, 1, 1)
        out.append(("bar " + aid, b.to_rgba(), 4))
    for aid in ["ui_trip_gauge_bg_s4", "ui_trip_gauge_stage0", "ui_trip_gauge_stage1", "ui_trip_gauge_stage2", "ui_trip_gauge_stage3"]:
        im, m = load(aid)
        out.append((aid[3:], im, 3))
    im, m = load("ui_trip_cells")
    out.append(("trip cells", im, 5))
    for aid in ["ui_slot_relic", "ui_slot_consum", "ui_slot_node", "ui_coin_slot", "ui_slot_empty", "ui_cursor", "ui_checkbox",
                "ui_tab", "ui_scroll_track", "ui_scroll_thumb", "ui_slider_knob", "ui_badge_round", "ui_badge_pill", "ui_badge_new",
                "ui_bubble_tail", "ui_icon_pouch", "ui_campfire", "ui_slider_track"]:
        im, m = load(aid)
        out.append((aid[3:], im, 5 if im.width < 100 else 3))
    for aid, sz in [("ui_toast", (96, 28)), ("ui_bubble", (110, 40)), ("ui_poster_frame", (200, 110))]:
        im, m = load(aid)
        for i in range(m["frames"]):
            s = frame(im, m, i)
            out.append((aid[3:] + str(i), K.nine_patch(s, 0, 0, 24, 24, 8, *sz).to_rgba(), 2))
    im, m = load("ui_tab")
    for i in range(3):
        out.append(("tab9 %d" % i, K.nine_patch(frame(im, m, i), 0, 0, 24, 16, 5, 60, 16).to_rgba(), 3))
    im, m = load("ui_scroll_thumb")
    out.append(("thumb9", K.nine_patch(frame(im, m, 0), 0, 0, 8, 24, 3, 8, 50).to_rgba(), 3))
    im, m = load("ui_scroll_track")
    out.append(("track9", K.nine_patch(to_idx(im), 0, 0, 8, 24, 3, 8, 50).to_rgba(), 3))
    im, m = load("ui_badge_pill")
    out.append(("pill9", K.nine_patch(frame(im, m, 0), 0, 0, 16, 16, 5, 50, 16).to_rgba(), 3))
    return out


def pack(its, path, width=1400, bg=(29, 20, 70, 255)):
    y, x, rowh = 8, 8, 0
    placed = []
    for lab, im, sc in its:
        w, h = im.width * sc, im.height * sc + 12
        if x + w + 8 > width:
            x, y, rowh = 8, y + rowh + 8, 0
        placed.append((lab, im, sc, x, y))
        x += max(w, 60) + 12
        rowh = max(rowh, h)
    H = y + rowh + 8
    sh = Image.new("RGBA", (width, H), bg)
    d = ImageDraw.Draw(sh)
    for lab, im, sc, x, y in placed:
        d.text((x, y), lab, fill=(220, 220, 240, 255))
        sh.alpha_composite(im.resize((im.width * sc, im.height * sc), Image.NEAREST), (x, y + 12))
    sh.convert("RGB").save(path)
    return H


if __name__ == "__main__":
    print(pack(items(), os.path.join(ROOT, "out", "art", "ui_review.png")))
