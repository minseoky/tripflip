"""K8 스모크: 키워드 즉시 설명 — 전투 손패 코인 호버(툴팁+키워드 패널)·적 의도/상태 아이콘·길게 누르기(터치)·도움말 키워드 탭·코인 상세·유물/도감.
사용: STORE_DIR=out/qa_store_k8 PORT=8239 COOKIE_SECURE=false node src/server/server.js &
      docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_k8.py [BASE_URL] [pc|mobile]
캡처: out/k8/*.png (논리 640x360 을 2배)."""
import os
import sys
import time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8239'
WHICH = sys.argv[2] if len(sys.argv) > 2 else 'pc'
os.environ['BASE'] = BASE
sys.path.insert(0, '/w/tools') if os.path.isdir('/w') else sys.path.insert(0, 'tools')
from k2_lib import K2  # noqa: E402
import k2_lib  # noqa: E402

OUT = '/w/out/k8' if os.path.isdir('/w') else os.path.abspath('out/k8')
os.makedirs(OUT, exist_ok=True)
k2_lib.OUT = OUT

checks = []


def check(name, ok, extra=''):
    checks.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  {extra}' if extra else ''), flush=True)


POUCH = ['CAR_claw', 'COM_glow_worm', 'GLM_oracle_eye', 'ZIZ_spark_chain', 'UNC_acid_rain', 'COM_dizzy_disc', 'UNC_prophecy', 'COM_hype_horn']


def run(tag, vp, touch):
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport=vp, bypass_csp=True, device_scale_factor=1, has_touch=touch, is_mobile=touch)
        page = ctx.new_page()
        k = K2(page)
        k.boot()
        # 전투: 키워드가 든 코인 + 유물
        r = k.start_battle('SP_glim', 7, 1, 'combat', pouch=POUCH, items=['ITM_trip_candy', None, None], relics=['REL_flip_glove', 'REL_hot_sauce'])
        check(f'{tag} 전투 시작', True, str(r))
        time.sleep(0.6)
        rc = k.rects()
        page.evaluate("() => { const S = window.__tf.k2.S; S.disp.enemies[0].statuses = { vulnerable: 2, melt: 3, strength: 1 }; S.disp.player.statuses = { ...S.disp.player.statuses, jinx: 2, hype: 1, tilt: 1 }; }")
        time.sleep(0.3)
        for i, c in enumerate(rc['hand'][:5]):
            k.move(c['cx'] - 14, c['cy'] - 14)
            time.sleep(0.05)
            k.move(c['cx'], c['cy'])
            time.sleep(0.55)
            k.crop(f'{tag}_hand{i}', 0, 0, 640, 360, 2)
        # 상세(오래 보면 긴 설명)
        c = rc['hand'][0]
        k.move(c['cx'], c['cy'])
        time.sleep(1.1)
        k.crop(f'{tag}_hand0_detail', 0, 0, 640, 360, 2)
        # 의도·유물·소모품
        e = rc['enemies'][0]
        for name, (x, y) in [('intent', (e['cx'] - 6, 92)), ('relic0', (rc['relics'][0]['cx'], rc['relics'][0]['cy'])), ('relic1', (rc['relics'][1]['cx'], rc['relics'][1]['cy'])), ('item0', (rc['items'][0]['cx'], rc['items'][0]['cy']))]:
            k.move(x - 20, y - 20)
            time.sleep(0.05)
            k.move(x, y)
            time.sleep(0.6)
            k.crop(f'{tag}_{name}', 0, 0, 640, 360, 2)
        # 상태 아이콘(적 발 아래·플레이어 머리 위 줄)
        ex = e['cx']
        for name, (x, y) in [('status_e', (ex - 10, 262)), ('status_e2', (ex + 11, 262))]:
            k.move(x - 6, y - 6)
            time.sleep(0.05)
            k.move(x, y)
            time.sleep(0.6)
            k.crop(f'{tag}_{name}', 0, 0, 640, 360, 2)
        px = page.evaluate("() => { const S = window.__tf.k2.S; return null; }")
        if touch:
            # 길게 누르기(터치): 코인·유물·적 의도 → 툴팁 + 키워드 패널
            page.evaluate("() => window.__tf.scenes.dispatchInput({ type: 'pointermove', x: 5, y: 5, button: 0, pointerType: 'touch' })")
            for name, (x, y) in [('lp_hand0', (rc['hand'][0]['cx'], rc['hand'][0]['cy'])), ('lp_hand3', (rc['hand'][3]['cx'], rc['hand'][3]['cy'])),
                                 ('lp_relic1', (rc['relics'][1]['cx'], rc['relics'][1]['cy'])), ('lp_intent', (e['cx'] - 6, 92))]:
                page.evaluate("([x, y]) => window.__tf.scenes.dispatchInput({ type: 'pointerdown', x, y, button: 0, pointerType: 'touch' })", [x, y])
                time.sleep(0.9)
                k.shot(f'{tag}_{name}')
                page.evaluate("([x, y]) => window.__tf.scenes.dispatchInput({ type: 'pointerup', x, y, button: 0, pointerType: 'touch' })", [x, y])
                time.sleep(0.3)
        print('errors', k.errors[:5])
        check(f'{tag} 콘솔 에러 0', not [x for x in k.errors if not x.startswith('Failed to load resource')], str(k.errors[:3]))
        b.close()


