// FX16-8/9: data/v2 의 v1 폐기어(이름·flavor·이벤트 문구)를 v2 낱말로 바꾸고, 적·보스 카드의 징크스 줄을 쉬운 말로 바꾼다. ID·아트·수치는 그대로.
// usage: node tools/fx16_rename.mjs          (제자리 수정, 바뀐 건수 출력. 다시 돌려도 결과가 같다)
import fs from 'node:fs';

const NAMES = [
  ['트립 캔디', '식힘 캔디'], ['트립을 끊는', '열기를 끊는'],
  ['모조 소다', '뽑기 소다'], ['탄산이 빠지면 그냥 모조다. 모조는 원래 빠진 탄산이다.', '탄산이 빠지면 그냥 설탕물이다. 설탕물은 원래 빠진 탄산이다.'],
  ['예지 렌즈', '축복 렌즈'],
  ['콜 토큰', '뽑기 토큰'], ['콜 반지', '뽑기 반지'], ['콜 카드', '뽑기 카드'],
  ['모조 단지', '뽑기 단지'], ['단지 안에 모조가 가득하다', '단지 안에 코인이 가득하다'], ['모조 콩', '뽑기 콩'],
  ['트립 보험 증서', '터짐 보험 증서'], ['배드 트립 배터리', '터짐 배터리'],
  ['가장자리 줄칼', '잭팟 줄칼'], ['황금 가장자리', '황금 잭팟'], ['가장자리 연마기', '잭팟 연마기'], ['가장자리 왕관', '잭팟 왕관'], ['무딘 가장자리', '무딘 잭팟'],
  ['가장자리는 세 배로 오류다', '잭팟은 세 배로 오류다'], ['절반은 가장자리로 서고', '절반은 잭팟으로 서고'], ['두꺼우면 가장자리로 선다', '두꺼우면 옆으로 선다'],
  ['가장자리를 보면 5 피해로', '잭팟을 보면 5 피해로'], ['잭팟은 하우스 것이지만, 배드 트립은 네 것이지', '잭팟은 하우스 것이지만, 터짐은 네 것이지'],
  ['배드 바이브', '나쁜 기운'],
  ['배드 트립의 기억', '터짐의 기억'], ['네가 처음 배드 트립을 겪던 밤', '네가 처음 터지던 밤'], ['배드 트립', '터짐'],
  ['‘트립’ 하고 소리 낸다', '‘째깍’ 하고 소리 낸다'], ['네 트립 색이', '네 열기 색이'], ['트립이 슬쩍', '열기가 슬쩍'], ['트립도 더 들어간다', '열기도 더 들어간다'],
  ['공명기', '울림통'], ['뜨거운 공명', '뜨거운 연속'], ['테이블 끝의 공명을 본다', '판 끝의 연속을 본다'], ['착지한 순간의 공명 수만큼', '착지한 순간의 연속 수만큼'],
  ['오버도즈', '과복용'],
];
const TEXT_KEYS = new Set(['name', 'flavor', 'text', 'label', 'quote', 'resultText', 'mechanic', 'long', 'note']);
const VIBE_RE = /징크스 (\d+)/g;
const pct = (n) => Number(n) * 10;
const plainJinx = (s) => s.replace(VIBE_RE, (m, n) => `내 앞면 확률 −${pct(n)}%p`);

let changed = 0;
const swap = (s) => { let t = s; for (const [a, b] of NAMES) t = t.split(a).join(b); if (t !== s) changed++; return t; };

function walk(v, key, inVibe) {
  if (typeof v === 'string') {
    let t = TEXT_KEYS.has(key) || key === '' ? swap(v) : v;
    if (inVibe && key === 'text') { const u = plainJinx(t); if (u !== t) changed++; t = u; }
    return t;
  }
  if (Array.isArray(v)) return v.map((x) => walk(x, key, inVibe));
  if (v && typeof v === 'object') {
    const out = {};
    for (const [k, x] of Object.entries(v)) out[k] = walk(x, k, inVibe || k === 'vibe');
    return out;
  }
  return v;
}

for (const f of ['coins', 'items', 'relics', 'events', 'enemies', 'bosses', 'achievements', 'acts', 'tips']) {
  const p = `data/v2/${f}.json`;
  const src = JSON.parse(fs.readFileSync(p, 'utf8'));
  const out = walk(src, '', false);
  fs.writeFileSync(p, `${JSON.stringify(out, null, 2)}\n`);
}
for (const f of ['text_resolved', 'manual_resolved']) {
  const p = `data/v2/${f}.json`;
  const raw = fs.readFileSync(p, 'utf8');
  let t = raw;
  for (const [a, b] of NAMES) t = t.split(a).join(b);
  if (t !== raw) { fs.writeFileSync(p, t); changed++; }
}
console.log('changed strings:', changed);
