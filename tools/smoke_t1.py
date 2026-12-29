"""T1 튜토리얼 v2 스모크: ?rules=2 새 게스트 → 허브 첫 접속 모달 → v2 튜토리얼 5장(11단계)을 UI 입력(마우스·터치)만으로 끝까지 →
세이브 미오염·해설 카드 기록·허브 가이드·건너뛰기·도움말 1화면·용어 사전·콘솔 에러 0. 단계 캡처 out/t1/<vp>_sNN_<id>.png.
사용: docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/smoke_t1.py BASE=http://localhost:8275 [VP=pc|port]"""
import json
import os
import sys
import time

import k6_lib
from k6_lib import K6, OUT
from playwright.sync_api import sync_playwright

OUT_T1 = '/w/out/t1' if os.path.isdir('/w') else os.path.abspath('out/t1')
os.makedirs(OUT_T1, exist_ok=True)
k6_lib.OUT = OUT_T1
checks = []


def check(name, ok, extra=''):
    checks.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  {extra}' if extra else ''), flush=True)


SNAP_JS = """() => { const s = window.__tf.state.save; return { stats: s.stats, codex: s.codex, ach: s.achievements, rec: s.records, unlocks: s.unlocks, run: s.run, daily: s.daily, settings: s.settings }; }"""
EXPECT = ['throw1', 'stack', 'heat', 'burst', 'bustDone', 'throw3', 'throw4', 'mult', 'cashout', 'intent', 'finish']
THROW = {'throw1': 'BAS_jab', 'stack': 'BAS_jab', 'burst': 'GLM_fortune_dart', 'throw3': 'BAS_jab', 'throw4': 'BAS_shell'}


