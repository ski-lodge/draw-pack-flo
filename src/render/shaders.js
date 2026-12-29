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

/* ---------- 1. 典藏展厅穹拱双光效舞台背景着色器（暗房墨玉圣殿 / 白昼天光青石展廊） ---------- */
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
  vec2 ap = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
  float sideDist = abs(uv.x - 0.5) * 2.0;

  // 1. 居中典藏穹拱壁龛（自适应竖屏手机与宽屏桌面，优雅框定中央卡包与卡牌）
  float floorY = 0.768;
  float aboveFloor = 1.0 - smoothstep(floorY - 0.014, floorY + 0.010, uv.y);
  float floorMask = smoothstep(floorY - 0.010, floorY + 0.018, uv.y);
  float fy = clamp((uv.y - floorY) / max(0.001, 1.0 - floorY), 0.0, 1.0);

  float archHalfW = min(0.39 * aspect, 0.37);
  float archTopY = -0.355;
  float archSpringY = archTopY + archHalfW * 0.88;
  float dxNorm = abs(ap.x) / max(0.001, archHalfW);
  float dyDome = (ap.y - archSpringY) / max(0.001, archHalfW * 0.88);
  float archRad = (ap.y < archSpringY) ? length(vec2(dxNorm, dyDome)) : dxNorm;

  float inArch = smoothstep(1.012, 0.962, archRad) * aboveFloor;
  float archAO = smoothstep(0.68, 1.0, archRad) * inArch;
  float archRim = exp(-pow((archRad - 0.996) * 86.0, 2.0)) * aboveFloor;
  float archRimOuter = exp(-pow((archRad - 1.062) * 96.0, 2.0)) * aboveFloor * 0.52;

  // 两侧柔和建筑柱廊（远景轻柔光影，避免竖屏出现生硬粗条纹）
  float pilasterMask = smoothstep(1.04, 1.38, archRad) * aboveFloor;
  float fluteWave = 0.5 + 0.5 * cos(sideDist * 26.0 * 3.14159265 + sin(uTime * 0.16) * 0.3);
  float fluteSoft = pow(fluteWave, 2.2) * pilasterMask;
  float fluteCrest = pow(fluteWave, 9.0) * pilasterMask;

  // 展厅地坪透视线 + 悬浮展示台光环 + 丝绸焦散
  float horizonRim = exp(-pow((uv.y - floorY) * 230.0, 2.0)) * (0.35 + 0.65 * (1.0 - sideDist * 0.55));
  vec2 ringP = vec2(ap.x / max(0.001, archHalfW * 0.76), (uv.y - (floorY + 0.068)) / 0.044);
  float ringDist = length(ringP);
  float pedestalRing = exp(-pow((ringDist - 1.0) * 14.0, 2.0)) * floorMask;
  float pedestalInner = exp(-pow((ringDist - 0.64) * 18.0, 2.0)) * floorMask * 0.45;
  float pedestalGlow = exp(-ringDist * ringDist * 1.45) * floorMask;

  float caustic1 = sin((uv.x - 0.5) * 16.0 + fy * 6.0 + uTime * 0.24) * cos((uv.x - 0.5) * 10.0 - fy * 8.0 - uTime * 0.17);
  float caustic2 = sin((uv.x - 0.5) * 25.0 - fy * 11.0 + 1.4 + uTime * 0.12) * 0.5 + 0.5;
  float caustic = smoothstep(0.30, 0.92, caustic1 * 0.5 + 0.5) * caustic2 * floorMask * (1.0 - smoothstep(0.18, 0.92, sideDist));

  // 舞台顶部柔和锥形聚光
  vec2 spotDir = uv - vec2(0.5, -0.18);
  float spotAngle = abs(atan(spotDir.x * aspect, max(0.001, spotDir.y)));
  float spotBeam = smoothstep(0.42, 0.0, spotAngle) * smoothstep(1.02, 0.08, uv.y);
  float spotCore = smoothstep(0.16, 0.0, spotAngle) * smoothstep(0.92, 0.04, uv.y);

  // 慢漂浮星尘微粒（双层景深，营造博物馆空气纵深感）
  float motes = 0.0;
  for (int i = 0; i < 2; i++) {
    float fi = float(i);
    float scale = 13.0 + fi * 10.0;
    vec2 gridUv = vec2(ap.x, uv.y) * scale + vec2(sin(uTime * (0.13 + fi * 0.06) + uv.y * 2.4) * 0.22, uTime * (0.14 + fi * 0.08));
    vec2 cell = floor(gridUv);
    vec2 f = fract(gridUv) - 0.5;
    float rnd = hash12(cell + fi * 37.0);
    if (rnd > 0.87) {
      vec2 jitter = vec2(hash12(cell + 13.7) - 0.5, hash12(cell + 51.3) - 0.5) * 0.56;
      float d = length(f - jitter);
      float twinkle = 0.42 + 0.58 * sin(uTime * (1.5 + rnd * 2.4) + rnd * 62.8);
      motes += smoothstep(0.105, 0.015, d) * twinkle * (0.58 - fi * 0.20);
    }
  }
  float moteMask = exp(-dot(ap * vec2(2.1, 1.45), ap * vec2(2.1, 1.45))) * aboveFloor;
  motes *= moteMask;

  // =========================================================================
  // A. 暗房聚光展台（Obsidian Emerald & Champagne-Gold Observatory）
  // =========================================================================
  float archTopGrad = smoothstep(0.85, 0.05, uv.y);
  float shimmer = 0.72 + 0.28 * sin(uTime * 0.55 + uv.y * 5.0 - sideDist * 3.0);

  // 外墙深墨玉黑绒 + 远景丝绸玻璃柱
  vec3 darkOuter = mix(vec3(0.018, 0.032, 0.028), vec3(0.038, 0.064, 0.055), archTopGrad * (1.0 - sideDist * 0.55));
  darkOuter += vec3(0.055, 0.105, 0.088) * fluteSoft * 0.65;
  darkOuter += vec3(0.14, 0.24, 0.19) * fluteCrest * 0.42;

  // 穹拱内壁：丝绒翠黑纵深 + 拱缘内阴角
  float nicheRadial = exp(-dot((uv - vec2(0.5, 0.40)) * vec2(1.45, 1.55), (uv - vec2(0.5, 0.40)) * vec2(1.45, 1.55)));
  vec3 darkNiche = mix(vec3(0.020, 0.042, 0.035), vec3(0.068, 0.132, 0.105), nicheRadial * 0.85 + archTopGrad * 0.25);
  darkNiche *= mix(1.0, 0.62, archAO);

  vec3 darkCol = mix(darkOuter, darkNiche, inArch);
  // 香槟金 + 翠玉双层拱门细镶边
  vec3 darkGold = vec3(0.86, 0.71, 0.39);
  vec3 darkJade = vec3(0.32, 0.78, 0.58);
  darkCol += mix(darkJade, darkGold, 0.62) * archRim * (0.20 + 0.28 * archTopGrad) * shimmer;
  darkCol += darkJade * archRimOuter * (0.14 + 0.16 * archTopGrad);

  // 顶部舞台聚光与星尘空气粒
  darkCol += vec3(0.10, 0.24, 0.17) * spotBeam * 0.34;
  darkCol += vec3(0.24, 0.28, 0.24) * spotCore * 0.15;
  darkCol += mix(vec3(0.55, 0.92, 0.74), darkGold, 0.48) * motes * 0.55;

  // 黑曜石镜面展台地坪
  vec3 darkFloor = mix(vec3(0.038, 0.068, 0.056), vec3(0.010, 0.018, 0.015), pow(fy, 0.85));
  darkFloor += vec3(0.12, 0.34, 0.24) * pedestalGlow * 0.48;
  darkFloor += mix(darkJade, darkGold, 0.52) * (pedestalRing * 0.42 + pedestalInner * 0.28);
  darkFloor += vec3(0.12, 0.34, 0.24) * caustic * 0.34;
  darkCol = mix(darkCol, darkFloor, floorMask);
  darkCol += mix(darkJade, darkGold, 0.45) * horizonRim * 0.24;

  // 四周深邃收边暗角
  float darkVig = smoothstep(0.42, 1.24, length((uv - vec2(0.5, 0.47)) * vec2(1.12, 1.22)));
  darkCol *= mix(1.0, 0.48, darkVig);

  // =========================================================================
  // B. 白昼展台（Sunlit Alabaster & Recessed Celadon Pavilion）
  //    外框明亮通透天光石廊，中央凹陷青岚石壁龛保持适度中明度，让白昼下卡包与 6 阶摇包粒子极度清晰！
  // =========================================================================
  // 斜向柔和建筑天光束
  float beamAxis = uv.x * 0.82 + uv.y * 0.58;
  float sunShaft1 = exp(-pow((beamAxis - 0.56) * 5.2, 2.0));
  float sunShaft2 = exp(-pow((beamAxis - 0.82) * 7.5, 2.0)) * 0.65;
  float sunBeams = (sunShaft1 + sunShaft2) * smoothstep(0.92, 0.02, uv.y) * (0.88 + 0.12 * sin(uTime * 0.35));

  // 外墙：温润象牙白石灰石 + 轻柔浅青柱廊
  vec3 dayOuter = mix(vec3(0.84, 0.885, 0.862), vec3(0.935, 0.955, 0.942), archTopGrad * 0.78 + (1.0 - sideDist) * 0.22);
  dayOuter += vec3(0.045, 0.052, 0.048) * fluteSoft * 0.72;
  dayOuter -= vec3(0.05, 0.038, 0.042) * (1.0 - fluteWave) * pilasterMask * 0.42;

  // 穹拱内壁：清雅沉静的青岚灰绿展示壁龛（刻意控制在 70%~80% 明度，避免纯白吞没验包粒子）
  vec3 dayNiche = mix(vec3(0.685, 0.758, 0.728), vec3(0.795, 0.855, 0.828), nicheRadial * 0.68 + archTopGrad * 0.32);
  dayNiche *= mix(1.0, 0.89, archAO);

  vec3 dayCol = mix(dayOuter, dayNiche, inArch);
  // 淡拉丝香槟金穹拱细边线
  vec3 dayBrass = vec3(0.74, 0.60, 0.34);
  dayCol = mix(dayCol, dayBrass, archRim * (0.28 + 0.16 * archTopGrad));
  dayCol = mix(dayCol, vec3(0.54, 0.64, 0.59), archRimOuter * 0.32);

  // 温润斜阳天光与日光浮尘
  dayCol += vec3(0.085, 0.078, 0.055) * sunBeams * (1.0 - inArch * 0.38);
  dayCol += vec3(0.18, 0.15, 0.09) * motes * 0.55;

  // 洞石大理石地坪 + 浅金展台光环
  vec3 dayFloor = mix(vec3(0.815, 0.862, 0.840), vec3(0.715, 0.775, 0.748), pow(fy, 0.85));
  dayFloor += vec3(0.07, 0.085, 0.075) * pedestalGlow * 0.55;
  dayFloor = mix(dayFloor, dayBrass, pedestalRing * 0.30 + pedestalInner * 0.16);
  dayFloor += vec3(0.08, 0.10, 0.085) * caustic * 0.38;
  dayCol = mix(dayCol, dayFloor, floorMask);
  dayCol = mix(dayCol, vec3(0.62, 0.70, 0.66), horizonRim * 0.38);

  float dayVig = smoothstep(0.52, 1.30, length((uv - vec2(0.5, 0.46)) * vec2(1.08, 1.18)));
  dayCol = mix(dayCol, vec3(0.76, 0.82, 0.79), dayVig * 0.34);

  vec3 col = mix(darkCol, dayCol, uDayMix);

  // 细腻胶片微噪点（抑制色带）
  float grain = (hash12(gl_FragCoord.xy + fract(uTime * 0.17) * 91.0) - 0.5) * mix(0.022, 0.012, uDayMix);
  col += grain;

  // Ultra / Secret / LIVE 翻牌与爆包冲击舞台全屏辉光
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

