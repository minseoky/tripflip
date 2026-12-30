#!/usr/bin/env node
// 냉정한 독자 프롬프트 생성: 배치 JSON({items:[{uid,scene,text}]}) → 표준 출력. 문구 작성 맥락(규칙·의도·작성자)은 넣지 않는다.
import fs from 'node:fs';

const file = process.argv[2];
if (!file) { console.error('usage: cold_prompt.mjs batch.json'); process.exit(2); }
const batch = JSON.parse(fs.readFileSync(file, 'utf8'));
const lines = [];
lines.push('아래는 게임 화면에 뜨는 문구들이다. 각 항목에는 "플레이어가 그 시점까지 본 것"(장면)과 문구만 있다.');
lines.push('');
for (const it of batch.items) {
  lines.push(`[uid ${it.uid}]`);
  lines.push(`장면: ${it.scene}`);
  lines.push(`문구: ${it.text.replace(/\s+/gu, ' ').trim()}`);
  lines.push('');
}
lines.push(`${batch.items.length}개 항목 전부에 대해 uid 순서대로 JSON 배열로만 답하라.`);
process.stdout.write(lines.join('\n'));
