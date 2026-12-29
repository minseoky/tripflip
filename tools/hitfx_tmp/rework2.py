p = '/home/agent/work/tripflip/src/client/battle/v2/hitfx/archetypes.js'
s = open(p).read()


def rep(a, b):
    global s
    assert a in s, a[:70]
    s = s.replace(a, b, 1)


rep("""els.push(E(2, dl + 3, dl + 5, 'outline', { x: 0, y: 2, w: 42, h: 54, color: 'violet_4' }));""",
    """els.push(E(2, dl + 3, dl + 7, 'ring', { x: 0, y: 4, r: [20 * k, 24 * k], sy: 1.25, color: 'violet_4', w: 2, alpha: [1, 0.3] }));""")
rep("""els.push(E(2, 6, 9, 'outline', { x: 0, y: 2, w: 46, h: 58, color: 'white', alpha: [1, 0.3] }));""",
    """els.push(E(2, 5, 10, 'ring', { x: 0, y: 4, r: [22 * k, 27 * k], sy: 1.25, color: 'white', w: 2, alpha: [1, 0.2] }));""")
rep("""els.push(...coinCore(o, 1, -6), ...coinCore(o, 1, 6)); else els.push(...coinCore(o, tone === 'house' ? 1.3 : 1, 0, tone));""",
    """els.push(...coinCore(o, 1.3, -8), ...coinCore(o, 1.3, 8)); else els.push(...coinCore(o, tone === 'house' ? 1.7 : 1.3, 0, tone));""")
open(p, 'w').write(s)
