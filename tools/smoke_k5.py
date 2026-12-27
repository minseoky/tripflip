"""K5 스모크: 가짜 런 요약(승리·패배)을 결과 씬에 주입 → 결과·도감 탭·통계·일일 도전·계정을 열고 캡처, 세이브 왕복 확인.
사용: STORE_DIR=out/qa_store_k5 PORT=8235 COOKIE_SECURE=false node src/server/server.js &
      docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_k5.py [BASE_URL]
캡처: out/k5/*.png (1280x720, 모바일 가로 844x390, 세로 390x844)."""
import json
import os
import sys
import time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else os.environ.get('BASE', 'http://localhost:8235')
OUT = '/w/out/k5' if os.path.isdir('/w') else os.path.abspath('out/k5')
os.makedirs(OUT, exist_ok=True)
VPS = [v for v in [('pc', 1280, 720), ('land', 844, 390), ('port', 390, 844)] if v[0] in os.environ.get('K5_VPS', 'pc,land,port').split(',')]

errors = []
external = []
checks = []


def check(name, ok, extra=''):
    checks.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  {extra}' if extra else ''))


def scene(page):
    return page.evaluate('() => window.__tf && window.__tf.scene()')


def wait_scene(page, sid, timeout=8):
    t0 = time.time()
    while time.time() - t0 < timeout:
        if scene(page) == sid:
            return True
        time.sleep(0.1)
    return False


def click(page, label, timeout=3):
    t0 = time.time()
    while time.time() - t0 < timeout:
        if page.evaluate('(l) => window.__tf.click(l)', label):
            time.sleep(0.25)
            return True
        time.sleep(0.1)
    return False


def pick_tab(page, y, index, x=12):
    # 탭 위젯(라벨 없음)은 __tf.widgets 에 안 잡히므로 디버그 훅으로 y 좌표가 맞는 tabs 위젯의 onChange 를 직접 부른다
    ok = page.evaluate('''([y, i, x]) => {
      for (const u of window.__tf.ctx.debugUis || []) {
        for (const w of u.widgets()) {
          if (w.type === 'tabs' && w.y === y && w.x === x) { w.active = i; w.onChange(w.items[i].id, i, w); return true; }
        }
      }
      return false;
    }''', [y, index, x])
    time.sleep(0.45)
    return ok


def shot(page, name):
    page.screenshot(path=f'{OUT}/{name}.png')


def dismiss_rotate(page):
    """세로 폰 「가로로 돌려 주세요」 오버레이(의도된 동작)는 「세로로 계속하기」 로 닫는다(방문당 1회 — 새로고침 뒤 다시 뜸)."""
    if page.is_visible('#rotate-skip'):
        page.click('#rotate-skip')


def boot(page):
    page.goto(f'{BASE}/?debug=1&rules=1')
    page.wait_for_function('() => window.__tfReady === true', timeout=20000)
    time.sleep(0.8)
    dismiss_rotate(page)
    click(page, '시작하기')
    page.click('text=게스트로 시작')
    return wait_scene(page, 'hub')


INJECT = """async ([victory, dose, species, extra]) => {
  const m = await import('/src/client/meta/fake.js');
  const c = window.__tf.ctx;
  const summary = m.fakeSummary(c.content, { victory, dose, speciesId: species });
  const run = m.fakeRun(c.content, { victory, dose, speciesId: species, extraCoins: extra });
  run.seenElites = ['EL_x'];
  window.__tf.scenes.go('result', { summary, run });
  return { total: summary.score.total };
}"""


def goto_scene(page, sid, params=None):
    page.evaluate('([s, p]) => window.__tf.scenes.go(s, p)', [sid, params or {}])
    wait_scene(page, sid)


def push_scene(page, sid):
    page.evaluate('(s) => window.__tf.scenes.push(s)', sid)
    time.sleep(0.5)


def result_flow(page, tag, victory, full):
    coins = page.evaluate("() => window.__tf.ctx.content.listCoins({rarity:'uncommon'}).slice(0,3).map(c=>c.id)")
    info = page.evaluate(INJECT, [victory, 2 if victory else 0, 'SP_glim' if victory else 'SP_moog', coins])
    check(f'{tag} 결과 씬 진입', wait_scene(page, 'result'), str(info))
    kind = 'win' if victory else 'lose'
    if full:
        for i, d in enumerate([0.4, 1.4, 1.8, 2.5, 3.5]):
            time.sleep(d)
            shot(page, f'result_{kind}_{tag}_{i}')
    else:
        time.sleep(1.0)
        page.evaluate("() => window.__tf.scenes.dispatchInput({type:'pointerdown',x:5,y:5,button:0,pointerType:'mouse'})")
        time.sleep(5.0)
    shot(page, f'result_{kind}_{tag}_final')
    return info


