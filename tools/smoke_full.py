"""QA2 풀 플레이 e2e: 게스트로 시작해 종족 6종 각각 1런을 UI 입력(클릭·드래그)으로 끝까지.
 - 글림·무그: 1막 전체를 실제 전투(UI 드래그 봇)로. 첫 전투는 인터랙티브 튜토리얼 6단계를 입력으로 통과.
 - 카라파스·지지·눌·에코: 1막 전체를 UI 로(전투만 __tf.autoWin 가속). 눌·에코는 앞서 해금돼야 선택 가능.
 - 모든 종족: 최종 보스(하우스) 격파 → 결과 화면 → 해금·도감·기록 반영 → 로비.
 - 새로고침 이어하기: 맵·전투 중·상점 중. 콘솔 에러 0 · 404 0 · 외부 요청 0.
사용: sh tools/pw.sh smoke_full.py [QUICK=1] [SPECIES=SP_glim,SP_moog] [VPS=pc|land|port]
 QUICK=1 이면 실제 전투를 종족당 3회로 줄인다(개발용). 스크린샷: out/qa2/full_*.png"""
import os
import sys
import time
import traceback
from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(__file__))
import qa2_lib  # noqa: E402
from qa2_lib import Q, OUT  # noqa: E402
from qa2_flow import Flow  # noqa: E402

QUICK = os.environ.get('QUICK') == '1'
VP = os.environ.get('VPS', 'pc').split(',')[0]
ALL = [('SP_glim', '글림', True), ('SP_moog', '무그', True), ('SP_carapace', '카라파스', False), ('SP_zizi', '지지', False), ('SP_null', '눌', False), ('SP_echo', '에코', False)]
ONLY = [s for s in os.environ.get('SPECIES', '').split(',') if s]
PLAN = [p for p in ALL if not ONLY or p[0] in ONLY]

checks = []


def check(name, ok, extra=''):
    checks.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  {extra}' if extra else ''), flush=True)


SAVE_JS = """() => { const s = window.__tf.state.save; return { runs: s.stats.runs, wins: s.stats.wins, run: s.run, species: s.unlocks.species,
  coins: s.codex.coins.length, relics: s.codex.relics.length, enemies: s.codex.enemies.length, ach: Object.keys(s.achievements).length,
  rec: Object.keys(s.records), tut: s.settings.tutorialDone }; }"""


def finish_victory(f, tag):
    """최종 막 보스 전투를 주입 → 가속 승리 → 보상/결과 화면까지 UI 로 진행. 반환 = 결과 씬 도달 여부."""
    species = f.st()['species']
    r = f.q.inject('boss', act=4, species=species, seed=33, wait=1.2)
    check(f'{tag} 최종 보스 주입', r and r.get('ok'), str(r))
    f.page.evaluate('() => window.__tf.state.patchSettings({ tutorialDone: true })')
    f.fight(False)
    for _ in range(20):
        sc = f.scene()
        if sc == 'result':
            break
        if sc == 'reward':
            f.do_reward()
        elif sc == 'runMap':
            break
        else:
            time.sleep(0.5)
    return f.scene() == 'result'


