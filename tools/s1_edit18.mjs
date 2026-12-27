import fs from 'node:fs';
const f = 'tools/smoke_k12.py';
let s = fs.readFileSync(f, 'utf8');
const rep = (a, b) => { if (!s.includes(a)) throw new Error('missing: ' + a.slice(0, 50)); s = s.replace(a, () => b); };
rep(", {'t': 'intent', 'instId': 'e0', 'view': {'icon': 'attack', 'hidden': False, 'vibe': False}}]\nIDS = ['bust', 'cashout', 'intent']", "]  # 적 의도 카드는 실제 전투 시작 사건이 이미 띄우므로 여기선 제외\nIDS = ['bust', 'cashout']");
rep("새 개념 3개 → 1장만", "새 개념 2개 → 1장만");
fs.writeFileSync(f, s);
