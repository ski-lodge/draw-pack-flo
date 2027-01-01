/**
 * 双面 3D 典藏全息卡牌 PixiJS 渲染器
 * - 同步检查静态纹理与 Tier-6 LIVE 动态媒体缓存；未命中时使用深色金属卡框占位（绝无白屏）
 * - 支持 Tier-6 `LIVE RARE` 动态 GIF / Video 帧级播放直接驱动 WebGL 全息卡牌着色器
 * - 支持多 IP/多卡包独立卡背、实时工艺调参（uHoloScale / uGlitterScale / uGlareScale / uVariant）
 * - destroy() 完整释放 Mesh 几何与 Shader BindGroup（不销毁共享贴图与编译后的 GlProgram）
 */

import { Container, Mesh, MeshGeometry } from 'pixi.js';
import { RARITY_META } from '../cards-config.js';
import { isWearShaderActive } from '../config/game-config.js';
import {
  clamp,
  isFaceFrontFacing,
  m4Copy,
  m4Identity,
  m4RotateX,
  m4RotateY,
  m4RotateZ,
  m4Scale,
  m4TransformPoint,
  m4Translate,
  stageToScreen,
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
  getCardFloatingTextTexture,
  getCardPlaceholderTexture,
  getCraftIconBadgeTexture,
  getOrBakeCardFrameOverlayTexture,
  getOrBakeCardFrontTexture,
  getRarityCrestBadgeTexture,
} from '../textures.js';
import { cardHasBakedNameplate, resolveCardFrameSpec } from './card-frame-composer.js';
import { getCachedLiveMedia, getOrLoadLiveMedia } from './live-media.js';
import { deriveCopySubMetrics } from '../game/card-grading.js';
import { sampleEscalationCurve, sampleReleaseTail } from '../game/reveal-choreography.js';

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

function getRarityGlowRgb(rarity) {
  if (rarity === 'live') return [0.06, 0.98, 0.86];
  if (rarity === 'secret') return [1.0, 0.46, 0.9];
  if (rarity === 'ultra') return [1.0, 0.84, 0.34];
  if (rarity === 'holo') return [0.72, 0.46, 1.0];
  if (rarity === 'rare') return [0.28, 0.86, 1.0];
  return [0.95, 0.93, 0.88];
}

function lerp3(a, b, t, out) {
  out[0] = a[0] + (b[0] - a[0]) * t;
  out[1] = a[1] + (b[1] - a[1]) * t;
  out[2] = a[2] + (b[2] - a[2]) * t;
}

