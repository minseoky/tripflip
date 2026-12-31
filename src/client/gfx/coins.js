// 코인 렌더링: coinrender.coinDrawList 의 DrawOp 실행 + 코인 툴팁(앞/뒤/가장자리 효과·현재 확률).
// 순수 부분: coinTipModel(레이아웃 계산, DOM 불필요).
import { coinDrawList, COIN_FRAMES, shadowSize } from '../coinrender.js';
import { drawAsset, drawPanel, drawIcon, recolorLut, assetInfo } from './sprites.js';
import { drawText, measureText, wrapText, C, col, FONTS, pxKey } from '../text.js';
import { drawAura, coinFlicker, seedOf } from './aura.js';
import { faceOddsPct } from '../../shared/toss.js';
import { oddsMarks, drawBoldText } from './liveodds.js';
import { isV2View, typeRingColor, tipParts, faceTipText, jackpotTipOf } from './coinfaces.js';
import { breakFaceText, faceSentence } from './facetone.js';
import { isCondFace } from '../../shared/v2/facecond.js';
import { tagText } from '../tags.js';
import { curseChipOf, drawCurseChip, synergyLine } from './cursechip.js';
import { stratChips, stratTipText, jobTipText, MARK_TIP } from '../strat.js';
import { drawTagIcon, drawJobStar, drawMarkSpark } from './stratchip.js';
import { reduceFxNow } from './relicfx.js';
import { placePanel, noteTipRect } from '../tooltip.js';
import { currentTipLevel } from '../tipstate.js';
import { drawCoinName, drawCoinBadge } from './coinname.js';
import { tipFonts, tipLh, tipW, badgePad, TIP_TITLE_H } from './tipfont.js';
import { coinDisplayName } from '../coinname.js';
import { kwIndex, kwEpoch } from '../keywords/index.js';
import { keywordLines } from '../keywords/layout.js';
import { drawKeywordLayout, drawKeywordText, keywordsFor, drawKeywordPanel, setCoinIconDrawer, COIN_REF_MAX } from '../keywords/draw.js';

const kwSpans = (t) => kwIndex().spans(t);
kwSpans.epoch = kwEpoch;
/** FX32: 코인 이름 구간만(기본 툴팁용 — 키워드는 상세에서만 강조). */
const coinOnlySpans = (t) => { const c = kwIndex().coinRefs; return c ? c.spans(t) : []; };
coinOnlySpans.epoch = kwEpoch;
const TONE_COLOR = { safe: () => C.cyan_3, mid: () => C.white, risk: () => C.magenta_3, sentence: () => C.cream };
const nowTick = () => (typeof performance !== 'undefined' ? Math.floor(performance.now() / 33) : 0);
const reduceNow = () => reduceFxNow();

const RARITY_COLOR = { basic: 30, common: 31, uncommon: 13, rare: 27, curse: 9 };
const RARITY_LABEL = { basic: '기본', common: '일반', uncommon: '고급', rare: '희귀', curse: '저주' };
const FACE_COLOR = { H: 24, T: 13, E: 27 };
// FX44: 잭팟 줄 — 금색(yellow_4; 조건·결과 팔레트·열기 배지와 겹치지 않는다) + ★ 모양(색약 대응). 문구는 뷰의 jackpotText(엔진 jackpotLine).
const JACKPOT_COLOR = () => C.yellow_4;
/** 잭팟 줄 문구("★ 축복 1 · 피해 5 · 모든 적 피해 10"). 잭팟 분기가 없는 코인은 ''. */
/** 효과 사이(' · ')에서만 줄을 바꾼다 — "모든 적 / 피해 10" 처럼 효과 하나가 쪼개지지 않게.
 * 한 효과가 폭보다 길면(좁은 터치 도감 등) 그 줄만 낱말 단위로 한 번 더 나눈다(FX76 — 예전에는 잘렸다). */
export function wrapDots(text, w, font = 'sm') {
  const out = [];
  let cur = '';
  for (const part of String(text).split(' · ')) {
    const next = cur ? `${cur} · ${part}` : part;
    if (cur && measureText(next, font) > w) { out.push(`${cur} ·`); cur = part; } else cur = next;
  }
  if (cur) out.push(cur);
  return out.flatMap((l) => (measureText(l, font) > w ? wrapText(l, w, font) : [l]));
}
// FX76: "★ 잭팟: …" — 잭팟 효과가 앞면+뒷면 그대로가 아닌 코인(잭팟 분기·jackpotEdit)만. 그 밖의 코인은 '' (기존 안내 문구 JACKPOT_TIP).
export const JACKPOT_ROW_PREFIX = '★ 잭팟: ';
export const jackpotRowText = (view) => (view && view.jackpotText ? `${JACKPOT_ROW_PREFIX}${view.jackpotText}` : '');
const FACE_LABEL = { H: '앞면', T: '뒷면', E: '가장자리' };

