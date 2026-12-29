"""FX45: 화면별 tipTargets·debugCells 키 확인용. usage: python3 tools/fx45_probe.py BASE"""
import sys
import time
sys.path.insert(0, '/w/tools')
from fx41_lib import session

SETUPS = {
    'event': "await __ua.event('EV_forge_of_faces', 0, {gold: 200}); await __ua.sleep(300);",
    'shop': "await __ua.node('shop', {gold: 400});",
    'pouch': "await __ua.node('rest', {}); __ua.tf().scenes.push('pouchView', {}); await __ua.sleep(500);",
    'codex': "__ua.tf().scenes.go('codex'); await __ua.sleep(700);",
    'upgrade': "await __ua.node('rest', {}); __ua.tf().act({type: 'restChoice', option: 'upgrade'}); await __ua.sleep(700);",
    'merge': "await __ua.node('rest', {pouch: ['BAS_jab','BAS_jab','UNC_venom_pin','UNC_venom_pin','BAS_penny','BAS_penny']}); __ua.tf().act({type: 'restChoice', option: 'merge'}); await __ua.sleep(700);",
}


def go(s):
    for k, js in SETUPS.items():
        s.js(js)
        time.sleep(0.6)
        print('==', k, s.page.evaluate("() => window.__tf.scene()"))
        t = s.page.evaluate("() => window.__tf.tipTargets().map(t => t.key + '@' + t.x + ',' + t.y + ',' + t.w + 'x' + t.h)")
        print(' tipTargets', t[:14])
        c = s.page.evaluate("() => { const c = window.__tf.scenes.current(); return c && c.scene.debugCells ? c.scene.debugCells().slice(0, 4) : null; }")
        print(' cells', c)
        print(' widgets', [w['l'] for w in s.widgets() if w['l']][:12])


session(go, sys.argv[1], 'probe', 'pc')
