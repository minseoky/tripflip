#!/bin/bash
# UIQ7 2차: fx45 재실행(tipmode 수정 뒤) + resume_audit 분할. 로그 out/uiq7/logs, 끝나면 batch2.done
cd /home/agent/work/tripflip
L=out/uiq7/logs
rm -f $L/batch2.done
B=http://127.0.0.1:8348
bash tools/uiq7_py.sh tools/smoke_fx45.py $B > $L/fx45b.log 2>&1
bash tools/uiq7_py.sh tools/smoke_fx34.py $B > $L/fx34.log 2>&1
bash tools/uiq7_py.sh tools/resume_audit.py $B --only battle > $L/resume_battle.log 2>&1
bash tools/uiq7_py.sh tools/resume_audit.py $B --only event > $L/resume_event.log 2>&1
bash tools/uiq7_py.sh tools/resume_audit.py $B --only reward > $L/resume_reward.log 2>&1
bash tools/uiq7_py.sh tools/resume_audit.py $B --only shop > $L/resume_shop.log 2>&1
bash tools/uiq7_py.sh tools/resume_audit.py $B --only rest > $L/resume_rest.log 2>&1
bash tools/uiq7_py.sh tools/resume_audit.py $B --only map > $L/resume_map.log 2>&1
echo done > $L/batch2.done
