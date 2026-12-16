/**
 * 双面 3D 典藏全息卡牌 PixiJS 渲染器
 * - 同步检查静态纹理与 Tier-6 LIVE 动态媒体缓存；未命中时使用深色金属卡框占位（绝无白屏）
 * - 支持 Tier-6 `LIVE RARE` 动态 GIF / Video 帧级播放直接驱动 WebGL 全息卡牌着色器
 * - 支持多 IP/多卡包独立卡背、实时工艺调参（uHoloScale / uGlitterScale / uGlareScale / uVariant）
 * - destroy() 完整释放 Mesh 几何与 Shader BindGroup（不销毁共享贴图与编译后的 GlProgram）
 */

import { Container, Mesh, MeshGeometry } from 'pixi.js';
import { RARITY_META } from '../cards-config.js';
import {
  clamp,
  isFaceFrontFacing,
  m4Copy,
  m4Identity,
  m4RotateX,
  m4RotateY,
  m4RotateZ,
  m4Scale,
  m4Translate,
} from '../physics.js';
import {
  createBadge3DShader,
  createCardBackShader,
  createCardFrontShader,
  createGlowDiscShader,
  createSolid3DShader,
  hexToRgbNorm,
} from './shaders.js';
import {
  getBadgeTexture,
  getCachedCardFrontTexture,
  getCardBackTexture,
  getCardPlaceholderTexture,
  getOrBakeCardFrontTexture,
  getRarityCrestBadgeTexture,
} from '../textures.js';
import { getCachedLiveMedia, getOrLoadLiveMedia } from './live-media.js';

export const CARD_ASPECT = 9 / 16;

function createCardQuad(w, h) {
  const hw = w * 0.5, hh = h * 0.5;
  return new MeshGeometry({
    positions: new Float32Array([-hw, -hh, hw, -hh, hw, hh, -hw, hh]),
    uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
    indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
  });
}

function createBadgeQuad(x0, y0, w, h) {
  return new MeshGeometry({
    positions: new Float32Array([x0, y0, x0 + w, y0, x0 + w, y0 + h, x0, y0 + h]),
    uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
    indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
  });
}

