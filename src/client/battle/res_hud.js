// 자원 변화 원인 표시 그리기(K11): 자원 옆 원인 말풍선 · 모조 구슬 점등/소모 반짝임 · 공명이 준 것 한 줄.
// 값·위치 계산은 resource_log.js(순수·단위 테스트)에서 하고, 여기서는 그리기만 한다.
import { drawIcon } from '../gfx/sprites.js';
import { drawText, measureText, PAL, C } from '../text.js';
import { layoutBubbles, noticeAlpha } from './resource_log.js';
import { MOJO } from './geom.js';

const KIND_COLOR = Object.freeze({
  resonance: () => C.lime_3, turn: () => C.cyan_4, coin: () => C.yellow_4, payout: () => C.yellow_4, relic: () => C.orange_3,
  species: () => C.orange_3, item: () => C.lime_4, toss: () => C.mauve_2, vision: () => C.violet_4, enemy: () => C.magenta_3,
});
const ACCENT = Object.freeze({ resonance: 24, turn: 14, coin: 27, payout: 27, relic: 20, species: 20, item: 17, toss: 12, vision: 8, enemy: 9 });

const sm = (s) => measureText(s, 'sm');

/** 자원 옆 원인 말풍선: "← 공명 ×4 보너스". 효과 줄이기면 떠오름 없이 제자리에서 정지. */
export function drawResBubbles(g, v) {
  if (!v.res) return;
  for (const r of layoutBubbles(v.res, sm, { reduce: v.reduceFx })) {
    const kc = (KIND_COLOR[r.b.kind] || KIND_COLOR.toss)();
    g.globalAlpha = 0.88 * r.alpha;
    g.fillStyle = PAL[0];
    g.fillRect(r.x - 1, r.y - 1, r.w + 2, r.h + 2);
    g.fillStyle = PAL[2];
    g.fillRect(r.x, r.y, r.w, r.h);
    g.fillStyle = PAL[ACCENT[r.b.kind] ?? 12];
    g.fillRect(r.x, r.y, 2, r.h);
    g.globalAlpha = r.alpha;
    drawText(g, r.text, r.x + 5, r.y + 1, { font: 'sm', color: kc });
    if (r.b.delta > 1) drawText(g, `×${r.b.delta}`, r.x + r.w + 3, r.y + 1, { font: 'sm', color: C.white, outline: PAL[0] });
  }
  g.globalAlpha = 1;
}

/** 모조 구슬 점등(+): 켜진 알 둘레에 반짝이는 십자 · 소모(−): 사라지는 알의 잔상. */
export function drawMojoFx(g, v) {
  if (!v.mojoFx) return;
  for (const f of v.mojoFx) {
    if (f.i >= 6) continue;
    const x = MOJO.x + (f.i < 3 ? 0 : 1) * MOJO.pitch;
    const y = MOJO.y + (f.i % 3) * MOJO.pitch;
    const k = f.t / 14;
    if (f.kind === 'on') {
      const r = 2 + Math.floor(k * 6);
      g.globalAlpha = 1 - k;
      g.fillStyle = PAL[31];
      g.fillRect(x - r, y, 2, 1); g.fillRect(x + r - 1, y, 2, 1); g.fillRect(x, y - r, 1, 2); g.fillRect(x, y + r - 1, 1, 2);
      g.fillStyle = PAL[27];
      g.fillRect(x - 1, y - 1, 3, 3);
    } else {
      g.globalAlpha = 0.7 * (1 - k);
      drawIcon(g, 'icon_res_mojo', x - 6, y - 6 + Math.floor(k * 8));
    }
  }
  g.globalAlpha = 1;
}

const NOTE_ICON = Object.freeze({ mojo: 'icon_res_mojo', draw: 'icon_res_pouch' });
const NOTE_COLOR = Object.freeze({ bonus: () => C.orange_3, draw: () => C.cyan_4, mojo: () => C.violet_4, calls: () => C.yellow_3 });

/** 공명이 준 것(테이블 아래): "공명 ×4 ▸ 이 코인 판돈 +2 · 코인 1장 뽑기 · 모조 +1" + 아이콘. 최대 3줄이 쌓이고(새것이 위, 오래된 것이 아래로 밀려 먼저 사라짐), 올려 두면 유지된다. */
export const NOTE_ROW_H = 15;
export function drawStreakNote(g, v, cx = 256, y = 234, hot = null) {
  const list = v.res && v.res.notes;
  if (!list || !list.length || (v.disp && v.disp.pending)) return;
  const rows = list.slice().reverse(); // 새것 먼저
  rows.forEach((n, i) => drawNoteRow(g, n, cx, y + i * NOTE_ROW_H, hot));
}

function drawNoteRow(g, n, cx, y, hot) {
  const head = `공명 ×${n.n}`;
  const gap = 6;
  const widths = n.parts.map((p) => sm(p.text) + (NOTE_ICON[p.kind] ? 14 : 0));
  const total = sm(head) + 10 + widths.reduce((a, b) => a + b, 0) + gap * (n.parts.length - 1);
  const w = Math.min(380, total + 12);
  const x0 = Math.max(4, Math.min(636 - w, cx - (w >> 1)));
  const a = noticeAlpha(n.t, n.life);
  if (hot) hot.push({ x: x0 - 2, y: y - 2, w: w + 4, h: 17, kind: 'notice' });
  g.globalAlpha = 0.9 * a;
  g.fillStyle = PAL[0];
  g.fillRect(x0 - 1, y - 1, w + 2, 15);
  g.fillStyle = PAL[2];
  g.fillRect(x0, y, w, 13);
  g.globalAlpha = a;
  let x = x0 + 6;
  drawText(g, head, x, y + 1, { font: 'sm', color: C.lime_4 });
  x += sm(head) + 10;
  for (const p of n.parts) {
    if (NOTE_ICON[p.kind]) { drawIcon(g, NOTE_ICON[p.kind], x, y + 1); x += 14; }
    drawText(g, p.text, x, y + 1, { font: 'sm', color: NOTE_COLOR[p.kind]() });
    x += sm(p.text) + gap;
  }
  g.globalAlpha = 1;
}
