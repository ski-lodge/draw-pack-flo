/**
 * PixiJS v8 WebGL 自定义 3D 透视与全息/铝箔着色器库
 * - 统一 3D 透视顶点着色器：严格对齐 CSS perspective: 1400px / perspective-origin: 50% 40%，
 *   使用齐次 clipW = (P - dz) / P 实现硬件级透视校正纹理映射（零折角失真）
 * - 建筑光学竖纹玻璃双光效舞台着色器（暗房聚光 / 白昼展台实时平滑过渡 + 胶片噪点 + 出货闪光）
 * - 镀铝复合膜卡包 + 28 齿热压锯齿 & V 型易撕缺口 SDF + 动态金属镜面扫光
 * - 分区全息卡牌着色器（支持 Common / Rare / Holo / Ultra / Secret 五阶光学与逆闪/棱镜异画）
 */

import { GlProgram, Shader, Texture } from 'pixi.js';
import { m4Identity, PERSPECTIVE } from '../physics.js';

/* ---------- 公共 3D 透视校正顶点着色器 ---------- */
export const PERSPECTIVE_3D_VERT = /* glsl */ `
precision highp float;

attribute vec2 aPosition;
attribute vec2 aUV;

uniform mat3 uProjectionMatrix;
uniform mat4 uModelMatrix;
uniform vec2 uViewport;
uniform float uZLocal;
uniform float uPerspective;

varying vec2 vUV;

void main() {
  vUV = aUV;
  vec4 wp = uModelMatrix * vec4(aPosition.xy, uZLocal, 1.0);

  float ox = uViewport.x * 0.5;
  float oy = uViewport.y * 0.4;
  float dx = wp.x;
  float dy = wp.y + uViewport.y * 0.1;
  float dz = wp.z;

  float clipW = max(200.0, uPerspective - dz) / uPerspective;
  vec3 clip = uProjectionMatrix * vec3(ox * clipW + dx, oy * clipW + dy, clipW);
  gl_Position = vec4(clip.x, clip.y, 0.0, clipW);
}
`;

/* ---------- 公共 2D 全屏顶点着色器 ---------- */
const FULLSCREEN_2D_VERT = /* glsl */ `
precision highp float;

attribute vec2 aPosition;
attribute vec2 aUV;

uniform mat3 uProjectionMatrix;
uniform mat3 uTransformMatrix;

varying vec2 vUV;

void main() {
  vUV = aUV;
  vec3 pos = uProjectionMatrix * (uTransformMatrix * vec3(aPosition, 1.0));
  gl_Position = vec4(pos.xy, 0.0, 1.0);
}
`;

/* ---------- 1. 建筑光学竖纹玻璃展厅双光效背景着色器 ---------- */
const BACKDROP_FRAG = /* glsl */ `
precision highp float;

varying vec2 vUV;

uniform vec2 uViewport;
uniform float uDayMix;
uniform float uTime;
uniform float uImpactFlash;
uniform float uImpactType; // 1.0 = ultra, 2.0 = secret, 3.0 = live aurora

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec2 uv = vUV;
  float aspect = uViewport.x / max(1.0, uViewport.y);

  // 透视展厅后墙与两侧竖纹光学玻璃柱廊
  float sideDist = abs(uv.x - 0.5) * 2.0; // 0 中央, 1 左右边缘
  float wallStart = 0.46;
  float wallMask = smoothstep(wallStart, wallStart + 0.06, sideDist);
  float depthT = clamp((sideDist - wallStart) / (1.0 - wallStart), 0.0, 1.0);

  // 建筑竖纹光学玻璃柱面折射纹（密度随景深递增）
  float fluteFreq = mix(58.0, 22.0, pow(depthT, 0.72));
  float flutePhase = sideDist * fluteFreq * 3.14159265;
  float fluteWave = 0.5 + 0.5 * cos(flutePhase);
  float fluteHighlight = pow(fluteWave, 4.5);
  float fluteSharp = pow(fluteWave, 14.0);
  float glassColumnStep = 0.86 + 0.14 * sin(depthT * 24.0);

  // 地板与天花板透视分界
  float floorY = 0.765;
  float floorMask = smoothstep(floorY - 0.012, floorY + 0.025, uv.y);
  float ceilMask = smoothstep(0.11, 0.02, uv.y) * (1.0 - wallMask * 0.75);

  // 地面光学焦散反光波纹
  float fy = max(0.0, (uv.y - floorY) / (1.0 - floorY));
  float caustic1 = sin((uv.x - 0.5) * 18.0 + fy * 6.5) * cos((uv.x - 0.5) * 11.0 - fy * 9.0);
  float caustic2 = sin((uv.x - 0.5) * 29.0 - fy * 12.0 + 1.2) * 0.5 + 0.5;
  float caustic = smoothstep(0.32, 0.92, caustic1 * 0.5 + 0.5) * caustic2 * floorMask * (1.0 - smoothstep(0.15, 0.98, abs(uv.x - 0.5) * 1.4));

  // ---- 暗房聚光配色（#070b09 深墨绿建筑展厅 + 顶部聚光灯） ----
  vec3 darkWall = mix(vec3(0.032, 0.046, 0.040), vec3(0.062, 0.088, 0.078), 1.0 - length((uv - vec2(0.5, 0.45)) * vec2(1.1, 1.3)));
  vec3 darkGlass = mix(vec3(0.026, 0.044, 0.038), vec3(0.135, 0.195, 0.172), fluteHighlight * glassColumnStep);
  darkGlass += vec3(0.28, 0.42, 0.36) * fluteSharp * (0.45 + 0.55 * depthT);
  // 侧面柔和光晕柱
  float sideGlow = exp(-pow((depthT - 0.34) * 5.2, 2.0)) * 0.18 + exp(-pow((depthT - 0.72) * 6.5, 2.0)) * 0.14;
  darkGlass += vec3(0.26, 0.38, 0.34) * sideGlow;

  vec3 darkCol = mix(darkWall, darkGlass, wallMask);
  // 展厅地面漫反射与焦散
  vec3 darkFloor = mix(vec3(0.045, 0.066, 0.058), vec3(0.018, 0.028, 0.024), fy);
  darkFloor += vec3(0.14, 0.36, 0.25) * caustic * 0.42;
  darkFloor += vec3(0.16, 0.26, 0.22) * exp(-pow((uv.x - 0.5) * 3.4, 2.0)) * (1.0 - fy * 0.7) * 0.28;
  darkCol = mix(darkCol, darkFloor, floorMask * (1.0 - wallMask * 0.55));
  darkCol = mix(darkCol, vec3(0.024, 0.032, 0.029), ceilMask * 0.65);

  // 顶部锥形舞台聚光灯（等价 .stage-spotlight conic-gradient）
  vec2 spotDir = uv - vec2(0.5, -0.16);
  float spotAngle = abs(atan(spotDir.x * aspect, max(0.001, spotDir.y)));
  float spotBeam = smoothstep(0.36, 0.0, spotAngle) * smoothstep(1.05, 0.1, uv.y);
  darkCol += vec3(0.12, 0.22, 0.16) * spotBeam * 0.34;
  darkCol += vec3(0.20, 0.24, 0.22) * smoothstep(0.14, 0.0, spotAngle) * smoothstep(0.95, 0.05, uv.y) * 0.18;

  // 中央柔光与四边暗角
  float centerRadial = exp(-dot((uv - vec2(0.5, 0.42)) * vec2(1.4, 1.8), (uv - vec2(0.5, 0.42)) * vec2(1.4, 1.8)));
  darkCol += vec3(0.075, 0.105, 0.090) * centerRadial * 0.45;
  float darkVig = smoothstep(0.35, 1.15, length((uv - vec2(0.5, 0.48)) * vec2(1.15, 1.25)));
  darkCol *= mix(1.0, 0.44, darkVig);
  darkCol *= mix(1.0, 0.62, smoothstep(0.76, 1.0, uv.y));
  darkCol *= mix(1.0, 0.68, smoothstep(0.20, 0.0, uv.y));

  // ---- 白昼展台配色（#f3f4f3 明亮光学玻璃展廊） ----
  vec3 dayWall = mix(vec3(0.985, 0.988, 0.982), vec3(0.925, 0.938, 0.930), length((uv - vec2(0.5, 0.36)) * vec2(1.0, 1.1)));
  vec3 dayGlass = mix(vec3(0.84, 0.895, 0.875), vec3(0.985, 0.992, 0.988), fluteHighlight);
  dayGlass = mix(dayGlass, vec3(0.62, 0.74, 0.68), smoothstep(0.72, 1.0, depthT) * 0.45);
  dayGlass -= vec3(0.08, 0.06, 0.07) * (1.0 - fluteWave) * (0.35 + 0.65 * depthT);
  vec3 dayCol = mix(dayWall, dayGlass, wallMask);

  vec3 dayFloor = mix(vec3(0.95, 0.96, 0.955), vec3(0.87, 0.895, 0.885), fy);
  dayFloor += vec3(0.12, 0.16, 0.14) * caustic * 0.4;
  dayCol = mix(dayCol, dayFloor, floorMask * (1.0 - wallMask * 0.45));
  dayCol += vec3(0.05) * exp(-dot((uv - vec2(0.5, 0.24)) * vec2(1.3, 1.8), (uv - vec2(0.5, 0.24)) * vec2(1.3, 1.8)));
  float dayVig = smoothstep(0.45, 1.25, length((uv - vec2(0.5, 0.46)) * vec2(1.1, 1.2)));
  dayCol = mix(dayCol, vec3(0.89, 0.91, 0.90), dayVig * 0.36);

  vec3 col = mix(darkCol, dayCol, uDayMix);

  // 胶片微噪点（抑制暗部色带）
  float grain = (hash12(gl_FragCoord.xy + fract(uTime * 0.17) * 91.0) - 0.5) * mix(0.026, 0.015, uDayMix);
  col += grain;

  // Ultra / Secret / LIVE 翻牌与爆包冲击舞台全屏辉光（screen 混合等价）
  if (uImpactFlash > 0.001) {
    float r = length((uv - vec2(0.5, 0.48)) * vec2(1.2, 1.45));
    vec3 flare;
    if (uImpactType > 2.5) {
      flare = mix(vec3(0.0, 0.96, 0.83), vec3(0.72, 0.44, 1.0), smoothstep(0.0, 0.36, r));
      flare = mix(flare, vec3(1.0, 0.42, 0.86), smoothstep(0.36, 0.68, r));
      flare = mix(flare, vec3(1.0, 0.88, 0.48), smoothstep(0.68, 0.92, r));
      flare *= smoothstep(0.94, 0.0, r) * 0.52 * uImpactFlash;
    } else if (uImpactType > 1.5) {
      flare = mix(vec3(1.0, 0.88, 0.50), vec3(1.0, 0.36, 0.84), smoothstep(0.0, 0.42, r));
      flare = mix(flare, vec3(0.36, 0.90, 1.0), smoothstep(0.42, 0.72, r));
      flare *= smoothstep(0.86, 0.0, r) * 0.44 * uImpactFlash;
    } else {
      flare = mix(vec3(1.0, 0.83, 0.33), vec3(0.20, 0.68, 0.38), smoothstep(0.0, 0.52, r));
      flare *= smoothstep(0.78, 0.0, r) * 0.32 * uImpactFlash;
    }
    col = 1.0 - (1.0 - clamp(col, 0.0, 1.0)) * (1.0 - flare);
  }

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

export function createBackdropShader() {
  return Shader.from({
    gl: { vertex: FULLSCREEN_2D_VERT, fragment: BACKDROP_FRAG },
    resources: {
      backdropUniforms: {
        uViewport: { value: new Float32Array([1280, 720]), type: 'vec2<f32>' },
        uDayMix: { value: 0, type: 'f32' },
        uTime: { value: 0, type: 'f32' },
        uImpactFlash: { value: 0, type: 'f32' },
        uImpactType: { value: 1, type: 'f32' },
      },
    },
  });
}

/* ---------- 2. 柔光径向光晕着色器（验包光环 / 欧皇光环 / 地面阴影 / 高罕卡背外辉光） ---------- */
const GLOW_DISC_FRAG = /* glsl */ `
precision highp float;

