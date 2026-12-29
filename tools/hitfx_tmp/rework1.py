p = '/home/agent/work/tripflip/src/client/battle/v2/hitfx/archetypes.js'
s = open(p).read()


def rep(a, b, cnt=1):
    global s
    assert a in s, a[:60]
    s = s.replace(a, b, cnt)


# shadow: 흰 외곽선 잔상이 몸을 덮던 버그 → 몸 둘레 프레임 선
rep("""  for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) els.push(E(2, 6, 8, 'ghost', { dx: ox, dy: oy, alpha: 0.9, tint: 'white' }));
""", """  els.push(E(2, 6, 9, 'outline', { x: 0, y: 2, w: 46, h: 58, color: 'white', alpha: [1, 0.3] }));
""")
# pierce: 더 크고 임팩트 있게
rep("""    const len = (tone === 'tack' ? 6 : 10) * k;
    els.push(E(1, 0, 7, 'dart', { x: [[0, -36 * d], [3, stop]], y: 0, len, w: Math.max(1, Math.round(k)), color: 'white', tail: 'yellow_3', tailLen: Math.round(6 * k), d,""", """    const len = (tone === 'tack' ? 9 : 15) * k;
    els.push(E(1, 0, 7, 'dart', { x: [[0, -44 * d], [3, stop]], y: 0, len, w: Math.max(2, Math.round(k * 1.3)), color: 'white', tail: 'yellow_3', tailLen: Math.round(9 * k), d,""")
rep("""    els.push(E(2, 3, 10, 'ring', { x: stop, y: 0, r: [2, 8 * k], color: 'yellow_4', alpha: [1, 0.3] }));""", """    els.push(E(2, 3, 11, 'ring', { x: stop, y: 0, r: [3, 12 * k], color: 'yellow_4', w: 2, alpha: [1, 0.3] }));
    els.push(E(2, 3, 9, 'parts', { kind: 'dash', n: 6, ox: stop, oy: 0, angs: ringLine(6, 0.3, TAU + 0.3), sp: [3.4, 3.4], fr: 0.9, life: 6, colors: ['yellow_4', 'white'] }));""")
# blunt: 방사선 + 굵은 링 + 큰 먼지
rep("""  els.push(E(2, 2, 12, 'ring', { r: [4, 24 * k], color: 'orange_2', w: 1, alpha: [1, 0] }));
  els.push(E(2, 2, 12, 'ring', { r: [2, 16 * k], color: 'mauve_2', w: 1, alpha: [1, 0] }));""", """  els.push(E(2, 1, 8, 'parts', { kind: 'dash', n: 8, angs: ringLine(8, 0.2, TAU + 0.2), sp: [3.6, 3.6], fr: 0.88, life: 7, colors: ['orange_4', 'white'] }));
  els.push(E(2, 2, 13, 'ring', { r: [4, 26 * k], color: 'orange_3', w: 2, alpha: [1, 0.2] }));
  els.push(E(2, 2, 11, 'ring', { r: [2, 17 * k], color: 'white', w: 1, alpha: [0.9, 0] }));""")
# burst: 불덩이 글로우
rep("""  if (tone === 'implode') {
    for (let i""", """  if (tone !== 'implode') els.push(E(2, delay + 2, delay + 10, 'disc', { circles: [[0, 0, 1]], sc: [[0, 6 * k], [3, 15 * k], [8, 11 * k]], color: tone === 'spore' ? 'lime_3' : tone === 'overload' ? 'cyan_3' : 'orange_3', alpha: [0.75, 0] }));
  if (tone === 'implode') {
    for (let i""")
rep("""els.push(E(2, delay + 2, delay + 14, 'ring', { r: [3, Math.min(38, 36 * k)], color: ringC, alpha: [1, 0] }));""", """els.push(E(2, delay + 2, delay + 14, 'ring', { r: [3, Math.min(38, 36 * k)], color: ringC, w: 2, alpha: [1, 0] }));""")
# fire: 글로우
rep("""  els.push(E(2, 2, 14, 'flame',""", """  els.push(E(2, 0, 9, 'disc', { circles: [[0, 0, 1]], sc: [[0, 8 * k], [4, 15 * k], [9, 10 * k]], color: 'orange_2', alpha: [0.55, 0] }));
  els.push(E(2, 2, 14, 'flame',""")
# shock: 굵은 줄기 + 가지
rep("""w: Math.max(2, w), color: 'white', edge: 'cyan_4' }));""", """w: 3, color: 'white', edge: 'cyan_4' }));""")
rep("""  els.push(E(2, 2, 12, 'flick',""", """  if (tone !== 'pulse' && tone !== 'static') for (const sx of [-1, 1]) els.push(E(2, 0, 6, 'bolt', { x0: 0, y0: top + 14, x1: sx * 20 * k, y1: 8, segs: 3, amp: 4 * k, vis: [1, 3, 5], seeds: o.seed + 21 * sx, w: 2, color: 'cyan_4', edge: null }));
  els.push(E(2, 2, 12, 'flick',""")
# echo: 잔상 진하게
rep("""alpha: [al * 0.5, 0], tint: null, alt: tone === 'infinity' ? 2 : 0 }));""", """alpha: [al * 0.9, 0], tint: null, alt: tone === 'infinity' ? 2 : 0 }));""")
open(p, 'w').write(s)

p = '/home/agent/work/tripflip/src/client/battle/v2/hitfx/timeline.js'
s = open(p).read()
rep("""    for (const e of els) if (e.type === 'ring' && Array.isArray""", """    for (const e of els) if (e.type === 'ring' && e.L === 2 && e.w === undefined) e.w = 2; // 확산 링은 2px(1px 은 128px 몸 앞에서 안 보인다)
    for (const e of els) if (e.type === 'ring' && Array.isArray""")
open(p, 'w').write(s)
