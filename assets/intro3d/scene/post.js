// INTRO1 포스트 — 전부 전체화면 삼각형 패스(EffectComposer 미사용, 엔진 이식 쉬움).
// 순서: [장면 HDR(MSAA)] + [잔상 2장(반해상도)] → 블룸(1/4·1/8) → 합성(렌즈 휨·색수차·잔상·그레이딩·톤매핑·비네트·sRGB)
//      → 픽셀화·팔레트 양자화(논리 격자 박스 필터 + 4×4 Bayer) → 캔버스.
import * as THREE from 'three';

const FS_VERT = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const BRIGHT = /* glsl */`
uniform sampler2D tSrc; uniform float uThresh; varying vec2 vUv;
void main() {
  vec3 c = texture2D(tSrc, vUv).rgb;
  float l = max(c.r, max(c.g, c.b));
  gl_FragColor = vec4(c * smoothstep(uThresh, uThresh * 1.8, l), 1.0);
}`;

const BLUR = /* glsl */`
uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;
void main() {
  vec3 c = texture2D(tSrc, vUv).rgb * 0.2270270;
  c += texture2D(tSrc, vUv + uDir * 1.3846154).rgb * 0.3162162;
  c += texture2D(tSrc, vUv - uDir * 1.3846154).rgb * 0.3162162;
  c += texture2D(tSrc, vUv + uDir * 3.2307692).rgb * 0.0702703;
  c += texture2D(tSrc, vUv - uDir * 3.2307692).rgb * 0.0702703;
  gl_FragColor = vec4(c, 1.0);
}`;

const COMPOSITE = /* glsl */`
uniform sampler2D tMain; uniform sampler2D tG1; uniform sampler2D tG2;
uniform sampler2D tB1; uniform sampler2D tB2;
uniform vec2 uRes;
uniform float uExposure, uSat, uCA, uLens, uGhost, uVignette, uSplit, uHue, uBloom, uContrast;
uniform vec3 uTint;
uniform float uBlink;   // INTRO3B 눈꺼풀(0 = 뜸, 1 = 감음 — 검정). 위 눈꺼풀이 더 많이 내려오는 곡선 가장자리
varying vec2 vUv;

// 슈퍼샘플 축소: 출력 1px 안의 4점(±¼px) 쌍선형 평균 = 대략 박스 필터(장면 RT 는 출력의 ss 배)
vec3 sampleMain(vec2 uv) {
  vec2 q = 0.25 / uRes;
  return 0.25 * (texture2D(tMain, uv + vec2(-q.x, -q.y)).rgb + texture2D(tMain, uv + vec2(q.x, -q.y)).rgb
               + texture2D(tMain, uv + vec2(-q.x, q.y)).rgb + texture2D(tMain, uv + vec2(q.x, q.y)).rgb);
}
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
vec3 hueRot(vec3 c, float a) {
  const mat3 toY = mat3(0.299, 0.596, 0.211, 0.587, -0.274, -0.523, 0.114, -0.322, 0.312);
  const mat3 toR = mat3(1.0, 1.0, 1.0, 0.956, -0.272, -1.106, 0.621, -0.647, 1.703);
  vec3 y = toY * c; float h = atan(y.z, y.y) + a; float ch = length(y.yz);
  return toR * vec3(y.x, ch * cos(h), ch * sin(h));
}

void main() {
  vec2 asp = vec2(uRes.x / uRes.y, 1.0);
  vec2 d = (vUv - 0.5) * asp;
  float r2 = dot(d, d);
  vec2 uv = 0.5 + d * (1.0 + uLens * r2) / asp;            // 배럴 휨
  vec2 dir = d / max(sqrt(r2), 1e-4) / asp;
  vec2 off = dir * uCA / 1080.0 * (0.25 + 1.6 * r2);         // 색수차: 1080 기준 px, 가장자리로 갈수록
  vec3 c;
  c.r = sampleMain(uv + off).r;
  c.g = sampleMain(uv).g;
  c.b = sampleMain(uv - off).b;
  if (uGhost > 0.0) {
    vec3 g1 = texture2D(tG1, uv + off * 2.0).rgb;
    vec3 g2 = texture2D(tG2, uv - off * 2.0).rgb;
    c = c * (1.0 - 0.32 * uGhost) + uGhost * (g1 * vec3(0.30, 0.95, 1.05) * 0.36 + g2 * vec3(1.10, 0.62, 0.20) * 0.30);
  }
  c += uBloom * (texture2D(tB1, uv).rgb * 0.6 + texture2D(tB2, uv).rgb * 0.8);
  c *= uExposure * uTint;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uSat);
  // 분할 톤: 어두운 곳 시안, 중간 마젠타, 밝은 곳 앰버(보라 일변도 방지 — 셋을 나눈다)
  if (uSplit > 0.0) {
    float ls = l / (l + 0.25);
    vec3 sh = vec3(0.0, 0.55, 0.75), md = vec3(0.85, 0.15, 0.55), hi = vec3(1.0, 0.62, 0.12);
    vec3 tone = mix(mix(sh, md, smoothstep(0.1, 0.45, ls)), hi, smoothstep(0.45, 0.85, ls));
    c = mix(c, tone * (l * 1.25 + 0.01), uSplit * 0.55);
  }
  if (uHue != 0.0) c = hueRot(c, uHue);
  c = max(c, 0.0);
  c = aces(c);
  c = pow(c, vec3(uContrast));
  float vig = 1.0 - uVignette * smoothstep(0.35, 1.15, sqrt(r2) * 1.25);
  c *= vig;
  if (uBlink > 0.0) {
    float bx = 1.0 - (2.0 * vUv.x - 1.0) * (2.0 * vUv.x - 1.0);       // 가운데가 더 덮이는 눈꺼풀 곡선
    float top = 1.0 - uBlink * (0.62 + 0.10 * bx);                     // 위 눈꺼풀 가장자리(uv.y)
    float bot = uBlink * (0.40 + 0.06 * bx);                           // 아래 눈꺼풀 가장자리
    float open = step(bot, vUv.y) * step(vUv.y, top);
    c *= uBlink >= 0.999 ? 0.0 : open;
  }
  gl_FragColor = vec4(toSRGB(clamp(c, 0.0, 1.0)), 1.0);
}`;

