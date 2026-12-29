#!/bin/bash
# FX62 「전」 캡처용 트리 만들기: 작업 트리 복사 + 변경한 4개 파일만 HEAD 버전으로 되돌림(out/fx62/old).
W=/home/agent/work/tripflip
cd $W
rm -rf out/fx62/old
mkdir -p out/fx62/old out/fx62/qa_old
tar -c src data assets palette package.json | tar -x -C out/fx62/old
for f in src/client/runscreens/picker.js src/client/scenes/reward.js src/client/runscreens/pending.js src/client/runscreens/reward_layout.js; do
  git show HEAD:$f > out/fx62/old/$f
done
rm -f out/fx62/old/src/client/runscreens/item_row.js
echo made
