#!/bin/bash
# usage: bash tools/fx3_boss.sh <BOSS_ID> [act]  (fx3 세션이 런 진행 중일 때 해당 보스전으로 바로 진입)
ID=$1; ACT=${2:-1}
tools/pt.sh fx3 eval "(()=>{const t=window.__tf;const st=t.ctx.state;const r=st.run;const m={...r.map,bossId:'$ID'};m.nodes=m.nodes.map(n=>n.type==='boss'?{...n,encounter:['$ID']}:n);st.commitRun({...r,act:$ACT,map:m,screen:'map',battle:null,nodeId:r.map.nodes.find(n=>n.next.includes('boss')).id});t.scenes.go('runMap');return 1})()" | cut -c1-60
tools/pt.sh fx3 eval "window.__tf.act({type:'selectNode',node:'boss'})" | cut -c1-60
tools/pt.sh fx3 wait 2500 | cut -c1-110
