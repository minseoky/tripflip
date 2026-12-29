"""배경 에셋 규격·가독성 검사 (unittest).  python3 tools/sprites/test_bg.py

- 파일명·크기(640×360)·팔레트 소속(trip32)·알파(0/255)·far 불투명·레이어당 색 ≤ 20
- 스펙 JSON 필수 키, 패럴랙스 계수(far 0 / mid 0.25 / near 0.5), 사이클 의미(회전) 단위 검사
- 정숙 영역(전투 세트): 하단 손패 띠와 캐릭터·테이블 영역의 명도 상한·국소 대비 상한(ART_BIBLE §4.6.1 배경 1·2)
"""
import os
import re
import sys
import json
import unittest
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, "bg"))
import bglib as B  # noqa: E402
import cyclepreview as CP  # noqa: E402
import pxlib  # noqa: E402

REQUIRED = ["title", "act1", "act2", "act3", "final", "map_act1", "map_act2", "map_act3", "map_final", "booth", "lounge"]
BATTLE = ["act1", "act2", "act3", "final"]
NAME_RE = re.compile(r"^bg_[a-z]+[a-z0-9_]*_(far|mid|near)\.png$")
PARALLAX = {"far": 0.0, "mid": 0.25, "near": 0.5}
LSTAR = B.LSTAR
EXT_MAX = 96   # 확장 팔레트(meta.palette == "extended") 레이어당 최대 색 수 — 조명이 만드는 중간 톤 포함(ART_BIBLE §6.5)


def comp_L(slug):
    meta, layers = CP.load(slug)
    return LSTAR[CP.render(meta, layers, 0.0, reduce_fx=True)]


class TestBgAssets(unittest.TestCase):
    def test_required_sets_exist(self):
        have = CP.list_slugs()
        for s in REQUIRED:
            self.assertIn(s, have, "세트 누락: " + s)

    def test_files_and_spec(self):
        for slug in CP.list_slugs():
            meta, layers = CP.load(slug)
            for k in ("id", "kind", "size", "frames", "layers", "cycles", "cycle_semantics", "trip_speed_mult", "colors"):
                self.assertIn(k, meta, "%s: 스펙 키 %s 없음" % (slug, k))
            self.assertEqual(meta["id"], "bg_" + slug)
            self.assertEqual(meta["size"], [640, 360])
            self.assertIn("far", layers, slug + ": far 레이어 필수")
            ext = meta.get("palette") == "extended"
            for l in meta["layers"]:
                self.assertRegex(l["file"], NAME_RE)
                self.assertEqual(l["parallax"], PARALLAX[l["name"]], "%s/%s 패럴랙스" % (slug, l["name"]))
                p = os.path.join(CP.BGDIR, l["file"])
                errs = pxlib.check_png(p, 640, 360, trip32=not ext)
                self.assertEqual(errs, [], "%s: %s" % (l["file"], errs))
                im = Image.open(p)
                self.assertEqual(im.mode, "P", l["file"] + " 는 팔레트(P) 모드여야 함")
                if ext:
                    # pixelcore 장면 배경(PX): 조명이 만든 중간 톤을 포함한 확장 팔레트 ≤ EXT_MAX 색. 인덱스는 trip32 가 아니므로 RGBA 로 본다.
                    rgba = np.array(im.convert("RGBA"))
                    opaque = rgba[..., 3] == 255
                    used = np.unique(rgba[opaque][:, :3], axis=0)
                    self.assertLessEqual(len(used), EXT_MAX, "%s: 색 %d > %d" % (l["file"], len(used), EXT_MAX))
                    if l["name"] == "far":
                        self.assertTrue(opaque.all(), l["file"] + ": far 는 불투명")
                    else:
                        self.assertTrue((~opaque).any(), l["file"] + ": 투명 영역이 있어야 함")
                        self.assertTrue(opaque.any(), l["file"] + ": 비어 있음")
                    continue
                a = layers[l["name"]]
                used = set(int(v) for v in np.unique(a) if v != B.T)
                self.assertLessEqual(len(used), 20, "%s: 색 %d > 20" % (l["file"], len(used)))
                if l["name"] == "far":
                    self.assertFalse((a == B.T).any(), l["file"] + ": far 는 불투명")
                else:
                    self.assertTrue((a == B.T).any(), l["file"] + ": 투명 영역이 있어야 함")
                    self.assertTrue((a != B.T).any(), l["file"] + ": 비어 있음")

    def test_cycle_semantics(self):
        meta = {"cycles": [{"layer": "far", "indices": [10, 11, 12], "fps": 2, "dir": 1}]}
        lut0 = CP.make_lut(meta["cycles"], "far", 0.0, 1.0)
        lut1 = CP.make_lut(meta["cycles"], "far", 0.5, 1.0)       # 1 스텝: 인덱스가 커지는 쪽으로 무늬 이동
        self.assertEqual([int(lut0[i]) for i in (10, 11, 12)], [10, 11, 12])
        self.assertEqual([int(lut1[i]) for i in (10, 11, 12)], [12, 10, 11])
        meta["cycles"][0]["dir"] = -1
        lut2 = CP.make_lut(meta["cycles"], "far", 0.5, 1.0)
        self.assertEqual([int(lut2[i]) for i in (10, 11, 12)], [11, 12, 10])
        self.assertEqual(int(lut1[0]), 0)                          # 그룹 밖 색은 그대로
        self.assertEqual(int(lut1[32]), 32)                        # 투명 유지