GO_JS = """
async ({kind, seed, pouch, relics, eventId, up}) => {
  const tf = window.__tf; const ctx = tf.ctx;
  const rr = await import('/src/shared/run.js');
  const nav = await import('/src/client/nav.js');
  let { run } = rr.createRun(ctx.content, { seed, speciesId: 'SP_glim', dose: 0 });
  if (pouch) run.pouch = { ...run.pouch, cards: pouch.map((id, i) => ({ inst: 'k' + (i + 1), id, up: up && up[i] ? { H: 1, T: 0 } : { H: 0, T: 0 }, merged: false })), nextInst: pouch.length + 1 };
  if (relics) { for (const r of relics) { const g = rr.gainRelic(ctx.content, run, r); run = g.run; } }
  const n = run.map.nodes.find((x) => x.type === kind);
  if (!n) return { ok: false, why: 'no node ' + kind };
  run.map.start.push(n.id);
  const r = rr.dispatchRun(ctx.content, run, { type: 'selectNode', node: n.id });
  run = r.run;
  if (eventId && run.event) run = { ...run, event: { ...run.event, id: eventId } };
  ctx.state.commitRun(run);
  tf.scenes.go(nav.sceneForRunScreen(run.screen), r.battleEvents ? { events: r.battleEvents } : undefined);
  return { ok: true, screen: run.screen, event: run.event || null };
}
"""

HELP_TAB_JS = """() => { for (const u of window.__tf.ctx.debugUis || []) for (const w of u.widgets()) if (w.type === 'tabs' && w.items.some((i) => i.id === 'keywords')) { w.active = 2; w.onChange('keywords', 2, w); } }"""


