"""UIQ5: out/uiq5/shots 의 pixel_*/clean_* 를 before_*/after_* 로 복사."""
import os, shutil
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
S = os.path.join(ROOT, 'out', 'uiq5', 'shots')
for f in sorted(os.listdir(S)):
    for a, b in (('pixel_', 'before_'), ('clean_', 'after_')):
        if f.startswith(a):
            rest = f[len(a):]
            m, _, sc = rest.partition('_')
            shutil.copy(os.path.join(S, f), os.path.join(ROOT, 'out', 'uiq5', f'{b}{sc[:-4]}_{m}.png'))
print('ok')
