"""K9 스모크: 클라이언트 진단 로그 → POST /api/diag → STORE_DIR/diag.ndjson.
휴식 합성 시나리오의 태그 시퀀스(rest:enter → rest:choose → rest:resume → rest:done → scene:go runMap), 에러 주입 전송,
설정 끄면 전송 안 함, 설정 화면 토글 캡처(out/k9/*.png).
사용(서버는 BUILD_SHA=k9smoke, STORE_DIR 는 둘째 인자와 같게 — tools/fx13_srv.sh 참고): rm -rf out/qa_store_k9; STORE_DIR=out/qa_store_k9 PORT=8241 COOKIE_SECURE=false BUILD_SHA=k9smoke node src/server/server.js &
      docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_k9.py [BASE_URL] [STORE_DIR]"""
import json
import os
import sys
import time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8241'
STORE = sys.argv[2] if len(sys.argv) > 2 else ('/w/out/qa_store_k9' if os.path.isdir('/w') else os.path.abspath('out/qa_store_k9'))
OUT = '/w/out/k9' if os.path.isdir('/w') else os.path.abspath('out/k9')
os.makedirs(OUT, exist_ok=True)
DIAG = os.path.join(STORE, 'diag.ndjson')
checks = []


def check(name, ok, extra=''):
    checks.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  {extra}' if extra else ''), flush=True)


def items():
    if not os.path.exists(DIAG):
        return []
    out = []
    for line in open(DIAG, encoding='utf8'):
        line = line.strip()
        if line:
            rec = json.loads(line)
            for it in rec['items']:
                it['sid'] = rec['sid']
                it['meta'] = rec.get('meta')
                out.append(it)
    return out


