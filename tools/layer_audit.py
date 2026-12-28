"""UI 레이어 감사(FX20): 전투(v1·v2) 상태마다 호버 대상에 포인터를 올리고, 프레임 큐(zlayers.js)가 기록한 window.__tf.layerLog() 로
(1) 그리기 순서가 계층 규약(Z 값 오름차순)과 맞는지, (2) 서로 겹치는 사각형 쌍에서 낮은 계층이 높은 계층 위에 그려지지 않았는지 검사한다.
또 툴팁이 떠 있는 동안 안내 줄('info' 항목)의 사각형이 툴팁과 겹치면 위반으로 본다(툴팁이 떠 있으면 안내 줄은 쉬어야 한다).
사용: bash tools/fx20_srv.sh start
      docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/layer_audit.py [BASE] [--res WxH,...]
결과: out/fx20/layer_audit.json · 표준출력(위반 0 이어야 통과)."""
import json
import os
import sys
from playwright.sync_api import sync_playwright

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8283')
ROOT = '/w' if os.path.isdir('/w') else os.path.abspath('.')
OUT = f'{ROOT}/out/fx20'
os.makedirs(OUT, exist_ok=True)
RES = [(1280, 720, False), (844, 390, True)]
if '--res' in sys.argv:
    RES = [(int(r.split('x')[0]), int(r.split('x')[1]), int(r.split('x')[0]) < 900) for r in sys.argv[sys.argv.index('--res') + 1].split(',')]

GO_JS = """
async ({v2, seed}) => {
  const tf = window.__tf; const ctx = tf.ctx;
  const rr = await import('/src/client/rules.js');
  const nav = await import('/src/client/nav.js');
  const content = v2 ? rr.contentV2() : ctx.content;
  let { run } = rr.createRun(content, { seed, speciesId: 'SP_glim', dose: 0, ...(v2 ? { rulesVersion: 2 } : {}) });
  const n = run.map.nodes.find((x) => x.type === 'combat');
  run.map.start.push(n.id);
  const r = rr.dispatchRun(ctx.content, run, { type: 'selectNode', node: n.id });
  run = r.run;
  ctx.state.commitRun(run);
  tf.scenes.go(nav.sceneForRunScreen(run.screen), r.battleEvents ? { events: r.battleEvents } : undefined);
  return run.screen;
}
"""
LOG_JS = "() => ({ log: window.__tf.layerLog ? window.__tf.layerLog() : [], tips: (window.__tf.tipDrawn || []).filter((t) => Date.now() - t.at < 250), targets: window.__tf.tipTargets ? window.__tf.tipTargets() : [] })"


# FX26 정보 위계: 한 프레임에 그려진 P2(학습·맥락) 항목은 1개 이하 — src/client/gfx/infohier.js P2_LOG_IDS 와 같은 목록
P2_IDS = {'tutorial', 'explain', 'tooltip', 'causeBubble', 'hintLine'}


def inter(a, b):
    return min(a['x'] + a['w'], b['x'] + b['w']) - max(a['x'], b['x']) > 0 and min(a['y'] + a['h'], b['y'] + b['h']) - max(a['y'], b['y']) > 0


