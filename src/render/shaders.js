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

/* ---------- 6. 分区全息典藏卡牌正面着色器（带亮度保护 lumaGrace/whiteGuard，通透不遮挡原画！） ---------- */
const CARD_FRONT_FRAG = /* glsl */ `
precision highp float;

varying vec2 vUV;

uniform sampler2D uTexture;
uniform float uPx;          // 0..100
uniform float uPy;          // 0..100
uniform float uHyp;         // 0..1
uniform float uRarityRank;  // 1..6 (6 = LIVE RARE)
uniform float uVariant;     // 0=none, 1=reverse, 2=prism
uniform float uIsFullArt;   // 1.0 = Secret 根目录完稿全幅卡, 0.0 = 金属框 + 哑光铭牌卡
uniform float uHoloScale;   // 0..1.6 全息强度系数（默认 1.0）
uniform float uGlitterScale;// 0..1.6 细闪强度系数（默认 1.0）
uniform float uGlareScale;  // 0..1.6 反光清漆系数（默认 1.0）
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

float luma(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

// 宝石级光学薄膜彩虹谱（克制而不刺眼）
vec3 holoSpectrum(float t) {
  float f = fract(t) * 5.0;
  vec3 c0 = vec3(0.96, 0.44, 0.66); // #f570a8
  vec3 c1 = vec3(0.96, 0.78, 0.40); // #f5c766
  vec3 c2 = vec3(0.54, 0.92, 0.56); // #8aeb8f
  vec3 c3 = vec3(0.38, 0.84, 0.96); // #61d6f5
  vec3 c4 = vec3(0.60, 0.52, 0.96); // #9985f5
  if (f < 1.0) return mix(c0, c1, f);
  if (f < 2.0) return mix(c1, c2, f - 1.0);
  if (f < 3.0) return mix(c2, c3, f - 2.0);
  if (f < 4.0) return mix(c3, c4, f - 3.0);
  return mix(c4, c0, f - 4.0);
}

// 温和宝石级光泽混合（不会把高光亮部吹白）
vec3 jewelTint(vec3 base, vec3 foil, float strength) {
  vec3 modulated = foil * mix(vec3(0.36), base + vec3(0.24), 0.55);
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
float glitterMask(vec2 uv, vec2 tilt) {
  vec2 g1 = uv * vec2(78.0, 138.0);
  vec2 id1 = floor(g1);
  vec2 f1 = fract(g1) - 0.5;
  float h1 = hash21(id1);
  float phase1 = sin(h1 * 31.4 + tilt.x * 10.0 + tilt.y * 8.0 + uTime * 1.4);
  float spark1 = smoothstep(0.86, 0.99, h1) * smoothstep(0.36, 0.04, length(f1)) * smoothstep(0.22, 0.96, phase1);

  vec2 g2 = uv * vec2(126.0, 224.0) + 17.3;
  vec2 id2 = floor(g2);
  vec2 f2 = fract(g2) - 0.5;
  float h2 = hash21(id2);
  float phase2 = cos(h2 * 43.0 - tilt.x * 14.0 + tilt.y * 11.0);
  float spark2 = smoothstep(0.90, 0.996, h2) * smoothstep(0.40, 0.05, length(f2)) * smoothstep(0.26, 0.97, phase2);

  return clamp(spark1 * 1.05 + spark2 * 0.85, 0.0, 1.15);
}

void main() {
  float outerSdf = roundedBoxSDF(vUV, vec2(0.5), vec2(0.5), CORNER_R);
  float cardAlpha = 1.0 - smoothstep(-0.0025, 0.0025, outerSdf);
  if (cardAlpha < 0.004) discard;

  vec3 base = texture2D(uTexture, vUV).rgb;
  vec2 ptr = vec2(uPx, uPy) * 0.01;
  vec2 tilt = ptr - 0.5;

  // 亮度感知保护（参考 chainsaw-holo）：亮部人脸/白发/雪景自动衰减炫光，暗部与边框充分流光
  float artLuma = luma(base);
  float lumaGrace = mix(1.0, 0.24, smoothstep(0.52, 0.92, artLuma));
  float whiteGuard = mix(1.0, 0.16, smoothstep(0.58, 0.92, artLuma));

  // 选择性全息分区遮罩（保底哑光铭牌文字 100% 锐利可读）
  float holoRegion = 1.0;
  float isBorderZone = 0.0;
  if (uIsFullArt < 0.5) {
    float plaqueSdf = roundedBoxSDF(vUV, vec2(0.5, 0.832), vec2(0.436, 0.126), 0.017);
    float plaqueMask = 1.0 - smoothstep(-0.002, 0.002, plaqueSdf);
    holoRegion = 1.0 - plaqueMask;

    float winSdf = roundedBoxSDF(vUV, vec2(0.5, 0.3645), vec2(0.436, 0.3225), 0.019);
    float inWindow = 1.0 - smoothstep(-0.002, 0.002, winSdf);
    isBorderZone = holoRegion * (1.0 - inWindow);

    // 普通无逆闪卡：仅在画窗内透出微星尘，不喧宾夺主
    if (uRarityRank < 1.5 && uVariant < 0.5) {
      holoRegion = inWindow;
    }
  } else {
    // Secret 根目录精装卡：精雕边框全息强度高，画心与底部铭牌柔和保护原画细节
    float innerArtSdf = roundedBoxSDF(vUV, vec2(0.5, 0.48), vec2(0.41, 0.41), 0.016);
    float inCenterArt = 1.0 - smoothstep(-0.02, 0.02, innerArtSdf);
    isBorderZone = 1.0 - inCenterArt;
    float titleProtect = smoothstep(0.80, 0.86, vUV.y) * smoothstep(0.96, 0.92, vUV.y) *
                         smoothstep(0.14, 0.22, vUV.x) * smoothstep(0.86, 0.78, vUV.x);
    holoRegion = mix(1.0, 0.30, titleProtect);
  }

  // 斜向倾角光学窗口（让全息随倾斜游走，而非整张卡常亮发灰）
  vec2 dir112 = vec2(0.927, 0.375);
  float sweepPos = dot(vUV, dir112) - 0.56 - tilt.x * 0.95 + tilt.y * 0.65;
  float holoBand = 0.28 + 0.72 * exp(-pow(sweepPos * 2.55, 2.0));
  float borderBoost = mix(1.0, 1.42, isBorderZone);

  float rainbowCoord = dot(vUV, dir112) * 1.42 + dot(tilt, vec2(1.05, 0.72));
  vec3 rainbow = holoSpectrum(rainbowCoord);
  float sparkle = glitterMask(vUV, tilt) * uGlitterScale;

  vec3 col = base;
  float hScale = uHoloScale;

  // --- 六阶稀有度（含 Tier-6 LIVE RARE 极光流彩）与异画克制全息光学 ---
  if (uRarityRank < 1.5 && uVariant < 0.5) {
    // Common：画窗微星尘细闪
    float spAmt = (0.16 + uHyp * 0.24) * holoRegion * whiteGuard;
    col += rainbow * sparkle * spAmt;
  } else if (uRarityRank >= 5.5) {
    // Tier-6 LIVE RARE：极光三棱对旋流彩 + 液态极光边辉 + 细钻星尘（亮部保护让动态 GIF 原画通透明晰）
    vec2 d1 = (vUV - vec2(0.5, 0.36)) * vec2(CARD_ASPECT, 1.0);
    float a1 = atan(d1.y, d1.x) + uPx * 0.022 + uTime * 0.32;
    float ray1 = fract(a1 / 0.3927);
    vec3 auroraBeam = vec3(0.0, 0.96, 0.83) * smoothstep(0.18, 0.04, abs(ray1 - 0.14))
                    + vec3(1.0, 0.42, 0.86) * smoothstep(0.18, 0.04, abs(ray1 - 0.52))
                    + vec3(1.0, 0.86, 0.42) * smoothstep(0.18, 0.04, abs(ray1 - 0.84));

    float auroraWave = 0.5 + 0.5 * sin(vUV.x * 7.5 - vUV.y * 5.2 + uTime * 1.9 + tilt.x * 4.5);
    vec3 liveSpectrum = mix(vec3(0.06, 0.96, 0.84), vec3(0.98, 0.44, 0.88), auroraWave);
    liveSpectrum = mix(liveSpectrum, vec3(1.0, 0.88, 0.48), 0.28 * (0.5 + 0.5 * cos(vUV.y * 9.0 + uTime * 1.4)));

    float regionScale = mix(0.52, 1.45, isBorderZone) * holoRegion;
    vec3 liveFoil = liveSpectrum * 0.52 + auroraBeam * 0.38 + rainbow * 0.25;
    float foilStr = (0.20 + uHyp * 0.30) * (0.48 + 0.52 * holoBand) * lumaGrace * regionScale * hScale;
    col = jewelTint(col, liveFoil, foilStr);
    col += mix(vec3(0.76, 1.0, 0.96), vec3(1.0, 0.92, 0.72), auroraWave) * sparkle * (0.22 + uHyp * 0.30) * whiteGuard * regionScale;
  } else if (uRarityRank >= 4.5) {
    // Secret Rare：精雕边框高亮流彩 + 柔和双向对旋星芒 + 细腻星尘（绝不遮挡原画）
    vec2 d1 = (vUV - vec2(0.5, 0.35)) * vec2(CARD_ASPECT, 1.0);
    float a1 = atan(d1.y, d1.x) + uPx * 0.0244;
    float ray1 = fract(a1 / 0.41888);
    vec3 beam1 = vec3(1.0, 0.44, 0.84) * smoothstep(0.16, 0.05, abs(ray1 - 0.09))
               + vec3(0.36, 0.88, 1.0) * smoothstep(0.16, 0.05, abs(ray1 - 0.58));

    vec2 d2 = (vUV - vec2(0.5, 0.58)) * vec2(CARD_ASPECT, 1.0);
    float a2 = atan(d2.y, d2.x) + (100.0 - uPy) * 0.0244;
    float ray2 = fract(a2 / 0.2618);
    vec3 beam2 = vec3(1.0, 0.84, 0.42) * smoothstep(0.20, 0.05, abs(ray2 - 0.12));

    float regionScale = mix(0.62, 1.28, isBorderZone) * holoRegion;
    vec3 secretFoil = rainbow * 0.46 + beam1 * 0.34 + beam2 * 0.28;
    float foilStr = (0.20 + uHyp * 0.30) * holoBand * lumaGrace * regionScale * hScale;
    col = jewelTint(col, secretFoil, foilStr);
    col += vec3(1.0, 0.94, 0.80) * sparkle * (0.18 + uHyp * 0.28) * whiteGuard * regionScale;
  } else if (uRarityRank >= 3.5) {
    // Ultra Rare：金色放射光束 + 温润彩虹折射（外框金芒闪耀，画窗通透清晰）
    vec2 d1 = (vUV - vec2(0.5, 0.36)) * vec2(CARD_ASPECT, 1.0);
    float a1 = atan(d1.y, d1.x) + uPx * 0.01745;
    float ray = fract(a1 / 0.17453);
    float burst = smoothstep(0.20, 0.04, abs(ray - 0.45));
    vec3 ultraFoil = mix(rainbow, vec3(1.0, 0.88, 0.56), burst * 0.58);
    float foilStr = (0.18 + uHyp * 0.28) * holoBand * lumaGrace * borderBoost * holoRegion * hScale;
    col = jewelTint(col, ultraFoil, foilStr);
    col += (vec3(1.0, 0.90, 0.62) * burst * 0.065 + rainbow * sparkle * 0.22) * (0.3 + uHyp * 0.7) * whiteGuard * holoRegion;
  } else {
    // Rare / Holo / Reverse / Prism：克制彩虹折射 + 星尘微闪
    float variantBoost = uVariant > 1.5 ? 1.24 : (uVariant > 0.5 ? 1.12 : (uRarityRank > 2.5 ? 1.05 : 0.78));
    float foilStr = (0.15 + uHyp * 0.26) * variantBoost * holoBand * lumaGrace * borderBoost * holoRegion * hScale;
    col = jewelTint(col, rainbow, foilStr);
    col += rainbow * sparkle * (0.16 + uHyp * 0.26) * variantBoost * whiteGuard * holoRegion;
  }

  // foil-glare：轻盈径向镜面高光（soft-light，永不过曝）
  float glareDist = length((vUV - ptr) * vec2(CARD_ASPECT, 1.0));
  float glareVal = smoothstep(0.68, 0.0, glareDist);
  float glareOp = (0.06 + uHyp * 0.16) * whiteGuard * uGlareScale * (uIsFullArt > 0.5 ? 0.8 : mix(0.22, 1.0, holoRegion));
  col = mix(col, blendSoftLight(col, mix(vec3(0.42), vec3(0.92), glareVal)), glareOp);

  // foil-clearcoat：典藏亚克力清漆斜切双玻璃反光带
  float ccShift = (1.0 - ptr.x) * 0.85;
  float ccCoord = vUV.x * 0.927 + vUV.y * 0.375 - ccShift * 0.55;
  float band1 = smoothstep(0.048, 0.006, abs(ccCoord - 0.44)) * 0.16;
  float band2 = smoothstep(0.018, 0.003, abs(ccCoord - 0.53)) * 0.09;
  float ccVertMask = 1.0 - smoothstep(0.32, 0.76, vUV.y);
  col += vec3(1.0) * (band1 + band2) * ccVertMask * (0.32 + uHyp * 0.52) * whiteGuard * uGlareScale;

  // 局部轻盈光斑 + 顶部微光边缘
  float spot = exp(-dot((vUV - ptr) * vec2(3.0, 5.0), (vUV - ptr) * vec2(3.0, 5.0)));
  col += vec3(1.0) * spot * (0.02 + uHyp * 0.09) * whiteGuard * uGlareScale;
  col += vec3(1.0) * smoothstep(0.10, 0.0, vUV.y) * 0.06 * whiteGuard * uGlareScale;

  // 卡片斜切内高光边 & Secret 金边 & LIVE 流动极光钻边
  float rimLine = smoothstep(-0.008, -0.001, outerSdf);
  if (uRarityRank >= 5.5) {
    float rimPhase = 0.5 + 0.5 * sin(vUV.x * 6.0 + vUV.y * 10.0 - uTime * 3.2);
    vec3 liveRim = mix(vec3(0.0, 0.96, 0.84), vec3(1.0, 0.46, 0.88), rimPhase);
    liveRim = mix(liveRim, vec3(1.0, 0.88, 0.48), 0.35 * (0.5 + 0.5 * cos(vUV.y * 8.0 + uTime * 2.1)));
    col = mix(col, liveRim, rimLine * 0.78);
  } else {
    vec3 rimCol = uRarityRank >= 4.5 ? vec3(0.98, 0.82, 0.46) : vec3(0.95);
    col = mix(col, rimCol, rimLine * (uRarityRank >= 4.5 ? 0.58 : 0.24));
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
