#!/usr/bin/env python3
"""F3: 데이터 이전 분석용 통계 — 코인/유물/적/보스/이벤트/종족의 op·트리거·상태 사용 빈도."""
import json, collections, sys

def load(p):
    with open(p, encoding='utf-8') as f:
        return json.load(f)

coins = load('data/coins.json')['coins']
relics = load('data/relics.json')['relics']
items = load('data/items.json')['items']
en = load('data/enemies.json')
enemies = en['enemies']
bosses = load('data/bosses.json')['bosses']
events = load('data/events.json')['events']
species = load('data/species.json')['species']

def walk(effs, acc, ctx=''):
    for e in effs or []:
        op = e.get('op')
        acc[op] += 1
        if op == 'apply':
            acc['apply:' + e.get('status', '?')] += 1
        if e.get('scale'):
            acc['scale:' + e['scale'].get('by', '?')] += 1
        if op in ('if', 'repeat'):
            if 'cond' in e:
                c = e['cond']
                acc['cond:' + (c.get('var') or ('pattern' if 'pattern' in c else 'complex'))] += 1
            walk(e.get('then'), acc, ctx); walk(e.get('else'), acc, ctx); walk(e.get('effects'), acc, ctx)
        if op == 'vision':
            for t in e.get('triggers', []):
                acc['vision_on:' + t['on']] += 1
                walk(t.get('effects'), acc, ctx)

# --- coins
print('== COINS', len(coins))
ops = collections.Counter()
cat = collections.Counter()
scalar_only = 0
both_scalar = 0
has_E = 0
cost = collections.Counter()
trip = collections.Counter()
heads = collections.Counter()
tags = collections.Counter()
vanish = retain = 0
kinds = collections.Counter()

def face_kind(fd):
    ins = fd.get('instant') or []
    pay = fd.get('payout') or []
    opsf = set(e['op'] for e in ins + pay)
    if not opsf:
        return 'none'
    if opsf <= {'damage'}:
        return 'dmg'
    if opsf <= {'block'}:
        return 'blk'
    if opsf <= {'heal'}:
        return 'heal'
    if opsf <= {'damage', 'block', 'heal'}:
        return 'mixed_scalar'
    return 'other'

for c in coins:
    cost[c.get('cost', 0)] += 1
    trip[c.get('trip', 1)] += 1
    heads[c.get('heads', 50)] += 1
    for t in c.get('tags', []): tags[t] += 1
    if c.get('vanish'): vanish += 1
    if c.get('retain'): retain += 1
    if 'E' in c['faces']: has_E += 1
    for fk, fd in c['faces'].items():
        walk(fd.get('instant'), ops, 'I'); walk(fd.get('payout'), ops, 'P')
        kinds[(fk, face_kind(fd))] += 1
    kH = face_kind(c['faces']['H']); kT = face_kind(c['faces']['T'])
    if kH in ('dmg','blk','heal','mixed_scalar') and kT in ('dmg','blk','heal','mixed_scalar'):
        both_scalar += 1
print('ops', dict(ops.most_common()))
print('face kinds', dict(kinds))
print('both scalar', both_scalar, 'has_E', has_E, 'cost', dict(cost), 'trip', dict(trip), 'heads', dict(heads))
print('tags', dict(tags), 'vanish', vanish, 'retain', retain)
print('by rarity', collections.Counter(c['rarity'] for c in coins))
print('by species', collections.Counter(c.get('species') or '-' for c in coins))

# --- relics
print('== RELICS', len(relics))
rops = collections.Counter(); rtrig = collections.Counter(); rmods = collections.Counter(); rmanual = 0
for r in relics:
    for t in r.get('triggers', []):
        rtrig[t['on']] += 1
        walk(t.get('effects'), rops)
    for k in (r.get('modifiers') or {}): rmods[k] += 1
    if r.get('manual'): rmanual += 1; walk(r['manual']['effects'], rops)
print('trig', dict(rtrig.most_common())); print('ops', dict(rops.most_common())); print('mods', dict(rmods.most_common())); print('manual', rmanual)
print('kinds', collections.Counter(r['kind'] for r in relics))
only_mods = sum(1 for r in relics if not r.get('triggers') and not r.get('manual'))
print('modifier-only relics', only_mods)

# --- items
print('== ITEMS', len(items))
iops = collections.Counter()
for it in items: walk(it['effects'], iops)
print(dict(iops.most_common()))

# --- enemies
print('== ENEMIES', len(enemies), 'BOSSES', len(bosses))
eops = collections.Counter(); etrig = collections.Counter(); eai = collections.Counter(); moves = 0
for e in enemies + bosses:
    eai[e['ai']['type']] += 1
    for mid, m in e.get('moves', {}).items():
        moves += 1
        walk(m['effects'], eops)
    for t in e.get('triggers', []):
        etrig[t['on']] += 1; walk(t.get('effects'), eops)
print('moves', moves, 'ops', dict(eops.most_common())); print('trig', dict(etrig)); print('ai', dict(eai))
print('immune', collections.Counter(s for e in enemies + bosses for s in e.get('immune', [])))
print('enemy hp by act', sorted((e['act'], e['kind'], e['hp'], e['id']) for e in enemies + bosses))

# --- events
print('== EVENTS', len(events))
vops = collections.Counter(); nchoice = 0; nchance = 0
for ev in events:
    for ch in ev['choices']:
        nchoice += 1
        walk(ch['effects'], vops)
        if ch.get('chance'):
            nchance += 1
            walk(ch['chance']['effects'], vops); walk(ch['chance'].get('else'), vops)
print('choices', nchoice, 'chance', nchance, 'ops', dict(vops.most_common()))

# --- species
print('== SPECIES')
for s in species:
    print(s['id'], s['maxHp'], s.get('modifiers'), [ (t['on'], t.get('filter'), [e['op'] for e in t['effects']]) for t in s.get('triggers', []) ], s['desc'])

# list coins with non-scalar effects, for manual migration count
print('== COIN LIST (id, cost, heads, trip, H-kind, T-kind, E?, Htext | Ttext)')
for c in coins:
    print(c['id'], c.get('cost', 0), c.get('heads', 50), c.get('trip', 1), face_kind(c['faces']['H']), face_kind(c['faces']['T']), 'E' if 'E' in c['faces'] else '-', '|', c['faces']['H'].get('text'), '|', c['faces']['T'].get('text'), '|', c['faces'].get('E', {}).get('text', ''))
