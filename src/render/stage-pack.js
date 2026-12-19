/**
 * PixiJS 舞台底景（暗房聚光/白昼展台光学玻璃）与 3D 镀铝复合膜补充包渲染器
 * 完整包含：
 *   - 18 片圆润 3D 侧边厚度切片（Gusset）
 *   - 96 段实时动态可偏折锯齿撕裂袋身（正/背面独立三角形条带网格，零每帧内存分配）
 *   - 撕口银色金属断茬（Body Lip + Shadow）
 *   - 12 段级联 3D 卷曲铝箔撕条（外表面 + 亮银内衬 + 断茬，按深度自动画家排序）
 *   - 地面阴影与验包/欧皇光晕
 */

import { Container, Mesh, MeshGeometry, Texture } from 'pixi.js';
import {
  clamp,
  isFaceFrontFacing,
  m4Copy,
  m4Identity,
  m4Mul,
  m4RotateX,
  m4RotateY,
  m4RotateZ,
  m4Scale,
  m4TransformPoint,
  m4Translate,
  TEAR_SEGMENTS,
  tearLipAt,
  tearYAt,
} from '../physics.js';
import {
  createBackdropShader,
  createFoilLiningShader,
  createGlowDiscShader,
  createPackFoilShader,
  createPackTopLeakShader,
  createSolid3DShader,
  hexToRgbNorm,
} from './shaders.js';
import { bakePackBackTexture, bakePackFrontTexture } from '../textures.js';

export const PACK_ASPECT = 0.63;
export const PACK_DEPTH = 16;

function createUnitQuadGeometry(w = 1, h = 1, centered = true) {
  const x0 = centered ? -w * 0.5 : 0;
  const y0 = centered ? -h * 0.5 : 0;
  const x1 = x0 + w;
  const y1 = y0 + h;
  return new MeshGeometry({
    positions: new Float32Array([x0, y0, x1, y0, x1, y1, x0, y1]),
    uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
    indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
  });
}

function createStripGridGeometry(cols) {
  const vertCount = (cols + 1) * 2;
  const positions = new Float32Array(vertCount * 2);
  const uvs = new Float32Array(vertCount * 2);
  const indices = new Uint32Array(cols * 6);
  for (let i = 0; i < cols; i++) {
    const v = i * 2;
    const idx = i * 6;
    indices[idx] = v;
    indices[idx + 1] = v + 1;
    indices[idx + 2] = v + 2;
    indices[idx + 3] = v + 2;
    indices[idx + 4] = v + 1;
    indices[idx + 5] = v + 3;
  }
  return new MeshGeometry({ positions, uvs, indices });
}

export class StageBackdropRenderer {
  constructor() {
    this.container = new Container();
    this.shader = createBackdropShader();
    this.geometry = createUnitQuadGeometry(1280, 720, false);
    this.mesh = new Mesh({ geometry: this.geometry, shader: this.shader });
    this.mesh.cullable = false;
    this.container.addChild(this.mesh);

    this.dayTarget = 0;
    this.dayMix = 0;
    this.impactFlash = 0;
    this.impactType = 1;
    this.shakeTime = 0;
    this.shakeDur = 0;
    this.shakeAmp = 0;
  }

  resize(vw, vh) {
    const pos = this.geometry.positions;
    pos[0] = 0; pos[1] = 0;
    pos[2] = vw; pos[3] = 0;
    pos[4] = vw; pos[5] = vh;
    pos[6] = 0; pos[7] = vh;
    this.geometry.getBuffer('aPosition').update();

    const u = this.shader.resources.backdropUniforms.uniforms;
    u.uViewport[0] = vw;
    u.uViewport[1] = vh;
  }

  setDayMode(isDay, instant = false) {
    this.dayTarget = isDay ? 1 : 0;
    if (instant) this.dayMix = this.dayTarget;
  }

  triggerImpact(rarity, reducedMotion = false) {
    if (reducedMotion) return;
    if (rarity === 'live') {
      this.impactType = 3;
      this.impactFlash = 1;
      this.shakeTime = 0;
      this.shakeDur = 0.46;
      this.shakeAmp = 8.5;
    } else if (rarity === 'secret') {
      this.impactType = 2;
      this.impactFlash = 1;
      this.shakeTime = 0;
      this.shakeDur = 0.38;
      this.shakeAmp = 7;
    } else if (rarity === 'ultra') {
      this.impactType = 1;
      this.impactFlash = 1;
      this.shakeTime = 0;
      this.shakeDur = 0.26;
      this.shakeAmp = 4;
    }
  }

