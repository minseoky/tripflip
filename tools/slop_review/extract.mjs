#!/usr/bin/env node
// SLOP2 검수 대상 추출: tools/lib/corpus.mjs 의 말뭉치에서 플레이어 대면 문구를 검수 등급(tier)별로 묶는다.
//   node tools/slop_review/extract.mjs [--out out/slop2/corpus_rows.json]
// tier 1 = 서사·대사·허브 팁·이벤트(개별 판정) · tier 2 = 코인/유물/소모품/적 플레이버·키워드·도움말(자동 지표로 선별) · 0 = 제외
// 제외: v1 동결(scope v1-frozen), 데드 텍스트(dead), 기계 생성 효과 문구(system:face·vibe·mechanic·relic/item text), 코드 UI 문자열.
// 읽기 전용: data/ 를 수정하지 않는다(브리프 SLOP2).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractCorpus, ROOT } from '../lib/corpus.mjs';

const TIER1 = new Set(['flavor:narr', 'flavor:lore', 'dialogue:shop', 'dialogue:species', 'dialogue:enemy', 'dialogue:boss', 'event:body', 'event:result', 'flavor:species', 'flavor:boss', 'flavor:act']);
const TIER2 = new Set(['flavor:coin', 'flavor:relic', 'flavor:item', 'flavor:enemy', 'flavor:job', 'flavor:screen', 'system:keyword', 'system:help', 'system:tip', 'ui:explain', 'system:species']);
// 시스템 안내(해요체)는 "장황·중복·동어반복" 만 본다
const SYSTEM_KINDS = new Set(['system:keyword', 'system:help', 'system:tip', 'ui:explain', 'system:species']);

export function tierOf(row) {
  if (row.scope !== 'v2' || row.dead) return 0;
  if (TIER1.has(row.kind)) return 1;
  if (TIER2.has(row.kind)) return 2;
  return 0;
}