/** 픽셀 타원 외곽선(채움 없음). */
export function pxEllipse(g, cx, cy, rx, ry, color) {
  g.fillStyle = color;
  if (ry <= 0) { g.fillRect(cx - rx, cy, rx * 2 + 1, 1); return; }
  const seen = new Set();
  const put = (x, y) => { const k = (x << 10) | (y & 1023); if (!seen.has(k)) { seen.add(k); g.fillRect(x, y, 1, 1); } };
  const n = Math.max(24, (rx + ry) * 4);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    put(Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry));
  }
}

/** 코인 그림자(fx_coin_shadow 8단: 높이 0~72 → 폭 28→16). (cx, cy) = 착지점 중심. */
export function drawCoinShadow(g, cx, cy, h = 0, alpha = 1) {
  const s = Math.round((Math.min(Math.max(h, 0), 72) / 72) * 7);
  drawAsset(g, 'fx_coin_shadow', cx - 16, cy - 4, { frame: s, alpha });
}

/**
 * DrawOp 목록 실행. base = 코인 좌상단/스케일 정보(coinDrawList 와 같은 x,y,frame,scale).
 * 'ring'(선택) 은 현재 프레임의 타원을, 'emblemRing'(강화) 은 엠블럼 사각형을 lime_3 로 감싼다.
 */
export function runDrawOps(g, ops, base, { alpha = 1 } = {}) {
  const sc = base.scale || 1;
  const prev = g.globalAlpha;
  if (alpha !== 1) g.globalAlpha = prev * alpha;
  let emb = null;
  for (const op of ops) {
    if (op.kind === 'sprite') {
      const o = { frame: op.frame || 0, w: op.w, h: op.h };
      if (op.recolor) o.recolor = op.recolor;
      drawAsset(g, op.asset, op.x, op.y, o);
      if (op.asset.startsWith('coin_') && !op.asset.startsWith('coin_body')) emb = op;
    } else if (op.kind === 'dot') {
      g.fillStyle = col(FACE_COLOR[base.dotFace || 'H']);
      g.fillRect(op.x, op.y, op.w, op.h);
    } else if (op.kind === 'emblemRing') {
      if (emb) {
        g.fillStyle = col(17);
        g.fillRect(emb.x - 1, emb.y - 1, emb.w + 2, 1);
        g.fillRect(emb.x - 1, emb.y + emb.h, emb.w + 2, 1);
        g.fillRect(emb.x - 1, emb.y, 1, emb.h);
        g.fillRect(emb.x + emb.w, emb.y, 1, emb.h);
      }
    } else if (op.kind === 'ring') {
      const f = COIN_FRAMES[base.frame || 0];
      const ry = Math.max(1, Math.round((f.faceRy || 14) * sc)) ;
      const ryDraw = f.side === 'edge' || f.side === 'stand' ? 15 * sc : Math.min(15 * sc, ry + 2 * sc);
      pxEllipse(g, base.x + 16 * sc, base.y - (base.selected ? 2 : 0) + 16 * sc, 16 * sc - 1, ryDraw, C.yellow_3);
    }
  }
  g.globalAlpha = prev;
}

/** 코인 유형 링(Rules v2): 안쪽 링 색이 안전(시안)·도박(마젠타)·준비(노랑). 풀 면(앞·뒤) 프레임에서만, 회전 중에는 생략. */
export function drawTypeRing(g, view, x, y, frame, scale, alpha = 1) {
  const c = typeRingColor(view);
  if (!c) return;
  const f = COIN_FRAMES[frame || 0];
  if (f.side !== 'H' && f.side !== 'T') return;
  if (f.faceRy < 13) return;
  const prev = g.globalAlpha;
  g.globalAlpha = prev * alpha * 0.95;
  pxEllipse(g, x + 16 * scale, y + 16 * scale, 13 * scale, Math.max(1, Math.round((f.faceRy - 2) * scale)), c);
  g.globalAlpha = prev;
}

/** 희귀도 표식(DY-23): 색 링 + 모서리 점 개수(고급 1·희귀 2·저주 ×)로 색에 기대지 않고도 구분된다. basic/common 은 표식 없음. */
const MARK = { uncommon: { color: 13, pips: 1 }, rare: { color: 27, pips: 2 }, curse: { color: 9, pips: 0 } };
export function drawRarityMark(g, view, x, y, frame, scale, alpha = 1) {
  const m = MARK[view && view.rarity];
  if (!m) return;
  const f = COIN_FRAMES[frame || 0];
  if (f.side === 'edge' || f.side === 'stand') return;
  const prev = g.globalAlpha;
  g.globalAlpha = prev * alpha * 0.9;
  const ry = Math.min(15 * scale, Math.max(1, Math.round((f.faceRy || 14) * scale)) + 2 * scale);
  pxEllipse(g, x + 16 * scale, y + 16 * scale, 16 * scale - 1, ry, col(m.color));
  if (frame === 0 || frame === 6) {
    g.fillStyle = col(m.color);
    const q = Math.max(1, scale);
    for (let i = 0; i < m.pips; i++) g.fillRect(x + (2 + i * 4) * scale, y + 2 * scale, 2 * q, 2 * q);
    if (!m.pips) { // 저주: 작은 ×
      for (const [dx, dy] of [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]]) g.fillRect(x + (2 + dx) * scale, y + (2 + dy) * scale, q, q);
    }
  }
  g.globalAlpha = prev;
}