  update(dt, clockSec) {
    this.dayMix += (this.dayTarget - this.dayMix) * Math.min(1, dt * 7.5);
    if (this.impactFlash > 0) {
      const decayRate = this.impactType > 2.5 ? 1.55 : this.impactType > 1.5 ? 1.85 : 2.4;
      this.impactFlash = Math.max(0, this.impactFlash - dt * decayRate);
    }

    const u = this.shader.resources.backdropUniforms.uniforms;
    u.uDayMix = this.dayMix;
    u.uTime = clockSec;
    u.uImpactFlash = this.impactFlash * this.impactFlash;
    u.uImpactType = this.impactType;

    // 舞台震动偏移量（等价 stage-impact-sm / lg）
    let ox = 0, oy = 0;
    if (this.shakeDur > 0 && this.shakeTime < this.shakeDur) {
      this.shakeTime += dt;
      const p = clamp(this.shakeTime / this.shakeDur, 0, 1);
      const decay = 1 - p;
      ox = Math.sin(p * Math.PI * 5.5) * this.shakeAmp * decay;
      oy = Math.cos(p * Math.PI * 4.5) * this.shakeAmp * 0.7 * decay;
    }
    return [ox, oy];
  }
}

export class FoilPackRenderer {
  constructor(isCoarsePointer = false) {
    this.stripSlices = isCoarsePointer ? 8 : 12;
    this.colsPerSlice = 8;

    this.auraContainer = new Container();
    this.backContainer = new Container(); // 背面 & 侧边（位于彩虹喷流下方）
    this.frontContainer = new Container(); // 正面 & 12 段卷曲封条（位于彩虹喷流上方）

    // 地面阴影与验包/欧皇光晕
    this.shadowShader = createGlowDiscShader(false);
    this.shadowGeom = createUnitQuadGeometry(1, 1, true);
    this.shadowMesh = new Mesh({ geometry: this.shadowGeom, shader: this.shadowShader });
    this.shadowMesh.cullable = false;

    this.auraShader = createGlowDiscShader(false);
    this.auraGeom = createUnitQuadGeometry(1, 1, true);
    this.auraMesh = new Mesh({ geometry: this.auraGeom, shader: this.auraShader });
    this.auraMesh.cullable = false;

    this.auraContainer.addChild(this.auraMesh, this.shadowMesh);

    // 默认占位贴图
    this.frontTex = Texture.WHITE;
    this.backTex = Texture.WHITE;

    // 袋身正背面 96 列动态条带网格
    this.frontGeom = createStripGridGeometry(TEAR_SEGMENTS);
    this.frontShader = createPackFoilShader(this.frontTex);
    this.frontMesh = new Mesh({ geometry: this.frontGeom, shader: this.frontShader });
    this.frontMesh.cullable = false;

    this.backGeom = createStripGridGeometry(TEAR_SEGMENTS);
    this.backShader = createPackFoilShader(this.backTex);
    this.backMesh = new Mesh({ geometry: this.backGeom, shader: this.backShader });
    this.backMesh.cullable = false;

    // 袋口银色断茬 & 投影
    this.bodyLipShadowGeom = createStripGridGeometry(TEAR_SEGMENTS);
    this.bodyLipShadowShader = createFoilLiningShader(false, true);
    this.bodyLipShadowMesh = new Mesh({ geometry: this.bodyLipShadowGeom, shader: this.bodyLipShadowShader });
    this.bodyLipShadowMesh.cullable = false;
    this.bodyLipShadowMesh.visible = false;

    this.bodyLipGeom = createStripGridGeometry(TEAR_SEGMENTS);
    this.bodyLipShader = createFoilLiningShader(false, false);
    this.bodyLipMesh = new Mesh({ geometry: this.bodyLipGeom, shader: this.bodyLipShader });
    this.bodyLipMesh.cullable = false;
    this.bodyLipMesh.visible = false;

    // 18 片圆润 3D 侧边厚度切片（Gusset）
    this.gussets = [];
    for (const sideSign of [-1, 1]) {
      for (const angleDeg of [80, 60, 40, 20, 0, -20, -40, -60, -80]) {
        const rad = (angleDeg * Math.PI) / 180;
        const depthRatio = (1 - Math.sin(rad)) / 2;
        const geom = createStripGridGeometry(12);
        const shader = createSolid3DShader();
        const mesh = new Mesh({ geometry: geom, shader });
        mesh.cullable = false;
        this.backContainer.addChild(mesh);
        this.gussets.push({
          sideSign,
          rad,
          depthRatio,
          defaultTop: 11.5 + depthRatio * 13,
          currentTop: 11.5 + depthRatio * 13,
          zLocal: (PACK_DEPTH * Math.sin(rad)) * 0.5,
          geom,
          shader,
          mesh,
        });
      }
    }

    this.backContainer.addChild(this.backMesh);

    // 摇包验包 / 欧皇包：卡包顶部封口向上溢出的 3D 体积光柱与封口光缝层
    this.topLeakGeom = createUnitQuadGeometry(1, 1, false);
    this.topLeakShader = createPackTopLeakShader();
    this.topLeakMesh = new Mesh({ geometry: this.topLeakGeom, shader: this.topLeakShader });
    this.topLeakMesh.blendMode = 'add';
    this.topLeakMesh.cullable = false;
    this.topLeakMesh.visible = false;

    this.frontContainer.addChild(this.frontMesh, this.bodyLipShadowMesh, this.bodyLipMesh, this.topLeakMesh);

    // 12 段级联卷曲封条容器
    this.flapContainer = new Container();
    this.frontContainer.addChild(this.flapContainer);
    this.stripSegments = Array.from({ length: this.stripSlices }, () => {
      const frontGeom = createStripGridGeometry(this.colsPerSlice);
      const frontShader = createPackFoilShader(this.frontTex);
      const frontMesh = new Mesh({ geometry: frontGeom, shader: frontShader });
      frontMesh.cullable = false;

      const liningGeom = createStripGridGeometry(this.colsPerSlice);
      const liningShader = createFoilLiningShader(true, false);
      const liningMesh = new Mesh({ geometry: liningGeom, shader: liningShader });
      liningMesh.cullable = false;

      const lipGeom = createStripGridGeometry(this.colsPerSlice);
      const lipShader = createFoilLiningShader(false, false);
      const lipMesh = new Mesh({ geometry: lipGeom, shader: lipShader });
      lipMesh.cullable = false;

      const segContainer = new Container();
      segContainer.addChild(frontMesh, liningMesh, lipMesh);
      segContainer.visible = false;
      this.flapContainer.addChild(segContainer);

      return {
        container: segContainer,
        frontGeom,
        frontShader,
        frontMesh,
        liningGeom,
        liningShader,
        liningMesh,
        lipGeom,
        lipShader,
        lipMesh,
        locked: false,
        avgZ: 0,
      };
    });

    // 状态缓存
    this.packW = 265;
    this.packH = 420;
    this.vw = 1280;
    this.vh = 720;
    this.visible = true;
    this.isGodPack = false;
    this.auraColorRgb = [1, 0.78, 0.23];
    this.auraOpacity = 0;
    this.auraTargetOpacity = 0;
    this.auraScale = 0.86;
    this.godAuraActive = false;

    // 顶部封口溢出光效状态（随摇包脉冲爆亮并缓慢呼吸消散）
    this.leakColorA = [1, 0.84, 0.34];
    this.leakColorB = [0.36, 0.9, 1.0];
    this.leakPrism = 0;
    this.leakRankNorm = 0.4;
    this.leakIntensity = 0;
    this.leakTargetIntensity = 0;
    this.leakImpulse = 0;

    this._packMat = m4Identity();
    this._backMat = m4Identity();
    this._flapBaseMat = m4Identity();
    this._segChainMat = m4Identity();
    this._segWorldMat = m4Identity();
    this._segBackMat = m4Identity();
    this._tmpMat = m4Identity();
    this._probePt = [0, 0, 0];
  }

