// FX66: 도감 상세 패널 공용 구조 — 코인 그림 자리(고정) + 검은 설명 상자(고정 높이, 안에서 세로 스크롤).
// 순수 모델(레이아웃·스크롤·스크롤바)만 둔다. 그리기는 scenes/codex.js. 브라우저 페이지 스크롤이 아니라 캔버스 안 UI 스크롤이다.

export const COIN_SIZE = 32; // 도감 코인 그림 한 변 — 발견/미발견(???)·등급·강화·합성 모두 같다(드로잉 1배)
export const BOX_PAD = 5; // 상자 안쪽 여백(툴팁 모델 자체의 8px 위에 더해져 좌우 13px, 항상 같다)
export const BAR_W = 2; // 스크롤바 두께
export const BAR_MIN = 10; // 스크롤바 썸 최소 길이
export const HINT_H = 8; // 위/아래 그라데이션 힌트 높이
// VER2: 이름 검색 상자 — 탭 줄(코인~업적 7탭)의 오른쪽 끝이 논리 x≈375 라서 예전 x=366 상자는 「업적」 탭 밑에 깔려 첫 글자가 가려졌다.
export const TAB_RIGHT_EDGE = 376;
export const SEARCH_BOX = Object.freeze({ x: 380, y: 38, w: 136, h: 22 });
const TOP = 10; // 패널 위 ~ 코인 그림
const GAP = 6; // 코인 그림 ~ 상자
const BOTTOM = 8; // 상자 ~ 패널 아래

/**
 * 상세 패널(det = {x,y,w,h}) 안의 고정 자리. innerW = 설명 모델 폭(tipW()).
 * 어떤 코인이든 같은 값을 돌려준다(인자에 코인이 없다).
 */
export function detailLayout(det, innerW) {
  const coin = { x: det.x + ((det.w - COIN_SIZE) >> 1), y: det.y + TOP, w: COIN_SIZE, h: COIN_SIZE };
  const bw = innerW + BOX_PAD * 2;
  const by = coin.y + COIN_SIZE + GAP;
  const box = { x: det.x + ((det.w - bw) >> 1), y: by, w: bw, h: det.y + det.h - BOTTOM - by };
  const clip = { x: box.x + 2, y: box.y + 2, w: box.w - 4, h: box.h - 4 }; // 프레임 안쪽
  const content = { x: box.x + BOX_PAD, w: innerW }; // 내용(툴팁 모델) 왼쪽 끝·폭
  const bar = { x: box.x + box.w - 4, y: clip.y + 1, w: BAR_W, h: clip.h - 2 }; // 스크롤바 트랙
  return { coin, box, clip, content, bar };
}

/** 스크롤바 썸 사각형(트랙 안). 넘치지 않으면 null. */
export function thumbRect(bar, viewH, contentH, pos) {
  if (contentH <= viewH) return null;
  const h = Math.max(BAR_MIN, Math.round((bar.h * viewH) / contentH));
  const range = bar.h - h;
  const max = contentH - viewH;
  return { x: bar.x, y: bar.y + (max ? Math.round((range * pos) / max) : 0), w: bar.w, h };
}

/** 위/아래에 더 있음을 알리는 힌트 표시 여부. */
export const hintFlags = (viewH, contentH, pos) => ({ up: pos > 0, down: contentH > viewH && pos < contentH - viewH });

const KEY_STEP = { ArrowUp: -13, ArrowDown: 13 };

/** 세로 스크롤 모델(순수). 내용이 뷰보다 클 때만 움직인다. */
export function createScroll({ wheelStep = 26, friction = 0.8 } = {}) {
  let viewH = 0;
  let contentH = 0;
  let pos = 0;
  let vel = 0; // 놓은 뒤 관성(px/틱)
  let dragging = false;
  const max = () => Math.max(0, contentH - viewH);
  const clamp = (v) => Math.max(0, Math.min(max(), v));
  const s = {
    get pos() { return pos; },
    get max() { return max(); },
    get viewH() { return viewH; },
    get contentH() { return contentH; },
    canScroll: () => contentH > viewH,
    setView(h) { viewH = h; pos = clamp(pos); },
    setContent(h) { contentH = h; pos = clamp(pos); },
    reset() { pos = 0; vel = 0; dragging = false; },
    by(d) { pos = clamp(pos + d); return pos; },
    wheel(dy) { return s.by(Math.sign(dy) * wheelStep); },
    dragStart() { dragging = true; vel = 0; },
    dragMove(dy) { if (!dragging) return pos; vel = -dy; return s.by(-dy); }, // 손가락을 위로 끌면(dy<0) 내용이 위로 = pos 증가
    dragEnd() { dragging = false; if (Math.abs(vel) < 1) vel = 0; },
    /** 키보드: 처리했으면 true. */
    key(k) {
      if (!s.canScroll()) return false;
      if (KEY_STEP[k] !== undefined) { s.by(KEY_STEP[k]); return true; }
      if (k === 'PageDown') { s.by(Math.max(13, viewH - 13)); return true; }
      if (k === 'PageUp') { s.by(-Math.max(13, viewH - 13)); return true; }
      if (k === 'Home') { pos = 0; return true; }
      if (k === 'End') { pos = max(); return true; }
      return false;
    },
    /** 틱마다 호출 — 관성(약하게). */
    tick() {
      if (dragging || !vel) return;
      s.by(vel);
      vel *= friction;
      if (Math.abs(vel) < 0.5 || pos <= 0 || pos >= max()) vel = 0;
    },
  };
  return s;
}
