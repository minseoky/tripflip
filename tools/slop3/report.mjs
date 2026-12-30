// 적용 내역 표 생성: edits.json(+out/slop2/verdicts.json 의 출처 열) → docs/playtest/slop3_applied.md
import fs from 'node:fs';

const spec = JSON.parse(fs.readFileSync('tools/slop3/edits.json', 'utf8'));
const v = JSON.parse(fs.readFileSync('out/slop2/verdicts.json', 'utf8'));
const by = new Map(v.items.map((r) => [r.uid, r]));
const esc = (s) => String(s).replace(/\|/g, '\\|');
const L = [];
L.push('# SLOP3 적용 내역 (검수관 1라운드 판정 → 실제 문구)', '');
L.push('생성: `node tools/slop3/report.mjs` (정본 `tools/slop3/edits.json`, 적용 `node tools/slop3/apply.mjs`, 가드 `test/tools/slop3_retired.test.js`). 판정 원본 `out/slop2/verdicts.json`, 해설 `docs/playtest/slop_review_round1.md`.', '');
L.push('대체안이 둘이면 VOICE·TERMS·화자 말투에 맞고 더 짧은 쪽을 택했다. 예외는 "비고"에 근거를 적었다. 삭제는 새 문구 칸에 `(삭제)`.', '');
L.push('| UID | 판정 | 출처 | 옛 문구 | 새 문구 | 비고 |', '|---|---|---|---|---|---|');
let del = 0;
for (const [uid, e] of Object.entries(spec.edits)) {
  const r = by.get(uid);
  const isDel = e.new === null || e.new === '__ELEM__';
  if (isDel) del++;
  L.push(`| ${uid} | ${r.verdict === 'delete' ? '✂' : '✎'} | ${r.src.replace('data/', '')} ${r.id || ''} · ${r.key} | ${esc(e.old)} | ${isDel ? '(삭제)' : esc(e.new)} | ${esc(e.why || '')} |`);
}
L.push('', `합계 ${Object.keys(spec.edits).length}건(삭제 ${del}건). 주인님 확인 대기 ${spec.deferred.length}건은 \`docs/playtest/FIXES.md\` \`## SLOP3\` 표.`);
fs.writeFileSync('docs/playtest/slop3_applied.md', `${L.join('\n')}\n`);
console.log('written', Object.keys(spec.edits).length, 'del', del);
