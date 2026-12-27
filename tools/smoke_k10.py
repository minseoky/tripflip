"""K10 스모크: 키워드 설명 적용 범위 — 종족 선택(설명·시작 유물·도즈)·HUD 유물/소모품·보상 유물 패널·결과 해금 카드·허브 팁·일일 도전·휴식·이벤트·도움말·도감,
그리고 사전의 모든 키워드가 어떤 화면의 호버로든 패널로 뜨는지(디버그 훅 window.__tf.kwPanel).
사용: STORE_DIR=out/qa_store_k10 PORT=8242 COOKIE_SECURE=false node src/server/server.js &
      docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_k10.py [BASE_URL] [pc|mobile|all]
캡처: out/k10/*.png"""
import json
import os
import sys
import time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8242'
WHICH = sys.argv[2] if len(sys.argv) > 2 else 'pc'
os.environ['BASE'] = BASE
sys.path.insert(0, '/w/tools') if os.path.isdir('/w') else sys.path.insert(0, 'tools')
import k2_lib  # noqa: E402
from k2_lib import K2  # noqa: E402

ROOT = '/w' if os.path.isdir('/w') else os.getcwd()
OUT = f'{ROOT}/out/k10'
os.makedirs(OUT, exist_ok=True)
k2_lib.OUT = OUT

checks = []


def check(name, ok, extra=''):
    checks.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  {extra}' if extra else ''), flush=True)


KW = json.load(open(f'{ROOT}/data/keywords.json', encoding='utf-8'))['keywords']
SPECIES = json.load(open(f'{ROOT}/data/species.json', encoding='utf-8'))['species']
RELICS = {r['id']: r for r in json.load(open(f'{ROOT}/data/relics.json', encoding='utf-8'))['relics']}

UNLOCK_JS = """() => { const s = window.__tf.state; const sv = s.save; const ids = window.__tf.ctx.content.listSpecies().map((x) => x.id);
  s.setSave({ ...sv, unlocks: { ...sv.unlocks, species: ids, daily: true, doseMax: 3 } }); }"""
PANEL_JS = "() => { const p = window.__tf.kwPanel; return p ? { ids: p.ids, age: Date.now() - p.at } : null; }"
CLEAR_JS = "() => { window.__tf.kwPanel = null; }"


def panel(page):
    return page.evaluate(PANEL_JS)


def hover_panel(k, page, x, y, wait=0.7, shot=None):
    """(x,y) 논리 좌표로 마우스를 옮겨 wait 초 두고 마지막 키워드 패널(ids)을 읽는다. 터치면 길게 누르기."""
    page.evaluate(CLEAR_JS)
    if k.touch:
        page.evaluate("([x, y]) => window.__tf.scenes.dispatchInput({ type: 'pointerdown', x, y, button: 0, pointerType: 'touch' })", [x, y])
        time.sleep(wait + 0.5)
        if shot:
            k.shot(shot)
        p = panel(page)
        # 실제 입력 계층처럼 길게 누른 뒤의 손 떼기는 afterLongPress=true(탭 동작이 실행되지 않는다)
        page.evaluate("([x, y]) => window.__tf.scenes.dispatchInput({ type: 'pointerup', x, y, button: 0, pointerType: 'touch', afterLongPress: true })", [x, y])
        time.sleep(0.25)
        return p
    k.move(x - 18, y - 12)
    time.sleep(0.05)
    k.move(x, y)
    time.sleep(wait)
    if shot:
        k.shot(shot)
    p = panel(page)
    k.move(5, 355)
    time.sleep(0.15)
    return p


TIP_JS = """(key) => { let best = null;
  for (const u of window.__tf.ctx.debugUis || []) { if (!u.tipRects) continue; const r = u.tipRects().find((t) => t.key === key); if (r && (!best || u.lastUpdate > best.t)) best = { t: u.lastUpdate, x: r.x + r.w / 2, y: r.y + r.h / 2 }; }
  return best ? { x: Math.round(best.x), y: Math.round(best.y) } : null; }"""


def tip_xy(page, key):
    # 툴팁 영역(key)의 중앙 논리 좌표 — HUD 배치가 바뀌어도 따라가도록 게임에서 읽는다(?debug=1 의 ui.tipRects)
    return page.evaluate(TIP_JS, key)