def run_screens(tag, vp, touch):
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport=vp, bypass_csp=True, device_scale_factor=1, has_touch=touch, is_mobile=touch)
        page = ctx.new_page()
        k = K2(page)
        k.boot()

        def go(kind, **kw):
            args = {'kind': kind, 'seed': 11, 'pouch': POUCH, 'relics': ['REL_hot_sauce', 'REL_flip_glove'], 'eventId': None, 'up': None}
            args.update(kw)
            r = page.evaluate(GO_JS, args)
            time.sleep(1.2)
            return r

        r = go('shop')
        check(f'{tag} 상점 진입', r.get('ok'), str(r))
        time.sleep(0.8)
        k.shot(f'{tag}_shop')
        for i, (x, y) in enumerate([(207, 80), (277, 80), (347, 80), (417, 80), (580, 75), (200, 190), (370, 190), (285, 236), (460, 236)]):
            k.move(x, y)
            time.sleep(0.5)
            k.shot(f'{tag}_shop_h{i}')
        r = go('event', eventId='EV_tarot_slug')
        check(f'{tag} 이벤트 진입', r.get('ok'), str(r))
        time.sleep(1.5)
        for i in range(3):
            k.click(320, 200)
            time.sleep(0.3)
        k.move(300, 262)
        time.sleep(0.6)
        k.shot(f'{tag}_event')
        r = go('rest')
        time.sleep(1.0)
        k.shot(f'{tag}_rest')
        # 코인 상세·유물 목록·도감
        go('rest')
        page.evaluate("() => window.__tf.scenes.push('coinDetail', { coinId: 'CAR_claw' })")
        time.sleep(0.9)
        k.shot(f'{tag}_coindetail')
        page.evaluate("() => window.__tf.scenes.pop(null)")
        page.evaluate("() => window.__tf.scenes.push('coinDetail', { coinId: 'GLM_oracle_eye' })")
        time.sleep(0.9)
        k.shot(f'{tag}_coindetail2')
        page.evaluate("() => window.__tf.scenes.pop(null)")
        page.evaluate("() => window.__tf.scenes.push('relicView', { tab: 'relic', select: 1 })")
        time.sleep(0.9)
        k.shot(f'{tag}_relicview')
        page.evaluate("() => window.__tf.scenes.pop(null)")
        page.evaluate("() => window.__tf.scenes.push('pouchView', {})")
        time.sleep(0.9)
        k.move(50, 110)
        time.sleep(0.1)
        k.move(58, 112)
        time.sleep(0.5)
        k.shot(f'{tag}_pouch')
        page.evaluate("() => window.__tf.scenes.pop(null)")
        page.evaluate("() => window.__tf.scenes.push('codex')")
        time.sleep(1.0)
        k.shot(f'{tag}_codex')
        k.click(30, 120)
        time.sleep(0.5)
        k.shot(f'{tag}_codex_sel')
        page.evaluate("() => window.__tf.scenes.pop()")
        # 보상(전투 승리 후)
        go('combat')
        time.sleep(1.5)
        page.evaluate("() => window.__tf.autoWin()")
        time.sleep(2.0)
        k.shot(f'{tag}_reward')
        k.move(200, 150)
        time.sleep(0.6)
        k.shot(f'{tag}_reward_h')
        page.evaluate("() => window.__tf.scenes.push('help')")
        time.sleep(0.8)
        page.evaluate(HELP_TAB_JS)
        time.sleep(0.6)
        k.shot(f'{tag}_help_kw')
        k.click(200, 100)
        time.sleep(0.3)
        k.shot(f'{tag}_help_kw_sel')
        for i in range(4):
            page.evaluate("() => window.__tf.scenes.dispatchInput({ type: 'wheel', x: 300, y: 150, dy: 100 })")
            time.sleep(0.1)
        time.sleep(0.3)
        k.shot(f'{tag}_help_kw_scroll')
        print('errors', k.errors[:5])
        check(f'{tag} 화면 콘솔 에러 0', not [x for x in k.errors if not x.startswith('Failed to load resource')], str(k.errors[:3]))
        b.close()


def main():
    cfgs = {'pc': ('pc', {'width': 1280, 'height': 720}, False), 'mobile': ('mobile', {'width': 844, 'height': 390}, True)}
    for key in (['pc', 'mobile'] if WHICH == 'all' else [WHICH]):
        tag, vp, touch = cfgs[key]
        if os.environ.get('K8_ONLY') != 'screens':
            run(tag, vp, touch)
        if os.environ.get('K8_ONLY') != 'battle':
            run_screens(tag, vp, touch)
    bad = [n for n, ok in checks if not ok]
    print(f'{len(checks) - len(bad)}/{len(checks)} 통과')
    sys.exit(1 if bad else 0)


main()