varying vec2 vUV;

uniform vec4 uGlowColor; // rgb + opacity
uniform float uFalloff;  // 径向衰减指数

void main() {
  vec2 p = (vUV - 0.5) * 2.0;
  float r = length(p);
  float fall = pow(clamp(1.0 - r, 0.0, 1.0), uFalloff);
  float a = fall * uGlowColor.a;
  gl_FragColor = vec4(uGlowColor.rgb * a, a);
}
`;

export function createGlowDiscShader(is3D = false) {
  const uniforms = {
    uGlowColor: { value: new Float32Array([1, 0.78, 0.25, 0]), type: 'vec4<f32>' },
    uFalloff: { value: 2.2, type: 'f32' },
  };
  if (is3D) {
    return Shader.from({
      gl: { vertex: PERSPECTIVE_3D_VERT, fragment: GLOW_DISC_FRAG },
      resources: {
        poseUniforms: {
          uModelMatrix: { value: m4Identity(), type: 'mat4x4<f32>' },
          uViewport: { value: new Float32Array([1280, 720]), type: 'vec2<f32>' },
          uZLocal: { value: 0, type: 'f32' },
          uPerspective: { value: PERSPECTIVE, type: 'f32' },
        },
        glowUniforms: uniforms,
      },
    });
  }
  return Shader.from({
    gl: { vertex: FULLSCREEN_2D_VERT, fragment: GLOW_DISC_FRAG },
    resources: {
      glowUniforms: uniforms,
    },
  });
}

/* ---------- 2.5 每张高等级卡专属 3D 边框体积迷雾与微光粒子着色器 ---------- */
const CARD_MIST_AURA_FRAG = /* glsl */ `
precision highp float;

varying vec2 vUV;

uniform vec4 uColorA;       // 主流光色 + 整体强度
uniform vec4 uColorB;       // 次流彩渐变色 + 粒子亮度倍率
uniform vec4 uColorC;       // 粒子高光色 + 预留
uniform float uTime;
uniform float uRarityRank;  // 1..6
uniform float uSeed;        // 每张卡独立相位种子

const float CARD_ASPECT = 0.5625;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.53);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float amp = 0.52;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 3; i++) {
    v += amp * vnoise(p);
    p = rot * p * 2.02 + vec2(1.7, 9.2);
    amp *= 0.5;
  }
  return v;
}

// 极细均匀针尖微粒场（~1.8-2.6px 统一细粒，零晶格裁切、零大小跳变、零孤立闪烁）
float microDustLayer(vec2 coord, float freq, float seedOff, float densityGate, float sharpness) {
  vec2 p = coord * freq;
  vec2 cell = floor(p);
  vec2 f = fract(p);
  float rnd = hash21(cell + vec2(seedOff, seedOff * 1.37));
  float presence = smoothstep(densityGate, min(0.995, densityGate + 0.14), rnd);
  if (presence <= 0.001) return 0.0;
  vec2 jitter = vec2(
    0.28 + 0.44 * fract(rnd * 19.73),
    0.28 + 0.44 * fract(rnd * 43.17)
  );
  vec2 dv = f - jitter;
  float d2 = dot(dv, dv);
  float dist = sqrt(d2);
  float dotCore = exp(-d2 * sharpness) * smoothstep(0.26, 0.05, dist);
  return dotCore * presence;
}

