import json
c = json.load(open('data/v2/coins.json', encoding='utf-8'))
c = c if isinstance(c, list) else c.get('coins', c)
ids = {x['id'] for x in c}
s = json.load(open('data/v2/coin_pool_spec.json', encoding='utf-8'))
print(len(ids), [i for i in s['glyphs'] if i not in ids][:10])
print([i for i in ids if i.startswith('RAR_')])
