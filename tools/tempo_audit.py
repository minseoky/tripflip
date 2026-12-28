"""FX25 템포 감사: 프레임(틱) 단위로 전투를 봇이 "가장 빨리" 진행하며 입력 불가 시간·연출 합계를 잰다.
usage: BASE=http://localhost:8291 python3 tools/tempo_audit.py [label] [speed]   (docker: lunch-pw:1, -v /home/agent/work/tripflip:/w)
결과: out/fx25/tempo_<label>.json + 표 출력. 연출 시계를 freeze/step(1) 으로 한 틱씩 돌려 결정론적이다(1틱 = 1/60초).
- lock  = 토스를 던진 순간부터 다음 토스를 던질 수 있게 될 때까지(입력 불가) 틱
- cashLock = 마지막 토스부터 정산을 누를 수 있게 될 때까지
- settle = 정산을 누른 순간부터 (적 턴 포함) 다시 입력 가능해질 때까지
- fx = 연출이 진행 중인 틱 합계(dir.busy · 비행 · 잠금) = 봇이 지연 없이 행동할 때의 순수 연출 시간
"""
import json
import os
import sys
import time
sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
import c1_lib as L

LABEL = sys.argv[1] if len(sys.argv) > 1 else 'before'
SPEED = float(sys.argv[2]) if len(sys.argv) > 2 else 1
OUTDIR = '/w/out/fx25' if os.path.isdir('/w') else os.path.abspath('out/fx25')
os.makedirs(OUTDIR, exist_ok=True)

BOT_JS = """
async ({maxTicks, perTurn}) => {
  const c = window.__tf.c1; const S = c.S;
  c.freeze();
  const prof = {};
  { // 이벤트 종류별 연출 틱(가장 바깥 doEvent/doToss/doCashout 만): 어디가 두꺼운지 본다
    const d = S.dir; const proto = Object.getPrototypeOf(d);
    let depth = 0;
    for (const name of ['doEvent', 'doToss', 'doCashout']) {
      const orig = d[name];
      d[name] = function* (a, b) {
        const key = name === 'doEvent' ? a.t : name;
        const t0 = S.tick; const own = depth === 0; depth++;
        try { return yield* orig.call(this, a, b); } finally { depth--; if (own || name !== 'doEvent') { prof[key] = (prof[key] || 0) + (S.tick - t0); } }
      };
    }
  }
  const rec = { tosses: 0, cashouts: 0, total: 0, fx: 0, intro: 0, lock: [], cashLock: [], settle: [], kinds: [], ended: null };
  let turnTosses = 0, lastThrow = -1, mode = 'intro', cashStart = -1, introDone = false;
  const busy = () => S.dir.busy || S.flights.size > 0 || S.resolving || S.overlay.melting || S.overlay.speaking;
  for (let n = 0; n < maxTicks; n++) {
    if (S.run.screen !== 'battle' || S.ending) { rec.ended = S.run.outcome || S.run.screen; break; }
    // 정산이 끝나 다시 던질 수 있게 된 첫 틱 = 정산+적 턴 길이(행동보다 먼저 잰다)
    if (mode === 'cash' && cashStart >= 0 && S.canThrow() && !S.dir.busy && !S.resolving) { rec.settle.push(n - cashStart); cashStart = -1; mode = 'toss'; }
    if (S.overlay.speaking) S.overlay.endSpeech();
    // 행동 결정(지연 없이 가능한 첫 틱)
    if (S.disp.pending && !S.dir.busy) { S.choose(0); }
    else if (S.canThrow() && S.disp.hand.length && !S.disp.pending) {
      const real = S.real;
      const stop = turnTosses >= perTurn || real.player.heat >= 4 || S.disp.table.length >= 6;
      if (!introDone) { introDone = true; rec.intro = n; }
      if (!stop) {
        const c0 = S.disp.hand.find((h) => S.handInfo(h.inst).ok);
        if (c0) {
          if (lastThrow >= 0 && mode === 'toss') rec.lock.push(n - lastThrow);
          const ok = S.throwCoin(c0.inst, {});
          if (ok) { rec.tosses++; turnTosses++; lastThrow = n; mode = 'toss'; }
        } else if (S.canAct()) { /* 던질 코인 없음 → 아래 정산 */ }
      }
    }
    if (introDone && S.canAct() && !S.disp.pending && S.real && S.real.phase === 'toss') {
      const real = S.real;
      const stop = turnTosses >= perTurn || real.player.heat >= 4 || S.disp.table.length >= 6 || !S.disp.hand.some((h) => S.handInfo(h.inst).ok);
      if (stop) {
        if (lastThrow >= 0) rec.cashLock.push(n - lastThrow);
        cashStart = n; rec.cashouts++;
        S.cashout(); turnTosses = 0; mode = 'cash'; lastThrow = -1;
      }
    }
    if (busy()) rec.fx++;
    c.step(1);
    rec.total++;
  }
  c.thaw();
  rec.hpEnd = S.run.hp;
  rec.prof = prof;
  return rec;
}
"""

