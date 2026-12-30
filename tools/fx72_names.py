"""FX72: 코인 이름 전수 폭 측정(브라우저 글꼴). usage: docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/fx72_names.py [BASE]
결과: out/fx72/names.json — 이름별 폭(sm)·maxWidth 별 줄 수·낱말 끊김 여부, 칸 폭 기준 최악 순."""
import json
import sys
import time
sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
from fx41_lib import S

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8368')
JS = """async () => {
  const t = await import('/src/client/text.js');
  const d = await (await fetch('/data/v2/coins.json')).json();
  const names = [...new Set(d.coins.map((c) => c.name))];
  const W = [52, 60, 64];
  return names.map((n) => {
    const row = { name: n, w: t.measureText(n, 'sm') };
    for (const mw of W) { const ls = t.wrapText(n, mw, 'sm'); row['l' + mw] = ls.length; row['cut' + mw] = ls.join(' ').replace(/ /g, '') !== n.replace(/ /g, '') ? 1 : 0; row['lines' + mw] = ls; row['brk' + mw] = ls.length > 1 && n.split(' ').length > 0 && ls.some((l) => !n.split(' ').includes(l) && !n.includes(l + ' ') && !n.includes(' ' + l) ) ? 1 : 0; }
    return row;
  }).sort((a, b) => b.w - a.w);
}"""
with sync_playwright() as pw:
    br = pw.chromium.launch()
    ctx = br.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True)
    s = S(ctx.new_page(), False, BASE, '/w/out/fx72', 'x')
    s.boot()
    time.sleep(1)
    rows = s.page.evaluate(JS)
    json.dump(rows, open('/w/out/fx72/names.json', 'w'), ensure_ascii=False, indent=1)
    print(len(rows), 'names; worst:')
    for r in rows[:8]:
        print(r['name'], r['w'], r['lines52'], r['lines64'])
    for mw in (52, 60, 64):
        print(mw, '2줄 초과', sum(1 for r in rows if r[f'l{mw}'] > 2), '2줄', sum(1 for r in rows if r[f'l{mw}'] == 2), '낱말 끊김', [r['name'] for r in rows if r[f'brk{mw}']][:10])
    br.close()
