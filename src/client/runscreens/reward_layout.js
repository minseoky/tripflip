// 보상 화면 레이아웃(순수): 왼쪽 코인 영역과 오른쪽 패널(골드·유물·소모품·버튼)의 좌표를 한곳에서 정한다.
// 코인 설명 텍스트는 자기 열 안에서 줄바꿈하고, 카드 아래 영역(bottom)을 넘으면 줄 수를 줄여 …으로 끝낸다(전체는 툴팁).
// 회귀 테스트: test/client/reward_layout.test.js — 설명 상자와 오른쪽 패널이 절대 교차하지 않는다.
import { wrapText, measureText } from '../text.js';
import { breakFaceText } from '../gfx/facetone.js';
import { keywordLines } from '../keywords/layout.js';
import { kwIndex, kwEpoch } from '../keywords/index.js';

// FX45: 카드 아래 요약 줄도 코인 이름은 「」·보라 밑줄(키워드는 툴팁 상세에서만)
const coinOnlySpans = (t) => { const c = kwIndex().coinRefs; return c ? c.spans(t) : []; };
coinOnlySpans.epoch = kwEpoch;

export const CARD_W = 48;
export const CARD_H = 64;
export const COIN_AREA = Object.freeze({ x: 12, y: 112, w: 416, h: 220 });
export const RIGHT_X = 440;
export const RIGHT_W = 192;
const LINE_H = 10;
const FACE_GAP = 3;

/** 코인 카드 열(layout 'cols'): n 장을 rect 안에 가운데 정렬. */
export function coinColumns(rect, n) {
  if (!n) return [];
  const scale = n <= 4 ? 2 : 1;
  const cw = Math.min(136, Math.floor(rect.w / n));
  const x0 = rect.x + ((rect.w - cw * n) >> 1);
  const h = (scale === 2 ? 128 : 64) + 10 + 80;
  return Array.from({ length: n }, (_, i) => ({ x: x0 + i * cw, y: rect.y, w: cw, h, scale, cardX: x0 + i * cw + ((cw - CARD_W * scale) >> 1), cardY: rect.y }));
}

/** 줄을 maxW 안에 맞추고 끝에 …을 붙인다. */
function ellipsize(line, maxW) {
  let s = line.replace(/[\s…]+$/, '');
  while (s && measureText(`${s}…`, 'sm') > maxW) s = s.slice(0, -1);
  return `${s}…`;
}

/** 열 하나의 설명 줄 배치. view.faces[H|T|E].text 를 면별로 줄바꿈, 합계 높이가 bottom 을 넘지 않게 줄 수를 줄인다. */
export function coinDescLayout(view, col, { bottom, faces = ['H', 'T', 'E'], extraTop = 0 } = {}) {
  const nameLine = col.scale === 1 ? 12 : 0;
  const top = col.cardY + CARD_H * col.scale + 6 + nameLine + 14 + extraTop; // 이름(작은 카드)·희귀도 줄 아래(+ D4 태그 칩 줄)
  const textX = col.x + 6;
  const innerW = col.w - 10;
  const wrapW = innerW - 15;
  const rows = [];
  for (const f of faces) {
    const fv = view.faces && view.faces[f];
    if (!fv) continue;
    const text = breakFaceText(fv.text || '효과 없음');
    const kl = coinOnlySpans(text).length ? keywordLines(text, wrapW, 'sm', coinOnlySpans) : null;
    rows.push({ face: f, all: kl ? kl.lines : wrapText(text, wrapW, 'sm'), allSegs: kl ? kl.segs : null, up: !!fv.up });
  }
  const avail = Math.max(0, bottom - top);
  const used = () => rows.reduce((s, r) => s + Math.max(12, (r.n ?? r.all.length) * LINE_H) + FACE_GAP, 0);
  for (const r of rows) r.n = r.all.length;
  while (used() > avail) {
    let big = null;
    for (const r of rows) if (r.n > 1 && (!big || r.n > big.n)) big = r;
    if (!big) break;
    big.n -= 1;
  }
  let y = top;
  let truncated = false;
  for (const r of rows) {
    r.lines = r.all.slice(0, r.n);
    r.segs = r.allSegs ? r.allSegs.slice(0, r.n) : r.lines.map((l) => [[l, false]]);
    if (r.n < r.all.length) { r.lines[r.n - 1] = ellipsize(r.lines[r.n - 1], wrapW); r.segs[r.n - 1] = [[r.lines[r.n - 1], false]]; truncated = true; }
    r.y = y;
    y += Math.max(12, r.n * LINE_H) + FACE_GAP;
    r.x = textX;
    r.textX = textX + 15;
    r.w = innerW;
  }
  return { rows, truncated, box: { x: textX, y: top, w: innerW, h: Math.max(0, y - top - FACE_GAP) }, top };
}

