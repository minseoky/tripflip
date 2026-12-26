"""K2 시나리오 필름: 배드 트립·가장자리·콜 적중/실패·플립 선택 대기·보스 단계 등을 시간 정지 상태로 틱 단위 캡처한다.
사용: python3 tools/scen_k2.py <시나리오> ; 결과 out/k2/scen_<시나리오>.png
시나리오: bust edge call flip boss house levels"""
import base64
import os
import sys
import time
from playwright.sync_api import sync_playwright
sys.path.insert(0, '/w/tools') if os.path.isdir('/w') else sys.path.insert(0, 'tools')
from k2_lib import K2, OUT  # noqa: E402

SCEN = sys.argv[1] if len(sys.argv) > 1 else 'bust'

RUN_JS = """
({ops, clip, scale, cols, label}) => {
  const k = window.__tf.k2; const S = k.S;
  k.freeze();
  const shots = [];
  const guard = (fn, n) => { let i = 0; while (!fn() && i++ < n) k.step(1); return i < n; };
  const cap = (tag) => {
    const c = k.render();
    const cv = document.createElement('canvas'); cv.width = clip.w; cv.height = clip.h;
    cv.getContext('2d').drawImage(c, clip.x, clip.y, clip.w, clip.h, 0, 0, clip.w, clip.h);
    shots.push({ cv, tag: tag + ' t' + S.tick });
  };
  for (const op of ops) {
    if (op.op === 'throw') {
      guard(() => S.canThrow(), 400);
      const byId = op.id ? S.disp.hand.find((c) => c.id === op.id) : null;
      const inst = byId ? byId.inst : (op.inst || null);
      if (op.face || op.bust !== undefined) k.force({ face: op.face || null, bust: op.bust === undefined ? null : op.bust, inst });
      if (op.call) S.callSel = op.call;
      const ok = k.throwCoin(inst, op.opts || {});
      if (!ok) shots.push({ cv: null, tag: 'THROW FAILED ' + (op.id || '') });
    } else if (op.op === 'untilPending') guard(() => !!S.disp.pending && !S.dir.busy, 900);
    else if (op.op === 'choose') { S.choose(op.index || 0, !!op.skip);
    } else if (op.op === 'settle') guard(() => S.canAct(), 900);
    else if (op.op === 'idle') guard(() => S.canThrow(), 900);
    else if (op.op === 'step') k.step(op.n);
    else if (op.op === 'cashout') { S.cashout(); }
    else if (op.op === 'cap') { for (let i = 0; i < op.n; i++) { cap(op.tag || ''); k.step(op.every); } }
    else if (op.op === 'eval') { new Function('k', 'S', op.code)(k, S); }
    else if (op.op === 'skip') { S.dir.skip(); }
  }
  const cell = { w: clip.w * scale, h: clip.h * scale + 14 };
  const rows = Math.ceil(shots.length / cols);
  const out = document.createElement('canvas'); out.width = cell.w * cols; out.height = cell.h * rows;
  const o = out.getContext('2d'); o.imageSmoothingEnabled = false;
  o.fillStyle = '#000'; o.fillRect(0, 0, out.width, out.height);
  shots.forEach((s, i) => {
    const cx = (i % cols) * cell.w; const cy = Math.floor(i / cols) * cell.h;
    if (s.cv) o.drawImage(s.cv, 0, 0, clip.w, clip.h, cx, cy + 14, cell.w, cell.h - 14);
    o.fillStyle = '#fff'; o.font = '12px monospace'; o.fillText(s.tag, cx + 4, cy + 11);
  });
  k.thaw();
  return { url: out.toDataURL('image/png'), n: shots.length, screen: S.run.screen };
}
"""

FULL = {'x': 0, 'y': 28, 'w': 640, 'h': 250}
MID = {'x': 120, 'y': 28, 'w': 400, 'h': 230}
LOW = {'x': 100, 'y': 120, 'w': 440, 'h': 180}

THROWS3 = [{'op': 'throw', 'face': 'H'}, {'op': 'throw', 'face': 'H'}, {'op': 'throw', 'face': 'T'}, {'op': 'idle'}]

