"""C1 캡처: v2 전투 화면 핵심 장면을 out/c1/*.png 로 남긴다.
usage: python3 tools/c1_shots.py [pc|touch] [장면 이름…]"""
import sys
import time
sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
import c1_lib as L

MODE = sys.argv[1] if len(sys.argv) > 1 else 'pc'
ONLY = set(sys.argv[2:])
VP = {'width': 1280, 'height': 720} if MODE == 'pc' else {'width': 844, 'height': 390}


def want(name):
    return not ONLY or name in ONLY


def tag(n):
    return f'{MODE}_{n}'


with sync_playwright() as pw:
    b = pw.chromium.launch()
    kw = {'viewport': VP, 'bypass_csp': True}
    if MODE == 'touch':
        kw.update({'has_touch': True, 'is_mobile': True, 'device_scale_factor': 2})
    ctx = b.new_context(**kw)
    page = ctx.new_page()
    c = L.C1(page)
    c.boot(tutorial='explain' in ONLY)

    def fresh(seed=7, pouch=None, hp=None, kind='combat', act=1, species='SP_glim'):
        r = c.start_battle(seed=seed, pouch=pouch, hp=hp, kind=kind, act=act, species=species)
        time.sleep(0.8)
        return r

    def js(code, arg=None):
        return page.evaluate(code, arg) if arg is not None else page.evaluate(code)

    def force(face=None, bust=None, inst=None):
        return js("(o) => window.__tf.c1.force(o)", {'face': face, 'bust': bust, 'inst': inst})

    def set_heat(n):
        return js("(n) => window.__tf.c1.setHeat(n)", n)

    def throw(inst=None):
        return js("(i) => window.__tf.c1.throwCoin(i)", inst)

    def frz():
        js("() => window.__tf.c1.freeze()")

    def thaw():
        js("() => window.__tf.c1.thaw()")

    def step(n):
        js("(n) => window.__tf.c1.step(n)", n)

    if want('explain'):
        js("() => window.__tf.state.patchSettings({ tutorialHints: true, tutorialSeen: {} })")
        fresh()
        time.sleep(1.6)
        c.shot(tag('12_explain_intent'))
        print(js("() => window.__tf.explain.card()"))
        js("() => window.__tf.state.patchSettings({ tutorialHints: false })")

    if want('carry'):
        fresh(pouch=['BAS_shell'] * 6 + ['BAS_jab'] * 4)
        set_heat(6)
        h = c.rects()['hand'][0]
        c.drag_up(h['cx'], h['cy'])
        c.wait_idle()
        r = c.rects()
        c.click(r['cashout']['cx'], r['cashout']['cy'])
        time.sleep(0.5)
        c.wait_idle(60)
        time.sleep(0.6)
        c.move(420, 100)
        h = c.rects()['hand'][0]
        force('H', False)
        c.drag_up(h['cx'], h['cy'])
        c.wait_idle()
        time.sleep(0.5)
        c.move(420, 100)
        c.shot(tag('13_carry'))
        print(c.state()['heat'], c.state()['turn'])

    if want('first'):
        fresh()
        c.shot(tag('01_first'))

    if want('select'):
        fresh()
        h = c.rects()['hand'][0]
        c.click(h['cx'], h['cy'])
        c.move(h['cx'] + 120, h['cy'] - 40)  # 툴팁이 막대를 가리지 않는 위치로 커서 이동
        time.sleep(0.3)
        c.shot(tag('02_select'))

    if want('toss'):
        fresh()
        force('H', False)
        h = c.rects()['hand'][0]
        c.drag_up(h['cx'], h['cy'])
        c.wait_idle()
        time.sleep(0.4)
        c.move(400, 120)
        c.shot(tag('03_after_toss'))

    if want('suspense'):
        fresh(pouch=['BAS_jab'] * 8 + ['BAS_shell', 'BAS_penny'])
        set_heat(6)
        force('H', False)
        frz()
        throw(None)
        for i, n in enumerate([20, 14, 12, 12, 12, 10]):
            step(n)
            time.sleep(0.12)
            c.shot(tag(f'04_suspense_{i}'))
            print('suspense step', i, c.state()['suspense'], c.state()['tick'])
        thaw()
        c.wait_idle()

    if want('bust'):
        fresh(pouch=['BAS_jab'] * 8 + ['BAS_shell', 'BAS_penny'])
        set_heat(5)
        h = c.rects()['hand'][0]
        force('H', False)
        c.drag_up(h['cx'], h['cy'])  # 판에 한 장 올려 두고
        c.wait_idle()
        time.sleep(0.5)
        h = c.rects()['hand'][0]
        set_heat(7)
        force('H', True)
        frz()
        throw(None)
        for i, n in enumerate([70, 24, 6, 8, 10, 14, 20]):
            step(n)
            time.sleep(0.12)
            c.shot(tag(f'05_bust_{i}'))
        thaw()
        c.wait_idle()
        time.sleep(0.5)
        c.shot(tag('05_bust_after'))

    if want('cashout'):
        fresh(pouch=['BAS_jab'] * 8 + ['BAS_shell', 'BAS_penny'])
        for k in range(3):
            force('H', False)
            h = c.rects()['hand'][0]
            c.drag_up(h['cx'], h['cy'])
            c.wait_idle()
            time.sleep(0.3)
        c.move(400, 120)
        time.sleep(0.5)
        c.shot(tag('06_table3'))
        r = c.rects()
        frz()
        c.click(r['cashout']['cx'], r['cashout']['cy'], wait=0.05)
        step(2)
        for i, n in enumerate([20, 14, 14, 20, 30]):
            step(n)
            time.sleep(0.12)
            c.shot(tag(f'07_cashout_{i}'))
        thaw()
        c.wait_idle()
        time.sleep(0.5)
        c.shot(tag('07_enemy_turn_done'))

    if want('big'):
        fresh(pouch=['BAS_jab'] * 8 + ['BAS_shell', 'BAS_penny'])
        set_heat(6)
        for k in range(2):
            force('H', False)
            h = c.rects()['hand'][0]
            js("() => 1")
            c.drag_up(h['cx'], h['cy'])
            c.wait_idle()
            time.sleep(0.3)
        r = c.rects()
        frz()
        c.click(r['cashout']['cx'], r['cashout']['cy'], wait=0.05)
        for i, n in enumerate([10, 12, 14, 16, 18, 20, 24, 24, 40]):
            step(n)
            time.sleep(0.12)
            c.shot(tag(f'08_big_{i}'))
        thaw()
        c.wait_idle()

    if want('status'):
        fresh(kind='elite', act=2, pouch=['BAS_jab'] * 8 + ['GLM_star_chart', 'COM_laser_lollipop'])
        js("""() => { const S = window.__tf.c1.S; S.disp.player.statuses = { strength: 2, spikes: 3, blessed: 2, weak: 1, vulnerable: 2, melt: 3, jinx: 1, ember: 2 }; S.disp.player.block = 7; for (const e of S.disp.enemies) { e.statuses = { weak: 1, vulnerable: 2, strength: 2 }; e.block = 5; } }""")
        h = c.rects()['hand'][0]
        c.click(h['cx'], h['cy'])
        c.move(30, 262)
        time.sleep(0.8)
        c.shot(tag('09_status_tip'))
        c.move(560, 160)
        time.sleep(0.4)
        c.shot(tag('09_status_row'))

    if want('pending'):
        fresh(pouch=['UNC_blink'] * 3 + ['BAS_jab'] * 7)
        h = c.rects()['hand']
        jab = [x for x in h if x['id'] == 'BAS_jab'][0]
        force('H', False, jab['inst'])
        c.drag_up(jab['cx'], jab['cy'])
        c.wait_idle()
        time.sleep(0.4)
        h = c.rects()['hand']
        k = [x for x in h if x['id'] == 'UNC_blink'][0]
        force('T', False, k['inst'])
        c.drag_up(k['cx'], k['cy'])
        time.sleep(2.2)
        c.move(420, 100)
        time.sleep(0.4)
        c.shot(tag('10_pending'))
        print(c.state()['pending'])

    if want('defeat'):
        fresh(hp=1, pouch=['BAS_shell'] * 10)
        r = c.rects()
        c.click(r['cashout']['cx'], r['cashout']['cy'])
        for i in range(8):
            time.sleep(0.8)
            sc = js("() => window.__tf.scenes.current().id")
            c.shot(tag(f'11_defeat_{i}_{sc}'))
            if sc == 'result':
                break

    print('errors:', c.errors[:10])
    b.close()