/** 오른쪽 패널 좌표. mode: 유물 'none'|'auto'|'pick'. 반환 사각형들은 서로·코인 영역과 겹치지 않는다. */
export function rewardRight({ relicMode = 'none', relicN = 0, hasItem = false, hasGold = true, relicH = 76, itemNote = false } = {}) {
  const NOTE_H = hasItem && itemNote ? 12 : 0; // FX62: 소모품 카드 밖 안내줄 자리(카드 바로 아래 한 줄)
  const LIMIT = 318 - NOTE_H; // 버튼 줄(324) 위 여백
  const out = { gold: hasGold ? { x: RIGHT_X, y: 38, w: RIGHT_W, h: 44 } : null, relic: null, item: null, rowH: 64 };
  let y = 92;
  // FX37: 유물을 받지 않을 수 있다 — 자동 유물은 카드 아래 [받지 않기](카드를 누르면 받음), 선택형은 목록 아래 [받지 않기] 한 줄을 남긴다
  const BTN_H = 26;
  if (relicMode === 'auto') {
    // FX38: 카드 높이는 설명 길이를 잰 값(relic_fit.panelHeightFor). 아이템 행 최소 36px 과 버튼 줄이 318 안에 들도록 상한을 둔다.
    const H = Math.max(76, Math.min(relicH, LIMIT - y - 4 - BTN_H - 4 - (hasItem ? 40 : 0)));
    out.relic = { x: RIGHT_X, y, w: RIGHT_W, h: H };
    // FX40: 카드 자체가 받기 버튼 — 아래 줄에는 작은 [받지 않기]만 오른쪽에 둔다(왼쪽은 안내 문구 자리)
    out.relicSkip = { x: RIGHT_X + RIGHT_W - 78, y: y + H + 4, w: 78, h: BTN_H };
    y += H + 4 + BTN_H + 4;
    if (hasItem) out.rowH = Math.max(36, Math.min(64, LIMIT - y));
  } else if (relicMode === 'pick' && relicN) {
    y = 88; // 골드 칸 바로 아래로 4px 당겨 [받지 않기] 줄 자리를 만든다
    const rows = relicN + (hasItem ? 1 : 0);
    out.rowH = Math.max(rows >= 5 ? 36 : rows === 4 ? 44 : 52, Math.min(64, Math.floor((LIMIT - (BTN_H + 2) - y - 6 * (rows - 1)) / rows)));
    out.relic = { x: RIGHT_X, y, w: RIGHT_W, h: relicN * (out.rowH + 6) - 6 };
    y += relicN * (out.rowH + 6);
    out.relicSkip = { x: RIGHT_X + RIGHT_W - 78, y: y - 4, w: 78, h: BTN_H }; // FX40: 작은 보조 버튼 — 카드를 눌러 받는다
    y += BTN_H;
  }
  if (hasItem) out.item = { x: RIGHT_X, y, w: RIGHT_W, h: out.rowH };
  if (NOTE_H) out.itemNote = { x: RIGHT_X, y: y + out.rowH + 2, w: RIGHT_W, h: 10 };
  out.skip = { x: RIGHT_X, y: 324, w: 100, h: 28 };
  out.go = { x: 546, y: 324, w: 86, h: 28 };
  return out;
}

/** 오른쪽 영역 사각형 전부(테스트·z-순서 점검용). */
export const rightRects = (r) => [r.gold, r.relic, r.relicSkip, r.item, r.itemNote, r.skip, r.go].filter(Boolean);

export const rectsOverlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
