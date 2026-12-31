// 던지기 직전 막대(REDESIGN §8): 코인을 고르면 손 위에 한 줄 —
//   앞 55% 피해 6 🔥→3 (10%) │ 뒤 45% 피해 3 🔥→2 (5%) │ 잭팟 2%     + 합계 "터질 확률 8%"
// 모델은 엔진 `tossOdds`(드라이런)의 값만 문구로 옮긴다(순수 → 단위 테스트). 그리기는 맨 아래 drawOddsBar.
import { drawText, measureText, C } from '../../text.js';
import { firstClause } from '../../gfx/coinfaces.js';
import { bustStage } from './model.js';
import { oddsMarks, drawBoldText } from '../../gfx/liveodds.js';

const FLAME = '🔥';
export const STAGE_COLOR = Object.freeze(['cyan', 'yellow', 'orange', 'magenta']);
const TOKEN_COLOR = Object.freeze({
  cyan: () => C.cyan_3, yellow: () => C.yellow_3, orange: () => C.orange_3, magenta: () => C.magenta_3, lime: () => C.lime_3,
  white: () => C.white, mauve: () => C.mauve_2, gold: () => C.yellow_4,
});
export const tokenColor = (name) => (TOKEN_COLOR[name] || TOKEN_COLOR.white)();

/** 만분율 확률 → 정수 % 셋(합 100): 잭팟 먼저, 앞면 반올림, 뒷면이 나머지. */
export function facePcts(odds) {
  const J = Math.round(odds.J / 100);
  const H = Math.round(odds.H / 100);
  return { H, T: Math.max(0, 100 - H - J), J };
}

const clip = (s, n) => { const a = [...s]; return a.length > n ? `${a.slice(0, n - 1).join('')}…` : s; };

/** 면 하나의 막대 조각들. 반환 [{text, color}]. */
function faceParts(face, label, pct, view, info, { compact, bold = false }) {
  const out = [{ text: `${label} ${pct}%`, color: face === 'H' ? 'orange' : 'cyan', bold }];
  const fv = view && view.faces && view.faces[face];
  if (!compact && fv) {
    const eff = clip(firstClause(fv.text), 9);
    if (eff) out.push({ text: eff, color: 'white' });
  }
  if (info) {
    const added = info.heatAdded || 0;
    if (info.check || added > 0 || info.heatFinal > 0) out.push({ text: `${FLAME}→${info.heatFinal}`, color: STAGE_COLOR[bustStage(info.pBust)] });
    if (info.pBust > 0) out.push({ text: `(${info.pBust}%)`, color: STAGE_COLOR[bustStage(info.pBust)] });
    else out.push({ text: '(안전)', color: 'cyan' });
  }
  return out;
}

/** 열기를 안 올리는 코인(방어 등)을 골랐는데 열기가 남아 있어 그래도 터질 수 있을 때의 한 줄(KID2 TOP1). 아니면 null. */
export function heatLeftNote(od) {
  if (!od || !(od.bustTotal > 0)) return null;
  const fs = Object.values(od.faces || {}).filter(Boolean);
  if (!fs.length || fs.some((f) => (f.heatAdded || 0) > 0)) return null;
  return `열기가 남아서 ${od.bustTotal}%로 터질 수 있어요`;
}

/**
 * 막대 모델. od = tossOdds(...) 결과(null 이면 null), view = coinView. compact = 효과 문구 생략(좁을 때).
 * 반환 { segments:[[{text,color}…]…], total:{ text, pct, color, approx }, hasJackpot }.
 */