void main() {
  // Quad 尺寸为 cardW * 1.66 × cardH * 1.48，将 UV 映射到以卡中心为原点的物理比例空间
  vec2 phys = (vUV - 0.5) * vec2(1.66 * CARD_ASPECT, 1.48);
  vec2 cardHalf = vec2(0.5 * CARD_ASPECT, 0.5);
  float rCorner = 0.052 * CARD_ASPECT;

  // 贴合卡牌圆角轮廓的精确距离场（sd=0 即卡框外缘，outerD>0 向外羽化）
  vec2 q = abs(phys) - (cardHalf - vec2(rCorner));
  float sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - rCorner;
  float outerD = max(0.0, sd);

  // Quad 边界柔和归零，彻底避免任何矩形裁切感
  float edgeX = smoothstep(0.0, 0.16, min(vUV.x, 1.0 - vUV.x));
  float edgeY = smoothstep(0.0, 0.16, min(vUV.y, 1.0 - vUV.y));
  float edgeFade = edgeX * edgeY;
  edgeFade *= edgeFade;

  // 圆角矩形解析法线（垂直边框向外）与切线（沿卡框环绕流光），全程 C1 连续无接缝
  vec2 gradRaw = sign(phys) * max(q, 0.0);
  vec2 normDir = length(gradRaw) > 0.0005 ? normalize(gradRaw) : normalize(phys + vec2(0.0001));
  vec2 tangDir = vec2(-normDir.y, normDir.x);

  float rankNorm = clamp((uRarityRank - 2.0) / 4.0, 0.0, 1.0);
  float t = uTime * (0.30 + rankNorm * 0.14) + uSeed * 13.7;
  float ang = atan(phys.y, phys.x);

  // 1. 紧贴卡框向外柔和羽化的丝绒流光雾（恒定亮度双相流图外散，绝无上下升降）
  float mPhaseA = fract(t * 0.14);
  float mPhaseB = fract(mPhaseA + 0.5);
  float mWA = 1.0 - abs(2.0 * mPhaseA - 1.0);
  float mWB = 1.0 - abs(2.0 * mPhaseB - 1.0);
  vec2 mistDrift = normDir * 0.36 + tangDir * 0.24;
  float mA = fbm(phys * 5.4 - mistDrift * mPhaseA + vec2(uSeed * 3.1));
  float mB = fbm(phys * 5.4 - mistDrift * mPhaseB + vec2(uSeed * 3.1 + 7.4));
  float silkyMist = mA * mWA + mB * mWB;

  float rimSheen = 0.74 + 0.26 * sin(ang * 2.0 - uTime * 1.9 + silkyMist * 2.0);
  float rimFilament = exp(-outerD * 36.0) * rimSheen;
  float innerMist = exp(-outerD * 12.0) * (0.48 + 0.52 * silkyMist);
  float outerFeather = exp(-outerD * 5.4) * (0.28 + 0.72 * silkyMist) * 0.40;
  float mistDensity = (rimFilament * 0.56 + innerMist * 0.56 + outerFeather) * edgeFade;

  // 2. 极小粒子流光聚集在边框周围并平滑向外羽化（双相恒定亮度流图：微幅向外羽散 + 沿框丝滑流转）
  float pPhaseA = fract(t * 0.22);
  float pPhaseB = fract(pPhaseA + 0.5);
  float pWA = 1.0 - abs(2.0 * pPhaseA - 1.0);
  float pWB = 1.0 - abs(2.0 * pPhaseB - 1.0);

  vec2 streamVec = normDir * 0.11 + tangDir * 0.16;
  vec2 coordA = phys - streamVec * pPhaseA;
  vec2 coordB = phys - streamVec * pPhaseB;

  // 越贴近边框粒子越密集，越往外自然稀疏羽化消散
  float featherDist = smoothstep(0.0, 0.22, outerD);
  float baseGate = mix(0.64, 0.36, rankNorm);
  float gate0 = mix(baseGate, 0.90, featherDist);
  float gate1 = mix(baseGate + 0.05, 0.92, featherDist);
  float gate2 = mix(baseGate + 0.02, 0.94, featherDist);

  // 三层等尺寸极细光尘（均约 1.9-2.6px 针尖流光，聚集于卡框外缘并向外平滑羽化）
  float d0 = microDustLayer(coordA, 36.0, uSeed * 19.0 + 1.3, gate0, 34.0) * pWA
           + microDustLayer(coordB, 36.0, uSeed * 19.0 + 1.3, gate0, 34.0) * pWB;
  float d1 = microDustLayer(coordA + tangDir * 0.035, 52.0, uSeed * 27.0 + 5.7, gate1, 26.0) * pWA
           + microDustLayer(coordB + tangDir * 0.035, 52.0, uSeed * 27.0 + 5.7, gate1, 26.0) * pWB;
  float d2 = microDustLayer(coordA - tangDir * 0.028, 68.0, uSeed * 37.0 + 11.1, gate2, 20.0) * pWA
           + microDustLayer(coordB - tangDir * 0.028, 68.0, uSeed * 37.0 + 11.1, gate2, 20.0) * pWB;

  float borderHug = smoothstep(-0.008, 0.012, sd) * edgeFade;
  float dustField = (
    d0 * exp(-outerD * 14.5) * 0.95 +
    d1 * exp(-outerD * 9.5)  * 0.88 +
    d2 * exp(-outerD * 6.8)  * 0.72
  ) * borderHug;

  // 沿边框丝滑扫过的连贯流光波带（温和流光律动，无粒子突兀显隐）
  float flowWave = 0.68 + 0.32 * sin(ang * 3.0 - uTime * 2.0 + outerD * 14.0 + silkyMist * 2.4);
  float dustGlow = dustField * (0.82 + 0.38 * flowWave);

  // 三色流彩梯度融合
  float colorBand = 0.5 + 0.5 * sin(ang * 2.0 + t * 0.78 + silkyMist * 1.8);
  vec3 mistCol = mix(uColorA.rgb, uColorB.rgb, clamp(colorBand * 0.66 + outerD * 1.7, 0.0, 1.0));
  mistCol = mix(mistCol, uColorC.rgb, rimFilament * 0.42);
  vec3 dustCol = mix(mistCol, uColorC.rgb, 0.62);
  dustCol = mix(dustCol, vec3(1.0, 0.99, 0.97), clamp(dustGlow * 0.46, 0.0, 0.72));

  float intensity = clamp(uColorA.a, 0.0, 1.25);
  float mistAlpha = clamp(mistDensity * intensity * 0.60, 0.0, 0.84);
  float dustAlpha = clamp(dustGlow * intensity * uColorB.a * 1.38, 0.0, 1.0);

  vec3 outRgb = mistCol * mistAlpha + dustCol * dustAlpha * 1.25;
  float outA = clamp(mistAlpha + dustAlpha * 0.88, 0.0, 1.0);
  gl_FragColor = vec4(outRgb, outA);
}
`;

export function createCardMistAuraShader(seed = 0) {
  return Shader.from({
    gl: { vertex: PERSPECTIVE_3D_VERT, fragment: CARD_MIST_AURA_FRAG },
    resources: {
      poseUniforms: {
        uModelMatrix: { value: m4Identity(), type: 'mat4x4<f32>' },
        uViewport: { value: new Float32Array([1280, 720]), type: 'vec2<f32>' },
        uZLocal: { value: -6.8, type: 'f32' },
        uPerspective: { value: PERSPECTIVE, type: 'f32' },
      },
      mistUniforms: {
        uColorA: { value: new Float32Array([0.35, 0.85, 1.0, 0.0]), type: 'vec4<f32>' },
        uColorB: { value: new Float32Array([0.65, 0.45, 1.0, 1.0]), type: 'vec4<f32>' },
        uColorC: { value: new Float32Array([1.0, 0.95, 0.82, 1.0]), type: 'vec4<f32>' },
        uTime: { value: 0, type: 'f32' },
        uRarityRank: { value: 1, type: 'f32' },
        uSeed: { value: seed, type: 'f32' },
      },
    },
  });
}

/* ---------- 3. 镀铝复合膜补充包着色器（28 齿热压锯齿 + 激光易撕 V 缺口 + 动态金属扫光） ---------- */
const PACK_FOIL_FRAG = /* glsl */ `
precision highp float;

varying vec2 vUV;

uniform sampler2D uTexture;
uniform float uGlintX;
uniform float uGlintOp;
uniform float uShinePos;
uniform float uShineOp;
uniform float uCurlShade;
uniform float uIsGodPack;
uniform float uTime;
uniform float uPackAspect; // packW / packH

// 包装袋精准外轮廓遮罩：上下 28 齿锯齿 + 两侧收腰 + y=11.4% 激光 V 型易撕缺口
float pouchSilhouetteAlpha(vec2 uv) {
  float teeth = 28.0;
  float toothH = (uPackAspect / teeth) * 0.5;
  float toothWave = abs(fract(uv.x * teeth) - 0.5) * 2.0; // 0 齿尖, 1 齿谷
  float topEdge = toothH * toothWave;
  float botEdge = 1.0 - toothH * toothWave;

  float aaY = 0.0022;
  float topA = smoothstep(topEdge - aaY, topEdge + aaY, uv.y);
  float botA = 1.0 - smoothstep(botEdge - aaY, botEdge + aaY, uv.y);

  // 两侧收腰 (2.4%) + 顶部/底部热压边展宽 + y=11.4% V 缺口 (4.7%)
  float bodyInset = 0.024 * smoothstep(0.056, 0.098, uv.y) * (1.0 - smoothstep(0.902, 0.944, uv.y));
  float notch = max(0.0, 1.0 - abs(uv.y - 0.114) / 0.0085) * 0.024;
  float sideMargin = bodyInset + notch;

  float aaX = 0.0032;
  float leftA = smoothstep(sideMargin - aaX, sideMargin + aaX, uv.x);
  float rightA = 1.0 - smoothstep(1.0 - sideMargin - aaX, 1.0 - sideMargin + aaX, uv.x);

  return topA * botA * leftA * rightA;
}