/** 장면 설명(냉정한 독자에게 주는 "그 시점까지 본 것") — 문구 작성 맥락이 아니라 화면 위치만 */
export function sceneOf(row) {
  const k = row.key || '';
  if (row.src === 'data/flavor.json') {
    if (k.startsWith('intro.scenes[0]')) return '게임 시작 직후 첫 화면. 검은 배경에 글이 한 줄씩 뜬다.';
    if (k.startsWith('intro.scenes[1]')) return '게임 시작 두 번째 화면. 보라색 버섯 들판 그림 위에 글이 뜬다.';
    if (k.startsWith('intro.scenes[2]')) return '게임 시작 세 번째 화면. 문어 모양 딜러의 초상이 있고 그가 말한다.';
    if (k.startsWith('intro.scenes[3]')) return '게임 시작 네 번째 화면. 검은 옷의 인물 초상 옆에 글이 뜬다. 아직 전투를 한 번도 안 했다.';
    if (k.startsWith('ending.victory')) return '최종 보스 "하우스"를 이긴 뒤 엔딩 화면. 글이 한 줄씩 뜬다.';
    if (k.startsWith('ending.epilogues')) return '엔딩 뒤 난이도별 추가 한 줄.';
    if (k.startsWith('actIntro.ACT_1')) return '첫 전투 전, 1막 지도에 들어갈 때 뜨는 소개 글.';
    if (k.startsWith('actIntro.ACT_2')) return '1막 보스를 이긴 뒤 2막 지도에 들어갈 때 뜨는 소개 글.';
    if (k.startsWith('actIntro.ACT_3')) return '2막 보스를 이긴 뒤 3막 지도에 들어갈 때 뜨는 소개 글.';
    if (k.startsWith('actIntro.ACT_4')) return '3막 보스를 이긴 뒤 최종막(카지노 본관) 지도에 들어갈 때 뜨는 소개 글.';
    if (k.startsWith('actBridge')) return '막 보스를 이긴 뒤 다음 막으로 넘어가는 화면에 뜨는 짧은 쪽지.';
    if (k.startsWith('deathLines')) return '플레이어가 전투에서 패배한 뒤 결과 화면에 뜨는 한 줄.';
    if (k.startsWith('speciesVictory')) return '엔딩 뒤, 고른 종족(몸)에 따라 다른 마지막 한 줄.';
    if (k.startsWith('shop.')) return '상점 화면. 팔이 여덟 개인 문어 딜러가 카운터 뒤에서 말한다.';
    if (k.startsWith('loreTips')) return '로비(허브) 화면 하단에 무작위로 뜨는 짧은 설정 팁.';
    if (k.startsWith('rest.')) return '휴식 장소(모닥불 비슷한 곳)에 들어갈 때 뜨는 한 줄.';
    if (k.startsWith('reward.')) return '전투 보상 화면.';
  }
  if (row.src === 'data/lore.json') return '도감(코덱스)에서 항목을 눌렀을 때 보이는 설정 설명.';
  if (row.kind === 'dialogue:species') return '종족(몸) 선택 화면에서 캐릭터 초상 옆 말풍선에 뜨는 한 줄.';
  if (row.kind === 'flavor:species') return '종족(몸) 선택 화면의 설명 글.';
  if (row.kind === 'system:species') return '종족(몸) 선택 화면의 능력 요약(시스템 안내).';
  if (row.kind === 'dialogue:boss') return '보스 전투 시작·단계 전환·끝에 보스 머리 위 말풍선에 뜨는 대사.';
  if (row.kind === 'flavor:boss') return '보스 전투 중 적 이름에 마우스를 올리면 보이는 설명.';
  if (row.kind === 'dialogue:enemy') return '일반 적 전투 시작 때 적 머리 위 말풍선에 뜨는 한 마디.';
  if (row.kind === 'flavor:enemy') return '적 이름에 마우스를 올리면 보이는 설명.';
  if (row.kind === 'event:body') return '이벤트 장소에 들어갔을 때 그림 아래에 뜨는 본문.';
  if (row.kind === 'event:result') return '이벤트에서 선택지를 고른 뒤 뜨는 결과 글.';
  if (row.kind === 'flavor:act') return '막 지도 상단의 막 이름·부제.';
  if (row.kind === 'flavor:coin') return '코인 카드 툴팁 맨 아래 작은 글(효과 설명 아래).';
  if (row.kind === 'flavor:relic') return '유물 카드 아래 작은 글(효과 설명 아래).';
  if (row.kind === 'flavor:item') return '소모품 카드 아래 작은 글.';
  if (row.kind === 'flavor:job') return '종족의 직업(출신) 선택 칸 설명.';
  if (row.kind === 'flavor:screen') return '휴식·보상 화면의 한 줄.';
  if (SYSTEM_KINDS.has(row.kind)) return '규칙 사전·도움말·툴팁 설명(시스템 안내).';
  return '게임 화면 어딘가의 한 줄.';
}

export function extractReviewRows() {
  const { rows } = extractCorpus();
  const baseline = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/slop_baseline.json'), 'utf8'));
  const allowed = new Set((baseline.allow || []).map((a) => `${a.src}\u0001${a.text}`));
  const out = [];
  let n = 0;
  for (const r of rows) {
    const tier = tierOf(r);
    if (!tier) continue;
    out.push({
      uid: `R${String(++n).padStart(4, '0')}`,
      tier, src: r.src, key: r.key, id: r.id, name: r.name, kind: r.kind, screen: r.screen,
      system: SYSTEM_KINDS.has(r.kind), allowed: allowed.has(`${r.src}\u0001${r.text}`),
      scene: sceneOf(r), text: r.text,
    });
  }
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const outIdx = process.argv.indexOf('--out');
  const outPath = outIdx > 0 ? process.argv[outIdx + 1] : 'out/slop2/corpus_rows.json';
  const rows = extractReviewRows();
  fs.mkdirSync(path.dirname(path.join(ROOT, outPath)), { recursive: true });
  fs.writeFileSync(path.join(ROOT, outPath), `${JSON.stringify({ generated: new Date().toISOString(), count: rows.length, rows }, null, 1)}\n`);
  const byTier = {}; const byKind = {};
  for (const r of rows) { byTier[r.tier] = (byTier[r.tier] || 0) + 1; byKind[r.kind] = (byKind[r.kind] || 0) + 1; }
  console.log(`rows ${rows.length} · tier ${JSON.stringify(byTier)}`);
  for (const [k, v] of Object.entries(byKind).sort()) console.log(`  ${k.padEnd(18)} ${v}`);
}