  applyTheme(theme, isGodPack, emblemImg, packBrand = null) {
    this.isGodPack = isGodPack;
    if (this.frontTex && this.frontTex !== Texture.WHITE) this.frontTex.destroy(true);
    if (this.backTex && this.backTex !== Texture.WHITE) this.backTex.destroy(true);

    this.frontTex = bakePackFrontTexture(theme, isGodPack, emblemImg, packBrand);
    this.backTex = bakePackBackTexture(theme, isGodPack, packBrand);

    this.frontShader.resources.uTexture = this.frontTex.source;
    this.backShader.resources.uTexture = this.backTex.source;
    for (const seg of this.stripSegments) {
      seg.frontShader.resources.uTexture = this.frontTex.source;
      seg.frontShader.resources.foilUniforms.uniforms.uIsGodPack = isGodPack ? 1 : 0;
    }
    this.frontShader.resources.foilUniforms.uniforms.uIsGodPack = isGodPack ? 1 : 0;
    this.backShader.resources.foilUniforms.uniforms.uIsGodPack = isGodPack ? 1 : 0;

    // 刷新 18 片侧边厚度颜色
    const baseRgb = hexToRgbNorm(isGodPack ? '#261e3d' : theme.color);
    for (const g of this.gussets) {
      const c = g.shader.resources.solidUniforms.uniforms.uColorVec;
      if (g.sideSign > 0) {
        const darkMix = 0.1 + g.depthRatio * 0.4;
        c[0] = baseRgb[0] * (1 - darkMix);
        c[1] = baseRgb[1] * (1 - darkMix);
        c[2] = baseRgb[2] * (1 - darkMix);
      } else {
        const lightMix = 0.45 * (1 - g.depthRatio);
        c[0] = baseRgb[0] * (1 - lightMix) + lightMix;
        c[1] = baseRgb[1] * (1 - lightMix) + lightMix;
        c[2] = baseRgb[2] * (1 - lightMix) + lightMix;
      }
      c[3] = 1;
      g.currentTop = g.defaultTop;
    }
  }

  resetTearVisuals() {
    this.visible = true;
    this.backContainer.visible = true;
    this.frontContainer.visible = true;
    this.bodyLipMesh.visible = false;
    this.bodyLipShadowMesh.visible = false;
    this.flapContainer.visible = false;
    for (const seg of this.stripSegments) {
      seg.locked = false;
      seg.container.visible = false;
    }
    for (const g of this.gussets) {
      g.currentTop = g.defaultTop;
    }
    this.rebuildUntornBodyGeometry();
    this.rebuildGussetGeometry();
  }

