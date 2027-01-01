// Rules v2 콘텐츠 점검(D1): data/v2/*.json(없으면 data/*.json 을 메모리 이전)의 모든 코인·유물·소모품·적·이벤트·종족을 검사한다.
//  - 모든 op·상태·트리거·수정자 키가 DSL v2 에 있다(삭제 op 0)  - 면 열기 정수 0..3  - 면 텍스트: 한 줄·🔥 접두 = 열기·24자 이하·폐기어/변수 n 없음
//  - 유물·소모품·종족·키워드 문구의 폐기어 잔존 수(보고용)  - E1 의 validateContent 가 있으면 errors 0 확인
// 사용: node tools/v2_content_check.mjs [--memory] [--json] [--report]   (--report: docs/V2_MIGRATION_REPORT.md 생성)   종료 코드: 오류 있으면 1
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { OPS, REMOVED_OPS, STATUS_KEYS, TRIGGER_EVENTS, MODIFIER_KEYS, TAGS, STRAT_TAGS } from '../src/shared/v2/constants.js';
import { RETIRED_TERMS, KEYWORDS_V2 } from '../src/shared/v2/keywords.js';
import { structureDup } from './lib/coin_sig.mjs';
import { splitCondFace } from '../src/shared/v2/facecond.js';
import { faceLines } from '../src/shared/v2/migrate.js';
import { applyTuning } from '../src/shared/v2/tuning.js';
import { displayHeatFor } from '../src/shared/v2/heatdisplay.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));
const FILES = ['coins', 'species', 'relics', 'items', 'enemies', 'bosses', 'events', 'acts', 'achievements', 'constants', 'keywords', 'help'];

async function loadContent() {
  const dir = path.join(ROOT, 'data', 'v2');
  if (!args.has('--memory') && fs.existsSync(path.join(dir, 'coins.json'))) {
    const raw = {};
    for (const k of FILES) {
      const f = path.join(dir, `${k}.json`);
      if (fs.existsSync(f)) raw[k] = JSON.parse(fs.readFileSync(f, 'utf8'));
    }
    return { raw, source: 'data/v2' };
  }
  const { migrateContentV2 } = await import('../src/shared/v2/migrate.js');
  const v1 = {};
  const d = path.join(ROOT, 'data');
  for (const n of fs.readdirSync(d).sort()) if (n.endsWith('.json')) v1[n.slice(0, -5)] = JSON.parse(fs.readFileSync(path.join(d, n), 'utf8'));
  return { raw: migrateContentV2(v1).content, source: 'memory' };
}

// 한글 낱말 경계 근사(콜 이 콜라 안에서 걸리지 않게) — keywords_v2.test.js 와 같은 식
const retiredIn = (text) => RETIRED_TERMS.filter((w) => new RegExp(`(^|[^가-힣])${w}($|[^가-힣]|[은는이가을를의도만과와로으])`).test(String(text)));
const FACE_FORBIDDEN = ['트립', '안전선', '모조', '콜', '행운', '예지', '가장자리', '공명'];

function walk(effects, fn) {
  for (const e of effects || []) {
    if (!e || typeof e !== 'object') continue;
    fn(e);
    walk(e.then, fn);
    walk(e.else, fn);
    walk(e.effects, fn);
  }
}

const errors = [];
const info = { source: '', counts: {}, retired: {}, types: {}, heat: {}, longText: [] };
const err = (where, msg) => errors.push(`${where}: ${msg}`);