def block_contrast(L, y0, y1, x0, x1):
    """영역 안 이웃 픽셀 간 |ΔL*| ≥ 14 인 비율."""
    a = L[y0:y1, x0:x1]
    dx = np.abs(np.diff(a, axis=1)) >= 14
    dy = np.abs(np.diff(a, axis=0)) >= 14
    return (dx.sum() + dy.sum()) / float(dx.size + dy.size)


class TestCalmZones(unittest.TestCase):
    """전투 세트: 코인·UI 가 묻히지 않게 아래쪽·캐릭터·테이블 영역은 어둡고 평탄해야 한다."""

    def test_calm(self):
        for slug in BATTLE:
            L = comp_L(slug)
            floor = L[244:, :]
            self.assertLessEqual(float(np.percentile(floor, 95)), 27, "%s: 하단 띠 밝기 p95" % slug)
            self.assertLessEqual(block_contrast(L, 244, 360, 0, 640), 0.03, "%s: 하단 띠 국소 대비" % slug)
            zones = {"player": (112, 238, 32, 160), "table": (150, 228, 160, 352), "enemies": (112, 238, 340, 640)}
            for name, (y0, y1, x0, x1) in zones.items():
                z = L[y0:y1, x0:x1]
                self.assertLessEqual(float(np.median(z)), 14, "%s/%s: 중앙값 L* %.1f" % (slug, name, np.median(z)))
                self.assertLessEqual(float(np.percentile(z, 90)), 22, "%s/%s: p90 L* %.1f" % (slug, name, np.percentile(z, 90)))
                self.assertLessEqual(float((z > 45).mean()), 0.03, "%s/%s: 밝은(L*>45) 픽셀 %.3f" % (slug, name, (z > 45).mean()))
                self.assertLessEqual(block_contrast(L, y0, y1, x0, x1), 0.06, "%s/%s: 국소 대비 %.3f" % (slug, name, block_contrast(L, y0, y1, x0, x1)))

    def test_focal_art_is_bright_somewhere(self):
        """정숙 영역이 전부 평평해서 그림이 죽은 건 아닌지: 위쪽 띠에는 밝은 포인트가 있어야 한다."""
        for slug in BATTLE:
            L = comp_L(slug)
            top = L[26:130, :]
            self.assertGreaterEqual(float((top > 55).mean()), 0.04, "%s: 위쪽 띠에 밝은 그림이 거의 없음" % slug)


class TestBossVariants(unittest.TestCase):
    """UIQ2 보스 far 변형: 기본 막 세트 위에서 정숙 영역(캐릭터·테이블·적)이 그대로 평탄해야 하고, far 만 새로 쓴다."""
    BOSS = ["act1_boss", "act2_boss", "act3_boss", "act4_boss"]

    def test_exist_far_only(self):
        have = CP.list_slugs()
        for s in self.BOSS:
            self.assertIn(s, have, "보스 변형 누락: " + s)
            meta, layers = CP.load(s)
            self.assertEqual(list(layers), ["far"], s + ": far 레이어만")

    def test_calm(self):
        for s in self.BOSS:
            L = comp_L(s)
            for name, (y0, y1, x0, x1) in {"player": (112, 238, 32, 160), "table": (150, 228, 160, 352), "enemies": (112, 238, 340, 640)}.items():
                z = L[y0:y1, x0:x1]
                self.assertLessEqual(float(np.median(z)), 14, "%s/%s median" % (s, name))
                self.assertLessEqual(float((z > 45).mean()), 0.03, "%s/%s 밝은 픽셀" % (s, name))
                self.assertLessEqual(block_contrast(L, y0, y1, x0, x1), 0.06, "%s/%s 국소 대비" % (s, name))


class TestExtendedTitleCalm(unittest.TestCase):
    """pixelcore 타이틀(확장 팔레트): 로고·메뉴·하단 중앙은 국소 대비가 낮아야 글자·버튼이 읽힌다(RGB → L*)."""
    ZONES = {"logo": (26, 122, 160, 480, 0.04, 40), "menu": (180, 250, 150, 490, 0.05, 40), "floor": (270, 360, 150, 490, 0.03, 28)}

    def test_title_zones(self):
        meta, _ = CP.load("title")
        if meta.get("palette") != "extended":
            self.skipTest("레거시 타이틀")
        L = B.lstar_rgb(B.composite_png(CP.BGDIR, meta))
        for name, (y0, y1, x0, x1, bc, med) in self.ZONES.items():
            self.assertLessEqual(block_contrast(L, y0, y1, x0, x1), bc, name + " 국소 대비")
            self.assertLessEqual(float(np.median(L[y0:y1, x0:x1])), med, name + " 중앙값 L*")


if __name__ == "__main__":
    unittest.main(verbosity=2)
