"""FX65 스모크/캡처: 코인별 타격 연출. 배정된 모든 원형·톤을 한 번씩 재생해 콘솔 오류 0·프레임 시간을 재고, 원형×단계마다 시작/중간/끝 3프레임을 캡처한다.
usage: bash tools/fx65_srv.sh start
       docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/smoke_fx65.py [BASE] [pc|touch] [mode] [fx,fx,...] [tone]
       python3 tools/fx65_sheet.py [pc|touch] [shots|group|boss]      (호스트: 자르기·시트 합성 — 컨테이너엔 PIL 이 없다)
  mode: shots(기본: 원형×4단계 3프레임 → out/fx65/raw + hit_<원형>_<단계>.png) | all(전체 순회: 오류·프레임 시간) | group(3마리 묶음) | boss(보스 단독)
캡처 방식: scenes.update·fx.update 를 멈추고 연출 틱을 직접 돌린다 — 프레임이 결정적이다."""
import json
import os
import sys
import time

sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
from fx41_lib import S

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://127.0.0.1:8360')
ARGS = [a for a in sys.argv[1:] if not a.startswith('http')]
VP = ARGS[0] if ARGS else 'pc'
MODE = ARGS[1] if len(ARGS) > 1 else 'shots'
ONLY = ARGS[2].split(',') if len(ARGS) > 2 and ARGS[2] != '-' else None
TONE = ARGS[3] if len(ARGS) > 3 else None
OUT = '/w/out/fx65'
LEVELS = ['small', 'normal', 'big', 'crit']
TABLE = json.load(open('/w/data/v2/hit_fx.json'))
FX = [k for k in TABLE['archetypes'] if k != 'default']
ENC = ['EN_slime_slot', 'EN_spore_puff', 'EN_drip_bat']
META = {'shots': []}

SETUP = """
const tf = window.__tf; const c1 = tf.c1; const S = c1.S;
window.__fx65 = { fxp: tf.ctx.fx, S, dir: S.dir, ups: tf.ctx.fx.update.bind(tf.ctx.fx) };
c1.freeze(); tf.ctx.fx.update = () => {}; tf.ctx.fx.clear();
return S.disp.enemies.filter((e) => e.alive).map((e) => e.instId);
"""


def boot(page, touch, boss=False):
    s = S(page, touch, BASE, OUT, 'x')
    s.boot()
    s.js("const m = await import('/src/client/explain/schedule.js'); const tf = __ua.tf();"
         " for (const id of ['firstBattle', 'secondBattle']) { tf.ctx.state.patchSettings(m.hintSeenPatch(tf.ctx.state.settings, id)); }")
    kind = 'boss' if boss else 'combat'
    act = 1 if boss else 2
    enc = '' if boss else f".map.nodes.find((x) => x.type === 'combat').encounter = {ENC!r}"
    s.js(f"await __ua.newRun({{act: {act}}}); __ua.tf().ctx.state.run{enc}; await __ua.node('{kind}', {{keep: true}}); await __ua.sleep(2500);")
    for _ in range(20):
        if page.evaluate("() => window.__tf.c1 ? window.__tf.c1.rects().hand.length : 0"):
            break
        time.sleep(0.5)
    page.evaluate("() => window.__tf.c1.skip()")
    time.sleep(0.8)
    ids = page.evaluate('() => {' + SETUP + '}')
    return s, ids


def tick(page, n=1):
    if n > 0:
        page.evaluate(f"() => {{ const f = window.__fx65; for (let i = 0; i < {n}; i++) {{ window.__tf.c1.step(1); f.ups(); }} }}")


def play(page, fx, tone, level, targets, extra=None):
    spec = {'fx': fx, 'tone': tone, 'level': level, 'targets': targets, 'pitch': 0, 'hit': {'i': 0, 'n': 1}, 'reactions': True}
    spec.update(extra or {})
    return page.evaluate("(spec) => { const f = window.__fx65; f.fxp.clear(); const h = f.dir.hitfxGet(); const r = h.play(spec); return r ? { length: r.length, sfx: r.sfx.map((s) => s.name) } : null; }", spec)


def shot(s, name, **info):
    """전체 화면을 raw 에 저장하고 자르기 정보를 기록한다(자르기·시트 합성은 호스트의 tools/fx65_sheet.py)."""
    os.makedirs(f'{OUT}/raw', exist_ok=True)
    path = f'{OUT}/raw/{VP}_{name}.png'
    s.page.screenshot(path=path)
    META['shots'].append({'file': os.path.basename(path), **info})


