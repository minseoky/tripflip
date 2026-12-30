// 메타 화면 순수 모델: 도감 목록·완성률·업적 진행도·통계 집계·결과 점수 행. DOM 의존 없음(테스트됨).
import { accountStats } from '../../shared/achievements.js';
import { dateKey } from '../../shared/daily.js';
import { ladderHidden, maskAch } from './ladder.js';

export const CODEX_TABS = Object.freeze([
  { id: 'coins', label: '코인' },
  { id: 'relics', label: '유물' },
  { id: 'items', label: '소모품' },
  { id: 'enemies', label: '적' },
  { id: 'species', label: '종족' },
  { id: 'events', label: '이벤트' },
  { id: 'achievements', label: '업적' },
]);

export const RARITY_LABEL = Object.freeze({ basic: '기본', common: '일반', uncommon: '고급', rare: '희귀', curse: '저주' });
export const RARITY_ORDER = Object.freeze(['basic', 'common', 'uncommon', 'rare', 'curse']);
/** FX70: 종족의 모든 효과는 시작 유물 문구가 말한다 — 도감 종족 탭이 그 문구와 한 줄 요약(desc)을 같이 보여 준다. */
export function speciesStarter(content, sp) {
  const r = content.getRelic(sp.relic);
  return { id: r.id, name: r.name, art: r.art, text: r.text, desc: sp.desc };
}
export const KIND_LABEL = Object.freeze({ starter: '시작', common: '일반', boss: '보스', event: '이벤트', normal: '일반', elite: '정예' });

const has = (list, id) => Array.isArray(list) && list.includes(id);

/** 업적 이름·조건 한 줄(잠금 힌트용). 없으면 '???'. */
export function achHint(content, achId) {
  try { const a = content.getAchievement(achId); return `업적 「${a.name}」 — ${a.text}`; } catch { return '???'; }
}

/** 보상 한 줄. */
export function rewardText(content, reward) {
  if (!reward) return '';
  const nameOf = { coin: (i) => content.getCoin(i).name, relic: (i) => content.getRelic(i).name, species: (i) => content.getSpecies(i).name };
  const kind = { coin: '코인', relic: '유물', species: '종족', avatar: '아바타', title: '칭호' }[reward.type] || reward.type;
  let name = reward.id;
  try { if (nameOf[reward.type]) name = nameOf[reward.type](reward.id); } catch { /* 모르는 ID: 그대로 */ }
  return `${kind}: ${name}`;
}

/** 이미 본 것으로 치는 시작 코인·시작 유물(발견한·열린 종족 것). */
function startersSeen(content, save) {
  const coins = new Set();
  const relics = new Set();
  for (const sp of content.listSpecies()) {
    if (!has(save.codex.species, sp.id) && !has(save.unlocks.species, sp.id)) continue;
    for (const p of sp.pouch || []) coins.add(p.id);
    if (sp.relic) relics.add(sp.relic);
  }
  return { coins, relics };
}

/**
 * 탭별 도감 항목. 각 항목 = { id, tab, name, group, rarity?, kind?, discovered, locked, lockText, art?, ref }.
 * discovered = 도감에 등록됨(또는 시작 세트). locked = 해금 업적 미달성(잠금 힌트 표시).
 */
