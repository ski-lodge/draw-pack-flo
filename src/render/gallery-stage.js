/**
 * 独立全屏 3D 典藏赏卡展台（参考 chainsaw-holo 独立图鉴架构，完全与抽卡结果页解耦）
 * - 共享同一 PixiJS WebGL2 上下文与已缓存高清卡面贴图（零额外显存、切卡 0ms 响应）
 * - 专属展台氛围层：卡牌主题呼吸光晕、展台接触投影与悬浮微尘星芒
 * - 支持自由拖拽 3D 旋转、自动巡航（Auto-Orbit）、180° 翻看星盘卡背、实时全息/细闪/反光参数调节
 * - 底部已收藏卡牌胶片切换条 + 左右键快速切卡 + 一键返回典藏册或抽卡台
 */

import { Container, Graphics, Mesh, MeshGeometry } from 'pixi.js';
import { FOIL_VARIANTS, getCardCnName, RARITY_META } from '../cards-config.js';
import { clamp, rand, SpringValue } from '../physics.js';
import { CARD_ASPECT, Card3DView } from './card-renderer.js';
import { createGlowDiscShader, hexToRgbNorm } from './shaders.js';
import { getOrBakeCardFrontTexture } from '../textures.js';
import { getOrLoadLiveMedia } from './live-media.js';
import { GAME_CONFIG } from '../config/game-config.js';
import { getCardVoiceEntry } from '../config/voice-lines.js';
import {
  evaluateCardAppraisal,
  foilCodeToVariant,
  getBestCopyForRecord,
  sortCopiesByRarityScore,
} from '../game/card-grading.js';
import { getFoilCraftSvg, getRarityCrestSvg, UI_ICONS } from '../ui/icons.js';

function createDiscQuad() {
  return new MeshGeometry({
    positions: new Float32Array([-0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, 0.5]),
    uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
    indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
  });
}

export class GalleryStudioController {
  constructor({
    rootEl,
    isCoarsePointer = false,
    prefersReducedMotion = false,
    sound,
    getActivePack,
    getBinderState,
    getProfile,
    onToggleFavorite,
    onRequestUnlockFoil,
    onSublimateFoil,
    onToggleCopyLock,
    onSetPrimaryCopy,
    onDismantleCopy,
    onJumpToPolish,
    onPlayCardVoice,
    onBackToBinder,
    onBackToPack,
  }) {
    this.rootEl = rootEl;
    this.isCoarsePointer = isCoarsePointer;
    this.prefersReducedMotion = prefersReducedMotion;
    this.sound = sound;
    this.getActivePack = getActivePack;
    this.getBinderState = getBinderState;
    this.getProfile = getProfile;
    this.onToggleFavorite = onToggleFavorite;
    this.onRequestUnlockFoil = onRequestUnlockFoil;
    this.onSublimateFoil = onSublimateFoil;
    this.onToggleCopyLock = onToggleCopyLock;
    this.onSetPrimaryCopy = onSetPrimaryCopy;
    this.onDismantleCopy = onDismantleCopy;
    this.onJumpToPolish = onJumpToPolish;
    this.onPlayCardVoice = onPlayCardVoice;
    this.onBackToBinder = onBackToBinder;
    this.onBackToPack = onBackToPack;

    // PixiJS 独立展台场景层
    this.container = new Container();
    this.container.visible = false;

    this.auraGeom = createDiscQuad();
    this.auraShader = createGlowDiscShader(false);
    this.auraShader.resources.glowUniforms.uniforms.uFalloff = 1.9;
    this.auraMesh = new Mesh({ geometry: this.auraGeom, shader: this.auraShader });
    this.auraMesh.cullable = false;

    this.shadowGeom = createDiscQuad();
    this.shadowShader = createGlowDiscShader(false);
    this.shadowShader.resources.glowUniforms.uniforms.uFalloff = 2.3;
    this.shadowMesh = new Mesh({ geometry: this.shadowGeom, shader: this.shadowShader });
    this.shadowMesh.cullable = false;

    this.moteGfx = new Graphics();
    this.moteGfx.blendMode = 'add';

    this.cardLayer = new Container();
    this.container.addChild(this.auraMesh, this.shadowMesh, this.moteGfx, this.cardLayer);

    // 展台微尘星芒粒子
    this.motes = Array.from({ length: isCoarsePointer ? 18 : 34 }, () => this._spawnMote(true));

    // DOM 句柄
    const $ = (s) => rootEl.querySelector(s);
    this.hudTopEl = $('.gallery-hud-top');
    this.dockWrapEl = $('.gallery-dock-wrap');
    this.titleEl = $('#galleryCardName');
    this.traitEl = $('#galleryCardTrait');
    this.metaEl = $('#galleryCardMeta');
    this.appraisalBarEl = $('#galleryAppraisalBar');
    this.copyDrawerEl = $('#galleryCopyDrawer');
    this.backBinderBtn = $('#galleryBackBinderBtn');
    this.backPackBtn = $('#galleryBackPackBtn');
    this.voiceBtn = $('#galleryVoiceBtn');
    this.favBtn = $('#galleryFavBtn');
    this.panelToggleBtn = $('#galleryPanelToggle');
    this.toolRailEl = $('#galleryToolRail');
    this.tuningWrapEl = $('#galleryTuningWrap');
    this.tuningMenuEl = $('#galleryTuningMenu');
    this.flipBackBtn = $('#galleryFlipBtn');
    this.foilOptionBtns = [...rootEl.querySelectorAll('.gallery-foil-opt')];
    this.dockEl = $('#galleryDock');
    this.prevBtn = $('#galleryPrevBtn');
    this.nextBtn = $('#galleryNextBtn');
    this.stageHitEl = $('#galleryHitLayer');
    this.activeCopyId = null;
    this.copyDrawerOpen = false;

    // 渲染逆闪 / 棱镜纯矢量图标（未解锁置灰，解锁后高亮可切换）
    this.foilOptionBtns.forEach((btn) => {
      const vKey = btn.dataset.variant;
      btn.innerHTML = getFoilCraftSvg(vKey, 20);
    });

    // 状态与弹簧（光学参数固定默认 100%，精简交互零缩卡）
    this.active = false;
    this.vw = window.innerWidth;
    this.vh = window.innerHeight;
    this.cardView = null;
    this.unlockedDefs = [];
    this.activeIdx = 0;

    this.showBack = false;
    this.variantKey = 'none'; // 'none' | 'reverse' | 'prism'
    this.holo = 1.0;
    this.glitter = 1.0;
    this.glare = 1.0;

    this.curAuraRgb = [0.45, 0.78, 0.62];
    this.targetAuraRgb = [0.45, 0.78, 0.62];

    this.pointerIn = false;
    this.dragging = false;
    this.nx = 0;
    this.ny = 0;
    this.dragBaseX = 0;
    this.dragBaseY = 0;
    this.dragOffX = 0;
    this.dragOffY = 0;
    // 手势拖拽 360° 审视角度（松手自动最短弧丝滑复位至正面）
    this.orbitYaw = 0;
    this.orbitPitch = 0;
    this.yawVel = 0;
    this.dragMoved = false;
    this.lastDragX = 0;
    this.lastDragY = 0;
    this.lastDragTime = 0;

    this.rotX = new SpringValue(0, 0.46, 0.22);
    this.rotY = new SpringValue(0, 0.50, 0.24);
    this.rotZ = new SpringValue(0, 0.42, 0.16);
    this.flipSpring = new SpringValue(0, 0.48, 0.22);
    this.scaleSpring = new SpringValue(0.86, 0.45, 0.22);
    this.menuOpen = false;
    this._lastCardRect = { left: 48, top: 136, width: 300, height: 420 };

    this._bindEvents();
  }