export class Card3DView {
  constructor(
    def,
    {
      foilVariant = null,
      copy = null,
      packBrand = null,
      isCoarsePointer = false,
      cardW = 210,
      vw = 1280,
      vh = 720,
      showBorderMist = true,
      showFloatingText = true,
      animateReveal = true,
      deferTextureLoad = false,
      skipTextureFetch = false,
      onBadgeIgnite = null,
      onGlintSweep = null,
    } = {}
  ) {
    this.def = def;
    this.foilVariant = foilVariant;
    this.cardCopy = copy;
    this.packBrand = packBrand;
    this.meta = RARITY_META[def.rarity];
    this.isCoarsePointer = isCoarsePointer;
    this.showBorderMist = showBorderMist;
    this.showFloatingText = showFloatingText;
    this.animateReveal = animateReveal;
    this.deferTextureLoad = Boolean(deferTextureLoad || skipTextureFetch);
    this.skipTextureFetch = Boolean(skipTextureFetch);
    this.onBadgeIgnite = onBadgeIgnite;
    this.onGlintSweep = onGlintSweep;
    this.cardW = cardW;
    this.cardH = cardW / CARD_ASPECT;
    this.vw = vw;
    this.vh = vh;
    this.destroyed = false;
    this.textureReady = false;

    this._frontShownAt = null;
    this._badgeIgnited = !animateReveal;
    this._glintSwept = !animateReveal;
    this._glowRgb = getRarityGlowRgb(def.rarity);
    this._crestCenterX = 0;
    this._crestCenterY = 0;
    this._stampCenterX = 0;
    this._stampCenterY = 0;
    this._ptScratch = [0, 0, 0];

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

    // 6. 独立 3D 悬浮文字与角标体系（翻面 1 秒内 0 遮挡 → 纯文字悬浮显现 → 叮！左上角等级徽章点亮显现）
    this.newBadgeVisible = false;
    this._statusBadgeType = null;
    this.newGeom = createBadgeQuad(0, 0, 1, 1);
    this.newShader = createBadge3DShader(getBadgeTexture('new', 'NEW'));
    this.newMesh = new Mesh({ geometry: this.newGeom, shader: this.newShader });
    this.newMesh.cullable = false;
    this.newMesh.visible = false;
    this.container.addChild(this.newMesh);

    // LIVE 动卡专用透明精雕边框叠层（动态画面播放于底层，透明精雕金属框与立体铭牌浮于上层）
    this.liveFrameMesh = null;
    this.liveFrameGeom = null;
    this.liveFrameShader = null;
    this._liveFrameReady = false;
    if (def.liveMedia && resolveCardFrameSpec(def).enabled) {
      getOrBakeCardFrameOverlayTexture(def)
        .then((overlayTex) => {
          if (this.destroyed || !overlayTex) return;
          this.liveFrameGeom = createCardQuad(this.cardW, this.cardH);
          this.liveFrameShader = createBadge3DShader(overlayTex);
          this.liveFrameShader.resources.badgeUniforms.uniforms.uGlowColor.set(this._glowRgb);
          const pu = this.liveFrameShader.resources.poseUniforms.uniforms;
          pu.uViewport[0] = this.vw;
          pu.uViewport[1] = this.vh;
          this.liveFrameMesh = new Mesh({
            geometry: this.liveFrameGeom,
            shader: this.liveFrameShader,
            texture: overlayTex,
          });
          this.liveFrameMesh.cullable = false;
          this.liveFrameMesh.visible = false;
          const insertIdx = Math.min(this.container.children.length, this.container.getChildIndex(this.frontMesh) + 1);
          this.container.addChildAt(this.liveFrameMesh, insertIdx);
          this._liveFrameReady = true;
        })
        .catch(() => {});
    }

    // 非预装框且无精雕铭牌卡才使用旧版纯文字 3D 悬浮层（已烘焙精雕金属铭牌的卡绝不出现双份重复文字）
    this.textMesh = null;
    this.textGeom = null;
    this.textShader = null;
    if (!def.fullArt && this.showFloatingText && !cardHasBakedNameplate(def)) {
      const textTex = getCardFloatingTextTexture(def);
      this.textGeom = createBadgeQuad(0, 0, 1, 1);
      this.textShader = createBadge3DShader(textTex);
      this.textShader.resources.badgeUniforms.uniforms.uGlowColor.set(this._glowRgb);
      this.textMesh = new Mesh({ geometry: this.textGeom, shader: this.textShader, texture: textTex });
      this.textMesh.cullable = false;
      this.textMesh.visible = false;
      this.container.addChild(this.textMesh);
    }

    // 全 6 阶统一左上角 3D 悬浮纯图标稀有度宝石徽章（翻面文字显现后伴随「叮」声点亮登场）
    const crestTex = getRarityCrestBadgeTexture(def.rarity);
    this.crestGeom = createBadgeQuad(0, 0, 1, 1);
    this.crestShader = createBadge3DShader(crestTex);
    this.crestShader.resources.badgeUniforms.uniforms.uGlowColor.set(this._glowRgb);
    this.crestMesh = new Mesh({ geometry: this.crestGeom, shader: this.crestShader, texture: crestTex });
    this.crestMesh.cullable = false;
    this.crestMesh.visible = false;
    this.container.addChild(this.crestMesh);

    // 异画闪膜工艺纯图标徽章（逆闪 / 棱镜，全阶级统一落位右下角与稀有度徽章左右对称）
    this.stampMesh = null;
    this.stampGeom = null;
    this.stampShader = null;
    if (foilVariant) {
      this._ensureStampMesh(foilVariant);
    }

    this._cardMat = m4Identity();
    this._backMat = m4Identity();
    this._shadowMat = m4Identity();
    this._textMat = m4Identity();
    this._crestMat = m4Identity();
    this._stampMat = m4Identity();
    this._newMat = m4Identity();

    this.resize(vw, vh, cardW);
    this.setCardCopy(copy);

    if (!this.deferTextureLoad) {
      if (!this.textureReady) {
        this.ensureTextureLoaded();
      } else if (def.liveMedia && !this.liveMedia) {
        this._ensureLiveMediaLoaded();
      }
    }
  }

