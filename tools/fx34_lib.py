"""FX34 공용: 시간 경과 툴팁 겹침 감사. 호버/롱프레스 뒤 0.2·1·2.5·4초에 떠 있는 모든 툴팁·키워드 패널 사각형을 모아
(1) 서로 교차 (2) 활성 버튼 위젯 교차 (3) 핵심 정보(체력·적 이름/예고/체력·열기·정산 줄·판 위/손패의 다른 코인) 교차 (4) 화면 밖 — 이 있으면 실패.
tooltip_audit.py --fx34 / smoke_fx34.py 가 import.  fx41_lib 의 세션·입력 헬퍼를 재사용한다."""
import os
import sys
import time

sys.path.insert(0, f"{'/w' if os.path.isdir('/w') else os.path.abspath('.')}/tools")
from fx41_lib import S, inter, FAILS, verdict, cells, reward_setup, ROOT  # noqa: E402,F401
from playwright.sync_api import sync_playwright  # noqa: E402


def session(fn, base, tag, mode):
    """fx41_lib.session 과 같되 캡처를 out/fx34 에 저장."""
    touch = mode == 'touch'
    with sync_playwright() as p:
        br = p.chromium.launch()
        vw, vh = (844, 390) if touch else (1280, 720)
        ctx = br.new_context(viewport={'width': vw, 'height': vh}, has_touch=touch, is_mobile=touch, bypass_csp=True)
        s = S(ctx.new_page(), touch, base, f'{ROOT}/out/fx34', f'{tag}_{mode}')
        s.boot()
        fn(s)
        print('errors', s.errs[:5])
        br.close()

SECS = (0.2, 1, 2.5, 4)
CORE = ('hp', 'player', 'enemy', 'intent', 'gauge', 'settleLine', 'oddsBar', 'status', 'throw', 'cashout')
LUMPS = []  # (이름, lumpLast) — 상세가 압축(compact)·키워드 줄이기로 내려간 비율 보고용
ROWS = []  # (이름, 시각, 통과, 설명) — 표 출력용


def scene_id(s):
    return s.page.evaluate("() => window.__tf.scene()")


def core_rects(s, skip_key=None):
    """전투에서 가리면 안 되는 핵심 정보 사각형. skip_key = ('table'|'hand', index) 호버 중인 코인은 제외."""
    return s.page.evaluate("""(skip) => {
      const tf = window.__tf; const cur = tf.scenes.current(); const out = [];
      if (!(cur && cur.id === 'battle' && tf.c1)) return out;
      const r = tf.c1.rects();
      for (const h of r.hot || []) if (['hp','player','enemy','intent','gauge','settleLine','oddsBar','status','speed','menu','item','relic'].includes(h.kind) && h.w > 0 && h.h > 0 && h.h < 100) out.push({ x: h.x, y: h.y, w: h.w, h: h.h, label: 'core:' + h.kind });
      (r.table || []).forEach((t, i) => { if (!(skip && skip[0] === 'table' && skip[1] === i)) out.push({ x: t.x, y: t.y, w: 32, h: 32, label: 'table' + i }); });
      (r.hand || []).forEach((t, i) => { if (!(skip && skip[0] === 'hand' && skip[1] === i)) out.push({ x: t.cx - 16, y: t.cy - 16, w: 32, h: 32, label: 'hand' + i }); });
      if (r.oddsBar) out.push({ ...r.oddsBar, label: 'oddsBar' });
      return out;
    }""", list(skip_key) if skip_key else None)


def probe(s, skip_key=None):
    tips = s.tips()
    ws = [dict(w, label=w['l']) for w in s.widgets() if w['l'] and w['w'] > 0]
    return tips, ws, core_rects(s, skip_key)


