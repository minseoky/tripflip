// UIQ2: 새 에셋(보스 far 변형 4 + 막 프레임 8 + 허브 배경 3)을 data/assets_manifest.json 에 멱등으로 등록한다. 읽고 바로 쓴다(병렬 편집 창 최소화).
// usage: node tools/uiq2_manifest.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = path.join(root, 'data/assets_manifest.json');
const NEW = [];
for (const [slug, desc] of [['act1_boss', '1막 보스 — 산성 달(far 변형)'], ['act2_boss', '2막 보스 — 밤 사막(far 변형)'], ['act3_boss', '3막 보스 — 역광 유리(far 변형)'], ['act4_boss', '최종막 보스 — 하우스(far 변형)']]) {
  NEW.push({ id: `bg_${slug}_far`, kind: 'bg', group: 'bg', size: '640x360', w: 640, h: 360, frames: 1, source: 'code', desc, file: `assets/bg/bg_${slug}_far.png`, status: 'todo' });
}
NEW.push({ id: 'bg_hub_far', kind: 'bg', group: 'bg', size: '640x360', w: 640, h: 360, frames: 1, source: 'code', desc: '허브·메타(UIQ2) — bg_title 색상 회전 변형(회청 만다라 + 라임·시안 버섯)', file: 'assets/bg/bg_hub_far.png', status: 'todo' });
NEW.push({ id: 'bg_hub_mid', kind: 'bg', group: 'bg', size: '640x360', w: 640, h: 360, frames: 1, source: 'code', desc: '허브·메타(UIQ2) — bg_title 색상 회전 변형', file: 'assets/bg/bg_hub_mid.png', status: 'todo' });
NEW.push({ id: 'bg_hub_loop', kind: 'bg', group: 'bg', size: '388x360', w: 388, h: 360, frames: 64, source: 'code', desc: '허브 far 루프 시트(bg_title_loop 색상 회전, 8fps 64프레임)', file: 'assets/bg/bg_hub_loop.png', status: 'todo' });
const FR = { gold: '2막·최종막 일반 / 1막 정예 금테', lime: '1막 보스', plum: '2막 정예', nightcy: '2막 보스', cyan: '3막 일반', ember: '3막 정예', magenta: '3막 보스', mauve: '허브·메타 중립' };
for (const [tag, d] of Object.entries(FR)) NEW.push({ id: `ui_frame_act_${tag}`, kind: 'ui', group: 'ui', size: '24x24', w: 24, h: 24, frames: 1, source: 'code', desc: `막 프레임(UIQ2) — ${d}`, file: `assets/ui/ui_frame_act_${tag}.png`, status: 'todo' });

const m = JSON.parse(fs.readFileSync(file, 'utf8'));
const have = new Set(m.assets.map((a) => a.id));
let added = 0;
for (const a of NEW) {
  if (have.has(a.id)) continue;
  const at = m.assets.findLastIndex((x) => x.kind === a.kind);
  m.assets.splice(at + 1, 0, a);
  added++;
}
if (added) {
  const s = m.summary;
  s.total = m.assets.length;
  const cnt = (key) => m.assets.reduce((o, a) => { o[a[key]] = (o[a[key]] || 0) + 1; return o; }, {});
  s.by_kind = cnt('kind'); s.by_group = cnt('group'); s.by_source = cnt('source');
  fs.writeFileSync(file, JSON.stringify(m, null, 2) + '\n');
}
console.log('added', added, 'total', m.assets.length);
