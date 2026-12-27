"""K3 스모크: 게스트 → 종족 선택 → 출발 → 맵 노드 클릭으로 1막 전체(보상·상점 구매/제거/강화/합성/리포지·휴식·이벤트(확률 선택지)·보스) → 막 전환. 콘솔 에러 0.
전투는 디버그 훅 window.__tf.k3AutoWin() 으로 즉시 승리 처리한다. 화면별 스크린샷은 out/k3/<tag>_*.png.
사용: STORE_DIR=out/qa_store_k3 PORT=8233 COOKIE_SECURE=false node src/server/server.js &
      docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_k3.py [BASE_URL] [pc|mobile|portrait|all]
"""
import os
import sys
import time
import traceback
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else os.environ.get('BASE', 'http://localhost:8233')
WHICH = sys.argv[2] if len(sys.argv) > 2 else 'all'
OUT = '/w/out/k3' if os.path.isdir('/w') else os.path.abspath('out/k3')
os.makedirs(OUT, exist_ok=True)

errors = []
audio404 = [0]
external = []
checks = []

STATE_JS = """() => {
  const r = window.__tf.state.run; if (!r) return null;
  const cur = r.nodeId ? r.map.nodes.find(n => n.id === r.nodeId) : null;
  const ids = cur ? cur.next : r.map.start;
  return { screen: r.screen, act: r.act, hp: r.hp, maxHp: r.maxHp, gold: r.gold, node: r.nodeId, pending: r.pending ? r.pending.kind : null,
    relics: r.relics.length, pouch: r.pouch.cards.length, items: r.items.filter(Boolean).length, floors: r.stats.floors, scene: window.__tf.scene(),
    reach: ids.map(id => ({ id, type: r.map.nodes.find(n => n.id === id).type })), reward: r.reward, shop: r.shop, event: r.event, outcome: r.outcome };
}"""


def check(name, ok, extra=''):
    checks.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  {extra}' if extra else ''), flush=True)