def judge(name, t, tips, ws, core, want_tips=True):
    """한 시점 판정. 반환 (ok, why)."""
    why = []
    for i, a in enumerate(tips):
        for b in tips[i + 1:]:
            if inter(a, b):
                why.append(f"툴팁끼리 교차 {a['kind']}{(a['x'], a['y'], a['w'], a['h'])}↔{b['kind']}{(b['x'], b['y'], b['w'], b['h'])}")
        for w in ws:
            if inter(a, w):
                why.append(f"버튼 가림 {a['kind']}↔{w['label']}")
        for c in core:
            if c['label'] == 'core:gauge' and name.endswith('/detail'):
                continue  # UIQ7: 상세 덩어리는 열기 띠를 가릴 수 있다(tipmode.lumpAvoidSets — 띠가 하늘 한가운데라 hard 면 상세가 면 설명만으로 깎인다)
            if inter(a, c):
                why.append(f"핵심 가림 {a['kind']}↔{c['label']}")
        if a['x'] < 0 or a['y'] < 0 or a['x'] + a['w'] > 640 or a['y'] + a['h'] > 360:
            why.append(f"화면 밖 {a['kind']}")
    if want_tips and not tips:
        why.append('툴팁 없음')
    ok = not why
    ROWS.append((name, t, ok, '; '.join(why[:3]), sorted(x['kind'] for x in tips)))
    verdict(f'{name}@{t}s', ok, '; '.join(why[:3]) + f" {sorted(x['kind'] for x in tips)}")
    return ok, why


def timeline(s, name, skip_key=None, secs=SECS, t0=None, shot=None, want=True, always=True):
    """이미 호버/롱프레스를 시작한 시점 t0(time.time()) 기준으로 secs 마다 판정. shot: 마지막 시점(always=False 면 실패했을 때만)에 캡처."""
    t0 = t0 or time.time()
    failed = False
    for sec in secs:
        wait = sec - (time.time() - t0)
        if wait > 0:
            time.sleep(wait)
        tips, ws, core = probe(s, skip_key)
        ok, _ = judge(name, sec, tips, ws, core, want_tips=want)
        if sec == secs[-1]:
            lump = s.page.evaluate("() => { const l = window.__tf.lumpLast; return l && Date.now() - l.at < 400 ? l : null; }")
            if lump:
                LUMPS.append((name, lump))
        failed = failed or not ok
        if shot and (not ok or (always and sec == secs[-1])):
            s.shot(f'{shot}_{sec}s' if not ok else shot)


POUCH = ['UNC_venom_pin', 'CUR_hot_coal', 'GLM_halo', 'BAS_jab', 'MOG_spore_bomb', 'UNC_venom_pin', 'UNC_triple_threat', 'CAR_claw', 'GLM_comet', 'BAS_penny']


def open_battle(s, n):
    """전투를 열고(키워드 게이트 해제 · 강화/저주/키워드 면이 섞인 주머니) 코인 n 장을 판 위에 앞/뒤 번갈아 던진다(터짐은 막는다). 반환 실제 판 위 장수."""
    s.js("const m = await import('/src/client/explain/schedule.js'); const tf = __ua.tf();"
         " for (const id of ['firstBattle', 'secondBattle']) { tf.ctx.state.patchSettings(m.hintSeenPatch(tf.ctx.state.settings, id)); }")
    s.js(f"await __ua.newRun({{pouch: {POUCH!r}}}); const run = __ua.tf().ctx.state.run;"
         " run.pouch.cards[0].up = {H: 1, T: 1}; run.pouch.cards[2].up = {H: 1, T: 0}; __ua.tf().ctx.state.commitRun(run);"
         " await __ua.node('combat', {keep: true}); await __ua.sleep(2500);")
    for _ in range(20):
        if s.page.evaluate("() => window.__tf.c1 ? window.__tf.c1.rects().hand.length : 0"):
            break
        time.sleep(0.5)
    s.page.evaluate("() => window.__tf.c1.skip()")
    time.sleep(0.8)
    got = 0
    for i in range(n):
        ok = s.page.evaluate("""async ([face]) => {
          const c = window.__tf.c1; const h = c.rects().hand[0]; if (!h) return false;
          c.force({ inst: h.inst, face, bust: false }); c.throwCoin(h.inst); return true; }""", ['H' if i % 2 == 0 else 'T'])
        if not ok:
            break
        for _ in range(40):
            time.sleep(0.25)
            st = s.page.evaluate("() => window.__tf.c1.state()")
            if not st['busy'] and not st['flights'] and not st['resolving']:
                break
        got = s.page.evaluate("() => window.__tf.c1.state().table")
        s.page.evaluate("() => { window.__tf.c1.setHeat(0); }")
    time.sleep(0.6)
    return got
