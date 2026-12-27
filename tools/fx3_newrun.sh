#!/bin/bash
# fx3 세션: 새 런(글림, seed=$1)을 직접 만들어 지도로 보낸다. usage: bash tools/fx3_newrun.sh [숫자 seed] [SP_glim]
SEED=${1:-7}; SP=${2:-SP_glim}
tools/pt.sh fx3 eval "(async()=>{const tf=window.__tf;const ctx=tf.ctx;const rr=await import('/src/shared/run.js');const r=rr.createRun(ctx.content,{seed:'$SEED',speciesId:'$SP',dose:0});ctx.state.commitRun(r.run);tf.scenes.go('runMap');return 1})()" | cut -c1-40
tools/pt.sh fx3 wait 900 | cut -c1-5
