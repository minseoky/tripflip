"""FX45 스모크: 코인이 나오는 모든 화면에서 코인 툴팁 규칙(FX41: 기본/상세 2단)이 같은지 한 번에 점검한다.
화면: 전투 손패·판 위 · 보상 · 상점 · 주머니 · 도감 · 면 강화 · 이벤트 칩(대장간) · 코인 이름 참조 패널(저주 왕관).
PC: 호버 = 기본, Shift+호버 = 상세.  터치: 탭 = 기본, 롱프레스(CDP touchStart→450ms+→touchEnd) = 상세.
검사(모든 화면 공통): 코인 툴팁 정확히 1개 · 화면(640×360) 안 · 활성 버튼 위젯과 교차 0 · 기본 단계의 앞/뒤/잭팟 % 합 100 · 앞/뒤 효과 줄 ·
저주 코인은 발동 조건 칩 · "앞면(해)" 류 문자열 0 · 키워드 밑줄 패널은 상세에서만(기본은 코인 이름 참조 카드만) · 상세에는 확률 막대·앞/뒤 줄.
추가: (M) 전 코인 × 강화·양면 강화·합성 모양의 모델 전수 검사(금지 문자열·잭팟 줄·강화 표식).
usage: bash tools/fx45_srv.sh start; docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/smoke_fx45.py [BASE] [pc|touch|pc1366|all]
결과 캡처: out/fx45/s45_<모드>_<화면>_<단계>.png"""
import re
import sys
import time
sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
import fx34_lib as L34
from fx41_lib import S, inter, verdict, FAILS, reward_setup, cells, ROOT

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8322')
ARGS = [a for a in sys.argv[1:] if not a.startswith('http') and not a.startswith('--')]
WHICH = ARGS[0] if ARGS else 'all'
OUT = f'{ROOT}/out/fx45'
FORBID = re.compile(r'\((해|달)\)|(앞|뒷)면\s*\((해|달)\)|☀|🌙')
RESULTS = []  # (모드, 화면, 단계, 통과, 설명)


def now_tip(s):
    return s.page.evaluate("() => { const t = window.__tf.coinTipLast; return t && Date.now() - t.at < 700 ? t : null; }")


def verify(s, mode, screen, level, want_name=None, allow_kw=True):
    """현재 떠 있는 코인 툴팁이 level('basic'|'detail') 규칙을 지키는지 판정."""
    why = []
    tl = now_tip(s)
    tips = s.tips()
    coin = [t for t in tips if t['kind'] == 'coin']
    kw = [t for t in tips if t['kind'] == 'kw']
    if screen == 'pouch':  # 주머니 하단 정보줄(y≥296)의 고정 키워드 패널은 떠다니는 툴팁이 아니다(VER1: 후광 등 키워드 코인이 기본 단계 실패로 오판됨)
        kw = [t for t in kw if t['y'] < 296]
    if not tl:
        why.append('코인 툴팁 없음')
    else:
        if tl['level'] != level:
            why.append(f"단계 {tl['level']} ≠ {level}")
        if want_name and tl['name'] != want_name:
            why.append(f"이름 {tl['name']} ≠ {want_name}")
        kinds = [r['kind'] for r in tl['rows']]
        faces = [r['face'] for r in tl['rows'] if r['kind'] == 'face']
        texts = ' '.join((r.get('text') or '') for r in tl['rows'])
        if FORBID.search(texts):
            why.append(f'금지 문자열 {FORBID.search(texts).group(0)!r}')
        if 'title' not in kinds:
            why.append('제목 없음')
        if not ('H' in faces or 'T' in faces):
            why.append('앞/뒤 효과 줄 없음')
        if level == 'basic':
            op = [r for r in tl['rows'] if r['kind'] == 'oddsText']
            if not op:
                why.append('앞/뒤/잭팟 확률 줄 없음')
            else:
                p = op[0]['pct']
                if abs(p['H'] + p['T'] + p['E'] - 100) > 1:
                    why.append(f'확률 합 {p}')
            if kw and '추가' not in texts and '「' not in texts:
                why.append('기본 단계에 키워드 패널')
        else:
            if 'odds' not in kinds:
                why.append('상세에 확률 막대 없음')
            if not ('H' in faces and 'T' in faces):
                why.append('상세에 앞/뒤 둘 다 없음')
    if len(coin) != 1:
        why.append(f'coin 사각형 {len(coin)}개')
    for t in tips:
        if t['x'] < 0 or t['y'] < 0 or t['x'] + t['w'] > 640 or t['y'] + t['h'] > 360:
            why.append(f"화면 밖 {t['kind']} {t['x']},{t['y']},{t['w']}x{t['h']}")
    for w in s.widgets():
        if w['l'] and w['w'] > 0 and any(inter(t, w) for t in tips):
            why.append(f"버튼 가림 {w['l']}")
    ok = not why
    RESULTS.append((mode, screen, level, ok, '; '.join(why[:4])))
    verdict(f'{mode}/{screen}/{level}', ok, '; '.join(why[:4]) + (f" [{tl['name']}·kw{len(kw)}]" if tl else ''))
    return ok


