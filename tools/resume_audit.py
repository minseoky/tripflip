"""이어하기(새로고침) 일관성 감사(FX10): 화면 상태를 만든 뒤 페이지를 새로고침하고 resumeRun 으로 복원해,
복원 전후의 (씬·런 화면·위젯 라벨·화면 모양)이 같은지 비교한다. 결과: out/sv2/resume.json · 표준출력 요약.
사용: bash tools/fx10_srv.sh start
      docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/resume_audit.py [BASE] [--only 부분문자열]"""
import json
import os
import sys
import time
from playwright.sync_api import sync_playwright

ARGS = [a for a in sys.argv[1:] if not a.startswith('--')]
BASE = ARGS[0] if ARGS else 'http://localhost:8260'
ROOT = '/w' if os.path.isdir('/w') else os.path.abspath('.')
OUT = f'{ROOT}/out/sv2'
os.makedirs(OUT, exist_ok=True)
ONLY = sys.argv[sys.argv.index('--only') + 1] if '--only' in sys.argv else None
V1 = '--v1' in sys.argv  # 예전 규칙 회귀(?rules=1). 기본은 v2(URL 에 규칙 인자 없음 = 실제 기본 경로)

PAGE_JS = open(f'{ROOT}/tools/ui_audit_page.js').read()
EV = ['EV_forge_of_faces', 'EV_street_flipper', 'EV_coin_well', 'EV_mirror_booth', 'EV_glitch_altar', 'EV_gacha_machine', 'EV_pawn_shop']

STATES = [
    ('map', "await __ua.toMap({});"),
    ('battle_turn', "await __ua.node('combat', {});"),
    ('reward_pending', "await __ua.node('combat', {}); for (let i = 0; i < 20 && !__ua.tf().autoWin && !__ua.tf().autoWinV2; i++) await __ua.sleep(200); if (!__ua.tf().autoWin) __ua.tf().autoWin = __ua.tf().autoWinV2; __ua.tf().autoWin(); await __ua.sleep(900);"),
    ('shop', "await __ua.node('shop', {gold: 300});"),
    ('shop_after_buy', "await __ua.node('shop', {gold: 300}); const tf = __ua.tf(); const fl = await import('/src/client/runscreens/flow.js'); const sh = tf.ctx.state.run.shop; fl.runAct(tf.ctx, {type: 'buyCoin', index: 0}); await __ua.sleep(600);"),
    ('rest', "await __ua.node('rest', {hp: 20});"),
    ('rest_full_hp', "await __ua.node('rest', {});"),
    ('shop_items_full', "await __ua.node('shop', {gold: 300, items: ['ITM_trip_candy','ITM_luck_drop','ITM_mirror_candy']});"),
    # FX29b: 교체 선택 창이 열린 채 새로고침 → 창은 사라지지만(화면 상태) 런(골드·소모품·품절)은 그대로여야 한다
    ('shop_swap_open', "await __ua.node('shop', {gold: 300, items: ['ITM_trip_candy','ITM_luck_drop','ITM_mirror_candy']}); const tf = __ua.tf(); await __ua.sleep(300); tf.scenes.dispatchInput({type: 'pointermove', x: 244, y: 185, pointerType: 'mouse'}); for (const t of ['pointerdown', 'pointerup']) tf.scenes.dispatchInput({type: t, x: 244, y: 185, button: 0, pointerType: 'mouse'}); await __ua.sleep(300); const bw = tf.widgets().find((x) => x.label && x.label.includes('교체 구매')); if (bw) tf.click(bw.label); await __ua.sleep(400);"),
    ('rest_done', "await __ua.node('rest', {hp: 20}); const fl = await import('/src/client/runscreens/flow.js'); const tf = __ua.tf(); const rs = fl.runAct(tf.ctx, {type: 'restHeal'}); if (rs) fl.routeRun(tf.ctx, rs.run); await __ua.sleep(700);"),
    ('item_replace', "await __ua.node('combat', {items: ['ITM_trip_candy','ITM_luck_drop','ITM_mirror_candy']}); const tf = __ua.tf(); tf.autoWin(); await __ua.sleep(900); const r = tf.ctx.state.run; tf.ctx.state.commitRun({...r, pending: {kind: 'itemReplace', item: 'ITM_retoss_jelly', from: 'reward', rest: []}}); tf.scenes.go('reward'); await __ua.sleep(700);"),
]
# VER1: 정예·보스는 정책 봇 autoWin 이 지면(DIFF1 난이도 상향) 런이 끝나 결과 화면으로 가서 nosave — 치트 봇(winBattle: 적 HP 1·내 HP 9999)으로 보상 상태를 강제한다
# FX55: 유물을 받은 직후(날아 들어가는 연출 도중) 새로고침 → 상태는 이미 확정, 복원 화면은 연출 없이 카드가 빠진 모양이어야 한다
for kind in ('elite', 'boss'):
    STATES.append((f'reward_relic_taken_{kind}', f"await __ua.node('{kind}', {{ seed: 7 }}); await __ua.sleep(600); const dbg = await import('/src/client/runscreens/debug.js'); const fl = await import('/src/client/runscreens/flow.js'); const c0 = __ua.tf().ctx; const w = dbg.winBattle(c0.content, c0.state.run); c0.state.commitRun(w.run); fl.routeRun(c0, w.run); await __ua.sleep(2400); fl.runAct(__ua.tf().ctx, {{type: 'takeRelic', index: 0}}); await __ua.sleep(120);"))
