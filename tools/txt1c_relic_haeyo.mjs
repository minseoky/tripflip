// TXT1c: 유물 text 의 평서 -다 종결을 해요체로 기계 변환(추가 결정 ②). 숫자·키워드 불변. 모르는 어미는 중단하고 보고한다.
//   node tools/txt1c_relic_haeyo.mjs [--dry-run]
import fs from 'fs';
const DRY = process.argv.includes('--dry-run');
const F = 'data/v2/relics.json';
const TABLE = {
  복제한다: '복제해요', 잃는다: '잃어요', 낮아진다: '낮아져요', 높아진다: '높아져요', 남는다: '남아요', 뒤집는다: '뒤집어요', 무시한다: '무시해요',
  않는다: '않아요', 정산한다: '정산해요', 되돌린다: '되돌려요', 보인다: '보여요', 낮다: '낮아요', 줄어든다: '줄어들어요', 바뀐다: '바뀌어요',
  열린다: '열려요', 나온다: '나와요', 있다: '있어요', 받는다: '받아요', 얻는다: '얻어요', 준다: '줘요', 늘어난다: '늘어나요', 커진다: '커져요',
  작아진다: '작아져요', 오른다: '올라요', 오르지: '오르지', 걸린다: '걸려요', 만든다: '만들어요', 쌓인다: '쌓여요', 쌓는다: '쌓아요', 던져진다: '던져져요',
  없다: '없어요', 생긴다: '생겨요', 한다: '해요', 된다: '돼요', 넣는다: '넣어요', 터진다: '터져요', 사라진다: '사라져요', 붙는다: '붙어요', 주어진다: '주어져요', 깎인다: '깎여요',
};
const j = JSON.parse(fs.readFileSync(F, 'utf8'));
let n = 0; const unknown = []; const changed = [];
for (const r of j.relics) {
  const parts = r.text.split(/(?<=[.!?])\s+/);
  const out = parts.map((s) => {
    s = s.replace(/([가-힣]+다)(?=\()/g, (w) => { if (TABLE[w] || w === '무효로 한다') { n++; return TABLE[w]; } unknown.push(`${r.id}: ${w}(`); return w; });
    const m = s.match(/([가-힣]+다)([.)]*)$/);
    if (!m) return s;
    const w = m[1];
    const rep = TABLE[w] ?? (/다$/.test(w) ? null : w);
    if (rep == null) { unknown.push(`${r.id}: ${w}`); return s; }
    n++;
    return s.slice(0, s.length - m[0].length) + rep + m[2];
  });
  const t = out.join(' ');
  if (t !== r.text) { changed.push(`${r.id}: ${r.text}  →  ${t}`); r.text = t; }
}
console.log('변환 문장', n, '| 모르는 어미', unknown);
console.log(changed.join('\n'));
if (!DRY && !unknown.length) fs.writeFileSync(F, JSON.stringify(j, null, 2) + '\n');
