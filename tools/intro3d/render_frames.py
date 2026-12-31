"""INTRO1 헤드리스 프레임 렌더러 — Playwright + Chromium 소프트웨어 WebGL(SwiftShader).

usage (호스트에서):
  docker run --rm --cpus=3 --user $(id -u):$(id -g) -e HOME=/tmp -v $REPO:/w -w /w lunch-pw:1 \
    nice -n 19 python3 tools/intro3d/render_frames.py --frames 0-449 [--w 1920 --h 1080] [--out out/intro2/frames] [--lofi 0.3] [--silhouette R|L|canon:right:dorsal:present]
옵션:
  --frames  "0-449" | "0,60,119" | "100-140:2"(간격)
  --prefix  출력 파일 접두(기본 f_) → <out>/<prefix>0000.png
  --verify  같은 프레임을 두 번(다른 순서로) 그려 바이트 동일성 검사(결정성)
  --audit   손 변형 감사(⑥) JSON 을 out/intro2/deform_audit.json 에
  --camera  카메라 실제 경로(손떨림 포함) JSON 을 out/intro2/camera_path.json 에
  --glb     정적 메시 .glb 를 assets/intro3d/glb/ 에
포트를 열지 않는다: http://intro3d.local/ 요청을 page.route 로 저장소 파일에 연결한다.
"""
import argparse, base64, hashlib, json, mimetypes, os, sys, time
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
HOST = 'http://intro3d.local'
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']


def parse_frames(spec):
    if spec.startswith('@'):  # @파일: 쉼표 목록이 든 파일(예: osc_reference.py list 출력)
        spec = open(os.path.join(ROOT, spec[1:])).read().strip()
    out = []
    for part in spec.split(','):
        step = 1
        if ':' in part:
            part, s = part.split(':'); step = int(s)
        if '-' in part:
            a, b = part.split('-'); out += list(range(int(a), int(b) + 1, step))
        elif part:
            out.append(int(part))
    return out


def serve(route):
    url = route.request.url
    path = url[len(HOST):].split('?')[0]
    fp = os.path.normpath(os.path.join(ROOT, path.lstrip('/')))
    if not fp.startswith(ROOT) or not os.path.isfile(fp):
        route.fulfill(status=404, body='not found'); return
    ctype = mimetypes.guess_type(fp)[0] or 'application/octet-stream'
    if fp.endswith('.js') or fp.endswith('.mjs'):
        ctype = 'text/javascript'
    with open(fp, 'rb') as f:
        route.fulfill(status=200, body=f.read(), headers={'content-type': ctype, 'cache-control': 'no-store'})


def open_page(p, w, h, ss=1.5, extra=''):
    br = p.chromium.launch(args=ARGS)
    pg = br.new_page(viewport={'width': w, 'height': h})
    logs = []
    pg.on('console', lambda m: logs.append(f'[{m.type}] {m.text}'))
    pg.on('pageerror', lambda e: logs.append(f'[pageerror] {e}'))
    pg.route(HOST + '/**', serve)
    pg.goto(f'{HOST}/assets/intro3d/scene/index.html?w={w}&h={h}&ss={ss}{extra}')
    pg.wait_for_function('window.introReady || window.introError', timeout=120000)
    err = pg.evaluate('window.introError || null')
    if err:
        print('\n'.join(logs)); raise SystemExit('init error: ' + err)
    return br, pg, logs


SIL = """async ([n, id]) => {
  window.intro.renderSilhouette(n, id);
  return { url: document.getElementById('c').toDataURL('image/png'), render: 0, encode: 0 };
}"""

CANON = """async ([h, v, p, bag]) => {
  window.intro.renderCanonical(h, v, p, !!bag);
  return { url: document.getElementById('c').toDataURL('image/png'), render: 0, encode: 0 };
}"""