/**
 * 코인 한 개를 그린다. view = content.coinView(inst)(+ view.up = inst.up 가 있으면 강화 배지).
 * opts = { x, y(좌상단), frame=0, scale=1, selected, disabled, spinning, clock, alpha, shadow(h) }.
 * clock 이 있으면 에지 코인의 무지개 띠가 돈다. 반환 = 그린 DrawOp 배열.
 */
export function drawCoin(g, view, opts = {}) {
  const { x, y, frame = 0, scale = 1, selected = false, disabled = false, spinning = false } = opts;
  const phase = opts.rainbowPhase !== undefined ? opts.rainbowPhase : opts.clock ? Math.floor(opts.clock.rainbow / 40) % 6 : 0;
  if (opts.shadow !== undefined && opts.shadow !== null) drawCoinShadow(g, x + 16 * scale, y + 30 * scale, opts.shadow, opts.alpha === undefined ? 1 : opts.alpha);
  const ops = coinDrawList(view, { x, y, frame, scale, selected, disabled, spinning, rainbowPhase: phase });
  const side = COIN_FRAMES[frame].side;
  let alpha = opts.alpha === undefined ? 1 : opts.alpha;
  // FX6 등급 오라: opts.aura = 'full' | 'subtle'(전투) — 지정한 곳에서만(코인 뒤에 먼저 그린다)
  if (opts.aura && !disabled && !spinning) {
    const subtle = opts.aura === 'subtle';
    drawAura(g, { k: 'c', r: 16 * scale }, x + 16 * scale, y - (selected ? 2 : 0) + 16 * scale, { rarity: view.rarity, hover: opts.hover, selected: opts.auraSelected, subtle, compact: opts.aura === 'compact', scale, seed: seedOf(view.id || view.name || ''), clip: opts.auraClip, alpha });
    if (!subtle && opts.aura !== 'compact') alpha *= coinFlicker(view.rarity);
  }
  runDrawOps(g, ops, { x, y, frame, scale, selected, dotFace: side === 'T' ? 'T' : 'H' }, { alpha });
  if (!spinning && opts.rarityMark !== false) drawRarityMark(g, view, x, y - (selected ? 2 : 0), frame, scale, opts.alpha === undefined ? 1 : opts.alpha);
  if (!spinning && opts.enhBadge !== false && (frame === 0 || frame === 6)) drawCoinBadge(g, view, x, y - (selected ? 2 : 0), 32 * scale, opts.alpha === undefined ? 1 : opts.alpha); // FX35: 강화(+/++)·합성(◆) 모서리 표식
  if (!spinning && opts.typeRing !== false && isV2View(view)) drawTypeRing(g, view, x, y - (selected ? 2 : 0), frame, scale, opts.alpha === undefined ? 1 : opts.alpha);
  if (opts.xfade > 0) drawCoin(g, view, { ...opts, frame: 6, xfade: 0, shadow: null, aura: false, alpha: (opts.alpha === undefined ? 1 : opts.alpha) * opts.xfade }); // 효과 줄이기: 뒷면 크로스페이드
  return ops;
}

// ───────── 툴팁 ─────────
/** 16×16 미니 코인(칩·목록용). 면 그림은 절반 크기로, 희귀도 링·강화 배지는 그대로 따라 그려진다. */
export function drawMiniCoin(g, view, x, y, opts = {}) {
  return drawCoin(g, view, { x, y, frame: 0, scale: 0.5, typeRing: false, ...opts });
}

// FX36: 툴팁 글자 크기(설정 보통/크게) — 모델이 쓴 폰트 묶음 f 를 결과에 담아 그리기가 같은 걸 쓴다.
const OLD_F = Object.freeze({ title: 'md', body: 'sm', sub: 'sm', num: 'sm', lh: 10, slh: 10, th: 14, w: 168 }); // v1(옛 규칙) 툴팁은 예전 크기 그대로
const curF = () => { const f = tipFonts(); return { ...f, lh: tipLh(f.body), slh: tipLh(f.sub), th: TIP_TITLE_H[f.title], w: tipW() }; };

/**
 * 툴팁 레이아웃(순수). view = CoinView, opts.odds = { pH, pE } 현재 확률(행운 반영, 생략 시 코인 기본값),
 * opts.compact = 면 설명만. 반환 { w, h, rows } — rows[i] = { y, kind, ... }(drawCoinTip 이 그림).
 */
