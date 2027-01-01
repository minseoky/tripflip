#!/usr/bin/env python3
"""INTRO4B 임시: C7–C8 프레임의 보라 계열 비율을 게이트(255–330°)와 넓은 지각 범위(230–330°)로 비교, 바탕 포함/제외."""
import numpy as np, colorsys, sys
from PIL import Image
def stats(f):
    a = np.asarray(Image.open(f'out/intro4b/frames/f_{f:04d}.png').convert('RGB'), dtype=np.float32) / 255
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mx, mn = a.max(2), a.min(2); v = mx; s = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
    d = np.maximum(mx - mn, 1e-6)
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    chroma = (s > 0.12) & (v > 0.08)
    bg = (v < 0.2) & (h > 240) & (h < 290)   # 게임 바탕 #120a2a 계열
    n = a.shape[0] * a.shape[1]
    gate = chroma & (h >= 255) & (h <= 330)
    wide = chroma & (h >= 230) & (h <= 330)
    print(f'f{f}: 유채색 {chroma.mean()*100:.1f}% | 보라 255–330°: 전체 {gate.mean()*100:.1f}%, 바탕 제외 {(gate & ~bg).sum()/max((~bg).sum(),1)*100:.1f}% | 230–330°: 전체 {wide.mean()*100:.1f}%, 바탕 제외 {(wide & ~bg).sum()/max((~bg).sum(),1)*100:.1f}% | 바탕 픽셀 {bg.mean()*100:.1f}%')
for f in (1201, 1260, 1300, 1428, 1499, 850, 1000):
    stats(f)
