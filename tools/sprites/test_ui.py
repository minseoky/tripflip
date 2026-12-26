#!/usr/bin/env python3
"""A2 에셋 검사: 크기·팔레트·알파·파일명·메타·로고 순환 인덱스. 실행: python3 -m unittest tools/sprites/test_ui.py"""
import glob
import json
import os
import sys
import unittest

from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pxlib  # noqa: E402

ROOT = pxlib.ROOT
FACES = ["smile", "shock", "cry", "angry", "eye", "glitch", "sleep"]
EMOTES = ["alert", "question", "heart", "angry", "sleep", "sweat", "star"]
FRAMES = ["panel", "popup", "tooltip", "neon", "dark", "warm", "cool", "danger"]
OTHER_AGENTS = ("ui_coin_card_", "ui_coin_plus")


def sub_of(i):
    return "icons" if i.startswith("icon_") else "logo" if i.startswith("logo") else "fx" if i.startswith("fx_") else "ui"


def my_ids():
    ids = []
    for p in sorted(glob.glob(os.path.join(ROOT, "assets", "ui", "*.json"))):
        i = os.path.basename(p)[:-5]
        if not i.startswith(OTHER_AGENTS):
            ids.append(("ui", i))
    ids += [("icons", "icon_face_" + k) for k in FACES]
    ids += [("logo", i) for i in ("logo_main", "logo_sub", "logo_small")]
    ids += [("fx", "fx_wipe_swirl")]
    return ids


class TestA2(unittest.TestCase):
    def test_required_present(self):
        names = {i for _, i in my_ids()}
        need = ["ui_frame_" + k for k in FRAMES] + ["ui_emote_" + k for k in EMOTES] + [
            "ui_button", "ui_bar_hp", "ui_bar_block", "ui_bar_mojo", "ui_bar_luck", "ui_bar_trip", "ui_trip_gauge_bg_s4",
            "ui_trip_cells", "ui_trip_gauge_stage0", "ui_trip_gauge_stage3", "ui_slot_relic", "ui_slot_consum", "ui_slot_node",
            "ui_cursor", "ui_checkbox", "ui_slider_knob", "ui_tab", "ui_scroll_thumb", "ui_toast", "ui_bubble", "ui_icon_pouch",
            "ui_campfire", "ui_badge_round", "ui_poster_frame", "ui_slot_empty", "ui_loading_coin", "logo_main", "logo_sub",
            "logo_small", "fx_wipe_swirl"]
        for n in need:
            self.assertIn(n, names, n)

    def test_files(self):
        for sub, i in my_ids():
            with self.subTest(i):
                self.assertRegex(i, r"^[a-z]+_[a-z0-9_]+$")
                png = os.path.join(ROOT, "assets", sub, i + ".png")
                js = os.path.join(ROOT, "assets", sub, i + ".json")
                self.assertTrue(os.path.exists(png) and os.path.exists(js))
                meta = json.load(open(js, encoding="utf-8"))
                for k in ("id", "kind", "size", "frames"):
                    self.assertIn(k, meta)
                self.assertEqual(meta["id"], i)
                im = Image.open(png)
                self.assertEqual(im.mode, "P")
                fw, fh = meta["size"]
                self.assertEqual((im.width, im.height), (fw * meta["frames"], fh))
                self.assertEqual(pxlib.check_png(png, im.width, im.height), [])
                a = im.convert("RGBA").getchannel("A")
                self.assertTrue(set(a.getdata()) <= {0, 255})
                self.assertGreater(sum(1 for v in a.getdata() if v), 0)

    def test_fixed_sizes(self):
        want = {"ui_button": (96, 24), "ui_cursor": (48, 16), "logo_main": (320, 96), "ui_loading_coin": (120, 24),
                "fx_wipe_swirl": (2560, 90), "ui_bar_hp": (16, 8), "ui_poster_frame": (24, 24)}
        for k in FRAMES:
            want["ui_frame_" + k] = (24, 24)
        for k in FACES:
            want["icon_face_" + k] = (12, 12)
        for k in EMOTES:
            want["ui_emote_" + k] = (16, 16)
        for i, sz in want.items():
            im = Image.open(os.path.join(ROOT, "assets", sub_of(i), i + ".png"))
            self.assertEqual(im.size, sz, i)

    def test_frame_center_uniform(self):
        # 9-slice 늘어나는 가운데 8×8 밴드가 행/열 균일해야 한다
        for k in FRAMES:
            im = Image.open(os.path.join(ROOT, "assets", "ui", "ui_frame_%s.png" % k)).convert("RGBA")
            px = im.load()
            for x in range(24):
                self.assertEqual(len({px[x, y] for y in range(8, 16)}), 1, (k, x))
            for y in range(24):
                self.assertEqual(len({px[x, y] for x in range(8, 16)}), 1, (k, y))

    def test_logo_cycle(self):
        meta = json.load(open(os.path.join(ROOT, "assets", "logo", "logo_main.json"), encoding="utf-8"))
        cyc = meta["cycle"]
        self.assertEqual(cyc["rainbow"], [9, 24, 27, 17, 13, 20])
        used = set(Image.open(os.path.join(ROOT, "assets", "logo", "logo_main.png")).getdata())
        for g, lst in cyc.items():
            for idx in lst:
                self.assertIn(idx, used, "%s %d 미사용" % (g, idx))
        allv = cyc["rainbow"] + cyc["glow_core"] + cyc["glow_halo"]
        self.assertEqual(len(allv), len(set(allv)), "순환 그룹 간 인덱스 겹침")
        self.assertNotIn(6, allv)
        self.assertNotIn(0, allv)

    def test_trip_gauge_meta(self):
        m = json.load(open(os.path.join(ROOT, "assets", "ui", "ui_trip_gauge_bg_s4.json"), encoding="utf-8"))
        self.assertEqual((m["cells"], m["safe"]), (12, 4))


if __name__ == "__main__":
    unittest.main()