export function coinTipModel(view, { odds = null, compact = false, counts = null, bust = null, diff = null, maxH = 360 - 8 } = {}) {
  if (isV2View(view)) {
    const m = coinTipModelV2(view, { odds, compact, counts, bust, diff });
    // FX36: 글자가 커져 화면(360)을 넘는 상세는 'mid' → 면 설명만(true) 순으로 줄인다 — 잘리는 것보다 낫다
    if (compact || m.h <= maxH) return m; // FX45: 도감 상세는 maxH 를 더 좁게 준다(검색창·닫기 버튼을 안 가리게)
    const sent = coinTipModelV2(view, { odds, compact: 'sent', counts, bust, diff }); // FX45: 전략 줄·태그만 덜고 풀어쓴 문장은 남긴다
    if (sent.h <= maxH) return sent;
    const mid = coinTipModelV2(view, { odds, compact: 'mid', counts, bust, diff });
    return mid.h <= maxH ? mid : coinTipModelV2(view, { odds, compact: true, counts, bust, diff });
  }
  const pH = odds ? odds.pH : view.heads;
  const pE = odds ? odds.pE : view.edge ?? 2;
  const pct = faceOddsPct(pH, pE);
  const rows = [];
  let y = 8;
  rows.push({ y, kind: 'title', name: view.name, view, rarity: view.rarity, cost: view.cost });
  y += 14;
  const flags = [];
  { const st = coinDisplayName(view).state; if (st) flags.push(st === '합성' ? '합성 · 양면 강화' : st); } // FX35
  if (view.swapped) flags.push('면 교환');
  flags.push(RARITY_LABEL[view.rarity] || view.rarity);
  if (view.vanish) flags.push('소멸');
  if (view.retain) flags.push('보유');
  rows.push({ y, kind: 'sub', flags: flags.join(' · '), text: `${flags.join(' · ')}  ·  트립 +${view.trip ?? 1}`, tail: `  ·  트립 +${view.trip ?? 1}` });
  y += 12;
  if (!compact) {
    rows.push({ y, kind: 'odds', pct, live: !!odds });
    y += 14;
  }
  for (const f of ['H', 'T', 'E']) {
    const fv = view.faces[f];
    if (f === 'E' && !fv) {
      if (compact) continue;
      rows.push({ y, kind: 'face', face: 'E', up: false, lines: wrapText('기본: 앞면 → 뒷면 효과가 연달아 발동', OLD_F.w - 32, 'sm') });
      y += 10 * rows[rows.length - 1].lines.length + 5;
      continue;
    }
    const kl = keywordLines(fv.text || '효과 없음', OLD_F.w - 32, 'sm', kwSpans);
    const lines = kl.lines;
    const bd = (fv.text || '').includes('🔥') ? 2 : 0;
    rows.push({ y: y + bd, kind: 'face', face: f, up: !!fv.up, lines, kl, text: fv.text || '', from: fv.from && fv.from !== view.id ? fv.from : null });
    y += 10 * lines.length + 5 + bd * 2;
  }
  if (view.rarity === 'curse' && !compact) {
    rows.push({ y, kind: 'tags', text: '뽑히면 저절로 던져져요' });
    y += 11;
  }
  if (view.tags && view.tags.length && !compact) {
    rows.push({ y, kind: 'tags', text: tagText(view.tags) });
    y += 11;
  }
  return { w: OLD_F.w, h: y + 4, rows, f: OLD_F };
}

