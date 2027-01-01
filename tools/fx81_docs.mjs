// FX81: 컷신 문구 카펫 취소 → 버섯 갓 통일. 문서 줄 끝에 정정 주석을 덧붙인다(멱등).
import { readFileSync, writeFileSync } from 'node:fs';
const NOTE = ' **[1-01 정정: 주인님 지시로 B안(카펫) 취소 → A안(버섯 갓)으로 통일, T4 는 "발밑은 버섯 갓이다." 로 복원]**';
const NOTE3D = ' **[1-01 주인님 지시로 버섯 갓 바닥(capfloor)으로 통일 — INTRO4C 에서 반영]**';
const jobs = [
  ['docs/DECISIONS_20261230.md', 19, NOTE],
  ['docs/INTRO_STORYBOARD.md', 141, NOTE],
  ['docs/INTRO_STORYBOARD.md', 151, ''],
  ['docs/CHARACTER_BIBLE.md', 149, NOTE],
  ['docs/CHARACTER_BIBLE.md', 159, ' **[1-01 판정: A 안(버섯 갓) 확정 — 문구 유지·복원]**'],
  ['docs/INTRO3D.md', 346, NOTE3D],
  ['docs/INTRO3D.md', 352, NOTE],
  ['briefs/INTRO3_common.md', 13, NOTE + NOTE3D],
  ['assets/intro3d/SCENARIO.md', 104, NOTE3D],
];
const cache = {};
for (const [f, n, note] of jobs) {
  if (!note) continue;
  const L = (cache[f] ??= readFileSync(f, 'utf8').split('\n'));
  if (!L[n - 1].includes('1-01')) L[n - 1] += note;
}
for (const f in cache) writeFileSync(f, cache[f].join('\n'));