export class Card3DView {
  constructor(def, { foilVariant = null, packBrand = null, isCoarsePointer = false, cardW = 210, vw = 1280, vh = 720 } = {}) {
    this.def = def;
    this.foilVariant = foilVariant;
    this.packBrand = packBrand;
    this.meta = RARITY_META[def.rarity];
    this.isCoarsePointer = isCoarsePointer;
    this.cardW = cardW;
    this.cardH = cardW / CARD_ASPECT;
    this.vw = vw;
    this.vh = vh;
    this.destroyed = false;
    this.textureReady = false;

    this.liveMedia = getCachedLiveMedia(def);
    this.liveLoading = false;
    this._lastLiveFrameIdx = -1;

    this.container = new Container();

    // 1. 高罕未翻开外辉光
    this.auraGeom = createCardQuad(this.cardW * 1.48, this.cardH * 1.32);
    this.auraShader = createGlowDiscShader(true);
    this.auraShader.resources.glowUniforms.uniforms.uFalloff = 2.0;
    this.auraMesh = new Mesh({ geometry: this.auraGeom, shader: this.auraShader });
    this.auraMesh.cullable = false;
    this.auraMesh.visible = false;
    this.container.addChild(this.auraMesh);

    // 2. 柔和羽化卡片投影
    this.shadowGeom = createCardQuad(this.cardW * 1.32, this.cardH * 1.24);
    this.shadowShader = createSolid3DShader();
    const shU = this.shadowShader.resources.solidUniforms.uniforms;
    shU.uColorVec.set([0, 0, 0, 0.48]);
    shU.uRadius = 0.04;
    shU.uAspect = CARD_ASPECT;
    shU.uSoftness = 0.095;
    this.shadowMesh = new Mesh({ geometry: this.shadowGeom, shader: this.shadowShader });
    this.shadowMesh.cullable = false;
    this.container.addChild(this.shadowMesh);

    // 3. 多层精雕金属卡片厚度边（360° 侧视时展现真实分层卡芯 + 稀有度拉丝金属倒角反光）
    const edgeRgb = hexToRgbNorm(def.edgeColor);
    this._edgeBaseRgb = edgeRgb;
    const edgeLayers = isCoarsePointer
      ? [
          { zVal: -5.2, isCore: false, shade: 0.92 },
          { zVal: -3.5, isCore: true, shade: 0.36 },
          { zVal: -1.8, isCore: true, shade: 0.42 },
          { zVal: -0.3, isCore: false, shade: 1.05 },
        ]
      : [
          { zVal: -5.4, isCore: false, shade: 0.95 },
          { zVal: -4.5, isCore: false, shade: 0.78 },
          { zVal: -3.6, isCore: true, shade: 0.32 },
          { zVal: -2.7, isCore: true, shade: 0.28 },
          { zVal: -1.8, isCore: true, shade: 0.38 },
          { zVal: -0.9, isCore: false, shade: 0.86 },
          { zVal: -0.2, isCore: false, shade: 1.08 },
        ];
    this.edges = edgeLayers.map(({ zVal, isCore, shade }) => {
      const geom = createCardQuad(this.cardW, this.cardH);
      const shader = createSolid3DShader();
      const su = shader.resources.solidUniforms.uniforms;
      su.uColorVec.set([edgeRgb[0] * shade, edgeRgb[1] * shade, edgeRgb[2] * shade, 1]);
      su.uRadius = 0.052 * CARD_ASPECT;
      su.uAspect = CARD_ASPECT;
      su.uSoftness = 0;
      const mesh = new Mesh({ geometry: geom, shader });
      mesh.cullable = false;
      this.container.addChild(mesh);
      return { zVal, isCore, shade, geom, shader, mesh };
    });

    // 4. 卡背网格（按当前卡包系列独立刻字）
    this.backGeom = createCardQuad(this.cardW, this.cardH);
    this.backShader = createCardBackShader(getCardBackTexture(packBrand));
    const auraRgb = hexToRgbNorm(this.meta.auraHex);
    const bu = this.backShader.resources.backUniforms.uniforms;
    bu.uAuraColor.set(auraRgb);
    bu.uIsSecret = def.rarity === 'secret' ? 1 : 0;
    bu.uIsLive = def.rarity === 'live' ? 1 : 0;
    this.backMesh = new Mesh({ geometry: this.backGeom, shader: this.backShader });
    this.backMesh.cullable = false;
    this.container.addChild(this.backMesh);

    // 5. 全息卡面网格（优先命中动态首帧或静态缓存；未命中则使用深色金属占位，绝不白屏）
    const cachedTex = getCachedCardFrontTexture(def.id);
    const liveInitial = this.liveMedia ? this.liveMedia.getFrame(0)?.texture : null;
    const initialTex = liveInitial || cachedTex || getCardPlaceholderTexture(def);
    this.textureReady = Boolean(liveInitial || cachedTex);

    this.frontGeom = createCardQuad(this.cardW, this.cardH);
    this.frontShader = createCardFrontShader(initialTex);
    const hu = this.frontShader.resources.holoUniforms.uniforms;
    hu.uRarityRank = this.meta.rank;
    hu.uVariant = foilVariant ? foilVariant.code : 0;
    hu.uIsFullArt = def.fullArt ? 1 : 0;
    hu.uIsLightPlaque = (def.rarity === 'common' || def.rarity === 'ultra') ? 1 : 0;
    this.frontMesh = new Mesh({ geometry: this.frontGeom, shader: this.frontShader, texture: initialTex });
    this.frontMesh.cullable = false;
    this.frontMesh.visible = false;
    this.container.addChild(this.frontMesh);

    // 6. 3D 同步角标（NEW、✧ LIVE 脉冲标、异画戳记）
    this.newBadgeVisible = false;
    this.newGeom = createBadgeQuad(0, 0, 1, 1);
    this.newShader = createBadge3DShader(getBadgeTexture('new', 'NEW'));
    this.newMesh = new Mesh({ geometry: this.newGeom, shader: this.newShader });
    this.newMesh.cullable = false;
    this.newMesh.visible = false;
    this.container.addChild(this.newMesh);

    this.liveMesh = null;
    this.liveGeom = null;
    this.liveShader = null;
    if (def.isLive) {
      const liveTex = getBadgeTexture('live', '✧ LIVE');
      this.liveGeom = createBadgeQuad(0, 0, 1, 1);
      this.liveShader = createBadge3DShader(liveTex);
      this.liveMesh = new Mesh({ geometry: this.liveGeom, shader: this.liveShader, texture: liveTex });
      this.liveMesh.cullable = false;
      this.liveMesh.visible = false;
      this.container.addChild(this.liveMesh);
    }

    this.crestMesh = null;
    this.crestGeom = null;
    this.crestShader = null;
    if (def.isLive) {
      const crestTex = getRarityCrestBadgeTexture('live', def.rarityLabel || 'LIVE');
      this.crestGeom = createBadgeQuad(0, 0, 1, 1);
      this.crestShader = createBadge3DShader(crestTex);
      this.crestMesh = new Mesh({ geometry: this.crestGeom, shader: this.crestShader, texture: crestTex });
      this.crestMesh.cullable = false;
      this.crestMesh.visible = false;
      this.container.addChild(this.crestMesh);
    }

    this.stampMesh = null;
    this.stampGeom = null;
    this.stampShader = null;
    if (foilVariant) {
      this._ensureStampMesh(foilVariant);
    }

    this._cardMat = m4Identity();
    this._backMat = m4Identity();
    this._shadowMat = m4Identity();

    this.resize(vw, vh, cardW);

    if (!this.textureReady) {
      this.ensureTextureLoaded();
    } else if (def.liveMedia && !this.liveMedia) {
      this._ensureLiveMediaLoaded();
    }
  }

