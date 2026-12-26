// TRIPFLIP 적 밸런스 계산기(C3) — data/enemies.json · bosses.json 을 읽어
// (1) 적마다 첫 3턴 의도·기대 피해, (2) 인카운터별 처치 턴·누적 피해, (3) GDD §7.8 곡선 비교 표를 만든다.
// 실행: node tools/bot/enemy_ev.mjs            → 마크다운을 stdout 으로
//       node tools/bot/enemy_ev.mjs --write    → docs/BALANCE_NOTES_C3.md 갱신
// 수식: RULES §7.1(힘 가산, 약화·취약 미적용 — 플레이어 상태 0 가정, 방어 0 가정), §5.6 용해 합 = n(n+1)/2.
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const { enemies, encounters, encounterRules } = read('data/enemies.json');
const { bosses } = read('data/bosses.json');
const all = [...enemies, ...bosses];
const byId = new Map(all.map((e) => [e.id, e]));

// GDD §7.8 "플레이어 기대 피해/턴(안전 정산 기준)" 의 중앙값과 하한
const PLAYER_DMG = { 1: [15, 17.5, 20], 2: [24, 28, 32], 3: [35, 42, 50], 4: [35, 42, 50] };
const INCOMING_BAND = { 1: [5, 8], 2: [7, 12], 3: [9, 15], 4: [9, 15] }; // 일반 단타 기준(막당)
const STATUS_KO = { strength: '힘', dexterity: '민첩', weak: '약화', vulnerable: '취약', frail: '허약', melt: '용해', spikes: '가시', regen: '재생', stun: '기절', marked: '표적', blessed: '축복', jinx: '징크스', glitch: '글리치', hex: '저주', dazed: '혼미', tilt: '틸트', chill: '냉정', hype: '과열' };
const VIBE = new Set(['jinx', 'glitch', 'hex', 'tilt']);

// ---------- 효과 → 의도 문자열 / 기대 피해 ----------
function fxLabel(fx, str = 0) {
  switch (fx.op) {
    case 'damage': return `A${fx.n + str}${fx.times ? `×${fx.times}` : ''}`;
    case 'block': return `D${fx.n}`;
    case 'heal': return `B 회복${fx.n}`;
    case 'luck': return `V 행운${fx.n}`;
    case 'apply': {
      const t = fx.target ?? 'player';
      if (t === 'player') return `${VIBE.has(fx.status) ? 'V' : 'X'} ${STATUS_KO[fx.status]}${fx.n}`;
      return `B ${t === 'allAllies' ? '모두 ' : ''}${STATUS_KO[fx.status]}+${fx.n}`;
    }
    case 'summon': return `S ${byId.get(fx.enemy)?.name ?? fx.enemy}`;
    case 'if': return `${fx.then.map((f) => fxLabel(f, str)).join('+')}|${(fx.else ?? []).map((f) => fxLabel(f, str)).join('+')}`;
    default: return fx.op;
  }
}
// 기대 피해(이번 행동 즉시) + 지연 피해(용해 총합) 를 분리
function fxDamage(fx, str = 0) {
  if (fx.op === 'damage') return { now: (fx.n + str) * (fx.times ?? 1), later: 0 };
  if (fx.op === 'apply' && fx.status === 'melt' && (fx.target ?? 'player') === 'player') return { now: 0, later: (fx.n * (fx.n + 1)) / 2 };
  if (fx.op === 'if') { // 분기 평균(보수적으로 then/else 평균)
    const a = sum(fx.then.map((f) => fxDamage(f, str)));
    const b = sum((fx.else ?? []).map((f) => fxDamage(f, str)));
    return { now: (a.now + b.now) / 2, later: (a.later + b.later) / 2 };
  }
  return { now: 0, later: 0 };
}
const sum = (arr) => arr.reduce((s, x) => ({ now: s.now + x.now, later: s.later + x.later }), { now: 0, later: 0 });
function strengthGain(fx) { // 자기 힘 버프
  if (fx.op === 'apply' && fx.status === 'strength' && (fx.target === 'self' || fx.target === 'allAllies')) return fx.n;
  return 0;
}
function moveLabel(e, mid, str) {
  const m = e.moves[mid];
  const body = m.effects.map((f) => fxLabel(f, str)).join(' + ');
  return m.hidden ? `U(${body})` : body;
}