/** v2 코인 툴팁: 제목 · 유형·희귀도 줄 · 확률(앞/뒤/잭팟) · 앞/뒤 두 줄(🔥 접두는 문구에 들어 있다) · 잭팟 한 줄 · 태그. 모조·트립은 없다. */
function coinTipModelV2(view, { odds = null, compact = false, counts = null, bust = null, diff = null } = {}) {
  const F = curF();
  const B = F.body;
  const LH = F.lh;
  const INNER = F.w - 16;
  const SUB = F.sub;
  const lite = compact === 'sent';
  const none = compact === true; // FX36: compact = true(면 설명만) | 'sent'(전략·태그 줄만 뺌) | 'mid'(확률·잭팟·면 설명 — 전략·태그·풀어쓴 문장 생략) | false(전부)
  const tp = tipParts(view, { odds });
  const mk = oddsMarks(view, odds); // FX79: 전투 중이면 tossChances 값 + 기본값과 다른 숫자 볼드
  const pct = mk.pct;
  const rows = [];
  let y = 8;
  rows.push({ y, kind: 'title', name: view.name, view, rarity: view.rarity, cost: null });
  y += F.th;
  rows.push({ y, kind: 'sub', flags: tp.subFlags, text: tp.subFlags, tail: '' });
  y += F.slh + 1;
  const chip = curseChipOf(view);
  if (chip && (!compact || lite)) { rows.push({ y: y - 1, kind: 'chip', chip }); y += 14; } // D3: 저주 타이밍 칩
  if (!compact) { // D4: 전략 태그·직업 코인·내 덱 방향(한 줄씩, 기호는 칩과 같은 모양)
    const sc = stratChips(view);
    const add = (mark, text, tag = null) => { const lines = wrapText(text, INNER - 14, B); rows.push({ y, kind: 'strat', mark, tag, lines, text }); y += Math.max(14, LH * lines.length) + 3; };
    if (sc.length) add('tag', stratTipText(view), sc[0].tag);
    if (view.job && view.jobInfo) add('job', jobTipText(view));
    if (view.deckMark) add('mark', MARK_TIP);
  }
  if (!none) {
    rows.push({ y, kind: 'odds', pct, bold: mk.bold, live: !!odds });
    y += pxKey(F.num) === 'lg' ? 19 : 14;
  }
  if (!none && bust && bust.lines.length) { // FX26: 손패 코인 — 이 코인을 던지면 터질 확률(앞·뒤 분해)
    for (const text of bust.lines) { rows.push({ y, kind: 'tags', text, tone: bust.kind, font: B }); y += LH; }
    y += 3;
  }
  for (const f of ['H', 'T']) {
    const fv = view.faces[f];
    const text = faceTipText(view, f);
    const kl = keywordLines(breakFaceText(text), INNER - 16, B, kwSpans); // FX33·FX61: 조건이면 는 두 줄
    const bd = text.includes('🔥') ? badgePad(B) : 0; // 열기 배지(15px)가 윗줄·아랫줄을 먹지 않게 2px 여유
    rows.push({ y: y + bd, kind: 'face', face: f, up: !!fv.up, lines: kl.lines, kl, text, from: fv.from && fv.from !== view.id ? fv.from : null });
    y += LH * kl.lines.length + 5 + bd * 2;
    const d = diff && diff[f]; // FX30: 강화 전 → 후(바뀐 수치만 색 강조)
    if (d && d.parts && d.parts.length) { rows.push({ y: y - 2, kind: 'diff', from: d.from, parts: d.parts, pre: d.pre || '강화 전', post: d.post || '강화 후' }); y += 2 * LH + 2; }
  }
  if (!none && !(compact === 'mid' && !jackpotRowText(view))) { // mid 는 잭팟 분기가 없는 코인의 안내 문구(dim)를 뺀다
    const jt = jackpotRowText(view); // FX44: 잭팟 분기 코인은 안내 문구 대신 잭팟 때 일어나는 총 결과(★ 금색)
    const tipText = jackpotTipOf(view); // FX67: jackpot 0 코인은 "잭팟 없음" 안내
    const lines = jt ? wrapDots(jt, INNER - 16, B) : wrapText(tipText, INNER - 16, B);
    rows.push({ y, kind: 'face', face: 'E', up: false, lines, text: jt || tipText,...(jt ? { jackpot: true } : { dim: true }) });
    y += LH * lines.length + 5;
    // FX33: 조건·소멸·복제가 있는 면은 풀어쓴 문장(이면 …, 아니면 …·이번 전투 동안·정산하면 사라져요)
    const sents = compact && !lite ? [] : ['H', 'T'].map((f) => [f, faceSentence(view.faces[f].text || '', view.faces[f])]).filter(([, s]) => s);
    if (sents.length) {
      y += 2;
      for (const [f, s] of sents) { const ls = wrapText(`${f === 'H' ? '앞면' : '뒷면'}: ${s}`, INNER, B); rows.push({ y, kind: 'tags', text: ls.join('\n'), tone: 'sentence', font: B }); y += LH * ls.length + 1; }
      y += 3;
    }
  }
  if (chip && (!compact || lite)) {
    for (const text of wrapText(chip.tip, INNER, SUB)) { rows.push({ y, kind: 'tags', text, font: SUB }); y += F.slh; }
    if (chip.held) for (const text of wrapText(chip.held, INNER, SUB)) { rows.push({ y, kind: 'tags', text, warn: true, font: SUB }); y += F.slh; }
    y += 1;
  }
  const syn = (!compact || lite) && counts ? synergyLine(view, counts) : null; // D3: 저주 메인 빌드 지원 코인 — 현재 값
  if (syn) { rows.push({ y, kind: 'tags', text: syn.text, synergy: syn.active, font: SUB }); y += F.slh; }
  if (view.tags && view.tags.length && !compact) {
    rows.push({ y, kind: 'tags', text: tagText(view.tags), font: SUB });
    y += F.slh;
  }
  return { w: F.w, h: y + 4, rows, f: F };
}

