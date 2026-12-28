// 사용형(수동) 유물 공용 렌더러(FX19). 전투 HUD(v1·v2)·런 HUD·트레이·유물 보기·상점/보상 카드·도감이 전부 여기를 부른다.
// 앞부분은 순수 계산(상태 판정·모서리 점 궤적, 단위 테스트), 뒷부분은 그리기. 상태 3종은 색+모양으로 구분한다:
//   ready = 금색 이중 테두리 + 모서리 점 4개 순환 + ▶ 배지 / used = 회색 점선 + 흐림 + `0/n` / sealed·blocked = 자물쇠·× + 흐림.
import { drawText, measureText, PAL, C } from '../text.js';

export const RING_MS = 1200; // 모서리 점이 한 바퀴 도는 시간
export const FLASH_MS = 300; // 사용 가능해지는 순간 1회 번쩍
export const WAVE_MS = 450; // 사용 링 파동·입자
const SIZE = 26;

export const isManual = (def) => !!(def && def.manual);

/**
 * 유물 한 개의 사용 상태(순수). 입력 { def, sealed, uses, tableCount, outside }.
 * outside(전투 밖: 런 HUD·카드·도감)는 항상 'ready' 모양(종류 표시). 반환 { state, left, max, reason }.
 * state: 'passive' | 'ready' | 'used' | 'sealed' | 'blocked'
 */
export function relicUseState({ def, sealed = false, uses = 0, tableCount = null, outside = false }) {
  if (!isManual(def)) return { state: 'passive', left: 0, max: 0, reason: '' };
  const max = def.manual.perCombat;
  const left = Math.max(0, max - uses);
  if (outside) return { state: 'ready', left: max, max, reason: '' };
  if (sealed) return { state: 'sealed', left, max, reason: '봉인되어 효과가 멈췄어요.' };
  if (left <= 0) return { state: 'used', left: 0, max, reason: '이번 전투엔 이미 썼어요.' };
  const needsCoin = (def.manual.effects || []).some((e) => e && e.target === 'choose');
  if (needsCoin && tableCount === 0) return { state: 'blocked', left, max, reason: '판에 코인이 있어야 해요.' };
  return { state: 'ready', left, max, reason: '' };
}

/** 툴팁에 넣을 줄들(첫 줄 = 사용형 안내). 패시브면 []. */
export function useTipLines(info) {
  if (info.state === 'passive') return [];
  if (info.state === 'ready') return [{ text: `사용형 유물 · 클릭해서 사용`, color: C.yellow_3, kw: false }];
  const head = { text: `사용형 유물 · 전투당 ${info.max}회`, color: C.yellow_3, kw: false };
  return [head, { text: info.reason, color: info.state === 'used' ? C.mauve_2 : C.magenta_3, kw: false }];
}

/** 둘레(size×size 정사각형) 위의 한 점. u∈[0,1) 은 좌상단에서 시계방향. 반환 {x,y}(칸 안 좌표). */
export function perimeterPoint(u, size = SIZE) {
  const n = size - 1;
  const d = (((u % 1) + 1) % 1) * 4 * n;
  if (d < n) return { x: Math.round(d), y: 0 };
  if (d < 2 * n) return { x: n, y: Math.round(d - n) };
  if (d < 3 * n) return { x: Math.round(n - (d - 2 * n)), y: n };
  return { x: 0, y: Math.round(n - (d - 3 * n)) };
}

/** 모서리 점 4개의 위치(시계방향). reduce 면 모서리에 정지. ms = 경과 시간. */
export function cornerDots(ms, { size = SIZE, reduce = false } = {}) {
  const p = reduce ? 0 : (ms % RING_MS) / RING_MS;
  return [0, 1, 2, 3].map((k) => perimeterPoint(k / 4 + p, size));
}

/** 테두리 색(순수). hov 면 밝게, flash(0..1, 번쩍 진행) 면 흰빛. 반환 { outer, inner, dot }. */
export function frameColors({ hov = false, flash = 0 } = {}) {
  if (flash > 0) return { outer: PAL[31], inner: PAL[28], dot: PAL[31] };
  if (hov) return { outer: PAL[28], inner: PAL[27], dot: PAL[31] };
  return { outer: PAL[27], inner: PAL[26], dot: PAL[28] };
}

