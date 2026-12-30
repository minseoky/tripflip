// INTRO1 셰이더 — 모든 씬 메시가 쓰는 단일 ShaderMaterial(플랫 셰이딩·변형·그림자·안개).
// 변형 순서(schema.md §5): 로컬 → 월드 → [손] 녹아내림(월드) → 뷰 → 접힘(뷰, 물체 중심 기준) → 방 왜곡(뷰) → 투영(원근↔직교 보간 행렬).
// 조명은 변형 전 월드 좌표(손은 녹은 뒤 좌표)로 계산한다 — 접힘·왜곡은 '그림이 휘는' 효과라 음영이 따라 움직이지 않는다.
import * as THREE from 'three';

export const GLSL_MELT = /* glsl */`
uniform float uMelt;      // 0..1 전체 진행
uniform float uDripLen;   // m, 최대 늘어짐
float meltMask(float tip, float delay, float melt) {
  float p = clamp((melt - delay) / max(1.0 - delay, 1e-3), 0.0, 1.0);  // delay=1(팔·소매) 0 나누기 방지
  float front = 1.0 - p * 1.45;              // 녹는 앞선: 손끝(1) → 손바닥 쪽(-0.45)
  return clamp((tip - front) / 0.4, 0.0, 1.0);
}
vec3 meltDeform(vec3 p, vec3 axis, float tip, float strand, float low, float delay) {
  float m = meltMask(tip, delay, uMelt);
  float m2 = m * m;
  vec3 r = p - axis;
  r.xz *= 1.0 - 0.5 * m * (1.0 - 0.6 * low);  // 가늘어짐(아래쪽 살은 덜)
  r.y *= 1.0 - 0.25 * m;
  float sag = uDripLen * m2 * (0.3 + 0.7 * low) * (0.6 + 0.8 * strand);
  return axis + r - vec3(0.0, sag, 0.0);
}
`;

const VERT = /* glsl */`
uniform float uFrame;
uniform vec4 uWarp;       // x 깊이 늘림, y 천장 들림, z 비틀림(rad/m), w 출렁임(m)
uniform float uFold;      // 이 물체의 접힘 0..1
uniform vec3 uFoldCenter; // 월드
uniform float uFoldAngle; // rad
uniform float uIsHand;
${GLSL_MELT}
attribute float aTip;
attribute vec3 aAxis;
attribute float aStrand;
attribute float aLow;
attribute float aDelay;
varying vec3 vWorld;
varying vec3 vColor;
varying float vMelt;
varying float vStrand;
varying float vViewDist;

void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vMelt = 0.0;
  vStrand = aStrand;
  if (uIsHand > 0.5) {
    world.xyz = meltDeform(world.xyz, aAxis, aTip, aStrand, aLow, aDelay);
    vMelt = meltMask(aTip, aDelay, uMelt);
  }
  vWorld = world.xyz;
#ifdef USE_COLOR
  vColor = color;
#else
  vColor = vec3(1.0);
#endif
  vec4 mv = viewMatrix * world;
#ifndef SHADOW_PASS
  // 접힘: 물체 중심 기준으로 카메라 축 두께를 눌러 카드처럼(앞뒤 순서는 4% 남겨 z-fighting 방지)
  if (uFold > 0.0) {
    vec3 c = (viewMatrix * vec4(uFoldCenter, 1.0)).xyz;
    vec3 d = mv.xyz - c;
    float a = uFoldAngle * uFold;
    float ca = cos(a), sa = sin(a);
    d.xz = vec2(ca * d.x - sa * d.z, sa * d.x + ca * d.z);
    d.z *= max(1.0 - uFold, 0.04);
    mv.xyz = c + d;
  }
  // 방 왜곡: 카메라에서 0.6m 넘는 곳부터 깊이에 비례
  float dep = -mv.z;
  float far = max(dep - 0.6, 0.0);
  if (dot(abs(uWarp), vec4(1.0)) > 0.0) {
    mv.z -= far * uWarp.x;
    mv.y += max(mv.y, 0.0) * uWarp.y * min(far, 3.0);
    float ang = uWarp.z * far;
    float c2 = cos(ang), s2 = sin(ang);
    mv.xy = vec2(c2 * mv.x - s2 * mv.y, s2 * mv.x + c2 * mv.y);
    mv.x += uWarp.w * far * sin(dep * 2.1 + uFrame * 0.071);
    mv.y += uWarp.w * far * 0.6 * sin(dep * 1.7 - uFrame * 0.053 + 1.3);
  }
#endif
  vViewDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}
`;