  resize(vw, vh, packW, packH) {
    this.vw = vw;
    this.vh = vh;
    this.packW = packW;
    this.packH = packH;

    const allShaders = [
      this.frontShader,
      this.backShader,
      this.bodyLipShader,
      this.bodyLipShadowShader,
      this.topLeakShader,
      ...this.gussets.map((g) => g.shader),
      ...this.stripSegments.flatMap((s) => [s.frontShader, s.liningShader, s.lipShader]),
    ];
    for (const sh of allShaders) {
      const pu = sh.resources.poseUniforms.uniforms;
      pu.uViewport[0] = vw;
      pu.uViewport[1] = vh;
    }

    // 地面阴影、环境光晕与顶部溢出光柱 3D 几何尺寸
    this._setQuadSize(this.shadowGeom, packW * 1.18, packW * 0.34);
    this._setQuadSize(this.auraGeom, packW * 2.25, packH * 1.72);
    this._rebuildTopLeakGeometry();

    this.rebuildUntornBodyGeometry();
    this.rebuildGussetGeometry();
  }

  _rebuildTopLeakGeometry() {
    const w = this.packW;
    const h = this.packH;
    const halfW = w * 0.98;
    const yTop = -h * 0.5 - h * 0.68;
    const yBot = -h * 0.5 + h * 0.13;
    const p = this.topLeakGeom.positions;
    p[0] = -halfW; p[1] = yTop;
    p[2] = halfW;  p[3] = yTop;
    p[4] = halfW;  p[5] = yBot;
    p[6] = -halfW; p[7] = yBot;
    this.topLeakGeom.getBuffer('aPosition').update();
  }

  _setQuadSize(geom, w, h) {
    const p = geom.positions;
    const hw = w * 0.5, hh = h * 0.5;
    p[0] = -hw; p[1] = -hh;
    p[2] = hw;  p[3] = -hh;
    p[4] = hw;  p[5] = hh;
    p[6] = -hw; p[7] = hh;
    geom.getBuffer('aPosition').update();
  }

  rebuildUntornBodyGeometry() {
    const w = this.packW, h = this.packH;
    const fPos = this.frontGeom.positions;
    const fUv = this.frontGeom.uvs;
    const bPos = this.backGeom.positions;
    const bUv = this.backGeom.uvs;

    for (let i = 0; i <= TEAR_SEGMENTS; i++) {
      const u = i / TEAR_SEGMENTS;
      const lx = (u - 0.5) * w;
      const vi = i * 4;
      fPos[vi] = lx; fPos[vi + 1] = -h * 0.5;
      fPos[vi + 2] = lx; fPos[vi + 3] = h * 0.5;
      fUv[vi] = u; fUv[vi + 1] = 0;
      fUv[vi + 2] = u; fUv[vi + 3] = 1;

      // 背面旋转 180° 后 X 镜像，保证背面撕口与正面严格重合
      const bu = 1 - u;
      const blx = (bu - 0.5) * w;
      bPos[vi] = blx; bPos[vi + 1] = -h * 0.5;
      bPos[vi + 2] = blx; bPos[vi + 3] = h * 0.5;
      bUv[vi] = bu; bUv[vi + 1] = 0;
      bUv[vi + 2] = bu; bUv[vi + 3] = 1;
    }
    this.frontGeom.getBuffer('aPosition').update();
    this.frontGeom.getBuffer('aUV').update();
    this.backGeom.getBuffer('aPosition').update();
    this.backGeom.getBuffer('aUV').update();
  }

  rebuildGussetGeometry() {
    const w = this.packW, h = this.packH;
    const baseW = 4;
    for (const g of this.gussets) {
      const bulgeW = 5 * Math.cos(g.rad);
      const topY = (g.currentTop / 100 - 0.5) * h;
      const botY = ((100 - g.defaultTop) / 100 - 0.5) * h;
      const innerX = g.sideSign * (w * 0.476 - baseW);
      const pos = g.geom.positions;
      const uv = g.geom.uvs;
      for (let i = 0; i <= 12; i++) {
        const t = i / 12;
        const y = topY + (botY - topY) * t;
        const bulge = baseW + bulgeW * Math.pow(Math.sin(Math.PI * t), 0.8);
        const outerX = innerX + g.sideSign * bulge;
        const vi = i * 4;
        pos[vi] = innerX; pos[vi + 1] = y;
        pos[vi + 2] = outerX; pos[vi + 3] = y;
        uv[vi] = 0; uv[vi + 1] = t;
        uv[vi + 2] = 1; uv[vi + 3] = t;
      }
      g.geom.getBuffer('aPosition').update();
      g.geom.getBuffer('aUV').update();
    }
  }

