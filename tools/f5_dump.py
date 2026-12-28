import json, sys, re

def load(p):
    return json.load(open(p))

coins = load('data/v2/coins.json')
coins = coins if isinstance(coins, list) else coins.get('coins', coins)
print('COINS', len(coins))
from collections import Counter
print(Counter(c.get('rarity') for c in coins))
for c in coins:
    if c.get('rarity') == 'curse' or c['id'].startswith('CUR_'):
        print(json.dumps(c, ensure_ascii=False))
print('SAMPLE', json.dumps(coins[5], ensure_ascii=False))
print('ADDCOIN users:')
for c in coins:
    s = json.dumps(c, ensure_ascii=False)
    if 'addCoin' in s or 'vanishCoin' in s or 'removeCoin' in s:
        print(' ', c['id'], c['name'], '|', c['faces']['H']['text'], '/', c['faces']['T']['text'])

relics = load('data/v2/relics.json')
relics = relics if isinstance(relics, list) else relics.get('relics', relics)
print('RELICS', len(relics))
for r in relics:
    s = json.dumps(r, ensure_ascii=False)
    if '저주' in s or 'CUR_' in s or 'curse' in s or r['id'] in ('REL_hex_breaker', 'REL_hex_jar', 'REL_bust_insurance', 'REL_dealer_eye', 'REL_tilt_guard'):
        print(json.dumps(r, ensure_ascii=False))
print('RELIC IDS', [r['id'] for r in relics])

ev = load('data/v2/events.json')
evs = ev if isinstance(ev, list) else ev.get('events', ev)
print('EVENTS', len(evs))
for e in evs:
    s = json.dumps(e, ensure_ascii=False)
    if '저주' in s or 'CUR_' in s or 'curses' in s:
        print(json.dumps(e, ensure_ascii=False)[:3000])
        print('---')

en = load('data/v2/enemies.json')
ens = en if isinstance(en, list) else en.get('enemies', en)
for e in ens:
    s = json.dumps(e, ensure_ascii=False)
    if '저주' in s and 'curse' in s:
        print('ENEMY', json.dumps(e, ensure_ascii=False)[:2500])
bs = load('data/v2/bosses.json')
bss = bs if isinstance(bs, list) else bs.get('bosses', bs)
for e in bss:
    s = json.dumps(e, ensure_ascii=False)
    if '진짜 저주' in s:
        print('BOSS', json.dumps(e, ensure_ascii=False)[:3500])

kw = load('data/v2/keywords.json')
kws = kw if isinstance(kw, list) else kw.get('keywords', kw)
for k in kws:
    s = json.dumps(k, ensure_ascii=False)
    if '저주' in s or 'curse' in s or k.get('id') in ('vanish', 'jinx'):
        print('KW', json.dumps(k, ensure_ascii=False))

sp = load('data/v2/species.json')
sps = sp if isinstance(sp, list) else sp.get('species', sp)
for s_ in sps:
    if s_['id'] in ('SP_null', 'SP_moog', 'SP_echo'):
        print('SPECIES', json.dumps(s_, ensure_ascii=False)[:1500])
tun = load('data/v2/tuning.json')
print('TUNING', json.dumps(tun, ensure_ascii=False)[:2500])