/* ---------- 2.2 摇包验包 · 卡包顶部封口溢出体积光柱与星辉缝隙着色器 ---------- */
const PACK_TOP_LEAK_FRAG = /* glsl */ `
precision highp float;

varying vec2 vUV;

uniform vec4 uLeakColorA;  // 主光色 rgb + 强度 (0..1.4)
uniform vec4 uLeakColorB;  // 辅光色 rgb + 棱镜虹彩度 (0..1)
uniform float uTime;
uniform float uRankNorm;   // 0..1 稀有度阶梯
uniform float uDayMix;     // 0=暗房, 1=白昼

float leakHash(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.53);
  return fract(p.x * p.y);
}

void main() {
  float intensity = uLeakColorA.a;
  if (intensity <= 0.004) discard;

  // vUV.y = 0.84 严格落在卡包最顶部封口铝箔边缘；0.84 -> 0.0 向上方天空扇形射出；0.84 -> 1.0 向下轻微漫溢至顶部锯齿封边
  float seamY = 0.84;
  float x = (vUV.x - 0.5) * 2.0; // -1..1（卡包本体宽度约对应 [-0.52, +0.52]）
  float above = max(0.0, seamY - vUV.y) / seamY;        // 0 在封口, 1 在最顶端
  float below = max(0.0, vUV.y - seamY) / (1.0 - seamY); // 0 在封口, 1 深入袋身顶部

  // 1. 封口炽白光缝（沿卡包顶边左右延伸）
  float packSpan = smoothstep(0.62, 0.44, abs(x));
  float seamCore = exp(-pow((vUV.y - seamY) * 18.0, 2.0)) * packSpan;
  float seamSpillDown = exp(-below * 4.2) * smoothstep(0.56, 0.42, abs(x)) * 0.58;

  // 2. 向上方扇形扩散的体积光羽 + 9 道流动圣光柱（God-Rays）
  float fanWidth = mix(0.50, 0.98, pow(above, 0.72));
  float fanMask = smoothstep(fanWidth, fanWidth * 0.22, abs(x));
  float verticalMask = smoothstep(1.0, 0.06, above) * smoothstep(-0.04, 0.02, seamY - vUV.y);
  float plumeBody = pow(1.0 - above, 1.45) * fanMask * verticalMask;

  // 极角坐标（从封口下方微偏移点向上呈扇面放射）
  float ang = atan(x * 1.15, (seamY - vUV.y) + 0.16);
  float rayA = 0.5 + 0.5 * sin(ang * 11.0 + uTime * 2.3);
  float rayB = 0.5 + 0.5 * sin(ang * 19.0 - uTime * 3.4 + 1.2);
  float rayC = 0.5 + 0.5 * sin(ang * 6.0 + uTime * 1.15 - 0.7);
  float rays = (pow(rayA, 2.2) * 0.55 + pow(rayB, 3.0) * 0.38 + pow(rayC, 1.6) * 0.35);
  float rayField = rays * pow(1.0 - above, 1.15) * fanMask * verticalMask * (0.65 + 0.65 * uRankNorm);

  // 3. 向上飘浮的微粒闪星（沿光柱上行）
  vec2 dustUv = vec2(vUV.x * 18.0, vUV.y * 10.0 + uTime * 1.45);
  vec2 cell = floor(dustUv);
  vec2 f = fract(dustUv) - 0.5;
  float rnd = leakHash(cell);
  float sparkle = smoothstep(0.28, 0.0, length(f)) * step(0.76, rnd) * (0.5 + 0.5 * sin(uTime * 7.0 + rnd * 25.0));
  float dustField = sparkle * plumeBody * 1.35;

  // 4. 色彩混合：底层主色 -> 高阶棱镜光谱折射 -> 封口白热核心
  vec3 baseCol = mix(uLeakColorA.rgb, uLeakColorB.rgb, clamp(above * 0.85 + 0.25 * sin(ang * 4.0 + uTime * 1.8), 0.0, 1.0));
  if (uLeakColorB.a > 0.01) {
    vec3 prism = 0.56 + 0.44 * cos(ang * 5.2 - uTime * 2.9 + above * 2.8 + vec3(0.0, 2.09, 4.18));
    baseCol = mix(baseCol, prism, uLeakColorB.a * (0.42 + 0.45 * rayA));
  }

  float energy = (plumeBody * 0.68 + rayField * 0.92 + seamSpillDown * 0.55 + seamCore * 1.35 + dustField) * intensity;
  // 白昼模式下略增强饱和与亮度以保持清晰可见
  energy *= mix(1.0, 1.22, uDayMix);

  vec3 col = baseCol * energy + vec3(1.0, 0.98, 0.94) * (seamCore * 1.05 + dustField * 0.85 + plumeBody * 0.22) * intensity;
  float alpha = clamp(energy * 0.82, 0.0, 1.0);
  // 边缘柔化防止矩形边角可见
  float boxFade = smoothstep(0.0, 0.08, vUV.x) * smoothstep(1.0, 0.92, vUV.x) * smoothstep(0.0, 0.14, vUV.y) * smoothstep(1.0, 0.92, vUV.y);
  col *= boxFade;
  alpha *= boxFade;

  gl_FragColor = vec4(col, alpha);
}
`;

export function createPackTopLeakShader() {
  return Shader.from({
    gl: { vertex: PERSPECTIVE_3D_VERT, fragment: PACK_TOP_LEAK_FRAG },
    resources: {
      poseUniforms: {
        uModelMatrix: { value: m4Identity(), type: 'mat4x4<f32>' },
        uViewport: { value: new Float32Array([1280, 720]), type: 'vec2<f32>' },
        uZLocal: { value: 0, type: 'f32' },
        uPerspective: { value: PERSPECTIVE, type: 'f32' },
      },
      leakUniforms: {
        uLeakColorA: { value: new Float32Array([1.0, 0.84, 0.34, 0.0]), type: 'vec4<f32>' },
        uLeakColorB: { value: new Float32Array([0.36, 0.9, 1.0, 0.0]), type: 'vec4<f32>' },
        uTime: { value: 0, type: 'f32' },
        uRankNorm: { value: 0.4, type: 'f32' },
        uDayMix: { value: 0, type: 'f32' },
      },
    },
  });
}

