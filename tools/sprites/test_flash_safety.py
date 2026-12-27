"""배경 팔레트 사이클링 점멸 안전 검사 (ART_BIBLE §11.1 을 코드로).

    python3 tools/sprites/test_flash_safety.py          # unittest 로 assets/bg/*.json 전부 검사

규칙(점멸 = 밝기 L* 변화 ≥ 20 의 전환):
 R1 어떤 픽셀도 1초에 큰 전환(|ΔL*| ≥ 20)이 6회를 넘지 않는다(= 초당 3회 점멸 이하). 속도 배율 1× 와 2×(트립 게이지 최대) 모두.
 R2 한 틱에 큰 전환이 일어나는 픽셀은 화면의 10% 이하(가는 선·반짝임만).
 R3 넓은 면(thin=False) 그룹은 인접 단계 ΔL* ≤ 8.5, 속도 ≤ 2 단계/초(2× 에서 ≤ 4). 가는 선(thin) 은 면적 합 ≤ 화면 8%, 속도 ≤ 6(2× 에서 ≤ 12).
 R4 화면 평균 명도의 틱 간 변화 ≤ 2.0 L*(어두운 호흡 밴드가 한 칸 넘어갈 때 평균이 ~1 L* 움직인다 — 지각 한계 이하).
 R5 물결 왜곡 진폭 ≤ 2px, 주기 ≥ 2초. 사이클 그룹 인덱스는 레이어 안에서 서로 겹치지 않는다.
 R6 "효과 줄이기"(reduce_fx) 렌더는 시간과 무관하게 같은 정지 화면이다.
 R7 스펙에 적힌 area_frac·max_adjacent_dl 이 PNG 로 다시 계산한 값과 일치한다.
"""
import os
import sys
import json
import unittest
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, "bg"))
import bglib as B  # noqa: E402
import cyclepreview as CP  # noqa: E402

LSTAR = B.LSTAR
BIG = 20.0
WIDE_DL = 8.5
THIN_AREA = 0.08
SIM_SECONDS = 3.2
SIM_HZ = 30


def simulate(meta, layers, mult):
    """3.2초를 30Hz 로 시뮬레이션해 (픽셀별 1초 창 최대 큰 전환 수, 틱당 최대 큰 전환 면적 비율, 평균 L* 최대 변화)."""
    nfr = int(SIM_SECONDS * SIM_HZ)
    win = SIM_HZ
    prev = LSTAR[CP.render(meta, layers, 0.0, mult)]
    ring = np.zeros((win, B.H, B.W), dtype=np.uint8)
    cnt = np.zeros((B.H, B.W), dtype=np.int16)
    maxcnt = np.zeros((B.H, B.W), dtype=np.int16)
    max_area = 0.0
    max_mean = 0.0
    for k in range(1, nfr):
        cur = LSTAR[CP.render(meta, layers, k / SIM_HZ, mult)]
        big = (np.abs(cur - prev) >= BIG).astype(np.uint8)
        slot = k % win
        cnt -= ring[slot]
        ring[slot] = big
        cnt += big
        np.maximum(maxcnt, cnt, out=maxcnt)
        max_area = max(max_area, float(big.mean()))
        max_mean = max(max_mean, abs(float(cur.mean() - prev.mean())))
        prev = cur
    return maxcnt, max_area, max_mean


class TestFlashSafety(unittest.TestCase):
    pass