SETUP = """async () => {
  const P = await import('/src/shared/pouch.js');
  const tf = window.__tf; const c = tf.ctx.content; let r = tf.state.run;
  let pouch = r.pouch;
  const id = pouch.cards[0].id;
  pouch = P.addCoin(c, pouch, id).pouch;
  r = { ...r, pouch, screen: 'rest', rest: {}, battle: null, hp: Math.max(1, r.maxHp - 20) };
  tf.state.commitRun(r);
  tf.scenes.go('rest');
  const g = P.mergeCandidates(c, pouch)[0];
  return { a: g.insts[0], b: g.insts[1] };
}"""

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={'width': 1280, 'height': 720}, bypass_csp=True)
    posts = []
    pg.on('request', lambda r: posts.append(r.url) if '/api/diag' in r.url else None)
    pg.goto(f'{BASE}/?debug=1&rules=1')
    pg.wait_for_function('() => window.__tfReady === true', timeout=25000)
    time.sleep(0.8)

    def click(label):
        return pg.evaluate('(l) => window.__tf.click(l)', label)

    def scene():
        return pg.evaluate('() => window.__tf.scene()')

    for _ in range(40):
        if scene() == 'title':
            break
        time.sleep(0.2)
    click('시작하기')
    time.sleep(0.6)
    pg.click('text=게스트로 시작')
    time.sleep(1.0)
    click('새 런')
    time.sleep(0.8)
    click('출발')
    time.sleep(1.2)
    for _ in range(6):
        pg.evaluate('() => window.__tf.scenes.dispatchInput({type:"pointerdown",x:320,y:200,button:0,pointerType:"mouse"})')
        time.sleep(0.15)
        pg.evaluate('() => window.__tf.scenes.dispatchInput({type:"pointerup",x:320,y:200,button:0,pointerType:"mouse"})')
        time.sleep(0.15)

    # 1) 휴식 합성 시나리오
    pair = pg.evaluate(SETUP)
    time.sleep(1.2)
    ws = [w for w in pg.evaluate('() => window.__tf.widgets()') if w['w'] == 188 and w['h'] == 82]
    w = ws[2]
    for ty in ('pointermove', 'pointerdown', 'pointerup'):
        pg.evaluate('([ty,x,y]) => window.__tf.scenes.dispatchInput({type:ty,x,y,button:0,pointerType:"mouse"})', [ty, w['x'] + 90, w['y'] + 40])
    time.sleep(0.6)
    check('합성 선택 → pouchView', scene() == 'pouchView', scene())
    pg.evaluate('(r) => window.__tf.scenes.pop(r)', pair)
    time.sleep(0.8)
    pg.screenshot(path=f'{OUT}/rest_result.png')
    ok = False
    for _ in range(40):
        time.sleep(0.2)
        if scene() == 'runMap':
            ok = True
            break
    check('합성 후 맵으로', ok, scene())
    pg.evaluate('() => window.__tf.ctx.diag.flush()')
    time.sleep(0.8)
    its = items()
    tags = [i['tag'] for i in its]
    # 마지막 rest:enter 이후 시퀀스에서 순서대로 나타나는지
    start = max(i for i, t in enumerate(tags) if t == 'rest:enter')
    seq = tags[start:]
    want = ['rest:enter', 'rest:choose', 'rest:resume', 'rest:done']
    pos = 0
    for t in seq:
        if pos < len(want) and t == want[pos]:
            pos += 1
    check('태그 시퀀스 rest:enter→choose→resume→done', pos == len(want), ' '.join(seq[:30]))
    go_map = [i for i in its[start:] if i['tag'] == 'scene:go' and (i['d'] or {}).get('id') == 'runMap']
    check('scene:go runMap 기록', len(go_map) >= 1)
    check('rest:warn 없음(정상 경로)', 'rest:warn' not in seq, str([i for i in its[start:] if i['tag'] == 'rest:warn']))
    res = [i for i in its[start:] if i['tag'] == 'rest:resume']
    check('rest:resume 요약(svc=merge, a/b 있음, 취소 아님)', res and res[0]['d'].get('svc') == 'merge' and res[0]['d'].get('a') and res[0]['d'].get('b') and not res[0]['d'].get('cancel'), str(res[:1]))
    check('rest:act 성공 이벤트 종류 기록', any(i['tag'] == 'rest:act' and i['d'].get('ok') and i['d'].get('ev') for i in its[start:]))
    txt = open(DIAG, encoding='utf8').read().lower()
    check('닉네임·비밀번호 없음', 'password' not in txt and 'nick' not in txt)
    meta = its[0]['meta'] or {}
    check('메타: ua·vp·build', meta.get('ua') and meta.get('vp') and meta.get('build') == 'k9smoke', str(meta))
    check('세션 ID 16자 hex', len(its[0]['sid']) == 16)

    # 2) 에러 주입 → 5초 디바운스를 기다리지 않고 전송
    n0 = len(items())
    pg.evaluate("() => { setTimeout(() => { throw new Error('k9-inject-on'); }, 0); }")
    time.sleep(4.5)
    new = items()[n0:]
    check('에러 주입 → 전송됨(error 태그)', any(i['tag'] == 'error' and 'k9-inject-on' in json.dumps(i['d']) for i in new), str(new[:3]))
    pg.evaluate("() => { console.error('k9-console-on', {a: 1}); }")
    time.sleep(4.5)
    check('console.error 전송됨', any(i['tag'] == 'console.error' and 'k9-console-on' in json.dumps(i['d']) for i in items()))

    # 3) 거부 로그: 엔진이 거부하는 행동
    pg.evaluate("() => { window.__tf.ctx.diag.urgent('rejected', { reason: 'probe', act: 'x' }); }")

    # 4) 설정 화면 캡처 + 끄기
    pg.evaluate("() => window.__tf.scenes.go('settings')")
    time.sleep(0.8)
    pg.screenshot(path=f'{OUT}/settings_pc.png')
    labels = [w['label'] for w in pg.evaluate('() => window.__tf.widgets()')]
    check('설정에 「오류 진단 로그 보내기」 토글', any('오류 진단 로그' in l for l in labels), str(labels)[:200])
    pg.evaluate("() => window.__tf.click('오류 진단 로그 보내기')")
    time.sleep(0.4)
    off = pg.evaluate('() => window.__tf.state.settings.diagLog')
    check('토글 → settings.diagLog=false', off is False, str(off))
    n_posts = len(posts)
    n0 = len(items())
    pg.evaluate("() => { setTimeout(() => { throw new Error('k9-inject-off'); }, 0); console.error('k9-console-off'); }")
    time.sleep(6.5)
    pg.evaluate("() => window.dispatchEvent(new Event('pagehide'))")
    time.sleep(0.8)
    check('끄면 전송 안 함(POST 없음·파일 불변)', len(posts) == n_posts and len(items()) == n0 and 'k9-inject-off' not in open(DIAG, encoding='utf8').read(), f'posts {len(posts) - n_posts}')
    # 다시 켜면 다시 보낸다
    pg.evaluate("() => window.__tf.click('오류 진단 로그 보내기')")
    time.sleep(0.3)
    pg.evaluate("() => { window.__tf.ctx.diag.log('k9-back-on'); window.__tf.ctx.diag.flush(); }")
    time.sleep(0.8)
    check('다시 켜면 전송 재개', any(i['tag'] == 'k9-back-on' for i in items()))
    b.close()

    b = p.chromium.launch()
    m = b.new_page(viewport={'width': 390, 'height': 844}, bypass_csp=True, has_touch=True, is_mobile=True)
    m.goto(f'{BASE}/?debug=1&rules=1')
    m.wait_for_function('() => window.__tfReady === true', timeout=25000)
    time.sleep(1.0)
    m.evaluate("() => { window.__tf.state.save || 0; }")
    for _ in range(40):
        if m.evaluate('() => window.__tf.scene()') == 'title':
            break
        time.sleep(0.2)
    m.evaluate("() => window.__tf.scenes.go('settings')")
    time.sleep(0.8)
    m.screenshot(path=f'{OUT}/settings_mobile.png')
    b.close()

fails = [n for n, ok in checks if not ok]
print(f'{len(checks) - len(fails)}/{len(checks)} 통과')
sys.exit(1 if fails else 0)