export function oddsBarModel(od, view, { compact = false } = {}) {
  if (!od) return null;
  const mk = oddsMarks(view || { heads: 0, jackpot: 0 }, od.pH != null ? od : null); // FX79: 표기 정본(faceOddsPct) + 기본값과 다른 숫자 볼드
  const p = od.pH != null && view ? { H: mk.pct.H, T: mk.pct.T, J: mk.pct.E } : facePcts(od.odds);
  const bd = view ? mk.bold : { H: false, T: false, E: false };
  const segments = [];
  if (od.faces.H) segments.push(faceParts('H', '앞', p.H, view, od.faces.H, { compact, bold: bd.H }));
  if (od.faces.T) segments.push(faceParts('T', '뒤', p.T, view, od.faces.T, { compact, bold: bd.T }));
  if (od.faces.J) {
    const j = [{ text: `잭팟 ${p.J}%`, color: 'gold', bold: bd.E }];
    if (!compact && od.faces.J.heatFinal > 0 && od.faces.J.pBust === 0) j.push({ text: '(열기 그대로)', color: 'mauve' });
    segments.push(j);
  }
  const pct = od.bustTotal;
  return {
    note: heatLeftNote(od),
    segments,
    total: { text: `이번 토스 터짐 ${od.uncertain ? '약 ' : ''}${pct}%`, pct, approx: !!od.uncertain, color: STAGE_COLOR[bustStage(pct)] },
    hasJackpot: !!od.faces.J,
  };
}

/** 조각 목록의 가로 폭(구분자 포함). measure(text) → px. */
export function barWidth(model, measure = (s) => measureText(s, 'sm')) {
  let w = 0;
  model.segments.forEach((seg, i) => {
    if (i) w += measure(' │ ');
    seg.forEach((p, k) => { w += measure(p.text) + (p.bold ? 1 : 0) + (k ? measure(' ') : 0); });
  });
  return w;
}

/** 한 줄 문자열(테스트·접근성 라벨): "앞 55% 피해 6 🔥→3 (10%) │ 뒤 45% … │ 잭팟 2%". */
export const barString = (model) => model.segments.map((seg) => seg.map((p) => p.text).join(' ')).join(' │ ');

/**
 * 그리기: 가운데 정렬 한 줄(면별 확률·효과·열기·터짐%). maxW 를 넘으면 효과 문구를 뺀 compact 모델로 다시 만든다(호출부가 od·view 를 넘긴다).
 * UIQ1: "이번 토스 터짐 n%" 합계는 열기 띠 오른쪽 큰 숫자가 보여 주므로 여기선 그리지 않는다(위험 표시는 한 곳). 열기가 남아 터질 수 있다는 한 줄(note)만 아래에.
 */
export function drawOddsBar(g, od, view, { cx: cx0, y, maxW = 400, minLeft = 0, maxRight = 640 }) {
  let model = oddsBarModel(od, view);
  if (!model) return null;
  const avail = Math.min(maxW, maxRight - minLeft - 14);
  if (barWidth(model) > avail) model = oddsBarModel(od, view, { compact: true });
  const w = barWidth(model);
  const bw = w + 14;
  const cx = Math.min(maxRight - bw / 2, Math.max(cx0, minLeft + bw / 2)); // 왼쪽 플레이어 상태 줄·오른쪽 버튼을 가리지 않게
  let x = Math.round(cx - w / 2);
  g.globalAlpha = 0.85;
  g.fillStyle = C.void;
  g.fillRect(Math.round(cx - bw / 2), y - 3, bw, 15);
  g.globalAlpha = 1;
  const sp = measureText(' ', 'sm');
  const sepW = measureText(' │ ', 'sm');
  model.segments.forEach((seg, i) => {
    if (i) { drawText(g, '│', x + (sepW >> 1) - 1, y, { font: 'sm', color: C.mauve_1 }); x += sepW; }
    seg.forEach((p, k) => {
      if (k) x += sp;
      drawBoldText(g, drawText, p.text, x, y, { font: 'sm', color: tokenColor(p.color) }, p.bold);
      x += measureText(p.text, 'sm') + (p.bold ? 1 : 0);
    });
  });
  if (model.note) drawText(g, model.note, Math.round(cx), y + 15, { font: 'sm', align: 'center', color: C.yellow_3, outline: C.void });
  return { model, w, x0: Math.round(cx - w / 2) };
}