CASES_ALL = [
    ('combat1', dict(seed=7, act=1, kind='combat')),
    ('combat2', dict(seed=11, act=1, kind='combat')),
    ('combat3', dict(seed=21, act=2, kind='combat')),
    ('elite', dict(seed=7, act=1, kind='elite')),
    ('boss', dict(seed=7, act=1, kind='boss')),
]

PROF = {}
ONLY = os.environ.get('ONLY')
CASES = [c for c in CASES_ALL if not ONLY or c[0] in ONLY.split(',')]


def stats(a):
    if not a:
        return {'n': 0}
    s = sorted(a)
    return {'n': len(a), 'mean': round(sum(a) / len(a), 1), 'median': s[len(s) // 2], 'p90': s[min(len(s) - 1, int(len(s) * 0.9))], 'max': s[-1]}


with sync_playwright() as pw:
    b = pw.chromium.launch()
    ctx = b.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True)
    page = ctx.new_page()
    c = L.C1(page)
    c.boot()
    page.evaluate("(sp) => window.__tf.state.patchSettings({ fastAnim: sp > 1, animSpeed: sp })", SPEED)
    if os.environ.get('LEGACY'):  # FX25 이전 동작 재현: 반복 압축·조기 입력 해제 끔(tuning.emphasis 덮어쓰기)
        page.evaluate("() => { const r = window.__tf.ctx.raw2; r.tuning = r.tuning || {}; r.tuning.emphasis = { ...(r.tuning.emphasis || {}), repeat: [100], enemyRepeat: [100], releasePct: 100 }; }")
    out = {'label': LABEL, 'speed': SPEED, 'cases': {}}
    for name, kw in CASES:
        r = c.start_battle(species='SP_glim', **kw)
        if not r.get('ok'):
            out['cases'][name] = {'err': r}
            continue
        time.sleep(0.5)
        rec = page.evaluate(BOT_JS, {'maxTicks': 6000, 'perTurn': 3})
        out['cases'][name] = rec
        for k2, v2 in rec.get('prof', {}).items():
            PROF[k2] = PROF.get(k2, 0) + v2
        print(name, 'tosses', rec['tosses'], 'total', rec['total'], 'fx', rec['fx'], 'ended', rec['ended'], 'lock', stats(rec['lock']), 'cashLock', stats(rec['cashLock']), 'settle', stats(rec['settle']))
        # 다음 케이스를 위해 새 페이지 상태로
        page.evaluate("() => { const c = window.__tf.c1; if (c) c.thaw(); }")
    agg = {'lock': [], 'cashLock': [], 'settle': []}
    tot = {'tosses': 0, 'total': 0, 'fx': 0}
    for rec in out['cases'].values():
        if 'err' in rec:
            continue
        for k in agg:
            agg[k] += rec[k]
        for k in tot:
            tot[k] += rec[k]
    out['agg'] = {k: stats(v) for k, v in agg.items()}
    out['tot'] = tot
    print('AGG', json.dumps(out['agg']), json.dumps(tot))
    out['prof'] = PROF
    print('PROF', json.dumps(dict(sorted(PROF.items(), key=lambda kv: -kv[1])[:14]), ensure_ascii=False))
    json.dump(out, open(f'{OUTDIR}/tempo_{LABEL}.json', 'w'), ensure_ascii=False, indent=1)
    b.close()