/** 번쩍 진행도(0 = 없음, 0..1). start = 번쩍 시작 ms. */
export function flashProgress(now, start) {
  if (start == null) return 0;
  const d = now - start;
  return d >= 0 && d < FLASH_MS ? 1 - d / FLASH_MS : 0;
}

// ── 전이 추적(모듈 전역: 유물 id → 마지막 상태). 한동안 안 그려지면 처음 본 것으로 친다.
const track = new Map();
const STALE_MS = 1500;
export function resetRelicFx() { track.clear(); }

/** 매 프레임 호출: 상태 전이를 기록하고 { flash, useAge, shown } 를 돌려준다(순수에 가깝게 now 를 받는다). */
export function observe(key, info, now, { firstFlash = false, reduce = false } = {}) {
  let t = track.get(key);
  const fresh = !t || now - t.seen > STALE_MS;
  if (fresh) t = { state: null, uses: info.max - info.left, flashAt: null, useAt: null, seen: now };
  if (info.state === 'ready' && (fresh ? firstFlash : t.state !== 'ready' && t.state !== null)) t.flashAt = now;
  const uses = info.max - info.left;
  if (!fresh && uses > t.uses) t.useAt = now;
  t.uses = uses;
  t.state = info.state;
  t.seen = now;
  track.set(key, t);
  const useAge = t.useAt != null ? now - t.useAt : null;
  // 사용 직후 파동이 도는 동안은 아직 '사용 가능' 모양 → 그 뒤 소진 모양으로 전환
  const holding = useAge != null && useAge < WAVE_MS && !reduce && info.state === 'used';
  return { flash: reduce ? 0 : flashProgress(now, t.flashAt), useAge: useAge != null && useAge < WAVE_MS ? useAge : null, shown: holding ? 'ready' : info.state };
}

// ── 그리기
const rectRing = (g, x, y, w, h, color) => {
  g.fillStyle = color;
  g.fillRect(x, y, w, 1); g.fillRect(x, y + h - 1, w, 1); g.fillRect(x, y, 1, h); g.fillRect(x + w - 1, y, 1, h);
};
const dashedRing = (g, x, y, w, h, color) => {
  g.fillStyle = color;
  for (let i = 0; i < w; i += 4) { const l = Math.min(2, w - i); g.fillRect(x + i, y, l, 1); g.fillRect(x + i, y + h - 1, l, 1); }
  for (let i = 0; i < h; i += 4) { const l = Math.min(2, h - i); g.fillRect(x, y + i, 1, l); g.fillRect(x + w - 1, y + i, 1, l); }
};

/** ▶ 배지(7×7): 어두운 바탕 + 금색 삼각형. */
export function drawPlayBadge(g, x, y, color = PAL[27]) {
  g.fillStyle = PAL[0]; g.fillRect(x, y, 7, 7);
  g.fillStyle = color;
  g.fillRect(x + 2, y + 1, 1, 5); g.fillRect(x + 3, y + 2, 1, 3); g.fillRect(x + 4, y + 3, 1, 1);
}
/** 자물쇠(5×7, 봉인). */
export function drawLockBadge(g, x, y, color = PAL[9]) {
  g.fillStyle = PAL[0]; g.fillRect(x, y, 7, 8);
  g.fillStyle = color;
  g.fillRect(x + 2, y + 1, 3, 1); g.fillRect(x + 1, y + 2, 1, 2); g.fillRect(x + 5, y + 2, 1, 2); g.fillRect(x + 1, y + 4, 5, 3);
}
/** × 배지(상황 불가). */
export function drawXBadge(g, x, y, color = PAL[24]) {
  g.fillStyle = PAL[0]; g.fillRect(x, y, 7, 7);
  g.fillStyle = color;
  for (let i = 0; i < 5; i++) { g.fillRect(x + 1 + i, y + 1 + i, 1, 1); g.fillRect(x + 5 - i, y + 1 + i, 1, 1); }
}