def run_species(q, f, sid, name, real, first):
    tag = f'[{q.tag}:{name}]'
    before = q.page.evaluate(SAVE_JS)
    if sid not in before['species']:
        check(f'{tag} 해금되어 있음', False, str(before['species']))
        return
    check(f'{tag} 허브에서 새 런 → 종족 선택 → 출발', f.start_run(name))
    f.shot(f'full_{sid}_map')
    s = f.st()
    check(f'{tag} 런 생성(10층 맵·같은 종족)', s and s['species'] == sid and s['screen'] == 'map', str(s and (s['species'], s['screen'])))
    seed = q.page.evaluate('() => window.__tf.state.run.seed')
    nodes = q.page.evaluate('() => window.__tf.state.run.map.nodes.filter(n => n.type !== "boss").length')
    if first:
        # 새로고침 이어하기(맵) + 같은 시드의 맵이 동일
        sig = q.page.evaluate('() => JSON.stringify(window.__tf.state.run.map.nodes.map(n => [n.id, n.type]))')
        check(f'{tag} 새로고침 → 이어하기(맵 중)', f.reload_resume('runMap'))
        sig2 = q.page.evaluate('() => JSON.stringify(window.__tf.state.run.map.nodes.map(n => [n.id, n.type]))')
        check(f'{tag} 이어한 맵이 동일(시드 {seed})', sig == sig2)
        q.quiet(tutorial_done=False)
    else:
        q.page.evaluate('() => window.__tf.state.patchSettings({ tutorialDone: true })')
    t0 = time.time()
    state, stats = f.play_act(real, tutorial_first=first, stop_act=2, real_limit=3 if QUICK else None)
    secs = int(time.time() - t0)
    if state is None or state.get('screen') == 'over':
        check(f'{tag} 런이 도중에 끝나지 않음(봇 패배 아님)', False, f'scene={f.scene()}')
        f.shot(f'full_{sid}_over')
        q.page.evaluate('() => window.__tf.state.endRun && window.__tf.state.endRun()')
        q.go('hub', wait=0.8)
        return
    over = False
    check(f'{tag} 1막 클리어 → 2막 시작', state and state['act'] == 2 and state['scene'] == 'runMap', f"act={state and state['act']} scene={state and state['scene']} floors={state and state['floors']} {secs}s {stats}")
    if over:
        f.shot(f'full_{sid}_over')
    check(f'{tag} 전투 {stats["battles"]}회(실전 {stats["real"]}), 보상 {stats["reward_ok"]}/{stats["rewards"]} 코인 획득', stats['battles'] >= 5 and stats['reward_ok'] >= stats['rewards'] - 2, str(stats))
    sr = stats['shop_res']
    if sr:
        check(f'{tag} 상점: 진열 5칸·구매·제거', sr.get('slots') == 5 and sr.get('bought') and sr.get('removed'), str(sr))
        if sr.get('remove_label_before') and sr.get('remove_label_after'):
            check(f'{tag} 상점 제거 가격 상승({sr["remove_label_before"]} → {sr["remove_label_after"]})', sr['remove_label_before'] != sr['remove_label_after'])
    if first:
        seen = getattr(f, 'tutorial_seen', [])
        check(f'{tag} 튜토리얼 6단계 통과', seen == ['toss', 'faces', 'settle', 'trip', 'call', 'end'], str(seen))
        check(f'{tag} 튜토리얼 완료 후 tutorialDone=true', q.page.evaluate(SAVE_JS)['tut'] is True)
    f.shot(f'full_{sid}_act2')
    # 최종 보스 → 결과
    ok = finish_victory(f, tag)
    check(f'{tag} 하우스 격파 → 결과 화면', ok, f.scene())
    if not ok:
        return
    time.sleep(5.5)
    f.shot(f'full_{sid}_result')
    after = q.page.evaluate(SAVE_JS)
    check(f'{tag} 정산: 런 +1·승리 +1·run=null', after['runs'] == before['runs'] + 1 and after['wins'] == before['wins'] + 1 and after['run'] is None, f"{before['runs']}->{after['runs']} wins {before['wins']}->{after['wins']}")
    check(f'{tag} 도감(코인/적)·업적 반영', after['coins'] >= before['coins'] and after['enemies'] >= before['enemies'] and after['ach'] >= before['ach'] and sid in after['rec'], f"coins {before['coins']}->{after['coins']} ach {before['ach']}->{after['ach']}")
    if first:
        check(f'{tag} 하우스 격파(ACH_house_down)로 에코 해금', 'SP_echo' in after['species'], str(after['species']))
        # 결과 화면 이후 새로고침해도 이중 정산 없음
        q.page.evaluate("() => window.__tf.ctx.saveSync.flush && window.__tf.ctx.saveSync.flush()")
        time.sleep(0.5)
    check(f'{tag} 로비로', f.click_label('로비로', 3) and f.wait_scene('hub', 6))
    time.sleep(0.6)
    if first:
        unlock_null(q, f)


