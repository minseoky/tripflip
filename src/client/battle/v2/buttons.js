// 두 버튼 `[던지기]`(선택한 코인) `[정산]`(REDESIGN §8). 둘 다 상시 보인다. 턴 종료 버튼은 없다 — 정산 = 턴 종료(판이 비어도 가능).
// 첫 토스 뒤 정산 버튼은 1Hz 로 맥동한다(효과 줄이기에서는 정지). 버튼 시각 크기는 80×28, 터치 영역은 세로 40 이상.
import { drawText, PAL, C } from '../../text.js';
import { drawNeutralButton } from '../hud.js';

export const THROW_BTN = Object.freeze({ x: 552, y: 272, w: 80, h: 28 });
export const CASHOUT_BTN = Object.freeze({ x: 552, y: 304, w: 80, h: 28 });
export const THROW_HIT = Object.freeze({ x: 548, y: 262, w: 88, h: 40 });
export const CASHOUT_HIT = Object.freeze({ x: 548, y: 302, w: 88, h: 40 });

/** 정산 버튼 맥동 세기 0..1 — 1Hz(60틱 주기). 첫 토스 전이거나 reduceFx 면 null(그리지 않음 → 정지). */
export function cashoutPulse(t, { tossed, reduceFx }) {
  if (!tossed || reduceFx) return null;
  return 0.5 + 0.5 * Math.sin((t / 60) * Math.PI * 2);
}

/** 던지기 버튼 상태 문구: { label, sub, enabled }. */
export function throwState({ sel, canThrow, locked, pending }) {
  if (pending) return { label: '던지기', sub: '', enabled: false };
  if (!sel) return { label: '던지기', sub: '코인을 골라요', enabled: false };
  return { label: '던지기', sub: '', enabled: canThrow && !locked };
}

/**
 * v = { t, reduceFx, hover, pressKind, locked, pendingUi, selInst, canThrow, tossedThisTurn }.
 * hot 에 { kind:'throw' } · { kind:'cashout' } 을 쌓는다.
 */
export function drawButtons(g, v, hot) {
  const ts = throwState({ sel: v.selInst, canThrow: v.canThrow, locked: v.locked, pending: v.pendingUi });
  const hovT = v.hover && v.hover.kind === 'throw';
  const pressT = v.pressKind === 'throw' && hovT;
  const rt = THROW_BTN;
  drawNeutralButton(g, rt, { state: !ts.enabled ? 'disabled' : pressT ? 'pressed' : hovT ? 'hover' : 'normal' });
  drawText(g, ts.label, rt.x + (rt.w >> 1), rt.y + (ts.sub ? 4 : 8) + (pressT ? 1 : 0), { font: 'md', align: 'center', color: ts.enabled ? C.white : C.mauve_1 });
  if (ts.sub) drawText(g, ts.sub, rt.x + (rt.w >> 1), rt.y + 17, { font: 'sm', align: 'center', color: C.mauve_2 });
  hot.push({ ...THROW_HIT, kind: 'throw', rect: rt });

  const dis = v.locked || v.pendingUi;
  const rc = CASHOUT_BTN;
  const hovC = v.hover && v.hover.kind === 'cashout';
  const pressC = v.pressKind === 'cashout' && hovC;
  const pulse = dis ? null : cashoutPulse(v.t, { tossed: v.tossedThisTurn, reduceFx: v.reduceFx });
  // UIQ1: 활성 = yellow_3 외곽 1px + 흰 라벨(첫 토스 뒤에는 1Hz 맥동, 효과 줄이기에서는 정지한 채 켜 둔다), 비활성 = 알파 0.4
  drawNeutralButton(g, rc, { state: dis ? 'disabled' : pressC ? 'pressed' : hovC ? 'hover' : 'normal', accent: dis ? null : PAL[27], accentAlpha: !v.tossedThisTurn ? 0.55 : pulse === null ? 0.9 : 0.35 + 0.6 * pulse });
  const held = !dis && v.heldCurses > 0; // D3: 손에 남은 저주(손에 남으면)가 정산(=턴 종료) 때 발동한다는 경고 한 줄
  drawText(g, '정산', rc.x + (rc.w >> 1), rc.y + (held ? 3 : 8) + (pressC ? 1 : 0), { font: 'md', align: 'center', color: dis ? C.mauve_1 : C.white });
  if (held) drawText(g, `저주 ${v.heldCurses}장 발동`, rc.x + (rc.w >> 1), rc.y + 17 + (pressC ? 1 : 0), { font: 'sm', align: 'center', color: C.orange_4 });
  hot.push({ ...CASHOUT_HIT, kind: 'cashout', rect: rc });
}
