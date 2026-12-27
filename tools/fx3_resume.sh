#!/bin/bash
# fx3 세션: 새로고침 → 이어하기 → 런 지도로. usage: bash tools/fx3_resume.sh [act]
ACT=${1:-1}
tools/pt.sh fx3 reload | cut -c1-5
tools/pt.sh fx3 click 640 390 | cut -c1-5
tools/pt.sh fx3 wait 900 | cut -c1-5
tools/pt.sh fx3 eval "(()=>{const t=window.__tf;const st=t.ctx.state;const r=st.run;st.commitRun({...r,act:$ACT,screen:'map',battle:null,shop:null,event:null,reward:null,rest:null,pending:null});t.scenes.go('runMap');return 1})()" | cut -c1-30
tools/pt.sh fx3 wait 800 | cut -c1-5