SCENARIOS = {
    'intro': dict(start={'freeze': True}, clip=FULL, scale=1, cols=3, ops=[{'op': 'cap', 'every': 9, 'n': 15, 'tag': 'intro'}]),
    'bossintro': dict(start={'kind': 'boss', 'species': 'SP_moog', 'freeze': True}, clip=FULL, scale=1, cols=3, ops=[{'op': 'cap', 'every': 9, 'n': 15, 'tag': 'boss'}]),
    'houseintro': dict(start={'kind': 'boss', 'act': 4, 'species': 'SP_echo', 'freeze': True}, clip=FULL, scale=1, cols=3, ops=[{'op': 'step', 'n': 30}, {'op': 'cap', 'every': 8, 'n': 12, 'tag': 'house'}]),
    'phase': dict(start={'kind': 'boss', 'act': 4, 'species': 'SP_echo'}, clip=FULL, scale=1, cols=3, ops=[
        {'op': 'eval', 'code': "S.run.battle.enemies[0].hp = 150;"},
        {'op': 'throw', 'face': 'H'}, {'op': 'throw', 'face': 'H'}, {'op': 'throw', 'face': 'H'}, {'op': 'settle'}, {'op': 'cashout'},
        {'op': 'step', 'n': 40}, {'op': 'cap', 'every': 8, 'n': 15, 'tag': 'phase'}]),
    'twins': dict(start={'kind': 'boss', 'act': 2, 'seed': 2, 'species': 'SP_zizi', 'freeze': True}, clip=FULL, scale=1, cols=2, ops=[{'op': 'step', 'n': 110}, {'op': 'cap', 'every': 30, 'n': 4, 'tag': 'twins'}]),
    'choir': dict(start={'kind': 'boss', 'act': 3, 'seed': 1, 'species': 'SP_null', 'freeze': True}, clip=FULL, scale=1, cols=2, ops=[{'op': 'step', 'n': 110}, {'op': 'cap', 'every': 30, 'n': 4, 'tag': 'choir'}]),
    'push': dict(start={'pouch': ['BAS_jab'] * 10}, clip={'x': 0, 'y': 28, 'w': 640, 'h': 332}, scale=1, cols=2, ops=[
        {'op': 'throw', 'face': 'H'}, {'op': 'throw', 'face': 'H'}, {'op': 'throw', 'face': 'T'}, {'op': 'settle'}, {'op': 'step', 'n': 20}, {'op': 'cap', 'every': 1, 'n': 1, 'tag': 'push-ready'},
        {'op': 'throw', 'face': 'H', 'bust': False}, {'op': 'settle'}, {'op': 'throw', 'face': 'H', 'bust': False}, {'op': 'settle'}, {'op': 'step', 'n': 25}, {'op': 'cap', 'every': 1, 'n': 1, 'tag': 'trip7'}]),
    'bust': dict(start={}, clip=MID, scale=1, cols=3, ops=THROWS3 + [{'op': 'step', 'n': 40}, {'op': 'throw', 'face': 'H', 'bust': True}, {'op': 'throw', 'face': 'H', 'bust': True},
        {'op': 'cap', 'every': 8, 'n': 18, 'tag': 'bust'}]),
    'edge': dict(start={}, clip=MID, scale=1, cols=3, ops=[{'op': 'throw', 'face': 'H'}, {'op': 'idle'}, {'op': 'throw', 'face': 'E'}, {'op': 'cap', 'every': 6, 'n': 15, 'tag': 'edge'}]),
    'call': dict(start={}, clip=MID, scale=1, cols=3, ops=[{'op': 'throw', 'face': 'H', 'call': 'H'}, {'op': 'idle'}, {'op': 'throw', 'face': 'H', 'call': 'T'}, {'op': 'cap', 'every': 10, 'n': 15, 'tag': 'call'}]),
    'flip': dict(start={'pouch': ['UNC_blink', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']}, clip=LOW, scale=1, cols=3,
        ops=[{'op': 'throw', 'id': 'BAS_jab', 'face': 'T'}, {'op': 'idle'}, {'op': 'throw', 'id': 'UNC_blink', 'face': 'H'}, {'op': 'untilPending'}, {'op': 'cap', 'every': 8, 'n': 3, 'tag': 'pending'},
             {'op': 'choose', 'index': 0}, {'op': 'cap', 'every': 5, 'n': 9, 'tag': 'flip'}]),
    'retoss': dict(start={'pouch': ['UNC_blink', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']}, clip=LOW, scale=1, cols=3,
        ops=[{'op': 'throw', 'id': 'BAS_jab', 'face': 'T'}, {'op': 'idle'}, {'op': 'throw', 'id': 'UNC_blink', 'face': 'T'}, {'op': 'untilPending'}, {'op': 'cap', 'every': 8, 'n': 3, 'tag': 'pending'},
             {'op': 'choose', 'index': 0}, {'op': 'cap', 'every': 4, 'n': 12, 'tag': 'retoss'}]),
}

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True)
    page = ctx.new_page()
    k = K2(page)
    k.boot()
    sc = SCENARIOS[SCEN]
    k.start_battle(**{'seed': 7, **sc['start']})
    time.sleep(0.4)
    r = page.evaluate(RUN_JS, {'ops': sc['ops'], 'clip': sc['clip'], 'scale': sc['scale'], 'cols': sc['cols'], 'label': SCEN})
    with open(f'{OUT}/scen_{SCEN}.png', 'wb') as f:
        f.write(base64.b64decode(r['url'].split(',')[1]))
    print('wrote', SCEN, r['n'], r['screen'], 'errors', k.errors[:5])
    b.close()
