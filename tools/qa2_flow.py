"""QA2 흐름 라이브러리: UI 입력(포인터 합성)으로 런 화면(맵·보상·상점·휴식·이벤트)을 진행한다.
전투는 k2_bot(실제 드래그 플레이) 또는 __tf.autoWin(훅 가속). smoke_full.py 가 쓴다."""
import random
import time

import k2_bot as bot
from k2_lib import K2

STATE_JS = """() => {
  const r = window.__tf.state.run; if (!r) return null;
  const cur = r.nodeId ? r.map.nodes.find(n => n.id === r.nodeId) : null;
  const ids = cur ? cur.next : r.map.start;
  return { screen: r.screen, act: r.act, hp: r.hp, maxHp: r.maxHp, gold: r.gold, node: r.nodeId, pending: r.pending ? r.pending.kind : null,
    relics: r.relics.length, pouch: r.pouch.cards.length, items: r.items.filter(Boolean).length, floors: r.stats.floors, scene: window.__tf.scene(),
    reach: ids.map(id => ({ id, type: r.map.nodes.find(n => n.id === id).type })), reward: r.reward, shop: r.shop, event: r.event, outcome: r.outcome,
    species: r.speciesId, visited: r.visitedNodes.length };
}"""


class Flow:
    def __init__(self, q, check, log=print):
        self.q = q
        self.page = q.page
        self.tag = q.tag
        self.check = check
        self.log = log
        self.k = K2(q.page)
        self.rnd = random.Random(11)

    # ── 기본 입력 ──
    def st(self):
        return self.page.evaluate(STATE_JS)

    def scene(self):
        return self.page.evaluate('() => window.__tf.scene()')

    def wait_scene(self, sid, timeout=8):
        return self.q.wait_scene(sid, timeout)

    def ptr(self, x, y, wait=0.25):
        self.page.evaluate("""([x, y]) => { const s = window.__tf.scenes;
          for (const type of ['pointermove', 'pointerdown', 'pointerup']) s.dispatchInput({ type, x, y, button: 0, pointerType: 'mouse' }); }""", [x, y])
        time.sleep(wait)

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

    def shot(self, name):
        self.q.shot(name)

    # ── 런 시작(허브 → 종족 선택 → 출발) ──
    def start_run(self, species_name):
        ok = self.click_label('새 런', 3)
        self.wait_scene('speciesSelect')
        time.sleep(0.7)
        ok = self.click_label(species_name, 2) and ok
        time.sleep(0.4)
        ok = self.click_label('출발', 3) and ok
        return ok and self.wait_scene('runMap', 6)

    # ── 맵 ──
    def skip_intro(self):
        for _ in range(4):
            self.ptr(320, 200, wait=0.3)

    def go_node(self, nid):
        p = self.page.evaluate("""async (id) => { const m = await import('/src/client/runscreens/model.js');
          const r = window.__tf.state.run; return m.placeMap(r.map).pos[id]; }""", nid)
        self.page.evaluate("([x, y]) => window.__tf.scenes.dispatchInput({ type: 'pointermove', x, y, button: 0, pointerType: 'mouse' })", [p['x'], p['y']])
        time.sleep(0.3)
        self.ptr(p['x'], p['y'])

    # ── 선택 대기(pending) ──
    def handle_pending(self):
        for _ in range(6):
            s = self.st()
            if not s or not s['pending']:
                return True
            k = s['pending']
            time.sleep(0.9)
            if k == 'coinChoice':
                n = self.page.evaluate('() => window.__tf.state.run.pending.coins.length')
                cw = min(136, 600 // n)
                x0 = 20 + ((600 - cw * n) >> 1)
                self.ptr(x0 + cw // 2, 90 + 64)
            elif k in ('relicChoice', 'loseRelic', 'itemReplace'):
                self.ptr(320, 64 + 35)
            else:
                self.pouch_pick()
            time.sleep(1.4)
        return not self.st()['pending']

    def pouch_pick(self):
        if not self.wait_scene('pouchView', 3):
            return False
        time.sleep(0.5)
        cells = self.page.evaluate('() => window.__tf.scenes.current().scene.debugCells()')
        cand = [c for c in cells if c['cand']]
        if not cand:
            return False
        self.ptr(cand[0]['x'], cand[0]['y'])
        time.sleep(0.2)
        cells2 = self.page.evaluate('() => window.__tf.scenes.current().scene.debugCells()')
        partner = [c for c in cells2 if c['cand'] and c['id'] == cand[0]['id'] and c['inst'] != cand[0]['inst']]
        labels = [w['label'] for w in self.widgets()]
        if partner and not any(l in labels for l in ('앞면 강화', '앞면 리포지', '제거', '변환', '교환')):
            self.ptr(partner[0]['x'], partner[0]['y'])
        time.sleep(0.3)
        for label in ('합성', '앞면 강화', '뒷면 강화', '앞면 리포지', '뒷면 리포지', '제거', '변환', '교환', '선택'):
            if self.click_label(label, 0.6):
                return True
        return False

    # ── 보상 ──
    def do_reward(self):
        s = self.st()
        rw = s['reward']
        time.sleep(1.4)
        pouch0 = s['pouch']
        took = False
        if rw['coins'] and not rw['taken']['coins']:
            n = len(rw['coins'])
            cw = min(136, 416 // n)
            x0 = 12 + ((416 - cw * n) >> 1)
            cx = x0 + cw + cw // 2 if n > 1 else x0 + cw // 2
            self.ptr(cx, 160)
            time.sleep(0.5)
            self.ptr(cx, 160)  # 터치 규칙과 무관하게 두 번째 탭은 무해
            time.sleep(1.4)
            took = self.st()['pouch'] == pouch0 + 1
        if rw['relics'] and not rw['relicAuto'] and not rw['taken']['relic']:
            self.ptr(536, 92 + 32)
            time.sleep(0.4)
            self.ptr(536, 92 + 32)
            time.sleep(1.2)
            self.handle_pending()
        if rw['item'] and not rw['taken']['item']:
            y = 92
            if rw['relics']:
                y += 70 if rw['relicAuto'] else 70 * len(rw['relics'])
            self.ptr(536, y + 32)
            time.sleep(0.4)
            self.ptr(536, y + 32)
            time.sleep(1.0)
            self.handle_pending()
        if not self.click_label('계속', 2):
            self.page.evaluate("() => window.__tf.act({type:'proceed'})")
        time.sleep(0.8)
        if self.scene() == 'reward':
            self.click_label('계속', 1)
        return took

    # ── 상점 ──
    def do_shop(self, buy=True, remove=False):
        time.sleep(1.4)
        res = {}
        if buy or remove:
            self.page.evaluate('() => window.__tf.giveGold(400)')
            time.sleep(0.5)
        ws = self.widgets()
        coin_slots = [w for w in ws if w['w'] == 48 and w['h'] == 84]
        res['slots'] = len(coin_slots)
        if buy and coin_slots:
            w = coin_slots[0]
            before = self.st()
            self.ptr(w['x'] + w['w'] // 2, w['y'] + w['h'] // 2)
            time.sleep(0.3)
            self.ptr(w['x'] + w['w'] // 2, w['y'] + w['h'] // 2)
            time.sleep(1.0)
            after = self.st()
            res['bought'] = after['pouch'] == before['pouch'] + 1
        if remove:
            labels = [w['label'] for w in self.widgets() if w['label'].startswith('코인 제거')]
            res['remove_label_before'] = labels[0] if labels else None
            before = self.st()
            if self.click_prefix('코인 제거', 2):
                time.sleep(0.8)
                self.pouch_pick()
                time.sleep(1.2)
            labels = [w['label'] for w in self.widgets() if w['label'].startswith('코인 제거')]
            res['remove_label_after'] = labels[0] if labels else None
            res['removed'] = self.st()['pouch'] == before['pouch'] - 1
        self.click_label('떠나기', 2)
        time.sleep(1.0)
        return res

    # ── 휴식 ──
    def do_rest(self):
        time.sleep(1.8)
        ws = [w for w in self.widgets() if w['w'] == 188 and w['h'] == 82]
        before = self.st()
        w = ws[0]
        self.ptr(w['x'] + 90, w['y'] + 40)
        time.sleep(1.2)
        self.ptr(320, 200)
        ok = self.wait_scene('runMap', 6)
        return ok and self.st()['hp'] >= before['hp']

    # ── 이벤트 ──
    def do_event(self):
        time.sleep(0.8)
        ev = self.page.evaluate("""async () => { const m = await import('/src/shared/events.js'); const r = window.__tf.state.run;
          return m.eventView(window.__tf.ctx.content, r, r.event.id); }""")
        idx = next((i for i, c in enumerate(ev['choices']) if c['enabled']), None)
        self.ptr(320, 200)
        time.sleep(0.5)
        if idx is None:
            return False
        self.ptr(300, 240 + idx * 32 + 14)
        time.sleep(2.6 if ev['choices'][idx]['chance'] else 1.2)
        self.handle_pending()
        time.sleep(0.8)
        self.click_label('계속', 2) or self.click_label('전투 시작', 1) or self.click_label('상점으로', 1)
        time.sleep(1.0)
        return True

    # ── 전투 ──
    def top_up_hp(self):
        self.page.evaluate("() => { const r = window.__tf.state.run; if (r && r.screen !== 'battle') window.__tf.ctx.state.commitRun({ ...r, hp: r.maxHp }); }")

    def fight(self, real, tutorial=False):
        """real=True: UI 드래그 봇으로 실제 전투. False: __tf.autoWin 가속. 반환 = 전투 후 씬."""
        time.sleep(0.6)
        if not real:
            self.page.evaluate('() => window.__tf.k3AutoWin()')
            time.sleep(1.0)
            return self.scene()
        k = self.k
        k.wait_ready(25)
        k.shrink_enemies(28)  # QA 보조: 적 체력을 줄여 봇(랜덤 정책)이 도중에 쓰러지지 않게 한다. 던지기·정산은 모두 실제 입력.
        if tutorial:
            self.tutorial_walkthrough()
        bot.play_battle(k, self.rnd, '', limit_turns=30, time_limit=300, skip_after=0.6)
        for _ in range(100):
            if self.scene() != 'battle':
                break
            time.sleep(0.1)
        return self.scene()

    def tutorial_walkthrough(self):
        """말풍선 튜토리얼을 실제 입력으로 끝까지: 던지기 → 다음 ×4 → 정산. 단계 id 목록을 반환."""
        k = self.k
        seen = []
        t0 = time.time()
        tut = self.page.evaluate('() => window.__tf.tutorial && window.__tf.tutorial()')
        while time.time() - t0 < 25 and not tut:
            time.sleep(0.2)
            tut = self.page.evaluate('() => window.__tf.tutorial && window.__tf.tutorial()')
        if tut:
            seen.append(tut['id'])
            rc = k.rects()
            c = rc['hand'][0]
            k.drag_up(c['cx'], c['cy'], -70)
        for _ in range(60):
            tut = self.page.evaluate('() => window.__tf.tutorial && window.__tf.tutorial()')
            if not tut:
                break
            if tut['id'] not in seen:
                seen.append(tut['id'])
            if tut['need'] == 'next':
                n = tut['next']
                k.click(n['x'] + n['w'] // 2, n['y'] + n['h'] // 2, wait=0.4)
            elif tut['need'] == 'cashout':
                rc = k.rects()
                k.click(rc['cashout']['cx'], rc['cashout']['cy'], wait=0.8)
            time.sleep(0.3)
        self.tutorial_seen = seen
        return seen

    # ── 한 막 진행 ──
    def play_act(self, real_battles, tutorial_first=False, stop_act=2, max_steps=80, real_limit=None):
        """맵 노드를 고르며 현재 막의 보스를 쓰러뜨려 다음 막(또는 결과)으로. 반환 = (끝 상태, 통계 dict)."""
        stats = {'battles': 0, 'shops': 0, 'rests': 0, 'events': 0, 'rewards': 0, 'reward_ok': 0, 'shop_res': None, 'real': 0}
        need = ['shop', 'rest', 'event', 'elite']
        last = None
        stuck = 0
        tut_pending = tutorial_first
        for _ in range(max_steps):
            s = self.st()
            if s is None:
                break
            key = (s['scene'], s['floors'], s['gold'], s['pouch'], s['hp'], s['visited'])
            stuck = stuck + 1 if key == last else 0
            last = key
            if stuck >= 5:
                self.check(f'{self.tag} 진행 정체 없음', False, str(key))
                break
            sc = s['scene']
            if s['act'] >= stop_act and sc == 'runMap':
                break
            if s['screen'] == 'over' or sc == 'result':
                break
            if sc == 'runMap':
                time.sleep(0.5)
                if self.page.evaluate("() => window.__tf.state.run.visitedNodes.length") == 0:
                    self.skip_intro()
                self.top_up_hp()
                reach = s['reach']
                pick = None
                for want in list(need):
                    c = [r for r in reach if r['type'] == want]
                    if c:
                        pick = c[0]
                        break
                if pick is None:
                    c = [r for r in reach if r['type'] == 'boss'] or [r for r in reach if r['type'] == 'combat'] or reach
                    pick = c[0]
                if pick['type'] in need:
                    need.remove(pick['type'])
                before = s['floors']
                self.go_node(pick['id'])
                t0 = time.time()
                while time.time() - t0 < 6 and self.scene() == 'runMap':
                    time.sleep(0.1)
                if self.st()['floors'] != before + 1:
                    self.check(f'{self.tag} 노드 클릭 이동({pick["type"]})', False, str(pick))
            elif sc == 'battle':
                stats['battles'] += 1
                real = real_battles and (real_limit is None or stats['real'] < real_limit)
                if real:
                    stats['real'] += 1
                self.fight(real, tutorial=tut_pending)
                tut_pending = False
            elif sc == 'reward':
                stats['rewards'] += 1
                if self.do_reward():
                    stats['reward_ok'] += 1
            elif sc == 'shop':
                stats['shops'] += 1
                res = self.do_shop(buy=True, remove=stats['shops'] == 1)
                if stats['shop_res'] is None:
                    stats['shop_res'] = res
            elif sc == 'rest':
                stats['rests'] += 1
                self.do_rest()
            elif sc == 'event':
                stats['events'] += 1
                self.do_event()
            else:
                time.sleep(0.5)
        return self.st(), stats

    # ── 새로고침 이어하기 ──
    def reload_resume(self, expect_scene):
        self.page.evaluate("() => window.__tf.ctx.saveSync.flush && window.__tf.ctx.saveSync.flush()")
        time.sleep(0.6)
        self.page.reload()
        self.page.wait_for_function('() => window.__tfReady === true', timeout=30000)
        time.sleep(1.2)
        self.click_label('시작하기', 3)
        time.sleep(0.5)
        if self.scene() == 'login':
            try:
                self.page.click('text=게스트로 시작', timeout=3000)
            except Exception:
                pass
        self.wait_scene('hub', 6)
        time.sleep(0.6)
        ok = self.click_label('이어하기', 3)
        time.sleep(1.8)
        return ok and self.scene() == expect_scene
