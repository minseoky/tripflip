"""K13 스모크: HUD 재배치(플레이어 체력 = 캐릭터 머리 위) + 유물 줄 한계 제거(+N → 유물 트레이).
사용: STORE_DIR=out/qa_store_k13 PORT=8245 COOKIE_SECURE=false node src/server/server.js &
      docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_k13.py [BASE_URL] [pc|land|port|all]
캡처: out/k13/*.png"""
import json
import os
import sys
import time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8245'
WHICH = sys.argv[2] if len(sys.argv) > 2 else 'all'
os.environ['BASE'] = BASE
sys.path.insert(0, '/w/tools') if os.path.isdir('/w') else sys.path.insert(0, 'tools')
import k2_lib  # noqa: E402
from k2_lib import K2  # noqa: E402

ROOT = '/w' if os.path.isdir('/w') else os.path.abspath('.')
OUT = f'{ROOT}/out/k13'
os.makedirs(OUT, exist_ok=True)
k2_lib.OUT = OUT

VPS = {'pc': ({'width': 1280, 'height': 720}, False), 'land': ({'width': 844, 'height': 390}, True), 'port': ({'width': 390, 'height': 844}, True)}
checks = []


def check(name, ok, extra=''):
    checks.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  {extra}' if extra else ''), flush=True)


RELICS = [r['id'] for r in json.load(open(f'{ROOT}/data/relics.json'))['relics'] if r.get('kind') != 'boss']
POUCH = ['CAR_claw', 'COM_glow_worm', 'GLM_oracle_eye', 'ZIZ_spark_chain', 'UNC_acid_rain', 'COM_dizzy_disc', 'UNC_prophecy', 'COM_hype_horn']

GO_JS = """
async ({kind, seed, relics}) => {
  const tf = window.__tf; const ctx = tf.ctx;
  const rr = await import('/src/shared/run.js');
  const nav = await import('/src/client/nav.js');
  let { run } = rr.createRun(ctx.content, { seed, speciesId: 'SP_glim', dose: 0 });
  for (const r of relics) { const g = rr.gainRelic(ctx.content, run, r); run = g.run; }
  if (kind === 'map') { ctx.state.commitRun(run); tf.scenes.go('runMap'); return { ok: true, n: run.relics.length }; }
  const n = run.map.nodes.find((x) => x.type === kind);
  if (!n) return { ok: false, why: 'no node ' + kind };
  run.map.start.push(n.id);
  const r = rr.dispatchRun(ctx.content, run, { type: 'selectNode', node: n.id });
  run = r.run;
  ctx.state.commitRun(run);
  tf.scenes.go(nav.sceneForRunScreen(run.screen), r.battleEvents ? { events: r.battleEvents } : undefined);
  return { ok: true, screen: run.screen, n: run.relics.length };
}
"""


def disp(page, ev):
    page.evaluate("(e) => window.__tf.scenes.dispatchInput(e)", ev)


def tap(page, x, y):
    for t in ('pointerdown', 'pointerup'):
        disp(page, {'type': t, 'x': x, 'y': y, 'button': 0, 'pointerType': 'touch'})
        time.sleep(0.05)


def go_pointer(k, touch, x, y):
    if touch:
        disp(k.page, {'type': 'pointermove', 'x': x, 'y': y, 'button': 0, 'pointerType': 'touch'})
    else:
        k.move(x, y)


def battle_part(tag, k, touch):
    for n in (5, 16, 30):
        r = k.start_battle('SP_glim', 7, 1, 'combat', pouch=POUCH, items=['ITM_trip_candy', None, None], relics=RELICS[:n])
        check(f'{tag} 전투 시작 유물 {n}', r.get('ok'), str(r))
        time.sleep(0.8)
        k.shot(f'{tag}_b{n}')
        if n == 5:
            # 피격: 턴 종료 → 적 공격 → 체력바 고스트·팝업을 프레임별로
            rc = k.rects()
            k.click(rc['cashout']['cx'], rc['cashout']['cy'])
            for i in range(10):
                time.sleep(0.3)
                if i in (3, 5, 7):
                    k.shot(f'{tag}_b5_hit{i}')
            k.wait_idle(timeout=20)
            continue
        fit = 14
        mx, my = 88 + fit * 26 + 12, 14
        if touch:
            tap(k.page, mx, my)
        else:
            k.move(mx - 30, my + 40)
            time.sleep(0.1)
            k.move(mx, my)
        time.sleep(0.5)
        k.shot(f'{tag}_b{n}_tray')
        # 트레이 칸 호버 → 툴팁
        cx, cy = 90 + 28 * 3 + 12, 46 + 12
        if touch:
            tap(k.page, cx, cy)
        else:
            k.move(cx, cy)
        time.sleep(0.6)
        k.shot(f'{tag}_b{n}_tray_tip')
        if n == 30:
            cx2, cy2 = 90 + 28 * 11 + 12, 46 + 28 * 2 + 12
            if touch:
                tap(k.page, cx2, cy2)
            else:
                k.move(cx2, cy2)
            time.sleep(0.6)
            k.shot(f'{tag}_b30_tray_tip_last')
        # 바깥 클릭/탭으로 닫기 + 아래 입력이 막혔는지
        if touch:
            tap(k.page, 560, 120)
        else:
            k.move(560, 300)
        time.sleep(0.3)
        k.shot(f'{tag}_b{n}_closed')


