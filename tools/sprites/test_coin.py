"""코인 에셋 검사: python3 -m unittest tools/sprites/test_coin.py (먼저 coin.py, coin_emblems.py, ui_fx.py 를 실행해 에셋을 생성)"""
import json
import os
import re
import sys
import unittest

from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pxlib  # noqa: E402
import glyphs  # noqa: E402
import coin_emblems  # noqa: E402
from pxlib import ROOT, PAL  # noqa: E402

A = os.path.join(ROOT, "assets")
PALSET = set(PAL)


def load(path):
    return Image.open(os.path.join(A, path))


def colors(im):
    return {p[:3] for p in im.convert("RGBA").getdata() if p[3]}


class TestBodies(unittest.TestCase):
    def check(self, name, size):
        im = load("coins/%s.png" % name)
        self.assertEqual(im.mode, "P")
        self.assertEqual(im.size, size)
        self.assertEqual(pxlib.check_png(os.path.join(A, "coins", name + ".png")), [])
        meta = json.load(open(os.path.join(A, "coins", name + ".json"), encoding="utf-8"))
        self.assertEqual(meta["id"], name)
        self.assertEqual(meta["frames"], 13)
        return im.convert("RGBA")

    def test_sheets(self):
        body = self.check("coin_body", (416, 32))
        self.check("coin_body_edge", (416, 192))
        self.check("coin_body_curse", (416, 32))
        self.check("coin_body_off", (416, 32))
        # 앞 프레임(0..2, 10, 11) 은 주황 계열, 뒤 프레임(4..8) 은 시안 계열이 주색
        def dom(k):
            fr = body.crop((k * 32, 0, k * 32 + 32, 32))
            from collections import Counter
            return Counter(p[:3] for p in fr.getdata() if p[3]).most_common(1)[0][0]
        for k in (0, 1, 2, 10, 11):
            self.assertEqual(dom(k), PAL[24], k)
        for k in (4, 5, 6, 7, 8):
            self.assertEqual(dom(k), PAL[12], k)

    def test_silhouette_symmetry_and_heights(self):
        body = self.check("coin_body", (416, 32))
        heights = []
        for k in range(13):
            fr = body.crop((k * 32, 0, k * 32 + 32, 32))
            a = fr.split()[3]
            m = a.point(lambda v: 255 if v else 0)
            self.assertEqual(list(m.getdata()), list(m.transpose(Image.FLIP_LEFT_RIGHT).getdata()), "f%d 좌우 대칭" % k)
            heights.append(m.getbbox()[3] - m.getbbox()[1])
        self.assertEqual(heights[0], 32)
        self.assertEqual(heights[6], 32)
        self.assertEqual(heights[3], 6)       # 32×6 띠(§5.3)
        self.assertEqual(heights[9], 6)
        self.assertEqual(heights[12], 30)     # 4×30 세로 띠(+외곽선 → 6×30)
        for k in range(1, 3):                 # 회전 중 높이는 단조 감소
            self.assertLess(heights[k], heights[k - 1])

    def test_edge_rainbow_rows_differ(self):
        edge = load("coins/coin_body_edge.png").convert("RGBA")
        rows = [edge.crop((3 * 32, p * 32, 4 * 32, p * 32 + 32)).tobytes() for p in range(6)]
        self.assertEqual(len(set(rows)), 6)
        self.assertLessEqual(len(colors(edge)), 20)

    def test_off_is_mauve(self):
        off = colors(load("coins/coin_body_off.png"))
        ok = {PAL[6], PAL[29], PAL[30], PAL[31]}
        self.assertTrue(off <= ok, off - ok)