// 팔레트(trip32, sRGB) — tools/uiq0_palette.mjs 와 같은 32색
export const TRIP32 = ['#05030f', '#120a2a', '#1d1446', '#2a1f6b', '#3b2d8f', '#4a1a5c', '#2b0f3a', '#7a1f6e', '#c92c9a', '#ff4fd8', '#ffa6ec', '#0f5a7a', '#1aa0c8', '#34f0ff', '#9af6ff', '#2a6a1f', '#5fbf1e', '#a4f52a', '#d9ff85', '#7a4fe0', '#a673ff', '#cfb5ff', '#8a2a1a', '#e0501e', '#ff8a3a', '#ffc48a', '#d9a01a', '#ffe03a', '#fff7b0', '#5a5478', '#9a93b8', '#f2eefa'];

const PIXEL = /* glsl */`
uniform sampler2D tSrc;
uniform vec2 uRes;        // 출력 px
uniform vec2 uGrid;       // 논리 격자(예 640×360). uRes 와 같으면 픽셀화 없음
uniform float uPalMix;    // 0..1 팔레트 양자화 혼합
uniform float uDither;    // Bayer 진폭(0..1, 팔레트 간격 비율)
uniform vec3 uPal[32];
uniform float uK;         // INTRO2 lofi: 내부 픽셀 하나의 출력 px 크기(정수, 1 = 끔)
uniform float uScan;      // INTRO2 lofi ④: 스캔라인(내부 픽셀 행의 마지막 출력 행을 어둡게, 시간 불변)
// INTRO3C 글림 스프라이트 덮기(게임 논리 격자 uLog 칸 단위, 아틀라스 128×64 — arrival.js glimAtlasData). 그레이딩·팔레트 뒤라 픽셀이 원본과 같다
uniform sampler2D uSprTex;
uniform float uSprOn, uSprView, uSprFill;
uniform vec3 uSprRect;    // 좌상단 칸 x0, y0(위 원점), 텍셀당 칸
uniform vec3 uSprSil;     // 실루엣 색(sRGB)
uniform vec2 uLog;
varying vec2 vUv;

float bayer4(vec2 p) {
  int x = int(mod(p.x, 4.0)), y = int(mod(p.y, 4.0));
  int i = x + y * 4;
  int b[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  return (float(b[i]) + 0.5) / 16.0;
}
vec3 oklab(vec3 c) {   // sRGB(감마) → OKLab
  vec3 l = mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
  float L = 0.4122214708 * l.r + 0.5363325363 * l.g + 0.0514459929 * l.b;
  float M = 0.2119034982 * l.r + 0.6806995451 * l.g + 0.1073969566 * l.b;
  float S = 0.0883024619 * l.r + 0.2817188376 * l.g + 0.6299787005 * l.b;
  L = pow(L, 1.0 / 3.0); M = pow(M, 1.0 / 3.0); S = pow(S, 1.0 / 3.0);
  return vec3(0.2104542553 * L + 0.7936177850 * M - 0.0040720468 * S,
              1.9779984951 * L - 2.4285922050 * M + 0.4505937099 * S,
              0.0259040371 * L + 0.7827717662 * M - 0.8086757660 * S);
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
  vec2 frag = vUv * uRes;
  vec3 c;
  vec2 cell;
  if (uGrid.x < uRes.x - 0.5) {
    vec2 cs = uRes / uGrid;                 // 칸 크기(출력 px, 실수 가능)
    cell = floor(frag / cs);
    vec2 o = cell * cs;
    c = vec3(0.0);
    for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) {
      vec2 p = o + (vec2(float(i), float(j)) + 0.5) / 4.0 * cs;
      c += texture2D(tSrc, p / uRes).rgb;
    }
    c /= 16.0;
  } else {
    cell = floor(frag);
    c = texture2D(tSrc, vUv).rgb;
  }
  if (uPalMix > 0.0) {
    vec3 cd = c + (bayer4(cell) - 0.5) * uDither * 0.09;
    vec3 q = oklab(clamp(cd, 0.0, 1.0));
    float best = 1e9; vec3 bc = c;
    for (int k = 0; k < 32; k++) {
      vec3 e = oklab(uPal[k]) - q;
      float dd = dot(e, e * vec3(1.0, 0.8, 0.8));
      if (dd < best) { best = dd; bc = uPal[k]; }
    }
    c = mix(c, bc, uPalMix);
  }
  // 고정(시간 불변) 미세 디더: 8비트 밴딩 완화, 칸 좌표 기준이라 프레임마다 같다
  if (uPalMix < 0.999 && uK < 1.5) c += (hash(cell) - 0.5) / 255.0;
  if (uScan > 0.0 && uK > 1.5) {
    float row = mod(floor(frag.y), uK);
    c *= 1.0 - uScan * step(uK - 1.5, row);   // 내부 픽셀 행마다 출력 1행(GL 아래 원점 기준 맨 위 행)
  }
  if (uSprOn > 0.5) {
    vec2 lg = floor(vUv * uLog);
    vec2 t = floor((vec2(lg.x, uLog.y - 1.0 - lg.y) - uSprRect.xy) / uSprRect.z);
    if (t.x >= 0.0 && t.y >= 0.0 && t.x < 64.0 && t.y < 64.0) {
      vec4 tx = texelFetch(uSprTex, ivec2(int(t.x) + int(uSprView) * 64, int(t.y)), 0);
      float a = floor(tx.a * 255.0 + 0.5);
      if (a > 0.5) c = (uSprFill + 1e-4 >= (a - 1.0) / 10.0) ? tx.rgb : uSprSil;
    }
  }
  gl_FragColor = vec4(c, 1.0);
}`;

