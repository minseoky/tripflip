#!/usr/bin/env node
// TERM1 모호 용어 전수 조사: 플레이어 대면 말뭉치(tools/lib/corpus.mjs: data/v2·공유 flavor/lore·src/client 문자열)에서
// 다의어·별칭·조사 없는 명사 묶음·지시어 용례를 세고 대표 문구를 뽑는다. 용어집(data/v2/glossary.json)의 forbidden 패턴도 같이 센다.
//   node tools/term_audit.mjs [--all] [--json out/term1/audit.json] [--md] [--examples 3] [--only table_compound,...]
// 출력: 용어 ID · 건수(문구 수) · 대표 문구. --md 는 docs/TERMS.md §조사 결과 표용 마크다운 행을 찍는다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractCorpus, ROOT } from './lib/corpus.mjs';

/** 조사 항목. re 는 u 플래그 정규식 문자열. group ①다의어 ②이름 여럿 ③명사 묶음 ④지시어. verdict 는 조사 뒤 판정(TERMS.md 표에 그대로 들어간다). */
export const TERM_PATTERNS = [
  // ── '판' ──
  { id: 'table_compound', term: '판', group: '③', label: "'판 코인'·'판 N장'·'판 전부' 명사 묶음(자리인지 판매인지 불명)", re: '(?<![가-힣])판 (코인|[0-9]+장|전부|수(?![가-힣])|끝|위치)' },
  { id: 'table_game', term: '판', group: '①', label: "게임·전투 뜻의 '판'(이번 판·한 판·다음 판·판을 이기면)", re: '(이번|한|다음|새|첫|포기한) 판(?![가-힣])|판(당|마다)(?![가-힣])|판을 (이기|지|다 잃)|판 더(?![가-힣])' },
  { id: 'table_stake', term: '판돈', group: '①', label: "'판돈'(돈 뜻 — 자리의 '판'과 글자가 겹친다)", re: '판돈' },
  { id: 'table_ok', term: '판', group: '허용', label: "허용 형태: '판 위'·'판에'·'판의'·'판이'·'판을'·'판은'·'빈 판'", re: '(?<![가-힣])판 ?위|(?<![가-힣])판(에|의|이|을|은|과|도|까지|으로|에서|이면)(?![가-힣])|빈 판(?![가-힣])' },
  { id: 'table_alias', term: '테이블', group: '②', label: "'테이블'(폐기어 — 판과 같은 뜻)", re: '테이블' },
  // ── '면' ──
  { id: 'face_compound', term: '면', group: '③', label: "'면 N장'·'면 효과'·'면 강화'·'면 텍스트' 명사 묶음", re: '(?<![가-힣])면 ([0-9]+장|효과|강화|텍스트|선택)' },
  { id: 'face_ground', term: '면', group: '①', label: "코인 면이 아닌 '면'(지면·면의 대장간·평면)", re: '(?<![가-힣])(지면|평면|표면|면의 대장간)' },
  // ── '손' ──
  { id: 'hand_compound', term: '손', group: '③', label: "'손 코인'·'손 N장'·'손 상한' 명사 묶음", re: '(?<![가-힣])손 (코인|[0-9]+장|상한|전부|끝)' },
  { id: 'hand_alias', term: '손패', group: '②', label: "'손패'(손과 같은 뜻의 별칭)", re: '손패' },
  { id: 'hand_loss', term: '손해', group: '①', label: "'손해'(손=손패와 글자 겹침)", re: '손해' },
  { id: 'hand_ok', term: '손', group: '허용', label: "허용 형태: '손에'·'손의'·'손으로'·'손이'·'손을'", re: '(?<![가-힣])손(에|의|으로|이|을|은|에서)(?![가-힣])' },
  // ── '턴' ──
  { id: 'turn_other', term: '턴', group: '①', label: "전투 턴이 아닌 '턴'(상점 턴·리턴·패턴 등 글자 겹침)", re: '상점 턴|리턴|패턴' },
  // ── '막' ──
  { id: 'act_verb', term: '막', group: '①', label: "'막' 글자 충돌: 막다(동사)·막판·막 풀", re: '막판|막 풀|막(아|고|는|힌|을 수)(?![가-힣])' },
  { id: 'act_noun', term: '막', group: '허용', label: "허용: '1막'·'이번 막'·'다음 막'·'막의'", re: '[0-9]막|(이번|다음|각|마지막) 막(?![가-힣])|막(의|이|마다)(?![가-힣])' },
  // ── '층' ──
  { id: 'floor', term: '층', group: '①', label: "'층'(지도 층 — 계층·건물 층과 겹침)", re: '[0-9]+층|(?<![가-힣])층(에|을|이|마다|의)(?![가-힣])|계층' },
  // ── '정산' ──
  { id: 'cashout_compound', term: '정산', group: '③', label: "'정산 피해'·'정산 배수' 명사 묶음(정산 때의 피해인지 정산이 주는 피해인지)", re: '정산 (피해|배수|효과)(?![가-힣])' },
  { id: 'cashout_other', term: '정산', group: '①', label: "전투 정산이 아닌 '정산'(결과·기록·점수 정산)", re: '(결과|점수|기록|런) 정산' },
  // ── '강화' ──
  { id: 'upgrade_enemy', term: '강화', group: '①', label: "적 상태 뜻의 '강화'(코인 강화와 충돌 — FX27 '강화 예고' 재확인)", re: '(적|자신|스스로|부하|보스)(이|가|을|를)? ?강화|강화 (예고|의도)' },
  { id: 'upgrade_coin', term: '강화', group: '허용', label: "허용: 코인 강화(면 강화·강화할 코인·강화하면)", re: '(코인|면)(을|를)? ?강화|강화(할|된|하면|해요|합니다)' },
  // ── '소멸' ──
  { id: 'vanish', term: '소멸', group: '①', label: "'소멸'(코인 소멸 효과 / 키워드 '일회용'의 별칭 / 상태 소멸)", re: '소멸' },
  // ── '제거' ──
  { id: 'remove_bare', term: '제거', group: '①', label: "앞말 없는 '제거'(코인 제거 서비스인지 상태 제거인지)", re: '(?<!(코인|상태|저주|징크스|약화|취약|용해|불씨|가시) )(?<![가-힣])제거' },
  { id: 'remove_ok', term: '제거', group: '허용', label: "허용: '코인 제거'·'나쁜 상태 제거'·'<상태> 제거'", re: '(코인|상태|저주|징크스|약화|취약|용해|불씨|가시) 제거' },
  { id: 'purify', term: '정화', group: '②', label: "'정화'(제거와 같은 뜻의 다른 이름)", re: '정화' },
  // ── '방어' ──
  { id: 'block_alias', term: '방어도·방어력', group: '②', label: "'방어도'·'방어력'(정식 '방어'의 별칭)", re: '방어도|방어력' },
  // ── '체력' ──
  { id: 'hp_dev', term: 'HP', group: '②', label: "'HP'(정식 '체력'의 개발 용어)", re: '(?<![A-Za-z])HP(?![A-Za-z])' },
  { id: 'hp_other', term: '생명력·목숨', group: '②', label: "'생명력'·'목숨'·'라이프'(체력의 다른 이름)", re: '생명력|목숨|라이프' },
  // ── 처치·격파·승리 ──
  { id: 'kill_words', term: '처치·격파·승리·쓰러뜨림', group: '②', label: "'처치'·'격파'·'승리'·'쓰러뜨리다'·'잡다' 분포(한 개념에 이름 여럿)", re: '처치|격파|승리|쓰러뜨|쓰러트|무찌르' },
  // ── 주머니/덱 ──
  { id: 'pouch_alias', term: '덱·가방', group: '②', label: "'덱'·'가방'·'덱 방향'(정식 '주머니'의 별칭)", re: '(?<![가-힣])덱(?![가-힣])|가방|덱 방향|덱의' },
  // ── 더미 ──
  { id: 'pile_bare', term: '더미', group: '①', label: "앞말 없는 '더미'(뽑을 더미인지 버린 더미인지)", re: '(?<!(뽑을|버린|뽑기|버림|칩) )(?<![가-힣])더미' },
  // ── 저주 ──
  { id: 'curse_jinx', term: '저주', group: '①', label: "징크스 뜻의 '저주'(키워드 jinx 별칭 — 저주 코인(rarity curse)과 충돌)", re: '저주(?=\\s*[0-9])|저주 상태|저주(이|가|을|를) (걸|받|풀)|저주받' },
  { id: 'curse_coin', term: '저주', group: '허용', label: "허용: 저주 코인(등급)·저주 소멸·손에 저주·판에 저주", re: '저주 코인|저주 소멸|(손|판)에 저주|저주(?![가-힣 ])' },
  // ── 불씨/잔열/열기 ──
  { id: 'heat_alias', term: '잔열·히트·가열', group: '②', label: "'잔열'·'히트'·'가열'(열기·불씨의 다른 이름)", re: '잔열|히트|가열' },
  // ── 축복/행운 ──
  { id: 'bless_alias', term: '행운', group: '②', label: "'행운'(축복의 폐기 별칭 — 이름·대사 밖)", re: '(?<![가-힣])행운(?! 페니)' },
  // ── 잭팟 ──
  { id: 'jackpot_alias', term: '가장자리·에지·옆면', group: '②', label: "'가장자리'·'에지'·'옆면'·'옆으로 서다'(잭팟의 다른 이름)", re: '가장자리|에지|옆면|옆으로 서' },
  // ── 배수 ──
  { id: 'mult_names', term: '배수', group: '②', label: "'열기 배수'·'정산 배수'·'배수' 혼용(같은 값에 이름 셋)", re: '(열기|정산|트립) 배수|(?<![가-힣 ])배수(?![가-힣])' },
  // ── 연속 ──
  { id: 'streak_alias', term: '체인·공명·연쇄·콤보', group: '②', label: "'체인'·'공명'·'연쇄'·'콤보'(정식 '연속'의 별칭)", re: '체인|공명|연쇄|콤보|스트릭' },
  // ── 뒤집기 ──
  { id: 'flip_prev', term: '앞 코인', group: '④', label: "'앞 코인'·'뒤 코인'(판의 앞/뒤인지 면의 앞/뒤인지)", re: '앞 코인|뒤 코인|앞의 코인|뒤의 코인|앞 장|뒷 장' },
  { id: 'this_coin', term: '이 코인', group: '④', label: "'이 코인'(어느 코인인지 — 면 텍스트에서는 자기 자신)", re: '(?<![가-힣])이 코인' },
  { id: 'front_face', term: '앞면', group: '④', label: "'앞면/뒷면' 과 '앞/뒤' 약어('앞 3연속'·'앞뒤앞')", re: '(?<![가-힣])(앞|뒤) [0-9]연속|앞뒤|뒤앞' },
  // ── 소모품·유물 ──
  { id: 'item_alias', term: '아이템·소비템', group: '②', label: "'아이템'·'소비 아이템'(정식 '소모품'의 별칭)", re: '아이템' },
  // ── 종결 지시어 ──
  { id: 'deictic', term: '이것·그것', group: '④', label: "지시어 '이것'·'그것'·'그거'로 끝나는 시스템 문구", re: '(이것|그것|그거|이거)(을|를|이|가|은|는)?(?![가-힣])' },
];

