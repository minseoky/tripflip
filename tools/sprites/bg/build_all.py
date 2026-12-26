"""배경 7세트(+맵 4종·실내 2종) 전부 재생성 → assets/bg/. 결정론(시드 고정).
    python3 tools/sprites/bg/build_all.py
이어서: python3 tools/sprites/cyclepreview.py all && python3 tools/sprites/bgmock.py all
        python3 tools/sprites/test_bg.py && python3 tools/sprites/test_flash_safety.py
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import title, act1, act2, act3, final, mapbg, interior  # noqa: E402,F401


def main():
    for name, mod in (("title", title), ("act1", act1), ("act2", act2), ("act3", act3), ("final", final)):
        m = mod.build().write()
        print(name, m["color_count"])
    mapbg.build_all()
    for name, fn in (("booth", interior.booth), ("lounge", interior.lounge)):
        m = fn().write()
        print(name, m["color_count"])


if __name__ == "__main__":
    main()