class D:
    def __init__(self, page, tag, deep=True, ptype='mouse'):
        self.page = page
        self.tag = tag
        self.deep = deep
        self.pt = ptype
        self.shots = set()
        self.visited = set()

    def st(self):
        return self.page.evaluate(STATE_JS)

    def scene(self):
        return self.page.evaluate('() => window.__tf.scene()')

    def wait_scene(self, sid, timeout=8):
        t0 = time.time()
        while time.time() - t0 < timeout:
            if self.scene() == sid:
                return True
            time.sleep(0.1)
        return False

    def shot(self, name, once=True):
        key = name
        if once and key in self.shots:
            return
        self.shots.add(key)
        self.page.screenshot(path=f'{OUT}/{self.tag}_{name}.png')

    def ptr(self, x, y, move_first=True):
        self.page.evaluate("""([x, y, pt]) => { const s = window.__tf.scenes;
          for (const type of ['pointermove', 'pointerdown', 'pointerup']) s.dispatchInput({ type, x, y, button: 0, pointerType: pt }); }""", [x, y, self.pt])
        time.sleep(0.25)

    def tap2(self, x, y):
        """터치는 첫 탭=선택, 두 번째 탭=확정(선택기·상점 규칙)."""
        self.ptr(x, y)
        if self.pt == 'touch':
            time.sleep(0.2)
            self.ptr(x, y)

    def move(self, x, y):
        self.page.evaluate("([x, y, pt]) => window.__tf.scenes.dispatchInput({ type: 'pointermove', x, y, button: 0, pointerType: pt })", [x, y, 'mouse'])
        time.sleep(0.35)

    def widgets(self):
        return self.page.evaluate('() => window.__tf.widgets()')

    def click_label(self, label, timeout=3):
        t0 = time.time()
        while time.time() - t0 < timeout:
            ws = [w for w in self.widgets() if w['label'] == label and not w['disabled']]
            if ws:
                w = ws[0]
                self.ptr(w['x'] + w['w'] // 2, w['y'] + w['h'] // 2)
                return True
            time.sleep(0.1)
        return False

    def click_prefix(self, prefix, timeout=3):
        t0 = time.time()
        while time.time() - t0 < timeout:
            ws = [w for w in self.widgets() if w['label'].startswith(prefix) and not w['disabled']]
            if ws:
                w = ws[0]
                self.ptr(w['x'] + w['w'] // 2, w['y'] + w['h'] // 2)
                return True
            time.sleep(0.1)
        return False

    # ── 노드 ──
    def node_pos(self, nid):
        return self.page.evaluate("""async (id) => { const m = await import('/src/client/runscreens/model.js');
          const r = window.__tf.state.run; const p = m.placeMap(r.map).pos[id]; return p; }""", nid)

    def go_node(self, nid):
        p = self.node_pos(nid)
        self.move(p['x'], p['y'])
        self.shot('map_hover')
        self.ptr(p['x'], p['y'])


def skip_intro(d):
    for _ in range(4):
        d.ptr(320, 200)
        time.sleep(0.3)


def handle_pending(d):
    """run.pending 이 있으면 화면 종류에 맞게 해소."""
    for _ in range(6):
        s = d.st()
        if not s or not s['pending']:
            return True
        k = s['pending']
        time.sleep(0.9)
        d.shot(f'pending_{k}')
        if k in ('coinChoice',):
            n = d.page.evaluate('() => window.__tf.state.run.pending.coins.length')
            cw = min(136, 600 // n)
            x0 = 20 + ((600 - cw * n) >> 1)
            d.ptr(x0 + cw // 2, 90 + 64)
        elif k in ('relicChoice', 'loseRelic'):
            d.ptr(320, 64 + 35)
        elif k == 'itemReplace':
            d.ptr(320, 64 + 35)
        else:
            pouch_pick(d)
        time.sleep(1.4)
    return not d.st()['pending']


def pouch_pick(d):
    if not d.wait_scene('pouchView', 3):
        return False
    time.sleep(0.5)
    d.shot('pouch_pick')
    cells = d.page.evaluate('() => window.__tf.scenes.current().scene.debugCells()')
    cand = [c for c in cells if c['cand']]
    if not cand:
        return False
    d.ptr(cand[0]['x'], cand[0]['y'])
    time.sleep(0.2)
    cells2 = d.page.evaluate('() => window.__tf.scenes.current().scene.debugCells()')
    # 합성: 같은 ID 두 번째 칸
    partner = [c for c in cells2 if c['cand'] and c['id'] == cand[0]['id'] and c['inst'] != cand[0]['inst']]
    if partner and any(w['label'] == '' for w in []) is False and not any(l in [w['label'] for w in d.widgets()] for l in ('앞면 강화', '앞면 리포지', '제거', '변환', '교환')):
        d.ptr(partner[0]['x'], partner[0]['y'])
    time.sleep(0.3)
    d.shot('pouch_pick_sel')
    for label in ('합성', '앞면 강화', '뒷면 강화', '앞면 리포지', '뒷면 리포지', '제거', '변환', '교환', '선택'):
        if d.click_label(label, 0.6):
            return True
    return False


def do_reward(d):
    s = d.st()
    rw = s['reward']
    time.sleep(1.4)
    d.shot(f'reward_{rw["kind"]}')
    gold0 = s['gold']
    pouch0 = s['pouch']
    if rw['coins'] and not rw['taken']['coins']:
        n = len(rw['coins'])
        cw = min(136, 416 // n)
        x0 = 12 + ((416 - cw * n) >> 1)
        cx = x0 + cw + cw // 2 if n > 1 else x0 + cw // 2
        d.move(cx, 160)
        d.shot('reward_hover')
        d.tap2(cx, 160)
        time.sleep(0.5)
        d.shot('reward_flying')
        time.sleep(1.2)
        d.shot('reward_taken')
        s2 = d.st()
        check(f'{d.tag} 보상 코인 선택 → 주머니 +1', s2['pouch'] == pouch0 + 1, f"{pouch0}->{s2['pouch']}")
    if rw['relics'] and not rw['relicAuto'] and not rw['taken']['relic']:
        d.tap2(536, 92 + 32)
        time.sleep(1.2)
        handle_pending(d)
        s2 = d.st()
        check(f'{d.tag} 보스 유물 선택', s2['relics'] > s['relics'], f"{s['relics']}->{s2['relics']}")
    if rw['item'] and not rw['taken']['item']:
        y = 92
        if rw['relics']:
            y += 70 if rw['relicAuto'] else 70 * len(rw['relics'])
        d.tap2(536, y + 32)
        time.sleep(1.2)
        handle_pending(d)
    time.sleep(0.3)
    d.shot('reward_done')
    if not d.click_label('계속', 2):
        d.page.evaluate("() => window.__tf.act({type:'proceed'})")
    time.sleep(0.8)
    # 확인 모달이 떴다면 계속
    if d.scene() == 'reward':
        d.click_label('계속', 1)
    return gold0


def do_shop(d):
    time.sleep(1.5)
    d.shot('shop')
    d.page.evaluate('() => window.__tf.giveGold(700)')
    time.sleep(0.6)
    ws = d.widgets()
    coin_slots = [w for w in ws if w['w'] == 48 and w['h'] == 84]
    relic_slots = [w for w in ws if w['w'] == 90 and w['h'] == 44]
    item_slots = [w for w in ws if w['w'] == 148 and w['h'] == 34]
    check(f'{d.tag} 상점 진열: 코인5·유물2·소모품3', len(coin_slots) == 5 and len(relic_slots) == 2 and len(item_slots) == 3, f'{len(coin_slots)}/{len(relic_slots)}/{len(item_slots)}')
    if coin_slots:
        w = coin_slots[0]
        d.move(w['x'] + 24, w['y'] + 30)
        d.shot('shop_hover')
    g0 = d.st()
    for kind, slots, key in (('코인', coin_slots, 'pouch'), ('유물', relic_slots, 'relics'), ('소모품', item_slots, 'items')):
        if not slots:
            continue
        before = d.st()
        w = slots[0]
        d.tap2(w['x'] + w['w'] // 2, w['y'] + w['h'] // 2)
        time.sleep(0.5)
        d.shot(f'shop_buy_{kind}')
        time.sleep(0.9)
        after = d.st()
        full = key == 'items' and before['items'] >= 3
        check(f'{d.tag} 상점 {kind} 구매', full or (after[key] == before[key] + 1 and after['gold'] < before['gold']), f"{key} {before[key]}->{after[key]} gold {before['gold']}->{after['gold']}")
        if not d.deep:
            break
    if d.deep:
        for label, name in (('코인 제거', '제거'), ('면 강화', '강화')):  # S1: 서비스 2종(합성·리포지 UI 숨김)
            before = d.st()
            if not d.click_prefix(label, 2):
                check(f'{d.tag} 상점 서비스 {name} 버튼', False)
                continue
            time.sleep(0.7)
            if d.scene() != 'pouchView':
                check(f'{d.tag} 상점 서비스 {name}: 대상이 없으면 안내만(열리지 않음)', d.scene() == 'shop', f"scene={d.scene()}")
                continue
            ok = pouch_pick(d)
            time.sleep(1.2)
            after = d.st()
            if name == '제거':
                check(f'{d.tag} 상점 제거', ok and after['pouch'] == before['pouch'] - 1, f"{before['pouch']}->{after['pouch']}")
            elif name == '합성':
                check(f'{d.tag} 상점 합성', ok and after['pouch'] == before['pouch'] - 1, f"{before['pouch']}->{after['pouch']}")
            else:
                check(f'{d.tag} 상점 {name}', ok and after['gold'] < before['gold'], f"gold {before['gold']}->{after['gold']}")
            d.shot(f'shop_after_{name}')
    d.shot('shop_end')
    # 구매 불가(골드 부족) 연출
    d.page.evaluate("() => { const r = window.__tf.state.run; window.__tf.ctx.state.commitRun({ ...r, gold: 3 }); }")
    time.sleep(0.8)
    d.shot('shop_poor')
    d.click_label('떠나기', 2)
    time.sleep(1.2)
    check(f'{d.tag} 상점 떠나기 → 맵', d.wait_scene('runMap', 4))


def do_rest(d, choice):
    time.sleep(1.8)
    d.shot('rest')
    ws = [w for w in d.widgets() if w['w'] == 232 and w['h'] == 82]  # S1: 휴식 선택지 2장(회복·강화)
    before = d.st()
    idx = {'heal': 0, 'upgrade': 1}[choice]
    w = ws[idx]
    d.move(w['x'] + 90, w['y'] + 40)
    d.shot('rest_hover')
    d.ptr(w['x'] + 90, w['y'] + 40)
    time.sleep(0.8)
    if choice != 'heal':
        if d.wait_scene('pouchView', 3):
            pouch_pick(d)
            time.sleep(0.6)
    d.shot(f'rest_result_{choice}')
    time.sleep(1.0)
    d.ptr(320, 200)
    ok = d.wait_scene('runMap', 6)
    after = d.st()
    check(f'{d.tag} 휴식({choice}) → 맵', ok)
    if choice == 'heal':
        check(f'{d.tag} 휴식 회복 체력 증가/유지', after['hp'] >= before['hp'])


def do_event(d, want_toss=True):
    time.sleep(0.8)
    d.shot('event_a')
    s = d.st()
    ev = d.page.evaluate("""async () => { const m = await import('/src/shared/events.js'); const r = window.__tf.state.run;
      return m.eventView(window.__tf.ctx.content, r, r.event.id); }""")
    idx = None
    if want_toss:
        for i, c in enumerate(ev['choices']):
            if c['enabled'] and c['chance']:
                idx = i
                break
    if idx is None:
        for i, c in enumerate(ev['choices']):
            if c['enabled']:
                idx = i
                break
    d.ptr(320, 200)  # 타이핑 건너뛰기
    time.sleep(0.5)
    d.shot('event_choices')
    d.ptr(300, 240 + idx * 32 + 14)
    chance = bool(ev['choices'][idx]['chance'])
    if chance:
        time.sleep(0.35)
        d.shot('event_toss')
        time.sleep(0.45)
        d.shot('event_toss2')
        time.sleep(0.6)
        d.shot('event_toss3')
        time.sleep(1.8)
    else:
        time.sleep(1.0)
    handle_pending(d)
    time.sleep(0.8)
    d.shot('event_result')
    d.click_label('계속', 2) or d.click_label('전투 시작', 1) or d.click_label('상점으로', 1)
    time.sleep(1.0)
    return chance


def overlays(d):
    """주머니·유물·코인 상세 오버레이."""
    d.click_prefix('주머니', 2)
    time.sleep(0.8)
    check(f'{d.tag} 주머니 오버레이', d.scene() == 'pouchView')
    d.shot('pouch')
    d.click_prefix('희귀도', 1)
    time.sleep(0.3)
    d.click_prefix('정렬', 1)
    time.sleep(0.3)
    d.shot('pouch_filtered')
    cells = d.page.evaluate('() => window.__tf.scenes.current().scene.debugCells()')
    if cells:
        d.move(cells[1]['x'] if len(cells) > 1 else cells[0]['x'], cells[0]['y'])
        d.shot('pouch_hover')
        d.ptr(cells[0]['x'], cells[0]['y'])
        time.sleep(0.8)
        check(f'{d.tag} 코인 상세 열림', d.scene() == 'coinDetail')
        d.shot('coin_detail')
        d.click_label('닫기', 2)
        time.sleep(0.4)
    d.click_label('닫기', 2)
    time.sleep(0.4)
    check(f'{d.tag} 주머니 닫기 → 맵', d.scene() == 'runMap')
    d.ptr(240, 15)  # 유물 줄
    time.sleep(0.8)
    check(f'{d.tag} 유물 오버레이', d.scene() == 'relicView')
    d.shot('relics')
    d.click_prefix('소모품', 1)
    time.sleep(0.4)
    d.shot('relics_items')
    d.click_label('닫기', 2)
    time.sleep(0.4)


def drive(page, tag, deep=True, ptype='mouse'):
    d = D(page, tag, deep, ptype)
    page.goto(f'{BASE}/?debug=1&rules=1')
    page.wait_for_function('() => window.__tfReady === true', timeout=25000)
    time.sleep(0.8)
    if page.locator('#rotate-skip').is_visible():  # 세로 폰 회전 안내(FX1)를 닫고 세로 그대로 진행
        page.click('#rotate-skip')
    check(f'{tag} 타이틀', d.wait_scene('title'))
    d.click_label('시작하기', 3)
    d.wait_scene('login')
    page.click('text=게스트로 시작')
    check(f'{tag} 허브', d.wait_scene('hub'))
    time.sleep(0.5)
    d.click_label('새 런', 3)
    d.wait_scene('speciesSelect')
    time.sleep(0.6)
    d.click_label('출발', 3)
    check(f'{tag} 맵 진입', d.wait_scene('runMap'))
    time.sleep(0.9)
    d.shot('map_intro')
    skip_intro(d)
    time.sleep(0.8)
    d.shot('map')
    overlays(d)
    need = {'shop', 'rest', 'event', 'elite'}
    rests = ['upgrade', 'heal']
    did_toss = False
    stuck = 0
    last_key = None
    for step in range(70):
        if any(e.startswith('pageerror') for e in errors):
            check(f'{tag} 페이지 오류 없음', False, errors[-1])
            break
        s = d.st()
        key = (s['scene'], s['floors'], s['gold'], s['pouch'], s['hp'])
        stuck = stuck + 1 if key == last_key else 0
        last_key = key
        if stuck >= 4:
            check(f'{tag} 진행 정체 없음', False, str(key))
            break
        sc = s['scene']
        if s['act'] >= 2 and sc == 'runMap':
            break
        if s['screen'] == 'over':
            check(f'{tag} 런이 도중에 끝나지 않음', False, str(s['outcome']))
            break
        if sc == 'runMap':
            time.sleep(0.5)
            reach = s['reach']
            pick = None
            for want in ('shop', 'rest', 'event', 'elite'):
                if want in need:
                    c = [r for r in reach if r['type'] == want]
                    if c:
                        pick = c[0]
                        break
            if pick is None:
                c = [r for r in reach if r['type'] == 'boss'] or [r for r in reach if r['type'] == 'combat'] or reach
                pick = c[0]
            need.discard(pick['type'])
            d.visited.add(pick['type'])
            before_floor = s['floors']
            d.go_node(pick['id'])
            t0 = time.time()
            while time.time() - t0 < 6 and d.scene() == 'runMap':
                time.sleep(0.1)
            check(f'{tag} 노드 클릭 이동({pick["type"]})', d.st()['floors'] == before_floor + 1, str(pick))
        elif sc == 'battle':
            time.sleep(0.5)
            d.shot('battle_stub')
            snap = page.evaluate('() => JSON.stringify(window.__tf.state.run)')
            r = page.evaluate('() => window.__tf.k3AutoWin()')
            if r == 'over':
                open(f'{OUT}/battle_fail.json', 'w').write(snap)
            check(f'{tag} 전투 즉시 승리', r == 'reward', str(r) + ' ' + str(page.evaluate('() => { const q = window.__tf.state.run; if (!q) return "RUN NULL scene=" + window.__tf.scene(); return [q.outcome, q.hp, q.maxHp, q.relics, q.stats.floors]; }')))
            time.sleep(1.0)
        elif sc == 'reward':
            do_reward(d)
        elif sc == 'shop':
            do_shop(d)
        elif sc == 'rest':
            do_rest(d, rests.pop(0) if rests else 'heal')
        elif sc == 'event':
            did_toss = do_event(d, want_toss=not did_toss) or did_toss
        else:
            time.sleep(0.5)
    s = d.st()
    check(f'{tag} 1막 클리어 → 2막 시작', s['act'] == 2 and s['scene'] == 'runMap', f"act={s['act']} scene={s['scene']} floors={s['floors']}")
    time.sleep(1.0)
    d.shot('act2_intro')
    skip_intro(d)
    time.sleep(0.6)
    d.shot('act2_map')
    return d


def fixtures(d):
    """이벤트·전투 이벤트·pending(코인 제거 선택) 화면을 직접 연다."""
    for eid, name in (('EV_coin_well', 'well'), ('EV_glitch_altar', 'altar'), ('EV_pit_boss_office', 'pit')):
        ok = d.page.evaluate('(id) => window.__tf.openEvent(id)', eid)
        if not ok:
            continue
        time.sleep(1.0)
        d.shot(f'fx_event_{name}')
        # 아무 선택지나(가능하면 첫 번째) 골라 결과 화면까지
        ev = d.page.evaluate("""async () => { const m = await import('/src/shared/events.js'); const r = window.__tf.state.run;
          return m.eventView(window.__tf.ctx.content, r, r.event.id); }""")
        idx = next((i for i, c in enumerate(ev['choices']) if c['enabled']), 0)
        d.ptr(320, 200)
        time.sleep(0.3)
        d.ptr(300, 240 + idx * 32 + 14)
        time.sleep(3.2)
        handle_pending(d)
        time.sleep(0.8)
        d.shot(f'fx_event_{name}_result')
        if d.scene() == 'event':
            d.click_label('계속', 2)
        elif d.scene() == 'battle':
            d.page.evaluate('() => window.__tf.k3AutoWin()')
        time.sleep(1.0)
        sc = d.scene()
        if sc == 'reward':
            do_reward(d)
        for _ in range(3):
            if d.scene() in ('reward',):
                do_reward(d)
        check(f'fixture {name}: 이벤트 후 정상 화면', d.scene() in ('runMap', 'shop', 'reward', 'battle'), d.scene())
        if d.scene() == 'shop':
            d.click_label('떠나기', 2)
            time.sleep(1.0)
        if d.scene() != 'runMap':
            d.page.evaluate("() => { const r = window.__tf.state.run; if (r && r.screen === 'map') window.__tf.scenes.go('runMap'); }")
            time.sleep(0.8)


def main():
    cfgs = {'pc': ('pc', {'width': 1280, 'height': 720}, False), 'mobile': ('mobile', {'width': 844, 'height': 390}, True), 'portrait': ('portrait', {'width': 390, 'height': 844}, True)}
    order = ['pc', 'mobile', 'portrait'] if WHICH == 'all' else [WHICH]
    with sync_playwright() as p:
        b = p.chromium.launch()
        for key in order:
            tag, vp, touch = cfgs[key]
            ctx = b.new_context(viewport=vp, bypass_csp=True, device_scale_factor=1, has_touch=touch, is_mobile=touch)
            page = ctx.new_page()
            page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else (print('WARN', m.text[:600]) if 'autoWin' in m.text else None))
            page.on('pageerror', lambda e: errors.append(f'pageerror: {e}'))
            page.on('response', lambda r: audio404.__setitem__(0, audio404[0] + 1) if (r.status == 404 and '/assets/audio/' in r.url) else (errors.append(f'HTTP {r.status} {r.url}') if r.status >= 400 else None))
            page.on('request', lambda r: external.append(r.url) if not r.url.startswith(BASE) and not r.url.startswith('data:') and not r.url.startswith('blob:') else None)
            try:
                d = drive(page, tag, deep=(key == 'pc'), ptype='touch' if touch else 'mouse')
                if key == 'pc':
                    fixtures(d)
                    page.evaluate("() => window.__tf.state.patchSettings({ reduceFx: true })")
                    time.sleep(0.4)
                    d.shot('map_reducefx')
                    page.evaluate("() => window.__tf.state.patchSettings({ reduceFx: false })")
            except Exception as e:  # noqa: BLE001
                traceback.print_exc()
                check(f'{tag} 스모크 진행 중 예외 없음', False, repr(e))
                try:
                    page.screenshot(path=f'{OUT}/{tag}_FAIL.png')
                    print(page.evaluate(STATE_JS))
                except Exception:  # noqa: BLE001
                    pass
            ctx.close()
        b.close()
    real = [e for e in errors if not e.startswith('Failed to load resource')]
    extra_res = [e for e in errors if e.startswith('Failed to load resource')]
    check('콘솔 에러 0', not real and len(extra_res) <= audio404[0], f'{real[:6]} (리소스 오류 {len(extra_res)} / 오디오 404 {audio404[0]})')
    check('외부 요청 0', not external, str(external[:3]))
    bad = [n for n, ok in checks if not ok]
    print(f'{len(checks) - len(bad)}/{len(checks)} 통과')
    sys.exit(1 if bad else 0)


main()