  _ensureStampMesh(foilVariant) {
    if (!foilVariant) {
      if (this.stampMesh) this.stampMesh.visible = false;
      return;
    }
    const tex = getBadgeTexture('foil', foilVariant.label);
    if (!this.stampMesh) {
      this.stampGeom = createBadgeQuad(0, 0, 1, 1);
      this.stampShader = createBadge3DShader(tex);
      this.stampMesh = new Mesh({ geometry: this.stampGeom, shader: this.stampShader, texture: tex });
      this.stampMesh.cullable = false;
      this.stampMesh.visible = false;
      this.container.addChild(this.stampMesh);
      this._layoutBadges();
    } else {
      this.stampShader.resources.uTexture = tex.source;
      this.stampMesh.texture = tex;
    }
  }

  setFoilVariant(foilVariant) {
    this.foilVariant = foilVariant || null;
    this.frontShader.resources.holoUniforms.uniforms.uVariant = foilVariant ? foilVariant.code : 0;
    this._ensureStampMesh(this.foilVariant);
  }

  setMaterialTuning({ holo = 1, glitter = 1, glare = 1 } = {}) {
    const hu = this.frontShader.resources.holoUniforms.uniforms;
    hu.uHoloScale = holo;
    hu.uGlitterScale = glitter;
    hu.uGlareScale = glare;
  }

  _ensureLiveMediaLoaded() {
    if (!this.def.liveMedia || this.liveMedia || this.liveLoading || this.destroyed) return;
    this.liveLoading = true;
    getOrLoadLiveMedia(this.def)
      .then((ctrl) => {
        this.liveLoading = false;
        if (this.destroyed || !ctrl) return;
        this.liveMedia = ctrl;
        this._lastLiveFrameIdx = -1;
        this.textureReady = true;
      })
      .catch((err) => {
        this.liveLoading = false;
        console.warn(`[Card3DView] Live media load failed for ${this.def.id}:`, err);
      });
  }

  ensureTextureLoaded() {
    if (this.destroyed) return;
    if (this.def.liveMedia && !this.liveMedia) {
      this._ensureLiveMediaLoaded();
    }
    if (this.textureReady) return;
    getOrBakeCardFrontTexture(this.def)
      .then((tex) => {
        if (this.destroyed) return;
        this.textureReady = true;
        // 如果动态图已经在播放，不覆盖动态帧
        if (!this.liveMedia) {
          this.frontShader.resources.uTexture = tex.source;
          this.frontMesh.texture = tex;
        }
      })
      .catch((err) => {
        console.warn(`[Card3DView] Texture load retry failed for ${this.def.id}:`, err);
      });
  }

  setShowNew(flag) {
    if (flag) {
      this.setStatusBadge('new', 'NEW');
    } else {
      this.newBadgeVisible = false;
    }
  }

  /** 设置左上角 3D 状态印记（NEW / 心愿达成 / +N 星尘） */
  setStatusBadge(type, text) {
    if (!type || !text) {
      this.newBadgeVisible = false;
      return;
    }
    const tex = getBadgeTexture(type, text);
    this.newShader.resources.uTexture = tex.source;
    this.newMesh.texture = tex;
    this.newBadgeVisible = true;
    this._statusBadgeWide = type !== 'new';
    this._layoutBadges();
  }

