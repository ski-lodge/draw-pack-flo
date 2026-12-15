/**
 * 240Hz 阻尼弹簧求解器、96 段可控锯齿撕裂几何与 CSS 3D 等价矩阵运算
 */

export const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
export const rand = (min, max) => min + Math.random() * (max - min);
export const pickOne = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const smoothStep = (a, b, x) => {
  const k = clamp((x - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
};

export const PERSPECTIVE = 1400;
export const DEG2RAD = Math.PI / 180;

export class SpringValue {
  constructor(initial = 0, response = 0.5, bounce = 0) {
    this.x = initial;
    this.to = initial;
    this.v = 0;
    this.configure(response, bounce);
  }
  configure(response, bounce = 0) {
    const omega = (2 * Math.PI) / response;
    this.k = omega * omega;
    this.c = (4 * Math.PI * (1 - bounce)) / response;
    return this;
  }
  step(dt) {
    this.v += (this.k * (this.to - this.x) - this.c * this.v) * dt;
    this.x += this.v * dt;
  }
}

export function createSpringGroup(initObj, response, bounce) {
  const out = {};
  for (const [k, val] of Object.entries(initObj)) {
    out[k] = new SpringValue(val, response, bounce);
  }
  return out;
}

/* ---------- 96 段可控锯齿撕裂曲线 ---------- */
export const TEAR_BASE_Y = 10.6;
export const TEAR_SEGMENTS = 96;
export const TEAR_MIN_Y = 8.0;
export const TEAR_MAX_Y = 19.5;

export function applyVertexBend(vert, bendOffset) {
  vert[5] = bendOffset;
  vert[1] = clamp(vert[2] + bendOffset, TEAR_MIN_Y, TEAR_MAX_Y) + vert[3];
}

export function generateTearLineData() {
  const curlTightness = rand(0.7, 1.38);
  const slope = rand(-7.0, 7.0);
  const arch = rand(-2.8, 2.8);
  const waveFreq = rand(1.6, 3.4);
  const wavePhase = rand(0, Math.PI * 2);
  const waveAmp = rand(0.3, 1.05);
  const startY = rand(10.6, 13.8);
  let drift = 0;

  const vertices = Array.from({ length: TEAR_SEGMENTS + 1 }, (_, i) => {
    const x = (i / TEAR_SEGMENTS) * 100;
    const normX = x / 50 - 1;
    drift = clamp(drift + rand(-0.24, 0.24) + (Math.random() < 0.05 ? rand(-1.4, 1.4) : 0), -2.1, 2.1);
    const px = i > 0 && i < TEAR_SEGMENTS ? x + rand(-0.28, 0.28) : x;
    const baseY =
      startY +
      slope * normX +
      arch * (1 - normX * normX) +
      waveAmp * Math.sin(normX * waveFreq * Math.PI + wavePhase) +
      drift;
    const microTooth = rand(-0.4, 0.4) + (Math.random() < 0.14 ? rand(-1.15, 1.15) : 0);
    const lipWidth = Math.random() < 0.12 ? rand(1.2, 2.05) : rand(0.36, 1.08);
    const v = [px, 0, baseY, microTooth, lipWidth, 0];
    applyVertexBend(v, 0);
    return v;
  });

  return { vertices, curlTightness };
}

export function tearYAt(vertices, xPercent) {
  const f = (clamp(xPercent, 0, 100) / 100) * TEAR_SEGMENTS;
  const idx = Math.min(TEAR_SEGMENTS - 1, Math.floor(f));
  return vertices[idx][1] + (vertices[idx + 1][1] - vertices[idx][1]) * (f - idx);
}

export function tearLipAt(vertices, xPercent) {
  const f = (clamp(xPercent, 0, 100) / 100) * TEAR_SEGMENTS;
  const idx = Math.min(TEAR_SEGMENTS - 1, Math.floor(f));
  return vertices[idx][4] + (vertices[idx + 1][4] - vertices[idx][4]) * (f - idx);
}

export function steerRemainingTear(vertices, steerSlope, progress, dir) {
  const pivotIdx = clamp(Math.round((dir > 0 ? progress : 1 - progress) * TEAR_SEGMENTS), 0, TEAR_SEGMENTS);
  for (let i = pivotIdx + dir; i >= 0 && i <= TEAR_SEGMENTS; i += dir) {
    const dist = (Math.abs(i - pivotIdx) * 100) / TEAR_SEGMENTS;
    applyVertexBend(vertices[i], vertices[pivotIdx][5] + steerSlope * dist);
  }
}

/* ---------- 轻量级列主序 4x4 矩阵（严格匹配 CSS 3D 右手坐标系：+X右、+Y下、+Z朝向观众） ---------- */
export function m4Identity(out = new Float32Array(16)) {
  out.fill(0);
  out[0] = out[5] = out[10] = out[15] = 1;
  return out;
}

export function m4Copy(out, a) {
  out.set(a);
  return out;
}

export function m4Mul(out, a, b) {
  const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
  const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
  const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];

  for (let i = 0; i < 4; i++) {
    const b0 = b[i * 4], b1 = b[i * 4 + 1], b2 = b[i * 4 + 2], b3 = b[i * 4 + 3];
    out[i * 4] = a00 * b0 + a10 * b1 + a20 * b2 + a30 * b3;
    out[i * 4 + 1] = a01 * b0 + a11 * b1 + a21 * b2 + a31 * b3;
    out[i * 4 + 2] = a02 * b0 + a12 * b1 + a22 * b2 + a32 * b3;
    out[i * 4 + 3] = a03 * b0 + a13 * b1 + a23 * b2 + a33 * b3;
  }
  return out;
}

const _tmp = new Float32Array(16);

export function m4Translate(m, tx, ty, tz) {
  m[12] += m[0] * tx + m[4] * ty + m[8] * tz;
  m[13] += m[1] * tx + m[5] * ty + m[9] * tz;
  m[14] += m[2] * tx + m[6] * ty + m[10] * tz;
  m[15] += m[3] * tx + m[7] * ty + m[11] * tz;
  return m;
}

export function m4Scale(m, sx, sy, sz = 1) {
  for (let i = 0; i < 4; i++) {
    m[i] *= sx;
    m[4 + i] *= sy;
    m[8 + i] *= sz;
  }
  return m;
}

// CSS rotateX(deg): y' = y*c - z*s, z' = y*s + z*c
export function m4RotateX(m, deg) {
  if (!deg) return m;
  const r = deg * DEG2RAD;
  const c = Math.cos(r), s = Math.sin(r);
  m4Identity(_tmp);
  _tmp[5] = c; _tmp[6] = s;
  _tmp[9] = -s; _tmp[10] = c;
  return m4Mul(m, m, _tmp);
}

// CSS rotateY(deg): x' = x*c + z*s, z' = -x*s + z*c
export function m4RotateY(m, deg) {
  if (!deg) return m;
  const r = deg * DEG2RAD;
  const c = Math.cos(r), s = Math.sin(r);
  m4Identity(_tmp);
  _tmp[0] = c; _tmp[2] = -s;
  _tmp[8] = s; _tmp[10] = c;
  return m4Mul(m, m, _tmp);
}

// CSS rotateZ(deg): x' = x*c - y*s, y' = x*s + y*c
export function m4RotateZ(m, deg) {
  if (!deg) return m;
  const r = deg * DEG2RAD;
  const c = Math.cos(r), s = Math.sin(r);
  m4Identity(_tmp);
  _tmp[0] = c; _tmp[1] = s;
  _tmp[4] = -s; _tmp[5] = c;
  return m4Mul(m, m, _tmp);
}

export function m4TransformPoint(m, x, y, z, out = [0, 0, 0]) {
  out[0] = m[0] * x + m[4] * y + m[8] * z + m[12];
  out[1] = m[1] * x + m[5] * y + m[9] * z + m[13];
  out[2] = m[2] * x + m[6] * y + m[10] * z + m[14];
  return out;
}

export function stageToScreen(x, y, z, vw, vh) {
  const persp = PERSPECTIVE / Math.max(200, PERSPECTIVE - z);
  return [vw * 0.5 + x * persp, vh * 0.4 + (vh * 0.1 + y) * persp, persp];
}

// 检测经 m 变换的本地矩形 (0,0)-(1,0)-(0,1) 在屏幕投影下的朝向（>0 为正面朝向观众）
const _p0 = [0, 0, 0];
const _p1 = [0, 0, 0];
const _p2 = [0, 0, 0];
export function isFaceFrontFacing(m, vw, vh, zLocal = 0) {
  m4TransformPoint(m, 0, 0, zLocal, _p0);
  m4TransformPoint(m, 100, 0, zLocal, _p1);
  m4TransformPoint(m, 0, 100, zLocal, _p2);
  const s0 = stageToScreen(_p0[0], _p0[1], _p0[2], vw, vh);
  const s1 = stageToScreen(_p1[0], _p1[1], _p1[2], vw, vh);
  const s2 = stageToScreen(_p2[0], _p2[1], _p2[2], vw, vh);
  return (s1[0] - s0[0]) * (s2[1] - s0[1]) - (s1[1] - s0[1]) * (s2[0] - s0[0]) > 0;
}
