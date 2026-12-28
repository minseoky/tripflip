// 상태 설명 생성기(FX31, 순수): "지금 몇 겹이라 얼마인지·언제 줄어드는지·상한" 을 값에서 계산해 문장으로 만든다.
// 수치는 엔진 상수가 정본(data/v2/status_spec.json 과 test/shared/v2/status_spec.test.js 가 같은 값인지 대조).
// 호버 툴팁(상태 아이콘·적 툴팁)·코인 면 상태 부여 풀이·키워드 패널이 모두 이 함수를 쓴다 — 문구 중복 구현 금지.
import { DEFAULT_CONSTANTS_V2 as K, STATUS_RANGE } from '../../shared/v2/constants.js';

const SAMPLE = 20; // 예시 피해(정산 20)
const SIGN = (n) => (n < 0 ? '−' : '+');
const abs = Math.abs;
const clampP = (p) => Math.max(K.P_MIN, Math.min(K.P_MAX, p));
const pctText = (p) => `${Math.round(p)}%`;

export const STATUS_NAMES = Object.freeze({ strength: '힘', weak: '약화', vulnerable: '취약', melt: '용해', spikes: '가시', blessed: '축복', jinx: '징크스', ember: '불씨' });
export const STATUS_WORD_RE = /축복|징크스|불씨|약화|취약|용해|힘|가시/;

const capOf = (key) => STATUS_RANGE[key][1];
const atCap = (key, n) => (key === 'strength' ? false : n >= capOf(key));

/** 겹당 앞면 확률 변화(%p). 축복 +10, 징크스 −10. */
export const headsPerStack = (key) => (key === 'blessed' ? K.BLESS_PCT : key === 'jinx' ? -K.BLESS_PCT : 0);

/** 내 턴이 끝난 뒤 남는 값(감소 규칙). side: 'player' | 'enemy'. */
export function afterTurn(key, n, side = 'player') {
  if (key === 'strength' || key === 'spikes') return n;
  if (key === 'weak' || key === 'vulnerable') return Math.max(0, n - 1);
  if (key === 'melt') return Math.max(0, n - 1);
  return side === 'player' ? Math.max(0, n - 1) : n; // blessed·jinx·ember 는 플레이어 전용
}

/** 한 줄 요약("짧은 풀이"): 효과(겹당) 한 구절. 코인 면 상태 부여·키워드 칩이 쓴다. */
export function effectPhrase(key, n) {
  switch (key) {
    case 'blessed': case 'jinx': return `앞면 확률 ${SIGN(headsPerStack(key))}${abs(headsPerStack(key)) * n}%p`;
    case 'weak': return '주는 피해·얻는 방어 ×0.75';
    case 'vulnerable': return '받는 공격 피해 ×1.5';
    case 'melt': return `턴 시작에 체력 −${n}(방어 무시)`;
    case 'ember': return `턴 시작 열기 +${n}`;
    case 'strength': return `공격 1타마다 피해 ${SIGN(n)}${abs(n)}`;
    case 'spikes': return `공격 1타를 맞을 때마다 ${n} 피해를 돌려줌`;
    default: return '';
  }
}

/**
 * 상태 풀이. ctx: { side:'player'|'enemy'(소유자), phase:'player'|'enemy'(지금 누구 차례, 기본 player),
 *   coinBase:손 코인의 상태 반영 전 앞면 %(고른 코인이 있으면), heat:지금 열기, sample:예시 피해, carryHeat:(열기,불씨)=>다음 턴 시작 열기 }
 * 반환 { key, name, n, kind, head, lines:[{kind,text}], text:[문자열…] }
 *  lines.kind: now(지금 효과) | example(예시) | decay(줄어드는 시점) | next(다음 값) | cap(상한) | coin(호버 코인)
 */
