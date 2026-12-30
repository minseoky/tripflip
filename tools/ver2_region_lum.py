"""VER2: 프레임 연속 PNG 의 한 영역 평균 밝기를 줄로 찍는다(깜빡임 탐지). usage: python3 tools/ver2_region_lum.py x y w h file1 file2 ..."""
import sys
from PIL import Image, ImageStat

x, y, w, h = (int(v) for v in sys.argv[1:5])
for f in sys.argv[5:]:
    im = Image.open(f).convert('L').crop((x, y, x + w, y + h))
    st = ImageStat.Stat(im)
    print(f.split('/')[-1], round(st.mean[0], 1), round(st.stddev[0], 1))