// ---------- AI 시뮬(첫 n턴, 결정론 부분만; weighted 는 가중 평균) ----------
// 반환: turns[] = { label, now, later, strAfter }
function simulate(e, turns = 3) {
  const out = [];
  let str = 0;
  const ai = e.ai;
  const seqAI = (a) => a.type === 'sequence' ? a : a.type === 'phased' ? seqAI(a.phases[0].ai) : a.type === 'reactive' ? seqAI(a.fallback) : a;
  const base = seqAI(ai);
  const noteParts = [];
  if (ai.type === 'reactive') for (const r of ai.rules) noteParts.push(`${r.when.var}${r.when.op}${r.when.value} → ${moveLabel(e, r.move, 0)}`);
  if (ai.type === 'phased' || ai.fallback?.type === 'phased') {
    const ph = (ai.phases ?? ai.fallback.phases);
    for (let i = 1; i < ph.length; i++) {
      const p = ph[i];
      noteParts.push(`${p.id}(${ph[i - 1].until.var}${ph[i - 1].until.op}${ph[i - 1].until.value}): ${p.onEnter ? '진입 ' + p.onEnter.map((f) => fxLabel(f)).join('+') + '; ' : ''}[${p.ai.moves.join(', ')}]`);
    }
  }
  for (let t = 0; t < turns; t++) {
    if (base.type === 'sequence') {
      if (!base.moves.length) { out.push({ label: '(party 개체 참조)', now: 0, later: 0 }); continue; }
      const idx = ((base.startIndex ?? 0) + t) % base.moves.length;
      const mid = base.moves[idx];
      const m = e.moves[mid];
      const d = sum(m.effects.map((f) => fxDamage(f, str)));
      out.push({ label: moveLabel(e, mid, str), ...d });
      str += m.effects.reduce((s, f) => s + strengthGain(f), 0);
    } else if (base.type === 'weighted') {
      const W = base.moves.reduce((s, m) => s + m.w, 0);
      const parts = base.moves.map((m) => `${moveLabel(e, m.id, str)} ${Math.round((m.w / W) * 100)}%`);
      const d = base.moves.reduce((s, m) => { const dd = sum(e.moves[m.id].effects.map((f) => fxDamage(f, str))); return { now: s.now + (dd.now * m.w) / W, later: s.later + (dd.later * m.w) / W }; }, { now: 0, later: 0 });
      out.push({ label: `가중: ${parts.join(' / ')}`, ...d });
    }
  }
  return { turns: out, note: noteParts.join(' · ') };
}

const f1 = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const esc = (s) => s.replace(/\|/g, '｜');

// ---------- 표 1: 적별 첫 3턴 ----------
function enemyTable(list, title) {
  const rows = [`### ${title}`, '| ID | 이름 | 막 | HP | 턴1 | 턴2 | 턴3 | 기대 피해/턴(3턴 평균) | 간섭 | 대응 메커닉 | 비고(단계·규칙) |', '|---|---|---|---|---|---|---|---|---|---|---|'];
  for (const e of list) {
    const s = simulate(e);
    const avg = s.turns.reduce((a, t) => a + t.now + t.later, 0) / s.turns.length;
    const extra = [];
    if (e.triggers) extra.push(e.triggers.map((t) => `${t.on}: ${t.effects.map((f) => fxLabel(f)).join('+')}`).join('; '));
    if (e.modifiers?.damageTakenPct) extra.push(`받는 피해 ${e.modifiers.damageTakenPct}%`);
    if (s.note) extra.push(s.note);
    rows.push(`| \`${e.id}\` | ${e.name} | ${e.act} | ${e.hp} | ${s.turns.map((t) => esc(t.label)).join(' | ')} | ${f1(avg)} | ${e.vibe ? esc(e.vibe.text) : '—'} | ${esc(e.mechanic.length > 60 ? e.mechanic.slice(0, 58).replace(/[\s,·(—-]+$/, '') + '…' : e.mechanic)} | ${esc(extra.join(' · ')) || '—'} |`);
  }
  return rows.join('\n');
}