  _spawnMote(initial = false) {
    return {
      x: Math.random(),
      y: initial ? Math.random() : 1.04 + Math.random() * 0.14,
      r: rand(1.2, 3.0),
      vy: rand(0.01, 0.024),
      vx: rand(-0.004, 0.004),
      phase: rand(0, Math.PI * 2),
      alpha: rand(0.18, 0.48),
      star: Math.random() < 0.34,
    };
  }

  _setMenuOpen(open) {
    this.menuOpen = Boolean(open);
    this.tuningMenuEl?.classList.toggle('collapsed', !this.menuOpen);
    this.panelToggleBtn?.classList.toggle('active', this.menuOpen);
    this.panelToggleBtn?.setAttribute('aria-expanded', String(this.menuOpen));
  }

  _applyUnlockedFoil(variantKey) {
    this.variantKey = variantKey;
    const foilVariant = FOIL_VARIANTS.find((v) => v.key === variantKey) || null;
    this.cardView?.setFoilVariant(foilVariant);
    this._syncActiveCardMeta();
    this._syncControlsUI();
  }

  _bindEvents() {
    this.backBinderBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.sound.call('click');
      this.close();
      this.onBackToBinder?.();
    });

    this.backPackBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.sound.call('click');
      this.close();
      this.onBackToPack?.();
    });

    this.panelToggleBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.sound.call('click');
      this._setMenuOpen(!this.menuOpen);
    });

    this.flipBackBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.sound.call('cardFlip', this.unlockedDefs[this.activeIdx]?.rarity || 'rare', 2);
      this.showBack = !this.showBack;
      const normRotY = ((((this.rotY.x + 180) % 360) + 360) % 360) - 180;
      this.rotY.x = normRotY;
      this.rotY.configure(0.52, 0.24);
      this.rotX.configure(0.46, 0.22);
      this.orbitYaw = this.showBack ? 180 : 0;
      this.orbitPitch = 0;
      this.yawVel = 0;
      this._syncControlsUI();
    });

    this.foilOptionBtns.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const def = this.unlockedDefs[this.activeIdx];
        if (!def) return;
        const vKey = btn.dataset.variant;
        const vObj = FOIL_VARIANTS.find((v) => v.key === vKey);
        if (!vObj) return;
        const binderState = this.getBinderState();
        const rec = binderState.owned[def.id];
        const owned = Boolean(rec?.foils?.includes(vObj.label));

        if (!owned) {
          this.sound.call('click');
          if (this.onRequestUnlockFoil) {
            this.onRequestUnlockFoil(def, vKey, btn, () => {
              this._applyUnlockedFoil(vKey);
            });
          } else {
            const ok = this.onSublimateFoil?.(def, vKey);
            if (ok) this._applyUnlockedFoil(vKey);
          }
          return;
        }

        this.sound.call('click');
        this.variantKey = this.variantKey === vKey ? 'none' : vKey;
        const foilVariant = FOIL_VARIANTS.find((v) => v.key === this.variantKey) || null;
        this.cardView?.setFoilVariant(foilVariant);
        this._syncControlsUI();
      });
    });

    const stopHudPtr = (e) => e.stopPropagation();
    this.rootEl.querySelector('.gallery-nav-left')?.addEventListener('pointerdown', stopHudPtr);
    this.rootEl.querySelector('.gallery-nav-right')?.addEventListener('pointerdown', stopHudPtr);
    this.appraisalBarEl?.addEventListener('pointerdown', stopHudPtr);
    this.copyDrawerEl?.addEventListener('pointerdown', stopHudPtr);

    this.appraisalBarEl?.addEventListener('click', (e) => {
      e.stopPropagation();
      const def = this.unlockedDefs[this.activeIdx];
      if (!def) return;
      if (e.target.closest('[data-gal-toggle-copies]')) {
        this.sound.call('click');
        const rec = this.getBinderState()?.owned?.[def.id];
        if ((rec?.copies?.length || 0) <= 1) {
          const singleCopy = rec?.copies?.[0];
          if (singleCopy && this.onToggleCopyLock) {
            this.onToggleCopyLock(def, singleCopy.i);
            this._syncActiveCardMeta();
          }
          return;
        }
        this._setCopyDrawerOpen(!this.copyDrawerOpen);
        return;
      }
      if (e.target.closest('[data-gal-jump-polish]')) {
        this.sound.call('click');
        const curId = this.activeCopyId;
        this.close();
        this.onJumpToPolish?.(def, curId);
      }
    });

    this.copyDrawerEl?.addEventListener('click', (e) => {
      e.stopPropagation();
      const def = this.unlockedDefs[this.activeIdx];
      if (!def) return;
      if (e.target.closest('[data-gal-close-drawer]')) {
        this.sound.call('click');
        this._setCopyDrawerOpen(false);
        return;
      }
      const lockBtn = e.target.closest('[data-gal-lock-copy]');
      if (lockBtn) {
        this.sound.call('click');
        this.onToggleCopyLock?.(def, lockBtn.dataset.galLockCopy);
        this._syncActiveCardMeta();
        this._renderCopyDrawer();
        return;
      }
      const pinBtn = e.target.closest('[data-gal-pin-copy]');
      if (pinBtn) {
        this.sound.call('click');
        const cid = pinBtn.dataset.galPinCopy;
        this.onSetPrimaryCopy?.(def, cid);
        this._selectCopyById(cid);
        return;
      }
      const disBtn = e.target.closest('[data-gal-dismantle-copy]');
      if (disBtn) {
        const cid = disBtn.dataset.galDismantleCopy;
        const ok = this.onDismantleCopy?.(def, cid);
        if (ok) {
          const rec = this.getBinderState()?.owned?.[def.id];
          if (cid === this.activeCopyId) {
            this.activeCopyId = getBestCopyForRecord(def, rec)?.i || null;
          }
          this._buildDock();
          this._selectCopyById(this.activeCopyId);
          if ((rec?.copies?.length || 0) <= 1) {
            this._setCopyDrawerOpen(false);
          }
        }
        return;
      }
      if (e.target.closest('[data-gal-drawer-polish]')) {
        this.sound.call('click');
        const curId = this.activeCopyId;
        this.close();
        this.onJumpToPolish?.(def, curId);
        return;
      }
      const rowBtn = e.target.closest('[data-gal-preview-copy]');
      if (rowBtn) {
        this.sound.call('click');
        this._selectCopyById(rowBtn.dataset.galPreviewCopy);
      }
    });

    this.voiceBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.menuOpen) this._setMenuOpen(false);
      const def = this.unlockedDefs[this.activeIdx];
      if (!def) return;
      this.voiceBtn.classList.remove('is-speaking');
      void this.voiceBtn.offsetWidth;
      this.voiceBtn.classList.add('is-speaking');
      clearTimeout(this._voiceBtnPulseTimer);
      this._voiceBtnPulseTimer = setTimeout(() => {
        this.voiceBtn?.classList.remove('is-speaking');
      }, 2600);
      this.onPlayCardVoice?.(def);
    });

    this.favBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.menuOpen) this._setMenuOpen(false);
      const def = this.unlockedDefs[this.activeIdx];
      if (!def) return;
      this.onToggleFavorite?.(def);
      this._buildDock();
      this._syncActiveCardMeta();
      this._syncControlsUI();
    });

    this.prevBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.sound.call('click');
      this.selectByIndex(this.activeIdx - 1);
    });

    this.nextBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.sound.call('click');
      this.selectByIndex(this.activeIdx + 1);
    });

    this.dockEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.gallery-dock-card');
      if (!btn) return;
      e.stopPropagation();
      if (this.menuOpen) this._setMenuOpen(false);
      const idx = Number(btn.dataset.idx);
      if (Number.isFinite(idx)) {
        this.sound.call('click');
        this.selectByIndex(idx);
      }
    });

    const updateNorm = (e) => {
      this.nx = clamp((e.clientX / Math.max(1, this.vw)) * 2 - 1, -1, 1);
      this.ny = clamp((e.clientY / Math.max(1, this.vh)) * 2 - 1, -1, 1);
    };

    this.stageHitEl.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'mouse') {
        this.pointerIn = true;
        updateNorm(e);
      }
    });

    this.stageHitEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      if (this.menuOpen) this._setMenuOpen(false);
      try {
        this.stageHitEl.setPointerCapture(e.pointerId);
      } catch {}
      this.dragging = true;
      this.dragMoved = false;
      this.pointerIn = true;
      this.dragBaseX = e.clientX;
      this.dragBaseY = e.clientY;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      this.lastDragTime = performance.now();
      this.yawVel = 0;
      // 拖动中切换高响应跟手阻尼，让手势直觉操控卡边与卡背
      this.rotY.configure(0.20, 0.09);
      this.rotX.configure(0.20, 0.09);
      updateNorm(e);
    });

    this.stageHitEl.addEventListener('pointermove', (e) => {
      updateNorm(e);
      if (this.dragging) {
        const nowT = performance.now();
        const dtMs = Math.max(4, nowT - this.lastDragTime);
        const dx = e.clientX - this.lastDragX;
        const dy = e.clientY - this.lastDragY;
        if (Math.abs(dx) > 1.5 || Math.abs(dy) > 1.5) this.dragMoved = true;
        // 水平拖拽可顺滑转至侧面（7 层金属卡边）乃至完整背面；垂直拖拽支持 ±46° 仰俯视
        const dYaw = dx * 0.62;
        this.orbitYaw += dYaw;
        this.orbitPitch = clamp(this.orbitPitch - dy * 0.36, -46, 46);
        this.yawVel = clamp((dYaw / dtMs) * 1000, -420, 420);
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
        this.lastDragTime = nowT;
      }
    });

    const endDrag = () => {
      if (!this.dragging) return;
      this.dragging = false;
      // 松开手后，沿最短弧线丝滑复位至卡牌正面 (0°, 0°)
      const normRotY = ((((this.rotY.x + 180) % 360) + 360) % 360) - 180;
      this.rotY.x = normRotY;
      this.rotY.v *= 0.22;
      this.rotY.configure(0.56, 0.26);
      this.rotX.configure(0.50, 0.24);
      if (this.dragMoved) {
        this.showBack = false;
        this.orbitYaw = 0;
        this.orbitPitch = 0;
        this.yawVel = 0;
        this._syncControlsUI();
      }
    };

    this.stageHitEl.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      const normRotY = ((((this.rotY.x + 180) % 360) + 360) % 360) - 180;
      this.rotY.x = normRotY;
      this.rotY.configure(0.52, 0.24);
      this.orbitYaw = 0;
      this.orbitPitch = 0;
      this.yawVel = 0;
      this.showBack = false;
      this._syncControlsUI();
    });
    this.stageHitEl.addEventListener('pointerup', endDrag);
    this.stageHitEl.addEventListener('pointercancel', endDrag);
    this.stageHitEl.addEventListener('pointerleave', () => {
      this.pointerIn = false;
      endDrag();
    });
  }

  _syncControlsUI() {
    this.flipBackBtn?.classList.toggle('active', this.showBack);
    this.flipBackBtn?.setAttribute('aria-pressed', String(this.showBack));

    const def = this.unlockedDefs[this.activeIdx];
    const activePack = this.getActivePack();
    const binderState = this.getBinderState();
    const rec = def ? binderState.owned[def.id] : null;
    const prof = this.getProfile?.();
    const cost = GAME_CONFIG.stardust.foilUpgradeCost;

    if (this.voiceBtn && def) {
      const voiceEntry = getCardVoiceEntry(def);
      this.voiceBtn.hidden = !voiceEntry;
      if (voiceEntry) {
        const vLabel = `播放${voiceEntry.speaker}角色语音`;
        this.voiceBtn.title = vLabel;
        this.voiceBtn.setAttribute('aria-label', vLabel);
      }
    }

    if (this.favBtn && def) {
      const isFav =
        prof?.favoriteCard?.packId === activePack.id &&
        prof?.favoriteCard?.cardId === def.id;
      this.favBtn.classList.toggle('is-fav', isFav);
      this.favBtn.setAttribute('aria-pressed', String(isFav));
      this.favBtn.setAttribute('aria-label', isFav ? '取消本命守护' : '设为本命守护');
      this.favBtn.title = isFav ? '取消本命守护' : '设为本命守护';
      this.favBtn.innerHTML = isFav ? UI_ICONS.heartSolid : UI_ICONS.heart;
    }

    this.foilOptionBtns.forEach((btn) => {
      const vKey = btn.dataset.variant;
      const vObj = FOIL_VARIANTS.find((v) => v.key === vKey);
      const owned = vObj ? Boolean(rec?.foils?.includes(vObj.label)) : false;
      const isActive = owned && vKey === this.variantKey;
      btn.classList.toggle('is-locked', !owned);
      btn.classList.toggle('owned-craft', owned);
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
      const label = vObj ? vObj.label : vKey;
      const tip = owned
        ? isActive
          ? `${label}（点击切回原版）`
          : `切换【${label}】`
        : `未解锁【${label}】· 点击消耗 ${cost} 星尘解锁`;
      btn.title = tip;
      btn.setAttribute('aria-label', tip);
    });
  }

  _measureCardBand() {
    const isNarrow = this.vw <= 860;
    const hudRect = this.hudTopEl?.getBoundingClientRect();
    const dockRect = this.dockWrapEl?.getBoundingClientRect();
    const hudBottom = hudRect && hudRect.bottom > 24 ? hudRect.bottom : isNarrow ? 102 : 124;
    const topBound = hudBottom + 14;
    const bottomBound =
      dockRect && dockRect.top > topBound + 120
        ? dockRect.top - 10
        : this.vh - (isNarrow ? 86 : 112);
    return { topBound, bottomBound, hudBottom, availH: Math.max(160, bottomBound - topBound) };
  }

  _computeCardWidth() {
    // 严格依据顶部文字底边与底部多卡卡册顶边的实测净高计算尺寸，居中对称、零遮挡、永不缩卡
    const isNarrow = this.vw <= 860;
    const persp = 1400 / 1290;
    const { availH } = this._measureCardBand();
    const maxScreenH = Math.max(150, availH * 0.92);
    const maxWFromH = (maxScreenH / persp) * CARD_ASPECT;
    const maxWFromW = isNarrow
      ? Math.min(310, (this.vw * 0.78) / persp)
      : Math.min(316, ((this.vw - 120) * 0.64) / persp);
    return Math.max(144, Math.min(maxWFromW, maxWFromH));
  }

  getCardScreenRect() {
    return { ...this._lastCardRect };
  }

  _buildDock() {
    const binderState = this.getBinderState();
    const activePack = this.getActivePack();
    this.unlockedDefs = activePack.cards.filter((c) => Boolean(binderState.owned[c.id]));
    if (!this.unlockedDefs.length) {
      this.dockEl.innerHTML = '';
      return;
    }

    const prof = this.getProfile?.();
    this.dockEl.innerHTML = this.unlockedDefs
      .map((def, idx) => {
        const rec = binderState.owned[def.id];
        const isFav =
          prof?.favoriteCard?.packId === activePack.id &&
          prof?.favoriteCard?.cardId === def.id;
        const isCur = idx === this.activeIdx;
        const cropPct = `${Math.round((def.cropY ?? 0.35) * 100)}%`;
        const cnName = getCardCnName(def);
        return `<button
          type="button"
          class="gallery-dock-card rarity-${def.rarity}${isCur ? ' active' : ''}"
          data-idx="${idx}"
          title="NO. ${def.serial} · ${cnName}"
          style="--crop-y:${cropPct}"
        >
          <img src="${def.thumb}" alt="${cnName}" loading="lazy" decoding="async">
          ${def.isLive ? `<span class="gallery-dock-crest">${getRarityCrestSvg('live', 14)}</span>` : ''}
          ${isFav ? '<span class="gallery-dock-fav">♥</span>' : ''}
          <span class="gallery-dock-mark">${def.rarityMark}</span>
          ${rec?.count > 1 ? `<span class="gallery-dock-cnt">x${rec.count}</span>` : ''}
        </button>`;
      })
      .join('');

    const navDisabled = this.unlockedDefs.length <= 1;
    this.prevBtn.disabled = navDisabled;
    this.nextBtn.disabled = navDisabled;
  }

  open(cardId) {
    this._buildDock();
    if (!this.unlockedDefs.length) return false;

    const foundIdx = cardId ? this.unlockedDefs.findIndex((c) => c.id === cardId) : 0;
    this.activeIdx = foundIdx >= 0 ? foundIdx : 0;

    this.active = true;
    this.container.visible = true;
    this.rootEl.hidden = false;

    this.showBack = false;
    this._setMenuOpen(false);
    this.orbitYaw = 0;
    this.orbitPitch = 0;
    this.yawVel = 0;
    this.flipSpring.x = this.flipSpring.to = this.flipSpring.v = 0;
    this.scaleSpring.x = 0.84;
    this.scaleSpring.to = 1.0;
    this.scaleSpring.v = 0;
    this.holo = 1.0;
    this.glitter = 1.0;
    this.glare = 1.0;

    this.selectByIndex(this.activeIdx, { spinKick: true });
    // 首帧显示后再基于真实 DOM 顶栏/底栏高度精确同步一次卡牌尺寸
    requestAnimationFrame(() => {
      if (this.active) this.resize(this.vw, this.vh);
    });
    return true;
  }

  _setCopyDrawerOpen(open) {
    this.copyDrawerOpen = Boolean(open);
    if (!this.copyDrawerEl) return;
    if (this.copyDrawerOpen) {
      this._renderCopyDrawer();
      this.copyDrawerEl.hidden = false;
    } else {
      this.copyDrawerEl.hidden = true;
    }
  }

  _selectCopyById(copyId) {
    const def = this.unlockedDefs[this.activeIdx];
    if (!def) return;
    const rec = this.getBinderState()?.owned?.[def.id];
    const copies = Array.isArray(rec?.copies) ? rec.copies : [];
    const chosen = copies.find((c) => c.i === copyId) || getBestCopyForRecord(def, rec) || null;
    this.activeCopyId = chosen?.i || null;
    if (this.cardView && chosen) {
      this.cardView.setCardCopy(chosen);
      const copyFoil = foilCodeToVariant(chosen.f);
      if (copyFoil) {
        this.variantKey = copyFoil.key;
        this.cardView.setFoilVariant(copyFoil);
      } else if (!rec?.foils?.length) {
        this.variantKey = 'none';
        this.cardView.setFoilVariant(null);
      }
    }
    this._syncActiveCardMeta();
    this._syncControlsUI();
    if (this.copyDrawerOpen) {
      this._renderCopyDrawer();
    }
  }

  _renderCopyDrawer() {
    if (!this.copyDrawerEl) return;
    const def = this.unlockedDefs[this.activeIdx];
    if (!def) return;
    const rec = this.getBinderState()?.owned?.[def.id];
    const copies = sortCopiesByRarityScore(def, rec?.copies || []);
    const primaryCopy = getBestCopyForRecord(def, rec);

    const rowsHtml = copies
      .map((cp, idx) => {
        const app = evaluateCardAppraisal(def, cp);
        const isActive = cp.i === this.activeCopyId;
        const isPrimary = cp.i === primaryCopy?.i;
        const canDismantle = copies.length > 1 && !cp.l;
        const tags = [
          app.foilCode === 2 ? '棱镜' : app.foilCode === 1 ? '逆闪' : '',
          app.isLuckyWear ? '靓号' : '',
          app.isRelic ? '遗物' : '',
        ]
          .filter(Boolean)
          .join('·');

        return `<div class="gal-copy-row${isActive ? ' is-active' : ''}" data-gal-preview-copy="${cp.i}">
          <div class="gal-copy-main">
            <span class="gal-grade-badge grade-${app.conditionGrade.toLowerCase()}">${app.conditionGrade} ${app.conditionScoreStr}</span>
            <span class="gal-copy-metrics">
              <strong>磨损 ${app.wearPctStr} · 珍稀 ${app.rarityScore.toLocaleString()}分</strong>
              <small>${app.scarcityTitle} (超越 ${app.beatPctStr})${tags ? ` · ${tags}` : ''}</small>
            </span>
          </div>
          <div class="gal-copy-actions">
            <button type="button" class="gal-copy-act${isPrimary ? ' is-pinned' : ''}" data-gal-pin-copy="${cp.i}" title="${isPrimary ? '当前图鉴展示主卡' : '设为图鉴展示主卡'}">${isPrimary ? '主卡✓' : '设主卡'}</button>
            <button type="button" class="gal-copy-act${cp.l ? ' is-locked' : ''}" data-gal-lock-copy="${cp.i}" title="${cp.l ? '点击解锁' : '点击加锁保护'}">${cp.l ? '🔒' : '🔓'}</button>
            <button type="button" class="gal-copy-act is-dust" data-gal-dismantle-copy="${cp.i}" ${canDismantle ? '' : 'disabled'} title="${cp.l ? '已上锁不可分解' : copies.length <= 1 ? '孤本保护中' : `分解获得 +${app.dismantleDust} 星尘`}">+${app.dismantleDust}尘</button>
          </div>
        </div>`;
      })
      .join('');

    this.copyDrawerEl.innerHTML = `
      <div class="gal-copy-sheet">
        <div class="gal-copy-head">
          <strong>实体副本列表 (${copies.length}) · 点选实时对比磨损</strong>
          <button type="button" class="icon-circle-btn gal-copy-close" data-gal-close-drawer="1" aria-label="关闭副本列表">✕</button>
        </div>
        <div class="gal-copy-list">${rowsHtml}</div>
        ${
          copies.length >= 2
            ? `<button type="button" class="dock-btn primary gal-copy-polish-cta" data-gal-drawer-polish="1">✦ 前往 2合1 融合精修（削减磨损%）</button>`
            : ''
        }
      </div>
    `;
  }

  close() {
    if (!this.active) return;
    this.active = false;
    this.container.visible = false;
    this.rootEl.hidden = true;
    this._setMenuOpen(false);
    this._setCopyDrawerOpen(false);
    this.dragging = false;
    this.pointerIn = false;
    if (this.cardView) {
      this.cardView.destroy();
      this.cardView = null;
      this.cardLayer.removeChildren();
    }
  }

  handleKeyDown(e) {
    if (!this.active) return false;
    if (e.key === 'Escape') {
      if (this.copyDrawerOpen) {
        this._setCopyDrawerOpen(false);
        return true;
      }
      if (this.menuOpen) {
        this._setMenuOpen(false);
        return true;
      }
      this.sound.call('click');
      this.close();
      this.onBackToBinder?.();
      return true;
    }
    if (e.key === 'ArrowLeft') {
      this.sound.call('click');
      this.selectByIndex(this.activeIdx - 1);
      return true;
    }
    if (e.key === 'ArrowRight') {
      this.sound.call('click');
      this.selectByIndex(this.activeIdx + 1);
      return true;
    }
    return false;
  }

  selectByIndex(idx, { spinKick = true } = {}) {
    if (!this.unlockedDefs.length) return;
    const len = this.unlockedDefs.length;
    this.activeIdx = ((idx % len) + len) % len;
    const def = this.unlockedDefs[this.activeIdx];
    const binderState = this.getBinderState();
    const rec = binderState.owned[def.id];
    this._setCopyDrawerOpen(false);

    const bestCopy = getBestCopyForRecord(def, rec);
    this.activeCopyId = bestCopy?.i || null;

    // 优先展示当前主卡副本自带异画，否则采用已永久解锁的第一种异画工艺
    const copyVariant = bestCopy ? foilCodeToVariant(bestCopy.f) : null;
    const firstFoilLabel = rec?.foils?.[0] || null;
    const matchedVariant =
      copyVariant || FOIL_VARIANTS.find((f) => f.label === firstFoilLabel) || null;
    this.variantKey = matchedVariant ? matchedVariant.key : 'none';
    this.showBack = false;
    this.orbitYaw = 0;
    this.orbitPitch = 0;
    this.yawVel = 0;
    this.flipSpring.to = 0;

    if (this.cardView) {
      this.cardView.destroy();
      this.cardLayer.removeChildren();
    }

    this._syncActiveCardMeta();

    const cardW = this._computeCardWidth();
    const activePack = this.getActivePack();
    this.cardView = new Card3DView(def, {
      foilVariant: matchedVariant,
      copy: bestCopy,
      packBrand: activePack.brand,
      isCoarsePointer: this.isCoarsePointer,
      cardW,
      vw: this.vw,
      vh: this.vh,
      showBorderMist: false,
      showFloatingText: false,
      animateReveal: false,
    });
    this.cardView.setMaterialTuning({ holo: this.holo, glitter: this.glitter, glare: this.glare });
    this.cardLayer.addChild(this.cardView.container);

    // 静默预热相邻两张卡贴图及 LIVE 动态媒体，切卡更顺滑
    if (len > 1) {
      const nextDef = this.unlockedDefs[(this.activeIdx + 1) % len];
      const prevDef = this.unlockedDefs[(this.activeIdx - 1 + len) % len];
      getOrBakeCardFrontTexture(nextDef).catch(() => {});
      getOrBakeCardFrontTexture(prevDef).catch(() => {});
      if (nextDef.liveMedia) getOrLoadLiveMedia(nextDef).catch(() => {});
      if (prevDef.liveMedia) getOrLoadLiveMedia(prevDef).catch(() => {});
    }

    // 设置展台呼吸光晕色调
    const meta = RARITY_META[def.rarity];
    hexToRgbNorm(meta.rank >= 2 ? meta.auraHex : 0x4ca87a, this.targetAuraRgb);

    // 高亮底部胶片项并滚动居中
    const items = this.dockEl.querySelectorAll('.gallery-dock-card');
    items.forEach((el, i) => {
      const isCur = i === this.activeIdx;
      el.classList.toggle('active', isCur);
      if (isCur) {
        el.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    });

    if (spinKick && !this.prefersReducedMotion) {
      this.rotY.v += (Math.random() < 0.5 ? 1 : -1) * 185;
      this.rotX.v -= 42;
      this.scaleSpring.x = 0.9;
      this.scaleSpring.to = 1.0;
    }

    this._syncControlsUI();
    requestAnimationFrame(() => {
      if (this.active) this.resize(this.vw, this.vh);
    });
  }

  _syncActiveCardMeta() {
    const def = this.unlockedDefs[this.activeIdx];
    if (!def) return;
    const binderState = this.getBinderState();
    const rec = binderState.owned[def.id];
    const copies = sortCopiesByRarityScore(def, rec?.copies || []);
    const activeCopy =
      copies.find((c) => c.i === this.activeCopyId) || getBestCopyForRecord(def, rec) || copies[0];
    if (activeCopy) this.activeCopyId = activeCopy.i;
    const curCopyIdx = Math.max(0, copies.findIndex((c) => c.i === activeCopy?.i));

    const cnName = getCardCnName(def);
    this.titleEl.textContent = cnName;
    this.titleEl.dataset.rarity = def.rarity;
    if (this.traitEl) {
      const enSub = def.name && def.name !== cnName ? def.name : '';
      this.traitEl.textContent = enSub;
      this.traitEl.hidden = !enSub;
    }

    const gradingOn = Boolean(GAME_CONFIG.features?.gradingAndAlchemy);
    const holdCount = gradingOn ? copies.length || rec?.count || 1 : rec?.count || copies.length || 1;
    const serialShort = String(def.serial || '').split('/')[0];
    const unlockedFoils = Array.isArray(rec?.foils) ? rec.foils : [];
    const unlockedFoilKeys = [];
    if (unlockedFoils.some((f) => String(f).includes('逆闪') || f === 'reverse')) {
      unlockedFoilKeys.push({ key: 'reverse', label: '逆闪异画' });
    }
    if (unlockedFoils.some((f) => String(f).includes('棱镜') || f === 'prism')) {
      unlockedFoilKeys.push({ key: 'prism', label: '棱镜星尘' });
    }
    const foilBadgesHtml = unlockedFoilKeys.length
      ? `<span class="gallery-meta-foils">${unlockedFoilKeys
          .map(
            (item) =>
              `<span class="gallery-meta-foil-icon" title="${item.label}">${getFoilCraftSvg(item.key, 15)}</span>`
          )
          .join('')}</span>`
      : '';

    this.metaEl.innerHTML = `${getRarityCrestSvg(def.rarity, 16)}<span class="gallery-meta-serial">NO. ${serialShort}</span><span class="gallery-meta-sep" aria-hidden="true">·</span><span class="gallery-meta-count">×${holdCount}</span>${foilBadgesHtml}`;
    this.metaEl.dataset.rarity = def.rarity;

    if (this.appraisalBarEl) {
      if (!gradingOn || !activeCopy) {
        this.appraisalBarEl.hidden = true;
        this.appraisalBarEl.innerHTML = '';
        if (this.copyDrawerEl) this.copyDrawerEl.hidden = true;
      } else {
        this.appraisalBarEl.hidden = false;
        const app = evaluateCardAppraisal(def, activeCopy);
        const copyBtnLabel =
          copies.length > 1
            ? `副本 ${curCopyIdx + 1}/${copies.length} ▾`
            : activeCopy.l
              ? '🔒 已锁'
              : '🔓 锁定';
        const specialTags = [
          app.isLuckyWear ? '<em class="gal-special-tag is-lucky">靓号</em>' : '',
          app.isRelic ? '<em class="gal-special-tag is-relic">千年遗物</em>' : '',
        ].join('');
        const polishJumpHtml =
          copies.length >= 2
            ? `<button type="button" class="gal-polish-jump-btn" data-gal-jump-polish="1" title="消耗 1 张同名副卡精修降低磨损度百分比">✦ 精修</button>`
            : '';

        this.appraisalBarEl.innerHTML = `
          <div class="gal-app-row1">
            <span class="gal-grade-badge grade-${app.conditionGrade.toLowerCase()}" title="品相评分 ${app.conditionScoreStr} / 100（${app.conditionTitle}）">${app.conditionGrade} ${app.conditionScoreStr}</span>
            <span class="gal-wear-chip" title="边角 ${app.cornerPct}% · 边框 ${app.edgePct}% · 表面 ${app.surfacePct}% · 居中 ${app.centeringPct}%">磨损 <b>${app.wearPctStr}</b> · ${app.wearTierLabel}</span>
            ${specialTags}
            <button type="button" class="gal-copy-switch-btn" data-gal-toggle-copies="1">${copyBtnLabel}</button>
            ${polishJumpHtml}
          </div>
          <div class="gal-app-row2">
            <span class="gal-scarcity-pill tier-${app.scarcityTierKey}">珍稀 <b>${app.rarityScore.toLocaleString()}</b>分 · ${app.scarcityTitle} · 超越 <b>${app.beatPctStr}</b> <small>(≈1/${app.oddsOneIn.toLocaleString()})</small></span>
            <span class="gal-subwear-inline">角${app.cornerPct}% 边${app.edgePct}% 面${app.surfacePct}% 居中${app.centeringPct}%</span>
          </div>
        `;
      }
    }
  }

  resize(vw, vh) {
    this.vw = vw;
    this.vh = vh;
    const cardW = this._computeCardWidth();
    const cardH = cardW / CARD_ASPECT;

    this._setQuad(this.auraGeom, Math.min(vw, vh) * 0.92, Math.min(vw, vh) * 0.92);
    this._setQuad(this.shadowGeom, cardW * 1.38, cardW * 0.28);

    if (this.cardView) {
      this.cardView.resize(vw, vh, cardW);
    }
    this._cardH = cardH;
  }

  _setQuad(geom, w, h) {
    const p = geom.positions;
    const hw = w * 0.5, hh = h * 0.5;
    p[0] = -hw; p[1] = -hh;
    p[2] = hw;  p[3] = -hh;
    p[4] = hw;  p[5] = hh;
    p[6] = -hw; p[7] = hh;
    geom.getBuffer('aPosition').update();
  }

  update(dt, clockSec, dayMix) {
    if (!this.active) return;

    const motion = this.prefersReducedMotion ? 0 : 1;

    if (this.dragging) {
      this.rotY.to = this.orbitYaw;
      this.rotX.to = this.orbitPitch;
      this.rotZ.to = clamp(-this.yawVel * 0.01, -4.5, 4.5);
    } else {
      // 默认稳态保持正面展示（或点击「查看卡背」时保持背面），仅在鼠标悬停时给予轻柔全息倾角视差
      const baseYaw = this.showBack ? 180 : 0;
      const basePitch = 0;
      if (this.pointerIn) {
        this.rotY.to = baseYaw + this.nx * 16;
        this.rotX.to = basePitch - this.ny * 12;
        this.rotZ.to = -this.nx * 1.5;
      } else {
        this.rotY.to = baseYaw;
        this.rotX.to = basePitch;
        this.rotZ.to = 0;
      }
    }

    const substeps = Math.max(1, Math.ceil(dt * 240));
    const h = dt / substeps;
    for (let i = 0; i < substeps; i++) {
      this.rotX.step(h);
      this.rotY.step(h);
      this.rotZ.step(h);
      this.flipSpring.step(h);
      this.scaleSpring.step(h);
    }

    // 展台柔和光晕色平滑过渡（LIVE RARE 在极光青与流彩粉之间缓步呼吸）
    const activeDef = this.unlockedDefs[this.activeIdx];
    if (activeDef?.rarity === 'live' && motion) {
      const w = 0.5 + 0.5 * Math.sin(clockSec * 1.45);
      this.targetAuraRgb[0] = 0.04 * (1 - w) + 0.92 * w;
      this.targetAuraRgb[1] = 0.94 * (1 - w) + 0.38 * w;
      this.targetAuraRgb[2] = 0.84 * (1 - w) + 0.90 * w;
    }
    const lerp = Math.min(1, dt * 5);
    for (let i = 0; i < 3; i++) {
      this.curAuraRgb[i] += (this.targetAuraRgb[i] - this.curAuraRgb[i]) * lerp;
    }

    const persp = 1400 / 1290;
    const { topBound, bottomBound, hudBottom, availH } = this._measureCardBand();
    const baseCardW = this._computeCardWidth();
    const screenW = baseCardW * persp;
    const screenH = (baseCardW / CARD_ASPECT) * persp;
    const dynamicScale = this.scaleSpring.x;

    // 严格居中于顶部标题文字与底部多卡卡册之间的净空区域，上下留白对称且永不被底栏遮挡
    const targetScreenY = topBound + availH * 0.5;
    const baseCenterY = (targetScreenY - this.vh * 0.4) / persp - this.vh * 0.1;
    const cardCenterY = baseCenterY + Math.sin(clockSec * 1.55) * 4 * motion;
    const screenCardX = this.vw * 0.5;
    const screenCardY = this.vh * 0.4 + (this.vh * 0.1 + cardCenterY) * persp;
    const cardWNow = screenW * dynamicScale;
    const cardHNow = screenH * dynamicScale;
    this._lastCardRect = {
      left: screenCardX - cardWNow * 0.5,
      top: screenCardY - cardHNow * 0.5,
      width: cardWNow,
      height: cardHNow,
      hudBottom,
    };

    // 1. 呼吸光晕
    const breathe = 0.92 + 0.08 * Math.sin(clockSec * 1.4) * motion;
    this.auraMesh.position.set(screenCardX + this.rotY.x * 0.9, screenCardY - this.rotX.x * 0.6);
    this.auraMesh.scale.set(breathe, breathe);
    const ac = this.auraShader.resources.glowUniforms.uniforms.uGlowColor;
    ac[0] = this.curAuraRgb[0];
    ac[1] = this.curAuraRgb[1];
    ac[2] = this.curAuraRgb[2];
    ac[3] = dayMix > 0.5 ? 0.24 : 0.36;

    // 2. 底部接触投影（紧贴卡牌下方且不侵占底部卡册区）
    const floorY = Math.min(bottomBound + 4, screenCardY + cardHNow * 0.52 + 12);
    const shScale = clamp(1 - Math.sin(clockSec * 1.55) * 0.05 * motion, 0.85, 1.15);
    this.shadowMesh.position.set(screenCardX + this.rotY.x * 0.6, floorY);
    this.shadowMesh.scale.set(shScale, shScale);
    const sc = this.shadowShader.resources.glowUniforms.uniforms.uGlowColor;
    sc[0] = dayMix * 0.1;
    sc[1] = dayMix * 0.09;
    sc[2] = dayMix * 0.11;
    sc[3] = dayMix > 0.5 ? 0.28 : 0.72;

    // 3. 展台保持纯净暗房背景（不额外叠加边框与漂浮粒子，聚焦单卡材质本体）
    this.moteGfx.clear();

    // 4. 更新独立 3D 卡牌变换
    if (this.cardView) {
      this.cardView.updateTransform({
        x: 0,
        y: cardCenterY,
        z: 110,
        rx: this.rotX.x,
        ry: this.rotY.x,
        rz: this.rotZ.x,
        scale: dynamicScale,
        flipDeg: this.flipSpring.x,
        settled: true,
        revealed: true,
        hovered: this.pointerIn || this.dragging,
        clockSec,
      });
    }
  }
}
