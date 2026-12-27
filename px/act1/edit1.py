import json
b = json.load(open('brief.json'))
sh = {s['id']: s for s in b['shapes']}
sh['moon'].update(box=[0.335, -0.19, 0.33, 0.585], pattern='none',
                  form={"kind": "relief", "round": 0.5, "bulge": 0.8, "bumps": [[0.05, 4], [0.14, 1.4]], "seed": 5})
sh['moon']['tone'] = '#cfb5ff'


def drip(id, x, top, end, w):
    hw = w / 2
    sh[id]['outline'] = [[x - hw * 1.4, top], [x + hw * 1.4, top], [x + hw, top + (end - top) * 0.55],
                         [x + hw * 1.5, end - 0.02], [x, end + 0.012], [x - hw * 1.5, end - 0.02],
                         [x - hw, top + (end - top) * 0.55]]


drip('drip1', 0.425, 0.34, 0.43, 0.02)
drip('drip2', 0.488, 0.375, 0.47, 0.026)
drip('drip3', 0.55, 0.36, 0.44, 0.02)
drip('drip4', 0.60, 0.33, 0.40, 0.016)
L = b['light']['lamps']
L[0].update(x=0.5, y=0.0, radius=0.55)
L[1].update(x=0.425, y=0.43, radius=0.22)
L[2].update(x=0.488, y=0.47, radius=0.22)
L[3].update(x=0.55, y=0.44, radius=0.2)
L[4].update(x=0.6, y=0.40, radius=0.2)
halo = []
for i, (r, t) in enumerate([(0.62, '#2a1f6b'), (0.50, '#4a1a5c'), (0.41, '#7a1f6e')]):
    w = r * 0.6
    halo.append({"id": "halo%d" % i, "plane": "far", "box": [0.5 - w / 2, 0.11 - r * 0.5, w, r], "kind": "ellipse",
                 "tone": t, "form": "flat", "role": "light", "emis": 35 + i * 12, "cast": "none"})
idx = [i for i, s in enumerate(b['shapes']) if s['id'] == 'moon'][0]
b['shapes'][idx:idx] = halo
sh['ground'].update(tone='#1d1446', pattern={"kind": "streaks", "cell": 0.035, "along": "u"})
for p in ('pool1', 'pool2'):
    sh[p].update(tone='#7a1f6e', emis=30, role='light')
    sh[p].pop('reflect')
    sh[p].pop('gloss')
b['light']['key'].update(behind=False, elevation=55, color='#cfb5ff', intensity=0.9)
b['light']['fill'].update(near=0.4, far=0.45)
json.dump(b, open('brief.json', 'w'), indent=1)
