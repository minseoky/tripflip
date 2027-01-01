// INTRO4A 임시: glb JSON 청크 요약(노드·스킨·메시·정점수). usage: node _4a_glbinfo.mjs file.glb
import fs from 'node:fs';
const b = fs.readFileSync(process.argv[2]);
const len = b.readUInt32LE(12);
const j = JSON.parse(b.slice(20, 20 + len).toString('utf8'));
console.log('asset', JSON.stringify(j.asset));
console.log('nodes', j.nodes?.length, 'meshes', j.meshes?.length, 'skins', j.skins?.length, 'anims', j.animations?.length ?? 0, 'materials', j.materials?.length, 'textures', j.textures?.length ?? 0);
for (const m of j.meshes || []) {
  for (const p of m.primitives) {
    const pos = j.accessors[p.attributes.POSITION];
    const idx = p.indices != null ? j.accessors[p.indices].count : pos.count;
    console.log('mesh', m.name, 'verts', pos.count, 'tris', idx / 3, 'attrs', Object.keys(p.attributes).join(','), 'min', pos.min, 'max', pos.max);
  }
}
for (const s of j.skins || []) console.log('skin joints', s.joints.length, s.joints.map(i => j.nodes[i].name).join(' '));
for (const m of j.materials || []) console.log('mat', JSON.stringify(m));
if (process.argv[3]) console.log(JSON.stringify(j.nodes.map(n => [n.name, n.translation, n.rotation, n.children]).slice(0, 40)));