function checkEffects(where, effects) {
  walk(effects, (e) => {
    if (!(e.op in OPS)) err(where, `op ${e.op} 가 DSL v2 에 없다`);
    if (REMOVED_OPS.includes(e.op)) err(where, `삭제된 op ${e.op}`);
    if ((e.op === 'apply' || e.op === 'nextCombat') && !STATUS_KEYS.includes(e.status)) err(where, `상태 ${e.status}`);
    if (e.op === 'combat') for (const k of Object.keys(e.playerStatus || {})) if (!STATUS_KEYS.includes(k)) err(where, `combat.playerStatus ${k}`);
    if (e.op === 'modifier' && !MODIFIER_KEYS.includes(e.key)) err(where, `modifier ${e.key}`);
    if (typeof e.n === 'number' && !Number.isInteger(e.n)) err(where, `정수 아닌 n ${e.n}`);
  });
}
function checkTriggers(where, list) {
  (list || []).forEach((t, i) => {
    if (!(t.on in TRIGGER_EVENTS)) err(`${where}.triggers[${i}]`, `on ${t.on}`);
    checkEffects(`${where}.triggers[${i}]`, t.effects);
  });
}
function checkMods(where, m) {
  for (const k of Object.keys(m || {})) if (!MODIFIER_KEYS.includes(k)) err(where, `수정자 ${k}`);
}
function checkFaceText(where, f) {
  const t = f.text;
  if (typeof t !== 'string' || !t.length) return err(where, '면 텍스트 없음');
  if (/[\n\r]/.test(t)) err(where, `한 줄 아님: ${t}`);
  if (t.includes('🔥0')) err(where, `🔥0 표기: ${t}`);
  // FX82: 접두 🔥N = 면 열기 + 무조건 즉시 heat op 합(displayHeatFor). 본문의 🔥n 은 조건 안("혹은 🔥n")만, "열기 +n" 낱말은 없다.
  const dh = displayHeatFor(f);
  const pm = /^🔥(\d+)(?: |$)/u.exec(t);
  if ((pm ? +pm[1] : 0) !== dh || t.replace(/^🔥\d+(?: |$)/u, '').replace(/혹은 🔥\d+/gu, '').includes('🔥')) err(where, `열기 ${dh} 와 텍스트 불일치: ${t}`);
  if (/열기 \+\d/u.test(t)) err(where, `낱말 "열기 +n" 잔존(FX82: 🔥n): ${t}`);
  if (/(^|[\s(+×÷])[nNxX]($|[\s)·])/.test(t)) err(where, `변수 기호: ${t}`);
  for (const w of FACE_FORBIDDEN) if (new RegExp(`(^|[^가-힣])${w}($|[^가-힣]|[은는이가을를의도만과와로으])`).test(t)) err(where, `금지어 ${w}: ${t}`);
  if (/ \/ /.test(t)) err(where, `슬래시로 효과를 가르지 않는다(FX33: 조건이면 참 혹은 거짓): ${t}`);
  // FX61: ▶·or 표기는 없어졌다. 혹은 은 "조건이면 참 혹은 거짓" 안에서만 쓴다.
  if (/ ▶ | or /.test(t)) err(where, `옛 표기 ▶·or (FX61: 조건이면 참 혹은 거짓): ${t}`);
  if (/ 혹은 /.test(t) && !splitCondFace(t)) err(where, `혹은 은 "조건이면 참 혹은 거짓" 안에서만: ${t}`);
  // FX33: 조건 문구는 두 줄("조건이면" / "참 혹은 거짓") — 한도 24자는 줄마다
  const lines = faceLines(t);
  const longest = Math.max(...lines.map((l) => [...l].length));
  if (longest > 24) { info.longText.push(`${where}: 줄 ${longest}자 ${t}`); if (!args.has('--memory')) err(where, `24자 초과(줄 ${longest}): ${t}`); }
}