void main() {
  float maskA = pouchSilhouetteAlpha(vUV);
  if (maskA < 0.004) discard;

  vec4 tex = texture2D(uTexture, vUV);
  vec3 col = tex.rgb;

  // 随倾角游走的宽幅金属镜面反光带（等价 .pouch-face::before soft-light）
  float sweepCoord = vUV.x * 0.95 + vUV.y * 0.31 - uGlintX * 0.06;
  float band = exp(-pow((sweepCoord - 0.52) / 0.14, 2.0)) * 0.36
             + exp(-pow((sweepCoord - 0.52) / 0.045, 2.0)) * 0.18;
  float bodyMask = smoothstep(0.06, 0.13, vUV.y) * (1.0 - smoothstep(0.87, 0.94, vUV.y));
  col += vec3(1.0) * band * uGlintOp * bodyMask * 0.52;

  // 随倾角移动的枕式光泽与顶部封口反光
  float shineWave = exp(-pow((vUV.x - uShinePos) / 0.32, 2.0));
  col += vec3(0.95, 0.97, 1.0) * shineWave * uShineOp * 0.08 * bodyMask;

  // 欧皇全闪包流动黑金虹彩折射
  if (uIsGodPack > 0.5) {
    float p = (vUV.x * 2.2 + vUV.y * 1.4 - uGlintX * 0.18 + uTime * 0.08) * 6.28318;
    vec3 prism = 0.5 + 0.5 * cos(p + vec3(0.0, 2.1, 4.2));
    col += prism * bodyMask * (0.09 + band * 0.22);
  }

  // 卷曲撕条明暗遮罩
  col = mix(col, vec3(0.031, 0.039, 0.086), clamp(uCurlShade, 0.0, 0.65));

  gl_FragColor = vec4(col * maskA, maskA);
}
`;

export function createPackFoilShader(texture) {
  return Shader.from({
    gl: { vertex: PERSPECTIVE_3D_VERT, fragment: PACK_FOIL_FRAG },
    resources: {
      uTexture: texture.source,
      poseUniforms: {
        uModelMatrix: { value: m4Identity(), type: 'mat4x4<f32>' },
        uViewport: { value: new Float32Array([1280, 720]), type: 'vec2<f32>' },
        uZLocal: { value: 0, type: 'f32' },
        uPerspective: { value: PERSPECTIVE, type: 'f32' },
      },
      foilUniforms: {
        uGlintX: { value: 0, type: 'f32' },
        uGlintOp: { value: 0.82, type: 'f32' },
        uShinePos: { value: 0.5, type: 'f32' },
        uShineOp: { value: 0.88, type: 'f32' },
        uCurlShade: { value: 0, type: 'f32' },
        uIsGodPack: { value: 0, type: 'f32' },
        uTime: { value: 0, type: 'f32' },
        uPackAspect: { value: 0.63, type: 'f32' },
      },
    },
  });
}

/* ---------- 4. 亮银铝箔内衬 & 金属撕裂断茬着色器 ---------- */
const FOIL_LINING_FRAG = /* glsl */ `
precision highp float;

varying vec2 vUV;

uniform float uCurlShade;
uniform float uClipPouch;  // 1.0 = 应用包装袋锯齿轮廓（撕条内衬）, 0.0 = 金属撕裂断茬条
uniform float uPackAspect;
uniform float uShadowMode; // 1.0 = 断茬下方投影

float pouchSilhouetteAlpha(vec2 uv) {
  float teeth = 28.0;
  float toothH = (uPackAspect / teeth) * 0.5;
  float toothWave = abs(fract(uv.x * teeth) - 0.5) * 2.0;
  float topEdge = toothH * toothWave;
  float aaY = 0.0022;
  float topA = smoothstep(topEdge - aaY, topEdge + aaY, uv.y);

  float bodyInset = 0.024 * smoothstep(0.056, 0.098, uv.y);
  float notch = max(0.0, 1.0 - abs(uv.y - 0.114) / 0.0085) * 0.024;
  float sideMargin = bodyInset + notch;
  float aaX = 0.0032;
  float leftA = smoothstep(sideMargin - aaX, sideMargin + aaX, uv.x);
  float rightA = 1.0 - smoothstep(1.0 - sideMargin - aaX, 1.0 - sideMargin + aaX, uv.x);
  return topA * leftA * rightA;
}

void main() {
  float maskA = uClipPouch > 0.5 ? pouchSilhouetteAlpha(vUV) : 1.0;
  if (maskA < 0.004) discard;

  if (uShadowMode > 0.5) {
    float a = 0.44 * maskA;
    gl_FragColor = vec4(0.0, 0.0, 0.0, a);
    return;
  }

  // 多波段拉丝铝箔银色反光（等价 linear-gradient(97deg, #dde4f0, #fff 13%, #c3cde0 27%, #fff 45%...)）
  float s = vUV.x * 0.99 + vUV.y * 0.12;
  float wave = 0.5 + 0.5 * sin(s * 21.0 + 0.6);
  float spec = pow(0.5 + 0.5 * cos(s * 34.0 - 0.8), 3.0);
  vec3 silver = mix(vec3(0.74, 0.78, 0.86), vec3(0.98, 0.99, 1.0), wave * 0.65 + spec * 0.35);

  silver = mix(silver, vec3(0.031, 0.039, 0.086), clamp(uCurlShade, 0.0, 0.6));
  gl_FragColor = vec4(silver * maskA, maskA);
}
`;

export function createFoilLiningShader(clipPouch = true, shadowMode = false) {
  return Shader.from({
    gl: { vertex: PERSPECTIVE_3D_VERT, fragment: FOIL_LINING_FRAG },
    resources: {
      poseUniforms: {
        uModelMatrix: { value: m4Identity(), type: 'mat4x4<f32>' },
        uViewport: { value: new Float32Array([1280, 720]), type: 'vec2<f32>' },
        uZLocal: { value: 0, type: 'f32' },
        uPerspective: { value: PERSPECTIVE, type: 'f32' },
      },
      liningUniforms: {
        uCurlShade: { value: 0, type: 'f32' },
        uClipPouch: { value: clipPouch ? 1 : 0, type: 'f32' },
        uPackAspect: { value: 0.63, type: 'f32' },
        uShadowMode: { value: shadowMode ? 1 : 0, type: 'f32' },
      },
    },
  });
}

/* ---------- 5. 纯色/圆角 3D 厚度切片着色器（袋身侧边 & 卡牌 3 层厚度边） ---------- */
const SOLID_3D_FRAG = /* glsl */ `
precision highp float;

varying vec2 vUV;

uniform vec4 uColorVec;
uniform float uRadius;   // >0 则裁剪为圆角矩形（用于卡牌 3 层厚度边与阴影）
uniform float uAspect;   // w / h
uniform float uSoftness; // >0 为投影羽化

float roundedBoxSDF(vec2 uv, float r, float aspect, float inset) {
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  vec2 b = vec2(aspect * 0.5 - inset, 0.5 - inset) - vec2(r);
  vec2 d = abs(p) - max(b, vec2(0.0));
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r;
}

void main() {
  float a = uColorVec.a;
  if (uRadius > 0.0001) {
    if (uSoftness > 0.001) {
      float d = roundedBoxSDF(vUV, uRadius, uAspect, uSoftness);
      float t = clamp(1.0 - smoothstep(-uSoftness * 0.35, uSoftness, d), 0.0, 1.0);
      a *= t * t;
    } else {
      float d = roundedBoxSDF(vUV, uRadius, uAspect, 0.0);
      a *= 1.0 - smoothstep(-0.0028, 0.0028, d);
    }
  }
  if (a < 0.003) discard;
  gl_FragColor = vec4(uColorVec.rgb * a, a);
}
`;

export function createSolid3DShader() {
  return Shader.from({
    gl: { vertex: PERSPECTIVE_3D_VERT, fragment: SOLID_3D_FRAG },
    resources: {
      poseUniforms: {
        uModelMatrix: { value: m4Identity(), type: 'mat4x4<f32>' },
        uViewport: { value: new Float32Array([1280, 720]), type: 'vec2<f32>' },
        uZLocal: { value: 0, type: 'f32' },
        uPerspective: { value: PERSPECTIVE, type: 'f32' },
      },
      solidUniforms: {
        uColorVec: { value: new Float32Array([0.5, 0.5, 0.5, 1]), type: 'vec4<f32>' },
        uRadius: { value: 0, type: 'f32' },
        uAspect: { value: 0.5625, type: 'f32' },
        uSoftness: { value: 0, type: 'f32' },
      },
    },
  });
}

/* ---------- 6. 分区全息典藏卡牌正面着色器（6 阶显著差异 + 逆闪/棱镜独立工艺 + 画面与下方铭文同步 Color Flop 随角异色） ---------- */
const CARD_FRONT_FRAG = /* glsl */ `
precision highp float;

varying vec2 vUV;

uniform sampler2D uTexture;
uniform float uPx;            // 0..100
uniform float uPy;            // 0..100
uniform float uHyp;           // 0..1
uniform float uRarityRank;    // 1..6 (6 = LIVE RARE)
uniform float uVariant;       // 0=none, 1=reverse(逆闪蚀刻), 2=prism(棱镜碎冰)
uniform float uIsFullArt;     // 1.0 = Secret/LIVE 全幅卡, 0.0 = 金属框 + 铭牌卡
uniform float uIsLightPlaque; // 1.0 = 浅色铭牌(Common/Ultra), 0.0 = 深色铭牌(Rare/Holo)
uniform float uHoloScale;     // 0..1.6 全息强度系数（默认 1.0）
uniform float uGlitterScale;  // 0..1.6 细闪强度系数（默认 1.0）
uniform float uGlareScale;    // 0..1.6 反光清漆系数（默认 1.0）
uniform float uTime;

const float CARD_ASPECT = 0.5625; // 9 / 16
const float CORNER_R = 0.02925;   // 0.052 * 0.5625