// INTRO2 lofi ③④: 내부 해상도에서 ordered dither(Bayer 4×4, 내부 픽셀 고정) + 색 깊이 양자화 + 그레인(프레임 시드 해시, 결정적)
const LOFI = /* glsl */`
uniform sampler2D tSrc;
uniform vec2 uRes;      // 내부 해상도
uniform float uLevels;  // 2^bits - 1 (31 = 5bit)
uniform float uQuant;   // 0..1 양자화 혼합
uniform float uGrain;   // 그레인 진폭(0..1 색 단위, ±/2)
uniform float uFrame;
uniform float uDith;    // INTRO2B: 1 = Bayer 디더, 0 = 반올림
varying vec2 vUv;
float bayer4(vec2 p) {
  int x = int(mod(p.x, 4.0)), y = int(mod(p.y, 4.0));
  int b[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  return (float(b[x + y * 4]) + 0.5) / 16.0;
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 cell = floor(vUv * uRes);
  vec3 c = texture2D(tSrc, (cell + 0.5) / uRes).rgb;
  if (uGrain > 0.0) {
    // 픽셀마다 독립·평균 0(화면 평균 휘도는 거의 그대로 → 형광등 flicker 와 섞이지 않는다). 흑백 그레인(색 얼룩 없음)
    vec2 o = vec2(mod(uFrame * 37.0, 997.0), mod(uFrame * 91.0, 983.0));
    c += (hash(cell + o) - 0.5) * uGrain;
  }
  if (uQuant > 0.0) {
    vec3 q = floor(clamp(c, 0.0, 1.0) * uLevels + mix(0.5, bayer4(cell), uDith)) / uLevels;
    c = mix(c, q, uQuant);
  }
  gl_FragColor = vec4(c, 1.0);
}`;

