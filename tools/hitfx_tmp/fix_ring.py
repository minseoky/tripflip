p = '/home/agent/work/tripflip/src/client/battle/v2/hitfx/anim.js'
s = open(p).read()
a = s.index("  const rows = [];\n  for (let y = 0; y <= ry; y++) {\n    const o = xo(y)")
b = s.index("function pushSides")
new = '''  const rows = [];
  for (let y = 0; y <= ry; y++) {
    const o = xo(y); const inner = y === ry ? 0 : xo(y + 1);
    rows.push([Math.min(inner, o), o]);
  }
  // 위·아래 대칭, 같은 (안쪽,바깥) 폭이 이어지면 세로로 합친다
  const half = (from) => {
    const arr = [];
    let cur = null;
    for (let y = from; y <= ry; y++) {
      const [xi, o] = rows[y];
      if (cur && cur.xi === xi && cur.o === o) { cur.n++; continue; }
      if (cur) arr.push(cur);
      cur = { y, xi, o, n: 1 };
    }
    if (cur) arr.push(cur);
    return arr;
  };
  const rects = [];
  for (const c of half(0)) pushSides(rects, c, 1);
  for (const c of half(1)) pushSides(rects, c, -1);
  hit = rects;
  if (ringCache.size > 400) ringCache.clear();
  ringCache.set(key, hit);
  return hit;
}
'''
s = s[:a] + new + s[b:]
open(p, 'w').write(s)
