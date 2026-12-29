// 터짐 결과 패널(FX29a): 터진 직후 "왜 판이 비었는지"를 한곳에 — 사라진 코인 수·소실 피해/방어(정산했다면 받았을 예상)·자해·작동한 유물(시작 유물 포함 — FX70)·열기 변화.
// 모델은 엔진 이벤트(bust·bustCheck·trigger)와 토스 직전의 cashoutPreview 만으로 계산한다(순수 → 단위 테스트). 그리기는 맨 아래.
import { drawText, wrapText, C } from '../../text.js';

export const PANEL_HOLD = 240; // 틱(≈4초). 3초 이상 유지 + 클릭/키로 닫힘
export const PANEL_RECT = Object.freeze({ x: 150, y: 146, w: 232 }); // UIQ1: 열기 띠(y 94~145) 아래, 판 위에
const BUST_TRIGGERS = ['beforeBust', 'afterBust', 'playerBust'];

/**
 * 모델. events = 이번 행동의 전투 이벤트, preview = 토스 직전 cashoutPreview(판 위 코인 합계), species/content = 데이터.
 * 터짐이 없으면 null. 소실 값은 "정산했다면 받았을 예상"이며 방금 던진 코인의 몫은 포함하지 않는다.
 */
export function bustReportFrom({ events, preview, species, content }) {
  const bust = events.find((e) => e.t === 'bust');
  if (!bust) return null;
  const chk = [...events].reverse().find((e) => e.t === 'bustCheck' && e.bust) || events.find((e) => e.t === 'bustCheck');
  const total = (preview && preview.total) || { damage: 0, block: 0, heal: 0 };
  const lostDamage = Math.round(total.damage || 0);
  const lostBlock = Math.round(total.block || 0);
  const passives = [];
  for (const e of events) {
    if (e.t !== 'trigger' || !BUST_TRIGGERS.includes(e.on) || e.source !== 'relic') continue;
    let def = null;
    try { def = content.getRelic(e.id); } catch { /* 모르는 유물은 건너뜀 */ }
    if (def && !passives.some((p) => p.id === e.id)) passives.push({ kind: 'relic', id: e.id, name: def.name, text: def.text });
  }
  // FX70: 터져도 체력을 잃지 않는 효과(무그)는 종족이 아니라 시작 유물의 수정자다
  let starter = null;
  try { starter = species && species.relic ? content.getRelic(species.relic) : null; } catch { /* 모르는 유물은 건너뜀 */ }
  const mods = (starter && starter.modifiers) || {};
  if (starter && mods.bustDamagePct !== undefined && mods.bustDamagePct !== 100 && bust.selfDamage === 0 && !passives.some((p) => p.id === starter.id)) {
    passives.unshift({ kind: 'relic', id: starter.id, name: starter.name, text: starter.text, effect: '자해 피해 없음' });
  }
  return {
    lost: bust.lost, selfDamage: bust.selfDamage, pBust: chk ? chk.pBust : null,
    heatBefore: chk ? chk.heat : null, heatAfter: 0, lostDamage, lostBlock, passives,
  };
}

/** 패널 줄 목록 [{text, color, font?}]. 순수. */
export function bustPanelLines(r) {
  const lines = [{ text: '터짐!', color: C.magenta_3, font: 'lg' }];
  lines.push({ text: `판의 코인 ${r.lost}장이 사라졌어요`, color: C.white });
  const loss = [`잃은 피해 ${r.lostDamage}`, `방어 ${r.lostBlock}`];
  loss.push(`자해 ${r.selfDamage}`);
  lines.push({ text: loss.join(' · '), color: C.orange_3, font: 'md' });
  lines.push({ text: '(정산했다면 받았을 예상, 방금 코인 제외)', color: C.mauve_2 });
  if (r.passives.length) {
    for (const p of r.passives) {
      lines.push({ text: `유물 「${p.name}」 작동${p.effect ? `: ${p.effect}` : ''}`, color: C.lime_3 });
      if (!p.effect) lines.push({ text: p.text, color: C.mauve_2 }); // effect 가 있으면 그 한 줄이 전부다(시작 유물 문구는 효과가 여럿이라 길다 — 패널 높이 한도)
    }
  } else lines.push({ text: '일반 규칙: 판이 비워지고 열기는 0이 돼요.', color: C.mauve_2 });
  if (r.heatBefore != null) lines.push({ text: `열기 ${r.heatBefore} → ${r.heatAfter}`, color: C.yellow_3 });
  return lines;
}

const W = PANEL_RECT.w;
const LH = Object.freeze({ sm: 11, md: 13, lg: 18 });
/** 레이아웃: 줄바꿈한 행들과 패널 높이. */
export function bustPanelLayout(r) {
  const rows = [];
  let h = 6;
  for (const l of bustPanelLines(r)) {
    const font = l.font || 'sm';
    const wrapped = wrapText(l.text, W - 16, font);
    rows.push({ ...l, font, wrapped, y: h });
    h += wrapped.length * LH[font] + 1;
  }
  h += 2;
  return { w: W, h, rows };
}

/** 그리기. age = 표시 후 지난 틱(마지막 20틱은 페이드). 반환 사각형. */
export function drawBustPanel(g, r, age, { reduceFx = false } = {}) {
  const m = bustPanelLayout(r);
  const x = PANEL_RECT.x;
  const y = PANEL_RECT.y;
  const fade = age > PANEL_HOLD - 20 && !reduceFx ? Math.max(0, (PANEL_HOLD - age) / 20) : 1;
  const prev = g.globalAlpha;
  g.globalAlpha = prev * fade;
  // UIQ1: 툴팁과 다른 "결과" 무게 — 불투명 뒤판 + 왼쪽 magenta_1 두꺼운 바. 제목·핵심 수치만 크게.
  g.globalAlpha = prev * fade * 0.95;
  g.fillStyle = C.void;
  g.fillRect(x, y, m.w, m.h);
  g.globalAlpha = prev * fade;
  g.fillStyle = C.magenta_1;
  g.fillRect(x, y, 4, m.h);
  g.fillStyle = C.mauve_1;
  g.fillRect(x + 4, y, m.w - 4, 1); g.fillRect(x + 4, y + m.h - 1, m.w - 4, 1); g.fillRect(x + m.w - 1, y, 1, m.h);
  for (const row of m.rows) drawText(g, row.wrapped.join('\n'), x + 10, y + row.y, { font: row.font, color: row.color, lineHeight: LH[row.font] });
  drawText(g, '눌러서 닫기', x + m.w - 8, y + 6, { font: 'sm', color: C.mauve_2, align: 'right' });
  g.globalAlpha = prev;
  return { x, y, w: m.w, h: m.h };
}
