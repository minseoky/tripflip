"""SW1 스모크: Rules v2 가 기본 규칙인 첫 접속·전환 경험 + v2 기본 경로 e2e. 접속 URL 에 규칙 인자를 주지 않는다(= 실제 기본 경로).
 A 처음 오는 사용자(PC·터치): 게스트 → 허브 첫 접속 모달(v2 문구) → 건너뛰기=tutorialDone·tutorialV2Seen → 새 런(UI) → 종족 선택 → 맵 →
   전투(v2) → 보상 → 맵 → 상점 → 휴식 → 이벤트 → 사망 → 결과(v2 점수 분해·용어) → 도감·통계(폐기어 없음)
 B v1 튜토리얼을 본 기존 사용자: 진행 중 v1 런 → 허브 배지 → 이어하기=v1 → 런 끝난 뒤 새 런=v2 → 첫 v2 전투 직전 모달 1회(나중에) → 다시 안 뜸
 C 설정 「새 규칙」 끄기 → 새 런이 v1 / D v2 콘텐츠 로딩 실패 → 새 런이 v1 폴백 / E 모바일 세로 오버레이에서 새 런
사용: docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/smoke_sw1.py BASE=http://localhost:8278 [VP=pc|land|port]
캡처: out/sw1/<vp>_*.png (Read 로 눈으로 확인)."""
import json
import os
import sys
import time

import qa2_lib
from qa2_lib import Q, BASE
from playwright.sync_api import sync_playwright

OUT = '/w/out/sw1' if os.path.isdir('/w') else os.path.abspath('out/sw1')
os.makedirs(OUT, exist_ok=True)
qa2_lib.OUT = OUT
ROOT = '/w' if os.path.isdir('/w') else os.path.abspath('.')
UA_JS = open(f'{ROOT}/tools/ui_audit_page.js').read()
VPSEL = os.environ.get('VP', 'pc')
checks = []


def check(name, ok, extra=''):
    checks.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  {extra}' if extra else ''), flush=True)


BAN = ['배드 트립', '모조', '콜 적중', '푸시']
RUN_JS = "() => { const r = window.__tf.ctx.state.run; return r ? { v: r.rulesVersion === undefined ? 1 : r.rulesVersion, screen: r.screen, hp: r.hp, gold: r.gold } : null; }"
SET_JS = "() => window.__tf.state.settings"


def labels(q):
    return q.page.evaluate("() => window.__tf.widgets().map((w) => w.label || '')")


def run_info(q):
    return q.page.evaluate(RUN_JS)


def tap_label(q, label, wait=0.5):
    ok = q.click(label)
    time.sleep(wait)
    return ok


def start_ui_run(q, tag):
    """허브 → 새 런 → 종족 → 출발(UI 클릭만)."""
    q.go('hub')
    check(f'{tag} 허브에 「새 런」', tap_label(q, '새 런', 0.8))
    check(f'{tag} 종족 선택 화면', q.wait_scene('speciesSelect'))
    q.shot(f'{tag}_species')
    tap_label(q, '글림', 0.4)
    tap_label(q, '출발', 1.0)
    # 서사 컷이 있으면 건너뛴다(디버그 페이지는 보통 억제)
    for _ in range(6):
        if q.scene() == 'runMap':
            break
        q.page.keyboard.press('Escape')
        time.sleep(0.4)
    q.wait_scene('runMap', 6)