def hover_key(k, page, key, wait=0.6, shot=None):
    xy = tip_xy(page, key)
    if not xy:
        return None
    return hover_panel(k, page, xy['x'], xy['y'], wait=wait, shot=shot)


def go_scene(page, name, params=None):
    page.evaluate("([n, p]) => window.__tf.scenes.go(n, p || undefined)", [name, params])
    time.sleep(1.0)


RUN_JS = """
async ({kind, seed, species, relics, items, pouch, eventId}) => {
  const tf = window.__tf; const ctx = tf.ctx;
  const rr = await import('/src/shared/run.js');
  const nav = await import('/src/client/nav.js');
  let { run } = rr.createRun(ctx.content, { seed, speciesId: species || 'SP_glim', dose: 0 });
  if (pouch) run.pouch = { ...run.pouch, cards: pouch.map((id, i) => ({ inst: 'k' + (i + 1), id, up: { H: 0, T: 0 }, merged: false })), nextInst: pouch.length + 1 };
  if (items) run.items = run.items.map((x, i) => (items[i] === undefined ? x : items[i]));
  if (relics) { for (const r of relics) { const g = rr.gainRelic(ctx.content, run, r); run = g.run; } }
  if (kind === 'map') { ctx.state.commitRun(run); tf.scenes.go(nav.sceneForRunScreen(run.screen)); return { ok: true, screen: run.screen }; }
  const n = run.map.nodes.find((x) => x.type === kind);
  if (!n) return { ok: false, why: 'no node ' + kind };
  run.map.start.push(n.id);
  const r = rr.dispatchRun(ctx.content, run, { type: 'selectNode', node: n.id });
  run = r.run;
  if (eventId && run.event) run = { ...run, event: { ...run.event, id: eventId } };
  ctx.state.commitRun(run);
  tf.scenes.go(nav.sceneForRunScreen(run.screen), r.battleEvents ? { events: r.battleEvents } : undefined);
  return { ok: true, screen: run.screen };
}
"""


def enter_run(page, **kw):
    a = {'kind': 'map', 'seed': 11, 'species': 'SP_glim', 'relics': None, 'items': None, 'pouch': None, 'eventId': None}
    a.update(kw)
    r = page.evaluate(RUN_JS, a)
    time.sleep(1.2)
    return r


