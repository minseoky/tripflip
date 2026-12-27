import json
p = json.load(open('plan.json'))
print(len(p['light']['lamps']))
p['light']['lamps'] = [p['light']['lamps'][0], p['light']['lamps'][2]]
json.dump(p, open('plan_lite.json', 'w'), indent=1)
