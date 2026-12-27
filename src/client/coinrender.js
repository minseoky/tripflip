// 계약 §18.5 — ART_BIBLE §5 코인 합성(13프레임 표·엠블럼 사각형·그리기 목록)과 규칙형 에셋 ID. 순수·결정론.

const F = (k, theta, side, faceRy, bandH, bandPos, emblem) => Object.freeze({ k, theta, side, faceRy, bandH, bandPos, emblem });

export const COIN_FRAMES = Object.freeze([
  F(0, 0, 'H', 15, 0, null, 'full'),
  F(1, 30, 'H', 13, 2, 'top', 'squash'),
  F(2, 60, 'H', 8, 3, 'top', 'dot'),
  F(3, 90, 'edge', 0, 4, 'full', null),
  F(4, 120, 'T', 8, 3, 'top', 'dot'),
  F(5, 150, 'T', 13, 2, 'top', 'squash'),
  F(6, 180, 'T', 15, 0, null, 'full'),
  F(7, 210, 'T', 13, 2, 'bottom', 'squash'),
  F(8, 240, 'T', 8, 3, 'bottom', 'dot'),
  F(9, 270, 'edge', 0, 4, 'full', null),
  F(10, 300, 'H', 8, 3, 'bottom', 'dot'),
  F(11, 330, 'H', 13, 2, 'bottom', 'squash'),
  F(12, null, 'stand', 0, 0, 'sides', null),
]);

const EMBLEM_RECT = {
  full: { x: 8, y: 8, w: 16, h: 16 },
  squash: { x: 8, y: 9, w: 16, h: 14 },
  dot: { x: 15, y: 15, w: 2, h: 2 },
};

/**
 * 호버·선택·미리보기 회전: 앞면 → (30°·60° → 120°·150°) → 뒷면 → (210°·240° → 300°·330°) → 앞면.
 * 옆면 3·9 와 세움 12 는 건너뛰어(60°→120° 로 넘어감) 납작한 막대/타원이 보이지 않고, 앞·뒤는 길게 멈춰 읽힌다.
 * (FX3 가 이걸 ±60° 흔들기로 바꿔 뒷면이 영영 안 보였다 — FX15)
 */
const SPIN = Object.freeze([...Array(8).fill(0), 1, 2, 4, 5, ...Array(8).fill(6), 7, 8, 10, 11]);
export const idleSpinFrame = (t, unit = 4) => SPIN[Math.floor(Math.max(0, t) / unit) % SPIN.length];
/** 효과 줄이기: 회전 대신 앞/뒤를 1.2초(72틱)마다 크로스페이드. 반환 { frame: 앞면 0, xfade: 뒷면 겹침 알파 0..1 }. */
export function idleFadeSpin(t, period = 72, ramp = 12) {
  const c = Math.floor(Math.max(0, t) / period);
  const r = Math.max(0, t) % period;
  const k = c === 0 ? 1 : Math.min(1, r / ramp);
  return { frame: 0, xfade: c % 2 === 0 ? 1 - k : k };
}
/** 화면 공용 코인 카드 회전 옵션 { frame, xfade }. reduceFx 면 크로스페이드, 아니면 회전. */
export const spinOpts = (t, reduceFx, unit = 4) => (reduceFx ? idleFadeSpin(t) : { frame: idleSpinFrame(t, unit), xfade: 0 });

export const frameSide = (k) => COIN_FRAMES[k].side;

export function emblemRect(k) {
  const e = COIN_FRAMES[k].emblem;
  return e ? { ...EMBLEM_RECT[e] } : null;
}

export const emblemAssetId = (coinId, face) => `coin_${coinId.toLowerCase()}_${face.toLowerCase()}`;

export function bodyAsset(k, { edgeFx = false, phase = 0 } = {}) {
  if (edgeFx) return { asset: 'coin_body_edge', frame: k + 13 * (((phase % 6) + 6) % 6) };
  return { asset: 'coin_body', frame: k };
}

export function shadowSize(h) {
  const m = Math.min(h, 72);
  return { w: Math.round(28 - (12 * m) / 72), h: Math.round(6 - (3 * m) / 72) };
}

export function coinDrawList(view, { x, y, frame = 0, scale = 1, selected = false, disabled = false, spinning = false, rainbowPhase = 0 }) {
  const ops = [];
  const by = y - (selected ? 2 : 0);
  const body = bodyAsset(frame, { edgeFx: !!view.edgeFx, phase: rainbowPhase });
  ops.push({ kind: 'sprite', asset: body.asset, frame: body.frame, x, y: by, w: 32 * scale, h: 32 * scale, recolor: disabled ? 'mauve' : null });

  const side = frameSide(frame);
  const r = emblemRect(frame);
  if ((side === 'H' || side === 'T') && r) {
    const ex = x + r.x * scale;
    const ey = by + r.y * scale;
    const ew = r.w * scale;
    const eh = r.h * scale;
    if (COIN_FRAMES[frame].emblem === 'dot') ops.push({ kind: 'dot', x: ex, y: ey, w: ew, h: eh });
    else ops.push({ kind: 'sprite', asset: emblemAssetId(view.faces[side].from, side), x: ex, y: ey, w: ew, h: eh });
    if (view.faces[side].up) ops.push({ kind: 'emblemRing', face: side });
  }
  if (selected) ops.push({ kind: 'ring', color: 'yellow_3' });
  if (!spinning && view.up) {
    if (view.up.H) ops.push({ kind: 'sprite', asset: 'ui_coin_plus', x: x - 3, y: y - 3 });
    if (view.up.T) ops.push({ kind: 'sprite', asset: 'ui_coin_plus', x: x + 28, y: y - 3 });
  }
  return ops;
}

const strip = (id, re) => id.replace(re, '').toLowerCase();
const INTENT_IDS = new Set(['attack', 'defend', 'buff', 'debuff', 'summon', 'unknown', 'vibe', 'stun']);
const NODE_IDS = { combat: 'battle', battle: 'battle', elite: 'elite', event: 'event', shop: 'shop', rest: 'rest', boss: 'boss' };

export function assetIdFor(kind, id) {
  switch (kind) {
    case 'coin': return `coin_${id.toLowerCase()}`;
    case 'species': return `species_${strip(id, /^SP_/)}`;
    case 'portrait': return `portrait_${strip(id, /^SP_/)}`;
    case 'enemy': return `alien_${strip(id, /^(EN|EL)_/)}`;
    case 'boss': return `boss_${strip(id, /^BOSS_/)}`;
    case 'relic': return `relic_${strip(id, /^REL_/)}`;
    case 'item': return `consum_${strip(id, /^ITM_/)}`;
    case 'event': return `event_${strip(id, /^EV_/)}`;
    case 'status': return `icon_status_${id}`;
    case 'intent': return `icon_intent_${INTENT_IDS.has(id) ? id : 'unknown'}`;
    case 'node': return `icon_node_${NODE_IDS[id] ?? id}`;
    case 'face': return `icon_face_${id.toLowerCase()}`;
    default: {
      const e = new Error(`unknown asset kind: ${kind}`);
      e.code = 'BAD_ARG';
      throw e;
    }
  }
}
