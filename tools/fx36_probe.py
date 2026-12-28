"""FX36 진단: 설정 tipSize 가 실제 렌더 모듈에 반영되는지."""
import sys
sys.path.insert(0, '/w/tools')
from fx34_lib import session
def go(s):
    s.page.evaluate("() => window.__tf.state.patchSettings({ tipSize: 'large' })")
    print(s.page.evaluate("async () => { const m = await import('/src/client/gfx/tipfont.js'); return [m.tipSize(), JSON.stringify(window.__tf.state.save.settings)]; }"))
session(go, 'http://127.0.0.1:8312', 'probe', 'pc')
