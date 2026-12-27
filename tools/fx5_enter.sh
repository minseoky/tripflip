#!/bin/bash
# fx5 세션: 새 런을 만들고 보스 노드 인카운터를 지정한 적 목록으로 바꿔 바로 전투에 들어간다. usage: bash tools/fx5_enter.sh '["EN_slime_slot","EN_oasis_frog"]' [seed]
LIST=$1; SEED=${2:-7}
tools/pt.sh fx5 eval "(async()=>{const tf=window.__tf;const ctx=tf.ctx;const rr=await import('/src/shared/run.js');const r=rr.createRun(ctx.content,{seed:'$SEED',speciesId:'SP_glim',dose:0});ctx.state.commitRun(r.run);const run=ctx.state.run;const m={...run.map};m.nodes=m.nodes.map(n=>n.type==='boss'?{...n,encounter:$LIST}:n);ctx.state.commitRun({...run,map:m,screen:'map',battle:null,nodeId:run.map.nodes.find(n=>n.next.includes('boss')).id});tf.scenes.go('runMap');return 1})()" | cut -c1-60
tools/pt.sh fx5 wait 800 | cut -c1-5
tools/pt.sh fx5 eval "window.__tf.act({type:'selectNode',node:'boss'})" | cut -c1-60
tools/pt.sh fx5 wait 3000 | cut -c1-110
