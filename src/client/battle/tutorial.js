// 첫 전투 인터랙티브 튜토리얼(말풍선 6단계): 던지기 → 앞/뒷면 → 정산 → 트립 게이지 → 콜 → 턴 종료.
// 순수 부분(STEPS·advanceStep·shouldStart·bubbleLayout)은 DOM 없이 테스트된다. 그리기·입력은 createTutorial.
import { drawPanel } from '../gfx/sprites.js';
import { drawText, wrapText, PAL, C } from '../text.js';
import { CASHOUT, CALL, GAUGE, TABLE_PANEL, inRect, touchRect } from './geom.js';
import { strokeRect, pxLine } from './draw.js';

const HAND_AREA = Object.freeze({ x: 140, y: 288, w: 360, h: 48 });
const CALL_AREA = Object.freeze({ x: CALL.H.x - 2, y: CALL.H.y - 2, w: CALL.H.w + 4, h: CALL.T.y + CALL.T.h - CALL.H.y + 4 });
const GAUGE_AREA = Object.freeze({ x: GAUGE.x, y: GAUGE.y, w: GAUGE.w, h: GAUGE.h });

/** need: 'toss' = 코인을 던져야 넘어감, 'cashout' = 정산하면 끝, 'next' = "다음" 버튼. */
export const STEPS = Object.freeze([
  { id: 'toss', title: '코인 던지기', text: '손패의 코인을 위로 끌어 올려 던져 보세요! (코인을 누른 뒤 테이블을 눌러도 돼요)', target: HAND_AREA, need: 'toss' },
  { id: 'faces', title: '앞면과 뒷면', text: '나온 면의 효과만 발동해요. 앞면은 주황, 뒷면은 청록! 코인을 길게 누르면 효과를 볼 수 있어요.', target: TABLE_PANEL, need: 'next' },
  { id: 'settle', title: '정산', text: '테이블에 쌓인 코인의 효과를 한꺼번에 터뜨리는 게 정산이에요. 아래 숫자가 지금 정산했을 때의 값이에요.', target: CASHOUT, need: 'next' },
  { id: 'trip', title: '트립 게이지와 배드 트립', text: '던질수록 트립이 올라가요. 안전선을 넘으면 배드 트립 위험! 터지면 테이블이 녹고 체력을 잃어요.', target: GAUGE_AREA, need: 'next' },
  { id: 'call', title: '콜', text: '앞·뒤를 미리 콜하고 던져서 맞히면 ×1.5, 틀리면 무효예요. 자신 있을 때만 쓰세요.', target: CALL_AREA, need: 'next' },
  { id: 'end', title: '턴 종료', text: '정산 버튼을 눌러 턴을 끝내요. 적 머리 위 숫자는 다음 공격 피해예요. 방어로 줄일 수 있어요.', target: CASHOUT, need: 'cashout' },
]);

/** 튜토리얼을 시작해야 하나: 설정에 tutorialDone 이 true 가 아니면 시작(없으면 아직 안 본 것). */
export function shouldStart(settings) {
  return !(settings && settings.tutorialDone === true);
}

/** 처음 보여 줄 단계: 이어하기로 이미 테이블에 코인이 있으면 던지기 단계는 건너뛴다. */
export function firstStep(snap) {
  return snap && snap.tableCount > 0 ? 1 : 0;
}

/**
 * 다음 단계 계산(순수). snap = { tableCount, canAct, resolving, turn, startTurn }, nextClicked = "다음" 버튼.
 * 반환: 같은 index(머무름) · index+1 · STEPS.length(끝).
 */
export function advanceStep(index, snap, nextClicked = false) {
  const st = STEPS[index];
  if (!st) return STEPS.length;
  if (st.need === 'toss') return snap.tableCount >= 1 && snap.canAct ? index + 1 : index;
  if (st.need === 'next') return nextClicked ? index + 1 : index;
  if (st.need === 'cashout') return snap.resolving || snap.turn > snap.startTurn || nextClicked ? STEPS.length : index;
  return index;
}

/** 말풍선 사각형·단추 위치(순수). 화면 위쪽 가운데, 높이는 본문 줄 수에 맞춘다. */
export function bubbleLayout(lineCount) {
  const w = 316;
  const h = 40 + lineCount * 14 + 26;
  const x = 162;
  const y = 40;
  return {
    box: { x, y, w, h },
    next: { x: x + w - 74, y: y + h - 24, w: 66, h: 18 },
    skip: { x: x + 8, y: y + h - 24, w: 60, h: 18 },
  };
}

/** 화살표 { from, to }(순수): 말풍선 가장자리에서 목표 가장자리까지. */
export function arrowPoints(box, tg) {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const midY = box.y + (box.h >> 1);
  if (tg.y >= box.y + box.h) {
    const x = clamp(tg.x + (tg.w >> 1), box.x + 16, box.x + box.w - 16);
    return { from: { x, y: box.y + box.h }, to: { x: clamp(x, tg.x + 2, tg.x + tg.w - 2), y: tg.y - 5 } };
  }
  if (tg.x + tg.w <= box.x) return { from: { x: box.x, y: midY }, to: { x: tg.x + tg.w + 5, y: clamp(midY, tg.y + 2, tg.y + tg.h - 2) } };
  return { from: { x: box.x + box.w, y: midY }, to: { x: tg.x - 5, y: clamp(midY, tg.y + 2, tg.y + tg.h - 2) } };
}