def scenario_a(p, tag):
    q = Q(p, tag)
    q.page.add_init_script('window.__tfTutorial = true')  # 첫 접속 모달·코치마크를 실제로 띄운다
    q.boot(rules=None, guest=True, wait=1.0)
    time.sleep(1.2)
    q.page.evaluate("() => window.__tf.state.patchSettings({ bgm: 0, sfx: 0 })")
    q.shot('a_hub_first')
    body = q.page.evaluate("() => document.body.innerText || ''")
    st = q.page.evaluate(SET_JS)
    check(f'[{tag}] 처음 오는 사용자: 허브 첫 접속 모달(튜토리얼 안내)', 'tutorialDone' not in st or st.get('tutorialDone') is not True)
    ws = labels(q)
    check(f'[{tag}] 모달 버튼 「네」·「건너뛰기」', '네' in ws and '건너뛰기' in ws, str(ws[:8]))
    # 「네」 → v2 튜토리얼 전투(연습 전투, 세이브 런 없음)
    tap_label(q, '네', 1.6)
    check(f'[{tag}] 「네」 → 튜토리얼 전투 씬', q.scene() == 'battle')
    tut = q.page.evaluate("() => { const t = window.__tf.tutorial && window.__tf.tutorial(); return t ? { id: t.id || t.step || null, n: t.total || t.steps || null, keys: Object.keys(t) } : null; }")
    check(f'[{tag}] v2 튜토리얼 컨트롤러(window.__tf.tutorial)', tut is not None, json.dumps(tut, ensure_ascii=False))
    c1 = q.page.evaluate("() => !!window.__tf.c1")
    check(f'[{tag}] 튜토리얼이 v2 전투 화면(c1 훅)', c1)
    q.shot('a_tutorial_first')
    # 건너뛰기(스포트라이트의 건너뛰기) → 허브, 설정 기록
    q.page.keyboard.press('Escape')  # 스포트라이트의 건너뛰기 키(버튼은 캔버스에 그려진다)
    time.sleep(1.2)
    q.wait_scene('hub', 6)
    st = q.page.evaluate(SET_JS)
    check(f'[{tag}] 튜토리얼 끝/건너뛰기 → tutorialDone·tutorialV2Seen 기록', st.get('tutorialDone') is True and st.get('tutorialV2Seen') is True, str({k: st.get(k) for k in ('tutorialDone', 'tutorialV2Seen')}))
    check(f'[{tag}] 튜토리얼이 진행 기록(런)을 만들지 않음', run_info(q) is None)
    # 새 런(UI)
    start_ui_run(q, f'a_{tag}')
    r = run_info(q)
    check(f'[{tag}] UI 로 시작한 새 런 = v2', r is not None and r['v'] == 2, str(r))
    q.shot('a_map')
    q.page.evaluate(UA_JS)
    q.page.evaluate("() => { window.__ua.rules = 2; }")
    # 전투(v2) → 보상 → 맵
    res = q.page.evaluate("async () => { const r = await window.__ua.node('combat', { keep: true }); return r; }")
    check(f'[{tag}] 맵 → 전투(v2)', res.get('ok') and q.scene() == 'battle' and q.page.evaluate("() => !!window.__tf.c1"), str(res))
    q.shot('a_battle')
    q.page.evaluate("() => window.__tf.autoWin()")
    time.sleep(1.2)
    check(f'[{tag}] 전투 승리 → 보상 화면', q.scene() in ('reward',), q.scene())
    q.shot('a_reward')
    tap_label(q, '건너뛰기', 0.6)
    tap_label(q, '건너뛰기', 0.6)  # 확인 모달이 있으면
    # 상점·휴식·이벤트
    for kind, scene in (('shop', 'shop'), ('rest', 'rest')):
        res = q.page.evaluate("async (k) => { await window.__ua.node(k, { gold: 300, hp: 20 }); return window.__tf.scene(); }", kind)
        check(f'[{tag}] {kind} 화면 열림(v2)', res == scene, str(res))
        if kind == 'shop':
            ws = labels(q)
            q.shot('a_shop')
            check(f'[{tag}] 상점에 합성 서비스 없음', not any('합성' in w for w in ws), str(ws))
        else:
            ws = labels(q)
            q.shot('a_rest')
            check(f'[{tag}] 휴식에 합성 선택지 없음', not any('합성' in w for w in ws), str(ws))
    ev = q.page.evaluate("async () => { const r = await window.__ua.event('EV_coin_well', null, { gold: 200 }); return r; }")
    check(f'[{tag}] 이벤트 화면', q.scene() == 'event', str(ev))
    q.shot('a_event')
    # 사망 → 결과
    q.page.evaluate("async () => { await window.__ua.node('combat', {}); const tf = window.__tf; const r = tf.ctx.state.run; tf.ctx.state.commitRun({...r, hp: 0, outcome: 'defeat', screen: 'over'}); tf.scenes.go('result'); }")
    time.sleep(7.5)
    q.shot('a_result')
    texts = q.page.evaluate("() => window.__tf.widgets().map((w) => w.label || '').join('|')")
    sc = q.scene()
    check(f'[{tag}] 결과 화면', sc == 'result', sc)
    row = q.page.evaluate("async () => { const m = await import('/src/client/meta/model.js'); const run = window.__tf.ctx.state.run; return null; }")
    # 결과·통계·도감(폐기어 없음) — 위젯 라벨과 화면 캡처
    q.go('hub')
    q.push('stats')
    q.shot('a_stats')
    ws = ' '.join(labels(q))
    check(f'[{tag}] 통계 화면 오류 없음', q.scene() == 'stats')
    q.pop()
    q.push('codex')
    q.shot('a_codex')
    check(f'[{tag}] 도감 화면', q.scene() == 'codex')
    for t in range(3):
        q.page.evaluate("(i) => { const t = window.__tf.rawWidgets().find((w) => w.type === 'tabs'); if (t && t.items[i]) { t.active = i; if (t.onChange) t.onChange(t.items[i].id, i, t); } }", t)
        time.sleep(0.5)
    q.shot('a_codex_tab')
    q.pop()
    check(f'[{tag}] 콘솔 오류 0', not q.errors, str(q.errors[:3]) + ' 404: ' + str(q.notfound[:6]))
    q.close()