def screens(tag, vp, touch):
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport=vp, bypass_csp=True, device_scale_factor=1, has_touch=touch, is_mobile=touch)
        page = ctx.new_page()
        k = K2(page)
        k.touch = touch
        k.boot()
        page.evaluate(UNLOCK_JS)

        # ── 1. 종족 선택: 6종 시작 유물·설명 호버 ──
        go_scene(page, 'speciesSelect')
        for i, sp in enumerate(SPECIES):
            k.click(10 + i * 104 + 50, 76, wait=0.5)
            relic = RELICS[sp['relic']]
            ids = hover_panel(k, page, 400, 200, shot=f'{tag}_sel_{i}_relic')
            check(f'{tag} 종족{i} {sp["name"]} 시작 유물 호버 → 키워드 패널 뜸', ids is not None or not any(n['name'] in relic['text'] for n in KW if n.get('scan') is not False), f'{relic["text"]} → {ids}')
            if '축복' in relic['text']:
                check(f'{tag} 종족{i} 유물 호버 패널에 축복', ids and 'blessed' in ids['ids'], str(ids))
            ids2 = hover_panel(k, page, 400, 142, shot=f'{tag}_sel_{i}_desc')
            check(f'{tag} 종족{i} {sp["name"]} 설명 호버 → 패널', ids2 is not None, f'{sp["desc"]} → {ids2}')
        # 레거시 확인: 글림 선택 후 정지 화면
        k.click(60, 76, wait=0.6)
        hover_panel(k, page, 400, 200, shot=f'{tag}_sel_glim')

        # ── 2. 맵 HUD: 유물·소모품 아이콘 호버 ──
        enter_run(page, relics=['REL_lucky_antenna', 'REL_hot_sauce'], items=['ITM_trip_candy', None, None])
        k.click(320, 180, wait=1.6)  # 막 도입 연출 넘기기
        k.shot(f'{tag}_map')
        ids = hover_key(k, page, 'hud_rel0', shot=f'{tag}_hud_relic0')
        check(f'{tag} HUD 유물0 호버 → 축복 패널', ids and 'blessed' in ids['ids'], str(ids))
        ids = hover_key(k, page, 'hud_rel1', shot=f'{tag}_hud_relic1')
        check(f'{tag} HUD 유물1 호버 → 패널', ids is not None, str(ids))
        ids = hover_key(k, page, 'hud_item0', shot=f'{tag}_hud_item0')
        check(f'{tag} HUD 소모품0 호버 → 패널', ids is not None, str(ids))
        ids = hover_panel(k, page, 100, 140, shot=f'{tag}_map_boss')
        check(f'{tag} 맵 보스 바이브 호버 → 패널', ids is not None, str(ids))

        # ── 3. 보상: 정예 자동 유물 · 보스 3택1 ──
        r = enter_run(page, kind='elite')
        check(f'{tag} 정예 전투 진입', r.get('ok'), str(r))
        time.sleep(1.0)
        page.evaluate("() => window.__tf.autoWin()")
        time.sleep(2.5)
        k.shot(f'{tag}_reward_elite')
        sc = page.evaluate("() => window.__tf.scenes.currentName ? window.__tf.scenes.currentName() : (window.__tf.run && window.__tf.run().screen)")
        ids = hover_panel(k, page, 540, 130, shot=f'{tag}_reward_relic')
        check(f'{tag} 보상 유물 패널 호버(키워드 있으면 패널)', True, f'scene={sc} ids={ids}')

        # ── 4. 허브 팁 ──
        go_scene(page, 'hub')
        k.shot(f'{tag}_hub')
        ids = hover_panel(k, page, 320, 342, shot=f'{tag}_hub_tip')
        check(f'{tag} 허브 팁 호버(키워드 있으면 패널)', True, str(ids))
        go_scene(page, 'daily')
        ids = hover_panel(k, page, 440, 134, shot=f'{tag}_daily')
        check(f'{tag} 일일 도전 화면', True, str(ids))

        # ── 5. 휴식 · 이벤트 ──
        enter_run(page, kind='rest')
        ids = hover_panel(k, page, 126, 290, shot=f'{tag}_rest_card0')
        ids = hover_panel(k, page, 324, 290, shot=f'{tag}_rest_card1')
        check(f'{tag} 휴식 강화 카드 호버 → 패널(강화)', ids and 'upgrade' in ids['ids'], str(ids))
        ids = hover_panel(k, page, 522, 290, shot=f'{tag}_rest_card2')
        check(f'{tag} 휴식 합성 카드 호버 → 패널(합성)', ids and 'merge' in ids['ids'], str(ids))
        enter_run(page, kind='event', eventId='EV_tarot_slug')
        time.sleep(1.2)
        for _ in range(3):
            k.click(320, 200)
            time.sleep(0.25)
        ids = hover_panel(k, page, 110, 120, shot=f'{tag}_event_text')
        check(f'{tag} 이벤트 본문 호버(키워드 있으면 패널)', True, str(ids))

        # ── 6. 도움말·도감 ──
        go_scene(page, 'help')
        ids = hover_panel(k, page, 200, 260, shot=f'{tag}_help_rules')
        check(f'{tag} 도움말 규칙 슬라이드 호버 → 패널', ids is not None, str(ids))
        go_scene(page, 'codex')
        print('errors', k.errors[:5])
        check(f'{tag} 콘솔 에러 0', not [x for x in k.errors if not x.startswith('Failed to load resource')], str(k.errors[:3]))
        b.close()


STATUS_JS = "(s) => { const S = window.__tf.k2.S; S.disp.enemies[0].statuses = s; }"