async function writeReport(info, errors, rawV2) {
  const { migrateContentV2 } = await import('../src/shared/v2/migrate.js');
  const v1 = {};
  const d = path.join(ROOT, 'data');
  for (const n of fs.readdirSync(d).sort()) if (n.endsWith('.json')) v1[n.slice(0, -5)] = JSON.parse(fs.readFileSync(path.join(d, n), 'utf8'));
  const auto = migrateContentV2(v1);
  const resolved = JSON.parse(fs.readFileSync(path.join(d, 'v2', 'manual_resolved.json'), 'utf8'));
  const byCode = {};
  for (const w of auto.warnings) byCode[w.code] = (byCode[w.code] || 0) + 1;
  const manualBy = {};
  for (const m of auto.manual) manualBy[m.kind] = (manualBy[m.kind] || 0) + 1;
  const reviewIds = [];
  for (const [kind, o] of Object.entries(resolved)) if (!kind.startsWith('_')) for (const [id, p] of Object.entries(o)) if (p.needsReview) reviewIds.push(`${kind}/${id}`);
  const total = { coins: 90, relics: 60, items: 15, enemies: 43, bosses: 12, events: 25, species: 6 };
  const row = (k, auto_n) => `| ${k} | ${total[k]} | ${total[k] - (manualBy[k] || 0)} | ${manualBy[k] || 0} |`;
  const L = [
    '# Rules v2 데이터 이전 보고 (자동 생성 — `node tools/v2_content_check.mjs --report`)', '',
    '- 도구: `tools/migrate_v2.mjs`(data/*.json → data/v2/*.json, 결정적) · `src/shared/v2/migrate.js`(메모리 변환 `migrateContentV2`) · `data/v2/manual_resolved.json`(수동 32건 대체안)',
    '- 점검: `tools/v2_content_check.mjs` — 모든 op·상태·트리거·수정자가 DSL v2 안, 면 열기 정수 0..3, 면 텍스트 한 줄·폐기어/변수 n 없음, validateContent', '',
    '## 수량(자동 / 수동)', '', '| 데이터 | 전체 | 자동 변환 | 수동(대체안 적용) |', '|---|---|---|---|',
    row('coins'), row('relics'), row('items'), row('enemies'), row('bosses'), row('events'), row('species'),
    `| 합계 | ${Object.values(total).reduce((a, b) => a + b, 0)} | ${Object.values(total).reduce((a, b) => a + b, 0) - auto.manual.length} | ${auto.manual.length} |`, '',
    `수동 ${auto.manual.length}건(REDESIGN §6.8 의 33건은 비전 코인 실제 5장이라 32건(결정 D3), 모래 점쟁이는 v1 데이터 수정(7ed7ae8)으로 자동 변환되어 31건). 모두 \`manual_resolved.json\` 로 엔진이 돌아가며, 정체성 검토 필요(needsReview) **${reviewIds.length}건**${reviewIds.length ? ': ' + reviewIds.join(', ') : '(M1 검수 완료 — docs/V2_TEXT_REVIEW.md)'}`, '',
    '## 경고(warnings) 집계', '', '| 코드 | 건수 | 뜻 |', '|---|---|---|',
    ...Object.entries(byCode).map(([c, n]) => `| ${c} | ${n} | ${{ IDENTITY_REVIEW: '콜·예지를 뽑기로 자동 변환한 비수동 항목', SAME_SHAPE: '구조가 같은 코인(열기 프로필 분화 권장)', TEXT_REVIEW: '유물·소모품 문구 용어 치환·수치 변환 후 재검토', TEXT_LONG: '면 텍스트 24자 초과', DROPPED_MODIFIER: '대체 없는 수정자 삭제', DROPPED_TRIGGER: 'call 트리거 등 삭제', UNREACHABLE_ACH: 'v2 에서 도달 불가한 업적' }[c] || ''} |`),
    '', '## 점검 결과(출처: ' + info.source + ')', '',
    `- 코인 유형: ${JSON.stringify(info.types)} · 면 열기 분포(코인 면+강화면): ${JSON.stringify(info.heat)}`,
    `- validateContent: ${JSON.stringify(info.validateContent)}`,
    `- 오류: ${errors.length}건${errors.length ? '\n\n' + errors.slice(0, 30).map((e) => '  - ' + e).join('\n') : ''}`,
    `- 키워드 ${info.counts.keywords}항목 · 도움말 ${info.counts.helpLines}문장`, '',
    '### 면 텍스트 24자 초과(TEXT_LONG)', '', ...(info.longText.length ? info.longText.map((t) => `- ${t}`) : ['- 없음']), '',
    '### 폐기어 잔존(플레이어 문구 — 3단계 문구 재검토 대상)', '', ...Object.entries(info.retired).map(([k, v]) => `- ${k}: ${v.length}건${v.length ? ' — ' + v.join(', ') : ''}`), '',
    '## 알려진 한계·넘기는 일', '',
    '- 적 `mechanic`·`vibe` 36건, 유물·소모품·이벤트·업적 문구, 수동 항목의 정체성은 M1(2026-12-28)이 다시 썼다 — 오버레이 `data/v2/text_resolved.json`·`manual_resolved.json`, 보고 `docs/V2_TEXT_REVIEW.md`, 형식 규칙 `docs/VOICE.md §10`. 남은 폐기어는 이름 안의 낱말(트립 캔디·콜 반지 등)뿐이다.',
    '- 동형 코인 분화(네온 잽 계열 등, SAME_SHAPE)는 수동 권장(필수 아님).',
    '- 밸런스(적 체력 ×0.8/×0.85 는 constants ENEMY_HP_PCT/BOSS_HP_PCT)는 BOT2 재조정 대상. 이 이전은 규칙·표현 변환만 한다.',
    '- E1 의존 테스트(재실행 필요): test/shared/v2/migrate.test.js 의 `smoke: 이전 결과로 v2 엔진 무작위 퍼저 60판`(createBattle·dispatch).', '',
  ];
  fs.writeFileSync(path.join(ROOT, 'docs', 'V2_MIGRATION_REPORT.md'), L.join('\n'));
}