// ---------- 표 2: 인카운터 ----------
function encounterRows(act) {
  const t = encounters[act];
  const r = encounterRules?.[act];
  const rows = [`### ${act}막`, '| 풀 | 조합 | 가중 | 합 HP | 처치 턴(하/중/상 피해) | 받는 피해 합(중앙 턴 수, 전원 생존 가정) | 받는 피해/턴 | 평가 |', '|---|---|---|---|---|---|---|---|'];
  const band = INCOMING_BAND[act];
  for (const pool of ['weak', 'strong', 'elite']) {
    const pools = r?.pools?.[pool] ?? t[pool].map((ids) => ({ ids, w: 1 }));
    pools.forEach(({ ids: grp, w }) => {
      const hp = grp.reduce((s, id) => s + byId.get(id).hp, 0);
      const [lo, mid, hi] = PLAYER_DMG[act];
      const kill = (d) => Math.ceil(hp / d);
      const turns = kill(mid);
      const sims = grp.map((id) => simulate(byId.get(id), Math.max(turns, 3)));
      let incoming = 0;
      for (let k = 0; k < turns; k++) for (const s of sims) incoming += (s.turns[k]?.now ?? 0) + (s.turns[k]?.later ?? 0);
      const perTurn = incoming / turns;
      const cap = pool === 'elite' ? band[1] * 1.6 : band[1] * 1.25;
      const verdict = perTurn > cap ? '**무겁다**' : perTurn < band[0] * 0.6 && pool !== 'elite' ? '가볍다' : 'OK';
      rows.push(`| ${pool} | ${grp.map((id) => byId.get(id).name).join(' + ')} | ${w} | ${hp} | ${kill(lo)}/${kill(mid)}/${kill(hi)} | ${f1(incoming)} | ${f1(perTurn)} | ${verdict} |`);
    });
  }
  return rows.join('\n');
}

// ---------- 표 3: 곡선 비교 ----------
function curveTable() {
  const rows = ['| 막 | 일반 HP(GDD) | 실제 일반 HP(단독 등장) | 일반 단타(GDD) | 실제 최대 단타(충전 뒤 한 방 포함) | 정예 HP(GDD) | 실제 정예 인카운터 HP | 보스 HP(GDD) | 실제 보스 HP |', '|---|---|---|---|---|---|---|---|---|'];
  const GDD = { 1: ['16~34', '5~8', '60~70', '100~110'], 2: ['32~55', '7~12', '95~110', '140~160'], 3: ['50~75', '9~15', '130~150', '180~210'], 4: ['—', '—', '160', '320'] };
  for (const act of [1, 2, 3, 4]) {
    const solo = new Set();
    for (const pool of ['weak', 'strong']) for (const g of encounters[act][pool]) if (g.length === 1) solo.add(g[0]);
    const nh = [...solo].map((id) => byId.get(id).hp);
    const hits = enemies.filter((e) => e.kind === 'normal' && e.act === act).flatMap((e) => Object.values(e.moves).filter((m) => !m.hidden).flatMap((m) => m.effects.filter((f) => f.op === 'damage').map((f) => f.n)));
    const el = encounters[act].elite.map((g) => g.reduce((s, id) => s + byId.get(id).hp, 0));
    const bh = encounters[act].boss.map((id) => byId.get(id).hp);
    const rng = (a) => (a.length ? `${Math.min(...a)}~${Math.max(...a)}` : '—');
    rows.push(`| ${act} | ${GDD[act][0]} | ${rng(nh)} | ${GDD[act][1]} | ${hits.length ? Math.max(...hits) : '—'} | ${GDD[act][2]} | ${rng(el)} | ${GDD[act][3]} | ${rng(bh)} |`);
  }
  return rows.join('\n');
}

// ---------- 표 4: 메커닉 커버리지 ----------
function mechanicTable() {
  const kinds = ['luck', 'jinx', 'hex', 'glitch', 'tilt', 'mixed'];
  const rows = ['| 막 | 간섭 없음 | ' + kinds.join(' | ') + ' | 다단 공격(가시 먹이) | 자기 버프(장기전 불리) | 숨김 의도 | 소환 | 방어 반사(가시) |', '|---|---|' + kinds.map(() => '---').join('|') + '|---|---|---|---|---|'];
  for (const act of [1, 2, 3]) {
    const list = enemies.filter((e) => e.act === act && e.kind === 'normal');
    const cnt = (f) => list.filter(f).length;
    const movesOf = (e) => Object.values(e.moves);
    rows.push(`| ${act} | ${cnt((e) => !e.vibe)} | ${kinds.map((k) => cnt((e) => e.vibe?.type === k)).join(' | ')} | ${cnt((e) => movesOf(e).some((m) => m.effects.some((f) => f.op === 'damage' && f.times >= 2)))} | ${cnt((e) => movesOf(e).some((m) => m.effects.some((f) => f.op === 'apply' && f.status === 'strength' && f.target !== 'player')))} | ${cnt((e) => movesOf(e).some((m) => m.hidden))} | ${cnt((e) => movesOf(e).some((m) => JSON.stringify(m.effects).includes('"summon"')))} | ${cnt((e) => (e.triggers ?? []).some((t) => t.effects.some((f) => f.status === 'spikes')))} |`);
  }
  return rows.join('\n');
}