  _layoutBadges() {
    const hw = this.cardW * 0.5;
    const hh = this.cardH * 0.5;
    const bw = this.cardW * (this._statusBadgeWide ? 0.42 : 0.36);
    const bh = bw * (72 / 256);
    const padX = this.cardW * 0.078;
    const padY = this.cardH * 0.054;
    this._updateRectOffset(this.newGeom, -hw + padX, -hh + padY, bw, bh);

    let rightStackY = -hh + padY;
    if (this.liveGeom) {
      const lw = this.cardW * 0.40;
      const lh = lw * (72 / 256);
      this._updateRectOffset(this.liveGeom, hw - padX - lw, rightStackY, lw, lh);
      const pu = this.liveShader.resources.poseUniforms.uniforms;
      pu.uViewport[0] = this.vw;
      pu.uViewport[1] = this.vh;
      rightStackY += lh + this.cardH * 0.014;
    }

    if (this.crestGeom) {
      const cw = this.cardW * 0.44;
      const ch = cw * (68 / 220);
      this._updateRectOffset(this.crestGeom, hw - padX - cw, hh - padY - ch, cw, ch);
      const pu = this.crestShader.resources.poseUniforms.uniforms;
      pu.uViewport[0] = this.vw;
      pu.uViewport[1] = this.vh;
    }

    if (this.stampGeom) {
      const sw = this.cardW * 0.43;
      const sh = sw * (72 / 256);
      this._updateRectOffset(this.stampGeom, hw - padX - sw, rightStackY, sw, sh);
      const pu = this.stampShader.resources.poseUniforms.uniforms;
      pu.uViewport[0] = this.vw;
      pu.uViewport[1] = this.vh;
    }
  }

  resize(vw, vh, cardW) {
    this.vw = vw;
    this.vh = vh;
    this.cardW = cardW;
    this.cardH = cardW / CARD_ASPECT;

    const hw = this.cardW * 0.5;
    const hh = this.cardH * 0.5;
    this._updateRect(this.auraGeom, hw * 1.48, hh * 1.32);
    this._updateRect(this.shadowGeom, hw * 1.32, hh * 1.24);
    for (const e of this.edges) this._updateRect(e.geom, hw, hh);
    this._updateRect(this.backGeom, hw, hh);
    this._updateRect(this.frontGeom, hw, hh);
    this._layoutBadges();

    const shaders = [
      this.auraShader,
      this.shadowShader,
      ...this.edges.map((e) => e.shader),
      this.backShader,
      this.frontShader,
      this.newShader,
      ...(this.liveShader ? [this.liveShader] : []),
      ...(this.crestShader ? [this.crestShader] : []),
      ...(this.stampShader ? [this.stampShader] : []),
    ];
    for (const sh of shaders) {
      const pu = sh.resources.poseUniforms.uniforms;
      pu.uViewport[0] = vw;
      pu.uViewport[1] = vh;
    }
  }

  _updateRect(geom, hw, hh) {
    const p = geom.positions;
    p[0] = -hw; p[1] = -hh;
    p[2] = hw;  p[3] = -hh;
    p[4] = hw;  p[5] = hh;
    p[6] = -hw; p[7] = hh;
    geom.getBuffer('aPosition').update();
  }

  _updateRectOffset(geom, x0, y0, w, h) {
    const p = geom.positions;
    p[0] = x0;     p[1] = y0;
    p[2] = x0 + w; p[3] = y0;
    p[4] = x0 + w; p[5] = y0 + h;
    p[6] = x0;     p[7] = y0 + h;
    geom.getBuffer('aPosition').update();
  }

