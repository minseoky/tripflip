import json, sys
d = json.load(open('data/v2/coin_pool_spec.json'))
g = d['glyphs']
ids = sys.argv[1:]
for c in d['coins']:
    if (ids and c['id'] in ids) or (not ids and c['id'] in g):
        v = g.get(c['id'])
        print(c['id'], c['name'], c['rarity'], c.get('species'), '|', c['faces']['H']['text'], '||', c['faces']['T']['text'], '|', v and (v['h'], v['t']))