float roundedBoxSDF(vec2 uv, vec2 center, vec2 halfSize, float r) {
  vec2 p = (uv - center) * vec2(CARD_ASPECT, 1.0);
  vec2 b = halfSize * vec2(CARD_ASPECT, 1.0) - vec2(r);
  vec2 d = abs(p) - b;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r;
}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec2 hash22(vec2 p) {
  float n = hash21(p);
  return vec2(n, hash21(p + n * 19.37 + 7.13));
}

float luma(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

// 物理薄膜干涉随角异色（Color Flop）：根据视角倾角与光程差平滑切换色相
vec3 thinFilmFlop(float opd, vec3 phaseShift) {
  return 0.52 + 0.48 * cos(6.28318 * (opd + phaseShift));
}

// 宝石级光学薄膜彩虹谱
vec3 holoSpectrum(float t) {
  float f = fract(t) * 5.0;
  vec3 c0 = vec3(0.98, 0.36, 0.68);
  vec3 c1 = vec3(1.00, 0.78, 0.32);
  vec3 c2 = vec3(0.32, 0.96, 0.64);
  vec3 c3 = vec3(0.24, 0.84, 1.00);
  vec3 c4 = vec3(0.62, 0.46, 1.00);
  if (f < 1.0) return mix(c0, c1, f);
  if (f < 2.0) return mix(c1, c2, f - 1.0);
  if (f < 3.0) return mix(c2, c3, f - 2.0);
  if (f < 4.0) return mix(c3, c4, f - 3.0);
  return mix(c4, c0, f - 4.0);
}

// 温和宝石级光泽混合（不会把高光亮部吹白）
vec3 jewelTint(vec3 base, vec3 foil, float strength) {
  vec3 modulated = foil * mix(vec3(0.38), base + vec3(0.26), 0.56);
  return base + modulated * strength;
}

vec3 blendSoftLight(vec3 base, vec3 blend) {
  return mix(
    2.0 * base * blend + base * base * (1.0 - 2.0 * blend),
    sqrt(max(base, vec3(0.0001))) * (2.0 * blend - 1.0) + 2.0 * base * (1.0 - blend),
    step(0.5, blend)
  );
}

// 程序化星尘细闪（多尺度微闪烁晶体）
float glitterMask(vec2 uv, vec2 tilt, float densityMul) {
  vec2 g1 = uv * vec2(78.0, 138.0);
  vec2 id1 = floor(g1);
  vec2 f1 = fract(g1) - 0.5;
  float h1 = hash21(id1);
  float phase1 = sin(h1 * 31.4 + tilt.x * 11.5 + tilt.y * 9.0 + uTime * 1.5);
  float thresh1 = mix(0.88, 0.72, clamp(densityMul - 1.0, 0.0, 1.0));
  float spark1 = smoothstep(thresh1, 0.99, h1) * smoothstep(0.38, 0.04, length(f1)) * smoothstep(0.18, 0.96, phase1);

  vec2 g2 = uv * vec2(132.0, 232.0) + 17.3;
  vec2 id2 = floor(g2);
  vec2 f2 = fract(g2) - 0.5;
  float h2 = hash21(id2);
  float phase2 = cos(h2 * 43.0 - tilt.x * 15.0 + tilt.y * 12.0);
  float thresh2 = mix(0.91, 0.76, clamp(densityMul - 1.0, 0.0, 1.0));
  float spark2 = smoothstep(thresh2, 0.996, h2) * smoothstep(0.42, 0.05, length(f2)) * smoothstep(0.22, 0.97, phase2);

  return clamp((spark1 * 1.1 + spark2 * 0.92) * densityMul, 0.0, 1.65);
}

// 棱镜星尘专属：碎冰钻石多面体晶面（每块晶面拥有独立法线倾角，随角度独立爆闪）
vec3 prismCrystalFacets(vec2 uv, vec2 tilt, float timeSec) {
  vec2 p = uv * vec2(11.5, 20.5);
  vec2 n = floor(p);
  vec2 f = fract(p);

  float minDist = 8.0;
  float secDist = 8.0;
  vec2 bestId = vec2(0.0);

  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 cellId = n + g;
      vec2 o = hash22(cellId);
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < minDist) {
        secDist = minDist;
        minDist = d;
        bestId = cellId;
      } else if (d < secDist) {
        secDist = d;
      }
    }
  }

  vec2 rnd = hash22(bestId + 13.7);
  vec2 facetNormal = (rnd - 0.5) * 2.2;
  float align = dot(normalize(facetNormal + vec2(0.001)), normalize(tilt + vec2(0.08, -0.05)));
  float glint = pow(clamp(align * 0.5 + 0.5, 0.0, 1.0), 4.2);
  float facetWave = 0.5 + 0.5 * sin(rnd.x * 18.0 + dot(tilt, vec2(8.0, -6.5)) + timeSec * 1.1);
  float edgeLine = smoothstep(0.11, 0.015, sqrt(secDist) - sqrt(minDist));

  vec3 facetCol = holoSpectrum(rnd.y + dot(tilt, vec2(1.4, -1.1)) + rnd.x * 0.4);
  return facetCol * (glint * 0.85 + facetWave * 0.35) + vec3(0.95, 0.98, 1.0) * edgeLine * (0.28 + glint * 0.45);
}

