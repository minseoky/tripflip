// FX72: 상점 코인 칸 이름 배치 모델(순수). 칸 폭 48·간격 70 → 이름은 칸 중심 ±32(폭 64) 안에서 최대 2줄, 줄임표 없음.
// 3줄이 필요한 이름은 만들지 않는다(테스트가 전수 검사) — 2줄까지는 낱말 단위로만 줄바꿈(wrapText).
import { wrapText } from '../text.js';

export const SHOP_NAME_W = 64;
export const SHOP_SLOT = Object.freeze({ w: 48, h: 100 });
const NAME_Y = [66, 75]; // 칸 위쪽 기준(카드 64px 아래). 1줄이면 첫 줄만(이전 배치 그대로)
const NAME_H = 8; // 글자 먹 높이(줄 간격 9)
export const SHOP_PRICE_DY = 87;
const PRICE_Y = SHOP_PRICE_DY;      // 이름이 1줄이든 2줄이든 같은 높이
const PRICE_H = 10;

// VER2: 「서비스」 머리글(y 210, 글자 먹 높이 ~9) 아래 끝이 서비스 버튼 위 테두리에 붙던 것을 띄움 — 버튼 y 218→221(아래 끝 252 유지)
export const SHOP_SVC = Object.freeze({ panelY: 208, panelH: 50, headerY: 210, headerH: 9, btnY: 221, btnH: 31 });

export const shopNameY =(i) => NAME_Y[i];
export const shopNameLines = (name) => wrapText(name, SHOP_NAME_W, 'sm');

/** x,y = 칸 좌상단, lines = 줄별 폭, priceW = 가격 줄 전체 폭(금화 아이콘 포함). */
export function shopCoinLayout({ x, y, lines, priceW = 0 }) {
  const cx = x + (SHOP_SLOT.w >> 1);
  return {
    names: lines.map((w, i) => ({ x: cx - (w >> 1), y: y + NAME_Y[i], w, h: NAME_H })),
    price: { x: cx - (priceW >> 1), y: y + PRICE_Y, w: priceW, h: PRICE_H },
    nameY: (i) => y + NAME_Y[i],
    priceY: y + PRICE_Y,
  };
}