def life_ms(page, length):
    """재생 한 번의 update+render 평균(ms/틱) — 640×360 스크래치 캔버스에 그린다."""
    return page.evaluate("""(n) => {
      const f = window.__fx65; const g = new OffscreenCanvas(640, 360).getContext('2d');
      const t0 = performance.now();
      for (let i = 0; i < n; i++) { f.ups(); window.__tf.ctx.fx.render(g); }
      return (performance.now() - t0) / n; }""", length)


def run():
    with sync_playwright() as pw:
        br = pw.chromium.launch()
        touch = VP == 'touch'
        w, h = (844, 390) if touch else (1280, 720)
        ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch, bypass_csp=True)
        page = ctx.new_page()
        s, ids = boot(page, touch, boss=(MODE == 'boss'))
        errs = s.errs
        print('enemies', ids)
        rect = page.evaluate('() => window.__ua.canvasRect()')
        fxs = ONLY or FX
        if MODE == 'all':
            rows = []
            for fx in fxs:
                for tone in TABLE['archetypes'][fx]['tones']:
                    if fx == 'chaos' and tone == 'pick':
                        continue
                    for lv in LEVELS:
                        r = play(page, fx, tone, lv, [{'id': ids[0]}])
                        if not r:
                            errs.append(f'play null {fx}.{tone}.{lv}')
                            continue
                        cold = life_ms(page, r['length'])
                        r = play(page, fx, tone, lv, [{'id': ids[0]}])
                        warm = life_ms(page, r['length'])
                        rows.append((warm, cold, f'{fx}.{tone}.{lv}'))
            rows.sort(reverse=True)
            n = max(1, len(rows))
            print(f'원형·톤·단계 {len(rows)} 재생 / 예외·콘솔 오류 {len(errs)}')
            print('프레임 시간 ms/틱(update+render) 따뜻한 상위:', [(round(a, 3), c) for a, _, c in rows[:6]])
            print('평균(따뜻)', round(sum(a for a, _, _ in rows) / n, 4), '최대(따뜻)', round(rows[0][0], 3), '최대(차가운)', round(max(c for _, c, _ in rows), 3))
        elif MODE == 'group':
            tg = [{'id': i} for i in ids]
            for fx in fxs:
                tone = TONE or TABLE['archetypes'][fx]['tones'][0]
                r = play(page, fx, tone, 'big', tg)
                if not r:
                    continue
                prev = 0
                for k, t in enumerate((2, max(3, r['length'] // 2), max(4, r['length'] - 3))):
                    tick(page, t - prev)
                    prev = t
                    shot(s, f'group_{fx}_{k}', kind='group', fx=fx, lv='big', row=0, col=k, cx=488, cy=160, w=300, h=160)
                tick(page, 40)
        elif MODE == 'boss':
            for fx in fxs:
                tone = TONE or TABLE['archetypes'][fx]['tones'][0]
                for j, lv in enumerate(('normal', 'crit')):
                    play(page, fx, tone, lv, [{'id': ids[0]}])
                    tick(page, 2)
                    shot(s, f'boss_{fx}_{lv}_0', kind='boss', fx=fx, lv=lv, row=j, col=0, cx=500, cy=160, w=200, h=170)
                    tick(page, 6)
                    shot(s, f'boss_{fx}_{lv}_1', kind='boss', fx=fx, lv=lv, row=j, col=1, cx=500, cy=160, w=200, h=170)
                    tick(page, 40)
        else:
            for fx in fxs:
                tone = TONE or TABLE['archetypes'][fx]['tones'][0]
                for i, lv in enumerate(LEVELS):
                    r = play(page, fx, tone, lv, [{'id': ids[0]}])
                    if not r:
                        continue
                    L = r['length']
                    prev = 0
                    for k, t in enumerate([1, 3, min(6, L - 1), min(12, L - 1)]):
                        tick(page, t - prev)
                        prev = t
                        shot(s, f'{fx}_{tone}_{lv}_{k}', kind='shots', fx=fx, tone=tone, lv=lv, row=i, col=k, cx=392 if len(ids) > 1 else 500, cy=168, w=132, h=140)
                    tick(page, 40)
                print(fx, tone, 'ok')
        with open(f'{OUT}/raw/{VP}_{MODE}.json', 'w') as f:
            json.dump({'rect': rect, 'shots': META['shots']}, f)
        print('errors', errs[:5])
        br.close()
    return 1 if errs else 0


if __name__ == '__main__':
    os.makedirs(f'{OUT}/raw', exist_ok=True)
    sys.exit(run())