  updateTransform({
    x,
    y,
    z,
    rx,
    ry,
    rz,
    scale,
    flipDeg,
    settled,
    revealed,
    hovered,
    clockSec,
    stageShakeX = 0,
    stageShakeY = 0,
  }) {
    const totalRy = ry + flipDeg;

    const M = m4Identity(this._cardMat);
    m4Translate(M, x + stageShakeX, y + stageShakeY, z);
    m4RotateZ(M, rz);
    m4RotateX(M, rx);
    m4RotateY(M, totalRy);
    m4Scale(M, scale, scale, 1);

    const B = m4Copy(this._backMat, M);
    m4RotateY(B, 180);

    const frontFacing = isFaceFrontFacing(M, this.vw, this.vh, 0.6);

    const S = m4Identity(this._shadowMat);
    m4Translate(S, x + stageShakeX, y + 18 * scale + stageShakeY, z - 8);
    m4RotateZ(S, rz);
    m4RotateX(S, rx);
    m4RotateY(S, totalRy);
    m4Scale(S, scale, scale, 1);
    this._writePose(this.shadowShader, S, -5.5);

    const radY = (totalRy * Math.PI) / 180;
    const sideProfile = Math.abs(Math.sin(radY));
    const sideGlint = Math.pow(sideProfile, 1.8) * (0.55 + 0.45 * Math.sin(clockSec * 2.8 + radY * 2.0));
    const baseRgb = this._edgeBaseRgb || [0.85, 0.78, 0.62];
    for (let i = 0; i < this.edges.length; i++) {
      const e = this.edges[i];
      this._writePose(e.shader, M, e.zVal);
      const su = e.shader.resources.solidUniforms.uniforms;
      if (e.isCore) {
        const coreBoost = 1 + sideGlint * 0.45;
        su.uColorVec[0] = Math.min(1, baseRgb[0] * e.shade * coreBoost);
        su.uColorVec[1] = Math.min(1, baseRgb[1] * e.shade * coreBoost);
        su.uColorVec[2] = Math.min(1, baseRgb[2] * e.shade * coreBoost);
      } else {
        // 侧视时金属倒角边呈现流动高光（LIVE/SECRET 带极光幻彩侧边）
        let r = baseRgb[0] * e.shade;
        let g = baseRgb[1] * e.shade;
        let b = baseRgb[2] * e.shade;
        if (this.def.rarity === 'live') {
          const w = 0.5 + 0.5 * Math.sin(clockSec * 3.0 + i * 0.7);
          r = 0.08 * (1 - w) + 0.98 * w;
          g = 0.96 * (1 - w) + 0.45 * w;
          b = 0.85 * (1 - w) + 0.92 * w;
        } else if (this.def.rarity === 'secret') {
          const w = 0.5 + 0.5 * Math.cos(clockSec * 2.6 + i * 0.6);
          r = 1.0 * (1 - w) + 0.42 * w;
          g = 0.78 * (1 - w) + 0.88 * w;
          b = 0.38 * (1 - w) + 1.0 * w;
        }
        const spec = sideGlint * 0.68;
        su.uColorVec[0] = Math.min(1, r + spec);
        su.uColorVec[1] = Math.min(1, g + spec);
        su.uColorVec[2] = Math.min(1, b + spec);
      }
    }

    const showPreRevealAura = settled && !revealed && this.meta.rank >= 2 && !frontFacing;
    const showPostRevealAura = settled && revealed && this.meta.rank >= 3 && frontFacing;
    const showAura = showPreRevealAura || showPostRevealAura;
    this.auraMesh.visible = showAura;
    if (showAura) {
      this._writePose(this.auraShader, M, showPostRevealAura ? -7.2 : -6.5);
      const gc = this.auraShader.resources.glowUniforms.uniforms.uGlowColor;
      const postMul = showPostRevealAura ? (this.meta.rank >= 6 ? 1.12 : this.meta.rank >= 5 ? 1.02 : this.meta.rank >= 4 ? 0.88 : 0.46) : 1.0;
      if (this.def.rarity === 'live') {
        const w1 = 0.5 + 0.5 * Math.sin(clockSec * 3.8);
        const w2 = 0.5 + 0.5 * Math.cos(clockSec * 2.6 + 1.2);
        gc[0] = 0.04 * (1 - w1) + 0.98 * w1 * (1 - w2 * 0.3) + 1.0 * w2 * 0.25;
        gc[1] = 0.96 * (1 - w1) + 0.42 * w1 + 0.32 * w2;
        gc[2] = 0.84 * (1 - w1) + 0.88 * w1;
        gc[3] = Math.min(0.96, (0.74 + (hovered ? 0.22 : 0)) * postMul);
      } else if (this.def.rarity === 'secret') {
        const w = 0.5 + 0.5 * Math.sin(clockSec * 4.188);
        gc[0] = 1.0 * (1 - w) + 0.36 * w;
        gc[1] = 0.36 * (1 - w) + 0.90 * w;
        gc[2] = 0.84 * (1 - w) + 1.0 * w;
        gc[3] = Math.min(0.92, (0.64 + (hovered ? 0.24 : 0)) * postMul);
      } else {
        const rgb = hexToRgbNorm(this.meta.auraHex);
        const pulse = 0.82 + 0.18 * Math.sin(clockSec * 2.9);
        gc[0] = rgb[0];
        gc[1] = rgb[1];
        gc[2] = rgb[2];
        gc[3] = Math.min(0.88, (0.44 + (this.meta.rank >= 4 ? 0.22 : 0) + (hovered ? 0.2 : 0)) * pulse * postMul);
      }
    }

    this.backMesh.visible = !frontFacing;
    if (!frontFacing) {
      this._writePose(this.backShader, B, 5.2);
      const bu = this.backShader.resources.backUniforms.uniforms;
      bu.uAuraActive = settled && !revealed && this.meta.rank >= 2 ? 1 : 0;
      bu.uHovered = hovered ? 1 : 0;
      bu.uTime = clockSec;
    }

    this.frontMesh.visible = frontFacing;
    this.newMesh.visible = frontFacing && this.newBadgeVisible;
    if (this.liveMesh) this.liveMesh.visible = frontFacing;
    if (this.crestMesh) this.crestMesh.visible = frontFacing;
    if (this.stampMesh) this.stampMesh.visible = frontFacing && Boolean(this.foilVariant);

    if (frontFacing) {
      if (!this.textureReady || (this.def.liveMedia && !this.liveMedia)) {
        this.ensureTextureLoaded();
      }

      // 驱动 Tier-6 LIVE RARE 动态 GIF / Video 帧更新（仅在帧号变化时切换 GPU 纹理引用）
      if (this.liveMedia) {
        const frame = this.liveMedia.getFrame(clockSec);
        if (frame && (frame.index !== this._lastLiveFrameIdx || frame.updated)) {
          this._lastLiveFrameIdx = frame.index;
          this.frontShader.resources.uTexture = frame.texture.source;
          this.frontMesh.texture = frame.texture;
        }
      }

      this._writePose(this.frontShader, M, 0.6);
      // 兼容 360° 连续旋转的视角采样（sin 映射平滑无跳变，侧视斜角下 Color Flop 与 3D 浮雕高光达到峰值）
      const nx = clamp(Math.sin(radY) * 1.35, -1, 1);
      const ny = clamp(Math.sin((rx * Math.PI) / 180) * 1.45, -1, 1);
      const hu = this.frontShader.resources.holoUniforms.uniforms;
      hu.uPx = 50 + nx * 50;
      hu.uPy = 50 - ny * 50;
      hu.uHyp = Math.min(1, Math.hypot(nx, ny));
      hu.uTime = clockSec;

      // 3D 悬浮浮雕角标（抬升至 zLocal=2.6~3.1，在 360° 侧视旋转时呈现真实悬浮立体深度）
      if (this.newMesh.visible) this._writePose(this.newShader, M, 2.75);
      if (this.liveMesh && this.liveMesh.visible) {
        this._writePose(this.liveShader, M, 2.95);
        this.liveShader.resources.badgeUniforms.uniforms.uAlpha = 0.88 + 0.12 * Math.sin(clockSec * 5.0);
      }
      if (this.crestMesh && this.crestMesh.visible) {
        this._writePose(this.crestShader, M, 2.85);
      }
      if (this.stampMesh && this.stampMesh.visible) this._writePose(this.stampShader, M, 2.85);
    }

    return frontFacing;
  }

  _writePose(shader, mat4, zLocal) {
    const pu = shader.resources.poseUniforms.uniforms;
    pu.uModelMatrix.set(mat4);
    pu.uZLocal = zLocal;
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    const shaders = [
      this.auraShader,
      this.shadowShader,
      ...this.edges.map((e) => e.shader),
      this.backShader,
      this.frontShader,
      this.newShader,
      ...(this.liveShader ? [this.liveShader] : []),
      ...(this.crestShader ? [this.crestShader] : []),
      ...(this.stampShader ? [this.stampShader] : []),
    ];
    const geoms = [
      this.auraGeom,
      this.shadowGeom,
      ...this.edges.map((e) => e.geom),
      this.backGeom,
      this.frontGeom,
      this.newGeom,
      ...(this.liveGeom ? [this.liveGeom] : []),
      ...(this.crestGeom ? [this.crestGeom] : []),
      ...(this.stampGeom ? [this.stampGeom] : []),
    ];
    this.container.destroy({ children: true });
    for (const sh of shaders) sh.destroy(false);
    for (const g of geoms) g.destroy(true);
  }
}
