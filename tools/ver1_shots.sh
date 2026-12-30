#!/bin/bash
# VER1 육안 점검 캡처 체인(한 번에 하나씩). 결과는 각 도구의 out/<fx>/ 에 저장되고 마지막에 out/ver1/ 로 복사한다.
W=/home/agent/work/tripflip
B=http://localhost:8366
cd $W
r() { bash tools/ver1_run.sh "$@" > /dev/null 2>&1; echo "done $1 $(tail -1 out/ver1/$1.log)"; }
r sh_fx60 fx60_shots.py $B --prefix=ver1
r sh_diff1_pc diff1_shot.py $B pc a2_dune_colossus,a3_pit_boss
r sh_diff1_touch diff1_shot.py $B touch a2_dune_colossus,a3_pit_boss
r sh_fx55_pc smoke_fx55.py $B pc
r sh_fx55_touch smoke_fx55.py $B touch
r sh_fx62_pc smoke_fx62.py $B pc ver1
r sh_fx62_touch smoke_fx62.py $B touch ver1
r sh_fx57_pc fx57_shots.py $B pc
r sh_fx57_touch fx57_shots.py $B touch
r sh_fx61_pc fx61_shots.py $B pc
r sh_fx61_touch fx61_shots.py $B touch
r sh_fx70 smoke_fx70.py $B
echo chain-done
