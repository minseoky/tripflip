// 런 화면 공용 그리기: 코인 카드(48×64 프레임 + 엔진이 얹는 이름·면 요약)·면 효과 줄·유물/소모품 아이콘 슬롯.
import { plainText } from '../plain_v2.js';
import { breakFaceText } from '../gfx/facetone.js';
import { drawAsset, drawIcon, drawNumber, drawPanel } from '../gfx/sprites.js';
import { drawCoin, RARITY_COLOR, RARITY_LABEL, jackpotRowText, wrapDots } from '../gfx/coins.js';
import { drawAura, auraTier, seedOf, coinFlicker } from '../gfx/aura.js';
import { drawText, measureText, wrapText, C, col, PAL } from '../text.js';
import { rainbowIndex } from '../palettecycle.js';
import { relicUseState, drawManualFx, nowMs, reduceFxNow, drawUseChip } from '../gfx/relicfx.js';
import { drawRelicFrame, drawRelicAura, relicRarity } from '../gfx/relicrarity.js';
import { faceSummary, curseInflow } from './model.js';
import { drawCoinName, coinNameWidth } from '../gfx/coinname.js';
import { layoutKeywordText, drawKeywordLayout } from '../keywords/draw.js';

export const CARD_W = 48;
export const CARD_H = 64;
const FACE_TXT = { H: C.orange_3, T: C.cyan_3, E: C.yellow_3 };

export const rarityColor = (r) => col(RARITY_COLOR[r] ?? 31);
export const rarityLabel = (r) => RARITY_LABEL[r] || r;

/** 코인 이름 색: 희귀도 색(FX35: 강화는 이름 색이 아니라 뒤 접미 +/++ 가 lime_3 로 말한다). */
export function nameColor(view) {
  return rarityColor(view.rarity);
}

/**
 * 코인 카드. (x,y) = 카드 좌상단, 크기 = 48×64 × scale.
 * o: { scale=2, frame=0(코인 회전 프레임), hover, selected, disabled, alpha, clock, cycles }
 * 호버/선택이면 위로 떠오르고 노란 링이 둘러진다. disabled 면 mauve 치환.
 */
