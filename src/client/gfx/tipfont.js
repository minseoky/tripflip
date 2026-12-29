// 툴팁 타이포 정본(FX36, 순수). 픽셀 폰트는 설계 크기(sm 10 · md 12 · lg 16)에서만 또렷하므로 연속 배율 없이 키만 고른다.
// 설정 「글자 크기」: normal(보통) = 본문 sm→md, 제목 lg, 보조 sm · large(크게) = 본문 md 유지 + 보조 sm→md + 줄간격 +1. 숫자·핵심 수치(num)는 항상 제목급(lg).
// 본문을 lg(16px)로 키우는 안은 640×360 에서 툴팁이 체력·적 예고·정산 줄을 가려(FX34 감사 다수 실패) 채택하지 않았다.
import { FONTS, fontMode, pxKey } from '../text.js';

export const TIP_FONTS = Object.freeze({
  normal: Object.freeze({ title: 'lg', body: 'md', sub: 'sm', num: 'lg' }),
  large: Object.freeze({ title: 'lg', body: 'md', sub: 'md', num: 'lg' }),
  legacy: Object.freeze({ title: 'md', body: 'sm', sub: 'sm', num: 'sm' }), // FX36 이전 크기 — 설정에는 없고 QA(?tipsize=legacy)의 before 캡처용
});
/** 레벨·폰트 키 → 툴팁 줄 높이(글자 높이 + 1~3; 비트맵 글자 위아래가 붙지 않게). 크게는 한 칸 더 띄운다. */
// 또렷 글꼴(cmd·csm·cnum)은 대응 픽셀 폰트(md·sm·lg)와 같은 줄 높이 — 줄 수·패널 높이가 모드와 무관하게 같다(UIQ5).
export const TIP_LH = Object.freeze({
  normal: Object.freeze({ sm: 11, md: 13, lg: 19, csm: 11, cmd: 13, cnum: 19 }),
  large: Object.freeze({ sm: 12, md: 14, lg: 19, csm: 12, cmd: 14, cnum: 19 }),
  legacy: Object.freeze({ sm: 10, md: 12, lg: 18, csm: 10, cmd: 12, cnum: 18 }),
});
/** 폰트 키 → 제목 줄 높이. */
export const TIP_TITLE_H = Object.freeze({ sm: 12, md: 14, lg: 19 });
/** 툴팁 폭(레벨별). 184 이하여야 상점 코인 상세(왼쪽 위)가 「코인 제거」 버튼(x 189~)을 안 덮는다 — 더 넓히면 FX34 감사 실패. */
export const TIP_W = Object.freeze({ normal: 184, large: 184, legacy: 168 });
/** 키워드 패널 폭. */
export const KW_W = Object.freeze({ normal: 200, large: 206, legacy: 190 });
/** 키워드 패널 높이 합이 화면(360)의 이 비율을 넘으면 뒤 항목부터 접는다. */
export const MAX_H_RATIO = 0.7;

let level = 'normal';
export const normSize = (v) => (v === 'large' || v === 'legacy' ? v : 'normal');
export const setTipSize = (v) => { level = normSize(v); };
export const tipSize = () => level;
/** 지금 레벨의 폰트 키 { title, body, sub, num }. lv 를 주면 그 레벨. */
// 또렷 모드(UIQ5): 본문·보조·수치만 비픽셀(cmd·csm·cnum), 제목은 그대로 픽셀. 크게 레벨의 보조(md)는 cmd.
const CLEAN_OF = { md: 'cmd', sm: 'csm', lg: 'cnum' };
const CLEAN_TIP = Object.freeze(Object.fromEntries(Object.entries(TIP_FONTS).map(([lv, f]) => [lv, Object.freeze({ title: f.title, body: CLEAN_OF[f.body], sub: CLEAN_OF[f.sub], num: CLEAN_OF[f.num] })])));
export const tipFonts = (lv = level) => (fontMode() === 'clean' ? CLEAN_TIP : TIP_FONTS)[normSize(lv)];
export const tipW = (lv = level) => TIP_W[normSize(lv)];
export const kwW = (lv = level) => KW_W[normSize(lv)];
export const tipLh = (font, lv = level) => TIP_LH[normSize(lv)][font] || FONTS[font].lh;
/** 열기 배지(🔥n)가 줄을 먹는 만큼의 위아래 여유. */
export const badgePad = (font) => (pxKey(font) === 'lg' ? 4 : 2);