export function createTutorial(ctx, S) {
  let index = firstStep({ tableCount: S.disp.table.length });
  let t = 0;
  let startTurn = S.disp.turn || 1;
  let active = true;
  let nextClicked = false;
  let lines = [];
  let lay = bubbleLayout(2);
  let hoverBtn = null;

  function finish() {
    active = false;
    try { ctx.state.patchSettings({ tutorialDone: true }); } catch { /* 저장 실패해도 게임은 계속 */ }
  }
  function relayout() {
    const st = STEPS[index];
    if (!st) return;
    lines = wrapText(st.text, lay.box.w - 24, 'md');
    lay = bubbleLayout(lines.length);
  }
  lay = bubbleLayout(3);
  relayout();

  function snap() {
    return { tableCount: S.disp.table.length, canAct: S.canAct(), resolving: !!S.resolving, turn: S.disp.turn || 1, startTurn };
  }

  return {
    get active() { return active && !S.ending; },
    get index() { return index; },
    update() {
      if (!active) return;
      t++;
      const before = index;
      index = advanceStep(index, snap(), nextClicked);
      nextClicked = false;
      if (index >= STEPS.length) { finish(); return; }
      if (index !== before) { relayout(); ctx.audio.playSfx('sfx_ui_click'); }
    },
    /** 입력을 가로챘으면 true. 말풍선 안 클릭은 막고(뒤 화면으로 새지 않게) 단추만 처리한다. */
    onInput(ev) {
      if (!active || S.ending || !STEPS[index]) return false;
      const inBox = inRect(lay.box, ev.x, ev.y);
      const nextHit = STEPS[index].need === 'next' ? touchRect(lay.next, 40) : null;
      const skipHit = touchRect(lay.skip, 40);
      if (ev.type === 'pointermove') {
        hoverBtn = nextHit && inRect(nextHit, ev.x, ev.y) ? 'next' : inRect(skipHit, ev.x, ev.y) ? 'skip' : null;
        return inBox || hoverBtn !== null; // 말풍선 위에서는 뒤에 있는 적·코인 툴팁이 뜨지 않게
      }
      if (ev.type === 'pointerup') {
        if (nextHit && inRect(nextHit, ev.x, ev.y)) { nextClicked = true; ctx.audio.playSfx('sfx_ui_click'); return true; }
        if (inRect(skipHit, ev.x, ev.y)) { finish(); ctx.audio.playSfx('sfx_ui_cancel'); return true; }
        return inBox;
      }
      if (ev.type === 'pointerdown') {
        if ((nextHit && inRect(nextHit, ev.x, ev.y)) || inRect(skipHit, ev.x, ev.y)) return true;
        return inBox;
      }
      if (ev.type === 'drag' || ev.type === 'longpress') return false;
      return false;
    },
    skip() { if (active) finish(); },
    /** ?debug=1 QA 훅용 상태. */
    debug() { return { active, index, id: STEPS[index] ? STEPS[index].id : null, need: STEPS[index] ? STEPS[index].need : null, box: lay.box, next: lay.next, skip: lay.skip }; },
    draw(g) {
      if (!active || S.ending || !STEPS[index]) return;
      const st = STEPS[index];
      const reduce = ctx.cycle.reduceFx;
      const { box } = lay;
      // 목표 강조(펄스)
      const tg = st.target;
      const pulse = reduce || Math.floor(t / 14) % 2 === 0;
      strokeRect(g, tg.x - 2, tg.y - 2, tg.w + 4, tg.h + 4, pulse ? PAL[27] : PAL[26]);
      strokeRect(g, tg.x - 3, tg.y - 3, tg.w + 6, tg.h + 6, PAL[0]);
      // 화살표
      const ar = arrowPoints(box, tg);
      pxLine(g, ar.from.x, ar.from.y, ar.to.x, ar.to.y, PAL[27]);
      g.fillStyle = PAL[27];
      g.fillRect(ar.to.x - 1, ar.to.y - 1, 3, 3);
      // 말풍선
      drawPanel(g, 'ui_frame_tooltip', box.x, box.y, box.w, box.h);
      drawText(g, `${index + 1}/${STEPS.length}`, box.x + box.w - 10, box.y + 8, { font: 'sm', align: 'right', color: C.mauve_2 });
      drawText(g, st.title, box.x + 12, box.y + 8, { font: 'md', color: C.yellow_3, shadow: true });
      lines.forEach((ln, i) => drawText(g, ln, box.x + 12, box.y + 28 + i * 14, { font: 'md', color: C.white, shadow: true }));
      const btn = (r, label, hv, primary) => {
        drawPanel(g, 'ui_button', r.x, r.y, r.w, r.h, { frame: hv ? 1 : 0 });
        drawText(g, label, r.x + (r.w >> 1), r.y + 4, { font: 'sm', align: 'center', color: primary ? C.yellow_4 : C.white, shadow: true });
      };
      if (st.need === 'next') btn(lay.next, '다음 ▶', hoverBtn === 'next', true);
      else drawText(g, st.need === 'toss' ? '직접 해 보세요!' : '정산하면 끝!', lay.next.x + lay.next.w, lay.next.y + 4, { font: 'sm', align: 'right', color: C.lime_3, shadow: true });
      btn(lay.skip, '건너뛰기', hoverBtn === 'skip', false);
    },
  };
}
