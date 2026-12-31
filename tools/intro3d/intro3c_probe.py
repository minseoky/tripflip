"""INTRO3C 진단: 프레임마다 평균 휘도(BT.709, 0..255)·trip32 일치율·색 구성 상위·보라 비율(바탕·글림 제외) 한 줄씩.
usage: python3 tools/intro3d/intro3c_probe.py out/intro3/c/probe/f_*.png
"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from seam_check import load640, stats

for p in sys.argv[1:]:
    a = load640(p)
    s = stats(a)
    top = ' '.join(f"{h}:{v:.1f}" for h, v in s['top'][:6])
    print(f"{os.path.basename(p)} L={s['luma']:.1f} pal={s['pal_exact']*100:.2f}% pm_nobg={s['pm_nobg']*100:.1f}% pm_nobg_noglim={s['pm_nobg_noglim']*100:.1f}% hue={s['hue_purple']*100:.1f}% | {top}")