void main() {
  float outerSdf = roundedBoxSDF(vUV, vec2(0.5), vec2(0.5), CORNER_R);
  float cardAlpha = 1.0 - smoothstep(-0.0025, 0.0025, outerSdf);
  if (cardAlpha < 0.004) discard;

  vec3 base = texture2D(uTexture, vUV).rgb;
  vec2 ptr = vec2(uPx, uPy) * 0.01;
  vec2 tilt = ptr - 0.5;
  float tiltMag = length(tilt);

  // 亮度感知保护：人脸与高亮雪景保真，暗部与金属边充分流光
  float artLuma = luma(base);
  float lumaGrace = mix(1.0, 0.28, smoothstep(0.54, 0.93, artLuma));
  float whiteGuard = mix(1.0, 0.20, smoothstep(0.60, 0.93, artLuma));

  // 分区遮罩（画窗 / 外框 / 下方铭牌 + 铭牌文字墨迹检测）
  float holoRegion = 1.0;
  float isBorderZone = 0.0;
  float plaqueMask = 0.0;
  float textInkMask = 0.0;

  if (uIsFullArt < 0.5) {
    float plaqueSdf = roundedBoxSDF(vUV, vec2(0.5, 0.832), vec2(0.436, 0.126), 0.017);
    plaqueMask = 1.0 - smoothstep(-0.002, 0.002, plaqueSdf);
    holoRegion = 1.0 - plaqueMask;

    float winSdf = roundedBoxSDF(vUV, vec2(0.5, 0.3645), vec2(0.436, 0.3225), 0.019);
    float inWindow = 1.0 - smoothstep(-0.002, 0.002, winSdf);
    isBorderZone = holoRegion * (1.0 - inWindow);

    // 精准提取下方铭牌上的文字、标签与装饰星徽（浅底提取深色字，深底提取亮色字）
    float inkDetect = uIsLightPlaque > 0.5
      ? smoothstep(0.66, 0.30, artLuma)
      : smoothstep(0.24, 0.54, artLuma);
    float innerPlaque = 1.0 - smoothstep(-0.016, -0.004, plaqueSdf);
    textInkMask = plaqueMask * innerPlaque * inkDetect;

    if (uRarityRank < 1.5 && uVariant < 0.5) {
      holoRegion = inWindow;
    }
  } else {
    float innerArtSdf = roundedBoxSDF(vUV, vec2(0.5, 0.48), vec2(0.41, 0.41), 0.016);
    float inCenterArt = 1.0 - smoothstep(-0.02, 0.02, innerArtSdf);
    isBorderZone = 1.0 - inCenterArt;

    // 全幅精装卡下方铭文区（y=0.77..0.96）同样提取高对比文字墨迹施加随角异色
    float lowerBand = smoothstep(0.76, 0.82, vUV.y) * smoothstep(0.97, 0.93, vUV.y) *
                      smoothstep(0.08, 0.14, vUV.x) * smoothstep(0.92, 0.86, vUV.x);
    textInkMask = lowerBand * smoothstep(0.38, 0.72, artLuma);
    holoRegion = mix(1.0, 0.55, lowerBand * (1.0 - textInkMask));
  }

  // ---- 核心 Color Flop（随角异色）光程场：同时驱动画面与下方文字 ----
  vec2 dir112 = vec2(0.927, 0.375);
  float viewAngle = dot(tilt, vec2(1.65, -1.25)) + tiltMag * 0.75;
  float spatialShift = dot(vUV - 0.5, vec2(0.58, 0.42));
  float flopPhase = viewAngle * 0.92 + spatialShift * 0.65;

  // 各稀有度专属随角异色色相带
  vec3 flopRare   = mix(vec3(0.42, 0.48, 1.00), vec3(0.84, 0.42, 1.00), 0.5 + 0.5 * sin(flopPhase * 5.2));
  vec3 flopHolo   = thinFilmFlop(flopPhase * 1.15, vec3(0.0, 0.33, 0.67));
  vec3 flopUltra  = mix(vec3(1.00, 0.82, 0.30), thinFilmFlop(flopPhase * 1.05 + 0.12, vec3(0.05, 0.38, 0.72)), 0.58);
  vec3 flopSecret = thinFilmFlop(flopPhase * 1.35 + uTime * 0.08, vec3(0.0, 0.28, 0.62));
  vec3 flopLive   = thinFilmFlop(flopPhase * 1.55 + uTime * 0.18, vec3(0.10, 0.42, 0.76));

  float sweepPos = dot(vUV, dir112) - 0.56 - tilt.x * 1.05 + tilt.y * 0.72;
  float holoBand = 0.24 + 0.76 * exp(-pow(sweepPos * 2.4, 2.0));
  float borderBoost = mix(1.0, 1.52, isBorderZone);

  float rainbowCoord = dot(vUV, dir112) * 1.55 + viewAngle * 0.85;
  vec3 rainbow = holoSpectrum(rainbowCoord);
  float glitterDensity = uVariant > 1.5 ? 1.85 : (uVariant > 0.5 ? 1.25 : 1.0);
  float sparkle = glitterMask(vUV, tilt, glitterDensity) * uGlitterScale;

  vec3 col = base;
  float hScale = uHoloScale;
  vec3 activeTextFlop = flopHolo;
  float textFlopStrength = 0.0;

  // --- 六阶稀有度差异化光学（显著拉大 Common -> Rare -> Holo -> Ultra -> Secret -> LIVE 层次） ---
  if (uRarityRank < 1.5) {
    // Tier 1 Common：极克制温润哑光，保留一点点细微星尘（衬托高阶闪卡）
    if (uVariant < 0.5) {
      float spAmt = (0.04 + uHyp * 0.08) * holoRegion * whiteGuard;
      col += vec3(0.95, 0.92, 0.86) * sparkle * spAmt;
      activeTextFlop = mix(vec3(0.86, 0.74, 0.54), vec3(0.72, 0.82, 0.94), 0.5 + 0.5 * sin(flopPhase * 3.5));
      textFlopStrength = 0.16 * (0.3 + uHyp * 0.7);
    }
  } else if (uRarityRank < 2.5) {
    // Tier 2 Rare：紫蓝双色薄膜随角异色 + 柔和丝绸扫光
    float silkBand = exp(-pow((sweepPos + 0.08) * 3.2, 2.0));
    float foilStr = (0.16 + uHyp * 0.26) * (0.4 + 0.6 * silkBand) * lumaGrace * borderBoost * holoRegion * hScale;
    col = jewelTint(col, flopRare, foilStr);
    col += flopRare * sparkle * (0.12 + uHyp * 0.18) * whiteGuard * holoRegion;
    activeTextFlop = flopRare;
    textFlopStrength = 0.48 * (0.45 + uHyp * 0.55);
  } else if (uRarityRank < 3.5) {
    // Tier 3 Holo：112° 衍射光栅彩虹条纹 + 鲜明随角异色
    float grating = 0.65 + 0.35 * sin(dot(vUV, vec2(180.0, 74.0)) + tilt.x * 28.0);
    vec3 holoCol = mix(rainbow, flopHolo, 0.52) * grating;
    float foilStr = (0.24 + uHyp * 0.36) * holoBand * lumaGrace * borderBoost * holoRegion * hScale;
    col = jewelTint(col, holoCol, foilStr);
    col += flopHolo * sparkle * (0.24 + uHyp * 0.34) * whiteGuard * holoRegion;
    activeTextFlop = mix(flopHolo, rainbow, 0.4);
    textFlopStrength = 0.72 * (0.5 + uHyp * 0.5);
  } else if (uRarityRank < 4.5) {
    // Tier 4 Ultra：皇家鎏金放射光束 + 金翠玫三色薄膜随角异色 + 金箔细闪
    vec2 d1 = (vUV - vec2(0.5, 0.36)) * vec2(CARD_ASPECT, 1.0);
    float a1 = atan(d1.y, d1.x) + uPx * 0.022;
    float ray = fract(a1 / 0.17453);
    float burst = smoothstep(0.22, 0.03, abs(ray - 0.45));
    vec3 ultraFoil = mix(flopUltra, vec3(1.0, 0.88, 0.46), burst * 0.62);
    float foilStr = (0.26 + uHyp * 0.38) * (0.38 + 0.62 * holoBand) * lumaGrace * borderBoost * holoRegion * hScale;
    col = jewelTint(col, ultraFoil, foilStr);
    col += (vec3(1.0, 0.90, 0.54) * burst * 0.11 + flopUltra * sparkle * 0.34) * (0.38 + uHyp * 0.68) * whiteGuard * holoRegion;
    activeTextFlop = flopUltra;
    textFlopStrength = 0.88 * (0.55 + uHyp * 0.45);
  } else if (uRarityRank < 5.5) {
    // Tier 5 Secret：双向对旋激光星芒 + 深邃粉青金三段随角异色
    vec2 d1 = (vUV - vec2(0.5, 0.35)) * vec2(CARD_ASPECT, 1.0);
    float a1 = atan(d1.y, d1.x) + uPx * 0.028;
    float ray1 = fract(a1 / 0.41888);
    vec3 beam1 = vec3(1.0, 0.36, 0.86) * smoothstep(0.18, 0.04, abs(ray1 - 0.09))
               + vec3(0.28, 0.92, 1.0) * smoothstep(0.18, 0.04, abs(ray1 - 0.58));

    vec2 d2 = (vUV - vec2(0.5, 0.58)) * vec2(CARD_ASPECT, 1.0);
    float a2 = atan(d2.y, d2.x) + (100.0 - uPy) * 0.028;
    float ray2 = fract(a2 / 0.2618);
    vec3 beam2 = vec3(1.0, 0.86, 0.38) * smoothstep(0.22, 0.04, abs(ray2 - 0.12));

    float regionScale = mix(0.66, 1.42, isBorderZone) * holoRegion;
    vec3 secretFoil = flopSecret * 0.56 + beam1 * 0.38 + beam2 * 0.32;
    float foilStr = (0.26 + uHyp * 0.38) * (0.42 + 0.58 * holoBand) * lumaGrace * regionScale * hScale;
    col = jewelTint(col, secretFoil, foilStr);
    col += mix(vec3(1.0, 0.94, 0.80), flopSecret, 0.45) * sparkle * (0.26 + uHyp * 0.36) * whiteGuard * regionScale;
    activeTextFlop = flopSecret;
    textFlopStrength = 0.96 * (0.6 + uHyp * 0.4);
  } else {
    // Tier 6 LIVE RARE：液态极光三棱对旋 + 动态色散波 + 全幅极光随角异色
    vec2 d1 = (vUV - vec2(0.5, 0.36)) * vec2(CARD_ASPECT, 1.0);
    float a1 = atan(d1.y, d1.x) + uPx * 0.026 + uTime * 0.38;
    float ray1 = fract(a1 / 0.3927);
    vec3 auroraBeam = vec3(0.0, 0.98, 0.85) * smoothstep(0.20, 0.04, abs(ray1 - 0.14))
                    + vec3(1.0, 0.38, 0.88) * smoothstep(0.20, 0.04, abs(ray1 - 0.52))
                    + vec3(1.0, 0.88, 0.40) * smoothstep(0.20, 0.04, abs(ray1 - 0.84));

    float auroraWave = 0.5 + 0.5 * sin(vUV.x * 8.0 - vUV.y * 5.6 + uTime * 2.1 + tilt.x * 5.2);
    vec3 liveSpectrum = mix(flopLive, mix(vec3(0.04, 0.98, 0.86), vec3(1.0, 0.40, 0.88), auroraWave), 0.55);

    float regionScale = mix(0.58, 1.52, isBorderZone) * holoRegion;
    vec3 liveFoil = liveSpectrum * 0.58 + auroraBeam * 0.42 + rainbow * 0.25;
    float foilStr = (0.25 + uHyp * 0.36) * (0.50 + 0.50 * holoBand) * lumaGrace * regionScale * hScale;
    col = jewelTint(col, liveFoil, foilStr);
    col += mix(vec3(0.72, 1.0, 0.96), flopLive, 0.55) * sparkle * (0.30 + uHyp * 0.38) * whiteGuard * regionScale;
    activeTextFlop = flopLive;
    textFlopStrength = 1.0;
  }

  // --- 独立异画闪膜工艺叠加（对全 6 阶均生效！彻底拉开 原版 / 逆闪 / 棱镜 的视觉差距） ---
  if (uVariant > 0.5 && uVariant < 1.5) {
    // 1. 逆闪异画 (Reverse Foil)：激光交叉拉丝金属蚀刻 + 强烈银紫青金随角异色 + 边框加倍金属反光
    float etch1 = 0.5 + 0.5 * sin((vUV.x * 210.0 + vUV.y * 130.0) + tilt.x * 22.0);
    float etch2 = 0.5 + 0.5 * sin((vUV.x * 130.0 - vUV.y * 210.0) - tilt.y * 18.0);
    float brushedMetal = mix(etch1, etch1 * etch2, 0.48);
    vec3 revFlop = thinFilmFlop(flopPhase * 1.75 + 0.22, vec3(0.08, 0.36, 0.74));
    vec3 chromeSheen = mix(vec3(0.90, 0.95, 1.0), revFlop, 0.72) * (0.55 + 0.65 * brushedMetal);

    float revMask = mix(0.62, 1.48, isBorderZone) * holoRegion;
    float revStr = (0.26 + uHyp * 0.36) * (0.45 + 0.55 * holoBand) * lumaGrace * revMask * hScale;
    col = jewelTint(col, chromeSheen, revStr);
    // 逆闪标志性金属扫描高光带
    float revSlash = smoothstep(0.09, 0.01, abs(sweepPos - 0.14)) * (0.35 + 0.65 * brushedMetal);
    col += revFlop * revSlash * (0.22 + uHyp * 0.28) * whiteGuard * revMask * hScale;
    activeTextFlop = mix(activeTextFlop, revFlop, 0.72);
    textFlopStrength = max(textFlopStrength, 0.92);
  } else if (uVariant >= 1.5) {
    // 2. 棱镜星尘 (Prism Stardust)：碎冰钻石多面体晶面切光 + 3x 彩色钻粉爆闪
    vec3 facets = prismCrystalFacets(vUV, tilt, uTime);
    vec3 prismFlop = thinFilmFlop(flopPhase * 2.05 + 0.45, vec3(0.0, 0.33, 0.66));
    float prismMask = mix(0.72, 1.45, isBorderZone) * holoRegion;
    float prismStr = (0.28 + uHyp * 0.40) * lumaGrace * prismMask * hScale;
    col = jewelTint(col, facets * 0.85 + prismFlop * 0.45, prismStr);
    // 彩色钻石火彩粒子
    vec3 fireCol = holoSpectrum(hash21(floor(vUV * vec2(78.0, 138.0))) + flopPhase * 1.4);
    col += fireCol * sparkle * (0.38 + uHyp * 0.46) * whiteGuard * prismMask;
    activeTextFlop = mix(prismFlop, facets, 0.45);
    textFlopStrength = 1.0;
  }

  // --- 下方铭牌文字 / 徽章专属 Color Flop 随角异色偏光 ---
  if (textInkMask > 0.01 && textFlopStrength > 0.01) {
    float textSweep = exp(-pow((vUV.x * 1.15 - 0.55 - tilt.x * 1.35 + tilt.y * 0.45) * 2.6, 2.0));
    float textGlint = smoothstep(0.14, 0.01, abs(vUV.x - (0.5 + tilt.x * 0.95)));
    vec3 flopColor = mix(activeTextFlop, vec3(1.0, 0.98, 0.92), textGlint * 0.55);

    if (uIsFullArt < 0.5 && uIsLightPlaque > 0.5) {
      // 浅色铭牌深色雕刻字：压印金属偏光染色 + 镜面掠光，保持高对比易读
      vec3 metallicInk = mix(base, flopColor * 0.72, textFlopStrength * (0.48 + 0.42 * textSweep) * hScale);
      metallicInk += flopColor * textGlint * 0.34 * textFlopStrength * hScale;
      col = mix(col, metallicInk, textInkMask);
    } else {
      // 深色铭牌 & 全幅精装卡亮色烫金字：强随角异色流彩 + 扫光高光
      vec3 glowingInk = mix(base, flopColor * 1.12, textFlopStrength * (0.58 + 0.36 * textSweep) * hScale);
      glowingInk += flopColor * (textGlint * 0.42 + sparkle * 0.22) * textFlopStrength * hScale;
      col = mix(col, glowingInk, textInkMask);
    }
  }

  // 铭牌底板微弱清漆随角流动光（不遮字、提升实体卡一体感）
  if (plaqueMask > 0.01 && uRarityRank >= 3.0) {
    float pSweep = exp(-pow((vUV.x - 0.5 - tilt.x * 1.1) * 3.0, 2.0));
    col += activeTextFlop * pSweep * plaqueMask * (1.0 - textInkMask) * 0.055 * hScale;
  }

  // foil-glare：轻盈径向镜面高光
  float glareDist = length((vUV - ptr) * vec2(CARD_ASPECT, 1.0));
  float glareVal = smoothstep(0.68, 0.0, glareDist);
  float glareOp = (0.06 + uHyp * 0.17) * whiteGuard * uGlareScale * (uIsFullArt > 0.5 ? 0.82 : mix(0.28, 1.0, holoRegion));
  col = mix(col, blendSoftLight(col, mix(vec3(0.42), vec3(0.94), glareVal)), glareOp);

  // foil-clearcoat：典藏亚克力清漆斜切双玻璃反光带
  float ccShift = (1.0 - ptr.x) * 0.85;
  float ccCoord = vUV.x * 0.927 + vUV.y * 0.375 - ccShift * 0.55;
  float band1 = smoothstep(0.048, 0.006, abs(ccCoord - 0.44)) * (uVariant > 0.5 ? 0.22 : 0.16);
  float band2 = smoothstep(0.018, 0.003, abs(ccCoord - 0.53)) * (uVariant > 0.5 ? 0.14 : 0.09);
  float ccVertMask = 1.0 - smoothstep(0.36, 0.84, vUV.y);
  col += vec3(1.0) * (band1 + band2) * ccVertMask * (0.32 + uHyp * 0.54) * whiteGuard * uGlareScale;

  // 局部轻盈光斑 + 顶部微光边缘
  float spot = exp(-dot((vUV - ptr) * vec2(3.0, 5.0), (vUV - ptr) * vec2(3.0, 5.0)));
  col += vec3(1.0) * spot * (0.02 + uHyp * 0.09) * whiteGuard * uGlareScale;
  col += vec3(1.0) * smoothstep(0.10, 0.0, vUV.y) * 0.06 * whiteGuard * uGlareScale;

  // 3D 悬浮浮雕与侧视倒角材质（基于亮度梯度重建微浮雕法线，在 360° 侧视/斜视角下产生真实金属凸起高光与凹陷微影）
  vec2 eStep = vec2(0.0034, 0.0019);
  float hL = dot(texture2D(uTexture, clamp(vUV - vec2(eStep.x, 0.0), 0.002, 0.998)).rgb, vec3(0.299, 0.587, 0.114));
  float hR = dot(texture2D(uTexture, clamp(vUV + vec2(eStep.x, 0.0), 0.002, 0.998)).rgb, vec3(0.299, 0.587, 0.114));
  float hU = dot(texture2D(uTexture, clamp(vUV - vec2(0.0, eStep.y), 0.002, 0.998)).rgb, vec3(0.299, 0.587, 0.114));
  float hD = dot(texture2D(uTexture, clamp(vUV + vec2(0.0, eStep.y), 0.002, 0.998)).rgb, vec3(0.299, 0.587, 0.114));
  vec2 reliefGrad = vec2(hR - hL, hD - hU);
  float reliefMag = clamp(length(reliefGrad) * 4.2, 0.0, 1.0);
  vec2 lightDir2D = normalize(vec2((ptr.x - 0.5) * 2.2 + 0.25, (ptr.y - 0.5) * 2.2 - 0.35));
  float bevelLit = dot(reliefGrad, lightDir2D) * (2.2 + uHyp * 3.4);
  float reliefWeight = mix(0.22, 0.62, clamp((uRarityRank - 1.0) / 5.0, 0.0, 1.0)) + (uVariant > 0.5 ? 0.18 : 0.0);
  // 浮雕受光面高光（带随角异色金属反光）与背光面微雕阴影
  vec3 embossHighlight = mix(vec3(1.0, 0.98, 0.94), activeTextFlop, uRarityRank >= 3.0 || uVariant > 0.5 ? 0.58 : 0.18);
  col += embossHighlight * max(0.0, bevelLit) * reliefWeight * (0.55 + uHyp * 0.85) * whiteGuard * uGlareScale;
  col -= vec3(0.18, 0.16, 0.22) * max(0.0, -bevelLit) * reliefWeight * (0.45 + uHyp * 0.55);
  // 侧视菲涅尔悬浮边缘光（旋转到斜角/侧角时轮廓浮雕感显著增强）
  float edgeFresnel = smoothstep(-0.045, -0.002, outerSdf) * pow(clamp(uHyp, 0.0, 1.0), 1.35);
  col += mix(vec3(0.95, 0.96, 1.0), activeTextFlop, 0.62) * edgeFresnel * (0.20 + reliefMag * 0.22) * uGlareScale;

  // 卡片斜切内高光边（按 6 阶稀有度与异画工艺呈现不同流动金属边）
  float rimLine = smoothstep(-0.009, -0.001, outerSdf);
  if (uRarityRank >= 5.5) {
    float rimPhase = 0.5 + 0.5 * sin(vUV.x * 6.0 + vUV.y * 10.0 - uTime * 3.4);
    vec3 liveRim = mix(vec3(0.0, 0.98, 0.86), vec3(1.0, 0.42, 0.88), rimPhase);
    liveRim = mix(liveRim, vec3(1.0, 0.88, 0.44), 0.35 * (0.5 + 0.5 * cos(vUV.y * 8.0 + uTime * 2.2)));
    col = mix(col, liveRim, rimLine * 0.86);
  } else if (uRarityRank >= 4.5) {
    col = mix(col, mix(vec3(1.0, 0.82, 0.44), flopSecret, 0.42), rimLine * 0.72);
  } else if (uRarityRank >= 3.5) {
    col = mix(col, mix(vec3(1.0, 0.86, 0.42), flopUltra, 0.35), rimLine * 0.56);
  } else if (uVariant >= 1.5) {
    col = mix(col, activeTextFlop, rimLine * 0.55);
  } else if (uVariant > 0.5) {
    col = mix(col, mix(vec3(0.92, 0.96, 1.0), activeTextFlop, 0.5), rimLine * 0.48);
  } else {
    col = mix(col, vec3(0.95), rimLine * (uRarityRank >= 2.5 ? 0.32 : 0.16));
  }

  gl_FragColor = vec4(clamp(col, 0.0, 1.0) * cardAlpha, cardAlpha);
}
`;

export function createCardFrontShader(texture) {
  return Shader.from({
    gl: { vertex: PERSPECTIVE_3D_VERT, fragment: CARD_FRONT_FRAG },
    resources: {
      uTexture: texture.source,
      poseUniforms: {
        uModelMatrix: { value: m4Identity(), type: 'mat4x4<f32>' },
        uViewport: { value: new Float32Array([1280, 720]), type: 'vec2<f32>' },
        uZLocal: { value: 0.6, type: 'f32' },
        uPerspective: { value: PERSPECTIVE, type: 'f32' },
      },
      holoUniforms: {
        uPx: { value: 50, type: 'f32' },
        uPy: { value: 50, type: 'f32' },
        uHyp: { value: 0, type: 'f32' },
        uRarityRank: { value: 1, type: 'f32' },
        uVariant: { value: 0, type: 'f32' },
        uIsFullArt: { value: 0, type: 'f32' },
        uIsLightPlaque: { value: 0, type: 'f32' },
        uHoloScale: { value: 1, type: 'f32' },
        uGlitterScale: { value: 1, type: 'f32' },
        uGlareScale: { value: 1, type: 'f32' },
        uTime: { value: 0, type: 'f32' },
      },
    },
  });
}

/* ---------- 7. 星盘玑镂压纹卡背着色器（含悬念高罕呼吸边光与悬停宝石点亮） ---------- */
const CARD_BACK_FRAG = /* glsl */ `
precision highp float;