export function buildCodex(content, save, tab) {
  if (tab === 'events') {
    // CX1: 방문한 이벤트만 — 미발견 항목·총량은 만들지 않는다(숨은 콘텐츠 존재 비노출)
    const got = save.codex.events ?? [];
    return content.listEvents().filter((e) => got.includes(e.id)).map((e) => ({
      id: e.id, tab, name: e.name, group: 'event', discovered: true, locked: false, lockText: '', art: e.art, ref: e, pick: pickOf(save, e.id),
    }));
  }
  const seen = startersSeen(content, save);
  const ach = save.achievements || {};
  const lockInfo = (item) => {
    const a = item.unlock && item.unlock.ach;
    return a && !(a in ach) ? { locked: true, lockText: ladderHidden(save) ? '' : `해금: ${achHint(content, a)}` } : { locked: false, lockText: '' };
  };
  if (tab === 'coins') {
    return content.listCoins().map((c) => ({
      id: c.id, tab, name: c.name, group: c.rarity, rarity: c.rarity, discovered: has(save.codex.coins, c.id) || seen.coins.has(c.id), ...lockInfo(c), ref: c,
    }));
  }
  if (tab === 'relics') {
    return content.listRelics().map((r) => ({
      id: r.id, tab, name: r.name, group: r.kind, kind: r.kind, discovered: has(save.codex.relics, r.id) || seen.relics.has(r.id), ...lockInfo(r), art: r.art, ref: r,
    }));
  }
  if (tab === 'items') {
    return content.listItems().map((i) => ({ id: i.id, tab, name: i.name, group: 'item', discovered: has(save.codex.items, i.id), locked: false, lockText: '', art: i.art, ref: i }));
  }
  if (tab === 'enemies') {
    return content.listEnemies().map((e) => ({
      id: e.id, tab, name: e.name, group: e.kind, kind: e.kind, discovered: has(save.codex.enemies, e.id), locked: false, lockText: '', art: e.art, ref: e,
    }));
  }
  if (tab === 'species') {
    return content.listSpecies().map((s) => {
      const open = has(save.unlocks.species, s.id);
      return { id: s.id, tab, name: s.name, group: 'species', discovered: open || has(save.codex.species, s.id), locked: !open, lockText: open || ladderHidden(save) ? '' : `해금: ${s.unlock && s.unlock.ach ? achHint(content, s.unlock.ach) : '???'}`, art: s.sprite, ref: s };
    });
  }
  return content.listAchievements().map((a) => {
    const m = maskAch(save, a, a.id in ach); // ST4: 진엔딩 전 미달성 업적은 이름·조건을 가린다
    return { id: a.id, tab, name: m.name, masked: m.masked, group: 'ach', discovered: a.id in ach, locked: !(a.id in ach), lockText: m.text, art: a.icon, ref: a };
  });
}

const pickOf = (save, id) => { const n = save.codex.evPick && save.codex.evPick[id]; return Number.isInteger(n) ? n : null; };

/** 이벤트 도감 상세: { situation(한 줄 상황), pickLabel, result }. 고른 선택지를 모르면(옛 기록) pickLabel·result 는 ''. */
export function eventRecap(ev, pick) {
  const situation = (ev.text && ev.text[ev.text.length - 1]) || '';
  const ch = Number.isInteger(pick) ? ev.choices[pick] : null;
  if (!ch) return { situation, pickLabel: '', result: '' };
  // 확률 선택지는 어느 쪽이 나왔는지 기록하지 않으므로(1바이트 한도) 두 결과를 모두 보여 준다
  const cz = ch.chance;
  const result = ch.resultText || (cz && cz.elseText ? `성공: ${cz.resultText} / 실패: ${cz.elseText}` : (cz && cz.resultText) || '');
  return { situation, pickLabel: ch.label, result };
}

/** 완성률: { found, total, pct(정수 0~100) }. */
export function completion(entries) {
  const total = entries.length;
  const found = entries.filter((e) => e.discovered).length;
  return { found, total, pct: total ? Math.floor((found * 100) / total) : 0 };
}

/** 필터: query(이름 부분 일치; 미발견은 이름이 가려져 있으므로 발견된 것만 검색), group, seen('all'|'found'|'missing'). */
export function filterEntries(entries, { query = '', group = 'all', seen = 'all', strat = 'all', jobOnly = false } = {}) {
  const q = query.trim().toLowerCase();
  return entries.filter((e) => {
    // D4: 전략 태그(주·보조 어느 쪽이든) · 직업 코인만
    if (e.tab === 'coins') {
      if (strat !== 'all' && !(e.ref.strat ?? []).includes(strat)) return false;
      if (jobOnly && !e.ref.job) return false;
    }
    if (group.startsWith('timing:')) { if (e.tab !== 'coins' || e.ref.curse?.timing !== group.slice(7)) return false; } // 저주 타이밍(CURSE_V2)
    else if (group === 'relicRarity:curse') { if (e.tab !== 'relics' || e.ref.rarity !== 'curse') return false; }
    else if (group !== 'all' && e.group !== group) return false;
    if (seen === 'found' && !e.discovered) return false;
    if (seen === 'missing' && e.discovered) return false;
    if (q && !(e.discovered && e.name.toLowerCase().includes(q))) return false;
    return true;
  });
}

