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
  createCardBorderFxShader,
  createCardFrontShader,
  createCardMistAuraShader,
  createSolid3DShader,
  hexToRgbNorm,
} from './shaders.js';
import {
  getBadgeTexture,
  getCachedCardFrontTexture,
  getCardBackTexture,
  getCardPlaceholderTexture,
  getCraftIconBadgeTexture,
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
  constructor(def, { foilVariant = null, packBrand = null, isCoarsePointer = false, cardW = 210, vw = 1280, vh = 720, showBorderMist = true } = {}) {
    this.def = def;
    this.foilVariant = foilVariant;
    this.packBrand = packBrand;
    this.meta = RARITY_META[def.rarity];
    this.isCoarsePointer = isCoarsePointer;
    this.showBorderMist = showBorderMist;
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

    // 1. 翻牌前悬念：紧致窄幅无丝线圆点粒子光晕（仅在未翻开背面悬念态可见，翻牌后彻底消失）
    this._mistSeed = Math.random() * 100;
    this._borderRevealAlpha = 0;
    this._lastClockSec = 0;
    this.auraGeom = createCardQuad(this.cardW * 1.20, this.cardH * 1.12);
    this.auraShader = createCardMistAuraShader(this._mistSeed);
    this.auraShader.resources.mistUniforms.uniforms.uRarityRank = this.meta.rank;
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

    // 5.5 翻牌后专属多阶精雕流光边框层（替代翻牌前粒子，紧贴卡面外缘且绝不遮挡原画与悬浮角标）
    this.borderFxGeom = createCardQuad(this.cardW * 1.20, this.cardH * 1.12);
    this.borderFxShader = createCardBorderFxShader(this._mistSeed);
    this.borderFxMesh = new Mesh({ geometry: this.borderFxGeom, shader: this.borderFxShader });
    this.borderFxMesh.blendMode = 'add';
    this.borderFxMesh.cullable = false;
    this.borderFxMesh.visible = false;
    this.container.addChild(this.borderFxMesh);

    // 6. 3D 悬浮角标体系（仅开包状态标 + 纯图标稀有度宝石章 + 纯图标异画工艺章，彻底无分类/等级/工艺文字遮挡）
    this.newBadgeVisible = false;
    this.newGeom = createBadgeQuad(0, 0, 1, 1);
    this.newShader = createBadge3DShader(getBadgeTexture('new', 'NEW'));
    this.newMesh = new Mesh({ geometry: this.newGeom, shader: this.newShader });
    this.newMesh.cullable = false;
    this.newMesh.visible = false;
    this.container.addChild(this.newMesh);

    // 全幅精装卡（SECRET / LIVE）：左下角悬浮 3D 纯图标稀有度宝石徽章（彻底避开画中角色名与顶部原画角标）
    this.crestMesh = null;
    this.crestGeom = null;
    this.crestShader = null;
    if (def.fullArt) {
      const crestTex = getRarityCrestBadgeTexture(def.rarity);
      this.crestGeom = createBadgeQuad(0, 0, 1, 1);
      this.crestShader = createBadge3DShader(crestTex);
      this.crestMesh = new Mesh({ geometry: this.crestGeom, shader: this.crestShader, texture: crestTex });
      this.crestMesh.cullable = false;
      this.crestMesh.visible = false;
      this.container.addChild(this.crestMesh);
    }

    // 异画闪膜工艺纯图标徽章（逆闪 / 棱镜，全幅卡落位右下角对称处，有框卡落位铭牌右下专属徽槽）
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
    const tex = getCraftIconBadgeTexture(foilVariant.key);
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

    // 1. 仅拆包翻面时短暂提示的状态标（NEW / 心愿达成 / +N 星尘）：顶部居中，完美避开左右上角画作徽标
    const bw = this.cardW * (this._statusBadgeWide ? 0.42 : 0.34);
    const bh = bw * (72 / 256);
    this._updateRectOffset(this.newGeom, -bw * 0.5, -hh + this.cardH * 0.026, bw, bh);

    // 2. 全幅精装卡（SECRET / LIVE）：左下角纯图标 6 阶稀有度宝石章，避开底部居中角色名
    if (this.crestGeom) {
      const sz = this.cardW * 0.148;
      const padX = this.cardW * 0.052;
      const padY = this.cardH * 0.036;
      this._updateRectOffset(this.crestGeom, -hw + padX, hh - padY - sz, sz, sz);
      const pu = this.crestShader.resources.poseUniforms.uniforms;
      pu.uViewport[0] = this.vw;
      pu.uViewport[1] = this.vh;
    }

    // 3. 异画工艺纯图标徽章（逆闪 / 棱镜）
    if (this.stampGeom) {
      if (this.def.fullArt) {
        // 全幅卡：右下角与稀有度徽章左右对称，完全不挡顶部角标、发丝与底部居中角色名
        const sz = this.cardW * 0.148;
        const padX = this.cardW * 0.052;
        const padY = this.cardH * 0.036;
        this._updateRectOffset(this.stampGeom, hw - padX - sz, hh - padY - sz, sz, sz);
      } else {
        // 有框卡：精准落位在下方铭牌右下角专属徽槽（NO.编号对侧），100% 不触碰画窗原画
        const sz = this.cardW * 0.118;
        const rightEdge = hw - this.cardW * 0.094;
        const bottomCenterY = hh - this.cardH * 0.074;
        this._updateRectOffset(this.stampGeom, rightEdge - sz, bottomCenterY - sz * 0.5, sz, sz);
      }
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
    this._updateRect(this.auraGeom, hw * 1.20, hh * 1.12);
    this._updateRect(this.borderFxGeom, hw * 1.20, hh * 1.12);
    this._updateRect(this.shadowGeom, hw * 1.32, hh * 1.24);
    for (const e of this.edges) this._updateRect(e.geom, hw, hh);
    this._updateRect(this.backGeom, hw, hh);
    this._updateRect(this.frontGeom, hw, hh);
    this._layoutBadges();

    const shaders = [
      this.auraShader,
      this.borderFxShader,
      this.shadowShader,
      ...this.edges.map((e) => e.shader),
      this.backShader,
      this.frontShader,
      this.newShader,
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

    const frameDt = this._lastClockSec > 0 ? clamp(clockSec - this._lastClockSec, 0.001, 0.06) : 1 / 60;
    this._lastClockSec = clockSec;

    const hasFoil = Boolean(this.foilVariant);
    // 阶段 1（翻牌前）：仅在未翻开背面悬念期显示窄幅无丝线圆点粒子；翻牌后立刻消失
    const showPreRevealDots = this.showBorderMist && settled && !revealed && this.meta.rank >= 2 && !frontFacing;
    this.auraMesh.visible = showPreRevealDots;
    if (showPreRevealDots) {
      this._writePose(this.auraShader, M, -6.2);
      const mu = this.auraShader.resources.mistUniforms.uniforms;
      mu.uTime = clockSec;
      mu.uRarityRank = this.meta.rank;

      const cA = mu.uColorA;
      const cB = mu.uColorB;
      const cC = mu.uColorC;
      const hoverBoost = hovered ? 0.18 : 0;

      if (this.def.rarity === 'live') {
        cA[0] = 0.04; cA[1] = 0.95; cA[2] = 0.84; cA[3] = Math.min(0.95, 0.78 + hoverBoost);
        cB[0] = 1.00; cB[1] = 0.42; cB[2] = 0.86; cB[3] = 1.25;
        cC[0] = 0.94; cC[1] = 1.00; cC[2] = 0.98; cC[3] = 1.0;
      } else if (this.def.rarity === 'secret') {
        cA[0] = 0.92; cA[1] = 0.44; cA[2] = 0.98; cA[3] = Math.min(0.92, 0.74 + hoverBoost);
        cB[0] = 0.28; cB[1] = 0.84; cB[2] = 1.00; cB[3] = 1.18;
        cC[0] = 1.00; cC[1] = 0.94; cC[2] = 0.80; cC[3] = 1.0;
      } else if (this.def.rarity === 'ultra') {
        cA[0] = 1.00; cA[1] = 0.82; cA[2] = 0.34; cA[3] = Math.min(0.88, 0.68 + hoverBoost);
        cB[0] = 0.74; cB[1] = 0.56; cB[2] = 1.00; cB[3] = 1.10;
        cC[0] = 1.00; cC[1] = 0.98; cC[2] = 0.86; cC[3] = 1.0;
      } else if (this.def.rarity === 'holo') {
        cA[0] = 0.38; cA[1] = 0.88; cA[2] = 1.00; cA[3] = Math.min(0.80, 0.58 + hoverBoost);
        cB[0] = 0.62; cB[1] = 0.52; cB[2] = 1.00; cB[3] = 0.96;
        cC[0] = 0.92; cC[1] = 0.99; cC[2] = 1.00; cC[3] = 1.0;
      } else {
        cA[0] = 0.56; cA[1] = 0.62; cA[2] = 1.00; cA[3] = Math.min(0.68, 0.46 + hoverBoost * 0.7);
        cB[0] = 0.76; cB[1] = 0.72; cB[2] = 1.00; cB[3] = 0.82;
        cC[0] = 0.95; cC[1] = 0.96; cC[2] = 1.00; cC[3] = 1.0;
      }
    }

    // 阶段 2（翻牌后）：粒子消失，平滑切换为多阶精雕流光边框特效（展台 showBorderMist=false 时不显示）
    const wantBorderFx = this.showBorderMist && settled && revealed && frontFacing && (this.meta.rank >= 2 || hasFoil);
    if (wantBorderFx) {
      this._borderRevealAlpha = Math.min(1, this._borderRevealAlpha + frameDt * 3.2);
    } else {
      this._borderRevealAlpha = Math.max(0, this._borderRevealAlpha - frameDt * 5.0);
    }
    this.borderFxMesh.visible = this._borderRevealAlpha > 0.005 && frontFacing;
    if (this.borderFxMesh.visible) {
      this._writePose(this.borderFxShader, M, 0.88);
      const bu = this.borderFxShader.resources.borderUniforms.uniforms;
      bu.uTime = clockSec;
      bu.uRevealAlpha = this._borderRevealAlpha;
      bu.uHoverBoost = hovered ? 1 : 0;
      bu.uCraftBoost = hasFoil ? (this.foilVariant.key === 'prism' ? 1.0 : 0.65) : 0;

      // 按 5 阶高罕稀有度与异画工艺分配差异化边框特效（1=淡出柔光双轨 / 2=多色渐变流光 / 3=鎏金紫晶粒子 / 4=星云流光 / 5=极光星云复合）
      let styleId = 1;
      if (this.def.rarity === 'live') styleId = 5;
      else if (this.def.rarity === 'secret') styleId = 4;
      else if (this.def.rarity === 'ultra') styleId = 3;
      else if (this.def.rarity === 'holo') styleId = 2;
      else if (hasFoil && this.foilVariant.key === 'prism') styleId = 2;
      else styleId = 1;
      bu.uBorderStyle = styleId;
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

      // 3D 悬浮浮雕纯图标角标（抬升至 zLocal=2.7~2.9，在侧视旋转时呈现真实悬浮立体深度）
      if (this.newMesh.visible) this._writePose(this.newShader, M, 2.75);
      if (this.crestMesh && this.crestMesh.visible) {
        this._writePose(this.crestShader, M, 2.9);
        if (this.def.rarity === 'live') {
          this.crestShader.resources.badgeUniforms.uniforms.uAlpha = 0.90 + 0.10 * Math.sin(clockSec * 4.2);
        }
      }
      if (this.stampMesh && this.stampMesh.visible) this._writePose(this.stampShader, M, 2.9);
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
      this.borderFxShader,
      this.shadowShader,
      ...this.edges.map((e) => e.shader),
      this.backShader,
      this.frontShader,
      this.newShader,
      ...(this.crestShader ? [this.crestShader] : []),
      ...(this.stampShader ? [this.stampShader] : []),
    ];
    const geoms = [
      this.auraGeom,
      this.borderFxGeom,
      this.shadowGeom,
      ...this.edges.map((e) => e.geom),
      this.backGeom,
      this.frontGeom,
      this.newGeom,
      ...(this.crestGeom ? [this.crestGeom] : []),
      ...(this.stampGeom ? [this.stampGeom] : []),
    ];
    this.container.destroy({ children: true });
    for (const sh of shaders) sh.destroy(false);
    for (const g of geoms) g.destroy(true);
  }
}