// ---------- 문서 ----------
const normals = enemies.filter((e) => e.kind === 'normal');
const elites = enemies.filter((e) => e.kind === 'elite');
const bossUnits = bosses.filter((b) => !b.party);
const bossMeta = bosses.filter((b) => b.party);

const doc = `# 밸런스 노트 C3 — 적·정예·보스·인카운터

- 생성: \`node tools/bot/enemy_ev.mjs --write\` (데이터를 고치면 다시 생성). 검증: \`node tools/validate_enemies.mjs\`.
- 데이터: \`data/enemies.json\`(일반 ${normals.length}·정예 ${elites.length}(변형 1 포함)·인카운터), \`data/bosses.json\`(보스 ${bossMeta.length + bossUnits.filter((b) => !/_(l|r|sop|alto|bass)$/.test(b.id)).length}, 개체 ${bossUnits.length}).
- 전제: 플레이어 상태 0(약화·취약 없음), 방어 0, 적 힘은 자기 버프만 누적. 기대 피해는 즉시 피해 + 용해 총합(n(n+1)/2). 가중 AI 는 가중 평균. 플레이어 기대 피해/턴은 GDD §7.8(1막 15/17.5/20, 2막 24/28/32, 3막·최종 35/42/50).
- 의도 표기(GDD §7.9): A 공격, D 방어, B 버프, X 디버프, V 확률 간섭, S 소환, U(…) 숨김(플레이어에겐 "?"로 보임, 괄호 안이 실제 내용).

## 0. 설계 메모·문서 모순

> [메모] **적의 \`luck\` 행동과 행운 리셋**: RULES §3.1-4 는 플레이어 턴 시작에 \`luck = luckBase + luckPerTurn\` 으로 리셋한다. 적 턴(§3.7)에 실행되는 \`luck −n\`(포자 퍼프·신기루 여우·달 토끼·색수차 도깨비불·세라핌·크루피에·하우스)은 그대로면 다음 턴 시작 리셋에 지워져 **아무 효과가 없다**. RULES §7 표는 "적 행동이 플레이어 행운을 깎을 때도 이 op" 라고 적어 의도는 분명하므로, 엔진은 적 턴 중 \`luck\` 변화를 \`pendingLuck\` 에 모아 §3.1-4 리셋 **뒤에** 더하는 방식(\`luck = clamp(luckBase + luckPerTurn + pendingLuck)\`, 적용 후 0)으로 구현해야 한다. 데이터는 GDD 대로 \`luck\` op 를 쓴다(징크스로 바꾸지 않음 — 글리치가 둘 다 무시하므로 결과는 같지만 "행운 깎기" 와 "징크스" 는 GDD 가 구분하는 메커닉이다). \`REL_dealers_eye\`·\`ignoreFirstVibe\` 의 "음수 luck 1회 무시" 도 이 지점에서 처리.

> [메모] **적 턴에 부여하는 상태의 유효 기간**: 징크스·글리치·틸트·약화·취약·허약은 플레이어 턴 종료에 −1 이므로, 적이 n 을 걸면 **다음 n 턴** 동안 유효하다(틸트 1 = 다음 한 턴만 안전선 −1). 저주는 토스로만 소모. 혼미는 다음 드로우에서만. 용해는 플레이어 턴 시작 틱.

> [메모] **슬롯 골렘·핏 보스·하우스의 "배드 트립 응징"** 은 \`reactive\` 규칙 \`lastTurnBusts ≥ 1\` 로 표현했다. GDD 의 슬롯 골렘 "충전 중 배드 트립이면 A16→A24" 는 "직전 턴 배드 트립이면 다음 행동이 잭팟 24" 로 단순화(충전 턴 한정 조건은 DSL 로 표현 불가 — \`lastMove\` 변수 없음). 규칙이 발동한 턴에 fallback 시퀀스 인덱스는 **진행하지 않는** 것으로 가정(엔진 구현 시 확인).

> [메모] **지휘자 2성부**: \`EL_choir_master\` 의 "서로 1턴 어긋남" 은 같은 ID 로는 표현할 수 없어(시퀀스 startIndex 는 ID 단위) \`EL_choir_master_b\`(\`variantOf\`, 같은 art, startIndex 1) 를 두고 인카운터 \`["EL_choir_master","EL_choir_master_b"]\` 로 묶었다. 정예 수 12 는 변형 제외 기준. 도감은 \`variantOf\` 를 보고 하나로 합친다.

> [메모] **다개체 보스**(신기루 쌍둥이·정전기 성가대)는 DATA_SCHEMA §7 대로 대표 항목(\`party\`, \`moves:{}\`, hp 합계)+개체 항목. 개체 art 는 \`boss_<대표슬러그>_l/_r\`, \`_sop/_alto/_bass\`. 대표 항목의 \`portrait\`·\`satellites\` 가 연출용.

> [메모] **손상된 젤리의 "소환 1회"** 는 \`reactive\`(\`enemyCount ≥ 2 → A9\`, fallback [A9, 소환, A9]) 로 표현 — 올챙이가 살아 있는 동안은 공격만 하고(의도 아이콘이 \`if\` 로 흐려지지 않게), 올챙이가 죽으면 시퀀스가 이어져 다시 소환할 수 있다. 젤리는 단독 또는 2마리 조합(색수차 도깨비불)에만 넣는다(조합 상대가 살아 있으면 소환 안 함 — 의도).

> [메모] **적 \`luck\`·반응형 규칙의 엔진 전제**(API_CONTRACT §7·§8 확인): reactive 규칙이 발동한 턴엔 fallback 인덱스가 진행하지 않는다(E62) — 슬롯 골렘·핏 보스·하우스·젤리 설계가 이에 기댄다. 플레이어 턴 종료 직후 reactive 재평가로 \`playerLuck\`·\`lastTurnBusts\` 규칙이 **다음 적 행동에 바로** 반영된다(의도 교체 \`reason:'react'\`) — 즉 스핑크스·주교·하우스의 글리치는 "행운을 많이 쌓은 채 정산한 바로 그 적 턴"에 들어온다.

> [메모] GDD §7.9 의 **일반 적 HP 범위 밖** 개체: 네온 올챙이 12·글룹 쌍둥이 14(1막 16~34 밖)는 항상 2~3마리 조합이라 합계 28~36 으로 범위 안. 색수차 도깨비불 36(3막 50~75 밖)은 "몸은 약하고 간섭은 강한" 의도적 예외(GDD 수치 그대로). 종 골렘 22·신기루 여우 14 의 큰 단타는 숨김 의도 뒤라 GDD 단타 상한을 넘겨도 의도.

## 1. 적별 첫 3턴 의도(결정론 부분) · 기대 피해 · 대응 메커닉

${enemyTable(normals, '일반 30')}

${enemyTable(elites, '정예 12(+2성부 변형)')}

${enemyTable(bossUnits, '보스 개체(단계 전환·규칙은 비고)')}

보스 대표(다개체) 항목: ${bossMeta.map((b) => `\`${b.id}\`(${b.party.join(', ')})`).join(', ')}.

