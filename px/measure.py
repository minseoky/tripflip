"""test_bg.py 의 정숙 영역 기준으로 PNG(RGB) 한 장을 잰다: python3 px/measure.py <png>"""
import sys
import numpy as np
from PIL import Image


def lstar(rgb):
    c = rgb / 255.0
    c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    y = 0.2126 * c[..., 0] + 0.7152 * c[..., 1] + 0.0722 * c[..., 2]
    return np.where(y > 0.008856, 116 * np.cbrt(y) - 16, 903.3 * y)


def bc(L, y0, y1, x0, x1):
    a = L[y0:y1, x0:x1]
    dx = np.abs(np.diff(a, axis=1)) >= 14
    dy = np.abs(np.diff(a, axis=0)) >= 14
    return (dx.sum() + dy.sum()) / float(dx.size + dy.size)


L = lstar(np.array(Image.open(sys.argv[1]).convert("RGB")).astype(float))
print("floor p95 %.1f (<=27)  contrast %.3f (<=.03)" % (np.percentile(L[244:], 95), bc(L, 244, 360, 0, 640)))
for n, (y0, y1, x0, x1) in {"player": (112, 238, 32, 160), "table": (150, 228, 160, 352), "enemies": (112, 238, 340, 640)}.items():
    z = L[y0:y1, x0:x1]
    print("%-8s median %.1f (<=14) p90 %.1f (<=22) >45 %.3f (<=.03) contrast %.3f (<=.06)" % (n, np.median(z), np.percentile(z, 90), (z > 45).mean(), bc(L, y0, y1, x0, x1)))
top = L[26:130]
print("top >55 share %.3f (>=.04)" % (top > 55).mean())