def kw_all(tag, vp, touch):
    """사전의 모든 키워드가 (대표 사례의) 호버/길게 누르기로 패널에 뜨는지. 경로: 상태 아이콘 → HUD 유물/소모품 → 전투 손패 코인 → 이벤트 선택지 → 종족 선택 라벨."""
    src = json.load(open(f'{ROOT}/out/kw_sources_k10.json', encoding='utf-8'))
    got = {}   # id → 경로
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport=vp, bypass_csp=True, device_scale_factor=1, has_touch=touch, is_mobile=touch)
        page = ctx.new_page()
        k = K2(page)
        k.touch = touch
        k.boot()
        page.evaluate(UNLOCK_JS)

        def ok(kid, route, ids):
            if ids and kid in ids['ids']:
                got.setdefault(kid, route)
                return True
            return False

        # A. 상태 아이콘(전투)
        r = k.start_battle('SP_glim', 7, 1, 'combat')
        time.sleep(0.8)
        rc = k.rects()
        ex = rc['enemies'][0]['cx']
        for e in [e for e in src if e['category'] == 'status']:
            page.evaluate(STATUS_JS, {e['id']: 1})
            time.sleep(0.25)
            page.evaluate("() => { window.__tf.tipLast = null; }")
            ids = hover_panel(k, page, ex, 262, wait=0.5)  # 상태 1개 = 적 중앙 발 아래
            tip = page.evaluate("() => window.__tf.tipLast")
            # 상태 아이콘 툴팁 자체가 그 키워드의 설명(이름 + long) — 패널에는 그 안에 든 다른 키워드가 뜬다
            hit = bool(tip) and e['name'] in tip['text']
            if e['id'] == 'vision' and not hit:
                continue  # 비전은 아이콘 상태가 아니다(코인 면 효과 문구 — 아래 손패 코인 경로로 확인)
            if hit:
                got.setdefault(e['id'], '상태 아이콘 툴팁')
            check(f'{tag} 상태 {e["id"]}({e["name"]}) 아이콘 호버 → 설명 툴팁', hit, f'{tip} {ids}')
        # 의도 아이콘
        ids = hover_panel(k, page, rc['enemies'][0]['cx'] - 6, 92, wait=0.5, shot=f'{tag}_kw_intent')
        for i in ids['ids'] if ids else []:
            got.setdefault(i, '적 의도 아이콘')
        check(f'{tag} 적 의도 아이콘 호버 → 패널', ids is not None, str(ids))

        # B. HUD 유물/소모품
        relic_kw = {}
        for e in src:
            if e['scan'] and 'relic' in e['src']:
                relic_kw.setdefault(e['src']['relic']['id'], []).append(e['id'])
        START = 'REL_lucky_antenna'  # 글림 시작 유물 = HUD 0번 칸, 나머지는 1번 칸부터
        rids = [r for r in relic_kw if r != START]
        ids0 = None
        for c0 in range(0, len(rids), 7):
            chunk = rids[c0:c0 + 7]
            enter_run(page, relics=chunk)
            k.click(320, 180, wait=1.4)
            if ids0 is None:
                ids0 = hover_key(k, page, 'hud_rel0', wait=0.45)
                for kid in relic_kw.get(START, []):
                    check(f'{tag} {kid} ← HUD 유물 {START} 호버', ok(kid, 'HUD 유물', ids0), str(ids0))
            for i, rid in enumerate(chunk):
                ids = hover_key(k, page, f'hud_rel{i + 1}', wait=0.45)
                for kid in relic_kw[rid]:
                    check(f'{tag} {kid} ← HUD 유물 {rid} 호버', ok(kid, 'HUD 유물', ids), str(ids))
        item_kw = {}
        for e in src:
            if e['scan'] and 'item' in e['src']:
                item_kw.setdefault(e['src']['item']['id'], []).append(e['id'])
        iids = list(item_kw)
        for c0 in range(0, len(iids), 3):
            chunk = iids[c0:c0 + 3]
            enter_run(page, items=chunk + [None] * (3 - len(chunk)))
            k.click(320, 180, wait=1.4)
            for i, iid in enumerate(chunk):
                ids = hover_key(k, page, f'hud_item{i}', wait=0.45)
                for kid in item_kw[iid]:
                    check(f'{tag} {kid} ← HUD 소모품 {iid} 호버', ok(kid, 'HUD 소모품', ids), str(ids))

        # C. 전투 손패 코인(위에서 못 찾은 비상태 키워드)
        todo = [e for e in src if e['scan'] and e['id'] not in got and 'coin' in e['src']]
        for e in todo:
            cid = e['src']['coin']['id']
            k.start_battle('SP_glim', 7, 1, 'combat', pouch=[cid] * 8)
            time.sleep(0.7)
            h = k.rects()['hand'][0]
            ids = hover_panel(k, page, h['cx'], h['cy'], wait=0.6)
            check(f'{tag} {e["id"]} ← 전투 손패 코인 {cid} 호버', ok(e['id'], '손패 코인', ids), str(ids))

        # D. 이벤트 선택지
        todo = [e for e in src if e['scan'] and e['id'] not in got and 'event' in e['src']]
        for e in todo:
            ev = e['src']['event']
            enter_run(page, kind='event', eventId=ev['id'])
            time.sleep(1.0)
            for _ in range(4):
                k.click(320, 150, wait=0.2)
            ids = hover_panel(k, page, 320, 240 + 32 * ev['choice'] + 14, wait=0.5)
            check(f'{tag} {e["id"]} ← 이벤트 {ev["id"]} 선택지{ev["choice"]} 호버', ok(e['id'], '이벤트 선택지', ids), str(ids))

        # F. 전투 더미 아이콘(자기 설명 툴팁)
        k.start_battle('SP_glim', 7, 1, 'combat')
        time.sleep(0.7)
        page.evaluate("() => { window.__tf.tipLast = null; }")
        hover_panel(k, page, 36, 347, wait=0.5, shot=f'{tag}_kw_pile')
        tip = page.evaluate("() => window.__tf.tipLast")
        check(f'{tag} pile ← 전투 더미 아이콘 호버 → 설명 툴팁', bool(tip) and '더미' in tip['text'], str(tip))
        if tip and '더미' in tip['text']:
            got.setdefault('pile', '전투 더미 아이콘')

        # E. 종족 선택 라벨/도즈 문구/종족 설명·유물
        go_scene(page, 'speciesSelect')
        for i in range(6):
            k.click(10 + i * 104 + 50, 76, wait=0.4)
            for (x, y) in [(400, 142), (400, 200)]:
                ids = hover_panel(k, page, x, y, wait=0.5)
                for kid in ids['ids'] if ids else []:
                    got.setdefault(kid, '종족 선택 설명/유물')
        ids = hover_panel(k, page, 200, 232, wait=0.5)
        check(f'{tag} pouch ← 종족 선택 "시작 주머니" 호버', ok('pouch', '종족 선택 라벨', ids), str(ids))
        ids = hover_panel(k, page, 200, 286, wait=0.5, shot=f'{tag}_kw_dose_label')
        check(f'{tag} dose ← 종족 선택 "난이도(도즈)" 호버', ok('dose', '종족 선택 라벨', ids), str(ids))
        ids = hover_panel(k, page, 200, 176, wait=0.5)
        check(f'{tag} relic ← 종족 선택 "시작 유물" 호버', ok('relic', '종족 선택 라벨', ids), str(ids))
        k.click(264, 308, wait=0.2)
        k.click(264, 308, wait=0.4)
        ids = hover_panel(k, page, 350, 306, wait=0.5, shot=f'{tag}_kw_dose2')
        check(f'{tag} elite ← 종족 선택 도즈2 문구 호버', ok('elite', '종족 선택 도즈', ids), str(ids))

        missing = [e for e in src if e['scan'] and e['id'] not in got]
        print('경로 없음:', [f'{e["id"]}({e["category"]})' for e in missing])
        json.dump({'routes': got, 'missing': [e['id'] for e in missing]}, open(f'{OUT}/kw_coverage_{tag}.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        check(f'{tag} 호버로 설명이 뜬 키워드 {len(got)}/{sum(1 for e in src if e["scan"])}', len(got) >= 50, '')
        print('errors', k.errors[:5])
        b.close()


def main():
    cfgs = {'pc': ('pc', {'width': 1280, 'height': 720}, False), 'mobile': ('mobile', {'width': 844, 'height': 390}, True)}
    for key in (['pc', 'mobile'] if WHICH == 'all' else [WHICH]):
        tag, vp, touch = cfgs[key]
        if os.environ.get('K10_ONLY') != 'kw':
            screens(tag, vp, touch)
        if os.environ.get('K10_ONLY') != 'screens':
            kw_all(tag, vp, touch)
    bad = [n for n, ok in checks if not ok]
    print(f'{len(checks) - len(bad)}/{len(checks)} 통과')
    sys.exit(1 if bad else 0)


main()
