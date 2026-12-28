// 툴팁 타이포 정본(FX36, 순수). 픽셀 폰트는 설계 크기(sm 10 · md 12 · lg 16)에서만 또렷하므로 연속 배율 없이 키만 고른다.
// 설정 「글자 크기」: normal(보통) = 본문 sm→md, 제목 lg · large(크게) = 본문 md→lg, 보조 sm→md. 숫자·핵심 수치(num)는 항상 제목급(lg).
import { FONTS } from '../text.js';

export const TIP_FONTS = Object.freeze({
  normal: Object.freeze({ title: 'lg', body: 'md', sub: 'sm', num: 'lg' }),
  large: Object.freeze({ title: 'lg', body: 'lg', sub: 'md', num: 'lg' }),
});
/** 폰트 키 → 툴팁 줄 높이(글자 높이 + 1~3; 비트맵 글자 위아래가 붙지 않게). */
export const TIP_LH = Object.freeze({ sm: 11, md: 13, lg: 19 });
/** 폰트 키 → 제목 줄 높이. */
export const TIP_TITLE_H = Object.freeze({ sm: 12, md: 14, lg: 19 });
/** 툴팁 폭(레벨별): 글자가 커지면 한 줄에 들어가는 글자가 줄어드니 폭을 조금 넓혀 줄바꿈 증가를 줄인다. */
export const TIP_W = Object.freeze({ normal: 196, large: 236 });
/** 키워드 패널 폭. */
export const KW_W = Object.freeze({ normal: 206, large: 244 });
/** 화면 높이(360) 중 한 툴팁이 차지해도 되는 비율 — 넘으면 한 단계 작은 모델로 접는다. */
export const MAX_H_RATIO = 0.7;

let level = 'normal';
export const normSize = (v) => (v === 'large' ? 'large' : 'normal');
export const setTipSize = (v) => { level = normSize(v); };
export const tipSize = () => level;
/** 지금 레벨의 폰트 키 { title, body, sub, num }. lv 를 주면 그 레벨. */
export const tipFonts = (lv = level) => TIP_FONTS[normSize(lv)];
export const tipW = (lv = level) => TIP_W[normSize(lv)];
export const kwW = (lv = level) => KW_W[normSize(lv)];
export const tipLh = (font) => TIP_LH[font] || FONTS[font].lh;
/** 열기 배지(🔥n)가 줄을 먹는 만큼의 위아래 여유. */
export const badgePad = (font) => (font === 'lg' ? 4 : 2);
