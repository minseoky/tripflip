// FX26: data/v2/concepts_schedule.json 생성(개념 41개 = 키워드 37 + UI 개념 4). 숫자·조건은 여기서만 고친다.
// stage: core(첫 전투부터 노출) | occurrence(그 상황이 처음 일어날 때 1회 한 줄 힌트) | demand(맥락 밖 — 상점·지도 등 해당 화면에서 처음 만날 때만)
// trigger: 힌트를 띄우는 사건(src/client/explain/schedule.js 의 hintCandidates 가 읽는 이름). maxShows 는 자동 노출 상한(0 = 자동 노출 없음, 수동 열람만).
// manual: 언제든 다시 읽는 곳(도움말 1화면 = help, 키워드 탭 = help.keywords, 코인 상세 = coindetail).
import fs from 'node:fs';

const kws = JSON.parse(fs.readFileSync('data/v2/keywords.json', 'utf8')).keywords;
const CORE = new Set(['coin', 'face', 'toss', 'table', 'heat', 'bust', 'cashout', 'hp', 'damage', 'block', 'intent_attack']);
const STATUS = new Set(['strength', 'weak', 'vulnerable', 'melt', 'spikes', 'blessed', 'jinx', 'ember']);
const OCC = {
  jackpot: 'jackpot', mult: 'multHigh', draw: 'drawEmpty', flip: 'flip', clone: 'clone', streak: 'streak', oneshot: 'oneshot', cool: 'cool',
  intent_defend: 'intent:defend', intent_buff: 'intent:buff', intent_hinder: 'intent:hinder', intent_summon: 'intent:summon',
};
const RUN = { shard: 'shardGain', relic: 'relicGain', item: 'itemGain', elite: 'eliteNode', boss: 'bossNode' };
const out = [];
for (const k of kws) {
  let stage; let trigger; let maxShows;
  if (k.id === 'oneshot' || k.id === 'consume' || k.id === 'bad_vibe') { stage = 'demand'; trigger = 'manual'; maxShows = 0; } // 감지할 사건이 없다 — 수동 열람만
  else if (CORE.has(k.id)) { stage = 'core'; trigger = k.id === 'intent_attack' ? 'intentSeen' : 'battleStart'; maxShows = 0; }
  else if (STATUS.has(k.id)) { stage = 'occurrence'; trigger = `status:${k.id}`; maxShows = 1; }
  else if (OCC[k.id]) { stage = 'occurrence'; trigger = OCC[k.id]; maxShows = 1; }
  else { stage = 'demand'; trigger = RUN[k.id] || 'manual'; maxShows = 1; }
  out.push({ id: k.id, stage, trigger, maxShows, manual: ['help.keywords', ...(CORE.has(k.id) ? ['help.page'] : [])] });
}
// UI 개념 4(키워드가 아닌 화면 요소)
out.push({ id: 'ui_bust_badge', stage: 'core', trigger: 'battleStart', maxShows: 0, manual: ['tooltip.handCoin', 'help.keywords'] });
out.push({ id: 'ui_symbol_guide', stage: 'demand', trigger: 'coinDetailFirstVisit', maxShows: 1, manual: ['coindetail'] });
out.push({ id: 'ui_streak_label', stage: 'occurrence', trigger: 'streak', maxShows: 1, manual: ['help.keywords'] });
out.push({ id: 'ui_next_goal', stage: 'occurrence', trigger: 'battle2', maxShows: 0, manual: ['tooltip.gauge'] });
const doc = {
  _doc: 'FX26 점진적 공개 스케줄. 직접 편집 금지 — tools/fx26_gen_schedule.mjs 로 재생성. stage: core=첫 전투부터, occurrence=처음 일어날 때 1회 한 줄 힌트, demand=해당 화면 첫 방문/획득 때만. maxShows 0 = 자동 노출 없음.',
  firstBattle: { show: ['heat', 'bust', 'cashout', 'toss'], hide: ['ui_streak_label', 'ui_next_goal'] },
  concepts: out,
};
fs.writeFileSync('data/v2/concepts_schedule.json', `${JSON.stringify(doc, null, 1)}\n`);
console.log(`개념 ${out.length}개`);