  setCardCopy(copy) {
    this.cardCopy = copy || null;
    const wearOn = isWearShaderActive();
    const sub = deriveCopySubMetrics(copy || { w: 450, s: 2048 });
    const hu = this.frontShader.resources.holoUniforms.uniforms;
    hu.uWear = wearOn ? sub.wearNorm : -1;
    hu.uWearSeed = wearOn ? sub.shaderSeed : 0;

    const baseRgb = this._edgeBaseRgb || [0.5, 0.5, 0.5];
    const isBlackGold = wearOn && sub.wearBps <= 10;
    const isGold = wearOn && sub.wearBps > 10 && sub.wearBps <= 100;
    const isRelic = wearOn && sub.wearBps >= 9800;
    const isWorn = wearOn && sub.wearBps > 2800 && sub.wearBps < 9800;
    for (const edge of this.edges) {
      const su = edge.shader.resources.solidUniforms.uniforms;
      if (isBlackGold) {
        if (edge.isCore) {
          su.uColorVec.set([0.11 * edge.shade, 0.09 * edge.shade, 0.07 * edge.shade, 1]);
        } else {
          su.uColorVec.set([0.98 * edge.shade, 0.80 * edge.shade, 0.30 * edge.shade, 1]);
        }
      } else if (isGold && !edge.isCore) {
        const gMix = 0.56;
        su.uColorVec.set([
          (baseRgb[0] * (1 - gMix) + 1.0 * gMix) * edge.shade,
          (baseRgb[1] * (1 - gMix) + 0.86 * gMix) * edge.shade,
          (baseRgb[2] * (1 - gMix) + 0.42 * gMix) * edge.shade,
          1,
        ]);
      } else if (isRelic) {
        if (edge.isCore) {
          su.uColorVec.set([0.62 * edge.shade, 0.28 * edge.shade, 0.16 * edge.shade, 1]);
        } else {
          su.uColorVec.set([0.36 * edge.shade, 0.24 * edge.shade, 0.16 * edge.shade, 1]);
        }
      } else if (isWorn) {
        const dim = edge.isCore ? 0.9 : 0.74;
        su.uColorVec.set([
          baseRgb[0] * edge.shade * dim,
          baseRgb[1] * edge.shade * dim * 0.95,
          baseRgb[2] * edge.shade * dim * 0.89,
          1,
        ]);
      } else {
        su.uColorVec.set([
          baseRgb[0] * edge.shade,
          baseRgb[1] * edge.shade,
          baseRgb[2] * edge.shade,
          1,
        ]);
      }
    }
  }