export function statusExplainer(key, n, ctx = {}) {
  const name = STATUS_NAMES[key];
  if (!name) return null;
  const side = ctx.side === 'enemy' ? 'enemy' : 'player';
  const phase = ctx.phase === 'enemy' ? 'enemy' : 'player';
  const sample = ctx.sample ?? SAMPLE;
  const lines = [];
  const add = (kind, text) => lines.push({ kind, text });
  const kind = key === 'strength' || key === 'spikes' || key === 'blessed' ? 'buff' : 'debuff';
  const turnWord = side === 'player' ? '턴 끝에' : '이 적 행동 뒤';

  switch (key) {
    case 'blessed': case 'jinx': {
      const per = headsPerStack(key);
      const total = per * n;
      add('now', `앞면 확률 ${SIGN(total)}${abs(total)}%p (겹당 ${SIGN(per)}${abs(per)}%p)`);
      if (ctx.coinBase != null) add('coin', `이 코인 앞면 ${pctText(ctx.coinBase)} → ${pctText(clampP(ctx.coinBase + total))}${ctx.coinBase + total !== clampP(ctx.coinBase + total) ? `(${total > 0 ? '최대' : '최소'} ${total > 0 ? K.P_MAX : K.P_MIN}%)` : ''}`); // coinBase = 상태 반영 전 앞면 %
      const m = afterTurn(key, n);
      add('decay', m > 0 ? `턴 끝에 ${m}겹 → 다음 턴 ${SIGN(per)}${abs(per) * m}%p` : '턴 끝에 사라져요');
      break;
    }
    case 'weak': {
      add('now', '주는 피해·얻는 방어 ×0.75');
      add('example', `예: 정산 ${sample} → ${Math.floor((sample * 3) / 4)}`);
      const m = afterTurn(key, n, side);
      add('decay', m > 0 ? `${turnWord} ${m}겹으로` : `${turnWord} 사라져요`);
      break;
    }
    case 'vulnerable': {
      add('now', '받는 공격 피해 ×1.5');
      add('example', `예: 공격 ${sample} → ${Math.floor((sample * 3) / 2)}`);
      const m = afterTurn(key, n, side);
      add('decay', m > 0 ? `${turnWord} ${m}겹` : `${turnWord} 사라져요`);
      break;
    }
    case 'melt': {
      add('now', side === 'player' ? `다음 턴 시작에 체력 −${n}(방어 무시)` : `이 적의 다음 행동 전에 체력 −${n}(방어 무시)`);
      const rest = Array.from({ length: Math.max(0, n - 1) }, (_, i) => n - 1 - i);
      const total = (n * (n + 1)) / 2;
      add('next', n > 1 ? `그 뒤 ${rest.map((x) => `−${x}`).join(', ')} (끝까지 가면 총 −${total})` : '그 뒤 사라져요');
      break;
    }
    case 'ember': {
      const m = afterTurn(key, n);
      if (phase === 'enemy') add('now', `다음 턴 시작 열기 +${n}`);
      else add('now', `이번 턴 열기에 이미 +${n} 반영`);
      if (phase === 'player') {
        const nextStart = ctx.carryHeat && ctx.heat != null ? ctx.carryHeat(ctx.heat, m) : null;
        add('decay', m > 0 ? `턴 끝에 ${m}겹 → 다음 턴 열기 +${m}` : '턴 끝에 사라져 다음 턴엔 안 더해져요');
        if (m > 0 && nextStart != null) add('next', `지금 정산: 다음 턴 열기 ${nextStart}로 시작`);
      }
      break;
    }
    case 'strength': {
      add('now', `공격 1타마다 피해 ${SIGN(n)}${abs(n)}`);
      add('example', `예: 코인 피해 6 → ${6 + n}`);
      add('decay', '줄지 않아요');
      break;
    }
    case 'spikes': {
      add('now', `맞을 때마다 공격한 쪽에 ${n} 피해`);
      add('example', `예: 3번 맞으면 ${3 * n} 피해를 돌려줘요`);
      add('decay', '줄지 않아요');
      break;
    }
    default: break;
  }
  const capText = atCap(key, n) ? `이미 최대 ${capOf(key)}겹` : ['blessed', 'jinx', 'ember'].includes(key) ? `최대 ${capOf(key)}겹` : '';
  const capLine = [capText, key === 'blessed' || key === 'jinx' ? `확률 ${K.P_MIN}~${K.P_MAX}%` : ''].filter(Boolean).join(' · ');
  if (capLine) add('cap', capLine);
  add('end', '전투가 끝나면 사라져요');
  return { key, name, n, kind, head: `${name} ${n}`, lines, text: lines.map((l) => l.text) };
}

/** 코인 면 효과 속 상태 부여("축복 2" 등)를 풀어쓴 한 줄. who = 'self'(내가 받음) | 'enemy'(적이 받음). 모르면 null. */
export function grantExplainer(key, n, who = 'self') {
  if (!STATUS_NAMES[key] || !(n > 0 || key === 'strength')) return null;
  switch (key) {
    case 'blessed': case 'jinx': return `${effectPhrase(key, n)}(내 턴이 끝날 때마다 1겹 줄어요)`;
    case 'ember': return `다음 턴 시작 열기 +${n}(내 턴이 끝날 때마다 1겹 줄어요)`;
    case 'weak': return who === 'enemy' ? '적이 주는 피해 ×0.75(적이 행동할 때마다 1겹 줄어요)' : '내가 주는 피해·얻는 방어 ×0.75(내 턴이 끝날 때마다 1겹 줄어요)';
    case 'vulnerable': return who === 'enemy' ? '적이 받는 공격 ×1.5(적이 행동할 때마다 1겹 줄어요)' : '내가 받는 공격 ×1.5(내 턴이 끝날 때마다 1겹 줄어요)';
    case 'melt': return who === 'enemy' ? `적의 턴 시작마다 체력 −${n}(방어 무시, 그 뒤 −1씩)` : `내 턴 시작마다 체력 −${n}(방어 무시, 그 뒤 −1씩)`;
    case 'strength': return `공격 1타마다 피해 ${SIGN(n)}${abs(n)}(줄지 않아요)`;
    case 'spikes': return `맞을 때마다 ${n} 피해를 돌려줘요(줄지 않아요)`;
    default: return null;
  }
}

/** 문구 속 "축복 2"·"약화 1(적)" 같은 부여 표기를 모두 찾아 [{key,n,who,text}] 로. 코인 면 풀이용. */
export function findGrants(text) {
  const out = [];
  const re = /(축복|징크스|불씨|약화|취약|용해|힘|가시)\s*([+−-]?\d+)/g;
  const byName = Object.fromEntries(Object.entries(STATUS_NAMES).map(([k, v]) => [v, k]));
  for (const m of String(text || '').matchAll(re)) {
    const key = byName[m[1]];
    const n = Number(m[2].replace('−', '-').replace('+', ''));
    const lead = String(text).slice(Math.max(0, m.index - 6), m.index);
    const who = /(^|[\s·])적 $|적에게 $/.test(lead) ? 'enemy' : 'self'; // 코인 면 표기: "적 약화 1"·"모든 적 용해 4"
    const g = n > 0 || key === 'strength' ? grantExplainer(key, n, who) : null;
    if (g) out.push({ key, n, who, text: g });
  }
  return out;
}