class TestEmblems(unittest.TestCase):
    def test_all_present_and_valid(self):
        d = os.path.join(A, "coins")
        seen = {}
        for cid in coin_emblems.COINS:
            for face in ("h", "t"):
                name = "%s_%s" % (coin_emblems.slug(cid), face)
                path = os.path.join(d, name + ".png")
                self.assertTrue(os.path.exists(path), name)
                self.assertTrue(os.path.exists(path[:-4] + ".json"), name)
                im = Image.open(path)
                self.assertEqual(im.size, (16, 16))
                self.assertEqual(im.mode, "P")
                self.assertEqual(pxlib.check_png(path, 16, 16), [])
                cs = colors(im)
                self.assertLessEqual(len(cs), 4, name)          # §5.1 엠블럼 ≤4색
                self.assertGreater(sum(1 for p in im.convert("RGBA").getdata() if p[3]), 20, name + " 너무 비어 있음")
                seen.setdefault(im.convert("RGBA").tobytes(), []).append(name)
        dup = [v for v in seen.values() if len(v) > 1]
        self.assertEqual(dup, [], "같은 그림 중복")

    def test_ids_match_gdd(self):
        # v2 코인 풀: F4 명세(data/v2/coin_pool_spec.json)의 코인 id 와 일치
        spec = json.load(open(os.path.join(ROOT, "data", "v2", "coin_pool_spec.json"), encoding="utf-8"))
        ids = {c["id"] for c in spec["coins"]}
        self.assertEqual(len(ids), 153)
        # A6: 저주 재설계 명세(curse_spec.json)의 저주 18 + 지원 10 (기존 4 저주는 coin_pool_spec 과 중복)
        cs = json.load(open(os.path.join(ROOT, "data", "v2", "curse_spec.json"), encoding="utf-8"))
        cids = {c["id"] for c in cs["curses"]} | {c["id"] for c in cs["supportCoins"]}
        self.assertEqual((len(cs["curses"]), len(cs["supportCoins"])), (18, 10))
        ids |= cids
        # A7: F6 직업 코인 신규 9 (data/v2/job_spec.json newCoins)
        js = json.load(open(os.path.join(ROOT, "data", "v2", "job_spec.json"), encoding="utf-8"))
        jids = {c["id"] for c in js["newCoins"]}
        self.assertEqual(len(jids), 9)
        ids |= jids
        self.assertEqual(len(ids), 186)
        self.assertEqual(ids, set(coin_emblems.COINS))

    def test_ui_glyphs_tag_icons(self):
        # A7: 태그 아이콘 9종 × (9, 11) + 직업 표지 2단계 (data/ui_glyphs.json, cursechip.js ICONS 와 같은 형식)
        js = json.load(open(os.path.join(ROOT, "data", "v2", "job_spec.json"), encoding="utf-8"))
        g = json.load(open(os.path.join(ROOT, "data", "ui_glyphs.json"), encoding="utf-8"))
        self.assertEqual(set(g["tags"]), set(js["tags"]))
        self.assertEqual(len(g["tags"]), 9)
        seen = set()
        for t, v in g["tags"].items():
            self.assertEqual(v["color"], js["tags"][t]["color"], t)
            for key, n in (("i9", 9), ("i11", 11)):
                rows = v[key]
                self.assertEqual((len(rows), {len(r) for r in rows}), (n, {n}), t)
                self.assertTrue(all(set(r) <= {"0", "1", "."} for r in rows), t)
                self.assertGreater(sum(r.count("1") for r in rows), n, t + " 너무 비어 있음")
                self.assertNotIn(tuple(rows), seen, t + " 모양 중복(색약: 모양으로만 구분)")
                seen.add(tuple(rows))
        self.assertEqual(len(g["job"]["s"][0]), 7)
        self.assertEqual(len(g["job"]["l"][0]), 11)

    def test_json_mapping(self):
        m = json.load(open(os.path.join(ROOT, "data", "coin_glyphs.json"), encoding="utf-8"))
        self.assertEqual(set(m), set(coin_emblems.COINS))
        for cid, v in m.items():
            self.assertIn(v["h"], glyphs.MOTIFS, cid)
            self.assertIn(v["t"], glyphs.MOTIFS, cid)

    def test_accent_not_on_field_hue(self):
        for cid, (h, t) in coin_emblems.COINS.items():
            self.assertFalse(coin_emblems.parse(h)["accent"].startswith(coin_emblems.HEADS_BAN), cid)
            self.assertFalse(coin_emblems.parse(t)["accent"].startswith(coin_emblems.TAILS_BAN), cid)

    def test_motif_reuse_bounded(self):
        from collections import Counter
        c = Counter()
        for h, t in coin_emblems.COINS.values():
            c[coin_emblems.parse(h)["motif"]] += 1
            c[coin_emblems.parse(t)["motif"]] += 1
        self.assertLessEqual(max(c.values()), 9, c.most_common(3))
        self.assertGreaterEqual(len(c), 60, "쓰인 모티프 종류")

    def test_composed_coin_color_budget(self):
        import coin_preview as cp
        body = cp.body_frames()
        for cid in coin_emblems.COINS:
            for k in (0, 6):
                self.assertLessEqual(len(colors(cp.compose(body, k, cid))), 9, "%s f%d" % (cid, k))

    def test_glyph_library_size(self):
        self.assertGreaterEqual(len(glyphs.MOTIFS), 60)
        for name in glyphs.MOTIFS:
            for face in ("h", "t"):
                im = glyphs.emblem(name, face)
                self.assertEqual(im.size, (16, 16))
                self.assertLessEqual(len(glyphs.used_colors(im)), 4, name)


class TestUiFx(unittest.TestCase):
    def test_sizes(self):
        spec = {"icons/icon_face_h": (12, 12), "icons/icon_face_t": (12, 12), "icons/icon_face_e": (12, 12),
                "ui/ui_coin_plus": (7, 7)}
        for r in ("common", "uncommon", "rare", "curse"):
            spec["ui/ui_coin_card_" + r] = (48, 64)
        for k, sz in spec.items():
            p = os.path.join(A, k + ".png")
            self.assertEqual(pxlib.check_png(p, *sz), [], k)
            self.assertTrue(os.path.exists(p[:-4] + ".json"), k)
        for k in ("icon_face_h", "icon_face_t", "icon_face_e"):
            self.assertLessEqual(len(colors(load("icons/%s.png" % k))), 6, k)

    def test_face_icons_differ_by_shape(self):
        def mask(k):
            return tuple(1 if p[3] else 0 for p in load("icons/%s.png" % k).convert("RGBA").getdata())
        ms = [mask("icon_face_" + k) for k in "hte"]
        self.assertEqual(len(set(ms)), 3)
        # 색을 지워도(실루엣) 서로 다르다: 불투명 픽셀 수도 크게 다름
        n = [sum(m) for m in ms]
        self.assertGreater(len(set(n)), 1)

    def test_fx_sheets(self):
        spec = {"fx_coin_shadow": (8, 32, 8), "fx_toss_spark": (6, 8, 8), "fx_toss_dust": (6, 24, 12),
                "fx_toss_edge": (8, 48, 48), "fx_toss_lucky": (6, 16, 16)}
        for k, (n, w, h) in spec.items():
            p = os.path.join(A, "fx", k + ".png")
            self.assertEqual(pxlib.check_png(p, n * w, h), [], k)
            meta = json.load(open(p[:-4] + ".json", encoding="utf-8"))
            self.assertEqual((meta["frames"], meta["w"], meta["h"]), (n, w, h))

    def test_card_rarity_border_colors(self):
        want = {"common": 30, "uncommon": 13, "rare": 27, "curse": 8}
        for r, idx in want.items():
            self.assertIn(PAL[idx], colors(load("ui/ui_coin_card_%s.png" % r)), r)


if __name__ == "__main__":
    unittest.main()