/** 한 줄에 cols 개씩 묶기(스크롤 리스트용). */
export function chunkRows(list, cols) {
  const rows = [];
  for (let i = 0; i < list.length; i += cols) rows.push(list.slice(i, i + cols));
  return rows;
}

/** 탭에서 쓸 그룹 필터 선택지. */
export function groupChoices(tab) {
  if (tab === 'coins') return [['all', '전체'], ...RARITY_ORDER.map((r) => [r, RARITY_LABEL[r]]), ['timing:firstToss', '첫 토스 뒤'], ['timing:cashoutEnd', '정산 끝'], ['timing:onBust', '터질 때'], ['timing:endTurnHeld', '손에 남으면']];
  if (tab === 'relics') return [['all', '전체'], ['starter', '시작'], ['common', '일반'], ['boss', '보스'], ['event', '이벤트'], ['relicRarity:curse', '저주']];
  if (tab === 'enemies') return [['all', '전체'], ['normal', '일반'], ['elite', '정예'], ['boss', '보스']];
  return [['all', '전체']];
}

const CMP_TEXT = { '>=': '이상', '>': '초과', '<=': '이하', '<': '미만', '==': '', '!=': '아님' };
const CUSTOM_PROGRESS = {
  all_species_win: (acc) => [acc.speciesWins, 6],
  daily_runs_7: (acc) => [acc.dailyRuns, 7],
  codex_coins_full: (acc, content) => [acc.codexCoins, content.listCoins().length],
};

/** 업적 진행도: { cur, target, pct, done } 또는 측정 불가(null). 단일 런 조건은 계정 누적 스탯 대응이 있을 때만. */
export function achProgress(content, save, ach) {
  const done = ach.id in (save.achievements || {});
  const acc = accountStats(save);
  const c = ach.cond;
  let cur = null;
  let target = null;
  if (c.custom !== undefined) {
    const f = CUSTOM_PROGRESS[c.custom];
    if (f) [cur, target] = f(acc, content);
  } else if (c.scope === 'account' && c.op === '>=' && c.stat in acc) {
    cur = acc[c.stat];
    target = c.value;
  }
  if (target === null) return done ? { cur: 1, target: 1, pct: 100, done } : null;
  cur = Math.min(cur, target);
  return { cur, target, pct: done ? 100 : Math.floor((cur * 100) / target), done };
}

// ───────── 통계 ─────────
/** DP1: 기록 키(도즈 n)가 속한 모드 — 0 = 스토리, 1~10 = 도전(Trip Depth). */
export const modeOfDose = (dose) => (Number(dose) > 0 ? 'challenge' : 'story');

/** 종족별 합산 기록: [{ id, name, runs, wins, rate(0~100), bestScore, bestDepth }]. mode 를 주면 그 모드 기록만(DP1), 없으면 전체. bestDepth = 승리한 가장 높은 Trip Depth(도전 기록만, 없으면 0). */
export function speciesRates(save, speciesList, mode = null) {
  return speciesList.map((s) => {
    const entries = Object.entries((save.records || {})[s.id] || {}).filter(([d]) => !mode || modeOfDose(d) === mode);
    const recs = entries.map(([, r]) => r);
    const runs = recs.reduce((a, r) => a + r.runs, 0);
    const wins = recs.reduce((a, r) => a + r.wins, 0);
    const bestScore = recs.reduce((a, r) => Math.max(a, r.bestScore), 0);
    const bestDepth = entries.reduce((a, [d, r]) => (Number(d) > 0 && r.wins > 0 ? Math.max(a, Number(d)) : a), 0);
    return { id: s.id, name: s.name, runs, wins, rate: runs ? Math.round((wins * 100) / runs) : 0, bestScore, bestDepth };
  });
}

