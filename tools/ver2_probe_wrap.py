"""VER2 프로브: 브라우저 폰트 폭으로 layoutKeywordText 줄바꿈 확인. usage: python3 tools/ver2_probe_wrap.py BASE"""
import sys
sys.path.insert(0, '/w/tools')
from fx30_lib import session

BASE = sys.argv[1]


def run(s):
    r = s.page.evaluate("""async () => {
      const m = await import('/src/client/keywords/draw.js');
      const t = await import('/src/client/text.js');
      const out = [];
      for (let w = 100; w <= 140; w += 4) out.push([w, m.layoutKeywordText('판 위의 마지막 코인을 복제해요.', w, 'sm').lines, t.measureText('판 위의 마지막 코인을 복제해요.', 'sm')]);
      return out;
    }""")
    for x in r:
        print(x)


session(run, BASE, 'probe', 'pc')