  _ensureStampMesh(foilVariant) {
    if (!foilVariant) {
      if (this.stampMesh) this.stampMesh.visible = false;
      return;
    }
    const tex = getCraftIconBadgeTexture(foilVariant.key);
    const stampGlow = foilVariant.key === 'prism' ? [0.14, 0.98, 0.88] : [0.82, 0.72, 1.0];
    if (!this.stampMesh) {
      this.stampGeom = createBadgeQuad(0, 0, 1, 1);
      this.stampShader = createBadge3DShader(tex);
      this.stampShader.resources.badgeUniforms.uniforms.uGlowColor.set(stampGlow);
      this.stampMesh = new Mesh({ geometry: this.stampGeom, shader: this.stampShader, texture: tex });
      this.stampMesh.cullable = false;
      this.stampMesh.visible = false;
      this.container.addChild(this.stampMesh);
      this._layoutBadges();
    } else {
      this.stampShader.resources.uTexture = tex.source;
      this.stampShader.resources.badgeUniforms.uniforms.uGlowColor.set(stampGlow);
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
    if (this.destroyed || this.skipTextureFetch) return;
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

  /** 设置顶部居中 3D 状态印记（NEW / 心愿达成 / +N 星尘向上渐隐浮升） */
  setStatusBadge(type, text) {
    if (!type || !text) {
      this.newBadgeVisible = false;
      this._statusBadgeType = null;
      return;
    }
    const tex = getBadgeTexture(type, text);
    this.newShader.resources.uTexture = tex.source;
    this.newMesh.texture = tex;
    this.newBadgeVisible = true;
    this._statusBadgeType = type;
    this._statusBadgeWide = type !== 'new';
    this._layoutBadges();
  }

  _layoutBadges() {
    const hw = this.cardW * 0.5;
    const hh = this.cardH * 0.5;

    // 1. 顶部居中状态标（NEW / 心愿达成 / +N 星尘向上渐隐），与左上角等级徽章留出充足间距
    const bw = this.cardW * (this._statusBadgeWide ? 0.42 : 0.34);
    const bh = bw * (72 / 256);
    this._updateRectOffset(this.newGeom, -bw * 0.5, -hh + this.cardH * 0.032, bw, bh);

    // 2. 纯透明底 3D 悬浮卡名与中文卡名区（精准 3:1 比例匹配 720×240 贴图，居中落位底部）
    if (this.textGeom) {
      const th = this.cardH * 0.1875;
      this._updateRectOffset(this.textGeom, -hw, hh - this.cardH * 0.198, this.cardW, th);
      const pu = this.textShader.resources.poseUniforms.uniforms;
      pu.uViewport[0] = this.vw;
      pu.uViewport[1] = this.vh;
    }

    // 3. 全 6 阶统一左上角 3D 悬浮纯图标稀有度宝石徽章（含 21px 透明边缘供点亮圣光环自然绽放）
    const badgeSz = this.cardW * 0.172;
    const badgePadX = this.cardW * 0.034;
    const topPadY = this.cardH * 0.024;
    const bottomPadY = this.cardH * 0.038;

    if (this.crestGeom) {
      const x0 = -hw + badgePadX;
      const y0 = -hh + topPadY;
      this._crestCenterX = x0 + badgeSz * 0.5;
      this._crestCenterY = y0 + badgeSz * 0.5;
      this._updateRectOffset(this.crestGeom, x0, y0, badgeSz, badgeSz);
      const pu = this.crestShader.resources.poseUniforms.uniforms;
      pu.uViewport[0] = this.vw;
      pu.uViewport[1] = this.vh;
    }

    // 4. 全 6 阶统一右下角异画工艺纯图标徽章（逆闪 / 棱镜）
    if (this.stampGeom) {
      const x0 = hw - badgePadX - badgeSz;
      const y0 = hh - bottomPadY - badgeSz;
      this._stampCenterX = x0 + badgeSz * 0.5;
      this._stampCenterY = y0 + badgeSz * 0.5;
      this._updateRectOffset(this.stampGeom, x0, y0, badgeSz, badgeSz);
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
    if (this.liveFrameGeom) this._updateRect(this.liveFrameGeom, hw, hh);
    this._layoutBadges();

    const shaders = [
      this.auraShader,
      this.borderFxShader,
      this.shadowShader,
      ...this.edges.map((e) => e.shader),
      this.backShader,
      this.frontShader,
      ...(this.liveFrameShader ? [this.liveFrameShader] : []),
      this.newShader,
      ...(this.textShader ? [this.textShader] : []),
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
    chargeState = null,
    releaseState = null,
    pressProgress = 0,
    compactShadow = false,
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
    const shOffY = compactShadow ? 7 * scale : 18 * scale;
    const shScaleX = compactShadow ? scale * 0.92 : scale;
    const shScaleY = compactShadow ? scale * 0.86 : scale;
    m4Translate(S, x + stageShakeX, y + shOffY + stageShakeY, z - 8);
    m4RotateZ(S, rz);
    m4RotateX(S, rx);
    m4RotateY(S, totalRy);
    m4Scale(S, shScaleX, shScaleY, 1);
    this.shadowShader.resources.solidUniforms.uniforms.uColorVec[3] = compactShadow ? 0.32 : 0.48;
    this._writePose(this.shadowShader, S, -5.5);

    const perspAA = 1400 / Math.max(200, 1400 - z);
    const renderedH = Math.max(120, this.cardH * scale * perspAA);
    const edgeAA = clamp(1.35 / renderedH, 0.0022, 0.011);

    const frameDt = this._lastClockSec > 0 ? clamp(clockSec - this._lastClockSec, 0.001, 0.06) : 1 / 60;
    this._lastClockSec = clockSec;

    const hasFoil = Boolean(this.foilVariant);
    // 阶段 1（零剧透连续丝滑多阶跃迁 + 翻面释放尾光）：
    // 未点击前 100% 隐藏光效；进入蓄力跃迁后按精确关键帧平滑过渡；翻牌瞬间转入 releaseState 余辉贯穿 180°→90°→0°
    const isChargingStage = Boolean(chargeState?.active && !revealed);
    const esc = isChargingStage ? sampleEscalationCurve(chargeState, clockSec) : null;
    const rel = !isChargingStage && releaseState ? sampleReleaseTail(releaseState, clockSec) : null;

    const radY = (totalRy * Math.PI) / 180;
    const sideProfile = Math.abs(Math.sin(radY));
    const sideGlint = Math.pow(sideProfile, 1.8) * (0.55 + 0.45 * Math.sin(clockSec * 2.8 + radY * 2.0));
    const baseRgb = revealed ? this._edgeBaseRgb || [0.85, 0.78, 0.62] : [0.76, 0.72, 0.62];
    const escEdgeRgb = [0, 0, 0];
    if (esc) lerp3(esc.p0.a, esc.p1.a, esc.blend, escEdgeRgb);

    for (let i = 0; i < this.edges.length; i++) {
      const e = this.edges[i];
      this._writePose(e.shader, M, e.zVal);
      const su = e.shader.resources.solidUniforms.uniforms;
      su.uEdgeAA = edgeAA;
      if (e.isCore) {
        const coreBoost = 1 + sideGlint * 0.45;
        su.uColorVec[0] = Math.min(1, baseRgb[0] * e.shade * coreBoost);
        su.uColorVec[1] = Math.min(1, baseRgb[1] * e.shade * coreBoost);
        su.uColorVec[2] = Math.min(1, baseRgb[2] * e.shade * coreBoost);
      } else {
        let r = baseRgb[0] * e.shade;
        let g = baseRgb[1] * e.shade;
        let b = baseRgb[2] * e.shade;
        if (esc) {
          const glowMix = clamp(esc.surge * 0.65, 0, 0.85);
          r = r * (1 - glowMix) + escEdgeRgb[0] * glowMix;
          g = g * (1 - glowMix) + escEdgeRgb[1] * glowMix;
          b = b * (1 - glowMix) + escEdgeRgb[2] * glowMix;
        } else if (revealed && this.def.rarity === 'live') {
          const w = 0.5 + 0.5 * Math.sin(clockSec * 3.0 + i * 0.7);
          r = 0.08 * (1 - w) + 0.98 * w;
          g = 0.96 * (1 - w) + 0.45 * w;
          b = 0.85 * (1 - w) + 0.92 * w;
        } else if (revealed && this.def.rarity === 'secret') {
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

    this.auraMesh.visible = this.showBorderMist && Boolean(esc || rel);
    if (this.auraMesh.visible) {
      this._writePose(this.auraShader, M, -6.2);
      const mu = this.auraShader.resources.mistUniforms.uniforms;
      mu.uTime = clockSec;
      const cA = mu.uColorA;
      const cB = mu.uColorB;
      const cC = mu.uColorC;
      if (esc) {
        mu.uRarityRank = esc.rank;
        lerp3(esc.p0.a, esc.p1.a, esc.blend, cA);
        lerp3(esc.p0.b, esc.p1.b, esc.blend, cB);
        lerp3(esc.p0.c, esc.p1.c, esc.blend, cC);
        cA[3] = clamp(esc.surge * 0.96, 0, 1.0);
        cB[3] = esc.mul;
        cC[3] = 1.0;
      } else if (rel) {
        mu.uRarityRank = rel.pal.rank;
        cA[0] = rel.pal.a[0]; cA[1] = rel.pal.a[1]; cA[2] = rel.pal.a[2];
        cB[0] = rel.pal.b[0]; cB[1] = rel.pal.b[1]; cB[2] = rel.pal.b[2];
        cC[0] = rel.pal.c[0]; cC[1] = rel.pal.c[1]; cC[2] = rel.pal.c[2];
        cA[3] = clamp(rel.fade * 0.92, 0, 1.0);
        cB[3] = rel.pal.mul;
        cC[3] = 1.0;
      }
    }

    // 阶段 2（翻牌后）：无缝承接释放尾光，平滑点亮多阶精雕流光边框特效（展台 showBorderMist=false 时不显示）
    const wantBorderFx = this.showBorderMist && settled && revealed && frontFacing && (this.meta.rank >= 2 || hasFoil);
    if (wantBorderFx) {
      this._borderRevealAlpha = Math.min(1, this._borderRevealAlpha + frameDt * 4.4);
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

      // 按 5 阶高罕稀有度与异画工艺分配差异化边框特效（1=冰蓝双轨 / 2=紫晶全息双丝带 / 3=皇家鎏金浮雕 / 4=星云流光 / 5=极光星云复合）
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
      if (esc) {
        const auraRgb = [0, 0, 0];
        lerp3(esc.p0.aura, esc.p1.aura, esc.blend, auraRgb);
        bu.uAuraColor.set(auraRgb);
        // 连续权重混合（0..1），彻底消除跳色
        bu.uIsSecret = esc.isSecretWeight;
        bu.uIsLive = esc.isLiveWeight;
        bu.uAuraActive = clamp(esc.surge * 1.12, 0, 1.48);
        bu.uBreakFlash = clamp(esc.breakPulse + esc.climaxWindow * 0.45, 0, 1.1);
        bu.uChargeGlow = clamp(Math.max(pressProgress, esc.pressHandover * 0.85), 0, 1.2);
      } else if (rel) {
        // 翻面 180°→90° 期间保持巅峰尾光不断档
        bu.uAuraColor.set(rel.pal.aura);
        bu.uIsSecret = rel.isSecretWeight;
        bu.uIsLive = rel.isLiveWeight;
        bu.uAuraActive = clamp(rel.fade * 1.42, 0, 1.48);
        bu.uBreakFlash = clamp(rel.fade * 0.72, 0, 1.0);
        bu.uChargeGlow = clamp(rel.fade * 0.4, 0, 1.0);
      } else {
        // 未点击前 100% 去除彩色光晕，保留统一未知卡背质感
        bu.uAuraActive = 0;
        bu.uIsSecret = 0;
        bu.uIsLive = 0;
        bu.uBreakFlash = 0;
        bu.uChargeGlow = clamp(pressProgress, 0, 1.2);
      }
      bu.uHovered = hovered ? 1 : 0;
      bu.uTime = clockSec;
      bu.uEdgeAA = edgeAA;
    }

    this.frontMesh.visible = frontFacing;

    if (!frontFacing) {
      this.newMesh.visible = false;
      if (this.liveFrameMesh) this.liveFrameMesh.visible = false;
      if (this.textMesh) this.textMesh.visible = false;
      if (this.crestMesh) this.crestMesh.visible = false;
      if (this.stampMesh) this.stampMesh.visible = false;
    } else {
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
      if (this.liveFrameMesh && this.liveFrameShader) {
        this.liveFrameMesh.visible = true;
        const lfu = this.liveFrameShader.resources.badgeUniforms.uniforms;
        lfu.uAlpha = 1;
        lfu.uFlash = 0;
        lfu.uSweep = -1;
        lfu.uRing = 0;
        this._writePose(this.liveFrameShader, M, 1.45);
      }
      // 兼容 360° 连续旋转的视角采样（sin 映射平滑无跳变，侧视斜角下 Color Flop 与 3D 浮雕高光达到峰值）
      const nx = clamp(Math.sin(radY) * 1.35, -1, 1);
      const ny = clamp(Math.sin((rx * Math.PI) / 180) * 1.45, -1, 1);
      const hu = this.frontShader.resources.holoUniforms.uniforms;
      hu.uPx = 50 + nx * 50;
      hu.uPy = 50 - ny * 50;
      hu.uHyp = Math.min(1, Math.hypot(nx, ny));
      hu.uTime = clockSec;
      hu.uEdgeAA = edgeAA;

      // 三阶段显现编排（整体提前 0.8s，更明快利落）：
      //   Stage 1 (0.00s ~ 0.20s): 100% 纯净无遮挡全幅原画初见展示（无文字、无徽章、无角标）
      //   Stage 2 (0.20s ~ 0.58s): 纯悬浮中英文卡名柔和浮现（无任何背景框/遮罩带）
      //   Stage 3 (0.62s / 0.32s): 伴随清脆「叮」声，左上角等级宝石徽章点亮闪耀弹入，同时触发星尘向上渐隐
      if (this.animateReveal && revealed && this._frontShownAt === null) {
        this._frontShownAt = clockSec;
      }
      const elapsed = this.animateReveal
        ? this._frontShownAt !== null
          ? Math.max(0, clockSec - this._frontShownAt)
          : 0
        : 99;

      const hasFloatingText = Boolean(this.textMesh);
      const TEXT_START = 0.2;
      const TEXT_DUR = 0.38;
      const BADGE_START = hasFloatingText ? 0.62 : 0.32;
      const GLINT_START = BADGE_START + 0.22;
      const GLINT_DUR = 0.54;

      // 阶段 4（高阶卡专属）：等级徽章「叮」点亮 0.22s 后斜着扫过一道干脆镜面高光
      if (this.animateReveal && this.meta.rank >= 3 && elapsed >= GLINT_START && elapsed < GLINT_START + GLINT_DUR) {
        if (!this._glintSwept) {
          this._glintSwept = true;
          this.onGlintSweep?.({ def: this.def });
        }
        const gU = clamp((elapsed - GLINT_START) / GLINT_DUR, 0, 1);
        const gEase = gU < 0.5 ? 2 * gU * gU : 1 - Math.pow(-2 * gU + 2, 2) / 2;
        hu.uPostSweep = -0.35 + gEase * 1.80;
      } else {
        hu.uPostSweep = -1;
      }

      // Stage 2: 纯悬浮卡片文字（卡名 + 卡号，无底框区块）
      if (this.textMesh) {
        if (!this.animateReveal) {
          this.textMesh.visible = true;
          const tu = this.textShader.resources.badgeUniforms.uniforms;
          tu.uAlpha = 1;
          tu.uFlash = 0;
          tu.uSweep = -1;
          tu.uRing = 0;
          this._writePose(this.textShader, M, 2.45);
        } else if (elapsed < TEXT_START) {
          this.textMesh.visible = false;
        } else {
          this.textMesh.visible = true;
          const tRel = elapsed - TEXT_START;
          const u = clamp(tRel / TEXT_DUR, 0, 1);
          const ease = 1 - Math.pow(1 - u, 3);
          const tu = this.textShader.resources.badgeUniforms.uniforms;
          tu.uAlpha = ease;
          tu.uFlash = 0;
          tu.uRing = 0;
          tu.uSweep = tRel < 0.58 ? -0.35 + (tRel / 0.46) * 1.75 : -1;

          const liftY = (1 - ease) * (this.cardH * 0.018);
          m4Copy(this._textMat, M);
          if (liftY > 0.05) m4Translate(this._textMat, 0, liftY, 0);
          this._writePose(this.textShader, this._textMat, 2.45);
        }
      }

      // Stage 3: 等级徽章「叮」点亮显现（弹性弹入 + 环形圣光 + 斜向金属扫光 + 屏幕星芒回调）
      if (this.crestMesh) {
        if (!this.animateReveal) {
          this.crestMesh.visible = true;
          const cu = this.crestShader.resources.badgeUniforms.uniforms;
          cu.uAlpha = this.def.rarity === 'live' ? 0.9 + 0.1 * Math.sin(clockSec * 4.2) : 1;
          cu.uFlash = 0;
          cu.uSweep = -1;
          cu.uRing = 0;
          this._writePose(this.crestShader, M, 2.95);
        } else if (elapsed < BADGE_START) {
          this.crestMesh.visible = false;
        } else {
          this.crestMesh.visible = true;
          if (!this._badgeIgnited) {
            this._badgeIgnited = true;
            m4TransformPoint(M, this._crestCenterX, this._crestCenterY, 3.0, this._ptScratch);
            const [sx, sy] = stageToScreen(this._ptScratch[0], this._ptScratch[1], this._ptScratch[2], this.vw, this.vh);
            this.onBadgeIgnite?.({ sx, sy, def: this.def, foilVariant: this.foilVariant });
          }
          const b = elapsed - BADGE_START;
          const popU = clamp(b / 0.38, 0, 1);
          const s = popU >= 1 ? 1 : 0.28 + 0.72 * (1 + 4.2 * Math.pow(popU - 1, 3) + 3.2 * Math.pow(popU - 1, 2));
          const cu = this.crestShader.resources.badgeUniforms.uniforms;
          const liveBreath = this.def.rarity === 'live' && b > 0.45 ? 0.9 + 0.1 * Math.sin(clockSec * 4.2) : 1;
          cu.uAlpha = clamp(b / 0.09, 0, 1) * liveBreath;
          cu.uFlash = b < 0.45 ? Math.pow(Math.max(0, 1 - b / 0.45), 1.75) : 0;
          cu.uRing = b < 0.48 ? Math.sin(clamp(b / 0.44, 0, 1) * Math.PI) * Math.pow(Math.max(0, 1 - b / 0.48), 0.7) : 0;
          cu.uSweep = b < 0.56 ? -0.35 + (b / 0.48) * 1.75 : -1;

          m4Copy(this._crestMat, M);
          if (Math.abs(s - 1) > 0.001) {
            m4Translate(this._crestMat, this._crestCenterX, this._crestCenterY, 0);
            m4Scale(this._crestMat, s, s, 1);
            m4Translate(this._crestMat, -this._crestCenterX, -this._crestCenterY, 0);
          }
          this._writePose(this.crestShader, this._crestMat, 2.95);
        }
      }

      // 异画闪膜工艺纯图标徽章：随等级徽章之后 70ms 同步点亮
      if (this.stampMesh) {
        const hasFoilStamp = Boolean(this.foilVariant);
        const stampStart = BADGE_START + 0.07;
        if (!hasFoilStamp) {
          this.stampMesh.visible = false;
        } else if (!this.animateReveal) {
          this.stampMesh.visible = true;
          const su = this.stampShader.resources.badgeUniforms.uniforms;
          su.uAlpha = 1;
          su.uFlash = 0;
          su.uSweep = -1;
          su.uRing = 0;
          this._writePose(this.stampShader, M, 2.95);
        } else if (elapsed < stampStart) {
          this.stampMesh.visible = false;
        } else {
          this.stampMesh.visible = true;
          const b = elapsed - stampStart;
          const popU = clamp(b / 0.34, 0, 1);
          const s = popU >= 1 ? 1 : 0.36 + 0.64 * (1 + 3.6 * Math.pow(popU - 1, 3) + 2.6 * Math.pow(popU - 1, 2));
          const su = this.stampShader.resources.badgeUniforms.uniforms;
          su.uAlpha = clamp(b / 0.1, 0, 1);
          su.uFlash = b < 0.4 ? Math.pow(Math.max(0, 1 - b / 0.4), 1.8) : 0;
          su.uRing = b < 0.42 ? Math.sin(clamp(b / 0.38, 0, 1) * Math.PI) * 0.72 : 0;
          su.uSweep = b < 0.5 ? -0.35 + (b / 0.44) * 1.75 : -1;

          m4Copy(this._stampMat, M);
          if (Math.abs(s - 1) > 0.001) {
            m4Translate(this._stampMat, this._stampCenterX, this._stampCenterY, 0);
            m4Scale(this._stampMat, s, s, 1);
            m4Translate(this._stampMat, -this._stampCenterX, -this._stampCenterY, 0);
          }
          this._writePose(this.stampShader, this._stampMat, 2.95);
        }
      }

      // 顶部状态标（NEW / 心愿达成 / +N 星尘）：
      // - 避开 1 秒纯净原画展示期，随徽章节拍出现；
      // - 重复卡转换星尘（type === 'dust'）执行优雅的「向上渐隐」浮升动效并自动消失，彻底防止持续遮挡卡面！
      if (!this.newBadgeVisible) {
        this.newMesh.visible = false;
      } else if (!this.animateReveal) {
        this.newMesh.visible = this._statusBadgeType !== 'dust';
        if (this.newMesh.visible) {
          this.newShader.resources.badgeUniforms.uniforms.uAlpha = 1;
          this._writePose(this.newShader, M, 2.75);
        }
      } else if (elapsed < BADGE_START) {
        this.newMesh.visible = false;
      } else if (this._statusBadgeType === 'dust') {
        const dtDust = elapsed - BADGE_START;
        const DUST_LIFE = 1.95;
        if (dtDust >= DUST_LIFE) {
          this.newMesh.visible = false;
        } else {
          this.newMesh.visible = true;
          const fadeIn = clamp(dtDust / 0.24, 0, 1);
          const fadeOut = 1 - clamp((dtDust - 1.05) / (DUST_LIFE - 1.05), 0, 1);
          const alpha = fadeIn * fadeOut * fadeOut;
          const riseProg = 1 - Math.pow(1 - clamp(dtDust / DUST_LIFE, 0, 1), 1.65);
          const riseY = -riseProg * (this.cardH * 0.145);

          const nbu = this.newShader.resources.badgeUniforms.uniforms;
          nbu.uAlpha = alpha;
          nbu.uFlash = dtDust < 0.28 ? (1 - dtDust / 0.28) * 0.45 : 0;
          nbu.uRing = 0;
          nbu.uSweep = -1;

          m4Copy(this._newMat, M);
          m4Translate(this._newMat, 0, riseY, 0);
          this._writePose(this.newShader, this._newMat, 2.82);
        }
      } else {
        this.newMesh.visible = true;
        const nu = clamp((elapsed - BADGE_START) / 0.26, 0, 1);
        const nease = 1 - Math.pow(1 - nu, 3);
        const nbu = this.newShader.resources.badgeUniforms.uniforms;
        nbu.uAlpha = nease;
        nbu.uFlash = 0;
        nbu.uRing = 0;
        nbu.uSweep = -1;
        const dropY = -(1 - nease) * (this.cardH * 0.012);
        m4Copy(this._newMat, M);
        if (Math.abs(dropY) > 0.05) m4Translate(this._newMat, 0, dropY, 0);
        this._writePose(this.newShader, this._newMat, 2.75);
      }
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
      ...(this.liveFrameShader ? [this.liveFrameShader] : []),
      this.newShader,
      ...(this.textShader ? [this.textShader] : []),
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
      ...(this.liveFrameGeom ? [this.liveFrameGeom] : []),
      this.newGeom,
      ...(this.textGeom ? [this.textGeom] : []),
      ...(this.crestGeom ? [this.crestGeom] : []),
      ...(this.stampGeom ? [this.stampGeom] : []),
    ];
    this.container.destroy({ children: true });
    for (const sh of shaders) sh.destroy(false);
    for (const g of geoms) g.destroy(true);
  }
}
