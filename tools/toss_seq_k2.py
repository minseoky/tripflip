"""K2: 던지기 전 과정 프레임 시트(out/k2/toss_seq*.png). 시간을 멈추고 한 틱씩 진행해 틱 0·7·20·30·47·55·63·80 을 캡처한다.
사용: docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/toss_seq_k2.py [face=H|T|E] [call=H|T|-] [speed]"""
import base64
import os
import sys
import time
from playwright.sync_api import sync_playwright
sys.path.insert(0, '/w/tools') if os.path.isdir('/w') else sys.path.insert(0, 'tools')
from k2_lib import K2, OUT  # noqa: E402

face = sys.argv[1] if len(sys.argv) > 1 else 'H'
call = sys.argv[2] if len(sys.argv) > 2 else '-'
speed = float(sys.argv[3]) if len(sys.argv) > 3 else 1
name = sys.argv[4] if len(sys.argv) > 4 else f'toss_seq_{face}'

SEQ_JS = """
({ticks, clip, scale, cols, face, call, speed}) => {
  const k = window.__tf.k2;
  const S = k.S;
  k.freeze();
  S.settings = () => ({ fastAnim: speed !== 1, animSpeed: speed, showProb: true });
  if (face) k.force({ face });
  if (call) { S.callSel = call; }
  const inst = S.disp.hand[0].inst;
  const ok = k.throwCoin(inst, { flick: 0 });
  if (!ok) return null;
  const fl = [...S.flights.values()][0];
  const cell = { w: clip.w * scale, h: clip.h * scale + 14 };
  const rows = Math.ceil(ticks.length / cols);
  const out = document.createElement('canvas');
  out.width = cell.w * cols; out.height = cell.h * rows;
  const o = out.getContext('2d');
  o.imageSmoothingEnabled = false;
  o.fillStyle = '#000'; o.fillRect(0, 0, out.width, out.height);
  ticks.forEach((t, i) => {
    while (fl.t < t) k.step(1);
    const c = k.render();
    const cx = (i % cols) * cell.w; const cy = Math.floor(i / cols) * cell.h;
    o.drawImage(c, clip.x, clip.y, clip.w, clip.h, cx, cy + 14, cell.w, cell.h - 14);
    o.fillStyle = '#fff'; o.font = '12px monospace';
    o.fillText('tick ' + fl.t + (fl.landed ? ' (landed)' : ''), cx + 4, cy + 11);
  });
  k.thaw();
  return out.toDataURL('image/png');
}
"""

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True)
    page = ctx.new_page()
    k = K2(page)
    k.boot()
    k.start_battle('SP_glim', 7, 1, 'combat')
    time.sleep(0.5)
    args = {'ticks': [0, 7, 20, 30, 47, 55, 63, 80], 'clip': {'x': 140, 'y': 110, 'w': 210, 'h': 232}, 'scale': 2, 'cols': 4,
            'face': face, 'call': None if call == '-' else call, 'speed': speed}
    url = page.evaluate(SEQ_JS, args)
    if not url:
        print('throw failed', k.state())
    else:
        with open(f'{OUT}/{name}.png', 'wb') as f:
            f.write(base64.b64decode(url.split(',')[1]))
        print('wrote', f'{OUT}/{name}.png')
    print('errors', k.errors[:5])
    b.close()