# SV1/SV2: 손 전체를 강화 거울 코인(앞면 = 코인 하나 뒤집기 choose)으로 바꿔 던져 선택 대기를 연다 — 열렸는지는 main() 이 확인한다
STATES.append(('battle_choose_pending', "await __ua.node('combat', {}); const tf = __ua.tf(); const R = await import('/src/client/rules.js'); let run = tf.ctx.state.run; const b = run.battle; run = {...run, battle: {...b, hand: b.hand.map((c) => ({...c, id: 'UNC_mirror', up: {H: 1, T: 0}}))}}; for (const c of run.battle.hand.map((x) => x.inst)) { const r = R.dispatchRun(tf.ctx.content, run, {type: 'battle', action: {type: 'toss', inst: c}}); if (r.events[0] && r.events[0].t === 'rejected') break; run = r.run; if (run.battle && run.battle.pending) break; } tf.ctx.state.commitRun(run); tf.scenes.go('battle'); await __ua.sleep(900);"))
# SV1: 이벤트 선택이 pending 을 연 채(선택창이 열린 상태) 새로고침 — PICK_DONE 을 거치지 않는다(이름이 event_ 로 시작하지 않는다)
for e, c in (('EV_gacha_machine', 0), ('EV_forge_of_faces', 0), ('EV_coin_well', 0), ('EV_mirror_booth', 0), ('EV_pawn_shop', 1)):
    STATES.append((f'pend_open_{e}_c{c}', f"await __ua.event('{e}', {c}, {{gold: 200}});"))
for e in EV:
    for c in (0, 1, 2):
        EVOPT = "{gold: 200, relics: ['REL_lucky_antenna']}" if V1 else '{gold: 200}'
        STATES.append((f'event_{e}_c{c}', f"await __ua.event('{e}', {c}, {EVOPT});"))
    STATES.append((f'event_{e}_pre', f"await __ua.event('{e}', null, {{gold: 200}});"))

# 이벤트 선택 뒤 pending 을 끝내고 결과 화면(칩)까지 가는 상태
PICK_DONE = """async () => {
  const tf = window.__tf; const cur = tf.scenes.current();
  if (cur && cur.id === 'pouchView' && cur.scene.debugCells) {
    const tap = (c) => { for (const t of ['pointermove', 'pointerdown', 'pointerup']) tf.scenes.dispatchInput({ type: t, x: c.x, y: c.y, button: 0, pointerType: 'mouse' }); };
    const cells = cur.scene.debugCells().filter((c) => c.cand);
    if (cells.length) tap(cells[0]);
    await window.__ua.sleep(300);
    const verbs = ['앞면', '합성', '제거', '강화', '변환', '교환', '선택'];
    const w = tf.widgets().find((x) => x.type === 'button' && !x.disabled && verbs.some((v) => x.label === v || x.label.startsWith(v + ' ') || x.label.endsWith(' ' + v)) && !x.label.endsWith('만'));
    if (w) tf.click(w.label);
    await window.__ua.sleep(900);
  }
}"""

SNAP_JS = """() => {
  const tf = window.__tf; const r = tf.ctx.state.run;
  return { scene: tf.scene(), screen: r ? r.screen : null, pending: r && r.pending ? r.pending.kind : (r && r.battle && r.battle.pending ? 'battle:' + r.battle.pending.kind : null),
    popts: r && r.pending ? JSON.stringify(r.pending) : (r && r.battle && r.battle.pending ? JSON.stringify(r.battle.pending) : null),
    gold: r ? r.gold : null, items: r ? r.items.join(',') : null, sold: r && r.shop ? JSON.stringify(['coins', 'relics', 'items'].map((k) => r.shop[k].map((c) => (c.sold ? 1 : 0)))) : null,
    labels: tf.widgets().map((w) => w.type + ':' + w.label).sort(),
    ev: r && r.event ? { chosen: r.event.chosen, result: r.event.result, fx: (r.event.fx || []).length } : null };
}"""


def boot(page):
    page.goto(f'{BASE}/?debug=1' + ('&rules=1' if V1 else ''))
    page.wait_for_function('() => window.__tfReady === true', timeout=30000)
    time.sleep(0.8)


def crop_sig(page, name):
    path = f'{OUT}/resume_{name}.png'
    page.screenshot(path=path)
    return path