  updateTearGeometry(p, dir, tearVertices) {
    const w = this.packW, h = this.packH;
    const tipX = dir > 0 ? p * 100 : 100 - p * 100;
    const fPos = this.frontGeom.positions;
    const fUv = this.frontGeom.uvs;
    const bPos = this.backGeom.positions;
    const bUv = this.backGeom.uvs;
    const lipPos = this.bodyLipGeom.positions;
    const lipUv = this.bodyLipGeom.uvs;
    const shPos = this.bodyLipShadowGeom.positions;
    const shUv = this.bodyLipShadowGeom.uvs;

    let anyTorn = p > 0.002;
    for (let i = 0; i <= TEAR_SEGMENTS; i++) {
      const v = tearVertices[i];
      const vxPct = v[0];
      const torn = dir > 0 ? vxPct <= tipX : vxPct >= tipX;
      const u = clamp(vxPct / 100, 0, 1);
      const topPct = torn ? v[1] : 0;
      const topV = topPct / 100;
      const lx = (u - 0.5) * w;
      const lyTop = (topV - 0.5) * h;

      const vi = i * 4;
      fPos[vi] = lx; fPos[vi + 1] = lyTop;
      fPos[vi + 2] = lx; fPos[vi + 3] = h * 0.5;
      fUv[vi] = u; fUv[vi + 1] = topV;
      fUv[vi + 2] = u; fUv[vi + 3] = 1;

      // 背面对应镜像 X
      const blx = (0.5 - u) * w;
      bPos[vi] = blx; bPos[vi + 1] = lyTop;
      bPos[vi + 2] = blx; bPos[vi + 3] = h * 0.5;
      bUv[vi] = 1 - u; bUv[vi + 1] = topV;
      bUv[vi + 2] = 1 - u; bUv[vi + 3] = 1;

      // 袋口银色金属断茬（仅在已撕开段展开厚度，未撕开段压成 0 高度）
      const lipH = torn ? (v[4] / 100) * h : 0;
      const lipX = torn ? lx : (tipX / 100 - 0.5) * w;
      const lipTopY = torn ? lyTop : (tearYAt(tearVertices, tipX) / 100 - 0.5) * h;
      lipPos[vi] = lipX; lipPos[vi + 1] = lipTopY;
      lipPos[vi + 2] = lipX; lipPos[vi + 3] = lipTopY + lipH;
      lipUv[vi] = u; lipUv[vi + 1] = 0;
      lipUv[vi + 2] = u; lipUv[vi + 3] = 1;

      shPos[vi] = lipX; shPos[vi + 1] = lipTopY + 1.8;
      shPos[vi + 2] = lipX; shPos[vi + 3] = lipTopY + lipH + 2.6;
      shUv[vi] = u; shUv[vi + 1] = 0;
      shUv[vi + 2] = u; shUv[vi + 3] = 1;
    }

    this.frontGeom.getBuffer('aPosition').update();
    this.frontGeom.getBuffer('aUV').update();
    this.backGeom.getBuffer('aPosition').update();
    this.backGeom.getBuffer('aUV').update();

    this.bodyLipMesh.visible = anyTorn;
    this.bodyLipShadowMesh.visible = anyTorn;
    if (anyTorn) {
      this.bodyLipGeom.getBuffer('aPosition').update();
      this.bodyLipGeom.getBuffer('aUV').update();
      this.bodyLipShadowGeom.getBuffer('aPosition').update();
      this.bodyLipShadowGeom.getBuffer('aUV').update();
    }

    // 侧边 gusset 顶部随撕口下移
    let gussetDirty = false;
    for (const g of this.gussets) {
      const edgeX = g.sideSign > 0 ? 100 : 0;
      if (dir > 0 ? edgeX <= tipX : edgeX >= tipX) {
        const nextTop = Math.max(g.defaultTop, tearYAt(tearVertices, edgeX) + 1.4);
        if (Math.abs(nextTop - g.currentTop) > 0.05) {
          g.currentTop = nextTop;
          gussetDirty = true;
        }
      }
    }
    if (gussetDirty) this.rebuildGussetGeometry();

    // 更新 12 段卷曲封条局部几何
    this.flapContainer.visible = anyTorn;
    const sliceW = 100 / this.stripSlices;
    const seamOverlap = 0.25;

    this.stripSegments.forEach((seg, idx) => {
      const lo = dir > 0 ? idx * sliceW : Math.max(idx * sliceW, tipX);
      const hi = dir > 0 ? Math.min((idx + 1) * sliceW, tipX) : (idx + 1) * sliceW;
      if (hi <= lo + 0.01) {
        seg.container.visible = false;
        return;
      }
      seg.container.visible = true;
      if (!seg.locked) {
        const leftEdge = dir < 0 && lo === tipX ? lo : Math.max(0, lo - seamOverlap);
        const rightEdge = dir > 0 && hi === tipX ? hi : Math.min(100, hi + seamOverlap);
        this._fillStripSegmentGeom(seg, leftEdge, rightEdge, tearVertices);
        seg.locked = dir > 0 ? hi < tipX || tipX >= 100 : lo > tipX || tipX <= 0;
      }
    });
  }