/**
 * 사용형 테두리·배지·효과(아이콘은 호출자가 이미 그렸다). r = {x,y}(26×26 칸의 좌상단).
 * opts: { info(relicUseState), now(ms), hov, reduce, firstFlash, key, target:{x,y} }.
 * ob = observe() 결과를 미리 구했으면 넘긴다(아이콘 흐림을 먼저 정해야 할 때).
 */
export function drawManualFx(g, r, { info, now, hov = false, reduce = false, firstFlash = false, key = null, target = null, ob: ob0 = null }) {
  if (info.state === 'passive') return;
  const ob = ob0 || (key ? observe(key, info, now, { firstFlash, reduce }) : { flash: 0, useAge: null, shown: info.state });
  const st = ob.shown;
  const x = r.x, y = r.y;
  if (st === 'ready') {
    const col = frameColors({ hov, flash: ob.flash });
    rectRing(g, x, y, SIZE, SIZE, col.outer); // 이웃 칸과 안 겹치게 칸 안쪽에 이중 테두리
    rectRing(g, x + 1, y + 1, SIZE - 2, SIZE - 2, col.inner);
    for (const p of cornerDots(now, { reduce })) { g.fillStyle = col.dot; g.fillRect(x + Math.min(p.x, SIZE - 2), y + Math.min(p.y, SIZE - 2), 2, 2); }
    drawPlayBadge(g, x + SIZE - 9, y + SIZE - 9, col.outer);
  } else if (st === 'used') {
    dashedRing(g, x, y, SIZE, SIZE, PAL[30]);
    drawText(g, `0/${info.max}`, x + SIZE - 3, y + SIZE - 11, { font: 'sm', align: 'right', color: C.mauve_2, outline: PAL[0] });
  } else if (st === 'sealed') {
    dashedRing(g, x, y, SIZE, SIZE, PAL[8]);
    drawLockBadge(g, x + SIZE - 9, y + SIZE - 10);
  } else if (st === 'blocked') {
    rectRing(g, x, y, SIZE, SIZE, PAL[23]);
    drawXBadge(g, x + SIZE - 9, y + SIZE - 9);
  }
  if (ob.useAge != null && !reduce) drawUseWave(g, x + SIZE / 2, y + SIZE / 2, ob.useAge, target);
}

/** 사용 직후: 칸에서 퍼지는 링 파동 + 대상(판)을 향해 날아가는 입자. */
export function drawUseWave(g, cx, cy, age, target) {
  const k = age / WAVE_MS;
  const rr = 6 + Math.round(k * 18);
  g.globalAlpha = 1 - k;
  rectRing(g, Math.round(cx - rr), Math.round(cy - rr), rr * 2, rr * 2, PAL[28]);
  if (target) {
    for (let i = 0; i < 5; i++) {
      const u = Math.min(1, Math.max(0, k * 1.4 - i * 0.08));
      g.fillStyle = i % 2 ? PAL[27] : PAL[31];
      g.fillRect(Math.round(cx + (target.x - cx) * u), Math.round(cy + (target.y - cy) * u), 2, 2);
    }
  }
  g.globalAlpha = 1;
}

/** 아이콘 투명도(상태별). */
export const iconAlpha = (state) => (state === 'used' || state === 'sealed' || state === 'blocked' ? 0.4 : 1);

/** "사용형" 칩(카드 이름 옆). 반환 폭. */
export function drawUseChip(g, x, y) {
  const w = measureText('사용형', 'sm') + 6;
  g.fillStyle = PAL[0]; g.fillRect(x, y, w, 11);
  rectRing(g, x, y, w, 11, PAL[27]);
  drawText(g, '사용형', x + 3, y + 1, { font: 'sm', color: C.yellow_4 });
  return w;
}

/** 효과 줄이기 전역값(main.js 가 설정 변경 때 갱신) — 전투 밖 화면이 읽는다. */
let reduceGlobal = false;
export const setRelicFxReduce = (b) => { reduceGlobal = !!b; };
export const reduceFxNow = () => reduceGlobal;

/** 현재 시각(ms). 테스트에서 덮어쓸 수 있다. */
export const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