def main():
    states = [s for s in STATES if not ONLY or ONLY in s[0]]
    SKIP = int(sys.argv[sys.argv.index('--skip') + 1]) if '--skip' in sys.argv else 0  # VER1: 상태가 많아 15분을 넘기므로 구간 실행
    TAKE = int(sys.argv[sys.argv.index('--take') + 1]) if '--take' in sys.argv else None
    states = states[SKIP:(SKIP + TAKE) if TAKE else None]
    results = []
    with sync_playwright() as p:
        br = p.chromium.launch()
        ctxb = br.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True)
        page = ctxb.new_page()
        boot(page)
        page.evaluate("() => window.__tf.state.patchSettings({ bgm: 0, sfx: 0, tutorialDone: true, tutorialHints: false })")
        page.evaluate("() => window.__tf.scenes.go('login')")
        time.sleep(0.4)
        try:
            page.click('text=게스트로 시작', timeout=3000)
        except Exception:
            pass
        time.sleep(3)
        for sid, js in states:
            try:
                boot(page)
                page.evaluate("() => window.__tf.state.patchSettings({ bgm: 0, sfx: 0, tutorialDone: true, tutorialHints: false })")
                time.sleep(2.5)
                page.evaluate(PAGE_JS)
                page.evaluate('(v) => { window.__ua.rules = v; }', 1 if V1 else 2)
                page.evaluate(f"async () => {{ {js} }}")
                if sid.startswith('event_') and not sid.endswith('_pre'):
                    page.evaluate(PICK_DONE)
                time.sleep(1.2)
                before = page.evaluate(SNAP_JS)
                shotA = crop_sig(page, sid + '_A')
                time.sleep(2.5)  # 세이브 디바운스
                page.reload()
                page.wait_for_function('() => window.__tfReady === true', timeout=30000)
                time.sleep(3)
                ok = page.evaluate("async () => { const m = await import('/src/client/resume.js'); const t = window.__tf; return m.hasSavedRun(t.ctx) ? m.resumeRun(t.ctx) : 'nosave'; }")
                time.sleep(1.5)
                after = page.evaluate(SNAP_JS)
                shotB = crop_sig(page, sid + '_B')
                diffs = []
                # SV1: pending(선택 대기)도 저장된다 → 새로고침 뒤 같은 pending 종류·같은 화면이어야 한다(롤백 허용 없음)
                if ok is not True:
                    diffs.append(f'복원 실패({ok})')
                if sid == 'shop_swap_open':  # 교체 선택 창(모달) 위젯은 새로고침 뒤 없어져야 한다 — 창이 열려 있었는지부터 확인하고 비교에서 뺀다
                    modal = {'button:취소', 'button:식힘 캔디', 'button:행운 사탕', 'button:거울 사탕'}
                    if not modal <= set(before['labels']):
                        diffs.append('교체 선택 창이 열리지 않았다')
                    if 'button:면 강화 75' not in after['labels']:
                        diffs.append('새로고침 뒤 상점 위젯이 복원되지 않았다')
                    before['labels'] = after['labels'] = []  # 창이 열려 있는 동안 위젯 목록은 창의 것뿐이다 — 런 상태(골드·소모품·품절)와 씬만 비교한다
                if sid == 'battle_choose_pending' or sid.startswith('pend_open_'):
                    if before['pending'] is None:
                        diffs.append('선택 대기가 열리지 않았다(상태 빌더 실패)')
                for k in ('scene', 'screen', 'pending', 'popts', 'gold', 'items', 'sold'):
                    if before[k] != after[k]:
                        diffs.append(f'{k}: {before[k]} → {after[k]}')
                # 선택 창에서 셀을 고르면(PICK_DONE 이 누른 셀) '자세히' 가 생긴다 — 셀 선택은 화면 상태라 저장되지 않는다(SV2: 의도). 선택 대기가 남은 상태에서만 비교에서 뺀다
                if before['pending'] and before['pending'] == after['pending']:
                    before['labels'] = [x for x in before['labels'] if x != 'button:자세히']
                    after['labels'] = [x for x in after['labels'] if x != 'button:자세히']
                if before['labels'] != after['labels']:
                    diffs.append(f"위젯: {sorted(set(before['labels']) ^ set(after['labels']))[:6]}")
                results.append({'state': sid, 'before': before, 'after': after, 'diffs': diffs, 'shots': [shotA, shotB]})
                print(('DIFF ' if diffs else 'same ') + sid + ('  ' + '; '.join(diffs) if diffs else ''), flush=True)
            except Exception as e:  # noqa: BLE001
                results.append({'state': sid, 'error': str(e)[:300]})
                print(f'ERR  {sid}: {str(e)[:200]}', flush=True)
        br.close()
    json.dump(results, open(f'{OUT}/resume.json', 'w'), ensure_ascii=False, indent=1)
    bad = [r for r in results if r.get('diffs') or r.get('error')]
    print(f'\n상태 {len(results)}건, 불일치 {len(bad)}건')
    sys.exit(1 if bad else 0)


main()