  _fillStripSegmentGeom(seg, leftPct, rightPct, tearVertices) {
    const w = this.packW, h = this.packH;
    const cols = this.colsPerSlice;
    const fPos = seg.frontGeom.positions;
    const fUv = seg.frontGeom.uvs;
    const lPos = seg.liningGeom.positions;
    const lUv = seg.liningGeom.uvs;
    const lipPos = seg.lipGeom.positions;
    const lipUv = seg.lipGeom.uvs;

    for (let i = 0; i <= cols; i++) {
      const pctX = leftPct + ((rightPct - leftPct) * i) / cols;
      const pctY = tearYAt(tearVertices, pctX);
      const lipW = tearLipAt(tearVertices, pctX);
      const u = pctX / 100;
      const vBot = pctY / 100;
      const lx = (u - 0.5) * w;
      const lyBot = (vBot - 0.5) * h;

      const vi = i * 4;
      // 正面（y: 0 -> tearY）
      fPos[vi] = lx; fPos[vi + 1] = -h * 0.5;
      fPos[vi + 2] = lx; fPos[vi + 3] = lyBot;
      fUv[vi] = u; fUv[vi + 1] = 0;
      fUv[vi + 2] = u; fUv[vi + 3] = vBot;

      // 背面亮银内衬（因 _segBackMat 绕 Y 转 180°，局部 X 需镜像）
      const blx = (0.5 - u) * w;
      lPos[vi] = blx; lPos[vi + 1] = -h * 0.5;
      lPos[vi + 2] = blx; lPos[vi + 3] = lyBot;
      lUv[vi] = 1 - u; lUv[vi + 1] = 0;
      lUv[vi + 2] = 1 - u; lUv[vi + 3] = vBot;

      // 撕条底部金属断茬
      const lipH = (lipW / 100) * h;
      lipPos[vi] = lx; lipPos[vi + 1] = lyBot - lipH;
      lipPos[vi + 2] = lx; lipPos[vi + 3] = lyBot;
      lipUv[vi] = u; lipUv[vi + 1] = 0;
      lipUv[vi + 2] = u; lipUv[vi + 3] = 1;
    }

    seg.frontGeom.getBuffer('aPosition').update();
    seg.frontGeom.getBuffer('aUV').update();
    seg.liningGeom.getBuffer('aPosition').update();
    seg.liningGeom.getBuffer('aUV').update();
    seg.lipGeom.getBuffer('aPosition').update();
    seg.lipGeom.getBuffer('aUV').update();
  }

  setPeekAura(_colorStr, _active) {
    // 摇包验包已改为从撕口两端逸出的 1x1 荧光微粒（不再使用夸张的顶部光柱与大光环）
    this.auraTargetOpacity = 0;
    this.leakTargetIntensity = 0;
    this.leakImpulse = 0;
    this.leakIntensity = 0;
    if (this.topLeakMesh) this.topLeakMesh.visible = false;
  }

  setGodAura(active) {
    this.godAuraActive = active;
  }