GRAB = """async (n) => {
  const t0 = performance.now();
  window.intro.renderFrame(n);
  const t1 = performance.now();
  const url = document.getElementById('c').toDataURL('image/png');
  return { url, render: t1 - t0, encode: performance.now() - t1 };
}"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--frames', default='0-449')
    ap.add_argument('--w', type=int, default=1920)
    ap.add_argument('--h', type=int, default=1080)
    ap.add_argument('--ss', type=float, default=1.5)
    ap.add_argument('--out', default='out/intro2/frames')
    ap.add_argument('--prefix', default='f_')
    ap.add_argument('--verify', action='store_true')
    ap.add_argument('--audit', action='store_true')
    ap.add_argument('--camera', action='store_true')
    ap.add_argument('--glb', action='store_true')
    ap.add_argument('--timing', default='out/intro2/render_timing.json')
    ap.add_argument('--lofi', type=float, default=None, help='INTRO2: lofi 기본값 덮어쓰기(룩 비교)')
    ap.add_argument('--gh', type=int, default=None, help='INTRO2B: lofi.global.height 덮어쓰기(전역 저해상도, 0 = 끔)')
    ap.add_argument('--gsnap', type=float, default=None, help='INTRO2B: lofi.global.snapPx 덮어쓰기(0 = 스냅 끔)')
    ap.add_argument('--silhouette', default=None, help='INTRO2: R|L — 그 손만 흰 실루엣(팔 제외, 포스트 없음)')
    ap.add_argument('--spike', action='store_true', help='INTRO3: cuts[]·cN.* 무시 — INTRO2 스파이크 재현')
    ap.add_argument('--auxdir', default='out/intro2', help='INTRO3: --audit/--camera JSON 출력 폴더')
    a = ap.parse_args()
    extra = f'&lofi={a.lofi}' if a.lofi is not None else ''
    if a.spike:
        extra += '&spike=1'
    if a.gh is not None:
        extra += f'&gh={a.gh}'
    if a.gsnap is not None:
        extra += f'&gsnap={a.gsnap}'
    frames = parse_frames(a.frames)
    os.makedirs(os.path.join(ROOT, a.out), exist_ok=True)
    with sync_playwright() as p:
        t_launch = time.time()
        br, pg, logs = open_page(p, a.w, a.h, a.ss, extra)
        t_ready = time.time() - t_launch
        info = {'ready_sec': round(t_ready, 2), 'w': a.w, 'h': a.h, 'frames': [], 'chromium': br.version}
        if a.glb:
            res = pg.evaluate('async () => await window.intro.exportGLB()')
            d = os.path.join(ROOT, 'assets/intro3d/glb'); os.makedirs(d, exist_ok=True)
            for k, v in res.items():
                with open(os.path.join(d, f'intro_{k}.glb'), 'wb') as f: f.write(base64.b64decode(v))
                print('glb', k, len(base64.b64decode(v)))
        if a.audit:
            nfr = pg.evaluate('window.intro.tl.meta.frames')
            os.makedirs(os.path.join(ROOT, a.auxdir), exist_ok=True)
            rows = pg.evaluate('(fs) => window.intro.audit(fs)', list(range(0, nfr)))
            with open(os.path.join(ROOT, a.auxdir, 'deform_audit.json'), 'w') as f: json.dump(rows, f)
            print('audit rows', len(rows))
            rng = pg.evaluate('() => window.intro.auditRange(300)')
            with open(os.path.join(ROOT, a.auxdir, 'deform_range.json'), 'w') as f: json.dump(rng, f)
            print('range rows', len(rng), 'nan', sum(r['nan'] for r in rng), 'max stretch', max(r['maxRatio'] for r in rng))
        if a.camera:
            nfr = pg.evaluate('window.intro.tl.meta.frames')
            os.makedirs(os.path.join(ROOT, a.auxdir), exist_ok=True)
            rows = pg.evaluate('(fs) => fs.map((f) => ({frame: f, ...window.intro.cameraAt(f)}))', list(range(0, nfr)))
            with open(os.path.join(ROOT, a.auxdir, 'camera_path.json'), 'w') as f: json.dump(rows, f)
            print('camera rows', len(rows))
        hashes = {}
        t_all = time.time()
        for n in frames:
            t = time.time()
            if a.silhouette and a.silhouette.startswith('canon:'):
                _, hnd, view, pose, *rest = a.silhouette.split(':')   # canon:right:dorsal:present[:bag] (프레임 번호는 파일 이름만)
                r = pg.evaluate(CANON, [hnd, view, pose, bool(rest and rest[0] == 'bag')])
            else:
                r = pg.evaluate(SIL if a.silhouette else GRAB, [n, a.silhouette] if a.silhouette else n)
            png = base64.b64decode(r['url'].split(',', 1)[1])
            fp = os.path.join(ROOT, a.out, f'{a.prefix}{n:04d}.png')
            with open(fp, 'wb') as f: f.write(png)
            hashes[n] = hashlib.sha256(png).hexdigest()
            info['frames'].append({'frame': n, 'render_ms': round(r['render'], 1), 'encode_ms': round(r['encode'], 1), 'wall_ms': round((time.time() - t) * 1000, 1), 'bytes': len(png)})
            if len(frames) > 20 and frames.index(n) % 25 == 0:
                print(f'frame {n} wall {info["frames"][-1]["wall_ms"]:.0f}ms', flush=True)
        info['total_sec'] = round(time.time() - t_all, 2)
        if a.verify:
            # 역순으로 다시 그려 같은 바이트인지(이전 프레임 상태에 의존하지 않음을 확인)
            same = {}
            for n in reversed(frames):
                r = pg.evaluate(GRAB, n)
                h = hashlib.sha256(base64.b64decode(r['url'].split(',', 1)[1])).hexdigest()
                same[n] = (h == hashes[n])
            br.close()
            # 새 브라우저 프로세스에서도 같은지
            br2, pg2, _ = open_page(p, a.w, a.h, a.ss, extra)
            fresh = {}
            for n in frames:
                r = pg2.evaluate(GRAB, n)
                fresh[n] = hashlib.sha256(base64.b64decode(r['url'].split(',', 1)[1])).hexdigest() == hashes[n]
            br2.close()
            info['determinism'] = {'reverse_order_same': all(same.values()), 'fresh_process_same': all(fresh.values()),
                                   'frames': frames, 'mismatch_reverse': [k for k, v in same.items() if not v],
                                   'mismatch_fresh': [k for k, v in fresh.items() if not v]}
            print('determinism', json.dumps(info['determinism']))
        else:
            br.close()
        bad = [l for l in logs if 'error' in l.lower() or 'warn' in l.lower()]
        info['console'] = bad[:40]
        if bad:
            print('\n'.join(bad[:40]))
        if a.timing:
            with open(os.path.join(ROOT, a.timing), 'w') as f: json.dump(info, f, indent=1)
        n = max(len(info['frames']), 1)
        print(f"ready {t_ready:.1f}s, {len(info['frames'])} frames in {info['total_sec']}s "
              f"(avg wall {sum(x['wall_ms'] for x in info['frames']) / n:.0f} ms, render {sum(x['render_ms'] for x in info['frames']) / n:.0f} ms)")


if __name__ == '__main__':
    main()
