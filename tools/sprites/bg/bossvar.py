"""UIQ2 보스 배경 변형 4종 — 같은 막 far 레이어를 인덱스 공간 LUT(shift_table 방식)로 재조명한다(새 색 0, trip32 안).
far 만 새로 쓰고 mid/near 는 막 기본 세트를 그대로 쓴다(battle_v2 의 far/mid/near 분리 그리기).
  act1_boss  녹아내리는 산성 달 — 달 보라 램프 → lime 램프, 지평선 띠 lime
  act2_boss  밤 사막 — 만화경 노을을 cyan 으로 반전(해 → 달)
  act3_boss  역광 깨진 유리 — 장미창 유리를 magenta_1·orange_1 로(저주 보스의 유일한 마젠타 조명)
  act4_boss  하우스 — 룰렛 magenta/mauve 2색 + 룰렛 둘레 orange_2 점등 띠
    python3 tools/sprites/bg/bossvar.py     (먼저 build_all.py 로 기본 세트가 만들어져 있어야 한다)
"""
import json
import os

import numpy as np

import bglib as B
from bglib import XX, YY

BGDIR = os.path.join(B.ROOT, "assets", "bg")

# slug: (base, title, far 치환표, 사이클 링 덮어쓰기, 추가 워시[(색, 중심x, 중심y, 안쪽 r, 바깥 r, 최대 밀도, 승수)], 워시가 얹히는 바탕 링)
VARIANTS = {
    "act1_boss": ("act1", "1막 보스 — 산성 달",
                  {19: 15, 20: 16, 21: 18, 13: 17, 14: 27, 3: 2, 6: 1}, None, [], B.DEEP),
    "act2_boss": ("act2", "2막 보스 — 밤 사막",
                  {22: 1, 23: 11, 25: 29, 28: 31, 24: 12, 26: 30}, {"kaleido": [12, 30]},
                  [(11, 322, 58, 92, 175, 0.5, 1.1)], B.DEEP2),
    "act3_boss": ("act3", "3막 보스 — 역광 유리",
                  {26: 8, 12: 23, 16: 23}, {"glass": [8, 23]},
                  [], B.DEEP2),
    "act4_boss": ("final", "최종막 보스 — 하우스",
                  {11: 7}, {"roulette": [7, 29]},
                  [(23, 322, 52, 82, 130, 0.32, 1.0)], B.DEEP2),
}


def build(slug):
    base, title, table, rings, washes, ring = VARIANTS[slug]
    meta = json.load(open(os.path.join(BGDIR, "bg_%s.json" % base), encoding="utf-8"))
    far = B.load_layer(os.path.join(BGDIR, "bg_%s_far.png" % base))
    sc = B.Scene(slug, title)
    # act3 은 장미창 둘레 cyan 워시(11)를 orange_1(22, 유리 링 밖)으로 바꿔 역광 톤을 맞춘다
    if slug == "act3_boss":
        far = B.remap(far, {11: 22})
    sc.set("far", far)
    for c in meta["cycles"]:
        sc.cycle(c["name"], "far", c["indices"], c["fps"], c["dir"], c.get("thin", False), c.get("note", ""))
    B.remap_scene(sc, {"far": table}, rings)
    f = sc.layers["far"]
    for color, cx, cy, r0, r1, peak, power in washes:
        B.wash(f, np.isin(f, ring) & (YY < 236), color, B.halo_density(cx, cy, r0, r1, peak, power) * np.clip((126 - YY) / 28.0, 0, 1))  # 정숙 영역(y ≥ 112) 위로만
    if meta.get("wobble"):
        sc.extra["wobble"] = meta["wobble"]
    return sc


def main():
    for slug in VARIANTS:
        m = build(slug).write()
        print(slug, m["color_count"], [(c["name"], c["indices"], c["max_adjacent_dl"]) for c in m["cycles"]])


if __name__ == "__main__":
    main()
