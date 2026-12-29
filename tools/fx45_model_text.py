"""FX45: 코인 id 의 기본/상세 모델 문구 출력. usage: python3 tools/fx45_model_text.py BASE ID..."""
import sys
sys.path.insert(0, '/w/tools')
from fx41_lib import session

ids = sys.argv[2:]


def go(s):
    for i in ids:
        out = s.page.evaluate("""async (id) => {
          const C = await import('/src/client/gfx/coins.js'); const v = window.__tf.ctx.contentV2.coinView({ id, up: { H: 0, T: 0 }, merged: false });
          const t = (m) => m.rows.map((r) => r.kind + ':' + [r.text, r.flags, (r.lines || []).join(' ')].filter(Boolean).join(' ')).join('\\n');
          return 'BASIC\\n' + t(C.coinTipModelBasic(v, {})) + '\\nDETAIL\\n' + t(C.coinTipModel(v, {})); }""", i)
        print('=====', i)
        print(out)


session(go, sys.argv[1], 'mt', 'pc')
