// 유물 등급(FX23): common / uncommon / rare / curse. 값이 없거나 모르는 값이면 common 취급(폴백).
// 칸 테두리 톤(회색/청록/보라빛 은색 3점 모서리/금 간 보라)·등급 칩·툴팁 제목·카드 오라가 전부 여기서 나온다.
// 사용형(manual) 유물의 금색 이중 테두리(gfx/relicfx.js)와 겹치지 않는다: 사용형이면 등급 테두리를 한 칸 안쪽(오프셋 2)으로 그린다.
import { drawText, measureText, PAL, C } from '../text.js';
import { drawAura, auraTier, seedOf, ringCount } from './aura.js';
import { drawUseChip } from './relicfx.js';

export const RELIC_RARITIES = Object.freeze(['common', 'uncommon', 'rare', 'curse']);
export const RELIC_RARITY_LABEL = Object.freeze({ common: '일반', uncommon: '고급', rare: '희귀', curse: '저주' });
/** 등급 → 팔레트 인덱스(테두리·칩·이름 강조색). 코인(RARITY_COLOR)과 같은 계열: 회색/청록/보라빛 은색/보라. */
export const RELIC_RARITY_COLOR = Object.freeze({ common: 30, uncommon: 13, rare: 21, curse: 19 });
/** 칩 글자색(어두운 칩 바탕 위). */
const CHIP_TEXT = Object.freeze({ common: C.mauve_2, uncommon: C.cyan_3, rare: C.violet_4, curse: C.violet_3 });

export const relicRarity = (def) => (def && RELIC_RARITIES.includes(def.rarity) ? def.rarity : 'common');
export const relicRarityLabel = (def) => RELIC_RARITY_LABEL[relicRarity(def)];
export const relicRarityColor = (def) => RELIC_RARITY_COLOR[relicRarity(def)];
export const relicRingCount = (def) => ringCount(relicRarity(def));

/** 툴팁 제목 `등급 · 이름`. */
export const relicTitle = (def) => `${relicRarityLabel(def)} · ${def.name}`;

/** 칸(26×26)의 등급 테두리 도형(순수, 테스트용): 선분 [x,y,w,h] 목록 + 장식 점. 반환 { color, rects, dots, cracks }. */
export function relicFrameShape(rarity, { size = 26, manual = false } = {}) {
  const r = RELIC_RARITIES.includes(rarity) ? rarity : 'common';
  const o = manual ? 2 : 0;
  const s = size - o * 2;
  const rects = [];
  const dots = [];
  const cracks = [];
  const edge = (x, y, w, h) => rects.push([o + x, o + y, w, h]);
  if (r === 'curse') {
    // 금 간 테두리: 변마다 중간이 끊기고(끊어진 위치가 변마다 다르다) 모서리에 균열 대각선
    edge(0, 0, 8, 1); edge(11, 0, s - 11, 1); // 위: 8~10 끊김
    edge(0, s - 1, s - 9, 1); edge(s - 6, s - 1, 6, 1); // 아래: 끊김
    edge(0, 0, 1, 5); edge(0, 8, 1, s - 8); // 왼: 5~7 끊김
    edge(s - 1, 0, 1, s - 12); edge(s - 1, s - 9, 1, 9); // 오른: 끊김
    cracks.push([o + 8, o + 1], [o + 9, o + 2], [o + 10, o + 1], [o + 1, o + 5], [o + 2, o + 6], [o + 1, o + 7]);
  } else {
    edge(0, 0, s, 1); edge(0, s - 1, s, 1); edge(0, 0, 1, s); edge(s - 1, 0, 1, s);
    if (r === 'rare') dots.push([o, o], [o + s - 2, o], [o, o + s - 2]); // 3점 모서리 장식(2×2): 좌상·우상·좌하
  }
  return { rarity: r, color: RELIC_RARITY_COLOR[r], rects, dots, cracks };
}

/**
 * 유물 칸 등급 테두리(아이콘 위, 26×26 칸의 좌상단 x,y). common 도 은은한 회색 테두리를 그린다.
 * manual(사용형)이면 금색 이중 테두리 안쪽에 그린다. hov 면 한 단계 밝게. alpha 로 흐림.
 */
export function drawRelicFrame(g, x, y, rarity, { manual = false, hov = false, alpha = 1 } = {}) {
  const sh = relicFrameShape(rarity, { manual });
  const prev = g.globalAlpha;
  g.globalAlpha = prev * alpha * (sh.rarity === 'common' ? 0.55 : 0.95);
  g.fillStyle = PAL[hov && sh.rarity !== 'common' ? { uncommon: 14, rare: 31, curse: 20 }[sh.rarity] : sh.color];
  for (const [rx, ry, w, h] of sh.rects) g.fillRect(x + rx, y + ry, w, h);
  if (sh.dots.length) { g.fillStyle = PAL[31]; for (const [dx, dy] of sh.dots) g.fillRect(x + dx, y + dy, 2, 2); }
  if (sh.cracks.length) { g.fillStyle = PAL[20]; for (const [cx, cy] of sh.cracks) g.fillRect(x + cx, y + cy, 1, 1); }
  g.globalAlpha = prev;
}

/** 등급 칩(이름 옆, 11px 높이). 반환 폭. */
export function drawRarityChip(g, x, y, rarity) {
  const r = RELIC_RARITIES.includes(rarity) ? rarity : 'common';
  const label = RELIC_RARITY_LABEL[r];
  const w = measureText(label, 'sm') + 6;
  g.fillStyle = PAL[0]; g.fillRect(x, y, w, 11);
  g.fillStyle = PAL[RELIC_RARITY_COLOR[r]];
  g.fillRect(x, y, w, 1); g.fillRect(x, y + 10, w, 1); g.fillRect(x, y, 1, 11); g.fillRect(x + w - 1, y, 1, 11);
  if (r === 'curse') { g.fillStyle = PAL[0]; g.fillRect(x + 3, y, 3, 1); g.fillRect(x + w - 6, y + 10, 3, 1); } // 금 간 칩 테두리
  drawText(g, label, x + 3, y + 1, { font: 'sm', color: CHIP_TEXT[r] });
  return w;
}
/** 칩 폭(그리지 않고). */
export const rarityChipWidth = (rarity) => measureText(RELIC_RARITY_LABEL[RELIC_RARITIES.includes(rarity) ? rarity : 'common'], 'sm') + 6;

/** 이름 옆 칩들: 등급 칩 → (사용형이면) 사용형 칩. 반환 전체 폭. */
export function drawRelicChips(g, x, y, def) {
  const w = drawRarityChip(g, x, y, relicRarity(def));
  if (def && def.manual) return w + 3 + drawUseChip(g, x + w + 3, y);
  return w;
}
export const relicChipsWidth = (def) => rarityChipWidth(relicRarity(def)) + (def && def.manual ? 3 + measureText('사용형', 'sm') + 6 : 0);

/**
 * 카드·상세용 아이콘 오라(코인 오라와 같은 렌더러·같은 링 수). (cx,cy) = 아이콘 중심, size = 아이콘 한 변.
 * common 은 오라 없음. opts: { hover, reduceFx, seed, t, clip, alpha }. 아이콘보다 먼저 그린다.
 */
export function drawRelicAura(g, def, cx, cy, size, opts = {}) {
  const rarity = relicRarity(def);
  if (!auraTier(rarity)) return null;
  return drawAura(g, { k: 'r', w: size + 1, h: size + 1, rad: 2 }, cx, cy, { rarity, compact: true, particles: opts.particles !== false, seed: seedOf((def && def.id) || ''), scale: size >= 40 ? 2 : 1, ...opts });
}