/**
 * 기본 코인 툴팁 모델(FX41; FX29a 일반 툴팁을 대체): 이름 · 앞/뒤/잭팟 확률 · (저주면) 발동 조건 칩+한 줄 · 앞/뒤 불꽃 배지+효과 한 줄.
 * 태그·등급 설명·키워드 설명은 상세(coinTipModel)로. face = 판 위 코인이 나온 면이면 그 면만.
 * bust·extra 는 지금 상황 한 줄(이번 토스 터짐 %·지금 정산하면·던질 수 없음)이라 코인 정보가 아니다 — 호출부가 줄 때만 붙는다.
 * diff = 강화 전→후(FX30; 이벤트·휴식 결과 카드). mini = 이름+터짐 한 줄만(테스트·극단적 좁은 자리용).
 */
export function coinTipModelBasic(view, opts = {}) {
  if (!isV2View(view)) return coinTipModel(view, { compact: true });
  return basicModel(view, opts);
}
function basicModel(view, { bust = null, face = null, extra = null, diff = null, mini = false, odds = null } = {}) {
  const F = curF();
  const B = F.body;
  const LH = F.lh;
  const INNER = F.w - 16;
  const tp = tipParts(view, {});
  const mk = view.heads === undefined ? null : oddsMarks(view, odds); // FX79: 한 번 탭도 두 번 탭과 같은 값(odds = coinChances)
  const pct = mk ? mk.pct : null;
  const rows = [];
  let y = 8;
  rows.push({ y, kind: 'title', name: view.name, view, rarity: view.rarity, cost: null });
  y += F.th;
  if (!mini) {
    if (pct) { rows.push({ y, kind: 'oddsText', pct, bold: mk.bold }); y += LH; }
    const chip = curseChipOf(view);
    if (chip) {
      rows.push({ y: y - 1, kind: 'chip', chip }); y += 14;
      for (const text of wrapText(chip.tip, INNER, F.sub)) { rows.push({ y, kind: 'tags', text, font: F.sub }); y += F.slh; }
      y += 2;
    }
    for (const f of face === 'H' || face === 'T' ? [face] : ['H', 'T']) {
      const text = faceTipText(view, f);
      const ckl = coinOnlySpans(text).length ? keywordLines(breakFaceText(text), INNER - 16, B, coinOnlySpans) : null; // FX32: 기본 툴팁에서도 코인 이름은 「」·보라 밑줄(키워드 밑줄은 상세에서만)
      const lines = ckl ? ckl.lines : wrapText(breakFaceText(text), INNER - 16, B);
      const bd = text.includes('🔥') ? badgePad(B) : 0;
      rows.push({ y: y + bd, kind: 'face', face: f, up: !!view.faces[f].up, lines, ...(ckl ? { kl: ckl } : isCondFace(text) || /\+(?!\d)/.test(text) ? { kl: { lines, segs: lines.map((l) => [[l, false]]), n: 0 } } : {}), text, from: null }); // kl = FX33 구간 색 레이아웃(조건 문구만)
      y += LH * lines.length + 5 + bd * 2;
      const d = diff && diff[f];
      if (d && d.parts && d.parts.length) { rows.push({ y: y - 2, kind: 'diff', from: d.from, parts: d.parts, pre: d.pre || '강화 전', post: d.post || '강화 후' }); y += 2 * LH + 2; }
    }
    const jt = face === 'H' || face === 'T' ? '' : jackpotRowText(view); // FX44: 잭팟 줄(분기가 있는 코인만)
    if (jt) { const lines = wrapDots(jt, INNER - 16, B); rows.push({ y, kind: 'face', face: 'E', up: false, lines, text: jt, jackpot: true }); y += LH * lines.length + 5; }
  }
  if (bust) { rows.push({ y, kind: 'bust', text: bust.text, tone: bust.kind }); y += LH; }
  if (extra) { const ls = wrapText(extra, INNER, B); rows.push({ y, kind: 'note', text: ls.join('\n') }); y += LH * ls.length + 2; }
  return { w: F.w, h: y + 4, rows, f: F };
}

setCoinIconDrawer((g, view, x, y) => drawMiniCoin(g, view, x, y, { aura: false, shadow: null })); // FX32: 키워드 패널의 코인 이름 참조 카드

