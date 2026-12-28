#!/bin/bash
# FX36: 건드린 클라이언트 파일 문법 검사.
cd /home/agent/work/tripflip
for f in src/client/gfx/widgets.js src/client/runscreens/picker.js src/client/gfx/coins.js src/client/battle/tips.js src/client/keywords/draw.js src/client/keywords/layout.js src/client/main.js src/client/battle/v2/tipmode.js src/client/scenes/settings.js src/client/scenes/codex.js src/client/scenes/pouchview.js src/client/gfx/tipfont.js; do
  node --check $f || echo "BAD $f"
done
echo checked