def _make(slug):
    def t(self):
        meta, layers = CP.load(slug)
        cycles = meta["cycles"]
        if meta.get("palette") == "extended":
            # pixelcore 장면 배경: 정지 이미지(색 사이클·물결 없음). 움직임은 루프 시트(TestLoopSheet)만 가진다.
            self.assertEqual(cycles, [], "%s: 확장 팔레트 배경은 팔레트 사이클을 쓰지 않는다(런타임이 trip32 로 스냅하므로)" % slug)
            self.assertFalse(meta.get("wobble"), "%s: 물결 없음" % slug)
            return
        # R5
        w = meta.get("wobble")
        if w:
            self.assertLessEqual(w["amp"], 2, "물결 진폭 ≤ 2px")
            self.assertGreaterEqual(w["period_s"], 2.0, "물결 주기 ≥ 2초")
        per_layer = {}
        thin_area = 0.0
        for c in cycles:
            self.assertIn(c["layer"], layers, "사이클 레이어 없음")
            idx = c["indices"]
            self.assertGreaterEqual(len(idx), 2)
            self.assertEqual(len(set(idx)), len(idx), "그룹 안 인덱스 중복")
            self.assertTrue(all(0 <= i < 32 for i in idx))
            used = per_layer.setdefault(c["layer"], set())
            self.assertFalse(used & set(idx), "%s: 그룹 간 인덱스 겹침 %s" % (slug, sorted(used & set(idx))))
            used |= set(idx)
            dl = B.max_adjacent_dl(idx)
            area = B.cycle_stats(layers[c["layer"]], idx)
            # R7
            self.assertAlmostEqual(c["area_frac"], area, places=3, msg="area_frac 불일치 " + c["name"])
            self.assertAlmostEqual(c["max_adjacent_dl"], dl, places=1, msg="max_adjacent_dl 불일치 " + c["name"])
            # R3
            if c.get("thin"):
                self.assertLessEqual(c["fps"] * 2, 12, c["name"] + ": 선 순환 속도(2×) ≤ 12")
                thin_area += area
            else:
                self.assertLessEqual(dl, WIDE_DL, "%s/%s: 넓은 면 인접 ΔL* %.1f > %.1f" % (slug, c["name"], dl, WIDE_DL))
                self.assertLessEqual(c["fps"] * 2, 4, c["name"] + ": 넓은 면 순환 속도(2×) ≤ 4")
        self.assertLessEqual(thin_area, THIN_AREA, "%s: 가는 선 순환 면적 %.3f > %.2f" % (slug, thin_area, THIN_AREA))
        # R6
        a0 = CP.render(meta, layers, 0.0, reduce_fx=True)
        a1 = CP.render(meta, layers, 7.3, reduce_fx=True)
        self.assertTrue((a0 == a1).all(), "reduce_fx 가 시간에 따라 변함")
        self.assertFalse((a0 == B.T).any(), "정지 화면에 투명 구멍")
        # R1,R2,R4
        for mult in (1.0, 2.0):
            maxcnt, max_area, max_mean = simulate(meta, layers, mult)
            self.assertLessEqual(int(maxcnt.max()), 6, "%s ×%.0f: 픽셀이 1초에 큰 전환 %d회 (≤6)" % (slug, mult, maxcnt.max()))
            self.assertLessEqual(max_area, 0.10, "%s ×%.0f: 틱당 큰 전환 면적 %.3f > 0.10" % (slug, mult, max_area))
            self.assertLessEqual(max_mean, 2.0, "%s ×%.0f: 평균 명도 변화 %.2f > 2.0" % (slug, mult, max_mean))
    return t


for _s in CP.list_slugs():
    setattr(TestFlashSafety, "test_" + _s, _make(_s))


class TestLoopSheet(unittest.TestCase):
    """루프 시트(assets/bg/bg_<slug>_loop.png + .json: frames·fps·x·y·w·h·cols)의 점멸 안전 — 같은 기준(R1·R2·R4)을 프레임 쌍으로 잰다.
    마지막 → 첫 프레임(되감기)도 한 스텝으로 센다. 빠르게 도는 소용돌이·꽃잎은 가장자리 픽셀만 바뀌고 평균 명도는 거의 그대로다."""

    def test_loop_sheets(self):
        from PIL import Image
        found = 0
        for f in sorted(os.listdir(CP.BGDIR)):
            if not f.endswith("_loop.json"):
                continue
            found += 1
            with open(os.path.join(CP.BGDIR, f), encoding="utf-8") as fh:
                m = json.load(fh)
            sheet = np.array(Image.open(os.path.join(CP.BGDIR, f[:-5] + ".png")).convert("RGB"))
            n, w, h, cols, fps = m["frames"], m["w"], m["h"], m["cols"], m["fps"]
            self.assertGreater(n, 1)
            self.assertLessEqual(fps, 12, f + ": 루프 fps")
            self.assertGreaterEqual(sheet.shape[1], cols * w)
            self.assertGreaterEqual(sheet.shape[0], ((n + cols - 1) // cols) * h)
            fr = [B.lstar_rgb(sheet[(k // cols) * h:(k // cols + 1) * h, (k % cols) * w:(k % cols + 1) * w]) for k in range(n)]
            win = max(1, int(round(fps)))   # 1초 창(프레임 수)
            ring = np.zeros((win, h, w), dtype=np.uint8)
            cnt = np.zeros((h, w), dtype=np.int16)
            maxcnt = 0
            max_area = 0.0
            max_mean = 0.0
            for k in range(2 * n):          # 두 바퀴: 이음매(되감기) 포함
                a, b = fr[k % n], fr[(k + 1) % n]
                big = (np.abs(a - b) >= BIG).astype(np.uint8)
                cnt -= ring[k % win]
                ring[k % win] = big
                cnt += big
                maxcnt = max(maxcnt, int(cnt.max()))
                max_area = max(max_area, float(big.sum()) / (B.W * B.H))   # 화면 대비 면적(영역은 일부)
                max_mean = max(max_mean, abs(float(a.sum() - b.sum()) / (B.W * B.H)))
            self.assertLessEqual(maxcnt, 6, "%s: 픽셀이 1초에 큰 전환 %d회 (≤6)" % (f, maxcnt))
            self.assertLessEqual(max_area, 0.10, "%s: 한 스텝 큰 전환 면적 %.3f > 0.10" % (f, max_area))
            self.assertLessEqual(max_mean, 2.0, "%s: 평균 명도 변화 %.2f > 2.0" % (f, max_mean))
        if not found:
            self.skipTest("루프 시트 없음")


if __name__ == "__main__":
    unittest.main(verbosity=2)
