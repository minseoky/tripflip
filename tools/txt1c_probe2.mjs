import { extractCorpus } from './lib/corpus.mjs';
const rows = extractCorpus().rows.filter((r) => r.scope === 'v2');
const pats = { '원래': /[은는이가] 원래 /, '이지.': /이지\.(\s|$)/, '괜찮은 선택': /괜찮은 선택/, '방금 발생한 건': /방금 발생한 건 /, '방금 일어난': /방금 일어난 일/, '아직 아무': /아직 아무 [가-힣]+도 아니/, '늘 그랬다': /늘 그랬다/, '정답이': /정답이야|정답이에요/, '느낌표2': /!.*!/, '당신': /당신/, '인생': /인생|철학/ };
for (const [n, re] of Object.entries(pats)) {
  const hit = rows.filter((r) => re.test(r.text));
  console.log('##', n, hit.length);
  for (const r of hit.slice(0, 6)) console.log('   ', r.src, r.kind, '|', r.text.slice(0, 90));
}
console.log('rows', rows.length, 'flavor rows', rows.filter((r) => r.kind.startsWith('flavor:')).length);
