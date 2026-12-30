// INTRO3A 가드 변형 timeline 생성: 새 자산의 손 접촉 경로를 기존 가드(collision_check·rig_check)로 돌려 보기 위한 사본.
//   bag_hold.json   — S3 히어로 손(spike 210–225, 녹기 전)을 hold_bag 포즈로 바꾸고 bag.held = 1 (C4 끝 상태와 같은 자세)
//   pinch_bc.json   — 프레임 0–9 candy_b 집기 자세 고정, 10–19 candy_c 집기 자세 고정(candy_pinch.js 값, candies[] 두 알)
// usage: node --import ./tools/intro3d/test/register.mjs tools/intro3d/intro3a_guard_variants.mjs
//   → out/intro3/assets/guard/*.json, 이어서 collision_check.mjs --timeline <파일> --frames a-b
import fs from 'node:fs';
import { CANDY_PINCH } from '../../assets/intro3d/scene/candy_pinch.js';

const base = JSON.parse(fs.readFileSync('assets/intro3d/timeline.json', 'utf8'));
const outDir = 'out/intro3/assets/guard';
fs.mkdirSync(outDir, { recursive: true });
const idx = (name) => base.handPoses.findIndex((p) => p.name === name);

// ① 봉지 쥔 히어로 손
{
  const tl = structuredClone(base);
  const k = tl.tracks['hand.pose'].keys;
  tl.tracks['hand.pose'] = { interp: 'step', keys: [[0, k[0][1]], [210, idx('hold_bag')], [226, idx('hold_bag')]] };
  tl.tracks['bag.held'] = { interp: 'step', keys: [[0, 0], [210, 1]] };
  fs.writeFileSync(`${outDir}/bag_hold.json`, JSON.stringify(tl));
}
// ② 캔디 b·c 집기 자세(프레임 구간마다 상수)
{
  const tl = structuredClone(base);
  const b = CANDY_PINCH.candy_b, c = CANDY_PINCH.candy_c;
  const two = (vb, vc) => ({ interp: 'step', keys: [[0, vb], [10, vc]] });
  Object.assign(tl.tracks, {
    'hand.visible': { interp: 'step', keys: [[0, 1]] }, 'handL.visible': { interp: 'step', keys: [[0, 0]] },
    'hand.wrist': two(b.wrist, c.wrist), 'hand.shoulder': two(b.shoulder, c.shoulder), 'hand.pole': two(b.pole, c.pole),
    'hand.pron': two(b.pron, c.pron), 'hand.flex': two(b.flex, c.flex), 'hand.dev': two(b.dev, c.dev),
    'hand.pose': two(idx('pinch_b'), idx('pinch_c')), 'hand.tremor': { interp: 'step', keys: [[0, 0]] },
    'hand.melt': { interp: 'step', keys: [[0, 0]] },
  });
  tl.candies = [
    { id: 'candy_pick', attachFrame: 0, hideFrame: 0, align: { range: [-10, -5] } },
    { id: 'candy_b', attachFrame: 5, hideFrame: 10, align: { range: [0, 9] } },
    { id: 'candy_c', attachFrame: 15, hideFrame: 20, align: { range: [10, 19] } },
  ];
  tl.drips = [];
  fs.writeFileSync(`${outDir}/pinch_bc.json`, JSON.stringify(tl));
}
console.log('wrote', fs.readdirSync(outDir));