const FRAG = /* glsl */`
uniform vec3 uColor;
uniform vec3 uEmissive;
uniform float uUnlit;
uniform vec3 uLightPos;
uniform vec3 uLightColor;
uniform float uLightAtt;
uniform vec3 uAmbSky;
uniform vec3 uAmbGround;
uniform vec3 uFillDir;
uniform vec3 uFillColor;
uniform sampler2DShadow uShadowMap;
uniform mat4 uShadowMatrix;
uniform float uShadowOn;
uniform float uShadowK;
uniform float uShadeSteps;
uniform float uFlatLight;
uniform vec3 uFlatDir;
uniform float uFlatGain;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uNeon;
uniform float uIsHand;
uniform float uAlpha;
varying vec3 vWorld;
varying vec3 vColor;
varying float vMelt;
varying float vStrand;
varying float vViewDist;

// 하드웨어 비교 샘플러(쌍선형 PCF) 3×3 = 텍셀 36개 가중 평균. 노멀 오프셋으로 여드름 제거, 화면 고정 무작위 없음(시간 잡음 0).
float shadowAt(vec3 N) {
  if (uShadowOn < 0.5) return 1.0;
  float dl = length(vWorld - uLightPos);
  vec4 s4 = uShadowMatrix * vec4(vWorld + N * (0.004 + 0.004 * dl), 1.0);
  vec3 sc = s4.xyz / s4.w * 0.5 + 0.5;
  if (sc.x < 0.0 || sc.x > 1.0 || sc.y < 0.0 || sc.y > 1.0 || sc.z > 1.0) return 1.0;
  float ref = sc.z - 0.0004;
  float t = 1.6 / 2048.0;
  float lit = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    lit += texture(uShadowMap, vec3(sc.xy + vec2(float(i), float(j)) * t, ref));
  }
  return lit / 9.0;
}

vec3 neonRamp(float s, float y) {
  float t = fract(s * 2.7 + y * 3.1);
  vec3 cyan = vec3(0.010, 0.351, 0.578);
  vec3 magenta = vec3(0.584, 0.025, 0.325);
  vec3 amber = vec3(0.694, 0.352, 0.010);
  if (t < 0.333) return mix(cyan, magenta, smoothstep(0.2, 0.333, t));
  if (t < 0.666) return mix(magenta, amber, smoothstep(0.533, 0.666, t));
  return mix(amber, cyan, smoothstep(0.866, 1.0, t));
}

void main() {
  vec3 albedo = uColor * vColor;
  vec3 emis = uEmissive;
  if (uIsHand > 0.5) {
    float k = smoothstep(0.08, 0.85, vMelt) * uNeon;
    vec3 n = neonRamp(vStrand, vWorld.y);
    albedo = mix(albedo, n, k);
    emis += n * k * 0.35;
  }
  vec3 col;
  if (uUnlit > 0.5) {
    col = albedo + emis;
  } else {
    vec3 N = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
    vec3 Lv = uLightPos - vWorld;
    float dist = length(Lv);
    vec3 L = Lv / dist;
    float diffP = max(dot(N, L), 0.0) / (1.0 + uLightAtt * dist * dist);
    diffP *= mix(1.0 - uShadowK, 1.0, shadowAt(N));
    // 평면화(S4): 점광원 감쇠·그림자 대신 화면 고정 방향의 2D 조명으로 섞는다
    float diffF = uFlatGain * (0.3 + 0.7 * max(dot(N, uFlatDir), 0.0));
    // 셰이딩 단계는 2D 조명 성분에만 건다: 점광원 감쇠를 양자화하면 곡선형 명암 띠가 카메라·혼합비에 따라 움직인다(r3 결함)
    if (uShadeSteps < 31.5) diffF = floor(diffF / uFlatGain * uShadeSteps + 0.5) / uShadeSteps * uFlatGain;
    float diff = mix(diffP, diffF, uFlatLight);
    float fill = max(dot(N, uFillDir), 0.0) * (1.0 - uFlatLight);
    vec3 amb = mix(uAmbGround, uAmbSky, 0.5 + 0.5 * N.y);
    col = albedo * (amb + uLightColor * diff + uFillColor * fill) + emis;
  }
  float fog = 1.0 - exp(-uFogDensity * vViewDist);
  col = mix(col, uFogColor, fog);
  gl_FragColor = vec4(col, uAlpha);
}
`;

