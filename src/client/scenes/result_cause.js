// 결과 화면 '패인 보기' 패널(JA-07): 무엇이 쓰러뜨렸나 + 마지막 3턴 + 팁. 점수 패널 자리를 덮는다.
import { drawPanel } from '../gfx/sprites.js';
import { drawText, wrapText, PAL, C } from '../text.js';

/** info = { cause:{headline,detail}, tip, turns:[string] } */
export function drawCausePanel(g, info) {
  drawPanel(g, 'ui_frame_panel', 220, 62, 408, 172);
  g.fillStyle = PAL[1];
  g.fillRect(224, 66, 400, 164);
  drawText(g, '무엇이 쓰러뜨렸나', 232, 70, { font: 'md', color: C.yellow_3, shadow: true });
  drawText(g, info.cause.headline, 232, 88, { font: 'md', color: C.orange_3, shadow: true, maxWidth: 388 });
  const det = wrapText(info.cause.detail || '', 388, 'sm');
  drawText(g, det.join('\n'), 232, 104, { font: 'sm', color: C.white, shadow: true, lineHeight: 11 });
  drawText(g, '마지막 턴', 232, 132, { font: 'sm', color: C.mauve_2, shadow: true });
  info.turns.forEach((l, i) => drawText(g, l, 232, 146 + i * 14, { font: 'sm', color: C.white, shadow: true, maxWidth: 388 }));
  drawText(g, info.tip, 232, 204, { font: 'sm', color: C.lime_3, shadow: true, maxWidth: 388 });
}