export async function main() {
  const { raw, source } = await loadContent();
  info.source = source;
  // FX78: 면 열기·문구는 튜닝(faceHeatRule 등) 반영 후 값으로 검사한다 — 문구 접두 🔥N == 유효 heat
  const tpath = path.join(ROOT, 'data', 'v2', 'tuning.json');
  if (source === 'data/v2' && fs.existsSync(tpath)) raw.coins = applyTuning({ ...raw, tuning: JSON.parse(fs.readFileSync(tpath, 'utf8')) }).coins;
  const L = (k) => (raw[k] && raw[k][k]) || [];
  info.counts = { coins: L('coins').length, relics: L('relics').length, items: L('items').length, enemies: L('enemies').length, bosses: L('bosses').length, events: L('events').length, species: L('species').length, keywords: (raw.keywords && raw.keywords.keywords.length) || 0, helpLines: (raw.help && raw.help.lines.length) || 0 };

  for (const c of L('coins')) {
    for (const k of ['cost', 'trip', 'edge', 'retain']) if (k in c) err(c.id, `삭제 필드 ${k}`);
    if (!c.faces || !c.faces.H || !c.faces.T || Object.keys(c.faces).length !== 2) err(c.id, 'faces 가 H/T 두 면이 아니다');
    if (!Number.isInteger(c.jackpot) || c.jackpot < 0 || c.jackpot > 50) err(c.id, `jackpot ${c.jackpot}`);
    if (!c.tags || !c.tags.length || c.tags.length > 3 || !c.tags.every((t) => TAGS.includes(t))) err(c.id, `tags ${c.tags}`);
    info.types[c.type] = (info.types[c.type] || 0) + 1;
    const faces = [['H', c.faces.H], ['T', c.faces.T]];
    for (const F of ['H', 'T']) if (c.up && c.up[F]) faces.push([`up${F}`, c.up[F]]);
    for (const [k, f] of faces) {
      const where = `${c.id}.${k}`;
      if (!Number.isInteger(f.heat) || f.heat < 0 || f.heat > 3) err(where, `열기 ${f.heat}`);
      else info.heat[f.heat] = (info.heat[f.heat] || 0) + 1;
      checkEffects(`${where}.instant`, f.instant);
      checkEffects(`${where}.payout`, f.payout);
      checkFaceText(where, f);
    }
    // FX76: 잭팟 편집 — 키·원칙 ID·추가 효과(나머지 검사는 로더 validateContent JACKPOT_EDIT·fx76 속성 테스트)
    if (c.jackpotEdit !== undefined) {
      const je = c.jackpotEdit;
      info.jackpotEdits = (info.jackpotEdits || 0) + 1;
      for (const k of Object.keys(je)) if (!['omit', 'flip', 'add', 'rule'].includes(k)) err(c.id, `jackpotEdit.${k}`);
      if (!/^R[1-4](\+R[1-4])*$/.test(je.rule || '')) err(c.id, `jackpotEdit.rule ${je.rule}`);
      if (je.flip !== undefined && je.flip !== 'tails') err(c.id, `jackpotEdit.flip ${je.flip}`);
      if (je.add) { checkEffects(`${c.id}.jackpotEdit.add.instant`, je.add.instant); checkEffects(`${c.id}.jackpotEdit.add.payout`, je.add.payout); }
      if (!je.omit && !je.flip && !je.add) err(c.id, 'jackpotEdit 가 비었다');
    }
  }
  for (const r of L('relics')) {
    checkTriggers(r.id, r.triggers);
    checkMods(r.id, r.modifiers);
    if (r.manual) checkEffects(`${r.id}.manual`, r.manual.effects);
  }
  for (const it of L('items')) checkEffects(it.id, it.effects);
  for (const e of [...L('enemies'), ...L('bosses')]) {
    for (const [mid, m] of Object.entries(e.moves || {})) checkEffects(`${e.id}.${mid}`, m.effects);
    checkTriggers(e.id, e.triggers);
    for (const s of e.immune || []) if (!STATUS_KEYS.includes(s)) err(e.id, `immune ${s}`);
  }
  for (const ev of L('events')) {
    ev.choices.forEach((ch, i) => {
      checkEffects(`${ev.id}[${i}]`, ch.effects);
      if (ch.chance) { checkEffects(`${ev.id}[${i}].chance`, ch.chance.effects); checkEffects(`${ev.id}[${i}].else`, ch.chance.else); }
    });
  }
  for (const sp of L('species')) { checkTriggers(sp.id, sp.triggers); checkMods(sp.id, sp.modifiers); }
  for (const d of (raw.acts && raw.acts.doses) || []) checkMods(`dose ${d.n}`, d.modifiers);

  // (--memory 는 v1 이전 결과 점검이라 확장 풀 규칙을 건너뛴다)
  if (!args.has('--memory')) {
    // D2 코인 풀: ID 중복·시작 주머니·종족 전용 풀·참조 유효·구조 중복률
    const dupIds = (name, list) => { const seen = new Set(); for (const x of list) { if (seen.has(x.id)) err(name, `ID 중복 ${x.id}`); seen.add(x.id); } };
    dupIds('coins', L('coins'));
    dupIds('relics', L('relics'));
    const coinIds = new Set(L('coins').map((c) => c.id));
    const relicIds = new Set(L('relics').map((r) => r.id));
    const byCoin = new Map(L('coins').map((c) => [c.id, c]));
    for (const sp of L('species')) {
      const total = (sp.pouch || []).reduce((a, p) => a + p.count, 0);
      if (total !== 8) err(sp.id, `시작 주머니 합 ${total} ≠ 8`); // START1: 잽4·방패3·특화1
      for (const p of sp.pouch || []) {
        const c = byCoin.get(p.id);
        if (!c) { err(sp.id, `시작 주머니 코인 ${p.id} 없음`); continue; }
        if (c.species === null ? !['BAS_jab', 'BAS_shell'].includes(p.id) : c.species !== sp.id) err(sp.id, `시작 주머니 ${p.id}: 공통은 네온 잽·껍질 방패뿐, 나머지는 자기 종족 코인`);
      }
      if (!relicIds.has(sp.relic)) err(sp.id, `시작 유물 ${sp.relic} 없음`);
      const own = L('coins').filter((c) => c.species === sp.id).length;
      info.speciesPool = { ...(info.speciesPool || {}), [sp.id]: own };
      if (own < 12) err(sp.id, `종족 전용 코인 ${own} < 12`);
    }
    for (const c of L('coins')) for (const F of ['H', 'T']) for (const face of [c.faces[F], c.up && c.up[F]]) if (face) {
      const stack = [...(face.instant || []), ...(face.payout || [])];
      while (stack.length) { const e = stack.pop(); if (!e) continue; if (e.op === 'addCoin' && !coinIds.has(e.coin)) err(c.id, `addCoin ${e.coin} 없음`); stack.push(...(e.then || []), ...(e.else || []), ...(e.effects || [])); }
    }
    const dup = structureDup(L('coins'));
    info.structureDupPct = Number(dup.excessPct.toFixed(1));
    if (dup.excessPct > 10) err('coins', `구조 중복률 ${dup.excessPct.toFixed(1)}% > 10%`);
    if (L('coins').length < 150) err('coins', `코인 ${L('coins').length} < 150`);

    // D4(F6): 전략 태그·직업 코인 — 전 코인 strat, 직업 40%±2(기본 제외·저주 포함 분모), 종족별 직업 코인 격차 ≤ 1, 종족당 직업군 2개
    const coinsAll = L('coins');
    for (const c of coinsAll) {
      if (!Array.isArray(c.strat) || c.strat.length < 1 || c.strat.length > 2 || !c.strat.every((t) => STRAT_TAGS.includes(t))) err(c.id, `strat ${JSON.stringify(c.strat)}`);
    }
    const jobs = coinsAll.filter((c) => c.job === true);
    const denom = coinsAll.filter((c) => c.rarity !== 'basic').length;
    const pct = (jobs.length / denom) * 100;
    info.job = { jobs: jobs.length, denom, pct: Number(pct.toFixed(1)) };
    if (pct < 38 || pct > 42) err('coins', `직업 코인 비율 ${pct.toFixed(1)}% (40±2 밖)`);
    const per = L('species').map((sp) => jobs.filter((c) => c.species === sp.id).length);
    info.job.perSpecies = per;
    if (Math.max(...per) - Math.min(...per) > 1) err('species', `종족별 직업 코인 격차 > 1: ${per}`);
    for (const sp of L('species')) {
      if (!Array.isArray(sp.jobClasses) || sp.jobClasses.length !== 2 || sp.jobClasses[0].tag === sp.jobClasses[1].tag) err(sp.id, '직업군 2개(태그 서로 다름) 필요');
      else for (const c of coinsAll.filter((x) => x.species === sp.id)) {
        const should = sp.jobClasses.some((j) => j.tag === c.strat?.[0]);
        if (Boolean(c.job) !== should) err(c.id, `직업 표지 ${Boolean(c.job)} ≠ 규칙 ${should}(주 태그 ∈ 직업군 태그)`);
      }
    }
    for (const c of coinsAll) if (c.species === null && (c.job || c.jobClass)) err(c.id, '공통·기본·저주 코인은 직업 코인이 아니다');
  }

  // 키워드·도움말
  const kw = (raw.keywords && raw.keywords.keywords) || [];
  if (kw.length !== 39) err('keywords', `항목 ${kw.length} ≠ 39`);
  if (KEYWORDS_V2.length !== 39) err('KEYWORDS_V2', `항목 ${KEYWORDS_V2.length} ≠ 39`);
  for (const k of kw) {
    if ([...k.short].length > 24) err(`keywords.${k.id}`, `short ${[...k.short].length}자`);
    for (const f of ['name', 'short', 'long']) if (retiredIn(k[f]).length) err(`keywords.${k.id}.${f}`, `폐기어 ${retiredIn(k[f])}: ${k[f]}`);
  }
  if (!raw.help || raw.help.lines.length !== 5) err('help', '5문장이 아니다');
  else for (const [i, l] of raw.help.lines.entries()) if (retiredIn(l.text).length) err(`help.${i}`, `폐기어 ${retiredIn(l.text)}`);

  // 폐기어 잔존(보고용 — 오류 아님): 유물·소모품·종족 문구, 적 mechanic/vibe, 이벤트 선택지
  const cnt = (name, list) => { info.retired[name] = list.filter(([, t]) => retiredIn(t).length).map(([id]) => id); };
  cnt('relics.text', L('relics').map((r) => [r.id, r.text]));
  cnt('items.text', L('items').map((r) => [r.id, r.text]));
  cnt('species.desc', L('species').map((r) => [r.id, `${r.desc} ${r.pitch || ''} ${r.subtitle || ''}`]));
  cnt('enemies.mechanic', [...L('enemies'), ...L('bosses')].map((r) => [r.id, `${r.mechanic || ''} ${(r.vibe && r.vibe.text) || ''}`]));
  cnt('events.choices', L('events').map((r) => [r.id, r.choices.map((c) => c.label).join(' ')]));

  // E1 의 검증기(있으면)
  try {
    const { validateContent } = await import('../src/shared/v2/content.js');
    const v = validateContent(raw);
    info.validateContent = { ok: v.ok, errors: v.errors.length, warnings: v.warnings.length };
    for (const e of v.errors.slice(0, 40)) err('validateContent', `${e.code} ${e.file}/${e.id} ${e.path}: ${e.msg}`);
  } catch (e) {
    info.validateContent = `사용 불가(${e.code || e.message})`;
  }

  if (args.has('--json')) console.log(JSON.stringify({ ...info, errors }, null, 2));
  else {
    console.log(`v2 콘텐츠 점검 — 출처 ${info.source}`);
    console.log('수량', JSON.stringify(info.counts));
    console.log('코인 유형', JSON.stringify(info.types), '면 열기 분포', JSON.stringify(info.heat));
    console.log('validateContent', JSON.stringify(info.validateContent));
    console.log('직업 코인', JSON.stringify(info.job));
    console.log('종족 전용 코인', JSON.stringify(info.speciesPool), '구조 중복률', `${info.structureDupPct}%`);
    console.log('면 텍스트 24자 초과', info.longText.length, info.longText.slice(0, 6));
    for (const [k, v] of Object.entries(info.retired)) console.log(`폐기어 잔존 ${k}: ${v.length}`);
    console.log(errors.length ? `오류 ${errors.length}건\n${errors.slice(0, 60).join('\n')}` : '오류 0');
  }
  if (args.has('--report')) await writeReport(info, errors, raw);
  process.exitCode = errors.length ? 1 : 0;
  return { info, errors };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