def check(state, d):
    bad = []
    log = d['log']
    for i in range(1, len(log)):
        if log[i]['layer'] < log[i - 1]['layer']:
            bad.append({'state': state, 'under': log[i - 1]['id'], 'over': log[i]['id'], 'why': '그리기 순서가 계층 규약과 다름'})
    for i, a in enumerate(log):
        for b in log[i + 1:]:  # b 가 나중에 그려진 = 위
            if a['rect'] and b['rect'] and a['layer'] > b['layer'] and inter(a['rect'], b['rect']):
                bad.append({'state': state, 'under': b['id'], 'over': a['id'], 'why': '높은 계층이 낮은 계층 아래'})
    tip = next((x for x in log if x['name'] == 'TOOLTIP'), None)
    for nm in ('info', 'hintLine'):
        info = next((x for x in log if x['id'] == nm), None)
        if tip and info and info['rect'] and tip['rect'] and inter(info['rect'], tip['rect']):
            bad.append({'state': state, 'under': nm, 'over': 'tooltip', 'why': '툴팁 아래 안내 줄이 겹쳐 그려짐(쉬어야 함)'})
    # FX34 규칙: 한 대상의 툴팁은 한 덩어리 — 지연 등장 패널(키워드 패널·공식 상자)은 부모 툴팁 rect 와 겹치지 않고 서로도 겹치지 않는다(맞닿기만)
    tips = []
    for x in d.get('tips', []):  # tipDrawn 은 프레임마다 쌓인다 — 같은 종류·같은 rect 는 한 번만(최신 프레임 기준)
        if not any(x['kind'] == y['kind'] and (x['x'], x['y'], x['w'], x['h']) == (y['x'], y['y'], y['w'], y['h']) for y in tips):
            tips.append(x)
    last = max((x['at'] for x in tips), default=0)
    tips = [x for x in tips if x['at'] >= last - 40]  # 가장 최근 프레임에서 그려진 것만
    for i, a in enumerate(tips):
        for b in tips[i + 1:]:
            if inter(a, b):
                bad.append({'state': state, 'under': a['kind'], 'over': b['kind'], 'why': '지연 등장 패널이 부모(또는 다른) 툴팁 rect 와 겹침 — 부모 rect 를 회피해야 함'})
    p2 = [x['id'] for x in log if x['id'] in P2_IDS and x['rect']]
    if len(p2) > 1:
        bad.append({'state': state, 'under': p2[0], 'over': p2[1], 'why': f'동시 P2 {len(p2)}개({", ".join(p2)}) — 학습·맥락 정보는 한 번에 1개'})
    return bad


def main():
    viol = []
    seen = 0
    with sync_playwright() as p:
        br = p.chromium.launch()
        for (w, h, touch) in RES:
            for v2 in (True, False):
                ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch, bypass_csp=True)
                page = ctx.new_page()
                page.goto(f'{BASE}/?debug=1')
                page.wait_for_function('() => window.__tfReady === true', timeout=30000)
                page.evaluate(GO_JS, {'v2': v2, 'seed': 5})
                page.wait_for_timeout(2500)
                tag = f"{'v2' if v2 else 'v1'}_{w}x{h}"
                for k in range(3):  # 해설 카드 등 첫 장면 모달 정리
                    page.mouse.click(w * 0.92, h * 0.68)
                    page.wait_for_timeout(300)
                targets = page.evaluate(LOG_JS)['targets']
                pts = [(t['x'] + (t['w'] >> 1), t['y'] + (t['h'] >> 1), t['key']) for t in targets][:40] if targets else []
                pts += [(320, 330, 'free'), (60, 200, 'gauge'), (500, 300, 'enemy'), (500, 120, 'intent'), (100, 20, 'relic'), (30, 300, 'bust'), (30, 340, 'pouch'), (590, 300, 'cashout'), (590, 275, 'throw')]
                pts += [(x, 312, f'hand{x}') for x in (225, 265, 305, 345, 385)] + [(x, 190, f'table{x}') for x in (200, 240, 280, 330)]
                for (lx, ly, key) in pts:
                    page.mouse.move(lx * w / 640, ly * h / 360)
                    page.wait_for_timeout(450)
                    d = page.evaluate(LOG_JS)
                    seen += 1
                    viol += check(f'{tag}:{key}', d)
                    if d['tips'] and not os.path.exists(f'{OUT}/layer_{tag}.png'):
                        page.screenshot(path=f'{OUT}/layer_{tag}.png')
                ctx.close()
        br.close()
    json.dump({'states': seen, 'violations': viol}, open(f'{OUT}/layer_audit.json', 'w'), ensure_ascii=False, indent=1)
    print(f'상태 {seen}개 · 위반 {len(viol)}건')
    for v in viol[:30]:
        print(' ', v)
    sys.exit(1 if viol else 0)


main()