export function drawCoinCard(g, view, x, y, o = {}) {
  const s = o.scale || 2;
  const lift = o.selected ? 4 : o.hover ? 3 : 0;
  const yy = y - lift;
  const rar = view.rarity === 'basic' ? 'common' : view.rarity;
  const alpha = o.alpha === undefined ? 1 : o.alpha;
  if (o.hover || o.selected) {
    g.fillStyle = C.yellow_3;
    const w = CARD_W * s;
    const h = CARD_H * s;
    g.globalAlpha = alpha;
    g.fillRect(x - 1, yy - 1, w + 2, 1);
    g.fillRect(x - 1, yy + h, w + 2, 1);
    g.fillRect(x - 1, yy, 1, h);
    g.fillRect(x + w, yy, 1, h);
    g.globalAlpha = 1;
  }
  // FX6 등급 오라: 카드 둘레(바깥, 입자) → 카드 → 코인 둘레(카드 안, 이름 줄 위로 잘림) → 코인
  const tier = o.aura === false || o.disabled ? 0 : auraTier(view.rarity);
  const seed = tier ? seedOf(view.id || view.name || '') : 0;
  const auraOpts = { rarity: view.rarity, hover: o.hover, selected: o.selected, scale: s, seed, alpha };
  if (tier) drawAura(g, { k: 'r', w: CARD_W * s, h: CARD_H * s, rad: 2 * s }, x + 24 * s, yy + 32 * s, { ...auraOpts, particles: true, clip: { x: -24 * s - 40, y: -32 * s - 5, w: 48 * s + 80, h: 64 * s + 5 + 1 } }); // 위·아래 글귀(안내·등급 줄)를 가리지 않게 잘라낸다
  drawAsset(g, `ui_coin_card_${rar}`, x, yy, { scale: s, recolor: o.disabled ? 'mauve' : undefined, alpha });
  if (tier) drawAura(g, { k: 'c', r: 16 * s }, x + 24 * s, yy + 20 * s, { ...auraOpts, particles: false, clip: { x: -24 * s, y: -20 * s, w: 48 * s, h: 38 * s } });
  const coinA = tier ? alpha * coinFlicker(view.rarity) : alpha;
  drawCoin(g, view, { x: x + 8 * s, y: yy + 4 * s, frame: o.frame || 0, xfade: o.xfade, scale: s, disabled: o.disabled, clock: o.clock, alpha: coinA, aura: false });
  const prevA = g.globalAlpha;
  g.globalAlpha = prevA * alpha;
  if (s >= 2) {
    const nw = coinNameWidth(view, 'md') <= CARD_W * s - 12 * s / 2 ? 'md' : 'sm';
    drawCoinName(g, view, x + 24 * s, yy + 40 * s + ((8 * s - (nw === 'md' ? 12 : 10)) >> 1) + (nw === 'md' ? 0 : 1), { font: nw, align: 'center', color: o.disabled ? C.mauve_1 : nameColor(view), dim: o.disabled, maxWidth: CARD_W * s - 4 }); // FX35: 접미·◆ 보존
  }
  // 면 요약(앞 / 뒤)
  for (const [face, cx] of [['H', 4], ['T', 24]]) {
    const sm = faceSummary(view, face);
    const bx = x + cx * s;
    const by = yy + 50 * s;
    if (s >= 2) drawIcon(g, `icon_face_${face.toLowerCase()}`, bx + 2, by + 4, o.disabled ? { recolor: 'mauve' } : {});
    if (sm) {
      const nx = s >= 2 ? bx + 17 : bx + 10 - ((String(sm.n).length * 6) >> 1);
      drawNumber(g, sm.n, nx, by + (s >= 2 ? 6 : 1), { sheet: sm.sheet, alpha: o.disabled ? 0.45 : 1 });
    } else drawText(g, '·', bx + (s >= 2 ? 22 : 10), by + (s >= 2 ? 4 : 0), { font: 'sm', color: C.mauve_2 });
  }
  if (view.hasEdgeFace || view.edgeFx) {
    const k = o.clock && o.cycles ? rainbowIndex(o.cycles, o.clock, 0) : 27;
    const ex = x + 22 * s;
    const ey = yy + 56 * s;
    g.fillStyle = PAL[k];
    g.fillRect(ex + 1, ey, 2, 1);
    g.fillRect(ex, ey + 1, 4, 2);
    g.fillRect(ex + 1, ey + 3, 2, 1);
  }
  g.globalAlpha = prevA;
  return { x, y: yy, w: CARD_W * s, h: CARD_H * s };
}

const badgePad = (text) => (String(text || '').includes('🔥') ? 2 : 0);

// FX76: 잭팟 줄은 효과 사이(' · ')에서만 줄을 바꾼다("뒷면이면 / 뒤집기" 처럼 효과 하나가 쪼개지지 않게)
const jackpotLinesText = (jt, w, font) => wrapDots(plainText(jt), w - 15, font).join('\n');
const faceLineText = (f, fv, jt, w, font) => (jt ? jackpotLinesText(jt, w, font) : breakFaceText(plainText(fv.text || '효과 없음')));

/** 면 효과 줄(앞/뒤/에지). faces 에 없는 면·null 면은 건너뜀. 반환 그려진 높이.
 * maxH(FX76): 자연 높이가 이보다 크면 면 사이 간격을 0 으로 줄인다(상점 하단 패널처럼 높이가 고정된 자리). */
export function drawFaceLines(g, view, x, y, w, { faces = ['H', 'T', 'E'], font = 'sm', gap = 3, color = null, maxH = Infinity } = {}) {
  if (gap > 0 && faceLinesHeight(view, w, { faces, font, gap }) > maxH) gap = 0;
  let cy = y;
  const lh = font === 'sm' ? 10 : 12;
  for (const f of faces) {
    const jt = f === 'E' ? jackpotRowText(view) : ''; // FX44·FX76: 잭팟이 앞+뒤 그대로가 아닌 코인만 ★ 잭팟 줄(금색)
    const fv = jt ? { text: jt } : view.faces[f];
    if (!fv) continue;
    const kl = layoutKeywordText(faceLineText(f, fv, jt, w, font), w - 15, font);
    const lines = kl.lines;
    const bd = badgePad(fv.text); // 열기 배지(15px)가 윗줄·아랫줄을 먹지 않게 위아래 2px 여유
    cy += bd;
    drawIcon(g, `icon_face_${f.toLowerCase()}`, x, cy - 1);
    drawKeywordLayout(g, kl, x + 15, cy, { font, color: jt ? C.yellow_4 : color || (fv.up ? C.lime_3 : C.white), shadow: true, lineHeight: lh, tone: !jt });
    cy += Math.max(12, lines.length * lh) + gap + bd;
  }
  return cy - y;
}

