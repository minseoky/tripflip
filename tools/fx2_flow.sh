#!/bin/bash
# FX2 캡처용: 게스트 새 런 → 첫 전투(체력 2 로 낮춤) → 정산해서 패배 → 결과 화면. usage: tools/fx2_flow.sh [die|abandon]
cd /home/agent/work/tripflip
P="tools/pt.sh fx2"
$P reload >/dev/null
$P click 640 390 >/dev/null; $P wait 1200 >/dev/null
$P click 208 146 >/dev/null; $P wait 800 >/dev/null
$P click 1000 670 >/dev/null; $P wait 1500 >/dev/null
$P click 1150 32 >/dev/null; $P wait 1000 >/dev/null
$P click 640 600 >/dev/null; $P wait 1000 >/dev/null
$P click 640 625 >/dev/null; $P wait 3000 >/dev/null
$P click 1175 486 >/dev/null
if [ "$1" = "die" ]; then
  $P eval '(()=>{const S=window.__tf.k2.S; S.run.battle.player.hp=2; S.real.player.hp=2; return 1})()' >/dev/null
  $P eval 'window.__tf.k2.S.cashout()' >/dev/null
  $P wait 8000 >/dev/null
  $P eval 'window.__tf.scenes.current().scene.debug.toggleCause()' >/dev/null
  $P wait 3000
fi