def show(s, mode, screen, x, y, level, want_name=None):
    """level 단계 툴팁을 띄우고 판정·캡처. 끝나면 닫는다."""
    touch = s.touch
    if touch:
        if level == 'basic':
            s.tap(x, y, 0.6)
        else:
            s.longpress(x, y, 0.7, 0.6)
    else:
        if level == 'basic':
            s.move(x, y, 0.8)
        else:
            s.shift_move(x, y, 0.8)
    ok = verify(s, mode, screen, level, want_name)
    s.shot(f's45_{mode}_{screen}_{level}')
    if touch:
        s.tap(320, 60 if screen.startswith('battle') else 338, 0.3)  # 빈 곳 탭으로 닫기
    else:
        if level == 'detail':
            s.shift_up()
        s.move(320, 4, 0.3)
    return ok


def both(s, mode, screen, x, y, want_name=None):
    show(s, mode, screen, x, y, 'basic', want_name)
    show(s, mode, screen, x, y, 'detail', want_name)


def rects(s):
    return s.page.evaluate("() => window.__tf.c1.rects()")


def wait_hand(s):
    for _ in range(24):
        if s.page.evaluate("() => window.__tf.c1 ? window.__tf.c1.rects().hand.length : 0"):
            break
        time.sleep(0.5)
    time.sleep(0.8)


def scr_battle_hand(s, mode):
    s.js("await __ua.node('combat', {}); await __ua.sleep(2500);")
    wait_hand(s)
    h = rects(s)['hand'][1]
    both(s, mode, 'battle_hand', h['cx'], h['cy'])


def scr_battle_table(s, mode):
    got = L34.open_battle(s, 2)
    r = rects(s)
    if not got or not r['table']:
        verdict(f'{mode}/battle_table', False, '판 위에 코인이 없음')
        return
    t = r['table'][0]
    both(s, mode, 'battle_table', t['x'] + 16, t['y'] + 16)


def scr_reward(s, mode):
    reward_setup(s, 1)
    c = cells(s)[1]
    both(s, mode, 'reward', c['x'], c['y'], '독침 핀')


def scr_shop(s, mode):
    # FX57: 상점 코인은 떠다니는 툴팁이 없고 하단 설명창이 보여 준다(FX54: 터치 탭 = 선택). 코인 툴팁이 없음을 확인한다.
    s.js("await __ua.node('shop', {gold: 400}); await __ua.sleep(900);")
    x, y = 277, 96
    for level in ('basic', 'detail'):
        if s.touch:
            s.tap(x, y, 0.6) if level == 'basic' else s.longpress(x, y, 0.7, 0.6)
        elif level == 'basic':
            s.move(x, y, 0.8)
        else:
            s.shift_move(x, y, 0.8)
        coin = [t for t in s.tips() if t['kind'] == 'coin']
        ok = not coin
        RESULTS.append((mode, 'shop', level, ok, '' if ok else '코인 툴팁이 떠 있음'))
        verdict(f'{mode}/shop/{level}(코인 툴팁 없음)', ok, f'{len(coin)}개')
        s.shot(f's45_{mode}_shop_{level}')
        if not s.touch and level == 'detail':
            s.shift_up()


def scr_pouch(s, mode):
    s.js(f"await __ua.node('rest', {{pouch: {L34.POUCH!r}}}); __ua.tf().scenes.push('pouchView', {{}}); await __ua.sleep(700);")
    c = cells(s)[2]
    both(s, mode, 'pouch', c['x'], c['y'])


def scr_upgrade(s, mode):
    s.js("await __ua.node('rest', {}); await __ua.sleep(700);")
    s.wclick('면 강화') or s.click(450, 290)
    time.sleep(1.0)
    c = cells(s)[2]
    both(s, mode, 'upgrade', c['x'], c['y'])


def scr_event(s, mode):
    s.js("await __ua.event('EV_forge_of_faces', 0, {gold: 200}); await __ua.sleep(500);")
    cs = cells(s)
    if not cs:
        verdict(f'{mode}/event_chip', False, '이벤트 칩 없음')
        return
    c = cs[min(2, len(cs) - 1)]
    both(s, mode, 'event_chip', c['x'], c['y'])


def scr_coinref(s, mode):
    """코인 이름 참조 패널: 저주 왕관(뒷면 「납 조각」 추가)을 호버·Shift — 키워드 패널 안 미니 코인 카드."""
    s.js("await __ua.node('rest', {pouch: ['RAR_cursed_crown','BAS_jab','UNC_hex_doll']}); __ua.tf().scenes.push('pouchView', {}); await __ua.sleep(700);")
    c = cells(s)[0]
    show(s, mode, 'coinref', c['x'], c['y'], 'basic', '저주 왕관')
    show(s, mode, 'coinref', c['x'], c['y'], 'detail', '저주 왕관')
    # 상세에는 코인 이름 참조 패널(kw)이 있어야 한다
    if s.touch:
        s.longpress(c['x'], c['y'], 0.7, 0.6)
    else:
        s.shift_move(c['x'], c['y'], 0.8)
    n_kw = len([t for t in s.tips() if t['kind'] == 'kw'])
    verdict(f'{mode}/coinref/panel', n_kw >= 1, f'kw 패널 {n_kw}개')
    s.shot(f's45_{mode}_coinref_panel')
    if s.touch:
        s.tap(320, 4, 0.3)
    else:
        s.shift_up()


