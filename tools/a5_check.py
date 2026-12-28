import json, sys
sys.path.insert(0, 'tools/sprites')
import coin_emblems as ce
import glyphs
d = json.load(open('data/v2/coin_pool_spec.json'))
g = d['glyphs']
print('new', len(g), 'rewritten', list(d['rewritten']))
mot = set()
for k, v in g.items():
    for face, s in (('h', v['h']), ('t', v['t'])):
        p = ce.parse(s)
        mot.add(p['motif'])
        ban = ce.HEADS_BAN if face == 'h' else ce.TAILS_BAN
        if p['accent'].startswith(ban):
            print('BAN', k, face, s)
print('missing motifs:', sorted(m for m in mot if m not in glyphs.MOTIFS))
# 최종 표: COINS - retired + new
final = {k: v for k, v in ce.COINS.items() if k not in d['retired']}
for k, v in g.items():
    final[k] = (v['h'], v['t'])
seen = {}
for k, (h, t) in final.items():
    key = (ce.parse(h)['motif'], ce.parse(t)['motif'])
    seen.setdefault(key, []).append(k)
print('total', len(final))
print('dup motif pairs:', {k: v for k, v in seen.items() if len(v) > 1})
hs = {}
for k, (h, t) in final.items():
    hs.setdefault(h, []).append(k)
print('dup exact heads:', {k: v for k, v in hs.items() if len(v) > 1})
ts = {}
for k, (h, t) in final.items():
    ts.setdefault(t, []).append(k)
print('dup exact tails:', {k: v for k, v in ts.items() if len(v) > 1})