/** 툴팁을 anchor({x,y,w,h}) 옆에 그린다(화면 밖으로 안 나가게 배치). 반환 {x,y,w,h}. */
export function drawCoinTip(g, view, anchor, opts = {}) {
  const prefer = opts.prefer === 'above' ? 'above' : 'right';
  const level = opts.level === 'normal' ? 'basic' : opts.level || currentTipLevel(); // FX41: 단계는 호출부가 주거나(전투) 위젯·Shift 상태에서 읽는다
  let m;
  let pp;
  if (level === 'basic') { // 기본 툴팁 — 핵심 정보 영역(opts.avoid)을 피하는 자리를 쓰고, 키워드 패널은 만들지 않는다
    m = coinTipModelBasic(view, { ...opts.normal, diff: opts.diff });
    pp = placePanel({ w: m.w, h: m.h }, anchor, { prefer, avoid: opts.avoid, spots: opts.spots });
  } else {
    m = coinTipModel(view, opts);
    pp = placePanel({ w: m.w, h: m.h }, anchor, { prefer, avoid: opts.avoid, spots: opts.spots }); // 조작 버튼(금지 영역)을 피해 배치 — 상세도 핵심 영역을 가능한 한 피한다(FX29a)
  }
  if (opts.at) pp = { x: opts.at.x, y: Math.max(1, Math.min(opts.at.y, (opts.atBottom || 360 - 1) - m.h)), side: 'fixed', clear: true }; // 도감 상세 카드처럼 제자리에 박힌 쓰임 — 배치기가 옮기지 않고 화면 안으로만 올린다
  if (opts.bare) pp = { x: opts.bare.x, y: opts.bare.y, side: 'bare', clear: true }; // FX66: 도감 설명 상자 안(스크롤) — 위치를 그대로 쓰고 옮기지·틀을 그리지 않는다(호출부가 클립)
  const x = pp.x;
  const y = pp.y;
  if (globalThis.__tf) globalThis.__tf.coinTipLast = { at: Date.now(), level, name: view.name, id: view.id, rect: { x, y, w: m.w, h: m.h }, rows: m.rows.map((r) => ({ kind: r.kind, face: r.face, jackpot: !!r.jackpot, pct: r.pct, bold: r.bold, chip: r.chip ? r.chip.label || r.chip.tip || true : undefined, text: r.text || r.flags || (r.lines ? r.lines.join(' ') : '') })) }; // 디버그 훅(?debug=1): smoke_fx45 가 전 화면 규칙 일관성을 읽는다
  if (!opts.bare) {
    drawPanel(g, 'ui_frame_tooltip', x, y, m.w, m.h);
    noteTipRect('coin', { x, y, w: m.w, h: m.h });
  } else if (opts.bare.rect) noteTipRect('coin', opts.bare.rect); // 보이는 상자 사각형만 알린다(스크롤로 클립된 부분은 화면 밖일 수 있다)
  const F = m.f;
  const B = F.body;
  for (const r of m.rows) {
    const ry = y + r.y;
    if (r.kind === 'title') {
      drawCoinName(g, r.view, x + 8, ry, { font: F.title, color: col(RARITY_COLOR[r.rarity] ?? 31), maxWidth: m.w - 16 - (r.cost != null ? 48 : 0) });
      if (r.cost != null) drawText(g, `모조 ${r.cost}`, x + m.w - 8, ry + 1, { font: F.sub, color: C.violet_4, align: 'right' });
    } else if (r.kind === 'sub') {
      drawKeywordText(g, r.flags, x + 8, ry, { font: F.sub, color: C.mauve_2, maxWidth: 400 });
      drawText(g, r.tail, x + 8 + measureText(r.flags, F.sub), ry, { font: F.sub, color: C.mauve_2 });
    }
    else if (r.kind === 'oddsText') { // FX41: "앞 60% · 뒤 40% · 잭팟 5%" — 면 색으로
      let cx = x + 8;
      [['앞', 'H'], ['뒤', 'T'], ['잭팟', 'E']].forEach(([lab, f], i) => {
        if (i) { drawText(g, ' · ', cx, ry, { font: B, color: C.mauve_2 }); cx += measureText(' · ', B); }
        const t = f === 'E' && !r.pct.E ? `${lab} 없음` : `${lab} ${r.pct[f]}%`; // FX67: 잭팟 0% = 잭팟 없음(oddsLine 과 같은 규칙)
        drawBoldText(g, drawText, t, cx, ry, { font: B, color: col(FACE_COLOR[f]), shadow: true }, r.bold && r.bold[f] && !(f === 'E' && !r.pct.E));
        cx += measureText(t, B) + (r.bold && r.bold[f] ? 1 : 0);
      });
    } else if (r.kind === 'odds') {
      let cx = x + 8;
      const nh = FONTS[F.num].lh; // 숫자는 제목급(FX36) — 아이콘(14px)은 글자 줄 가운데에
      const iy = nh > 14 ? Math.round((nh - 14) / 2) : 0;
      for (const f of ['H', 'T', 'E']) {
        drawIcon(g, `icon_face_${f.toLowerCase()}`, cx, ry - 1 + iy);
        const t = `${r.pct[f]}%`;
        drawBoldText(g, drawText, t, cx + 14, ry, { font: F.num, color: col(FACE_COLOR[f]), shadow: true }, r.bold && r.bold[f]);
        cx += 14 + measureText(t, F.num) + 8 + (r.bold && r.bold[f] ? 1 : 0);
      }
      if (r.live) drawText(g, '현재', x + m.w - 8, ry, { font: F.sub, color: C.lime_3, align: 'right' });
    } else if (r.kind === 'face') {
      drawIcon(g, `icon_face_${r.face.toLowerCase()}`, x + 8, ry - 1);
      const fc = r.jackpot ? JACKPOT_COLOR() : (r.face === 'E' && r.lines[0].startsWith('기본')) || r.dim ? C.mauve_2 : C.white;
      if (r.kl) drawKeywordLayout(g, r.kl, x + 8 + 16, ry, { font: B, color: fc, tone: true, lineHeight: F.lh });
      else drawText(g, r.lines.join('\n'), x + 8 + 16, ry, { font: B, color: fc, lineHeight: F.lh });
      if (r.up) drawText(g, '▲', x + m.w - 8, ry, { font: B, color: C.lime_3, align: 'right' });
    } else if (r.kind === 'strat') {
      if (r.mark === 'tag') drawTagIcon(g, r.tag, x + 8, ry);
      else if (r.mark === 'job') drawJobStar(g, view.species, x + 8, ry);
      else drawMarkSpark(g, x + 9, ry + 1, { tick: nowTick(), reduceFx: reduceNow() });
      drawText(g, r.lines.join('\n'), x + 8 + 14, ry, { font: B, color: r.mark === 'mark' ? C.lime_3 : C.cream, shadow: true, lineHeight: F.lh });
    } else if (r.kind === 'chip') drawCurseChip(g, r.chip, x + 8, ry, { drawText, measure: measureText });
    else if (r.kind === 'diff') { // 강화 전(흐림) 한 줄 + 강화 후(바뀐 수치만 강조) 한 줄
      drawText(g, `${r.pre} ${r.from}`, x + 8 + 16, ry, { font: B, color: C.mauve_2 });
      let dx = x + 8 + 16;
      drawText(g, r.post, dx, ry + F.lh, { font: B, color: C.lime_3 });
      dx += measureText(`${r.post} `, B);
      for (const pt of r.parts) { drawText(g, pt.text, dx, ry + F.lh, { font: B, color: pt.changed ? C.lime_3 : C.white, shadow: pt.changed }); dx += measureText(pt.text, B); }
    } else if (r.kind === 'bust') drawText(g, r.text, x + 8, ry, { font: B, color: r.tone === 'risk' ? C.magenta_3 : r.tone === 'safe' ? C.cyan_3 : C.white, shadow: true });
    else if (r.kind === 'note') drawText(g, r.text, x + 8, ry, { font: B, color: C.yellow_4, lineHeight: F.lh });
    else if (r.kind === 'hint') drawText(g, r.text, x + 8, ry, { font: F.sub, color: C.mauve_2 });
    else if (r.kind === 'tags') drawText(g, r.text, x + 8, ry, { font: r.font || F.sub, lineHeight: tipLh(r.font || F.sub), color: r.warn ? C.magenta_4 : r.synergy ? C.lime_3 : TONE_COLOR[r.tone] ? TONE_COLOR[r.tone]() : C.violet_3 });
  }
  const rect = { x, y, w: m.w, h: m.h, texts: tipKeywordTexts(level, m), level };
  if (opts.panel !== false && level === 'basic') { // FX32: 기본 툴팁도 면 문구에 코인 이름이 있으면 그 코인 카드를 옆에 붙인다(저주 인형 → 나쁜 기운). 키워드 설명은 여전히 상세에서만.
    const cards = keywordsFor(m.rows.filter((r) => r.kind === 'face' && !r.jackpot).map((r) => r.text), { max: COIN_REF_MAX }).filter((e) => e.category === 'coinref');
    if (cards.length) drawKeywordPanel(g, cards, rect, anchor, { avoid: opts.avoid, detail: true });
  }
  if (opts.panel !== false && level === 'detail') drawKeywordPanel(g, keywordsFor(rect.texts), rect, anchor, { avoid: opts.avoid, detail: true }); // 상세는 설명을 바로 보여 준다(머문 시간으로 커지지 않는다 — FX41)
  return rect;
}

/** 키워드 패널에 넘길 텍스트(FX41): 기본 툴팁에는 없다 — 패널도 본문 밑줄도 상세에서만. */
export const tipKeywordTexts = (level, m) => (level === 'detail' ? coinTipTexts(m) : []);

/** 키워드 패널 후보 텍스트: 표기 줄(합성·소멸·보유)과 면 효과 문장(트립 +n·태그는 모든 코인에 있어 뺀다). */
export function coinTipTexts(m) {
  return m.rows.filter((r) => (r.kind === 'face' && !r.dim) || r.kind === 'sub').map((r) => (r.kind === 'face' ? r.text : r.flags));
}

export { shadowSize, RARITY_COLOR, RARITY_LABEL, FACE_LABEL, recolorLut, assetInfo };
