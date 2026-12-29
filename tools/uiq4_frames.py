"""UIQ4: 메타 화면 프레임 중립화(일회성 편집 도구, 멱등). 선택 상태가 아닌 곳의 보라 프레임 → ui_frame_act_mauve.
usage: python3 tools/uiq4_frames.py [--dry]"""
import re
import sys

ROOT = '/home/agent/work/tripflip/src/client/'
NEU = 'ui_frame_act_mauve'
# (파일, 정규식 → 치환) — 선택/호버 삼항(`hot ?`·`on ?`·`st.hover ?`)의 neon 은 그대로 둔다.
EDITS = {
    'scenes/account.js': [("'ui_frame_popup'", f"'{NEU}'")],
    'scenes/codex.js': [("'ui_frame_popup'", f"'{NEU}'")],
    'scenes/rest.js': [("drawPanel(g, 'ui_frame_popup'", f"drawPanel(g, '{NEU}'")],
    'scenes/settings.js': [("'ui_frame_popup'", f"'{NEU}'")],
    'scenes/coindetail.js': [("'ui_frame_popup'", f"'{NEU}'")],
    'scenes/pouchview.js': [("'ui_frame_popup'", f"'{NEU}'")],
    'scenes/relicview.js': [("'ui_frame_popup'", f"'{NEU}'"), ("'ui_frame_panel'", f"'{NEU}'")],
    'scenes/help.js': [("'ui_frame_panel'", f"'{NEU}'")],
    'scenes/daily.js': [("'ui_frame_neon', 12, 44", f"'{NEU}', 12, 44"), ("'ui_frame_panel'", f"'{NEU}'")],
    'scenes/hub.js': [("'ui_frame_neon', 20, 44", f"'{NEU}', 20, 44")],
    'scenes/result_cause.js': [("'ui_frame_panel'", f"'{NEU}'")],
    'scenes/result_detail.js': [("'ui_frame_panel'", f"'{NEU}'")],
    'scenes/result.js': [("'ui_frame_panel', 220", f"'{NEU}', 220"), ("'ui_frame_neon', 12, 276", f"'{NEU}', 12, 276"), ("victory() ? 'ui_frame_neon' : 'ui_frame_dark'", f"victory() ? '{NEU}' : 'ui_frame_dark'")],
    'scenes/speciesselect.js': [("on ? 'ui_frame_neon' : 'ui_frame_panel'", f"on ? 'ui_frame_neon' : '{NEU}'")],
    'scenes/shop.js': [("hot ? 'ui_frame_neon' : 'ui_frame_panel'", f"hot ? 'ui_frame_neon' : '{NEU}'"), ("'ui_frame_neon', 164, 208", f"'{NEU}', 164, 208")],
    'scenes/stats.js': [("'ui_frame_neon', x, 40", f"'{NEU}', x, 40")],
    'scenes/cutscene.js': [("'ui_frame_neon', 256, 40", f"'{NEU}', 256, 40")],
    'scenes/event.js': [("'ui_frame_neon', 6, CH_Y", f"'{NEU}', 6, CH_Y")],
    'runscreens/picker.js': [("hot ? 'ui_frame_neon' : 'ui_frame_panel'", f"hot ? 'ui_frame_neon' : '{NEU}'")],
    'tutorial/spotlight.js': [("'ui_frame_popup'", f"'{NEU}'")],
}
dry = '--dry' in sys.argv
for f, subs in EDITS.items():
    s = open(ROOT + f).read()
    n = 0
    for a, b in subs:
        c = s.count(a)
        n += c
        s = s.replace(a, b)
    print(f, n)
    if not dry:
        open(ROOT + f, 'w').write(s)
