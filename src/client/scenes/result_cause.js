// 결과 화면 '패인 보기' 패널(JA-07): 무엇이 쓰러뜨렸나 + 마지막 3턴 + 팁. 점수 패널 자리를 덮는다.
import { drawPanel } from '../gfx/sprites.js';
import { drawText, wrapText, PAL, C } from '../text.js';

/** info = { cause:{headline,detail}, tip, turns:[string] } */
export function drawCausePanel(g, info) {
  drawPanel(g, 'ui_frame_act_mauve', 220, 62, 408, 172);
  g.fillStyle = PAL[1];
  g.fillRect(224, 66, 400, 164);
  drawText(g, '무엇이 쓰러뜨렸나', 232, 70, { font: 'md', color: C.yellow_3, shadow: true });
  drawText(g, info.cause.headline, 232, 88, { font: 'md', color: C.orange_3, shadow: true, maxWidth: 388 });
  const det = wrapText(info.cause.detail || '', 388, 'sm');
  drawText(g, det.join('\n'), 232, 104, { font: 'sm', color: C.white, shadow: true, lineHeight: 11 });
  drawText(g, '마지막 턴', 232, 132, { font: 'sm', color: C.mauve_2, shadow: true });
  // 긴 줄은 줄바꿈하고, 확률 줄(189) 앞까지 들어가도록 오래된 턴부터 뺀다(겹침 방지)
  const blocks = info.turns.map((l) => wrapText(l, 388, 'sm'));
  while (blocks.length > 1 && blocks.reduce((a, b) => a + b.length * 11 + 3, 0) > 187 - 146) blocks.shift();
  let ty = 146;
  for (const b of blocks) { drawText(g, b.join('\n'), 232, ty, { font: 'sm', color: C.white, shadow: true, lineHeight: 11 }); ty += b.length * 11 + 3; }
  if (info.cause.odds) drawText(g, info.cause.odds.text, 232, 189, { font: 'sm', color: info.cause.odds.kind === 'risk' ? C.orange_3 : C.cyan_3, shadow: true, maxWidth: 388 });
  drawText(g, info.tip, 232, 204, { font: 'sm', color: C.lime_3, shadow: true, maxWidth: 388 });
}
