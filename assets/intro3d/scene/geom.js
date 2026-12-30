// 로우폴리 지오메트리 빌더 — 인덱스 없는 삼각형 + 면 단위 정점색(면마다 명도 ±var 시드 흔들림).
import * as THREE from 'three';

export class Builder {
  constructor(rng, variation = 0.05) {
    this.pos = [];
    this.col = [];
    this.rng = rng;
    this.variation = variation;
    this.m = new THREE.Matrix4();
    this.stack = [];
  }
  push(m) { this.stack.push(this.m.clone()); this.m = this.m.clone().multiply(m); return this; }
  pop() { this.m = this.stack.pop(); return this; }
  _v(p) { const v = new THREE.Vector3(p[0], p[1], p[2]).applyMatrix4(this.m); return v; }
  _c(hex, vary) {
    const c = new THREE.Color(hex);
    const k = 1 + (this.rng() - 0.5) * 2 * (vary ?? this.variation);
    return [c.r * k, c.g * k, c.b * k];
  }
  tri(a, b, c, hex, vary) {
    const col = this._c(hex, vary);
    for (const p of [a, b, c]) {
      const v = this._v(p);
      this.pos.push(v.x, v.y, v.z);
      this.col.push(col[0], col[1], col[2]);
    }
  }
  quad(a, b, c, d, hex, vary) {
    // 한 면은 같은 색(두 삼각형이 같은 흔들림을 쓰도록 미리 뽑는다)
    const col = this._c(hex, vary);
    for (const p of [a, b, c, a, c, d]) {
      const v = this._v(p);
      this.pos.push(v.x, v.y, v.z);
      this.col.push(col[0], col[1], col[2]);
    }
  }
  // 축 정렬 상자(center, size), faces 로 면 생략 가능: {top:false,...}
  box(center, size, hex, faces = {}, vary) {
    const [cx, cy, cz] = center, [sx, sy, sz] = size.map((s) => s / 2);
    const P = (x, y, z) => [cx + x * sx, cy + y * sy, cz + z * sz];
    const f = (name, a, b, c, d) => { if (faces[name] !== false) this.quad(a, b, c, d, faces[name + 'Color'] ?? hex, vary); };
    f('front', P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1));
    f('back', P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1));
    f('left', P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1));
    f('right', P(1, -1, 1), P(1, -1, -1), P(1, 1, -1), P(1, 1, 1));
    f('top', P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1));
    f('bottom', P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1));
  }
  // 회전체: profile = [[r, y], ...] 아래→위, sides 각, 위·아래 뚜껑
  lathe(profile, sides, hex, { capTop = true, capBottom = true, phase = 0, jitter = 0, colors = null } = {}) {
    const ring = (r, y, j) => {
      const out = [];
      for (let i = 0; i < sides; i++) {
        const a = phase + (i / sides) * Math.PI * 2;
        const rr = r * (1 + (jitter ? (this.rng() - 0.5) * jitter : 0));
        out.push([Math.cos(a) * rr, y, -Math.sin(a) * rr]);
      }
      return out;
    };
    const rings = profile.map(([r, y]) => ring(r, y));
    for (let k = 0; k < rings.length - 1; k++) {
      const A = rings[k], B = rings[k + 1];
      const h = colors ? colors[k] : hex;
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        this.quad(A[i], A[j], B[j], B[i], h);
      }
    }
    if (capTop) {
      const T = rings[rings.length - 1], y = profile[profile.length - 1][1];
      const h = colors ? colors[colors.length - 1] : hex;
      for (let i = 0; i < sides; i++) this.tri([0, y, 0], T[i], T[(i + 1) % sides], h);
    }
    if (capBottom) {
      const Bt = rings[0], y = profile[0][1];
      for (let i = 0; i < sides; i++) this.tri([0, y, 0], Bt[(i + 1) % sides], Bt[i], colors ? colors[0] : hex);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

export const M = {
  t: (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z),
  ry: (a) => new THREE.Matrix4().makeRotationY(a),
  rx: (a) => new THREE.Matrix4().makeRotationX(a),
  rz: (a) => new THREE.Matrix4().makeRotationZ(a),
  s: (x, y, z) => new THREE.Matrix4().makeScale(x, y ?? x, z ?? x),
};
