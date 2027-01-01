// INTRO4A 임시: timeline handPoses 이름·관절각 출력
import fs from 'node:fs';
const t = JSON.parse(fs.readFileSync(new URL('../../assets/intro3d/timeline.json', import.meta.url)));
t.handPoses.forEach((p, i) => console.log(i, p.name, JSON.stringify(p.fingers)));
console.log('handRestPose', t.handRestPose);