  updateFrame({
    dt,
    clockSec,
    stageState,
    packPose,
    squeeze,
    packFall,
    tearState,
    tearVertices,
    curlTightness,
    stripFlight,
    dragSession,
    prefersReducedMotion,
    dayMix,
    stageShakeX,
    stageShakeY,
    baseX = 0,
    baseY = 0,
    baseZ = 0,
  }) {
    const vw = this.vw, vh = this.vh;
    const fallY = packFall ? packFall.y : 0;

    // 1. 更新地面阴影（等价 #groundShadow，多包排布时基于各自槽位中心 baseX 计算衰减）
    const shadowAlphaBase =
      stageState === 'enter' || stageState === 'idle' || stageState === 'multi-staged'
        ? clamp(1 - Math.abs(packPose.x.x - baseX) / 300, 0, 1)
        : packFall
          ? clamp(1 - packFall.y / 160, 0, 1)
          : 0;
    const shadowScale = clamp(1 - (packPose.y.x - baseY) / 300, 0.5, 1.4);
    this.shadowMesh.position.set(
      vw * 0.5 + packPose.x.x + stageShakeX,
      vh * 0.5 + baseY + this.packH * 0.5 + 24 + stageShakeY
    );
    this.shadowMesh.scale.set(shadowScale, shadowScale);
    const shCol = this.shadowShader.resources.glowUniforms.uniforms.uGlowColor;
    shCol[0] = dayMix * 0.08;
    shCol[1] = dayMix * 0.10;
    shCol[2] = dayMix * 0.09;
    shCol[3] = shadowAlphaBase * (dayMix > 0.5 ? 0.34 : 0.82);

    // 2. 更新验包/欧皇光晕（等价 #packAura）
    let targetA = this.auraTargetOpacity;
    let rgb = this.auraColorRgb;
    let breatheScale = 1.05;
    if (this.godAuraActive && targetA < 0.05) {
      targetA = 0.72 + (prefersReducedMotion ? 0 : Math.sin(clockSec * 2.85) * 0.18);
      rgb = [1.0, 0.78, 0.25];
      breatheScale = 1.0 + (prefersReducedMotion ? 0 : Math.sin(clockSec * 2.85) * 0.08);
    }
    this.auraOpacity += (targetA - this.auraOpacity) * Math.min(1, dt * 7);
    this.auraScale += ((targetA > 0.05 ? breatheScale : 0.86) - this.auraScale) * Math.min(1, dt * 6);
    this.auraMesh.visible = this.auraOpacity > 0.005;
    if (this.auraMesh.visible) {
      this.auraMesh.position.set(vw * 0.5 + packPose.x.x + stageShakeX, vh * 0.42 + packPose.y.x + stageShakeY);
      this.auraMesh.scale.set(this.auraScale, this.auraScale);
      const ac = this.auraShader.resources.glowUniforms.uniforms.uGlowColor;
      ac[0] = rgb[0]; ac[1] = rgb[1]; ac[2] = rgb[2]; ac[3] = this.auraOpacity * 0.78;
    }

    // 顶部大光柱已禁用（改为撕口两端 1x1 荧光像素微粒溢出，避免视觉夸张遮挡）
    this.topLeakMesh.visible = false;

    // 3. 卡包可见性判定
    if (!this.visible || fallY > vh + this.packH * 0.4) {
      this.visible = false;
      this.backContainer.visible = false;
      this.frontContainer.visible = false;
      return;
    }

    // 4. 构造卡包 3D 模型矩阵（与 CSS translate3d -> rotateX -> rotateY -> rotateZ -> scale3d 完全一致）
    const M = m4Identity(this._packMat);
    m4Translate(M, packPose.x.x + stageShakeX, packPose.y.x + fallY + stageShakeY, baseZ);
    m4RotateX(M, packPose.rx.x);
    m4RotateY(M, packPose.ry.x);
    m4RotateZ(M, packPose.rz.x);
    m4Scale(M, 1 + 0.03 * squeeze, 1 - 0.06 * squeeze, 1);

    // 正背面朝向裁剪（精确等价 backface-visibility: hidden）
    const frontFacing = isFaceFrontFacing(M, vw, vh, PACK_DEPTH * 0.5);
    this.frontMesh.visible = frontFacing;
    this.bodyLipMesh.visible = frontFacing && tearState.p.x > 0.002;
    this.bodyLipShadowMesh.visible = this.bodyLipMesh.visible;

    const B = m4Copy(this._backMat, M);
    m4RotateY(B, 180);
    this.backMesh.visible = !frontFacing;

    // 更新袋身正背面 Uniforms
    const glintX = clamp(-packPose.ry.x * 0.12, -1.5, 3);
    const glintOp = clamp(0.8 - packPose.ry.x * 0.012, 0.45, 1);
    const shinePos = clamp(0.5 + packPose.ry.x * 0.012, 0.2, 0.8);
    const shineOp = clamp(0.85 + packPose.rx.x * 0.015, 0.5, 1);

    this._writePose(this.frontShader, M, PACK_DEPTH * 0.5);
    this._writeFoil(this.frontShader, glintX, glintOp, shinePos, shineOp, 0, clockSec);
    this._writePose(this.backShader, B, PACK_DEPTH * 0.5);
    this._writeFoil(this.backShader, -glintX, glintOp, 1 - shinePos, shineOp, 0, clockSec);

    if (this.bodyLipMesh.visible) {
      this._writePose(this.bodyLipMesh.shader, M, PACK_DEPTH * 0.5 + 0.6);
      this._writePose(this.bodyLipShadowMesh.shader, M, PACK_DEPTH * 0.5 + 0.3);
    }

    // 顶部光柱已停用，保留干净卡包外观
    this.topLeakMesh.visible = false;

    // 5. 更新 18 片侧边厚度切片（按深度排序）
    for (const g of this.gussets) {
      this._writePose(g.shader, M, g.zLocal);
    }

    // 6. 更新 12 段级联 3D 卷曲铝箔撕条
    const p = clamp(tearState.p.x, 0, 1);
    if (this.flapContainer.visible && (p > 0.002 || stripFlight)) {
      const d = tearState.dir;
      const tipX = d > 0 ? p * 100 : 100 - p * 100;
      const tipY = tearYAt(tearVertices, tipX);
      const pivotX = (tipX / 100 - 0.5) * this.packW;
      const pivotY = (tipY / 100 - 0.5) * this.packH;

      const F = m4Copy(this._flapBaseMat, M);
      m4Translate(F, pivotX, pivotY, PACK_DEPTH * 0.5 + 0.5);
      if (stripFlight) {
        m4Translate(F, stripFlight.x, stripFlight.y, 0);
        m4RotateZ(F, stripFlight.rz * d);
        m4RotateX(F, stripFlight.rx);
      } else {
        const breeze = dragSession || prefersReducedMotion ? 0 : Math.sin(clockSec * 5.3) + Math.sin(clockSec * 8.7) * 0.5;
        m4RotateZ(F, (tearState.zAngle.x + breeze) * d);
        m4RotateX(F, tearState.xAngle.x + breeze * 1.5);
      }
      m4Translate(F, -pivotX, -pivotY, 0);

      const sliceW = 100 / this.stripSlices;
      const activeSlice = clamp(Math.floor((d > 0 ? tipX - 1e-6 : tipX) / sliceW), 0, this.stripSlices - 1);
      const curlBase = (2.6 + 2.6 * p) * curlTightness;
      const flutter = Math.min(1, Math.abs(tearState.p.v) * 0.4) * 1.6;

      const chain = m4Identity(this._segChainMat);
      let totalAngle = 0;
      const visibleSegs = [];

      for (let n = 0, k = activeSlice; k >= 0 && k < this.stripSlices; n++, k -= d) {
        const seg = this.stripSegments[k];
        if (!seg.container.visible) continue;
        const hingePct = n ? (d > 0 ? k + 1 : k) * sliceW : tipX;
        const hingePx = (hingePct / 100 - 0.5) * this.packW;
        const degY = d * (curlBase * (0.4 + 0.3 * n) + Math.sin(clockSec * 16 + n * 0.9) * flutter);
        const degZ = (d * 0.9 * n) / 4;
        totalAngle += degY;

        // 累积级联卷曲矩阵：translateX(hinge) rotateY(degY) rotateZ(degZ) translateX(-hinge)
        m4Translate(chain, hingePx, 0, 0);
        m4RotateY(chain, degY);
        m4RotateZ(chain, degZ);
        m4Translate(chain, -hingePx, 0, 0);

        m4Mul(this._segWorldMat, F, chain);
        m4Copy(this._segBackMat, this._segWorldMat);
        m4RotateY(this._segBackMat, 180);

        const segFrontFacing = isFaceFrontFacing(this._segWorldMat, vw, vh, 0.45);
        seg.frontMesh.visible = segFrontFacing;
        seg.lipMesh.visible = segFrontFacing;
        seg.liningMesh.visible = !segFrontFacing;

        const frontShade = Math.min(0.5, Math.abs(totalAngle) / 200);
        const backShade = Math.max(0, 0.34 - Math.abs(totalAngle) / 420);

        this._writePose(seg.frontShader, this._segWorldMat, 0.45);
        this._writeFoil(seg.frontShader, glintX, glintOp, shinePos, shineOp, frontShade, clockSec);
        this._writePose(seg.lipShader, this._segWorldMat, 0.65);
        seg.lipShader.resources.liningUniforms.uniforms.uCurlShade = frontShade * 0.5;

        this._writePose(seg.liningShader, this._segBackMat, 0.45);
        seg.liningShader.resources.liningUniforms.uniforms.uCurlShade = backShade;

        // 计算切片中心深度以便画家算法从后往前排序
        const midX = (((k + 0.5) * sliceW) / 100 - 0.5) * this.packW;
        m4TransformPoint(this._segWorldMat, midX, -this.packH * 0.42, 0, this._probePt);
        seg.avgZ = this._probePt[2];
        visibleSegs.push(seg);
      }

      // 按 Z 由远到近排序卷曲封条切片
      visibleSegs.sort((a, b) => a.avgZ - b.avgZ);
      for (let i = 0; i < visibleSegs.length; i++) {
        this.flapContainer.setChildIndex(visibleSegs[i].container, i);
      }
    }
  }