export class Post {
  constructor(renderer, width, height, ss = 1) {
    this.r = renderer;
    this.w = width; this.h = height;
    const hf = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    this.main = new THREE.WebGLRenderTarget(Math.round(width * ss), Math.round(height * ss), { type: THREE.HalfFloatType, samples: 4, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    const gw = Math.round(width / 2), gh = Math.round(height / 2);
    this.g1 = new THREE.WebGLRenderTarget(gw, gh, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.g2 = new THREE.WebGLRenderTarget(gw, gh, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    const q = (d) => new THREE.WebGLRenderTarget(Math.round(width / d), Math.round(height / d), hf);
    this.b1a = q(4); this.b1b = q(4); this.b2a = q(8); this.b2b = q(8);
    this.comp = new THREE.WebGLRenderTarget(width, height, { ...hf, minFilter: THREE.LinearFilter });
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new THREE.Mesh(geo);
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.quad);
    const sm = (frag, uniforms) => new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
    this.mBright = sm(BRIGHT, { tSrc: { value: null }, uThresh: { value: 1.0 } });
    this.mBlur = sm(BLUR, { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } });
    this.mComp = sm(COMPOSITE, {
      tMain: { value: null }, tG1: { value: null }, tG2: { value: null }, tB1: { value: null }, tB2: { value: null },
      uRes: { value: new THREE.Vector2(width, height) },
      uExposure: { value: 1 }, uSat: { value: 1 }, uBlink: { value: 0 }, uCA: { value: 0 }, uLens: { value: 0 }, uGhost: { value: 0 },
      uVignette: { value: 0 }, uSplit: { value: 0 }, uHue: { value: 0 }, uBloom: { value: 0 }, uContrast: { value: 1 },
      uTint: { value: new THREE.Vector3(1, 1, 1) },
    });
    const pal = TRIP32.map((h) => new THREE.Vector3(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255));
    this.mPixel = sm(PIXEL, {
      tSrc: { value: null }, uRes: { value: new THREE.Vector2(width, height) }, uGrid: { value: new THREE.Vector2(width, height) },
      uPalMix: { value: 0 }, uDither: { value: 0 }, uPal: { value: pal }, uK: { value: 1 }, uScan: { value: 0 },
      uSprTex: { value: null }, uSprOn: { value: 0 }, uSprView: { value: 0 }, uSprFill: { value: 6 }, uSprRect: { value: new THREE.Vector3(0, 0, 2) },
      uSprSil: { value: new THREE.Vector3(5 / 255, 3 / 255, 15 / 255) }, uLog: { value: new THREE.Vector2(640, 360) },
    });
    this.mLofi = sm(LOFI, { tSrc: { value: null }, uRes: { value: new THREE.Vector2(width, height) }, uLevels: { value: 31 }, uQuant: { value: 0 }, uGrain: { value: 0 }, uFrame: { value: 0 }, uDith: { value: 1 } });
    this.ss = ss;
    this.sets = { 1: { main: this.main, comp: this.comp, lo: null, iw: width, ih: height } };
  }
  // INTRO2 lofi ①: 내부 해상도 k 의 렌더 타깃 묶음(장면 RT = 내부×2 슈퍼샘플·MSAA4, 합성·lofi RT = 내부 해상도, lofi RT 는 최근접 확대)
  setFor(lf) {
    if (lf.k === 1) {
      if (!this.sets.full_lo) this.sets.full_lo = new THREE.WebGLRenderTarget(this.w, this.h, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
      return { ...this.sets[1], lo: this.sets.full_lo };
    }
    // INTRO2B lofi.global(aa false): 장면 RT = 내부 해상도 그대로·MSAA 0·최근접 → 점 샘플링(에일리어싱된 윤곽이 카메라와 함께 크롤)
    const noAA = lf.global && !lf.aa;
    const key = `${lf.iw}x${lf.ih}${noAA ? 'n' : ''}`;
    if (!this.sets[key]) {
      const sl = noAA ? 1 : 2;
      const flt = noAA ? THREE.NearestFilter : THREE.LinearFilter;
      this.sets[key] = {
        main: new THREE.WebGLRenderTarget(lf.iw * sl, lf.ih * sl, { type: THREE.HalfFloatType, samples: noAA ? 0 : 4, minFilter: flt, magFilter: flt }),
        comp: new THREE.WebGLRenderTarget(lf.iw, lf.ih, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false }),
        lo: new THREE.WebGLRenderTarget(lf.iw, lf.ih, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false }),
        iw: lf.iw, ih: lf.ih,
        // 무 AA 판은 잔상도 내부 해상도·최근접(반해상도 쌍선형 잔상이 윤곽을 부드럽게 되살리지 않게)
        ...(noAA ? { g1: new THREE.WebGLRenderTarget(lf.iw, lf.ih, { type: THREE.HalfFloatType, minFilter: flt, magFilter: flt }),
                     g2: new THREE.WebGLRenderTarget(lf.iw, lf.ih, { type: THREE.HalfFloatType, minFilter: flt, magFilter: flt }) } : {}),
      };
    }
    return this.sets[key];
  }
  pass(mat, target) {
    this.quad.material = mat;
    this.r.setRenderTarget(target);
    this.r.render(this.scene, this.cam);
  }
  // p: {exposure, sat, ca, lens, ghost, vignette, split, hue, bloom, bloomThresh, contrast, tint[3], gridW, palMix, dither}
  run(p, useGhost) {
    const u = this.mComp.uniforms;
    const lf = p.lofi || { k: 1, lofi: 0 };
    const set = this.setFor(lf);
    const main = set.main;
    // 블룸
    this.mBright.uniforms.tSrc.value = main.texture;
    this.mBright.uniforms.uThresh.value = p.bloomThresh;
    this.pass(this.mBright, this.b1a);
    const blur = (src, dst, dx, dy) => { this.mBlur.uniforms.tSrc.value = src.texture; this.mBlur.uniforms.uDir.value.set(dx / src.width, dy / src.height); this.pass(this.mBlur, dst); };
    blur(this.b1a, this.b1b, 1, 0); blur(this.b1b, this.b1a, 0, 1);
    blur(this.b1a, this.b2a, 1, 0); blur(this.b2a, this.b2b, 0, 1);
    blur(this.b2b, this.b2a, 1, 0); blur(this.b2a, this.b2b, 0, 1);
    u.tMain.value = main.texture;
    u.uRes.value.set(set.iw, set.ih);
    u.tG1.value = (set.g1 || this.g1).texture; u.tG2.value = (set.g2 || this.g2).texture;
    u.tB1.value = this.b1a.texture; u.tB2.value = this.b2b.texture;
    u.uExposure.value = p.exposure; u.uSat.value = p.sat;     u.uLens.value = p.lens; u.uGhost.value = useGhost ? p.ghost : 0; u.uVignette.value = p.vignette;
    u.uSplit.value = p.split; u.uHue.value = p.hue; u.uBloom.value = p.bloom; u.uContrast.value = p.contrast;
    u.uTint.value.set(p.tint[0], p.tint[1], p.tint[2]);
    u.uCA.value = p.ca;
    u.uBlink.value = p.blink || 0;
    this.pass(this.mComp, set.comp);
    let src = set.comp;
    if (lf.lofi > 1e-4 || (lf.global && lf.quant > 0)) {
      const l = this.mLofi.uniforms;
      l.tSrc.value = set.comp.texture; l.uRes.value.set(set.iw, set.ih);
      l.uLevels.value = lf.levels || 31; l.uQuant.value = lf.quant; l.uGrain.value = lf.grain; l.uFrame.value = p.frame;
      l.uDith.value = lf.dither ?? 1;
      this.pass(this.mLofi, set.lo);
      src = set.lo;
    }
    const x = this.mPixel.uniforms;
    x.tSrc.value = src.texture;
    x.uK.value = lf.k; x.uScan.value = lf.scan || 0;
    x.uGrid.value.set(p.gridW, p.gridW * this.h / this.w);
    if (p.gridW >= 1920) x.uGrid.value.set(this.w, this.h);
    // INTRO2B: 전역 내부 해상도가 S4 격자보다 거칠면 격자 = 내부 픽셀(팔레트 Bayer 가 내부 픽셀 안을 쪼개지 않게). 더 고우면 S4 격자 그대로
    if (lf.global && x.uGrid.value.x > set.iw) x.uGrid.value.set(set.iw, set.ih);
    x.uPalMix.value = p.palMix; x.uDither.value = p.dither;
    const sp = p.sprite;   // INTRO3C { tex, rect:[x0,y0,scale], view, fill, sil:[r,g,b] 0..1, log:[640,360] } 또는 없음
    x.uSprOn.value = sp && sp.tex ? 1 : 0;
    if (sp && sp.tex) {
      x.uSprTex.value = sp.tex; x.uSprRect.value.set(...sp.rect); x.uSprView.value = sp.view; x.uSprFill.value = sp.fill;
      x.uSprSil.value.set(...sp.sil); x.uLog.value.set(...sp.log);
    }
    this.pass(this.mPixel, null);
  }
}