/* ---------- 2.5 翻牌前悬念：窄幅无丝线柔和圆点粒子光晕着色器（翻牌后自动隐藏） ---------- */
const CARD_MIST_AURA_FRAG = /* glsl */ `
precision highp float;

varying vec2 vUV;

uniform vec4 uColorA;       // 主氛围色 + 整体强度
uniform vec4 uColorB;       // 次配色 + 粒子亮度倍率
uniform vec4 uColorC;       // 粒子高光色
uniform float uTime;
uniform float uRarityRank;  // 1..6
uniform float uSeed;        // 每张卡独立相位种子

const float CARD_ASPECT = 0.5625;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.53);
  return fract(p.x * p.y);
}

// 纯圆形柔和微粒点（严格无线条、无拖尾、无十字星芒）
float softDotLayer(vec2 phys, float freq, float seedOff, float densityGate, float t) {
  vec2 p = phys * freq;
  vec2 cell = floor(p);
  vec2 f = fract(p);
  float rnd = hash21(cell + vec2(seedOff, seedOff * 1.37));
  float presence = smoothstep(densityGate, min(0.995, densityGate + 0.14), rnd);
  if (presence <= 0.001) return 0.0;

  // 在晶格内做极轻柔的慢速圆周微漂，绝不产生定向拉丝或线条感
  float ang = t * (0.55 + fract(rnd * 9.7) * 0.65) + rnd * 6.28318;
  float rad = 0.06 + 0.10 * fract(rnd * 23.1);
  vec2 center = vec2(
    0.34 + 0.32 * fract(rnd * 17.3) + cos(ang) * rad,
    0.34 + 0.32 * fract(rnd * 41.9) + sin(ang * 1.13) * rad
  );
  vec2 dv = f - center;
  float d2 = dot(dv, dv);
  float dist = sqrt(d2);
  float breath = 0.55 + 0.45 * sin(t * (1.4 + fract(rnd * 7.1) * 1.4) + rnd * 31.4);
  return exp(-d2 * 44.0) * smoothstep(0.24, 0.04, dist) * presence * breath;
}

void main() {
  // 紧致窄幅外框 Quad：cardW * 1.20 × cardH * 1.12（四边外延严格控制在 ~5%~8% 窄幅范围）
  vec2 phys = (vUV - 0.5) * vec2(1.20 * CARD_ASPECT, 1.12);
  vec2 cardHalf = vec2(0.5 * CARD_ASPECT, 0.5);
  float rCorner = 0.052 * CARD_ASPECT;

  vec2 q = abs(phys) - (cardHalf - vec2(rCorner));
  float sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - rCorner;
  float outerD = max(0.0, sd);

  // Quad 边缘柔和归零，彻底杜绝矩形边界
  float edgeX = smoothstep(0.0, 0.10, min(vUV.x, 1.0 - vUV.x));
  float edgeY = smoothstep(0.0, 0.08, min(vUV.y, 1.0 - vUV.y));
  float edgeFade = edgeX * edgeY;
  edgeFade *= edgeFade;

  float rankNorm = clamp((uRarityRank - 2.0) / 4.0, 0.0, 1.0);
  float t = uTime * 0.85 + uSeed * 9.3;

  // 1. 极克制的淡出至透明窄幅柔光底晕（无线条，仅做翻牌前呼吸提示）
  float softBreath = 0.78 + 0.22 * sin(uTime * 2.1 + uSeed);
  float softHalo = exp(-outerD * 52.0) * 0.42 * softBreath * edgeFade;

  // 2. 紧贴卡框的极小圆点粒子（范围压缩至 outerD <= 0.042，向外自然稀疏羽化，零线条）
  float feather = smoothstep(0.0, 0.044, outerD);
  float baseGate = mix(0.74, 0.52, rankNorm);
  float gateA = mix(baseGate, 0.94, feather);
  float gateB = mix(baseGate + 0.06, 0.96, feather);

  float outerBand = smoothstep(-0.002, 0.006, sd) * exp(-outerD * 44.0) * edgeFade;
  float dots = (
    softDotLayer(phys, 34.0, uSeed * 13.0 + 2.1, gateA, t) * 0.95 +
    softDotLayer(phys, 52.0, uSeed * 23.0 + 7.9, gateB, t * 1.15) * 0.75
  ) * outerBand;

  float ang = atan(phys.y, phys.x / CARD_ASPECT);
  float hueMix = 0.5 + 0.5 * sin(ang * 2.0 - uTime * 1.2 + uSeed);
  vec3 haloCol = mix(uColorA.rgb, uColorB.rgb, hueMix);
  vec3 dotCol = mix(haloCol, uColorC.rgb, 0.65);

  float intensity = clamp(uColorA.a, 0.0, 1.0);
  vec3 outRgb = haloCol * softHalo * intensity + dotCol * dots * intensity * uColorB.a * 1.15;
  float outA = clamp((softHalo + dots * 0.92) * intensity, 0.0, 0.92);
  gl_FragColor = vec4(outRgb, outA);
}
`;

let _cardMistAuraProgram = null;
function getCardMistAuraProgram() {
  if (!_cardMistAuraProgram) {
    _cardMistAuraProgram = GlProgram.from({
      vertex: PERSPECTIVE_3D_VERT,
      fragment: CARD_MIST_AURA_FRAG,
      name: 'prism-card-preflip-dots',
    });
  }
  return _cardMistAuraProgram;
}