### 보스 단계 요약(GDD §7.11 대로)
| 보스 | HP | 1단계 루프 | 전환 | 2단계 진입 | 2단계 루프 | 3단계 | 항상 규칙 | 기대 처치 턴(3막·최종 42/턴, 2막 28, 1막 17.5) |
|---|---|---|---|---|---|---|---|---|
| 슬라임 크루피에 | 110 | A9 / D8+행운−10 / A5×2 | HP≤50% | 점액 슬롯 소환, 힘+1 | A9 / A5×2 / D8+행운−10 | — | — | ${Math.ceil(110 / 17.5)} (+소환물 24) |
| 달나방 여왕 | 100 | 징크스2 / A7×2 / 혼미1+A6 | HP≤50% | 방어15, 힘+2 | A7×2 / 징크스3 / 혼미1+A6 | — | — | ${Math.ceil(100 / 17.5)} |
| 신기루 쌍둥이 | 70+70 | 좌 A12/D12/저주1 · 우 글리치1/A8×2/D8 | 좌 사망 | 우 힘+3 | — | — | 우 받는 피해 50% | 좌 ${Math.ceil(70 / 28)} + 우 ${Math.ceil(140 / 28)} |
| 모래시계 딜러 | 160 | A10+혼미1 / 저주2+D10 / A6×3 | HP≤50% | 힘+2, 틸트2 | 저주2+D10 / U(충전) / A22 / A6×3 | — | — | ${Math.ceil(160 / 28)} |
| 주교 404 | 210 | A14 / 약화2·취약2 / D18 | HP≤50% | 회복25, 힘+2 | A9×3 / 글리치2 / D18 / A14 | — | 행운≥20 → 글리치2 | ${Math.ceil(235 / 42)} (회복 포함) |
| 정전기 성가대 | 60×3 | 소 A8/징크스2 · 알 D10/A10 · 베 틸트1/A12/모두 힘+1 | 개체 사망 | 남은 개체 힘+2·방어8 | — | — | — | ${Math.ceil(180 / 42)} (방어 8×2 추가) |
| 하우스 | 320 | 저주2+행운−15 / A14 / 틸트2+A8 | HP≤50% | (U 새 판: 회복20·힘+2 가 2단계 루프 첫 행동) | U(새 판) / A9×3 / 저주2+행운−15 / A14 | HP≤18%: 힘+3, 틸트2 → A18 / 글리치2+D15 | 배드 트립 → A9×3 · 행운≥20 → 글리치2+D15 · 가장자리 → 5 피해 | ${Math.ceil(340 / 42)} (회복 1회 포함) |

