import fs from 'node:fs';
let s = '';
const rep = (a, b) => { if (!s.includes(a)) throw new Error('missing: ' + a.slice(0, 50)); s = s.replace(a, () => b); };
const f = 'src/client/explain/concepts.js';
s = fs.readFileSync(f, 'utf8');
rep("export const MAX_PER_BATTLE = 3;", "export const MAX_PER_BATTLE = 1; // S1: 한 전투 1장 — 자동으로 뜨는 건 AUTO_IDS 4장(안전선·배드 트립·정산·적 의도)뿐, 나머지 개념은 도움말 사전에서만\nexport const AUTO_IDS = Object.freeze(['bust', 'overSafe', 'cashout', 'intent']);");
rep("rule: '트립이 안전선을 넘은 상태에서 던지면, 확률로 테이블에 쌓인 판돈을 전부 잃어버리는 일이야.', tip: '멈추는 것도 실력이야.'", "rule: '트립이 안전선을 넘은 상태에서 던지다가, 판 위에 쌓인 걸 전부 잃어버린 일이야.', tip: '숫자가 커지면 멈추고 정산하는 것도 실력이야.'");
rep("{ id: 'overSafe', name: '안전선 돌파', what: '안전선 돌파', rule: '트립이 안전선을 넘었다는 뜻이야.', tip: '지금부터는 던질 때마다 배드 트립 확률이 붙으니까 욕심낼지 정산할지 고르는 게 승부처야.', target: ['gauge'], prefer: 'right', prio: 2 },",
  "{ id: 'overSafe', name: '트립 안전선', what: '트립 안전선 돌파', rule: '던질 때마다 오르는 트립이 안전선을 넘었다는 뜻이야.', tip: '지금부터는 던질 때마다 배드 트립 위험이 붙으니까 더 던질지 정산할지 고르는 게 승부처야.', target: ['gauge'], prefer: 'top', prio: 2 },\n  { id: 'cashout', name: '정산', what: '정산', rule: '판 위에 쌓인 피해와 방어를 한꺼번에 적용하는 일이야.', tip: '트립이 높을수록 세게 들어가지만, 정산 전에 배드 트립이 나면 전부 사라져.', target: ['table', 'cashout'], prefer: 'top', prio: 3 },\n  { id: 'intent', name: '적의 의도', what: '적의 의도', rule: '적 머리 위에 떠 있는, 다음 차례에 적이 할 행동이야.', tip: '공격 숫자만큼 아프니까 방어로 막아 둘지 정하는 기준이야.', target: ['enemyIntent'], prefer: 'bottom', prio: 4 },");
fs.writeFileSync(f, s);

const d = 'src/client/explain/detect.js';
s = fs.readFileSync(d, 'utf8');
rep("      case 'cashoutStart': if (e.mult >= 15) add('bigMult'); break;", "      case 'cashoutStart': add('cashout'); if (e.mult >= 15) add('bigMult'); break;");
rep("case 'intent': if (e.view && e.view.vibe && !e.view.hidden) add('vibe', 'enemy', null, e.instId); break;", "case 'intent': if (e.view && e.view.vibe && !e.view.hidden) add('vibe', 'enemy', null, e.instId); if (e.view && !e.view.hidden && e.view.icon !== 'unknown') add('intent', 'enemy', null, e.instId); break;");
fs.writeFileSync(d, s);

const l = 'src/client/explain/logic.js';
s = fs.readFileSync(l, 'utf8');
rep("import { CONCEPT_BY_ID, MAX_PER_BATTLE } from './concepts.js';", "import { CONCEPT_BY_ID, MAX_PER_BATTLE, AUTO_IDS } from './concepts.js';");
rep("const known = (id) => CONCEPT_BY_ID[id] && (!group || CONCEPT_BY_ID[id].group !== 'run');", "const known = (id) => CONCEPT_BY_ID[id] && (!group || CONCEPT_BY_ID[id].group !== 'run') && (!autoOnly || AUTO_IDS.includes(id));");
rep("rateWindow = RATE_WINDOW_MS } = {}) {", "rateWindow = RATE_WINDOW_MS, autoOnly = true } = {}) {");
fs.writeFileSync(l, s);
