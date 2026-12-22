/**
 * 独立全屏 3D 典藏赏卡展台（参考 chainsaw-holo 独立图鉴架构，完全与抽卡结果页解耦）
 * - 共享同一 PixiJS WebGL2 上下文与已缓存高清卡面贴图（零额外显存、切卡 0ms 响应）
 * - 专属展台氛围层：卡牌主题呼吸光晕、展台接触投影与悬浮微尘星芒
 * - 支持自由拖拽 3D 旋转、自动巡航（Auto-Orbit）、180° 翻看星盘卡背、实时全息/细闪/反光参数调节
 * - 底部已收藏卡牌胶片切换条 + 左右键快速切卡 + 一键返回典藏册或抽卡台
 */

import { Container, Graphics, Mesh, MeshGeometry } from 'pixi.js';
import { FOIL_VARIANTS, RARITY_META } from '../cards-config.js';
import { clamp, rand, SpringValue } from '../physics.js';
import { CARD_ASPECT, Card3DView } from './card-renderer.js';
import { createGlowDiscShader, hexToRgbNorm } from './shaders.js';
import { getOrBakeCardFrontTexture } from '../textures.js';
import { getOrLoadLiveMedia } from './live-media.js';
import { GAME_CONFIG } from '../config/game-config.js';
import { getCardVoiceEntry } from '../config/voice-lines.js';
import { getBuffIconSvg, getRarityCrestSvg, UI_ICONS } from '../ui/icons.js';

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
    onSublimateFoil,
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
    this.onSublimateFoil = onSublimateFoil;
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
    this.titleEl = $('#galleryCardName');
    this.traitEl = $('#galleryCardTrait');
    this.metaEl = $('#galleryCardMeta');
    this.backBinderBtn = $('#galleryBackBinderBtn');
    this.backPackBtn = $('#galleryBackPackBtn');
    this.voiceBtn = $('#galleryVoiceBtn');
    this.favBtn = $('#galleryFavBtn');
    this.panelToggleBtn = $('#galleryPanelToggle');
    this.toolRailEl = $('#galleryToolRail');
    this.railToggleBtn = $('#galleryRailToggle');
    this.panelEl = $('#galleryPanel');
    this.flipBackBtn = $('#galleryFlipBtn');
    this.variantGroup = $('#galleryVariantGroup');
    this.sublimateBtn = $('#gallerySublimateBtn');
    this.dockEl = $('#galleryDock');
    this.prevBtn = $('#galleryPrevBtn');
    this.nextBtn = $('#galleryNextBtn');
    this.stageHitEl = $('#galleryHitLayer');

    this.slHolo = $('#slGalleryHolo');
    this.slGlitter = $('#slGalleryGlitter');
    this.slGlare = $('#slGalleryGlare');
    this.valHolo = $('#valGalleryHolo');
    this.valGlitter = $('#valGalleryGlitter');
    this.valGlare = $('#valGalleryGlare');

    // 状态与弹簧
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
    this.panelLiftSpring = new SpringValue(0, 0.36, 0.20);
    this.panelOpen = false;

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

    this.panelToggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.sound.call('click');
      const collapsed = this.panelEl.classList.toggle('collapsed');
      this.panelOpen = !collapsed;
      this.panelLiftSpring.to = this.panelOpen ? 1 : 0;
      this.rootEl.classList.toggle('is-panel-open', this.panelOpen);
      this.panelToggleBtn.classList.toggle('active', this.panelOpen);
      this.panelToggleBtn.setAttribute('aria-expanded', String(this.panelOpen));
    });

    this.railToggleBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.sound.call('click');
      const isCollapsed = this.toolRailEl?.classList.toggle('collapsed');
      this.railToggleBtn.setAttribute('aria-expanded', String(!isCollapsed));
      if (isCollapsed && this.panelEl && !this.panelEl.classList.contains('collapsed')) {
        this.panelEl.classList.add('collapsed');
        this.panelOpen = false;
        this.panelLiftSpring.to = 0;
        this.rootEl.classList.remove('is-panel-open');
        this.panelToggleBtn?.classList.remove('active');
        this.panelToggleBtn?.setAttribute('aria-expanded', 'false');
      }
    });

    this.flipBackBtn.addEventListener('click', (e) => {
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

    this.variantGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-variant]');
      if (!btn) return;
      e.stopPropagation();
      this.sound.call('click');
      this.variantKey = btn.dataset.variant;
      const foilVariant = FOIL_VARIANTS.find((v) => v.key === this.variantKey) || null;
      this.cardView?.setFoilVariant(foilVariant);
      this._syncControlsUI();
    });

    const stopHudPtr = (e) => e.stopPropagation();
    this.rootEl.querySelector('.gallery-nav-left')?.addEventListener('pointerdown', stopHudPtr);
    this.rootEl.querySelector('.gallery-nav-right')?.addEventListener('pointerdown', stopHudPtr);

    this.voiceBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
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
      const def = this.unlockedDefs[this.activeIdx];
      if (!def) return;
      this.onToggleFavorite?.(def);
      this._buildDock();
      this._syncActiveCardMeta();
      this._syncControlsUI();
    });

    this.sublimateBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      const def = this.unlockedDefs[this.activeIdx];
      if (!def || this.variantKey === 'none') return;
      const ok = this.onSublimateFoil?.(def, this.variantKey);
      if (ok) {
        this._syncActiveCardMeta();
        this._syncControlsUI();
      }
    });

    const bindSlider = (input, outEl, key) => {
      input.addEventListener('input', () => {
        this[key] = parseFloat(input.value);
        outEl.textContent = `${Math.round(this[key] * 100)}%`;
        this.cardView?.setMaterialTuning({ holo: this.holo, glitter: this.glitter, glare: this.glare });
      });
    };
    bindSlider(this.slHolo, this.valHolo, 'holo');
    bindSlider(this.slGlitter, this.valGlitter, 'glitter');
    bindSlider(this.slGlare, this.valGlare, 'glare');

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
    this.flipBackBtn.classList.toggle('active', this.showBack);
    this.flipBackBtn.setAttribute('aria-pressed', String(this.showBack));

    const def = this.unlockedDefs[this.activeIdx];
    const activePack = this.getActivePack();
    const binderState = this.getBinderState();
    const rec = def ? binderState.owned[def.id] : null;
    const prof = this.getProfile?.();

    if (this.voiceBtn && def) {
      const voiceEntry = getCardVoiceEntry(def);
      this.voiceBtn.hidden = !voiceEntry;
      if (voiceEntry) {
        const vLabel = `播放${voiceEntry.speaker}角色语音`;
        this.voiceBtn.title = vLabel;
        this.voiceBtn.setAttribute('aria-label', vLabel);
        this.voiceBtn.innerHTML = `<span class="rail-btn-glyph" aria-hidden="true">♫</span><span class="rail-btn-text">角色语音</span>`;
      }
    }

    if (this.favBtn && def) {
      const isFav =
        prof?.favoriteCard?.packId === activePack.id &&
        prof?.favoriteCard?.cardId === def.id;
      this.favBtn.classList.toggle('is-fav', isFav);
      this.favBtn.setAttribute('aria-pressed', String(isFav));
      this.favBtn.setAttribute('aria-label', isFav ? '取消本命守护' : '设为本命守护');
      this.favBtn.innerHTML = `${isFav ? UI_ICONS.heartSolid : UI_ICONS.heart}<span class="rail-btn-text">${isFav ? '本命守护' : '设为本命'}</span>`;
    }
    this.panelToggleBtn?.setAttribute('aria-label', '光学调参');

    this.variantGroup.querySelectorAll('[data-variant]').forEach((btn) => {
      const vKey = btn.dataset.variant;
      const vObj = FOIL_VARIANTS.find((v) => v.key === vKey);
      const owned = vObj ? Boolean(rec?.foils?.includes(vObj.label)) : true;
      btn.classList.toggle('active', vKey === this.variantKey);
      btn.classList.toggle('owned-craft', owned && vKey !== 'none');
    });

    if (this.sublimateBtn && def) {
      if (this.variantKey === 'none') {
        this.sublimateBtn.hidden = true;
      } else {
        const vObj = FOIL_VARIANTS.find((v) => v.key === this.variantKey);
        const alreadyOwned = Boolean(vObj && rec?.foils?.includes(vObj.label));
        const cost = GAME_CONFIG.stardust.foilUpgradeCost;
        this.sublimateBtn.hidden = false;
        this.sublimateBtn.disabled = alreadyOwned;
        this.sublimateBtn.classList.toggle('owned', alreadyOwned);
        this.sublimateBtn.title = alreadyOwned
          ? `已永久点亮【${vObj.label}】`
          : `消耗 ${cost} 星尘永久点亮【${vObj?.label || '异画'}】`;
        this.sublimateBtn.innerHTML = alreadyOwned
          ? `<span>✓ 已点亮</span>`
          : `${getBuffIconSvg('stardust', 15)}<span>${cost}星尘</span>`;
      }
    }

    this.slHolo.value = String(this.holo);
    this.valHolo.textContent = `${Math.round(this.holo * 100)}%`;
    this.slGlitter.value = String(this.glitter);
    this.valGlitter.textContent = `${Math.round(this.glitter * 100)}%`;
    this.slGlare.value = String(this.glare);
    this.valGlare.textContent = `${Math.round(this.glare * 100)}%`;
  }

  _computeCardWidth() {
    // 移动端沉浸展台（无全局顶栏）：大幅放大主角 3D 卡占比（最高屏宽 ~76%）
    const isNarrow = this.vw <= 860;
    if (isNarrow) {
      const reserveV = 204; // 顶栏标题 96px + 底部胶片条 92px + 留白
      const availH = Math.max(210, (this.vh - reserveV) / 1.09);
      const availW = Math.max(190, this.vw * 0.76);
      return Math.min(310, availW, availH * CARD_ASPECT);
    }
    const reserveV = 360;
    const availH = Math.max(200, (this.vh - reserveV) / 1.09);
    const availW = Math.max(180, (this.vw - 72) * 0.68);
    return Math.min(316, availW, availH * CARD_ASPECT);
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
        return `<button
          type="button"
          class="gallery-dock-card rarity-${def.rarity}${isCur ? ' active' : ''}"
          data-idx="${idx}"
          title="NO. ${def.serial} · ${def.name}"
          style="--crop-y:${cropPct}"
        >
          <img src="${def.thumb}" alt="${def.name}" loading="lazy" decoding="async">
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
    this.panelOpen = false;
    this.panelEl?.classList.add('collapsed');
    this.rootEl.classList.remove('is-panel-open');
    this.panelToggleBtn?.classList.remove('active');
    this.panelToggleBtn?.setAttribute('aria-expanded', 'false');
    this.panelLiftSpring.x = this.panelLiftSpring.to = this.panelLiftSpring.v = 0;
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
    return true;
  }

  close() {
    if (!this.active) return;
    this.active = false;
    this.container.visible = false;
    this.rootEl.hidden = true;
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

    // 默认使用玩家已解锁的第一种异画工艺，同时允许在调参栏自由切换预览
    const firstFoilLabel = rec?.foils?.[0] || null;
    const matchedVariant = FOIL_VARIANTS.find((f) => f.label === firstFoilLabel) || null;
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

    const cardW = this._computeCardWidth();
    const activePack = this.getActivePack();
    this.cardView = new Card3DView(def, {
      foilVariant: matchedVariant,
      packBrand: activePack.brand,
      isCoarsePointer: this.isCoarsePointer,
      cardW,
      vw: this.vw,
      vh: this.vh,
      showBorderMist: false,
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

    this._syncActiveCardMeta();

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
  }

  _syncActiveCardMeta() {
    const def = this.unlockedDefs[this.activeIdx];
    if (!def) return;
    const binderState = this.getBinderState();
    const rec = binderState.owned[def.id];
    this.titleEl.textContent = def.name;
    this.titleEl.dataset.rarity = def.rarity;
    this.traitEl.textContent = def.trait;

    const countLabel = rec ? `已收录 ×${rec.count}` : '';
    const foilsLabel = rec?.foils?.length ? ` · ${rec.foils.join('/')}` : '';
    const liveSuffix = def.isLive ? ' · LIVE 实况' : '';
    this.metaEl.innerHTML = `${getRarityCrestSvg(def.rarity, 15)}<span>NO. ${def.serial} · ${def.rarityLabel}${liveSuffix}${foilsLabel}${countLabel ? ' · ' + countLabel : ''}</span>`;
    this.metaEl.dataset.rarity = def.rarity;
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
      this.panelLiftSpring.step(h);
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

    const isNarrow = this.vw <= 860;
    const liftT = isNarrow ? clamp(this.panelLiftSpring.x, 0, 1) : 0;
    const persp = 1400 / 1290;
    const baseCardW = this._computeCardWidth();
    const baseCardH = (baseCardW / CARD_ASPECT) * persp;

    // 移动端展开底部光学调参抽屉（~220px）时，自动将 3D 卡牌丝滑缩放上移至上半屏居中安全区，100% 无遮挡实时预览！
    let dynamicScale = this.scaleSpring.x;
    let baseCenterY = isNarrow ? 2 : -22;
    if (isNarrow && liftT > 0.002) {
      const topSafe = 94;
      const drawerH = Math.min(238, Math.max(206, this.vh * 0.31));
      const safeH = Math.max(180, this.vh - topSafe - drawerH - 16);
      const fitScale = clamp((safeH * 0.94) / Math.max(160, baseCardH), 0.56, 0.96);
      dynamicScale = this.scaleSpring.x * (1 + (fitScale - 1) * liftT);
      const targetScreenY = topSafe + safeH * 0.5;
      const liftedY = (targetScreenY - this.vh * 0.4) / persp - this.vh * 0.1;
      baseCenterY = baseCenterY * (1 - liftT) + liftedY * liftT;
    }

    const cardCenterY = baseCenterY + Math.sin(clockSec * 1.55) * (5 * (1 - liftT * 0.5)) * motion;
    const screenCardY = this.vh * 0.4 + (this.vh * 0.1 + cardCenterY) * persp;
    const cardH = baseCardH * dynamicScale;

    // 1. 呼吸光晕
    const breathe = 0.92 + 0.08 * Math.sin(clockSec * 1.4) * motion;
    this.auraMesh.position.set(this.vw * 0.5 + this.rotY.x * 0.9, screenCardY - this.rotX.x * 0.6);
    this.auraMesh.scale.set(breathe, breathe);
    const ac = this.auraShader.resources.glowUniforms.uniforms.uGlowColor;
    ac[0] = this.curAuraRgb[0];
    ac[1] = this.curAuraRgb[1];
    ac[2] = this.curAuraRgb[2];
    ac[3] = dayMix > 0.5 ? 0.24 : 0.36;

    // 2. 底部接触投影
    const floorY = Math.min(this.vh - (liftT > 0.2 ? 232 : 108), screenCardY + cardH * 0.54 + 14);
    const shScale = clamp(1 - Math.sin(clockSec * 1.55) * 0.05 * motion, 0.85, 1.15);
    this.shadowMesh.position.set(this.vw * 0.5 + this.rotY.x * 0.6, floorY);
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
