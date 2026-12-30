"""INTRO1 사전 점검: 도커 Chromium 에서 소프트웨어 WebGL(SwiftShader) 이 켜지는지 확인한다.

usage: docker run --rm -v $REPO:/w -w /w lunch-pw:1 python3 tools/intro3d/probe_webgl.py
포트를 열지 않는다(page.route 로 가상 호스트를 디스크에 연결).
"""
import json, sys, time
from playwright.sync_api import sync_playwright

PROBE = """
const c = document.createElement('canvas'); c.width = 64; c.height = 64;
const out = {};
for (const kind of ['webgl2', 'webgl']) {
  const gl = c.getContext(kind, {preserveDrawingBuffer: true});
  if (!gl) { out[kind] = null; continue; }
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  out[kind] = {
    renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    version: gl.getParameter(gl.VERSION),
    maxTex: gl.getParameter(gl.MAX_TEXTURE_SIZE),
    maxRb: gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),
    maxVp: Array.from(gl.getParameter(gl.MAX_VIEWPORT_DIMS)),
    floatRT: !!gl.getExtension('EXT_color_buffer_float'),
    samples: kind === 'webgl2' ? gl.getParameter(gl.MAX_SAMPLES) : null,
  };
  break;
}
out;
"""

VARIANTS = [
    ('swiftshader', ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']),
    ('angle-gl-swiftshader', ['--use-gl=angle', '--use-angle=swiftshader-webgl', '--enable-unsafe-swiftshader']),
    ('default', []),
]

def main():
    res = {}
    with sync_playwright() as p:
        for name, args in VARIANTS:
            t = time.time()
            try:
                br = p.chromium.launch(args=args)
                pg = br.new_page()
                pg.goto('about:blank')
                res[name] = {'info': pg.evaluate(PROBE), 'sec': round(time.time() - t, 2), 'version': br.version}
                br.close()
            except Exception as e:  # 기록만 하고 다음 변형으로
                res[name] = {'error': str(e)[:300]}
    print(json.dumps(res, indent=1))

if __name__ == '__main__':
    main()
