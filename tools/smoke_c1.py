"""C1 스모크: Rules v2 전투 한 판 자동 진행 + 위젯(두 버튼·던지기 직전 막대·열기 게이지) 존재/범위 검사 + 서스펜스·터짐·정산 분기.
usage: BASE=http://localhost:8272 python3 tools/smoke_c1.py   (PC 1280×720 → 터치 844×390 순서로 두 번 돈다)
종료 코드 0 = 통과."""
import sys
import time
sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
import c1_lib as L

FAILS = []


def check(cond, msg):
    print(('  ok  ' if cond else '  FAIL ') + msg)
    if not cond:
        FAILS.append(msg)


def inside(r, w=640, h=360):
    return r['x'] >= 0 and r['y'] >= 0 and r['x'] + r['w'] <= w and r['y'] + r['h'] <= h


def run(mode):
    print(f'== {mode} ==')
    vp = {'width': 1280, 'height': 720} if mode == 'pc' else {'width': 844, 'height': 390}
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        kw = {'viewport': vp, 'bypass_csp': True}
        if mode == 'touch':
            kw.update({'has_touch': True, 'is_mobile': True, 'device_scale_factor': 2})
        ctx = b.new_context(**kw)
        page = ctx.new_page()
        c = L.C1(page)
        c.boot()

        def tap(x, y, wait=0.15, card=False):
            if mode == 'touch':
                px, py = c.pt(x, y)
                page.touchscreen.tap(px, py)
                if card:  # FX41: 코인 카드는 더블탭 = 선택(한 번 탭 = 기본 툴팁)
                    time.sleep(0.1)
                    page.touchscreen.tap(px, py)
                time.sleep(wait)
            else:
                c.click(x, y, wait=wait)

        def js(code, arg=None):
            return page.evaluate(code, arg) if arg is not None else page.evaluate(code)

        r = c.start_battle(seed=7, pouch=['BAS_jab'] * 6 + ['BAS_shell'] * 2 + ['BAS_penny'] * 2)
        check(r.get('ok') and r.get('version') == 2, '규칙 v2 전투 시작')
        s = c.state()
        check(s is not None and s['rules'] == 2, '디버그 훅 c1 (rules=2)')
        check(s['heat'] == 0 and s['turn'] == 1, '시작: 열기 0 · 1턴')
        rc = c.rects()
        kinds = {h['kind'] for h in rc['hot']}
        for k in ('throw', 'cashout', 'gauge', 'pile', 'menu'):
            check(k in kinds, f'핫 영역 {k} 존재')
        for k in ('throw', 'cashout'):
            hot = [h for h in rc['hot'] if h['kind'] == k][0]
            check(inside(hot) and hot['h'] >= 40 and hot['w'] >= 40, f'{k} 터치 영역 ≥40 · 화면 안 ({hot["w"]}×{hot["h"]})')
        g = [h for h in rc['hot'] if h['kind'] == 'gauge'][0]
        check(inside(g) and g['x'] >= 156 and g['w'] <= 200, f'열기 게이지 영역 화면 안 {g}')
        check(len(rc['hand']) == 5, f'손 5장 ({len(rc["hand"])})')

        # 코인 선택 → 던지기 직전 막대
        time.sleep(1.2)  # FX16: 화면 전환 뒤 0.4초 입력 잠금 + 손 코인이 제자리에 닿을 때까지
        h0 = rc['hand'][0]
        tap(h0['cx'], h0['cy'], card=True)
        time.sleep(0.3)
        c.move(h0['cx'] + 130, h0['cy'] - 70) if mode == 'pc' else None
        time.sleep(0.2)
        s = c.state()
        check(s['sel'] == h0['inst'], '코인 탭 → 선택')
        ob = c.rects()['oddsBar']
        check(ob is not None and inside(ob) and ob['w'] <= 430, f'던지기 직전 막대 표시·범위 {ob}')
        check(ob is not None and ob['x'] >= 120 and ob['x'] + ob['w'] <= 545, '막대가 플레이어 상태 줄·버튼과 겹치지 않는 x 범위')
        c.shot(f'smoke_{mode}_select')

        # 던지기 버튼
        t = c.rects()['throw']
        tap(t['cx'], t['cy'])
        c.wait_idle()
        time.sleep(0.4)
        s = c.state()
        check(s['table'] == 1 and s['hand'] == 4, '던지기 버튼 → 판 1장 · 손 4장')
        check(0 < s['heat'] <= 3 or s['stats']['jackpots'] == 1, f'열기가 올랐다 ({s["heat"]})')
        check(s['mult'] >= 100 and s['preview']['damage'] + s['preview']['block'] >= 0, f'정산 미리보기 {s["mult"]} {s["preview"]}')

        # 서스펜스: 열기 6 에서 앞면
        js("() => window.__tf.c1.setHeat(6)")
        f = js("(o) => window.__tf.c1.force(o)", {'face': 'H', 'bust': False})
        check(f.get('ok'), '면 고정(H, 안전)')
        c.shot(f'smoke_{mode}_pre_suspense')
        r0 = c.rects()['hand'][0]
        c.drag_up(r0['cx'], r0['cy']) if mode == 'pc' else (tap(r0['cx'], r0['cy'], card=True), tap(c.rects()['throw']['cx'], c.rects()['throw']['cy']))
        seen_susp = False
        t0 = time.time()
        while time.time() - t0 < 6:
            st = c.state()
            if st and st['suspense']:
                seen_susp = True
                c.shot(f'smoke_{mode}_suspense')
                break
            time.sleep(0.03)
        check(seen_susp, '터질 확률 ≥25% → 서스펜스(가장자리 맥동) 구간 진입')
        c.wait_idle()
        time.sleep(0.5)
        check(c.state()['suspense'] is False, '판정 뒤 서스펜스 종료')

        # 터짐 강제
        js("() => window.__tf.c1.setHeat(7)")
        busts0 = c.state()['stats']['busts']
        table0 = c.state()['table']
        f = js("(o) => window.__tf.c1.force(o)", {'face': 'H', 'bust': True})
        r0 = c.rects()['hand'][0]
        if mode == 'pc':
            c.drag_up(r0['cx'], r0['cy'])
        else:
            tap(r0['cx'], r0['cy'], card=True)
            tap(c.rects()['throw']['cx'], c.rects()['throw']['cy'])
        time.sleep(1.4)
        zoom_seen = c.state()['zoom']
        c.wait_idle()
        time.sleep(0.5)
        s = c.state()
        check(s['stats']['busts'] == busts0 + 1, f'터짐 발생 (busts {busts0}→{s["stats"]["busts"]})')
        check(s['realHeat'] == 0 and s['table'] == 0, f'터짐 뒤 열기 0 · 판 비움 (heat {s["realHeat"]}, table {s["table"]}, 이전 {table0})')
        c.shot(f'smoke_{mode}_after_bust')

        # 정산 → 적 턴 → 다음 턴
        turn0 = c.state()['turn']
        for i in range(2):
            r0 = c.rects()['hand'][0]
            js("(o) => window.__tf.c1.force(o)", {'face': 'H', 'bust': False})
            if mode == 'pc':
                c.drag_up(r0['cx'], r0['cy'])
            else:
                tap(r0['cx'], r0['cy'], card=True)
                tap(c.rects()['throw']['cx'], c.rects()['throw']['cy'])
            c.wait_idle()
            time.sleep(0.3)
        cb = c.rects()['cashout']
        tap(cb['cx'], cb['cy'])
        time.sleep(0.6)
        c.wait_idle(60)
        time.sleep(0.5)
        s = c.state()
        check(s is None or s['turn'] > turn0 or s['ending'], f'정산 버튼 → 턴 종료·적 턴·다음 턴 ({turn0}→{s and s["turn"]})')

        # 나머지는 자동 진행(버튼만 눌러서): 던지기 2회 + 정산 반복, 전투가 끝날 때까지
        t0 = time.time()
        n = 0
        while time.time() - t0 < 150:
            st = c.state()
            if st is None or st['screen'] != 'battle' or st['ending']:
                break
            if not st['canThrow']:
                time.sleep(0.2)
                continue
            time.sleep(0.5)  # FX16: 새 손이 제자리에 닿을 때까지(재정렬 중 입력 잠금)
            rc = c.rects()
            if st['hand'] > 0 and st['table'] < 2 and st['heat'] < 4 and n % 5 != 4:
                h = rc['hand'][0]
                tap(h['cx'], h['cy'], card=True)
                tap(rc['throw']['cx'], rc['throw']['cy'])
                n += 1
                c.wait_idle()
            else:
                tap(rc['cashout']['cx'], rc['cashout']['cy'])
                n += 1
                time.sleep(0.4)
                c.wait_idle(60)
            if st['hp'] <= 0:
                break
        time.sleep(2.0)
        sc = js("() => window.__tf.scenes.current() && window.__tf.scenes.current().id")
        check(sc in ('reward', 'runMap', 'result', 'event', 'rest', 'shop'), f'전투 종료 후 화면 이동 ({sc})')

        # 열기 게이지 툴팁(키워드 문구) — 새 전투에서
        c.start_battle(seed=9)
        gx = c.rects()['gauge']
        c.move(gx['x'] + 20, gx['y'] + 40)
        time.sleep(0.9)
        tip = js("() => window.__tf.tipLast ? window.__tf.tipLast.text : ''")
        check('열기' in tip and '터질 확률' in tip, f'게이지 호버 툴팁 ({tip[:30].strip()!r})')
        c.shot(f'smoke_{mode}_gauge_tip')

        # 효과 줄이기: 줌·맥동 없음
        js("() => window.__tf.state.patchSettings({ reduceFx: true })")
        time.sleep(0.2)
        js("() => window.__tf.c1.setHeat(7)")
        js("(o) => window.__tf.c1.force(o)", {'face': 'H', 'bust': True})
        h = c.rects()['hand'][0]
        if mode == 'pc':
            c.drag_up(h['cx'], h['cy'])
        else:
            tap(h['cx'], h['cy'], card=True)
            tap(c.rects()['throw']['cx'], c.rects()['throw']['cy'])
        zooms = []
        t0 = time.time()
        while time.time() - t0 < 4:
            zooms.append(c.state()['zoom'])
            time.sleep(0.05)
        check(max(zooms) == 1, '효과 줄이기: 카메라 줌 없음(1×)')
        js("() => window.__tf.state.patchSettings({ reduceFx: false })")

        # 새로고침 → 이어하기(v2 런 스냅샷 복원)
        c.start_battle(seed=5)
        rr = c.rects()
        tap(rr['hand'][0]['cx'], rr['hand'][0]['cy'], card=True)
        tap(rr['throw']['cx'], rr['throw']['cy'])
        c.wait_idle()
        time.sleep(0.5)
        before = c.state()
        time.sleep(1.5)  # 런 세이브 기록(비동기)이 끝난 뒤 새로고침 — 부하가 높을 때 저장 전에 새로고침하면 이어하기 대상이 없다(FX17)
        page.reload()
        page.wait_for_function('() => window.__tfReady === true', timeout=30000)
        time.sleep(1.5)
        ok = js("async () => { const m = await import('/src/client/resume.js'); return m.resumeRun(window.__tf.ctx); }")
        time.sleep(2.0)
        after = c.state()
        check(ok and after is not None and after['rules'] == 2, '새로고침 → 이어하기로 v2 전투 복귀')
        check(after is not None and after['table'] == before['table'] and after['realHeat'] == before['realHeat'] and after['hand'] == before['hand'], f'이어하기 상태 일치(판 {before["table"]}/{after and after["table"]}, 열기 {before["realHeat"]}/{after and after["realHeat"]})')

        errs = [e for e in c.errors if 'favicon' not in e]
        check(not errs, f'콘솔 오류 없음 {errs[:2]}')
        b.close()


if __name__ == '__main__':
    run('pc')
    run('touch')
    print('FAILS:', len(FAILS))
    for f in FAILS:
        print('  -', f)
    sys.exit(1 if FAILS else 0)