varying vec2 vUV;

uniform sampler2D uTexture;
uniform vec3 uAuraColor;
uniform float uAuraActive;  // 0..1 未翻开且落定后的高罕悬念光
uniform float uIsSecret;    // 1.0 = Secret 粉青交替呼吸
uniform float uIsLive;      // 1.0 = LIVE RARE 三色极光流波
uniform float uHovered;     // 0..1 悬停高亮
uniform float uTime;

const float CARD_ASPECT = 0.5625;
const float CORNER_R = 0.02925;

float roundedBoxSDF(vec2 uv) {
  vec2 p = (uv - 0.5) * vec2(CARD_ASPECT, 1.0);
  vec2 b = vec2(CARD_ASPECT * 0.5, 0.5) - vec2(CORNER_R);
  vec2 d = abs(p) - b;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - CORNER_R;
}

void main() {
  float sdf = roundedBoxSDF(vUV);
  float cardAlpha = 1.0 - smoothstep(-0.0025, 0.0025, sdf);
  if (cardAlpha < 0.004) discard;

  vec3 col = texture2D(uTexture, vUV).rgb;

  vec3 auraCol = uAuraColor;
  if (uIsLive > 0.5) {
    float phase = vUV.x * 2.4 + vUV.y * 3.2 - uTime * 2.6;
    float w1 = 0.5 + 0.5 * sin(phase);
    float w2 = 0.5 + 0.5 * cos(phase * 0.85 + 1.4);
    auraCol = mix(vec3(0.0, 0.96, 0.84), vec3(1.0, 0.42, 0.86), w1);
    auraCol = mix(auraCol, vec3(1.0, 0.86, 0.42), w2 * 0.45);
  } else if (uIsSecret > 0.5) {
    float wave = 0.5 + 0.5 * sin(uTime * 4.188);
    auraCol = mix(vec3(1.0, 0.36, 0.84), vec3(0.36, 0.90, 1.0), wave);
  }

  // 高罕未翻开呼吸边框与边缘内辉光
  if (uAuraActive > 0.01) {
    float edgeBand = smoothstep(-0.028, -0.002, sdf);
    float crispRim = smoothstep(-0.008, -0.001, sdf);
    float pulse = 0.82 + 0.18 * sin(uTime * 3.2);
    col += auraCol * (edgeBand * 0.34 + crispRim * 0.72) * uAuraActive * pulse;
  }

  // 悬停时中心星盘宝石增亮与流光
  float centerDist = length((vUV - vec2(0.5, 0.472)) * vec2(CARD_ASPECT, 1.0));
  float crestGlow = exp(-pow(centerDist / 0.13, 2.0));
  col += mix(vec3(1.0, 0.92, 0.72), auraCol, uAuraActive * 0.7) * crestGlow * (0.14 + uHovered * 0.48);

  gl_FragColor = vec4(clamp(col, 0.0, 1.0) * cardAlpha, cardAlpha);
}
`;

export function createCardBackShader(texture) {
  return Shader.from({
    gl: { vertex: PERSPECTIVE_3D_VERT, fragment: CARD_BACK_FRAG },
    resources: {
      uTexture: texture.source,
      poseUniforms: {
        uModelMatrix: { value: m4Identity(), type: 'mat4x4<f32>' },
        uViewport: { value: new Float32Array([1280, 720]), type: 'vec2<f32>' },
        uZLocal: { value: 5.2, type: 'f32' },
        uPerspective: { value: PERSPECTIVE, type: 'f32' },
      },
      backUniforms: {
        uAuraColor: { value: new Float32Array([0.89, 0.83, 0.66]), type: 'vec3<f32>' },
        uAuraActive: { value: 0, type: 'f32' },
        uIsSecret: { value: 0, type: 'f32' },
        uIsLive: { value: 0, type: 'f32' },
        uHovered: { value: 0, type: 'f32' },
        uTime: { value: 0, type: 'f32' },
      },
    },
  });
}

/* ---------- 8. 角标贴图 3D 透视着色器（NEW / 异画戳记） ---------- */
const BADGE_3D_FRAG = /* glsl */ `
precision highp float;