def scr_codex(s, mode):
    s.js("await __ua.node('rest', {}); const t = __ua.tf(); t.ctx.state.codex({ coins: t.ctx.contentV2.listCoins().map(c => c.id) }); t.scenes.go('codex'); await __ua.sleep(900);")
    s.click(32, 130, 0.8)  # 첫 코인 칸을 고르면 오른쪽 상세에 코인 카드(상세 단계)가 그려진다
    ok = verify(s, mode, 'codex', 'detail')
    s.shot(f's45_{mode}_codex_detail')
    return ok


SCREENS = [scr_battle_hand, scr_battle_table, scr_reward, scr_shop, scr_pouch, scr_upgrade, scr_event, scr_coinref, scr_codex]


def model_check(s):
    """(M) 전 코인 × 모양(기본·강화 앞·강화 양면·합성) — 기본/상세 모델 전수. 금지 문자열·기본 필드·잭팟 줄·강화 표식."""
    res = s.page.evaluate("""async () => {
      const C = await import('/src/client/gfx/coins.js'); const N = await import('/src/client/coinname.js');
      const content = window.__tf.ctx.contentV2; const bad = []; let n = 0;
      const re = /\\((해|달)\\)|☀|🌙/;
      const text = (m) => m.rows.map((r) => [r.text, r.flags, (r.lines || []).join(' ')].filter(Boolean).join(' ')).join(' ');
      for (const c of content.listCoins()) {
        for (const [tag, up, merged] of [['base', { H: 0, T: 0 }, false], ['upH', { H: 1, T: 0 }, false], ['upBoth', { H: 1, T: 1 }, false], ['merged', { H: 1, T: 1 }, true]]) {
          let view; try { view = content.coinView({ id: c.id, up, merged }); } catch (e) { continue; }
          n++;
          const nm = N.coinDisplayName(view); const want = tag === 'upBoth' || tag === 'merged' ? '++' : tag === 'upH' ? '+' : '';
          if (nm.suffix !== want) bad.push(c.id + ' ' + tag + ' 강화 표식 ' + nm.suffix + ' ≠ ' + want);
          if ((tag === 'merged') !== nm.merged) bad.push(c.id + ' ' + tag + ' 합성 표식');
          for (const [lv, m] of [['basic', C.coinTipModelBasic(view, {})], ['detail', C.coinTipModel(view, {})]]) {
            if (re.test(text(m))) bad.push(c.id + ' ' + tag + ' ' + lv + ' 금지 문자열: ' + text(m).match(re)[0]);
            const kinds = m.rows.map((r) => r.kind);
            if (!kinds.includes('title') || !m.rows.some((r) => r.kind === 'face' && r.face === 'H') || !m.rows.some((r) => r.kind === 'face' && r.face === 'T')) bad.push(c.id + ' ' + tag + ' ' + lv + ' 필수 줄');
            if (lv === 'basic' && !kinds.includes('oddsText')) bad.push(c.id + ' ' + tag + ' basic 확률 줄');
            const jt = C.jackpotRowText(view);
            if (!!jt !== m.rows.some((r) => r.jackpot) && lv === 'basic') bad.push(c.id + ' ' + tag + ' basic 잭팟 줄 ' + !!jt);
          }
        }
      }
      return { n, bad: bad.slice(0, 20), nbad: bad.length };
    }""")
    verdict('M/전 코인 모델 전수', res['nbad'] == 0, f"{res['n']}개 모양 검사, 위반 {res['nbad']} {res['bad'][:5]}")


def run_mode(p, mode, w, h, touch):
    br = p.chromium.launch()
    ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch, bypass_csp=True)
    page = ctx.new_page()
    s = S(page, touch, BASE, OUT, f'{mode}')
    s.boot()
    print(f'===== {mode} {w}x{h}', flush=True)
    if mode == 'pc':
        model_check(s)
    for fn in SCREENS:
        try:
            fn(s, mode)
        except Exception as e:  # noqa: BLE001
            verdict(f'{mode}/{fn.__name__}', False, f'예외 {str(e)[:160]}')
    print('errors', s.errs[:5])
    br.close()


with sync_playwright() as pw:
    plan = {'pc': [('pc', 1280, 720, False)], 'pc1366': [('pc1366', 1366, 768, False)], 'touch': [('touch', 844, 390, True)],
            'all': [('pc', 1280, 720, False), ('pc1366', 1366, 768, False), ('touch', 844, 390, True)]}[WHICH]
    for tag, w, h, touch in plan:
        run_mode(pw, tag, w, h, touch)
    print('\n표:')
    for r in RESULTS:
        print(('PASS ' if r[3] else 'FAIL ') + ' / '.join(map(str, r[:3])) + ('  ' + r[4] if r[4] else ''))
    print('FAILS', FAILS)
    sys.exit(1 if FAILS else 0)