export function compilePatterns(list = TERM_PATTERNS) {
  return list.map((p) => ({ ...p, rx: new RegExp(p.re, 'gu') }));
}

/** 말뭉치 행에 패턴을 적용한다. kinds 별 건수, 대표 문구 n개. */
export function auditRows(rows, { patterns = compilePatterns(), examples = 3 } = {}) {
  const out = [];
  for (const p of patterns) {
    const hits = [];
    for (const r of rows) {
      p.rx.lastIndex = 0;
      const ms = [...r.text.matchAll(p.rx)];
      if (ms.length) hits.push({ src: r.src, key: r.key, id: r.id, kind: r.kind, line: r.line ?? null, text: r.text, matches: ms.map((m) => m[0]) });
    }
    const byKind = {};
    for (const h of hits) byKind[h.kind] = (byKind[h.kind] || 0) + 1;
    const bySrc = {};
    for (const h of hits) bySrc[h.src] = (bySrc[h.src] || 0) + 1;
    const matchCount = hits.reduce((a, h) => a + h.matches.length, 0);
    out.push({ id: p.id, term: p.term, group: p.group, label: p.label, rows: hits.length, matches: matchCount, byKind, bySrc, examples: hits.slice(0, examples), hits });
  }
  return out;
}

function main(argv) {
  const opt = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (['--all', '--md', '--verbose'].includes(a)) opt[a.slice(2)] = true;
    else if (a.startsWith('--')) opt[a.slice(2)] = argv[++i];
  }
  const corpus = extractCorpus();
  const rows = opt.all ? corpus.rows : corpus.rows.filter((r) => r.scope === 'v2' && !r.dead);
  let patterns = compilePatterns();
  if (opt.only) { const s = new Set(opt.only.split(',')); patterns = patterns.filter((p) => s.has(p.id)); }
  const res = auditRows(rows, { patterns, examples: Number(opt.examples) || 3 });
  const outPath = opt.json || path.join(ROOT, 'out/term1/audit.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, `${JSON.stringify({ generated: new Date().toISOString(), rows: rows.length, all: !!opt.all, terms: res.map(({ hits, ...r }) => ({ ...r, hits: opt.verbose ? hits : undefined })) }, null, 1)}\n`);
  const ex = (h) => `${h.src}:${h.line ?? h.key}${h.id ? `#${h.id}` : ''} 「${h.text.replace(/\s+/gu, ' ').slice(0, 60)}」`;
  if (opt.md) {
    console.log('| ID | 용어 | 부류 | 문구 수 | 무엇이 모호한가 | 대표 문구 |');
    console.log('|---|---|---|---|---|---|');
    for (const r of res) console.log(`| ${r.id} | ${r.term} | ${r.group} | ${r.rows} | ${r.label} | ${r.examples.map(ex).join('<br>') || '—'} |`);
  } else {
    console.log(`term_audit: 문구 ${rows.length}개${opt.all ? '(v1 포함)' : '(v2 범위)'} → ${path.relative(ROOT, outPath)}`);
    for (const r of res) {
      console.log(`\n[${r.group}] ${r.id} (${r.term}) — ${r.rows}문구 ${r.matches}건 — ${r.label}`);
      console.log(`  kinds: ${Object.entries(r.byKind).map(([k, v]) => `${k} ${v}`).join(' · ') || '—'}`);
      for (const h of r.examples) console.log(`  · ${ex(h)}`);
    }
  }
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
