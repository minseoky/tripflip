// FX31: data/v2/keywords.json 의 상태·지속 키워드 short/long 을 3요소(효과 · 지속/감소 · 상한) 틀로 재작성하고,
// src/shared/v2/keywords.js 의 내장 복사본(KEYWORDS_JSON)도 같은 내용으로 맞춘다. 멱등.
import fs from 'node:fs';

const ROOT = new URL('../../', import.meta.url);
const P = (f) => new URL(f, ROOT);

const TEXT = {
  strength: ['피해 +1/겹 · 안 줄어듦', '공격 1타마다 피해가 겹 수만큼 더해져요(힘 2면 +2). 전투 동안 줄지 않아요. 전투가 끝나면 사라져요.'],
  weak: ['주는 피해·방어 ×0.75 · 턴마다 −1', '약화된 쪽의 피해·방어가 겹과 상관없이 ×0.75가 돼요. 내 턴이 끝날 때(적은 행동한 뒤) 1겹 줄어요. 전투가 끝나면 사라져요.'],
  vulnerable: ['받는 피해 ×1.5 · 턴마다 −1', '취약한 쪽이 받는 공격 피해가 ×1.5가 돼요(겹이 많아도 같아요). 내 턴이 끝날 때(적은 행동한 뒤) 1겹 줄어요. 전투가 끝나면 사라져요.'],
  melt: ['턴 시작 체력 −겹수 · 매번 −1', '턴 시작마다 겹 수만큼 체력을 잃고 1겹 줄어요(−3, −2, −1). 방어로 막을 수 없어요. 전투가 끝나면 사라져요.'],
  spikes: ['맞으면 겹수만큼 되갚음 · 안 줄어듦', '맞을 때마다 겹 수만큼 피해를 돌려줘요(2겹에 3번 맞으면 6). 전투 동안 줄지 않아요. 전투가 끝나면 사라져요.'],
  blessed: ['앞면 +10%p/겹 · 턴마다 −1', '겹마다 앞면 확률이 +10%p 올라요(60% 코인에 3겹이면 90%). 내 턴이 끝날 때마다 1겹 줄고, 전투가 끝나면 사라져요. 확률은 5~95%, 최대 6겹.'],
  jinx: ['앞면 −10%p/겹 · 턴마다 −1', '겹마다 앞면 확률이 −10%p 내려가요(60% 코인에 2겹이면 40%). 내 턴이 끝날 때마다 1겹 줄고, 전투가 끝나면 사라져요. 확률은 5~95%, 최대 6겹.'],
  ember: ['턴 시작 열기 +1/겹 · 턴마다 −1', '겹 수만큼 턴 시작 열기가 더 올라 있어요(불씨 2면 +2). 내 턴이 끝날 때마다 1겹 줄고, 전투가 끝나면 사라져요. 최대 5겹.'],
  heat: [null, '던질 때마다 면에 적힌 만큼 올라요. 열기가 높을수록 정산이 세지고 터질 확률도 커져요. 턴이 바뀌면 3 줄어서 8이 5가 돼요. 최대 10.'],
  block: [null, '받는 피해를 먼저 막아 줘요. 턴이 바뀌면 사라져요. 방어 유지 효과가 있으면 그 비율만큼만 남아요.'],
  jackpot: [null, '아주 가끔 코인이 옆으로 서요(기본 2%). 앞면과 뒷면 효과가 둘 다 나오고, 열기는 오르지 않아요.'],
  table: [null, '던진 코인이 정산 때까지 놓이는 곳이에요. 최대 10장이에요. 정산하면 효과를 내고 비워지고, 터지면 모두 사라져요.'],
  streak: [null, '판 위에서 같은 면이 이어진 수예요. 잭팟은 어느 면과도 이어져요. 정산하거나 터져 판이 비면 처음부터예요. 연속이 필요한 코인과 유물에만 쓰여요.'],
  oneshot: [null, '한 번 쓰면 이번 전투에서 사라져요. 다음 전투에는 다시 돌아와요.'],
  clone: [null, '이번 전투 동안 같은 면의 복제 코인이 판 위에 한 장 더 놓여요. 열기는 오르지 않고, 정산하면 사라져요(주머니엔 남지 않아요). 던질 때 나오는 효과(복제 등)는 다시 내지 않아요.'],
  mult: [null, '열기에 따라 정해지는 정산 배수예요(열기 10에서 ×3이 최대). 피해에만 곱해지고 방어와 회복은 그대로예요.'],
};

const kwPath = P('data/v2/keywords.json');
const kw = JSON.parse(fs.readFileSync(kwPath, 'utf8'));
for (const k of kw.keywords) {
  const t = TEXT[k.id];
  if (!t) continue;
  if (t[0]) k.short = t[0];
  k.long = t[1];
}
kw._doc = kw._doc.replace('long = 1~2문장(변수 n 금지)', 'long = 1~3문장(변수 n 금지; 상태·지속 키워드는 효과(겹당) · 지속/감소 · 상한 3요소, FX31)');
fs.writeFileSync(kwPath, `${JSON.stringify(kw, null, 2)}\n`);

// 내장 복사본 동기화: `const KEYWORDS_JSON = {...};` 블록 교체
const jsPath = P('src/shared/v2/keywords.js');
const src = fs.readFileSync(jsPath, 'utf8');
const start = src.indexOf('const KEYWORDS_JSON = ');
const end = src.indexOf('const HELP_JSON = ');
if (start < 0 || end < 0) throw new Error('KEYWORDS_JSON 블록을 못 찾음');
const block = `const KEYWORDS_JSON = ${JSON.stringify(kw, null, 2)};\n`;
fs.writeFileSync(jsPath, src.slice(0, start) + block + src.slice(end));
console.log('ok', kw.keywords.length);