## 2. 인카운터 표(막별 풀·가중·합 HP·처치 턴·받는 피해)

평가 기준: 받는 피해/턴 이 막 단타 상한(1막 8·2막 12·3막 15)의 125%(정예 160%)를 넘으면 **무겁다**, 하한의 60% 미만이면 가볍다. "전원 생존 가정"이라 2~3마리 조합은 실제보다 높게 나온다(집중 사격으로 1~2턴에 하나씩 줄어듦).

${[1, 2, 3, 4].map(encounterRows).join('\n\n')}

가중치: 엔진은 풀에서 균등 선택(\`rng.pick\`, API_CONTRACT §13-3)하므로 \`encounters\` 에는 조합을 가중 w 번 반복해 넣었다. 원본(조합·가중)은 \`encounterRules[act].pools\`, 조합 규칙은 \`encounterRules.common\`. 정예 풀은 엔진이 \`ids.join(",")\` 로 중복을 걸러 막 내 재등장을 막는다.

## 3. GDD §7.8 난이도 곡선 대조

${curveTable()}

## 4. 메커닉 커버리지(일반 30, 막별)

${mechanicTable()}

- 간섭(vibe) 일반 적: ${normals.filter((e) => e.vibe).length}/30 (GDD §2.4 "절반"). 정예 ${elites.filter((e) => e.vibe && !e.variantOf).length}/12, 보스 7/7.
- 막 3 정예는 빌드 점검용: 주교의 그림자(글리치 3 = 행운 의존 점검), 지휘자(징크스 상시 = 앞면 의존 점검), 세라핌(행운 −25·혼미 = 손패·뒷면 점검), 핏 보스(배드 트립 응징 = 탐욕 점검).

## 5. 읽는 법·튜닝 손잡이
- 1막 weak 는 1~2턴, strong 2~3턴, 정예 4~5턴, 보스 6~7턴이 목표(GDD §1.2·§13 G). 표 2 의 "처치 턴(중)" 이 그 범위를 벗어나면 HP 를, "받는 피해/턴" 이 밴드를 벗어나면 공격 수치를 고친다(둘 다 GDD §7.9 표가 정본이므로 GDD 를 먼저 고친다).
- 숨김 의도·배드 트립 응징·소환은 수치가 아니라 **규칙**이라 수치 튜닝 대상이 아니다. 가중 AI 의 \`w\` 로 간섭 빈도를 조절한다.
`;

if (process.argv.includes('--write')) {
  writeFileSync(new URL('docs/BALANCE_NOTES_C3.md', root), doc);
  console.log('wrote docs/BALANCE_NOTES_C3.md');
} else {
  process.stdout.write(doc);
}