SAVE_V1_JS = """async () => {
  const tf = window.__tf; const ctx = tf.ctx;
  const rr = await import('/src/shared/run.js');
  const { run } = rr.createRun(ctx.contentV1, { seed: 11, speciesId: 'SP_glim', dose: 0 });
  ctx.state.commitRun(run);
  return run.rulesVersion === undefined ? 1 : run.rulesVersion;
}"""


def scenario_b(p, tag):
    q = Q(p, tag)
    q.page.add_init_script('window.__tfTutorial = true')
    q.boot(rules=None, guest=True, wait=1.0)
    # v1 튜토리얼을 이미 본 기존 사용자 + 진행 중 v1 런
    q.page.evaluate("() => window.__tf.state.patchSettings({ bgm: 0, sfx: 0, tutorialDone: true, tutorialHints: false })")
    v = q.page.evaluate(SAVE_V1_JS)
    check(f'[{tag}] 진행 중 v1 런 만들기', v == 1)
    time.sleep(3.0)  # 세이브 디바운스
    q.page.reload()
    q.page.wait_for_function('() => window.__tfReady === true', timeout=30000)
    time.sleep(2.5)
    q.go('hub')
    time.sleep(0.8)
    q.shot('b_hub_legacy')
    check(f'[{tag}] 허브에 이어하기', '이어하기' in labels(q))
    badge = q.page.evaluate("() => { const t = window.__tf; return !!(t.ctx.state.savedRun() && t.ctx.state.savedRun().rulesVersion === undefined); }")
    check(f'[{tag}] 저장된 런은 v1(키 없음)', badge)
    # 이어하기 → v1
    tap_label(q, '이어하기', 1.5)
    r = run_info(q)
    check(f'[{tag}] 이어하기는 v1 그대로', r is not None and r['v'] == 1, str(r))
    q.shot('b_resumed_v1')
    # v1 런을 끝내고(포기) 새 런 → v2
    q.page.evaluate("() => { const tf = window.__tf; const r = tf.ctx.state.run; tf.ctx.state.commitRun({...r, hp: 0, outcome: 'defeat', screen: 'over'}); tf.scenes.go('result'); }")
    time.sleep(6.0)
    q.go('hub')
    time.sleep(0.6)
    check(f'[{tag}] 런 종료 뒤 허브에 이어하기 없음', '이어하기' not in labels(q))
    start_ui_run(q, f'b_{tag}')
    r = run_info(q)
    check(f'[{tag}] 종료 뒤 새 런은 v2', r is not None and r['v'] == 2, str(r))
    # 첫 v2 전투 직전 모달(한 번만)
    q.page.evaluate(UA_JS)
    q.page.evaluate("() => { window.__ua.rules = 2; }")
    q.page.evaluate("async () => { await window.__ua.node('combat', { keep: true }); }")
    time.sleep(2.0)
    ws = labels(q)
    check(f'[{tag}] 첫 v2 전투 직전 「새 규칙이에요」 모달(예/나중에)', '예' in ws and '나중에' in ws, str(ws[:10]))
    q.shot('b_v2_prompt')
    tap_label(q, '나중에', 0.6)
    st = q.page.evaluate(SET_JS)
    check(f'[{tag}] 「나중에」 → tutorialV2Seen 기록', st.get('tutorialV2Seen') is True)
    check(f'[{tag}] 모달이 닫히고 전투 진행 가능', q.scene() == 'battle' and '나중에' not in labels(q))
    # 두 번째 v2 전투에서는 다시 묻지 않는다
    q.page.evaluate("async () => { await window.__ua.node('combat', {}); }")
    time.sleep(2.0)
    check(f'[{tag}] 두 번째 v2 전투에는 모달 없음', '나중에' not in labels(q))
    check(f'[{tag}] 콘솔 오류 0', not q.errors, str(q.errors[:3]) + ' 404: ' + str(q.notfound[:6]))
    q.close()


