#!/bin/bash
# UIQ7 3차: fx34 재실행 + 최종 캡처(pc·touch). 끝나면 batch3.done
cd /home/agent/work/tripflip
L=out/uiq7/logs
rm -f $L/batch3.done
B=http://127.0.0.1:8348
echo final > out/uiq7/.pfx
bash tools/uiq7_py.sh tools/smoke_fx34.py $B > $L/fx34b.log 2>&1
bash tools/uiq7_py.sh tools/uiq7_shots.py $B pc hub,species,maps,battles,acts,bosses,rcoin,relic,shop,rest,event,evbig,evres,result,codex,pouch,settings,tutorial,cutscene > $L/shots_pc.log 2>&1
bash tools/uiq7_py.sh tools/uiq7_shots.py $B touch hub,species,maps,battles,acts,bosses,rcoin,relic,shop,rest,event,evbig,evres,result,codex,pouch,settings,tutorial,cutscene > $L/shots_touch.log 2>&1
echo done > $L/batch3.done
