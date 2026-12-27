import json
b = json.load(open('brief.json'))
b['shapes'] = [s for s in b['shapes'] if not s['id'].startswith('halo')]
for s in b['shapes']:
    if s['id'] == 'moon':
        s['role'] = 'mass'
        s.pop('emis', None)
        s['tone'] = '#a673ff'
        s['form'] = {"kind": "relief", "round": 0.6, "bulge": 1.0, "bumps": [[0.06, 4], [0.16, 1.4]], "seed": 5, "tilt": 0.6}
    if s['id'].startswith('pool'):
        s['tone'] = '#4a1a5c'
        s['emis'] = 15
b['light']['lamps'] = [b['light']['lamps'][0], b['light']['lamps'][2]]
json.dump(b, open('brief.json', 'w'), indent=1)
