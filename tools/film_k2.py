"""K2: 정산·적 턴 필름 스트립(out/k2/film_*.png). 시간을 멈추고 N 틱마다 캡처한다.
사용: python3 tools/film_k2.py [species] [act] [kind] [tosses] [every] [frames] [name]"""
import base64
import os
import sys
import time
from playwright.sync_api import sync_playwright
sys.path.insert(0, '/w/tools') if os.path.isdir('/w') else sys.path.insert(0, 'tools')
from k2_lib import K2, OUT  # noqa: E402

species = sys.argv[1] if len(sys.argv) > 1 else 'SP_glim'
act = int(sys.argv[2]) if len(sys.argv) > 2 else 1
kind = sys.argv[3] if len(sys.argv) > 3 else 'combat'
tosses = int(sys.argv[4]) if len(sys.argv) > 4 else 4
every = int(sys.argv[5]) if len(sys.argv) > 5 else 14
frames = int(sys.argv[6]) if len(sys.argv) > 6 else 12
name = sys.argv[7] if len(sys.argv) > 7 else f'film_{species}_{act}_{kind}'

JS = """
({tosses, every, frames, clip, scale, cols, face, hp}) => {
  const k = window.__tf.k2; const S = k.S;
  k.freeze();
  if (hp) { S.run.hp = hp; S.run.battle.player.hp = hp; S.disp.player.hp = hp; }
  const guard = (fn, n) => { let i = 0; while (!fn() && i++ < n) k.step(1); return i < n; };
  for (let i = 0; i < tosses; i++) {
    guard(() => S.canThrow(), 400);
    if (face) k.force({ face });
    if (!k.throwCoin(null, {})) break;
  }
  guard(() => S.canAct(), 600);
  const before = S.preview;
  S.cashout();
  const cell = { w: clip.w * scale, h: clip.h * scale + 14 };
  const rows = Math.ceil(frames / cols);
  const out = document.createElement('canvas');
  out.width = cell.w * cols; out.height = cell.h * rows;
  const o = out.getContext('2d'); o.imageSmoothingEnabled = false;
  o.fillStyle = '#000'; o.fillRect(0, 0, out.width, out.height);
  for (let i = 0; i < frames; i++) {
    const c = k.render();
    const cx = (i % cols) * cell.w; const cy = Math.floor(i / cols) * cell.h;
    o.drawImage(c, clip.x, clip.y, clip.w, clip.h, cx, cy + 14, cell.w, cell.h - 14);
    o.fillStyle = '#fff'; o.font = '12px monospace';
    o.fillText('+' + (i * every) + ' tick ' + S.tick, cx + 4, cy + 11);
    k.step(every);
  }
  k.thaw();
  return { url: out.toDataURL('image/png'), screen: S.run.screen };
}
"""

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True)
    page = ctx.new_page()
    k = K2(page)
    k.boot()
    k.start_battle(species, 7, act, kind)
    time.sleep(0.4)
    args = {'tosses': tosses, 'every': every, 'frames': frames, 'clip': {'x': 0, 'y': 28, 'w': 640, 'h': 250}, 'scale': 1, 'cols': 3, 'face': 'H' if len(sys.argv) > 8 and sys.argv[8] == 'H' else None, 'hp': int(sys.argv[9]) if len(sys.argv) > 9 else 0}
    r = page.evaluate(JS, args)
    with open(f'{OUT}/{name}.png', 'wb') as f:
        f.write(base64.b64decode(r['url'].split(',')[1]))
    print('wrote', name, r['screen'], 'errors', k.errors[:5])
    b.close()
