"""FX69 스모크: 글림 새 런 첫 전투 열기 0 의 정산 배수 표시가 모두 엔진 값(×1.3 = 기본 ×1.0 + 시작 유물 0.3)과 같다.
수집: 엔진 multBonus·heatView·cashoutPreview, HUD 미리보기 배수(S.previewMult), 열기 띠 큰 숫자(게이지 행), 열기 툴팁 텍스트(출처 한 줄).
usage: bash tools/fx69_srv.sh start; docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_fx69.py [BASE] [tut]
결과 캡처: out/fx69/*.png"""
import sys
import time
sys.path.insert(0, '/w/tools')
import fx41_lib
from fx41_lib import S, verdict, FAILS
from playwright.sync_api import sync_playwright

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8364')
TUT = 'tut' in sys.argv[1:]
OUT = f'{fx41_lib.ROOT}/out/fx69'

GET = """() => {
  const c = window.__tf.c1, st = c.state(), run = window.__tf.ctx.state.run, b = run.battle;
  const hv = c.S.hv, heat = Math.max(0, Math.min(10, Math.round(c.S.heatShown)));
  return { heat: st.realHeat, shown: heat, multBonus: b.modifiers.multBonus, previewMult: st.mult,
           gaugeRow: hv ? hv.table[heat].mult : null, hvMult: hv ? hv.mult : null, table: c.S.disp.table.length };
}"""


def collect(s, tag):
    r = s.page.evaluate(GET)
    s.shot(f'fx69_{"tut" if TUT else "notut"}_{tag}')
    verdict(f'{tag}: 열기 0', r['heat'] == 0 and r['shown'] == 0, str(r))
    verdict(f'{tag}: 엔진 보너스 +30(글림 패시브)', r['multBonus'] == 30, str(r))
    verdict(f'{tag}: 열기 띠 배수 == 엔진 ×1.3', r['gaugeRow'] == 130 and r['hvMult'] == 130, str(r))
    verdict(f'{tag}: 정산 알약 미리보기 == 엔진 ×1.3', r['previewMult'] == 130, str(r))
    print('ROW', tag, r)
    return r


def run(page, base):
    s = S(page, False, base, OUT, 'fx69')
    s.boot()
    if TUT:
        page.evaluate("() => window.__tf.state.patchSettings({ tutorialDone: false, tutorialHints: true })")
    s.js("await __ua.node('combat', {}); await __ua.sleep(2500);")
    for _ in range(20):
        if page.evaluate("() => window.__tf.c1 ? window.__tf.c1.rects().hand.length : 0"):
            break
        time.sleep(0.5)
    time.sleep(1.0)
    collect(s, 'turn_start')
    # 열기 띠 툴팁(출처 한 줄)
    g = page.evaluate("() => window.__tf.c1.rects().gauge")
    s.move(g['x'] + g['w'] / 2, g['y'] + g['h'] / 2, 0.8)
    tip = page.evaluate("() => (window.__tf.tipLast || {}).text || ''")
    print('TIP', tip.replace('\n', ' | '))
    verdict('열기 툴팁: 표 열기 0 행 ×1.3', '열기 0 0% ×1.3' in tip, tip[:80])
    verdict('열기 툴팁: 출처 한 줄', '기본 ×1.0 + 「행운 안테나」 0.3' in tip, tip[-80:])
    s.shot(f'fx69_{"tut" if TUT else "notut"}_gauge_tip')
    # 첫 코인을 판에 올리고(토스 전까지 열기 0 유지가 아니므로 던진 뒤 열기 변화는 표만 확인)
    s.move(5, 5, 0.3)
    h = page.evaluate("() => window.__tf.c1.rects().hand")
    for i in range(len(h)):  # 글림 기본 코인들을 하나씩 선택해 던지기 전 미리보기 배수 수집
        x, y = h[i]['cx'], h[i]['cy']
        s.move(x, y, 0.5)
        r = page.evaluate(GET)
        verdict(f'hover {h[i]["id"]}: 배수 ×1.3', r['previewMult'] == 130 and r['heat'] == 0, str(r))
    s.shot(f'fx69_{"tut" if TUT else "notut"}_hover_coins')


def main():
    with sync_playwright() as p:
        br = p.chromium.launch()
        ctx = br.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True)
        page = ctx.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        run(page, BASE)
        print('errors', errs[:5])
        br.close()
    print('FAILS', FAILS)
    sys.exit(1 if FAILS else 0)


main()
