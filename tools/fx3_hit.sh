#!/bin/bash
# fx3 세션: 새 런 → 첫 전투 → 코인 1장 던져 정산하고 피격 연출 프레임을 잇달아 캡처. usage: bash tools/fx3_hit.sh [seed]
tools/pt.sh fx3 reload | cut -c1-5
tools/pt.sh fx3 click 640 390 | cut -c1-5
tools/pt.sh fx3 wait 800 | cut -c1-5
bash tools/fx3_newrun.sh ${1:-14}
tools/pt.sh fx3 eval 'window.__tf.act({type:"selectNode",node:window.__tf.run().map.start[0]})' | cut -c1-40
tools/pt.sh fx3 wait 2500 | cut -c1-5
tools/pt.sh fx3 drag 480 630 640 340 | cut -c1-5
tools/pt.sh fx3 wait 1500 | cut -c1-5
tools/pt.sh fx3 click 1185 622 | cut -c1-90
tools/pt.sh fx3 wait 300 | cut -c1-90
tools/pt.sh fx3 wait 150 | cut -c1-90
tools/pt.sh fx3 wait 400 | cut -c1-90
