import json
import collections

d = json.load(open('/home/agent/work/tripflip/data/v2/events.json'))
ev = d if isinstance(d, list) else d['events']
ops = collections.defaultdict(list)


def walk(effs):
    for e in effs or []:
        ops[e['op']].append({k: v for k, v in e.items() if k != 'op'})


for e in ev:
    for c in e['choices']:
        walk(c.get('effects'))
        ch = c.get('chance')
        if ch:
            walk(ch.get('effects'))
            walk(ch.get('else'))
for k, v in ops.items():
    print(k, len(v), v[:3])
