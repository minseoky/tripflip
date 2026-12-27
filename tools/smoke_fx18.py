"""FX18 스모크: 코인별 피해 산식 툴팁 + 초과 표시. 수줍은 코인(뒤)·네온 잽(뒤)·운세 다트(앞), 열기 7.
사용: bash tools/c1_srv.sh start (8272)  →  docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_fx18.py [BASE] [pc|touch]
캡처: out/fx18/*.png"""
import os
import sys
import time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8272'
MODE = sys.argv[2] if len(sys.argv) > 2 else 'pc'
os.environ['BASE'] = BASE
sys.path.insert(0, '/w/tools') if os.path.isdir('/w') else sys.path.insert(0, 'tools')
import c1_lib as L  # noqa: E402

OUT = '/w/out/fx18' if os.path.isdir('/w') else os.path.abspath('out/fx18')
os.makedirs(OUT, exist_ok=True)
L.OUT = OUT
VP = {'width': 1280, 'height': 720} if MODE == 'pc' else {'width': 844, 'height': 390}
checks = []


def check(name, ok, extra=''):
    checks.append(bool(ok))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  {extra}' if extra else ''), flush=True)


with sync_playwright() as pw:
    b = pw.chromium.launch()
    kw = {'viewport': VP, 'bypass_csp': True}
    if MODE == 'touch':
        kw.update({'has_touch': True, 'is_mobile': True, 'device_scale_factor': 2})
    page = b.new_context(**kw).new_page()
    c = L.C1(page)
    c.boot()
    js = page.evaluate

    def setup(hp):
        c.start_battle(seed=7, pouch=['UNC_void_coin', 'BAS_jab', 'GLM_fortune_dart', 'BAS_shell', 'BAS_penny'])
        time.sleep(0.8)
        for cid, face in [('UNC_void_coin', 'T'), ('BAS_jab', 'T'), ('GLM_fortune_dart', 'H')]:
            hand = c.rects()['hand']
            h = next(x for x in hand if x['id'] == cid)
            js("(o) => window.__tf.c1.force(o)", {'face': face, 'bust': False, 'inst': h['inst']})
            c.drag_up(h['cx'], h['cy'])
            c.wait_idle()
            time.sleep(0.3)
        js("(n) => window.__tf.c1.setHeat(n)", 7)
        js("(hp) => { const S = window.__tf.c1.S; for (const b of [S.real, S.run.battle]) for (const e of b.enemies) { e.hp = hp; e.maxHp = Math.max(e.maxHp, hp); } for (const e of S.disp.enemies) e.hp = hp; for (const b of [S.real, S.run.battle]) b.enemies.slice(1).forEach((e) => { e.hp = 0; e.alive = false; }); S.targetId = S.real.enemies[0].instId; S.refreshPreview(); }", hp)
        time.sleep(0.5)

    def tip_text():
        return js("() => { const S = window.__tf.c1.S; return JSON.stringify([...S.previewMap.values()].map(p => ({ d: p.damage, o: p.over, w: p.wouldDamage, base: p.calc && p.calc.base }))); }")

    for tag, hp in [('normal', 300), ('over', 14)]:
        setup(hp)
        print(tag, tip_text())
        lines = js("""async () => { const m = await import('/src/client/battle/v2/model.js'); const S = window.__tf.c1.S;
          return [...S.previewMap.values()].map((p) => m.coinFormulaLines(p, { name: 'x', face: 'T' }).join('|')); }""")
        check(f'{tag}: 산식 줄', all('열기 배수' in l or '지금 정산하면' in l for l in lines), str(lines)[:120])
        if tag == 'over':
            check('over: 마지막 코인 초과 문구', '초과' in lines[2] and '원래 20' in lines[2])
        c.move(5, 5)
        time.sleep(0.4)
        c.shot(f'{MODE}_{tag}_table')
        tb = c.rects()['table']
        for i, t in enumerate(tb[:3]):
            if MODE == 'touch':
                px, py = c.pt(t['x'] + 16, t['y'] + 16)
                page.mouse.move(px, py)
                page.mouse.down()  # 길게 누르기 = 툴팁
                time.sleep(0.2)
            else:
                c.move(t['x'] + 16, t['y'] + 16)
            time.sleep(0.6)
            c.shot(f'{MODE}_{tag}_tip{i}')
            if MODE == 'touch':
                page.mouse.up()
        c.move(300, 240)  # 합계 줄 호버
        time.sleep(0.8)
        c.shot(f'{MODE}_{tag}_settle')
        c.move(5, 5)
        time.sleep(0.2)
    print('PASS' if all(checks) else 'checks', len(checks), 'errors', c.errors[:3])
    b.close()