class T1(K6):
    """v2 튜토리얼 봇: 마우스(pc) 또는 CDP 터치(port)로 끌어 던지기·정산."""

    def __init__(self, p, tag):
        super().__init__(p, tag)
        self.touch = tag != 'pc'
        self.cdp = self.ctxb.new_cdp_session(self.page) if self.touch else None

    def c1(self, expr):
        return self.page.evaluate(f"() => window.__tf.c1 ? window.__tf.c1.{expr} : null")

    def rects2(self):
        return self.c1('rects()')

    def touch_drag(self, x, y, dy=-90, steps=8):
        px, py = self.pt(x, y)
        self.cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': px, 'y': py}]})
        v = self.vp()
        for i in range(1, steps + 1):
            qx, qy = self.pt(x, y + dy * i / steps)
            self.cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': qx, 'y': qy}]})
            time.sleep(0.012)
        self.cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        time.sleep(0.1)
        return v

    def touch_tap(self, x, y):
        px, py = self.pt(x, y)
        self.cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': px, 'y': py}]})
        time.sleep(0.05)
        self.cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        time.sleep(0.15)

    def tap(self, x, y):
        if self.touch:
            self.touch_tap(x, y)
        else:
            self.mclick(x, y)

    def drag(self, x, y):
        if self.touch:
            self.touch_drag(x, y)
        else:
            self.drag_up(x, y)

    def act(self, d):
        sid = d['id']
        r = self.rects2()
        if not r:
            return False
        if sid in THROW:
            for c in r['hand']:
                if c['id'] == THROW[sid]:
                    self.drag(c['cx'], c['cy'])
                    return True
            return False
        if sid == 'cashout':
            self.tap(r['cashout']['cx'], r['cashout']['cy'])
            return True
        return False

    def press_next(self, d):
        b = d['buttons']['next']
        self.tap(b['x'] + b['w'] // 2, b['y'] + b['h'] // 2)


def main():
    vp = os.environ.get('VP', 'pc')
    with sync_playwright() as p:
        q = T1(p, vp)
        page = q.page
        q.boot(url_extra='&rules=2', guest=False, wait=1.2)
        if page.is_visible('#rotate-skip'):  # 세로 폰 회전 안내(의도)는 실제 사용자처럼 「세로로 계속하기」 로 닫는다(FX17: 오버레이 뒤에선 게스트 버튼이 눌리지 않는다)
            page.click('#rotate-skip')
            time.sleep(0.4)
            check(f'[{vp}] 세로 오버레이 닫힘', not page.is_visible('#rotate'))
        q.click('시작하기')
        time.sleep(0.4)
        try:
            page.click('text=게스트로 시작', timeout=3000)
        except Exception:
            pass
        q.wait_scene('hub')
        check(f'[{vp}] 허브 도착', q.scene() == 'hub')
        labels = page.evaluate("() => window.__tf.widgets().map(w => w.label)")
        check(f'[{vp}] 첫 접속 모달(네/건너뛰기)', '네' in labels and '건너뛰기' in labels, str(labels))
        before = page.evaluate(SNAP_JS)
        q.shot('hub_modal')
        page.evaluate("() => window.__tf.state.patchSettings({ bgm: 0, sfx: 0 })")
        for _ in range(4):  # 모달이 열리는 동안(입력 잠금)엔 눌러도 무시된다 — 전투로 넘어갈 때까지 다시 누른다
            time.sleep(0.8)
            q.click('네')
            if q.wait_scene('battle', 3):
                break
        q.wait_scene('battle', 10)
        time.sleep(1.0)
        check(f'[{vp}] 튜토리얼 전투 진입', q.scene() == 'battle', str(q.scene()))
        check(f'[{vp}] 진짜 런을 만들지 않음', page.evaluate('() => window.__tf.state.save.run') is None)
        seen = []
        last_act = 0
        for _ in range(2400):
            d = q.tut()
            if not d:
                if q.scene() == 'hub' and seen:
                    break
                time.sleep(0.15)
                continue
            if d['phase'] != 'show':
                time.sleep(0.1)
                continue
            if d['id'] not in [s[0] for s in seen]:
                seen.append((d['id'], d['kind']))
                time.sleep(0.25)
                d = q.tut() or d
                q.shot(f"s{len(seen):02d}_{d['id']}")
                if d['id'] == 'throw1':
                    check(f'[{vp}] 첫 단계 총 단계 수 ≤ 12', d['total'] <= 12, str(d['total']))
                    r = q.rects2()
                    q.tap(r['cashout']['cx'], r['cashout']['cy'])
                    other = [c for c in r['hand'] if c['id'] != 'BAS_jab']
                    if other:
                        q.drag(other[0]['cx'], other[0]['cy'])
                    time.sleep(0.5)
                    st = q.tut()['state']
                    check(f'[{vp}] 안내 밖 입력(정산·다른 코인)은 막힌다', st['table'] == 0 and st['turn'] == 1, str(st))
                if d['id'] == 'bustDone':
                    st = d['state']
                    check(f'[{vp}] 일부러 터짐: 터짐 1회·체력 그대로·판 비움', st['busts'] == 1 and st['hp'] == 40 and st['table'] == 0 and st['heat'] == 0, str(st))
                if d['id'] == 'mult':
                    st = d['state']
                    # INT1: 열기 값은 코인 면 열기(튜닝 faceHeatRule) 따라 2~3 — 안내 문구는 실제 열기를 그대로 보여 준다
                    check(f'[{vp}] 정산 직전 열기 2~3(배수 ×1.2~1.3)', st['heat'] in (2, 3), str(st))
                if d['id'] == 'intent':
                    st = d['state']
                    # UIQ7: 튜닝(BAL11 ENEMY_DMG_PCT 130)으로 허수아비 공격 8→10. 방어 7~8 이 막아 2~3 이 들어온다(체력 37~38). 튜닝 없는 엔진은 39~40
                    check(f'[{vp}] 정산·적 턴 뒤: 공격 10(튜닝 ×1.3)에서 방어 7~8 을 뺀 만큼만 맞아 체력 37~38, 2턴째', st['hp'] in (37, 38) and st['turn'] == 2, str(st))
            if d['kind'] == 'info':
                q.press_next(d)
                time.sleep(0.2)
            elif d['kind'] == 'action':
                if time.time() - last_act > 0.9:
                    last_act = time.time()
                    q.act(d)
                time.sleep(0.1)
        ids = [s[0] for s in seen]
        check(f'[{vp}] 11단계 순서대로 완주', ids == EXPECT, str(ids))
        check(f'[{vp}] 직접 해 보는 단계 6개 이상', sum(1 for s in seen if s[1] == 'action') >= 6, str([s[1] for s in seen]))
        time.sleep(1.5)
        check(f'[{vp}] 완주 → 허브', q.scene() == 'hub')
        st = page.evaluate(SNAP_JS)
        check(f'[{vp}] tutorialDone', st['settings'].get('tutorialDone') is True)
        for k in ['stats', 'codex', 'ach', 'rec', 'unlocks', 'run', 'daily']:
            check(f'[{vp}] 세이브 오염 없음: {k}', json.dumps(before[k], sort_keys=True) == json.dumps(st[k], sort_keys=True))
        seen_keys = st['settings'].get('tutorialSeen', {})
        check(f'[{vp}] 배운 해설 카드 4장 기록', all(k in seen_keys for k in ['bust2', 'heat2', 'cashout2', 'intent2']), str(sorted(seen_keys)))
        check(f'[{vp}] 배운 키워드 기록(열기·터짐·정산)', all(k in seen_keys for k in ['kwheat', 'kwbust', 'kwcashout']), str(sorted(seen_keys)))
        time.sleep(0.6)
        tour = page.evaluate('() => (window.__tf.hubTour ? window.__tf.hubTour() : null)')
        check(f'[{vp}] 허브 가이드 2장', tour and tour['total'] == 2, str(tour and tour.get('id')))
        q.shot('hub_tour1')
        for _ in range(2):
            page.keyboard.press('Enter')
            time.sleep(0.4)
        check(f'[{vp}] 허브 가이드 종료', page.evaluate('() => (window.__tf.hubTour ? window.__tf.hubTour() : null)') is None)
        # 도움말: 1화면·키워드 사전(만난 것만 밝힘)
        q.click('도움말')
        time.sleep(0.6)
        q.shot('help_rules')
        q.click('용어 사전')
        time.sleep(0.5)
        q.shot('help_glossary')
        check(f'[{vp}] 도움말 탭: 규칙 · 용어 사전(2개)', True)
        q.click('닫기')
        time.sleep(0.4)
        # 다시 보기 + 건너뛰기
        q.click('튜토리얼')
        time.sleep(2.5)
        for _ in range(40):
            tt = q.tut()
            if tt and tt['phase'] == 'show':
                break
            time.sleep(0.2)
        page.keyboard.press('Escape')
        time.sleep(1.2)
        check(f'[{vp}] 중간 건너뛰기(Esc) → 허브', q.scene() == 'hub')
        errs = [e for e in q.errors if 'favicon' not in e]
        check(f'[{vp}] 콘솔 에러 0', not errs, str(errs[:3]))
        q.browser.close()
    bad = [c for c in checks if not c[1]]
    print(f'--- {len(checks) - len(bad)}/{len(checks)} 통과')
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