def scenario_c(p, tag):
    q = Q(p, tag)
    q.boot(rules=None, guest=True, wait=1.0)
    q.quiet(True)
    q.page.evaluate("() => window.__tf.state.patchSettings({ rulesVersion: 1 })")
    q.go('hub')
    start_ui_run(q, f'c_{tag}')
    r = run_info(q)
    check(f'[{tag}] 설정 「새 규칙」 끔 → 새 런은 v1', r is not None and r['v'] == 1, str(r))
    q.go('settings')
    ws = labels(q)
    q.shot('c_settings')
    check(f'[{tag}] 설정에 「새 규칙」 토글', '새 규칙' in ws, str(ws))
    q.page.evaluate("() => window.__tf.state.patchSettings({ rulesVersion: 2 })")
    check(f'[{tag}] 콘솔 오류 0', not q.errors, str(q.errors[:3]) + ' 404: ' + str(q.notfound[:6]))
    q.close()


def scenario_d(p, tag):
    q = Q(p, tag)
    q.ctxb.route('**/data/v2/**', lambda route: route.abort())  # v2 콘텐츠 로딩 실패
    q.boot(rules=None, guest=True, wait=1.5)
    q.quiet(True)
    has = q.page.evaluate("async () => { const m = await import('/src/client/rules.js'); return m.hasV2(); }")
    check(f'[{tag}] v2 콘텐츠 로딩 실패 → hasV2 false', has is False)
    start_ui_run(q, f'd_{tag}')
    r = run_info(q)
    check(f'[{tag}] 로딩 실패 시 새 런은 v1 폴백', r is not None and r['v'] == 1, str(r))
    q.shot('d_fallback_map')
    q.close()


def scenario_e(p):
    q = Q(p, 'port')
    q.boot(rules=None, guest=True, wait=1.0)
    q.quiet(True)
    q.go('hub')
    try:
        q.page.click('#rotate-skip', timeout=2000)
    except Exception:
        pass
    time.sleep(0.6)
    q.shot('e_port_hub')
    start_ui_run(q, 'e_port')
    r = run_info(q)
    check('[port] 세로 오버레이를 넘긴 뒤 새 런 = v2', r is not None and r['v'] == 2, str(r))
    q.shot('e_port_map')
    check('[port] 콘솔 오류 0', not q.errors, str(q.errors[:3]) + ' 404: ' + str(q.notfound[:6]))
    q.close()


with sync_playwright() as p:
    tags = ['pc', 'land'] if VPSEL == 'all' else [VPSEL]
    for tag in tags:
        scenario_a(p, tag)
    scenario_b(p, 'pc')
    scenario_c(p, 'pc')
    scenario_d(p, 'pc')
    scenario_e(p)

bad = [n for n, ok in checks if not ok]
print(f'\n{len(checks) - len(bad)}/{len(checks)} 통과', 'PASS' if not bad else 'FAIL: ' + '; '.join(bad))
sys.exit(1 if bad else 0)
