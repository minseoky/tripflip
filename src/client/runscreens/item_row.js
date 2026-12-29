// FX62: 소모품 카드(보상·칸 교체 선택)의 "측정 후 배치" — 태그 칩·이름·설명의 상대 좌표를 순수 계산한다(그리기와 테스트가 공유).
// 태그는 카드 오른쪽 위의 짧은 칩이고, 이름은 칩 왼쪽 폭 안에서만 줄바꿈(최대 2줄), 설명은 이름 아래에서 시작한다.
import { measureText, wrapText } from '../text.js';
import { layoutKeywordText } from '../keywords/draw.js';

/** 태그 문구(한 곳). 자세한 뜻은 카드 밖 안내줄(ITEM_FULL_NOTE)이 말한다. */
export const ITEM_TAGS = Object.freeze({
  plain: '소모품',
  replace: '교체',
  slot: (n) => `${n}번 칸 교체`,
});
export const ITEM_FULL_NOTE = '칸이 가득해요. 한 칸을 바꿔요.';

const LH = 10;
const CHIP_H = 11;

export function itemRowLayout(item, w, h, { tag = '' } = {}) {
  const compact = h < 52;
  const tx = compact ? 40 : 68;
  const tw = w - (compact ? 48 : 76);
  const tagW = tag ? measureText(tag, 'sm') + 6 : 0;
  const tagBox = tag ? { x: w - 6 - tagW, y: 4, w: tagW, h: CHIP_H } : null;
  const nameW = tagBox ? tagBox.x - 4 - tx : tw;
  const lines = wrapText(item.name, nameW, 'md').slice(0, 2);
  const nameH = lines.length * 12;
  const name = { x: tx, y: 6, w: Math.min(nameW, Math.max(...lines.map((l) => measureText(l, 'md')), 0)), h: nameH, lines };
  const y = Math.max(6 + nameH + (compact ? 2 : 3), tagBox ? tagBox.y + CHIP_H + 1 : 0);
  const kl = layoutKeywordText(item.text, tw, 'sm');
  const room = Math.max(0, Math.floor((h - 3 - y) / LH));
  const n = Math.min(kl.lines.length, room);
  return { compact, tx, tw, tag: tagBox, name, body: { x: tx, y, w: tw, h: n * LH, n, kl }, truncated: n < kl.lines.length };
}