def hp_part(tag, k):
    r = k.start_battle('SP_glim', 7, 1, 'combat', pouch=POUCH, items=[None, None, None], relics=RELICS[:3])
    time.sleep(0.8)
    k.page.evaluate("() => { const S = window.__tf.k2.S; S.disp.player.block = 12; S.disp.player.hp = 31; S.disp.player.statuses = { ...S.disp.player.statuses, jinx: 2, hype: 1 }; }")
    time.sleep(2.0)
    k.shot(f'{tag}_block_lowhp')
    k.move(100, 112)
    time.sleep(0.8)
    k.shot(f'{tag}_hp_tip')
    k.move(176, 112)
    time.sleep(0.8)
    k.shot(f'{tag}_block_tip')
    for cid in ('block', 'heal'):
        ok = k.page.evaluate("(i) => window.__tf.explain && window.__tf.explain.force ? window.__tf.explain.force(i) : false", cid)
        time.sleep(0.9)
        k.shot(f'{tag}_explain_{cid}')
        k.page.keyboard.press('Enter')
        time.sleep(0.4)
    # 튜토리얼 전투: 의도 단계(체력 하이라이트)
    k.page.evaluate("() => window.__tf.scenes.go('battle', { tutorial: true })")
    time.sleep(3.0)
    for i in range(3):
        k.shot(f'{tag}_tut{i}')
        k.page.keyboard.press('Enter')
        time.sleep(0.9)


def run_part(tag, k, touch):
    for kind in ('map', 'shop', 'rest', 'event', 'combat'):
        for n in (4, 16):
            r = k.page.evaluate(GO_JS, {'kind': kind, 'seed': 11, 'relics': RELICS[:n]})
            if kind == 'combat':
                time.sleep(1.5)
                k.page.evaluate('() => window.__tf.autoWin()')
                time.sleep(2.2)
                kind_name = 'reward'
            else:
                kind_name = kind
            time.sleep(3.2 if kind_name == 'map' else 1.8)
            if kind_name == 'reward':
                k.page.evaluate("(ids) => { const c = window.__tf.ctx; c.state.run = { ...c.state.run, relics: ids }; }", RELICS[:n])
            k.shot(f'{tag}_{kind_name}_{n}')
            check(f'{tag} {kind_name} {n}', r.get('ok'), str(r))
            if n == 16:
                fit = 14
                mx, my = 84 + fit * 26 + 12, 15
                if touch:
                    tap(k.page, mx, my)
                else:
                    k.move(mx - 30, my + 60)
                    time.sleep(0.1)
                    k.move(mx, my)
                time.sleep(0.5)
                k.shot(f'{tag}_{kind_name}_{n}_tray')
                cx, cy = 80 + 28 * 2 + 12, 32 + 6 + 12 + 12
                if touch:
                    tap(k.page, cx, cy)
                else:
                    k.move(cx, cy)
                time.sleep(0.6)
                k.shot(f'{tag}_{kind_name}_{n}_tray_tip')
                k.page.keyboard.press('Escape')
                time.sleep(0.3)
                k.shot(f'{tag}_{kind_name}_{n}_esc')


def one(name):
    vp, touch = VPS[name]
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport=vp, bypass_csp=True, device_scale_factor=1, has_touch=touch, is_mobile=touch)
        page = ctx.new_page()
        k = K2(page)
        k.boot()
        battle_part(name, k, touch)
        if name == 'pc':
            hp_part(name, k)
        run_part(name, k, touch)
        errs = [x for x in k.errors if not x.startswith('Failed to load resource')]
        check(f'{name} 콘솔 에러 0', not errs, str(errs[:3]))
        b.close()


for w in (['pc', 'land', 'port'] if WHICH == 'all' else [WHICH]):
    one(w)
bad = [n for n, ok in checks if not ok]
print(f'{len(checks) - len(bad)}/{len(checks)} 통과', bad)
sys.exit(1 if bad else 0)
