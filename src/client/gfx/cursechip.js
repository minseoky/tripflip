// 저주 타이밍 칩(CURSE_V2 §7·D3): 코인 이름 옆·손패 코인 위·보상·상점·도감·코인 상세 공용 순수 모델 + 픽셀 칩 그리기.
// 색은 trip32 팔레트 인덱스, 모양 아이콘(▶ ■ ✸ ⌛)은 직접 찍는 7×7 비트맵이라 폰트 글리프와 색에 기대지 않는다(색약 구분).
// 최상위에서 DOM 접근 없음(Node 테스트 가능). 그리기 함수만 g(2D 컨텍스트)를 받는다.
import { PAL } from '../text.js';

/** 타이밍 → { label, color(배경 팔레트 인덱스), fg(글자 인덱스), icon, tip(호버 한 줄) }. label 은 shared/v2/constants 의 CURSE_CHIPS 와 같다. */
export const CHIP_STYLE = Object.freeze({
  firstToss: Object.freeze({ label: '첫 토스 뒤', color: 19, fg: 31, icon: 'play', tip: '이번 턴 첫 코인을 던지면 저절로 따라 던져져요' }),
  cashoutEnd: Object.freeze({ label: '정산 끝', color: 7, fg: 31, icon: 'stop', tip: '정산이 끝난 뒤에 발동해요' }),
  onBust: Object.freeze({ label: '터질 때', color: 22, fg: 31, icon: 'burst', tip: '판이 터지면 그 자리에서 발동해요' }),
  endTurnHeld: Object.freeze({ label: '손에 남으면', color: 20, fg: 0, icon: 'sand', tip: '던지지 않고 턴을 끝내면 발동해요. 이 저주는 직접 던질 수 있어요' }),
});
export const CHIP_ORDER = Object.freeze(['firstToss', 'cashoutEnd', 'onBust', 'endTurnHeld']);
export const MODE_LABEL = Object.freeze({ toss: '던져지는 저주', fixed: '효과만 있는 저주' });

// 7×7 아이콘 비트맵(1 = 칠한다)
const ICONS = Object.freeze({
  play: ['0000000', '0100000', '0111000', '0111110', '0111000', '0100000', '0000000'],
  stop: ['0000000', '0111110', '0111110', '0111110', '0111110', '0111110', '0000000'],
  burst: ['1001001', '0101010', '0011100', '1111111', '0011100', '0101010', '1001001'],
  sand: ['1111111', '0111110', '0011100', '0001000', '0010100', '0111110', '1111111'],
});
export const ICON_SIZE = 7;
export const iconGrid = (name) => ICONS[name] ?? null;

/** 코인 뷰(content.coinView) → 칩 모델. 저주가 아니면 null. */
export function curseChipOf(view) {
  if (!view || view.rarity !== 'curse' || !view.curse) return null;
  const st = CHIP_STYLE[view.curse.timing];
  if (!st) return null;
  return {
    timing: view.curse.timing, mode: view.curse.mode, label: st.label, color: st.color, fg: st.fg, icon: st.icon, tip: st.tip,
    held: view.curse.timing === 'endTurnHeld' && Array.isArray(view.curse.effects) && view.curse.heldText ? view.curse.heldText : null,
  };
}

/** 칩 가로 폭(글자 폭 + 아이콘 7 + 여백). measure = (text, font) => px. */
export const chipWidth = (measure, chip) => 3 + ICON_SIZE + 3 + measure(chip.label, 'sm') + 3;
export const CHIP_H = 11;
/** 칩이 이웃과 겹치는 손패에서는 아이콘만(색+모양으로 구분)·호버·선택한 코인만 라벨까지. */
export const COMPACT_W = 13;

function paintIcon(g, name, x, y, color) {
  const grid = ICONS[name];
  g.fillStyle = color;
  for (let r = 0; r < ICON_SIZE; r++) for (let c = 0; c < ICON_SIZE; c++) if (grid[r][c] === '1') g.fillRect(x + c, y + r, 1, 1);
}

/**
 * 칩 그리기(좌상단 x,y). opts.drawText = (g, text, x, y, o) => void (text.js 의 drawText 를 넘긴다 — 순환 import 방지),
 * opts.measure, opts.pulse(0|1: 강조 — 점멸은 호출쪽이 3/s 이하로 켠다), opts.dim. 폭을 돌려준다.
 */