def run_viewport(p, tag, w, h, mobile):
    ctxb = p.chromium.launch().new_context(viewport={'width': w, 'height': h}, bypass_csp=True, is_mobile=mobile, has_touch=mobile, device_scale_factor=1)
    page = ctxb.new_page()
    page.on('pageerror', lambda e: errors.append(f'{tag} pageerror {e}'))
    page.on('console', lambda m: errors.append(f'{tag} console {m.text}') if m.type == 'error' and 'bgm' not in m.text and '404' not in m.text else None)
    page.on('request', lambda r: external.append(r.url) if not r.url.startswith(BASE) and not r.url.startswith('data:') and not r.url.startswith('blob:') else None)
    page.on('dialog', lambda d: d.accept('잽'))
    check(f'{tag} 허브 진입', boot(page))
    full = tag == 'pc'
    # 승리 → 패배
    result_flow(page, tag, True, full)
    save = page.evaluate('() => { const s = window.__tf.state.save; return { runs: s.stats.runs, wins: s.stats.wins, ach: Object.keys(s.achievements).length, codexCoins: s.codex.coins.length, run: s.run, species: s.unlocks.species.length }; }')
    check(f'{tag} 승리 정산: runs=1 wins=1, 업적·도감·해금 반영, run=null', save['runs'] == 1 and save['wins'] == 1 and save['ach'] > 0 and save['codexCoins'] > 0 and save['run'] is None, str(save))
    check(f'{tag} 하우스 격파 → 종족 해금(에코)', save['species'] >= 5, str(save))
    click(page, '로비로')
    check(f'{tag} 로비로 → 허브', wait_scene(page, 'hub'))
    if full:
        result_flow(page, tag, True, False)
        check(f'{tag} 한 판 더 → 새 런(같은 종족)', click(page, '한 판 더') and wait_scene(page, 'runMap'))
        r = page.evaluate('() => { const r = window.__tf.state.run; return r && { sp: r.speciesId, dose: r.dose }; }')
        check(f'{tag} 한 판 더 런 정보', r and r['sp'] == 'SP_glim', str(r))
        goto_scene(page, 'hub')
        page.evaluate('() => window.__tf.state.endRun()')
    result_flow(page, tag, False, full)
    save2 = page.evaluate('() => window.__tf.state.save.stats')
    want = 3 if full else 2
    check(f'{tag} 패배 정산: runs={want}', save2['runs'] == want, str(save2))
    # 저장된 진행 → 새로고침 → 복원
    page.evaluate("() => window.__tf.ctx.saveSync.flush && window.__tf.ctx.saveSync.flush()")
    time.sleep(0.5)
    before = page.evaluate('() => JSON.stringify([window.__tf.state.save.stats, window.__tf.state.save.codex, window.__tf.state.save.achievements, window.__tf.state.save.records])')
    page.reload()
    page.wait_for_function('() => window.__tfReady === true', timeout=20000)
    time.sleep(1.0)
    dismiss_rotate(page)
    click(page, '시작하기')
    time.sleep(0.5)
    if scene(page) == 'login':
        page.click('text=게스트로 시작')
    wait_scene(page, 'hub')
    after = page.evaluate('() => JSON.stringify([window.__tf.state.save.stats, window.__tf.state.save.codex, window.__tf.state.save.achievements, window.__tf.state.save.records])')
    check(f'{tag} 세이브 왕복(저장→새로고침→복원) 동일', before == after, '' if before == after else f'{before[:200]} != {after[:200]}')
    # 도감 탭들
    click(page, '도감')
    check(f'{tag} 도감 push', wait_scene(page, 'codex'))
    time.sleep(0.6)
    for i, label in enumerate(['coins', 'relics', 'items', 'enemies', 'species', 'achievements']):
        check(f'{tag} 도감 탭 {label}', pick_tab(page, 38, i))
        shot(page, f'codex_{i}_{tag}')
    # 코인 탭 다시 + 희귀 필터
    pick_tab(page, 38, 0)
    pick_tab(page, 68, 4)
    shot(page, f'codex_rare_{tag}')
    pick_tab(page, 68, 0)
    check(f'{tag} 도감 검색(prompt)', click(page, '검색'))
    time.sleep(0.5)
    shot(page, f'codex_search_{tag}')
    q = page.evaluate("() => { for (const u of window.__tf.ctx.debugUis || []) for (const w of u.widgets()) if (w.type === 'list') return w.items.length; return -1; }")
    check(f'{tag} 검색 결과 행 수 ≥1', q >= 1, str(q))
    page.keyboard.press('Escape')
    time.sleep(0.2)
    wd = page.evaluate("() => { const w = window.__tf.widgets().find(i => i.type === 'list'); return w; }")
    check(f'{tag} 도감 리스트 위젯', wd is not None)
    click(page, '닫기')
    check(f'{tag} 도감 닫기 → 허브', wait_scene(page, 'hub'))
    # 통계(종족별 막대가 보이도록 기록을 더 쌓는다)
    page.evaluate('''async () => {
      const m = await import('/src/client/meta/fake.js'); const st = await import('/src/client/meta/settle.js');
      const c = window.__tf.ctx; const S = window.__tf.state;
      const plan = [['SP_carapace', true, 1], ['SP_carapace', false, 0], ['SP_zizi', false, 0], ['SP_zizi', false, 1], ['SP_glim', false, 0], ['SP_echo', true, 3], ['SP_moog', true, 0]];
      for (const [sp, v, d] of plan) { const sum = m.fakeSummary(c.content, { victory: v, speciesId: sp, dose: d }); S.setSave(st.settleRun(c.content, S.save, sum, { run: null, now: Date.now() }).save); }
    }''')
    click(page, '통계')
    time.sleep(1.4)
    shot(page, f'stats_{tag}')
    click(page, '닫기')
    # 일일 도전
    click(page, '일일 도전')
    check(f'{tag} 일일 도전 진입', wait_scene(page, 'daily'))
    time.sleep(0.8)
    shot(page, f'daily_{tag}')
    d = page.evaluate("() => window.__tf.widgets().find(w => w.label === '도전')")
    check(f'{tag} 일일 도전 버튼 활성(런 한 번 끝냄)', d is not None and not d['disabled'], str(d))
    if full:
        click(page, '도전')
        check(f'{tag} 도전 → 런 시작(맵)', wait_scene(page, 'runMap'))
        run = page.evaluate('() => { const r = window.__tf.state.run; return r && { daily: r.daily, sp: r.speciesId }; }')
        check(f'{tag} 일일 런 daily 날짜 기록', run and run['daily'], str(run))
        goto_scene(page, 'hub')
        # 일일 런을 결과로 → 기록 반영 + 도전 완료 표시
        page.evaluate("""async () => {
          const m = await import('/src/client/meta/fake.js'); const c = window.__tf.ctx;
          const r = window.__tf.state.run;
          const sum = m.fakeSummary(c.content, { victory: false, speciesId: r.speciesId, dose: r.dose, daily: r.daily });
          window.__tf.scenes.go('result', { summary: sum, run: { ...r, outcome: 'defeat', screen: 'over' } });
        }""")
        time.sleep(2.5)
        page.evaluate("() => window.__tf.scenes.dispatchInput({type:'pointerdown',x:5,y:5,button:0,pointerType:'mouse'})")
        time.sleep(1.5)
        click(page, '로비로')
        wait_scene(page, 'hub')
        click(page, '일일 도전')
        wait_scene(page, 'daily')
        time.sleep(0.6)
        shot(page, f'daily_done_{tag}')
        goto_scene(page, 'hub')
        click(page, '통계')
        time.sleep(1.4)
        shot(page, f'stats_daily_{tag}')
        click(page, '닫기')
        click(page, '일일 도전')
        wait_scene(page, 'daily')
        d2 = page.evaluate("() => window.__tf.widgets().find(w => w.label === '오늘은 완료')")
        check(f'{tag} 도전 완료 후 버튼 비활성', d2 is not None and d2['disabled'], str(d2))
    goto_scene(page, 'hub')
    # 계정
    click(page, '계정 · 로그인')
    check(f'{tag} 계정 push', wait_scene(page, 'account'))
    time.sleep(0.5)
    shot(page, f'account_{tag}')
    click(page, '진행 데이터 삭제')
    time.sleep(0.4)
    shot(page, f'account_modal_{tag}')
    ctxb.close()


def main():
    with sync_playwright() as p:
        for tag, w, h in VPS:
            run_viewport(p, tag, w, h, tag != 'pc')
    check('콘솔 에러 0', not errors, '; '.join(errors[:5]))
    check('외부 요청 0', not external, ', '.join(external[:3]))
    bad = [n for n, ok in checks if not ok]
    print(f'\n{len(checks) - len(bad)}/{len(checks)} 통과')
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
