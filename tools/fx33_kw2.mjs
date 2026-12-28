// FX33 일회용(멱등): 용어집 forms 의 '저주 소멸' 표기를 새 면 문구('손의 저주 코인 n장 소멸')로.
import fs from 'node:fs';
const f = 'data/v2/glossary.json';
let s = fs.readFileSync(f, 'utf8');
const a = '"저주 소멸(면 텍스트: 손·판의 저주 코인이 사라짐)"';
const b = '"손의 저주 코인 n장 소멸(면 조건 칸: 손의 저주 코인 n장이 이번 전투에서 사라지고 그 뒤 효과, 없으면 or 뒤 효과)"';
const c = '"forms": ["소멸(면 텍스트: 이 코인 자신)", "손에서 코인 n장 소멸", "저주 소멸", "소멸 더미"]';
const d = '"forms": ["소멸(면 텍스트: 이 코인 자신)", "손에서 코인 n장 소멸", "손의 저주 코인 n장 소멸", "소멸 더미"]';
if (s.includes(a)) s = s.replace(a, b);
if (s.includes(c)) s = s.replace(c, d);
fs.writeFileSync(f, s);
console.log('ok');
