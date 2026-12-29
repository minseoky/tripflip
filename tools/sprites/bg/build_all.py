"""배경 7세트(+맵 4종·실내 2종) 전부 재생성 → assets/bg/. 결정론(시드 고정).
    python3 tools/sprites/bg/build_all.py
이어서: python3 tools/sprites/cyclepreview.py all && python3 tools/sprites/bgmock.py all
        python3 tools/sprites/test_bg.py && python3 tools/sprites/test_flash_safety.py
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import title, act1, act2, act3, final, mapbg, interior, bossvar  # noqa: E402,F401


def main():
    # title 은 pixelcore 확장 팔레트 세트가 정본이라 여기서 덮어쓰지 않는다(title.py 는 옛 레거시 생성기). UIQ2
    for name, mod in (("act1", act1), ("act2", act2), ("act3", act3), ("final", final)):
        m = mod.build().write()
        print(name, m["color_count"])
    bossvar.main()   # UIQ2: 보스 far 변형 4종(기본 세트 위에 인덱스 치환)
    mapbg.build_all()
    for name, fn in (("booth", interior.booth), ("lounge", interior.lounge)):
        m = fn().write()
        print(name, m["color_count"])


if __name__ == "__main__":
    main()
