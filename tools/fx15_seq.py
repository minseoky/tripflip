"""FX15: 호버 중 코인 회전 캡처 시퀀스 — 앞/뒤 스프라이트가 모두 나타나는지 픽셀 비교.
사용: python3 tools/fx15_seq.py <session> <label> X0 Y0 X1 Y1 [N]   (pt 세션이 이미 해당 화면에 있어야 함. 코인 영역 crop 을 out/fx15/<label>_NN.png 로 저장)
"""
import json, subprocess, sys, os
from PIL import Image
s, label, x0, y0, x1, y1 = sys.argv[1], sys.argv[2], *map(int, sys.argv[3:7])
n = int(sys.argv[7]) if len(sys.argv) > 7 else 14
os.makedirs('out/fx15', exist_ok=True)
crops = []
for i in range(n):
    r = subprocess.run(['tools/pt.sh', s, 'shot'], capture_output=True, text=True).stdout
    p = json.loads(r.strip().splitlines()[-1])['shot']
    c = Image.open(p).convert('RGB').crop((x0, y0, x1, y1))
    c.save(f'out/fx15/{label}_{i:02d}.png')
    crops.append(c)
    subprocess.run(['tools/pt.sh', s, 'wait', '120'], capture_output=True)
w, h = crops[0].size
sheet = Image.new('RGB', (w * min(n, 7), h * ((n + 6) // 7)))
for i, c in enumerate(crops):
    sheet.paste(c, ((i % 7) * w, (i // 7) * h))
sheet.save(f'out/fx15/{label}_sheet.png')
uniq = {c.tobytes() for c in crops}
print('distinct frames', len(uniq), 'of', n)