/** 전체 통계 파생값. */
export function statsSummary(save) {
  const s = save.stats;
  const flips = s.heads + s.tails + s.edges;
  const daily = Object.values(save.daily || {});
  return {
    runs: s.runs, wins: s.wins, winRate: s.runs ? Math.round((s.wins * 100) / s.runs) : 0,
    tosses: s.tosses, headRate: flips ? Math.round((s.heads * 100) / flips) : 0, tailRate: flips ? Math.round((s.tails * 100) / flips) : 0,
    edgeRate: flips ? Math.round((s.edges * 1000) / flips) / 10 : 0,
    edges: s.edges, maxStreak: s.maxStreak, busts: s.busts, maxTrip: s.maxTrip, playSec: s.playSec, kills: s.kills,
    callRate: s.calls ? Math.round((s.callHits * 100) / s.calls) : 0, calls: s.calls,
    dailyRuns: daily.length, dailyWins: daily.filter((v) => v.outcome === 'victory').length, dailyBest: daily.reduce((a, v) => Math.max(a, v.score), 0),
  };
}

export function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const p2 = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${p2(m)}:${p2(r)}` : `${m}:${p2(r)}`;
}

/** 천 단위 쉼표. */
export const fmtNum = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

// ───────── 결과 ─────────
export const SCORE_LABELS = Object.freeze([
  ['kills', '적 처치'], ['elites', '정예 격파'], ['bosses', '보스 격파'], ['floors', '돌파한 층'], ['hp', '남은 체력'],
  ['gold', '칩'], ['edges', '가장자리'], ['streak', '최고 공명'], ['time', '시간 보너스'],
]);

export const SCORE_LABELS_V2 = Object.freeze([
  ['kills', '적 처치'], ['elites', '정예 격파'], ['bosses', '보스 격파'], ['floors', '돌파한 층'], ['hp', '남은 체력'],
  ['gold', '칩'], ['jackpots', '잭팟'], ['heat', '최고 열기'], ['time', '시간 보너스'],
]);
/** 새 규칙(v2) 요약인가 — 점수 분해에 jackpots 항목이 있다. */
/**
 * 위치 표기(FX53): "2막 2층". actFloor(막 내 층)가 없는 옛 summary 는 누적 층을 막 내 층으로 오표기하지 않도록 "2막"만.
 * withTotal 이면 누적 층을 보조로 "2막 2층 (누적 12층)". 막 전환 직후(actFloor 0)는 "2막 시작". 최종막은 HUD 와 같이 "최종".
 */
export function placeLabel(summary, { withTotal = false } = {}) {
  const act = summary.act >= 4 ? '최종' : `${summary.act}막`;
  if (!Number.isInteger(summary.actFloor)) return act;
  if (summary.actFloor < 1) return `${act} 시작`;
  const total = withTotal && summary.floors > summary.actFloor ? ` (누적 ${summary.floors}층)` : '';
  return `${act} ${summary.actFloor}층${total}`;
}

export const isV2Summary = (summary) => !!(summary && summary.score && summary.score.parts && 'jackpots' in summary.score.parts);

/** 점수 분해 행: [{ key, label, value, note }] — note = 개수 설명(예: '×12'). */
export function scoreRows(summary) {
  const st = summary.stats;
  if (isV2Summary(summary)) {
    const n2 = { kills: st.kills, elites: st.elites, bosses: st.bosses, floors: summary.floors, hp: summary.hp, gold: summary.gold, jackpots: st.jackpots, heat: st.maxHeat, time: summary.victory ? fmtTime(summary.timeSec) : '승리 시' };
    return SCORE_LABELS_V2.map(([key, label]) => ({
      key, label, value: summary.score.parts[key] || 0,
      // FX28: 보스는 전투 클리어와 본체 처치를 따로 보여 준다(본체만 쓰러뜨리고 진 판도 기록에 남는다)
      note: key === 'bosses' && (st.bossBodyKills ?? 0) > 0 ? `×${n2[key]} · 본체 ${st.bossBodyKills}` : typeof n2[key] === 'number' ? `×${n2[key]}` : String(n2[key]),
    }));
  }
  const notes = { kills: st.kills, elites: st.elites, bosses: st.bosses, floors: summary.floors, hp: summary.hp, gold: summary.gold, edges: st.edges, streak: st.maxStreak, time: summary.victory ? fmtTime(summary.timeSec) : '승리 시' };
  return SCORE_LABELS.map(([key, label]) => ({ key, label, value: summary.score.parts[key] || 0, note: typeof notes[key] === 'number' ? `×${notes[key]}` : String(notes[key]) }));
}

/**
 * RS1: 결과 화면 '자세히' 데이터(순수). nameOf(kind, id) → 이름. 옛 세이브(키 없음)는 빈 목록·0.
 * uses = 코인별 사용 횟수 상위 top 개(동률은 이름순), usesMore = 나머지 종류 수, pouch = 최종 주머니(코인별 장수, 많은 순).
 */
export function resultDetail(summary, nameOf = (k, id) => id, { top = 6 } = {}) {
  const st = summary.stats || {};
  const uses = Object.entries(st.coinUses || {}).map(([id, n]) => ({ id, name: nameOf('coin', id), n })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, 'ko'));
  const bag = new Map();
  for (const id of summary.pouch || []) bag.set(id, (bag.get(id) || 0) + 1);
  const pouch = [...bag].map(([id, n]) => ({ id, name: nameOf('coin', id), n })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, 'ko'));
  return {
    useById: st.coinUses || {}, uses: uses.slice(0, top), usesMore: Math.max(0, uses.length - top), pouch,
    relics: (summary.relics || []).map((id) => nameOf('relic', id)),
    damage: st.damageDealt || 0, block: st.blockGained || 0,
  };
}

/** 결과 스탯 칸: [{ label, value }]. */
export function resultStatCells(summary) {
  const st = summary.stats;
  if (isV2Summary(summary)) {
    const f2 = st.heads + st.tails + st.jackpots;
    return [
      { label: '플레이 시간', value: fmtTime(summary.timeSec) },
      { label: '토스', value: String(st.tosses) },
      { label: '앞·뒷면', value: `${st.heads}·${st.tails}` },
      { label: '앞면률', value: f2 ? `${Math.round((st.heads * 100) / f2)}%` : '-' },
      { label: '최고 연속', value: String(st.maxStreak) },
      { label: '최대 배율', value: st.maxMult > 0 ? `×${(st.maxMult / 100).toFixed(2)}` : '-' }, // 옛 세이브·정산 없음 → 표시 안 함
      { label: '터짐', value: String(st.busts) },
      { label: '잭팟', value: String(st.jackpots) },
    ];
  }
  const flips = st.heads + st.tails + st.edges;
  return [
    { label: '플레이 시간', value: fmtTime(summary.timeSec) },
    { label: '토스', value: String(st.tosses) },
    { label: '앞면률', value: flips ? `${Math.round((st.heads * 100) / flips)}%` : '-' },
    { label: '최고 공명', value: String(st.maxStreak) },
    { label: '배드 트립', value: String(st.busts) },
    { label: '가장자리', value: String(st.edges) },
  ];
}

/** 신기록 여부: 적용 전 세이브의 같은 종족·도즈 기록과 비교. */
export function newRecords(saveBefore, summary) {
  const rec = ((saveBefore.records || {})[summary.speciesId] || {})[String(summary.dose)];
  const total = summary.score.total;
  if (summary.abandoned) return { first: false, score: false, time: false, floor: false }; // 포기는 신기록 제외
  return {
    first: !rec,
    score: !rec ? total > 0 : total > rec.bestScore,
    time: summary.victory && (!rec || rec.bestTimeSec === null || summary.timeSec < rec.bestTimeSec),
    floor: !rec ? summary.floors > 0 : summary.floors > rec.bestFloor,
  };
}

/** 카운트업 값: 0 → target 을 frames 틱에 걸쳐 ease-out. */
export function countUp(target, t, frames = 30) {
  if (t <= 0) return 0;
  if (t >= frames) return target;
  const k = 1 - (1 - t / frames) ** 3;
  return Math.round(target * k);
}

/** 이번 런으로 도감에 새로 등록될 것: { coins, relics, items, enemies, species } — 새것만. */
export function codexGains(save, run, summary) {
  const out = { coins: [], relics: [], items: [], enemies: [], species: [] };
  const add = (k, id) => { if (id && !has(save.codex[k], id) && !out[k].includes(id)) out[k].push(id); };
  if (run) {
    for (const c of (run.pouch && run.pouch.cards) || []) add('coins', c.id);
    for (const it of run.items || []) if (it) add('items', typeof it === 'string' ? it : it.id);
    for (const key of run.seenElites || []) for (const e of String(key).split(',')) add('enemies', e);
  }
  for (const r of summary.relics || []) add('relics', r);
  add('species', summary.speciesId);
  return out;
}

export const todayKey = (now = Date.now()) => dateKey(now);