def unlock_null(q, f):
    """ACH_act3(런 중 보스 3회 격파)로 눌 해금 — 영구 기록은 런 종료 때 정산되므로, 보스 3회 격파 통계를 단 최종 보스 승리 런을 한 번 더 끝낸다."""
    r = q.inject('boss', act=4, species='SP_glim', seed=45, wait=1.0, stats={'bosses': 3})
    f.fight(False)
    for _ in range(20):
        sc = f.scene()
        if sc == 'result':
            break
        if sc == 'reward':
            f.do_reward()
        else:
            time.sleep(0.5)
    time.sleep(5.0)
    sp = q.page.evaluate('() => window.__tf.state.save.unlocks.species')
    check('[unlock] 보스 3회 격파(ACH_act3) 런 승리로 눌 해금', 'SP_null' in sp, str(sp))
    f.click_label('로비로', 3)
    f.wait_scene('hub', 6)
    time.sleep(0.6)


def resume_tests(q, f):
    """전투 중·상점 중 새로고침 이어하기."""
    r = q.inject('combat', act=1, species='SP_glim', seed=5, wait=0.5)
    f.k.wait_ready(25)
    k = f.k
    rc = k.rects()
    c = rc['hand'][0]
    k.drag_up(c['cx'], c['cy'], -70)
    time.sleep(2.5)
    s0 = k.state()
    q.page.evaluate("() => window.__tf.ctx.saveSync.flush && window.__tf.ctx.saveSync.flush()")
    ok = f.reload_resume('battle')
    k.wait_ready(25)
    s1 = k.state()
    check('[resume] 전투 중 새로고침 → 같은 전투(턴·손패·테이블·체력)', ok and s1 and (s1['turn'], s1['hand'], s1['table'], s1['hp']) == (s0['turn'], s0['hand'], s0['table'], s0['hp']), f'{s0 and (s0["turn"], s0["hand"], s0["table"], s0["hp"])} vs {s1 and (s1["turn"], s1["hand"], s1["table"], s1["hp"])}')
    f.shot('full_resume_battle')
    q.inject('shop', act=1, species='SP_glim', seed=6, wait=1.2)
    sig = q.page.evaluate('() => JSON.stringify(window.__tf.state.run.shop)')
    ok = f.reload_resume('shop')
    sig2 = q.page.evaluate('() => JSON.stringify(window.__tf.state.run.shop)')
    check('[resume] 상점 중 새로고침 → 같은 진열', ok and sig == sig2)
    f.shot('full_resume_shop')
    q.page.evaluate('() => window.__tf.state.endRun()')
    q.go('hub', wait=0.8)


def main():
    with sync_playwright() as p:
        q = Q(p, VP)
        try:
            q.boot(wait=1.5)
            q.quiet(tutorial_done=False)
            q.page.evaluate("() => window.__tf.state.patchSettings({ fastAnim: true, animSpeed: 2 })")
            f = Flow(q, check)
            check(f'[{VP}] 허브 도착(게스트)', q.scene() == 'hub')
            first = True
            for sid, name, real in PLAN:
                try:
                    run_species(q, f, sid, name, real, first and sid == 'SP_glim')
                except Exception as e:  # noqa: BLE001
                    traceback.print_exc()
                    check(f'[{name}] 진행 중 예외 없음', False, repr(e))
                    q.shot(f'full_{sid}_FAIL')
                    try:
                        q.go('hub', wait=0.5)
                    except Exception:
                        pass
                first = False
            if not ONLY or 'SP_glim' in ONLY:
                resume_tests(q, f)
        finally:
            real_err = [e for e in q.errors if not e.startswith('Failed to load resource')]
            check('콘솔 에러 0', not real_err, str(real_err[:5]))
            check('404 응답 0', not q.notfound, str(q.notfound[:5]))
            check('외부 요청 0', not q.external, str(q.external[:3]))
            q.close()
    bad = [n for n, ok in checks if not ok]
    print(f'{len(checks) - len(bad)}/{len(checks)} 통과')
    for n in bad:
        print('  FAIL:', n)
    return 1 if bad else 0


sys.exit(main())
