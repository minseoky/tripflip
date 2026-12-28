// FX33 일회용(멱등): 키워드 clone 의 범위 문구(이번 전투)·용어집 forms 갱신.
import fs from 'node:fs';
const OLD_SHORT = '"short": "판 위에 코인이 하나 더"';
const NEW_SHORT = '"short": "이번 전투 · 판 위에 한 장 더"';
const OLD_LONG = '"long": "같은 면의 복제 코인이 판에 놓여요. 복제 코인은 열기를 올리지 않아요. 정산하면 사라져요."';
const NEW_LONG = '"long": "이번 전투 동안 같은 면의 복제 코인이 판 위에 한 장 더 놓여요. 열기는 오르지 않고, 정산하면 사라져요(주머니엔 남지 않아요). 던질 때 나오는 효과(복제 등)는 다시 내지 않아요."';
for (const f of ['data/v2/keywords.json', 'src/shared/v2/keywords.js']) {
  const s = fs.readFileSync(f, 'utf8');
  if (!s.includes(OLD_SHORT) && !s.includes(NEW_SHORT)) { console.log('MISS', f); continue; }
  fs.writeFileSync(f, s.replace(OLD_SHORT, NEW_SHORT).replace(OLD_LONG, NEW_LONG));
  console.log('ok', f);
}
{
  const f = 'tools/fx31/apply_keywords.mjs';
  const s = fs.readFileSync(f, 'utf8');
  fs.writeFileSync(f, s.replace("'같은 면의 복제 코인이 판에 놓여요. 복제 코인은 열기를 올리지 않아요. 정산하면 사라져요.'", "'이번 전투 동안 같은 면의 복제 코인이 판 위에 한 장 더 놓여요. 열기는 오르지 않고, 정산하면 사라져요(주머니엔 남지 않아요). 던질 때 나오는 효과(복제 등)는 다시 내지 않아요.'"));
}
{
  const f = 'data/v2/glossary.json';
  const s = fs.readFileSync(f, 'utf8');
  fs.writeFileSync(f, s.replace('"def": "같은 면의 복제 코인을 판에 놓는 효과.", "forms": ["자신 복제", "직전 코인 복제"]', '"def": "이번 전투 동안 같은 면의 복제 코인을 판 위에 한 장 더 놓는 효과(정산하면 사라짐).", "forms": ["이 코인 복제", "직전 코인 복제"]'));
}