varying vec2 vUV;
uniform sampler2D uTexture;
uniform float uAlpha;

void main() {
  vec4 t = texture2D(uTexture, vUV);
  gl_FragColor = t * uAlpha;
}
`;

export function createBadge3DShader(texture) {
  return Shader.from({
    gl: { vertex: PERSPECTIVE_3D_VERT, fragment: BADGE_3D_FRAG },
    resources: {
      uTexture: texture.source,
      poseUniforms: {
        uModelMatrix: { value: m4Identity(), type: 'mat4x4<f32>' },
        uViewport: { value: new Float32Array([1280, 720]), type: 'vec2<f32>' },
        uZLocal: { value: 1.2, type: 'f32' },
        uPerspective: { value: PERSPECTIVE, type: 'f32' },
      },
      badgeUniforms: {
        uAlpha: { value: 1, type: 'f32' },
      },
    },
  });
}

export function hexToRgbNorm(hex, out = [1, 1, 1]) {
  if (typeof hex === 'string') {
    const clean = hex.replace('#', '');
    if (clean.length === 6) {
      out[0] = parseInt(clean.slice(0, 2), 16) / 255;
      out[1] = parseInt(clean.slice(2, 4), 16) / 255;
      out[2] = parseInt(clean.slice(4, 6), 16) / 255;
    }
  } else if (typeof hex === 'number') {
    out[0] = ((hex >> 16) & 255) / 255;
    out[1] = ((hex >> 8) & 255) / 255;
    out[2] = (hex & 255) / 255;
  }
  return out;
}