export function drawCurseChip(g, chip, x, y, { drawText, measure, pulse = 0, dim = false, compact = false } = {}) {
  const w = compact ? COMPACT_W : chipWidth(measure, chip);
  const prev = g.globalAlpha;
  if (dim) g.globalAlpha = prev * 0.6;
  g.fillStyle = PAL[0];
  g.fillRect(x - 1, y - 1, w + 2, CHIP_H + 2);
  g.fillStyle = PAL[chip.color];
  g.fillRect(x, y, w, CHIP_H);
  if (pulse) {
    g.fillStyle = PAL[28];
    g.fillRect(x, y, w, 1);
    g.fillRect(x, y + CHIP_H - 1, w, 1);
  }
  paintIcon(g, chip.icon, x + 3, y + 2, PAL[chip.fg]);
  if (!compact) drawText(g, chip.label, x + 3 + ICON_SIZE + 3, y + 1, { font: 'sm', color: PAL[chip.fg] });
  g.globalAlpha = prev;
  return w;
}

// ───────── 저주 메인 빌드 지원 코인(시너지 강조) ─────────
const SYNERGY_VARS = Object.freeze({ cursesOnTable: '판의 저주', curses: '전투 안 저주', cursesInHand: '손의 저주' });

function walk(list, fn) {
  for (const e of list ?? []) {
    if (!e || typeof e !== 'object') continue;
    fn(e);
    walk(e.then, fn);
    walk(e.else, fn);
    walk(e.effects, fn);
  }
}

/** 코인 뷰가 저주 수를 읽는가(스케일·조건·저주 소멸). 읽는 변수 이름 배열(중복 없음, 정해진 순서). */
export function curseReads(view) {
  if (!view || view.rarity === 'curse' || !view.faces) return [];
  const seen = new Set();
  for (const f of ['H', 'T']) {
    const face = view.faces[f];
    for (const list of [face?.instant, face?.payout]) {
      walk(list, (e) => {
        if (e.scale && SYNERGY_VARS[e.scale.by]) seen.add(e.scale.by);
        if (e.timesScale && SYNERGY_VARS[e.timesScale.by]) seen.add(e.timesScale.by);
        if (e.cond && SYNERGY_VARS[e.cond.var]) seen.add(e.cond.var);
        if (e.op === 'vanishCoin' && e.tag === 'curse') seen.add('curses');
      });
    }
  }
  return Object.keys(SYNERGY_VARS).filter((k) => seen.has(k));
}

/** 현재 값 한 줄("저주 2장 보유" 류). counts = { cursesOnTable, curses, cursesInHand }(전투 밖이면 pouch 의 curses 만). 지원 코인이 아니면 null. */
export function synergyLine(view, counts = {}) {
  const reads = curseReads(view);
  if (reads.length === 0) return null;
  const k = reads[0];
  const n = counts[k] ?? 0;
  const label = k === 'cursesOnTable' ? '판 위 저주 코인' : k === 'cursesInHand' ? '손의 저주 코인' : '저주 코인';
  return { var: k, n, text: `${label} ${n}장`, active: n > 0 };
}

/** 전투 상태 → 저주 수 3종(손·더미·판). content 로 rarity 를 읽는다. */
export function curseCounts(content, state) {
  const isCurse = (c) => content.getCoin(c.id).rarity === 'curse';
  const n = (l) => l.filter(isCurse).length;
  return { cursesInHand: n(state.hand), cursesOnTable: n(state.table), curses: n(state.hand) + n(state.drawPile) + n(state.discardPile) + n(state.table) };
}

/** 손에 든 "손에 남으면" 저주 수(정산=턴 종료 때 발동 — 상한 3 까지만 센다). d = { hand: [{id}] }. */
export function heldCurseCount(content, d) {
  let n = 0;
  for (const c of d.hand ?? []) { const def = content.getCoin(c.id); if (def.rarity === 'curse' && def.curse?.timing === 'endTurnHeld') n += 1; }
  return Math.min(n, content.constants.CURSE_AUTO_CAP ?? 3);
}