  _writePose(shader, mat4, zLocal) {
    const pu = shader.resources.poseUniforms.uniforms;
    pu.uModelMatrix.set(mat4);
    pu.uZLocal = zLocal;
  }

  _writeFoil(shader, glintX, glintOp, shinePos, shineOp, curlShade, clockSec) {
    const fu = shader.resources.foilUniforms.uniforms;
    fu.uGlintX = glintX;
    fu.uGlintOp = glintOp;
    fu.uShinePos = shinePos;
    fu.uShineOp = shineOp;
    fu.uCurlShade = curlShade;
    fu.uTime = clockSec;
  }

  destroy() {
    if (this._destroyed) return;
    this._destroyed = true;
    const shaders = [
      this.shadowShader,
      this.auraShader,
      this.frontShader,
      this.backShader,
      this.bodyLipShadowShader,
      this.bodyLipShader,
      this.topLeakShader,
      ...this.gussets.map((g) => g.shader),
      ...this.stripSegments.flatMap((s) => [s.frontShader, s.liningShader, s.lipShader]),
    ];
    const geoms = [
      this.shadowGeom,
      this.auraGeom,
      this.frontGeom,
      this.backGeom,
      this.bodyLipShadowGeom,
      this.bodyLipGeom,
      this.topLeakGeom,
      ...this.gussets.map((g) => g.geom),
      ...this.stripSegments.flatMap((s) => [s.frontGeom, s.liningGeom, s.lipGeom]),
    ];
    this.auraContainer.destroy({ children: true });
    this.backContainer.destroy({ children: true });
    this.frontContainer.destroy({ children: true });
    for (const sh of shaders) sh.destroy(false);
    for (const g of geoms) g.destroy(true);
    if (this.frontTex && this.frontTex !== Texture.WHITE) this.frontTex.destroy(true);
    if (this.backTex && this.backTex !== Texture.WHITE) this.backTex.destroy(true);
    this.frontTex = Texture.WHITE;
    this.backTex = Texture.WHITE;
  }
}
