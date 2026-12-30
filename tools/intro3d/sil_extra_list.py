"""INTRO3A: timeline.silhouetteCanonicalExtra 를 'pose view bag|nobag' 줄로 출력(silhouette_render.sh 가 읽음)."""
import json, os

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
t = json.load(open(os.path.join(ROOT, 'assets/intro3d/timeline.json')))
for e in t.get('silhouetteCanonicalExtra', []):
    print(e['pose'], e['view'], 'bag' if e.get('bag') else 'nobag')
