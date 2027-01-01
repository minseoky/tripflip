#!/usr/bin/env python3
"""INTRO4A 임시: 1순위 후보 파일을 assets/intro3d/vendor/<이름>/ 에 받는다(커밋 금지)."""
import os, urllib.request
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'intro3d', 'vendor')
B = 'https://raw.githubusercontent.com/immersive-web/webxr-input-profiles/main/packages/assets'
JOBS = [
    ('webxr_generic_hand/left.glb', B + '/profiles/generic-hand/left.glb'),
    ('webxr_generic_hand/right.glb', B + '/profiles/generic-hand/right.glb'),
    ('webxr_generic_hand/LICENSE.md', B + '/LICENSE.md'),
    ('webxr_oculus_hand/left.glb', B + '/profiles/oculus-hand/left.glb'),
    ('webxr_oculus_hand/right.glb', B + '/profiles/oculus-hand/right.glb'),
    ('webxr_oculus_hand/LICENSE.md', B + '/LICENSE.md'),
]
for rel, url in JOBS:
    p = os.path.join(ROOT, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    data = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'intro4a'}), timeout=40).read()
    open(p, 'wb').write(data)
    print(rel, len(data))