export function createCardMistAuraShader(seed = 0) {
  return new Shader({
    glProgram: getCardMistAuraProgram(),
    resources: {
      poseUniforms: {
        uModelMatrix: { value: m4Identity(), type: 'mat4x4<f32>' },
        uViewport: { value: new Float32Array([1280, 720]), type: 'vec2<f32>' },
        uZLocal: { value: -6.2, type: 'f32' },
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

/* ---------- 2.6 翻牌后专属多阶精雕流光边框着色器（参考 exp AE 8 组边框工艺：窄幅 3~7% 外延 + 锐利内锚 + 柔光羽化） ----------
 * uBorderStyle:
 *   1 = 淡出至透明 · 紫蓝柔光双轨边框（Rare / Reverse Common）
 *   2 = 多色渐变流光边框（Holo Rare / Prism Common-Rare）
 *   3 = 鎏金金属倒角 & 紫晶微光粒子流光边框（Ultra Rare）
 *   4 = 星云流光 & 星尘粒子边框（Secret Rare）
 *   5 = 极光星云 · 幻彩多色粒子复合边框（LIVE RARE）
 */
const CARD_BORDER_FX_FRAG = /* glsl */ `
precision highp float;

varying vec2 vUV;

uniform float uTime;
uniform float uBorderStyle;  // 1..5
uniform float uRevealAlpha;  // 0..1 翻牌后平滑淡入
uniform float uHoverBoost;   // 0..1 悬停增亮
uniform float uCraftBoost;   // 0..1 异画闪膜工艺增艳
uniform float uSeed;

const float CARD_ASPECT = 0.5625;
const float PI = 3.14159265;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.53);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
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

// 柔和马卡龙/宝石级多色渐变色谱（低饱和高明度，避免廉价纯霓虹）
vec3 pastelPrismPalette(float t) {
  float f = fract(t) * 4.0;
  vec3 c0 = vec3(1.00, 0.88, 0.56); // 香槟暖金 #FFE08A
  vec3 c1 = vec3(0.95, 0.65, 1.00); // 樱紫玫光 #F0A6FF
  vec3 c2 = vec3(0.55, 0.52, 1.00); // 靛蓝星紫 #8B7CFF
  vec3 c3 = vec3(0.45, 0.92, 1.00); // 冰晶青蓝 #7CE8FF
  if (f < 1.0) return mix(c0, c1, smoothstep(0.0, 1.0, f));
  if (f < 2.0) return mix(c1, c2, smoothstep(0.0, 1.0, f - 1.0));
  if (f < 3.0) return mix(c2, c3, smoothstep(0.0, 1.0, f - 2.0));
  return mix(c3, c0, smoothstep(0.0, 1.0, f - 3.0));
}

// 极光复合色谱（极光青 -> 幻紫 -> 绯粉 -> 流金）
vec3 auroraPalette(float t) {
  float f = fract(t) * 4.0;
  vec3 c0 = vec3(0.04, 0.96, 0.84); // 极光青 #00F5D4
  vec3 c1 = vec3(0.66, 0.55, 0.99); // 极光紫 #A78BFA
  vec3 c2 = vec3(1.00, 0.42, 0.86); // 霓虹玫 #FF66DC
  vec3 c3 = vec3(1.00, 0.88, 0.54); // 流金 #FFE08A
  if (f < 1.0) return mix(c0, c1, smoothstep(0.0, 1.0, f));
  if (f < 2.0) return mix(c1, c2, smoothstep(0.0, 1.0, f - 1.0));
  if (f < 3.0) return mix(c2, c3, smoothstep(0.0, 1.0, f - 2.0));
  return mix(c3, c0, smoothstep(0.0, 1.0, f - 3.0));
}

// 纯圆形微粒光尘（无十字线条、仅在窄幅边框带内优雅闪烁）
float borderMicroDots(vec2 phys, float freq, float seedOff, float gate, float t) {
  vec2 p = phys * freq;
  vec2 cell = floor(p);
  vec2 f = fract(p);
  float rnd = hash21(cell + vec2(seedOff, seedOff * 1.41));
  float mask = smoothstep(gate, min(0.995, gate + 0.14), rnd);
  if (mask <= 0.001) return 0.0;
  float ang = t * (0.7 + fract(rnd * 11.3) * 0.8) + rnd * 6.28318;
  vec2 center = vec2(
    0.32 + 0.36 * fract(rnd * 19.7) + cos(ang) * 0.08,
    0.32 + 0.36 * fract(rnd * 37.3) + sin(ang * 1.19) * 0.08
  );
  vec2 dv = f - center;
  float d2 = dot(dv, dv);
  float dist = sqrt(d2);
  float gleam = 0.5 + 0.5 * sin(t * (2.2 + fract(rnd * 8.3) * 2.2) + rnd * 28.0);
  return exp(-d2 * 52.0) * smoothstep(0.24, 0.04, dist) * mask * (0.45 + 0.55 * gleam);
}

void main() {
  if (uRevealAlpha <= 0.002) discard;

  // 紧致边框 Quad：cardW * 1.20 × cardH * 1.12（四边外延 ~5%~8%，绝不串扰相邻卡片）
  vec2 phys = (vUV - 0.5) * vec2(1.20 * CARD_ASPECT, 1.12);
  vec2 cardHalf = vec2(0.5 * CARD_ASPECT, 0.5);
  float rCorner = 0.052 * CARD_ASPECT;

  vec2 q = abs(phys) - (cardHalf - vec2(rCorner));
  float sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - rCorner;
  float outerD = max(0.0, sd);

  // 卡面内部严格纯净透明（保护原画与文字 100% 不被边框特效糊住）
  if (sd < -0.014) discard;
  float innerGuard = smoothstep(-0.011, -0.002, sd);

  // Quad 外边缘柔和归零
  float edgeX = smoothstep(0.0, 0.09, min(vUV.x, 1.0 - vUV.x));
  float edgeY = smoothstep(0.0, 0.08, min(vUV.y, 1.0 - vUV.y));
  float edgeFade = edgeX * edgeY;
  edgeFade *= edgeFade;

  // 宽高比归一化极角（四边等速环绕、跨 -PI/+PI 零接缝）
  vec2 normP = phys / vec2(CARD_ASPECT, 1.0);
  float theta = atan(normP.y, normP.x);
  float t = uTime + uSeed * 6.28318;

  // 公共双对向流光彗星波（平滑沿四边与四角环绕游走）
  float sweep1 = pow(0.5 + 0.5 * cos(theta - t * 1.25), 4.0);
  float sweep2 = pow(0.5 + 0.5 * cos(theta - t * 1.25 + PI), 4.0);
  float dualSweep = max(sweep1, sweep2);
  float cornerBoost = pow(abs(sin(2.0 * theta)), 3.0); // 四角微聚光（±45°, ±135°）

  vec3 col = vec3(0.0);
  float alpha = 0.0;

  if (uBorderStyle < 1.5) {
    // ------------------------------------------------------------------
    // Style 1 (RARE · Tier II)：淡出至透明 · 冰晶天蓝星轨双轨边框
    // ------------------------------------------------------------------
    float railInner = exp(-pow((sd + 0.0022) * 340.0, 2.0));
    float railOuter = exp(-pow((sd - 0.0032) * 260.0, 2.0));
    float softFade = exp(-outerD * 58.0) * smoothstep(-0.005, 0.002, sd);

    vec3 deepAzure = vec3(0.08, 0.42, 0.78);
    vec3 skyCyan = vec3(0.24, 0.85, 1.00);
    vec3 iceBlue = vec3(0.68, 0.95, 1.00);
    vec3 whiteCore = vec3(0.96, 0.99, 1.00);

    float energy = 0.42 + 0.58 * dualSweep + cornerBoost * 0.16;
    vec3 railCol = mix(skyCyan, whiteCore, clamp(dualSweep * 0.72 + uCraftBoost * 0.18, 0.0, 1.0));
    vec3 bloomCol = mix(deepAzure, iceBlue, exp(-outerD * 85.0));

    col = railCol * (railInner * 0.68 + railOuter * 0.52) * energy
        + bloomCol * softFade * (0.42 + 0.34 * dualSweep);
    alpha = clamp((railInner * 0.68 + railOuter * 0.50 + softFade * 0.52) * energy, 0.0, 0.92);

  } else if (uBorderStyle < 2.5) {
    // ------------------------------------------------------------------
    // Style 2 (HOLO · Tier III)：紫罗兰全息双丝带虹彩精雕流光边框
    // ------------------------------------------------------------------
    float huePhase = theta / (2.0 * PI) - t * 0.17;
    vec3 violetBase = mix(vec3(0.64, 0.32, 1.00), vec3(0.92, 0.52, 1.00), 0.5 + 0.5 * sin(theta * 2.0 + t * 1.5));
    vec3 prismCol = mix(violetBase, pastelPrismPalette(huePhase), 0.50);

    // 锐利内锚线 + 双向交织丝带光波 + 紫晶微光羽化
    float anchorCore = exp(-pow((sd + 0.0016) * 390.0, 2.0));
    float waveOffset = 0.0032 * sin(theta * 4.0 - t * 2.2) + 0.0018 * cos(theta * 6.0 + t * 1.6);
    float waveOffset2 = 0.0028 * cos(theta * 3.0 + t * 1.8);
    float ribbonBand = exp(-pow((sd - 0.0030 - waveOffset) * 210.0, 2.0))
                     + exp(-pow((sd - 0.0048 - waveOffset2) * 225.0, 2.0)) * 0.52;
    float outerBloom = exp(-outerD * 44.0) * smoothstep(-0.004, 0.002, sd);

    float waveCrest = pow(0.5 + 0.5 * cos(theta * 2.0 - t * 1.75), 3.0);
    vec3 hotCore = mix(prismCol, vec3(1.0, 0.98, 1.0), 0.62 + 0.34 * waveCrest);

    float tinyGlints = borderMicroDots(phys, 44.0, uSeed * 11.0 + 3.1, 0.78, t * 1.1)
                     * smoothstep(-0.002, 0.004, sd) * exp(-outerD * 48.0);

    col = hotCore * anchorCore * (0.70 + 0.45 * waveCrest + cornerBoost * 0.25)
        + mix(prismCol, vec3(1.0), 0.34 * waveCrest) * ribbonBand * (0.64 + 0.46 * dualSweep)
        + prismCol * outerBloom * (0.42 + 0.32 * waveCrest)
        + vec3(0.98, 0.94, 1.0) * tinyGlints * 1.05;
    alpha = clamp(anchorCore * 0.84 + ribbonBand * 0.72 + outerBloom * 0.52 + tinyGlints * 0.82, 0.0, 0.97);

  } else if (uBorderStyle < 3.5) {
    // ------------------------------------------------------------------
    // Style 3 (ULTRA · Tier IV)：皇家鎏金双阶浮雕倒角 & 香槟金钻星流光边框
    // ------------------------------------------------------------------
    float innerBevel = exp(-pow((sd + 0.0028) * 400.0, 2.0));
    float midRail = exp(-pow((sd - 0.0002) * 340.0, 2.0));
    float outerBevel = exp(-pow((sd - 0.0036) * 290.0, 2.0));
    float goldBloom = exp(-outerD * 44.0) * smoothstep(-0.004, 0.002, sd);

    float metalSweep = pow(0.5 + 0.5 * cos(theta * 2.0 - t * 1.5), 4.2);
    float specSpot = max(metalSweep, cornerBoost * (0.55 + 0.45 * dualSweep));

    vec3 bronze = vec3(0.50, 0.33, 0.08);
    vec3 champGold = vec3(1.00, 0.84, 0.36);
    vec3 creamHot = vec3(1.00, 0.99, 0.88);
    vec3 amethystAccent = vec3(0.78, 0.60, 1.00);

    vec3 metalCol = mix(bronze, champGold, 0.48 + 0.52 * (0.5 + 0.5 * cos(theta * 2.0 - t * 1.5)));
    metalCol = mix(metalCol, creamHot, specSpot * 0.92);

    float dustMask = smoothstep(-0.002, 0.004, sd) * exp(-outerD * 40.0);
    float goldDots = borderMicroDots(phys, 42.0, uSeed * 17.0 + 1.4, 0.66, t * 1.15) * dustMask;
    float violetDots = borderMicroDots(phys, 36.0, uSeed * 29.0 + 9.2, 0.82, t * 0.95) * dustMask;

    col = metalCol * (innerBevel * 0.94 + midRail * 0.68 + outerBevel * 0.82)
        + mix(champGold, vec3(0.92, 0.62, 0.14), outerD * 22.0) * goldBloom * (0.44 + 0.42 * specSpot)
        + creamHot * goldDots * (1.12 + 0.45 * specSpot)
        + amethystAccent * violetDots * 1.22;
    alpha = clamp(innerBevel * 0.92 + midRail * 0.65 + outerBevel * 0.82 + goldBloom * 0.54 + (goldDots + violetDots) * 0.92, 0.0, 0.99);

  } else if (uBorderStyle < 4.5) {
    // ------------------------------------------------------------------
    // Style 4 (SECRET)：秘藏星云流光边框（参考 exp Styles 5 + 6 内锐外星云羽化）
    // ------------------------------------------------------------------
    // 锐利浅紫白内锚线（保护全幅卡画芯清晰）
    float innerRail = exp(-pow((sd + 0.0018) * 390.0, 2.0));

    // 笛卡尔空间双层域扭曲星云（零极坐标接缝，紧约束在 outerD <= 0.052 窄带内）
    vec2 nebUv = phys * 9.5 + vec2(cos(t * 0.35), sin(t * 0.28)) * 0.9;
    float n1 = fbm(nebUv + vec2(uSeed * 2.3));
    float n2 = fbm(nebUv * 1.55 + vec2(n1 * 1.4 - t * 0.38, n1 * 1.1 + t * 0.26));
    float nebula = smoothstep(0.24, 0.86, n1 * 0.45 + n2 * 0.65);

    // 非对称外扩：内侧干脆截断，外侧柔和星云羽化消散
    float outerNebula = smoothstep(-0.003, 0.004, sd) * exp(-outerD * 34.0) * (0.35 + 0.95 * nebula);
    float surge = 0.48 + 0.52 * dualSweep;

    vec3 deepAmethyst = vec3(0.36, 0.12, 0.72);
    vec3 orchid = vec3(0.92, 0.46, 0.98);
    vec3 iceCyan = vec3(0.26, 0.82, 1.00);
    vec3 starWhite = vec3(1.00, 0.96, 1.00);

    float colorWave = 0.5 + 0.5 * sin(theta * 2.0 - t * 0.95 + n1 * 2.6);
    vec3 nebCol = mix(deepAmethyst, orchid, clamp(n2 * 0.9 + 0.15, 0.0, 1.0));
    nebCol = mix(nebCol, iceCyan, colorWave * 0.42);
    nebCol = mix(nebCol, starWhite, smoothstep(0.72, 0.95, nebula) * 0.48);

    // 随流光波峰点亮的细腻星尘圆点
    float dustBand = smoothstep(-0.001, 0.005, sd) * exp(-outerD * 38.0);
    float stardust = (
      borderMicroDots(phys, 42.0, uSeed * 15.0 + 4.3, 0.68, t * 1.05) +
      borderMicroDots(phys, 62.0, uSeed * 31.0 + 8.7, 0.76, t * 1.35) * 0.75
    ) * dustBand * (0.55 + 0.65 * dualSweep);

    col = mix(orchid, starWhite, 0.68 + 0.28 * dualSweep) * innerRail * (0.72 + 0.38 * dualSweep)
        + nebCol * outerNebula * (0.62 + 0.46 * surge)
        + mix(starWhite, vec3(1.0, 0.90, 0.68), colorWave * 0.4) * stardust * 1.15;
    alpha = clamp(innerRail * 0.86 + outerNebula * 0.72 + stardust * 0.90, 0.0, 0.98);

  } else {
    // ------------------------------------------------------------------
    // Style 5 (LIVE RARE)：极光星云 · 幻彩多色粒子复合边框（参考 exp Styles 3 + 4 + 8）
    // ------------------------------------------------------------------
    float huePhase = theta / (2.0 * PI) - t * 0.20;
    vec3 aurCol = auroraPalette(huePhase);

    // 锐利极光白青内芯 + 丝绸双股编织微浪
    float innerCore = exp(-pow((sd + 0.0016) * 400.0, 2.0));
    float braid1 = 0.0038 * sin(theta * 5.0 - t * 2.4);
    float braid2 = 0.0034 * cos(theta * 3.0 + t * 1.9);
    float silkRibbon = exp(-pow((sd - 0.0034 - braid1) * 195.0, 2.0)) * 0.65
                     + exp(-pow((sd - 0.0046 - braid2) * 175.0, 2.0)) * 0.50;

    // 柔和极光星云外羽化（顶部冠冕略微丰盈，参考 exp Style 4 Crown 质感）
    float crownBoost = 1.0 + 0.32 * smoothstep(0.0, -0.5, phys.y);
    vec2 nebUv = phys * 8.8 + vec2(-cos(t * 0.34), sin(t * 0.40)) * 0.85;
    float n1 = fbm(nebUv + vec2(uSeed * 3.7));
    float n2 = fbm(nebUv * 1.6 + vec2(n1 * 1.3 + t * 0.35, -t * 0.28));
    float aurNebula = smoothstep(-0.003, 0.004, sd) * exp(-outerD * 32.0) * (0.34 + 0.86 * (n1 * 0.45 + n2 * 0.55)) * crownBoost;

    // 聚集于极光带外缘的精细圆点微星群
    float dustBand = smoothstep(-0.001, 0.004, sd) * exp(-outerD * 35.0) * crownBoost;
    float aurDots = (
      borderMicroDots(phys, 44.0, uSeed * 19.0 + 2.7, 0.64, t * 1.15) +
      borderMicroDots(phys, 64.0, uSeed * 37.0 + 6.1, 0.72, t * 1.45) * 0.82
    ) * dustBand;

    vec3 hotCore = mix(aurCol, vec3(0.95, 1.0, 0.99), 0.64 + 0.30 * dualSweep);
    col = hotCore * innerCore * (0.78 + 0.32 * dualSweep)
        + mix(aurCol, vec3(1.0), 0.35 * dualSweep) * silkRibbon * (0.68 + 0.38 * dualSweep)
        + mix(aurCol, auroraPalette(huePhase + 0.25), n2 * 0.55) * aurNebula * 0.68
        + mix(vec3(0.94, 1.0, 0.99), aurCol, 0.32) * aurDots * 1.25;
    alpha = clamp(innerCore * 0.90 + silkRibbon * 0.72 + aurNebula * 0.68 + aurDots * 0.92, 0.0, 1.0);
  }

  float boost = (1.0 + uHoverBoost * 0.24 + uCraftBoost * 0.16) * innerGuard * edgeFade * uRevealAlpha;
  vec3 outRgb = col * boost;
  float outA = clamp(alpha * boost, 0.0, 1.0);
  gl_FragColor = vec4(outRgb, outA);
}
`;

let _cardBorderFxProgram = null;
function getCardBorderFxProgram() {
  if (!_cardBorderFxProgram) {
    _cardBorderFxProgram = GlProgram.from({
      vertex: PERSPECTIVE_3D_VERT,
      fragment: CARD_BORDER_FX_FRAG,
      name: 'prism-card-border-fx',
    });
  }
  return _cardBorderFxProgram;
}

export function createCardBorderFxShader(seed = 0) {
  return new Shader({
    glProgram: getCardBorderFxProgram(),
    resources: {
      poseUniforms: {
        uModelMatrix: { value: m4Identity(), type: 'mat4x4<f32>' },
        uViewport: { value: new Float32Array([1280, 720]), type: 'vec2<f32>' },
        uZLocal: { value: 0.88, type: 'f32' },
        uPerspective: { value: PERSPECTIVE, type: 'f32' },
      },
      borderUniforms: {
        uTime: { value: 0, type: 'f32' },
        uBorderStyle: { value: 1, type: 'f32' },
        uRevealAlpha: { value: 0, type: 'f32' },
        uHoverBoost: { value: 0, type: 'f32' },
        uCraftBoost: { value: 0, type: 'f32' },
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

  float aaY = 0.0030;
  float topA = smoothstep(topEdge - aaY, topEdge + aaY, uv.y);
  float botA = 1.0 - smoothstep(botEdge - aaY, botEdge + aaY, uv.y);

  // 两侧收腰 (2.4%) + 顶部/底部热压边展宽 + y=11.4% V 缺口 (4.7%)
  float bodyInset = 0.024 * smoothstep(0.056, 0.098, uv.y) * (1.0 - smoothstep(0.902, 0.944, uv.y));
  float notch = max(0.0, 1.0 - abs(uv.y - 0.114) / 0.0085) * 0.024;
  float sideMargin = bodyInset + notch;

  float aaX = 0.0042;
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
uniform float uEdgeAA;   // 像素级抗锯齿过渡宽（由渲染器按屏幕像素尺寸动态注入）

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
      float aa = max(0.0022, uEdgeAA);
      a *= 1.0 - smoothstep(-aa, aa, d);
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
        uEdgeAA: { value: 0.0042, type: 'f32' },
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
uniform float uEdgeAA;        // 像素级抗锯齿过渡宽（由 Card3DView 动态注入，零扩展全平台兼容）
uniform float uPostSweep;     // 徽章点亮后斜切高光扫掠进度（-1.0 关闭，-0.35 -> 1.45 掠过全卡）
uniform float uWear;          // 0.00..1.00 卡片磨损度百分比（0.0 = 0.00% 无瑕，1.0 = 100.00% 极限战损）
uniform float uWearSeed;      // 0.00..1.00 单卡副本确定性磨损纹理种子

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
  float aa = max(0.0022, uEdgeAA);
  float cardAlpha = 1.0 - smoothstep(-aa, aa, outerSdf);
  if (cardAlpha < 0.004) discard;

  vec3 base = texture2D(uTexture, vUV).rgb;
  vec2 ptr = vec2(uPx, uPy) * 0.01;
  vec2 tilt = ptr - 0.5;
  float tiltMag = length(tilt);

  // 亮度感知保护：人脸与高亮雪景保真，暗部与金属边充分流光
  float artLuma = luma(base);
  float lumaGrace = mix(1.0, 0.28, smoothstep(0.54, 0.93, artLuma));
  float whiteGuard = mix(1.0, 0.20, smoothstep(0.60, 0.93, artLuma));

  // 全阶级统一无遮挡全幅卡面：中心画作清透保真，边缘自然增强光学流彩（彻底无铭牌矩形挖孔）
  float innerArtSdf = roundedBoxSDF(vUV, vec2(0.5, 0.48), vec2(0.41, 0.41), 0.016);
  float inCenterArt = 1.0 - smoothstep(-0.025, 0.025, innerArtSdf);
  float isBorderZone = 1.0 - inCenterArt;
  float holoRegion = 1.0;
  float plaqueMask = 0.0;
  float textInkMask = 0.0;

  if (uIsFullArt > 0.5) {
    // 预带精美装饰画框的全幅秘藏/LIVE卡下方文字墨迹微弱随角异色
    float lowerBand = smoothstep(0.76, 0.82, vUV.y) * smoothstep(0.97, 0.93, vUV.y) *
                      smoothstep(0.08, 0.14, vUV.x) * smoothstep(0.92, 0.86, vUV.x);
    textInkMask = lowerBand * smoothstep(0.44, 0.76, artLuma);
  }

  // ---- 核心 Color Flop（随角异色）光程场：同时驱动画面与下方文字 ----
  vec2 dir112 = vec2(0.927, 0.375);
  float viewAngle = dot(tilt, vec2(1.65, -1.25)) + tiltMag * 0.75;
  float spatialShift = dot(vUV - 0.5, vec2(0.58, 0.42));
  float flopPhase = viewAngle * 0.92 + spatialShift * 0.65;

  // 各稀有度专属随角异色色相带
  vec3 flopRare   = mix(vec3(0.22, 0.80, 1.00), vec3(0.45, 0.92, 1.00), 0.5 + 0.5 * sin(flopPhase * 5.2));
  vec3 flopHolo   = mix(vec3(0.66, 0.38, 1.00), thinFilmFlop(flopPhase * 1.15, vec3(0.55, 0.15, 0.85)), 0.52);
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

  // 6 阶无遮挡精雕金属细边框（强化全息 III 级与鎏金 IV 级华丽度层次区分，同时完整保留中央画作）
  float dEdge = -outerSdf;
  float frameW = 0.0096;
  if (uRarityRank >= 5.5) frameW = 0.0168;
  else if (uRarityRank >= 4.5) frameW = uIsFullArt > 0.5 ? 0.0142 : 0.0168;
  else if (uRarityRank >= 3.5) frameW = 0.0206; // Tier IV 皇家鎏金：最丰厚奢华的双阶浮雕金框
  else if (uRarityRank >= 2.5) frameW = 0.0176; // Tier III 全息紫晶：显著厚于 Rare 的精雕全息虹彩框
  else if (uRarityRank >= 1.5) frameW = 0.0130; // Tier II 冰蓝星轨：清透精炼蓝框

  // 金属斜切受光与扫光（随 3D 倾角流动）
  float bevelGrad = clamp(1.0 - dEdge / max(0.001, frameW), 0.0, 1.0);
  float cornerAngle = atan(vUV.y - 0.5, (vUV.x - 0.5) * CARD_ASPECT);
  float frameSweep = 0.55 + 0.45 * sin(cornerAngle * 2.0 + tilt.x * 4.5 - tilt.y * 3.5 + uTime * (uRarityRank >= 4.5 ? 1.8 : 0.85));
  float specGlint = exp(-pow((dot(vUV - 0.5, vec2(0.85, 0.52)) - tilt.x * 0.7 + tilt.y * 0.45) * 4.5, 2.0));

  vec3 fDark = vec3(0.42, 0.42, 0.42);
  vec3 fMid  = vec3(0.70, 0.69, 0.66);
  vec3 fHi   = vec3(0.92, 0.90, 0.87);
  float frameAlpha = 0.72;
  float innerPinStrength = 0.30;

  if (uRarityRank >= 5.5) {
    // Tier 6 LIVE：液态极光三彩流动金属边
    float p1 = 0.5 + 0.5 * sin(vUV.x * 6.5 + vUV.y * 10.5 - uTime * 3.2);
    float p2 = 0.5 + 0.5 * cos(vUV.y * 8.5 - vUV.x * 4.5 + uTime * 2.4);
    vec3 liveC = mix(vec3(0.0, 0.98, 0.86), vec3(1.0, 0.40, 0.88), p1);
    liveC = mix(liveC, vec3(1.0, 0.90, 0.46), p2 * 0.42);
    fDark = liveC * 0.55;
    fMid  = liveC;
    fHi   = mix(liveC, vec3(1.0, 1.0, 0.98), 0.66);
    frameAlpha = 0.96;
    innerPinStrength = 0.92;
  } else if (uRarityRank >= 4.5) {
    // Tier 5 SECRET：玫瑰鎏金 × 粉青幻彩双色精雕框
    float sp = 0.5 + 0.5 * sin(cornerAngle * 2.0 - uTime * 1.9);
    vec3 secC = mix(vec3(1.0, 0.76, 0.38), mix(vec3(1.0, 0.42, 0.86), vec3(0.38, 0.92, 1.0), sp), 0.48);
    fDark = secC * 0.48;
    fMid  = mix(secC, flopSecret, 0.35);
    fHi   = vec3(1.0, 0.96, 0.84);
    frameAlpha = 0.94;
    innerPinStrength = 0.88;
  } else if (uRarityRank >= 3.5) {
    // Tier 4 ULTRA：皇家香槟鎏金双层精雕浮雕框（明暗鎏金落差极强）
    fDark = vec3(0.48, 0.28, 0.04);
    fMid  = mix(vec3(1.0, 0.80, 0.22), flopUltra, 0.34);
    fHi   = vec3(1.0, 0.98, 0.82);
    frameAlpha = 0.96;
    innerPinStrength = 0.94;
  } else if (uRarityRank >= 2.5) {
    // Tier 3 HOLO：紫罗兰全息虹彩雕刻棱面框
    float facetWave = 0.5 + 0.5 * sin((vUV.x * 24.0 + vUV.y * 42.0) + tilt.x * 9.0 + uTime * 1.4);
    fDark = vec3(0.28, 0.11, 0.58);
    fMid  = mix(vec3(0.72, 0.40, 1.0), mix(rainbow, flopHolo, 0.56), 0.46 + 0.16 * facetWave);
    fHi   = vec3(0.97, 0.90, 1.0);
    frameAlpha = 0.93;
    innerPinStrength = 0.84;
  } else if (uRarityRank >= 1.5) {
    // Tier 2 RARE：冰晶天蓝星轨金属框
    fDark = vec3(0.08, 0.38, 0.66);
    fMid  = mix(vec3(0.24, 0.84, 1.0), flopRare, 0.42);
    fHi   = vec3(0.84, 0.99, 1.0);
    frameAlpha = 0.85;
    innerPinStrength = 0.64;
  }

  // 异画闪膜对边框的额外金属光泽强化
  if (uVariant >= 1.5) {
    fMid = mix(fMid, activeTextFlop, 0.48);
    fHi = mix(fHi, vec3(1.0), 0.35);
    frameAlpha = max(frameAlpha, 0.92);
  } else if (uVariant > 0.5) {
    fMid = mix(fMid, mix(vec3(0.86, 0.92, 1.0), activeTextFlop, 0.5), 0.42);
    frameAlpha = max(frameAlpha, 0.88);
  }

  // 1. 外层金属倒角主框带（Tier IV+ 拥有双峰浮雕金脊）
  float outerBand = 1.0 - smoothstep(frameW - 0.0016, frameW + 0.0012, dEdge);
  float ridge = uRarityRank >= 3.5
    ? (exp(-pow((bevelGrad - 0.28) * 5.2, 2.0)) * 0.72 + exp(-pow((bevelGrad - 0.74) * 5.8, 2.0)) * 0.62)
    : smoothstep(0.0, 0.38, bevelGrad) * (1.0 - smoothstep(0.55, 1.0, bevelGrad));
  vec3 frameCol = mix(fDark, fMid, 0.36 + 0.64 * frameSweep);
  frameCol = mix(frameCol, fHi, clamp(ridge * 0.64 + specGlint * 0.45, 0.0, 1.0));
  float crispOuterRim = 1.0 - smoothstep(0.0018, 0.0044, dEdge);
  frameCol = mix(frameCol, fHi, crispOuterRim * 0.72);

  // 2. 紧贴内缘的细暗槽（增强金属浮雕立体厚度，不吞噬画作）
  float grooveMask = smoothstep(frameW - 0.001, frameW + 0.0015, dEdge) * (1.0 - smoothstep(frameW + 0.0028, frameW + 0.0056, dEdge));
  col = mix(col, col * 0.38, grooveMask * (uRarityRank >= 3.5 ? 0.78 : 0.65));

  // 3. 精致内嵌金属细线（Tier III+ 具备双内轨 + 四角折角星辉）
  vec2 ap = abs(vUV - 0.5) * vec2(CARD_ASPECT, 1.0);
  vec2 fromCorner = vec2(CARD_ASPECT * 0.5, 0.5) - ap;
  float nearCorner = smoothstep(0.128, 0.070, max(fromCorner.x, fromCorner.y));
  float pinPos = frameW + 0.0064;
  float innerPin = exp(-pow((dEdge - pinPos) / 0.0016, 2.0));
  float innerPin2 = uRarityRank >= 2.5
    ? exp(-pow((dEdge - (pinPos + 0.0048)) / 0.0013, 2.0)) * mix(0.24, 0.85, nearCorner) * (uRarityRank >= 3.5 ? 0.86 : 0.55)
    : 0.0;
  float pinVis = uRarityRank < 1.5 ? nearCorner * 0.48 : mix(0.50, 1.0, nearCorner);
  vec3 pinCol = mix(fMid, fHi, 0.48 + 0.42 * nearCorner + specGlint * 0.25);

  // 4. Tier III 紫晶四角微型棱钻 / Tier IV+ 皇家鎏金大型四角星钻（收纳于角落安全区内）
  float cornerDiamond = 0.0;
  if (uRarityRank >= 3.5) {
    vec2 cDot = fromCorner - vec2(frameW + 0.0155);
    float manhattan = abs(cDot.x) + abs(cDot.y);
    cornerDiamond = 1.0 - smoothstep(0.0062, 0.0086, manhattan);
    float starArm = (1.0 - smoothstep(0.0016, 0.0028, abs(cDot.x))) * (1.0 - smoothstep(0.008, 0.013, abs(cDot.y)))
                  + (1.0 - smoothstep(0.0016, 0.0028, abs(cDot.y))) * (1.0 - smoothstep(0.008, 0.013, abs(cDot.x)));
    cornerDiamond = clamp(cornerDiamond + starArm * 0.78, 0.0, 1.0);
  } else if (uRarityRank >= 2.5) {
    vec2 cDot = fromCorner - vec2(frameW + 0.0135);
    float manhattan = abs(cDot.x) + abs(cDot.y);
    cornerDiamond = (1.0 - smoothstep(0.0042, 0.0062, manhattan)) * 0.82;
  }

  col = mix(col, frameCol, outerBand * frameAlpha);
  col = mix(col, pinCol, clamp((innerPin * pinVis + innerPin2) * innerPinStrength, 0.0, 1.0));
  if (cornerDiamond > 0.01) {
    col = mix(col, fHi, cornerDiamond * (uRarityRank >= 3.5 ? 0.94 : 0.78));
  }

  // 4.5 卡片五档品相实时光学表现（0 KB 贴图增量 · uWear < 0 时彻底关闭 · 严格画心净空保护，绝不涂脏角色面部）
  if (uWear >= 0.0) {
    float wearClamped = clamp(uWear, 0.0, 1.0);
    // 画心面部净空遮罩（中心面部区域为 0，向外缘平滑过渡至 1）
    float faceSafe = smoothstep(0.18, 0.46, length((vUV - vec2(0.5, 0.45)) * vec2(0.95, 1.0)));
    vec2 seedOff = vec2(uWearSeed * 37.3, fract(uWearSeed * 7.91) * 53.7);

    if (wearClamped <= 0.0011) {
      // [档位 1A] 10★ 黑金无瑕（0.00% ~ 0.10%）：黑曜玄金双层外框 + 流动碎金镜面流光
      float obsidianBand = outerBand * smoothstep(0.002, frameW * 0.85, dEdge);
      float bgSweep = 0.5 + 0.5 * sin(vUV.x * 16.0 - vUV.y * 12.0 + tilt.x * 8.0 + uTime * 2.2);
      vec3 obsidianGold = mix(vec3(0.08, 0.07, 0.06), vec3(1.0, 0.86, 0.42), clamp(specGlint * 0.85 + bgSweep * 0.38, 0.0, 1.0));
      col = mix(col, obsidianGold, obsidianBand * 0.52);
      float goldHairRim = (1.0 - smoothstep(0.0015, 0.0048, dEdge)) + innerPin * 0.85;
      col += vec3(1.0, 0.88, 0.48) * clamp(goldHairRim, 0.0, 1.0) * (0.28 + 0.32 * specGlint + uHyp * 0.18);
    } else if (wearClamped <= 0.0105) {
      // [档位 1B] 10 璀璨金标（0.11% ~ 1.00%）：清漆镜面增亮 + 暖香槟鎏金边框流光
      float pristineRim = outerBand * (0.50 + 0.50 * specGlint);
      col += mix(vec3(1.0, 0.90, 0.56), activeTextFlop, 0.30) * pristineRim * (0.14 + uHyp * 0.16);
    } else if (wearClamped <= 0.0805) {
      // [档位 2] 崭新出厂（1.01% ~ 8.00%）：纯净出厂原膜，无任何划痕或掉漆，保留清透微光
      col += vec3(0.95, 0.98, 1.0) * outerBand * specGlint * 0.05;
    } else if (wearClamped >= 0.9800) {
      // [档位 5] R10 千年遗物（98.00% ~ 100.00%）：古青铜包浆边框 + 羊皮卷复古晕影 + 鎏金朱砂金缮裂纹（反差美学）
      float relicBorder = clamp(outerBand * 1.1 + isBorderZone * 0.65, 0.0, 1.0);
      vec3 antiqueBronze = mix(vec3(0.24, 0.15, 0.10), vec3(0.56, 0.36, 0.19), clamp(frameSweep * 0.65 + specGlint * 0.45, 0.0, 1.0));
      col = mix(col, antiqueBronze, outerBand * 0.72);

      // 羊皮卷暖褐边缘晕影（画心清透，边缘沧桑）
      float vig = clamp(pow(faceSafe, 1.35) * 0.48 + nearCorner * 0.34, 0.0, 0.72);
      vec3 parchmentTint = vec3(luma(col)) * vec3(1.06, 0.92, 0.74);
      col = mix(col, parchmentTint, vig * 0.46);
      col *= mix(1.0, 0.84, nearCorner * 0.65);

      // 古铜边角剥落露金底
      float nR1 = hash21(floor(vUV * vec2(58.0, 98.0) + seedOff));
      float nR2 = hash21(floor(vUV * vec2(150.0, 260.0) - seedOff * 1.3));
      float relicChip = smoothstep(0.60, 0.72, nR1 * 0.6 + nR2 * 0.4) * (1.0 - smoothstep(0.0, frameW * 1.65, dEdge));
      col = mix(col, vec3(0.76, 0.56, 0.34), relicChip * 0.62);

      // 金缮朱砂鎏金裂纹（从四角与外框向内蔓延，倾转时泛起温暖朱金光）
      vec2 crackUV = vUV * vec2(7.5, 12.5) + seedOff * 0.17;
      float w1 = sin(crackUV.x * 2.1 + sin(crackUV.y * 1.7 + uWearSeed * 9.0) * 1.45);
      float w2 = sin(crackUV.y * 1.9 - cos(crackUV.x * 2.3 - uWearSeed * 6.0) * 1.35);
      float crackLineA = 1.0 - smoothstep(0.0, 0.065, abs(w1 + w2 * 0.55));
      float crackLineB = 1.0 - smoothstep(0.0, 0.048, abs(w2 - w1 * 0.45));
      float crackZone = clamp(relicBorder * 0.92 + nearCorner * 0.85, 0.0, 1.0) * faceSafe;
      float crackMask = clamp((crackLineA * 0.85 + crackLineB * 0.65) * crackZone, 0.0, 1.0);
      vec3 kintsugiCol = mix(vec3(0.88, 0.38, 0.22), vec3(1.0, 0.82, 0.42), clamp(0.42 + specGlint * 0.65 + glareVal * 0.35, 0.0, 1.0));
      // 裂隙细暗边 + 内部朱金流光
      col = mix(col, col * 0.42, crackMask * 0.45);
      col += kintsugiCol * crackMask * (0.58 + uHyp * 0.42);
    } else if (wearClamped <= 0.2805) {
      // [档位 3] 轻微痕迹（8.01% ~ 28.00%）：四角细腻磨白 + 倾转反光可见的清漆银丝微划痕
      float lightT = smoothstep(0.08, 0.28, wearClamped);
      float nFine = hash21(floor(vUV * vec2(170.0, 290.0) - seedOff * 1.5));
      float cornerFrost = (1.0 - smoothstep(0.0, frameW * (0.68 + lightT * 0.35), dEdge)) * smoothstep(0.35, 0.95, nearCorner);
      float frostMask = smoothstep(0.76 - lightT * 0.22, 0.88, nFine) * cornerFrost;
      col = mix(col, vec3(0.90, 0.93, 0.97), clamp(frostMask * (0.48 + lightT * 0.34), 0.0, 0.78));

      // 细银丝微划痕（反光掠过时显形）
      float lightCatch = clamp((band1 + band2) * 2.5 + glareVal * (0.35 + uHyp * 0.85) + 0.16, 0.0, 1.0);
      float angA = 0.62 + uWearSeed * 0.55;
      float coordA = (vUV.x * cos(angA) + vUV.y * sin(angA)) * 195.0 + seedOff.x;
      float lineA = smoothstep(0.955 - lightT * 0.032, 0.996, hash21(vec2(floor(coordA), floor(vUV.y * 8.0 + seedOff.y))));
      float hairLine = lineA * (1.0 - abs(fract(coordA) - 0.5) * 2.0);
      col += vec3(0.92, 0.96, 1.0) * hairLine * lightCatch * mix(0.24, 1.0, faceSafe) * (0.22 + lightT * 0.22);
    } else {
      // [档位 4] 沧桑战痕（28.01% ~ 97.99%）：明显边角磕碰露纸芯 + 哑光旧化边框 + 对角折痕 + 交叉划痕 + 复古微褪色
      float wornT = smoothstep(0.28, 0.96, wearClamped);
      float nCoarse = hash21(floor(vUV * vec2(56.0, 96.0) + seedOff));
      float nFine = hash21(floor(vUV * vec2(168.0, 288.0) - seedOff * 1.7));
      float chipNoise = nCoarse * 0.62 + nFine * 0.38;

      float rimZone = 1.0 - smoothstep(0.0, frameW * (1.05 + wornT * 0.95), dEdge);
      float cornerFocus = mix(0.58, 1.38, nearCorner);
      float chipThresh = clamp(0.84 - wornT * 0.44 * cornerFocus, 0.26, 0.94);
      float chipMask = smoothstep(chipThresh, min(1.0, chipThresh + 0.07), chipNoise) * rimZone;

      // 边框哑光旧化氧化
      float patinaMix = outerBand * (0.34 + wornT * 0.42);
      vec3 patinaTone = mix(vec3(0.42, 0.40, 0.38), vec3(0.32, 0.28, 0.25), wornT);
      col = mix(col, patinaTone, patinaMix);

      // 边角磕碰露微黄纸芯
      vec3 paperCore = mix(vec3(0.85, 0.84, 0.81), vec3(0.75, 0.70, 0.63), wornT);
      col = mix(col, paperCore, clamp(chipMask * (0.58 + wornT * 0.35), 0.0, 0.92));

      // 交叉划痕（比轻痕更密集且在漫射下也隐约可见）
      float lightCatch = clamp((band1 + band2) * 2.4 + glareVal * (0.30 + uHyp * 0.80) + 0.24, 0.0, 1.0);
      float angA = 0.56 + uWearSeed * 0.55;
      float angB = -0.84 + fract(uWearSeed * 3.7) * 0.48;
      float coordA = (vUV.x * cos(angA) + vUV.y * sin(angA)) * 185.0 + seedOff.x;
      float coordB = (vUV.x * cos(angB) + vUV.y * sin(angB)) * 230.0 + seedOff.y;
      float lineA = smoothstep(0.935 - wornT * 0.055, 0.995, hash21(vec2(floor(coordA), floor(vUV.y * 9.0 + seedOff.y))));
      float lineB = smoothstep(0.945 - wornT * 0.048, 0.995, hash21(vec2(floor(coordB), floor(vUV.x * 8.0 + seedOff.x))));
      float crossScratches = lineA * (1.0 - abs(fract(coordA) - 0.5) * 2.0) + lineB * 0.85 * (1.0 - abs(fract(coordB) - 0.5) * 2.0);
      col += vec3(0.92, 0.90, 0.86) * clamp(crossScratches, 0.0, 1.0) * lightCatch * mix(0.22, 1.0, faceSafe) * (0.28 + wornT * 0.26);

      // 一角斜向折痕（避开画心人脸，增强「战痕」触感识别度）
      float cornerFlip = uWearSeed > 0.5 ? 1.0 : 0.0;
      float foldCoord = (cornerFlip > 0.5 ? (vUV.x + vUV.y) : ((1.0 - vUV.x) + vUV.y)) - (0.34 + fract(uWearSeed * 5.3) * 0.10);
      float foldLine = exp(-pow(foldCoord * 76.0, 2.0)) * smoothstep(0.25, 0.72, faceSafe);
      float foldShadow = exp(-pow((foldCoord - 0.008) * 58.0, 2.0)) * smoothstep(0.25, 0.72, faceSafe);
      col = mix(col, col * 0.68, foldShadow * (0.22 + wornT * 0.28));
      col += vec3(0.88, 0.85, 0.80) * foldLine * (0.16 + wornT * 0.22);

      // 温和复古胶片微褪色（保留角色立绘辨识度）
      float vintage = 0.07 + wornT * 0.11;
      col = mix(col, vec3(luma(col)) * vec3(1.03, 0.98, 0.91), vintage * mix(0.55, 1.0, faceSafe));
    }
  }

  // 5. 高阶卡徽章点亮后的斜切镜面高光扫掠（穿过全卡与边框，利落干脆）
  if (uPostSweep > -0.45 && uPostSweep < 1.55) {
    float sweepFade = smoothstep(-0.40, -0.15, uPostSweep) * (1.0 - smoothstep(1.22, 1.50, uPostSweep));
    float diagCoord = vUV.x * 0.78 + vUV.y * 0.56 - uPostSweep;
    float coreSlash = exp(-pow(diagCoord * 16.0, 2.0));
    float wideSheen = exp(-pow((diagCoord - 0.032) * 7.2, 2.0)) * 0.55;
    float subSlash = exp(-pow((diagCoord + 0.068) * 26.0, 2.0)) * 0.42;

    vec3 glintTint = vec3(0.95, 0.90, 1.0);
    float glintAmp = 0.75;
    if (uRarityRank >= 5.5) {
      glintTint = mix(vec3(0.75, 1.0, 0.96), holoSpectrum(vUV.x * 1.4 + vUV.y + uTime * 0.5), 0.52);
      glintAmp = 1.12;
    } else if (uRarityRank >= 4.5) {
      glintTint = mix(vec3(1.0, 0.92, 0.82), vec3(1.0, 0.62, 0.92), 0.38);
      glintAmp = 1.02;
    } else if (uRarityRank >= 3.5) {
      glintTint = vec3(1.0, 0.95, 0.72);
      glintAmp = 0.94;
    } else {
      glintTint = vec3(0.92, 0.84, 1.0);
      glintAmp = 0.78;
    }

    float frameHit = 1.0 + outerBand * 0.65;
    col += mix(glintTint, vec3(1.0), 0.52) * (coreSlash + wideSheen + subSlash) * sweepFade * glintAmp * frameHit;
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
        uEdgeAA: { value: 0.0042, type: 'f32' },
        uPostSweep: { value: -1, type: 'f32' },
        uWear: { value: -1, type: 'f32' },
        uWearSeed: { value: 0.37, type: 'f32' },
      },
    },
  });
}

/* ---------- 7. 星盘玑镂压纹卡背着色器（连续丝滑多阶跃迁边光 + 破阶流光波纹 + 按压聚光） ---------- */
const CARD_BACK_FRAG = /* glsl */ `
precision highp float;

varying vec2 vUV;

uniform sampler2D uTexture;
uniform vec3 uAuraColor;
uniform float uAuraActive;  // 0..1.5 跃迁蓄能与翻面释放尾光强度
uniform float uIsSecret;    // 0..1 连续平滑权重（粉青双色呼吸）
uniform float uIsLive;      // 0..1 连续平滑权重（三色极光流波）
uniform float uHovered;     // 0..1 悬停高亮
uniform float uChargeGlow;  // 0..1.5 按下 0.15s 向卡心收缩聚光与释放交接残光
uniform float uBreakFlash;  // 0..1 破阶升华瞬间的卡背斜向晶莹扫光波纹
uniform float uTime;
uniform float uEdgeAA;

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
  float aa = max(0.0022, uEdgeAA);
  float cardAlpha = 1.0 - smoothstep(-aa, aa, sdf);
  if (cardAlpha < 0.004) discard;

  vec3 col = texture2D(uTexture, vUV).rgb;

  // 连续混合多阶光色（彻底消除 uIsSecret / uIsLive 0->1 硬切跳色）
  vec3 auraCol = uAuraColor;
  if (uIsSecret > 0.005) {
    float wave = 0.5 + 0.5 * sin(uTime * 4.188 + vUV.y * 2.2);
    vec3 secretCol = mix(vec3(1.0, 0.36, 0.84), vec3(0.36, 0.90, 1.0), wave);
    auraCol = mix(auraCol, secretCol, clamp(uIsSecret, 0.0, 1.0));
  }
  if (uIsLive > 0.005) {
    float phase = vUV.x * 2.4 + vUV.y * 3.2 - uTime * 2.8;
    float w1 = 0.5 + 0.5 * sin(phase);
    float w2 = 0.5 + 0.5 * cos(phase * 0.85 + 1.4);
    vec3 liveCol = mix(vec3(0.0, 0.96, 0.84), vec3(1.0, 0.42, 0.86), w1);
    liveCol = mix(liveCol, vec3(1.0, 0.86, 0.42), w2 * 0.45);
    auraCol = mix(auraCol, liveCol, clamp(uIsLive, 0.0, 1.0));
  }

  float centerDist = length((vUV - vec2(0.5, 0.485)) * vec2(CARD_ASPECT, 1.0));

  // 跃迁蓄能呼吸边框 + 边缘内辉光 + 破阶升华斜向扫光波纹
  if (uAuraActive > 0.005) {
    float edgeBand = smoothstep(-0.036, -0.002, sdf);
    float crispRim = smoothstep(-0.009, -0.001, sdf);
    float pulse = 0.88 + 0.12 * sin(uTime * 3.6);
    col += auraCol * (edgeBand * 0.40 + crispRim * 0.82) * uAuraActive * pulse;

    if (uBreakFlash > 0.005) {
      float ringPos = mix(0.04, 0.48, 1.0 - clamp(uBreakFlash, 0.0, 1.0));
      float waveRing = exp(-pow((centerDist - ringPos) * 14.0, 2.0)) * uBreakFlash;
      float diagSweep = exp(-pow(((vUV.x * 0.72 + vUV.y * 0.52) - (1.15 - uBreakFlash * 0.95)) * 7.5, 2.0)) * uBreakFlash;
      vec3 flashTint = mix(auraCol, vec3(1.0, 0.99, 0.95), 0.55);
      col += flashTint * (waveRing * 0.48 + diagSweep * 0.36);
    }
  }

  // 按下 0.15s 蓄力向内聚光（并在释放瞬间平滑融化进跃迁光色，零暗隙）
  if (uChargeGlow > 0.005) {
    float cg = clamp(uChargeGlow, 0.0, 1.0);
    float squeezeRadius = mix(0.36, 0.08, cg);
    float implosionRing = exp(-pow((centerDist - squeezeRadius) * 18.0, 2.0)) * cg;
    float coreCharge = exp(-pow(centerDist / 0.15, 2.0)) * uChargeGlow;
    vec3 chargeTint = mix(vec3(1.0, 0.96, 0.84), auraCol, clamp(uAuraActive * 0.65, 0.0, 0.85));
    col *= mix(1.0, 0.86, smoothstep(0.16, 0.48, centerDist) * cg * (1.0 - clamp(uAuraActive, 0.0, 1.0)));
    col += chargeTint * (implosionRing * 0.52 + coreCharge * 0.52);
  }

  // 悬停与蓄能时的中心星盘纹章柔和聚光
  float crestGlow = exp(-pow(centerDist / 0.145, 2.0));
  col += mix(vec3(1.0, 0.93, 0.76), auraCol, clamp(uAuraActive, 0.0, 1.0) * 0.82) * crestGlow * (0.12 + uHovered * 0.34 + uAuraActive * 0.48);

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
        uChargeGlow: { value: 0, type: 'f32' },
        uBreakFlash: { value: 0, type: 'f32' },
        uTime: { value: 0, type: 'f32' },
        uEdgeAA: { value: 0.0042, type: 'f32' },
      },
    },
  });
}

/* ---------- 8. 角标与悬浮艺术字 3D 透视着色器（支持流光扫掠 + 等级徽章点亮光晕闪耀） ---------- */
const BADGE_3D_FRAG = /* glsl */ `
precision highp float;

varying vec2 vUV;
uniform sampler2D uTexture;
uniform float uAlpha;
uniform float uFlash;
uniform float uSweep;
uniform float uRing;
uniform vec3 uGlowColor;

void main() {
  vec4 t = texture2D(uTexture, vUV);
  vec2 d = vUV - vec2(0.5);
  float dist = length(d);

  // 斜向金属高光扫掠（严格裁切于非透明像素 t.a，绝不产生任何矩形背景块）
  float sweepActive = smoothstep(-0.45, -0.25, uSweep) * (1.0 - smoothstep(1.35, 1.65, uSweep));
  float diag = (vUV.x * 0.85 + vUV.y * 0.45) - uSweep;
  float sweepBand = exp(-pow(diag * 7.2, 2.0)) * sweepActive;

  vec3 sheenCol = mix(uGlowColor, vec3(1.0, 0.99, 0.94), 0.58);
  vec3 rgb = (t.rgb + sheenCol * (uFlash * 0.95 + sweepBand * 0.62) * t.a) * uAlpha;
  float a = t.a * uAlpha;

  // 等级徽章点亮瞬间的柔和环形圣光（严格收敛于圆内 r < 0.50，无矩形硬边）
  if (uRing > 0.005) {
    float edgeMask = smoothstep(0.50, 0.36, dist);
    float ringGlow = exp(-pow((dist - 0.34) * 10.5, 2.0)) * 0.90 + exp(-pow(dist * 3.8, 2.0)) * 0.48;
    float flare = ringGlow * edgeMask * uRing;
    rgb += mix(uGlowColor, vec3(1.0, 0.98, 0.92), 0.45) * flare;
    a = clamp(a + flare * 0.58, 0.0, 1.0);
  }

  gl_FragColor = vec4(rgb, a);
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
        uFlash: { value: 0, type: 'f32' },
        uSweep: { value: -1, type: 'f32' },
        uRing: { value: 0, type: 'f32' },
        uGlowColor: { value: new Float32Array([1, 1, 1]), type: 'vec3<f32>' },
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