const DEPTH_FRAG = /* glsl */`
void main() { gl_FragColor = vec4(1.0); }
`;

// 전역 유니폼(모든 재질이 같은 객체를 참조)
export function makeGlobals() {
  return {
    uFrame: { value: 0 },
    uWarp: { value: new THREE.Vector4() },
    uMelt: { value: 0 },
    uDripLen: { value: 0.2 },
    uShadowMatrix: { value: new THREE.Matrix4() },
    uLightPos: { value: new THREE.Vector3() },
    uLightColor: { value: new THREE.Vector3() },
    uLightAtt: { value: 0.35 },
    uAmbSky: { value: new THREE.Vector3() },
    uAmbGround: { value: new THREE.Vector3() },
    uFillDir: { value: new THREE.Vector3(0, 0, 1) },
    uFillColor: { value: new THREE.Vector3() },
    uShadowMap: { value: null },
    uShadowOn: { value: 1 },
    uShadowK: { value: 0.75 },
    uFlatLight: { value: 0 },
    uFlatDir: { value: new THREE.Vector3(-0.5, 0.2, 0.65).normalize() },  // 정면·왼쪽 위주: 벽은 중간 단계(T29), 바닥은 어두운 단계 → 바탕색(T01) (r4: 바닥이 T06 자주로 걸림)
    uFlatGain: { value: 1 },
    uShadeSteps: { value: 32 },
    uFogColor: { value: new THREE.Vector3() },
    uFogDensity: { value: 0.0 },
    uNeon: { value: 0 },
  };
}

export function linear(hex) {
  const c = new THREE.Color(hex); // ColorManagement 이 sRGB 16진수를 선형으로 바꿔 둔다
  return new THREE.Vector3(c.r, c.g, c.b);
}

// opts: color(16진수), emissive, unlit, isHand, side
export function makeMaterial(G, opts = {}) {
  const local = {
    uColor: { value: linear(opts.color ?? 0xffffff) },
    uEmissive: { value: opts.emissive != null ? linear(opts.emissive).multiplyScalar(opts.emissiveK ?? 1) : new THREE.Vector3() },
    uUnlit: { value: opts.unlit ? 1 : 0 },
    uIsHand: { value: opts.isHand ? 1 : 0 },
    uFold: { value: 0 },
    uFoldCenter: { value: new THREE.Vector3() },
    uFoldAngle: { value: 0 },
    uAlpha: { value: 1 },
  };
  const uniforms = { ...G, ...local };
  const mat = new THREE.ShaderMaterial({
    uniforms, vertexShader: VERT, fragmentShader: FRAG,
    vertexColors: true, side: opts.side ?? THREE.FrontSide,
    transparent: !!opts.transparent, depthWrite: !opts.transparent,
  });
  const depth = new THREE.ShaderMaterial({
    uniforms, vertexShader: VERT, fragmentShader: DEPTH_FRAG, side: THREE.DoubleSide,
    defines: { SHADOW_PASS: 1 },
  });
  mat.userData = { local, depth, base: opts };
  return mat;
}