/** 면 효과 줄이 차지할 높이(그리지 않고 계산). */
export function faceLinesHeight(view, w, { faces = ['H', 'T', 'E'], font = 'sm', gap = 3 } = {}) {
  const lh = font === 'sm' ? 10 : 12;
  let h = 0;
  for (const f of faces) {
    const jt = f === 'E' ? jackpotRowText(view) : '';
    const fv = jt ? { text: jt } : view.faces[f];
    if (!fv) continue;
    h += Math.max(12, wrapText(faceLineText(f, fv, jt, w, font), w - 15, font).length * lh) + gap + badgePad(fv.text) * 2;
  }
  return h;
}

/** 유물/소모품 슬롯(26×26 / 28×28 프레임 + 24×24 아이콘). kind 'relic'|'item'. hover 면 프레임 1. */
export function drawSlotIcon(g, kind, art, x, y, { hover = false, empty = false, alpha = 1, def = null, aura = false, auraClip = null } = {}) {
  const sheet = kind === 'item' ? 'ui_slot_consum' : 'ui_slot_relic';
  const sz = kind === 'item' ? 28 : 26;
  if (aura && kind === 'relic' && def && !empty) drawRelicAura(g, def, x + 13, y + 13, 24, { hover, clip: auraClip, alpha, particles: false });
  drawAsset(g, empty ? 'ui_slot_empty' : sheet, x, y, empty ? { w: sz, h: sz } : { frame: hover ? 1 : 0, alpha });
  if (!empty && art) drawIcon(g, art, x + ((sz - 24) >> 1), y + ((sz - 24) >> 1), { alpha });
  if (kind === 'relic' && def && !empty) drawRelicFrame(g, x, y, relicRarity(def), { manual: !!def.manual, hov: hover, alpha }); // FX23 등급 테두리
  // 사용형 유물(FX19): 전투 밖에서도 같은 금색 이중 테두리 + ▶ 배지로 패시브와 구분
  if (kind === 'relic' && def && def.manual) drawManualFx(g, { x, y }, { info: relicUseState({ def, outside: true }), now: nowMs(), hov: hover, reduce: reduceFxNow() });
  return sz;
}

/** 이름표 패널: 반투명 어두운 바탕 + 텍스트. */
export function dimRect(g, x, y, w, h, a = 0.6) {
  g.globalAlpha = a;
  g.fillStyle = PAL[0];
  g.fillRect(x, y, w, h);
  g.globalAlpha = 1;
}

/** 칩 숫자 표기(아이콘 + 숫자). 반환 오른쪽 끝 x. */
export function drawGold(g, n, x, y, { color = C.yellow_3, font = 'md', align = 'left' } = {}) {
  const txt = String(n);
  const w = measureText(txt, font) + 14;
  const x0 = align === 'right' ? x - w : x;
  drawIcon(g, 'icon_res_chip', x0, y + (font === 'lg' ? 3 : font === 'md' ? 0 : -1));
  drawText(g, txt, x0 + 14, y, { font, color, shadow: true });
  return x0 + w;
}

export { drawPanel, FACE_TXT };

/** 「저주 유입」 경고 칩(보라 테두리): 저주 코인이 들어오는 입구 유물 표시. 폭을 돌려준다(입구 유물이 아니면 0). */
export function drawInflowChip(g, x, y, def) {
  if (!curseInflow(def)) return 0;
  const label = '저주 유입';
  const w = measureText(label, 'sm') + 6;
  g.fillStyle = PAL[0]; g.fillRect(x, y, w, 11);
  g.fillStyle = PAL[19];
  g.fillRect(x, y, w, 1); g.fillRect(x, y + 10, w, 1); g.fillRect(x, y, 1, 11); g.fillRect(x + w - 1, y, 1, 11);
  drawText(g, label, x + 3, y + 1, { font: 'sm', color: C.mauve_2 });
  return w;
}
