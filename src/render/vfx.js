/**
 * PixiJS GPU 粒子特效层（取代原项目独立的 2D Canvas 覆盖层）
 * 统一渲染：
 *   1. 高罕翻牌 / 爆包 / 欧皇觉醒三环扩散冲击波（Shock Rings）
 *   2. 撕口金属火花 / 摇包验包星火 / 翻牌四芒星爆发（Star Sparks）
 *   3. 袋口 3D 翻滚彩纸屑（含空气阻力、横摆与 3D 透视缩短翻转）
 */

import { Container, Graphics } from 'pixi.js';
import { RARITY_META } from '../cards-config.js';
import { clamp, DEG2RAD, PERSPECTIVE, pickOne, rand, stageToScreen, tearYAt } from '../physics.js';
import { RAINBOW_PALETTE } from './light-jet.js';
import { sampleEscalationCurve, sampleReleaseTail } from '../game/reveal-choreography.js';

function hexStrToInt(hex) {
  return parseInt(hex.replace('#', ''), 16);
}

function lerpColorInt(c0, c1, t) {
  const r0 = (c0 >> 16) & 255, g0 = (c0 >> 8) & 255, b0 = c0 & 255;
  const r1 = (c1 >> 16) & 255, g1 = (c1 >> 8) & 255, b1 = c1 & 255;
  const r = Math.round(r0 + (r1 - r0) * t);
  const g = Math.round(g0 + (g1 - g0) * t);
  const b = Math.round(b0 + (b1 - b0) * t);
  return (r << 16) | (g << 8) | b;
}

const ESCALATION_RING_COLORS = {
  rare: { main: 0x38bdf8, sub: 0xbae6fd },
  holo: { main: 0xa855f7, sub: 0xe9d5ff },
  ultra: { main: 0xffd454, sub: 0xfff4c2 },
  secret: { main: 0xff5cd6, sub: 0xffe28a },
  live: { main: 0x00f5d4, sub: 0xff66dc },
};

const STAR_BASE = [0, -7, 1.4, -1.4, 7, 0, 1.4, 1.4, 0, 7, -1.4, 1.4, -7, 0, -1.4, -1.4];
const CONF_STAR = [0, -6, 1.3, -1.3, 6, 0, 1.3, 1.3, 0, 6, -1.3, 1.3, -6, 0, -1.3, -1.3];

/** 摇包验包 · 6 阶稀有度专属双模式荧光/宝石微粒色表（暗房荧光 + 白昼高饱和宝石色防融入背景） */
export const PEEK_PIXEL_PALETTE = {
  common: {
    core: 0xe2e8f0, glow: 0x94a3b8, glowR: 4.0, label: '银白', hex: '#cbd5e1',
    dayCore: 0xf8fafc, dayRim: 0x334155, dayGlow: 0x475569,
  },
  rare: {
    core: 0x67e8f9, glow: 0x0ea5e9, glowR: 4.9, label: '冰蓝', hex: '#38bdf8',
    dayCore: 0xbae6fd, dayRim: 0x0369a1, dayGlow: 0x0284c7,
  },
  holo: {
    core: 0xd8b4fe, glow: 0x9333ea, glowR: 5.4, label: '星紫', hex: '#a855f7',
    dayCore: 0xf3e8ff, dayRim: 0x6d28d9, dayGlow: 0x7c3aed,
  },
  ultra: {
    core: 0xffe066, glow: 0xf59e0b, glowR: 5.8, label: '鎏金', hex: '#ffd454',
    dayCore: 0xfef9c3, dayRim: 0xb45309, dayGlow: 0xd97706,
  },
  secret: {
    core: 0xff7ae5, glow: 0xec4899, glowR: 6.2, label: '玫红', hex: '#ff5cd6',
    dayCore: 0xfce7f3, dayRim: 0xbe185d, dayGlow: 0xdb2777,
  },
  live: {
    core: 0x2effdf, glow: 0x00d9b8, glowR: 6.8, label: '极光翠', hex: '#00f5d4',
    dayCore: 0xccfbf1, dayRim: 0x0f766e, dayGlow: 0x0d9488,
  },
};

export const IP_BURST_PALETTES = {
  frieren: {
    rings: ['#4fd9a0', '#ffd34d', '#6cc8ff'],
    sparks: ['#ffffff', '#4fd9a0', '#ffd34d', '#6cc8ff', '#ff8ad4'],
    confetti: ['#4fd9a0', '#63f0cf', '#ffd34d', '#6cc8ff', '#a288ff', '#ff8ad4', '#ffffff'],
  },
  jjk: {
    rings: ['#a855f7', '#f43f5e', '#38bdf8'],
    sparks: ['#f8fafc', '#c084fc', '#f43f5e', '#38bdf8', '#818cf8'],
    confetti: ['#a855f7', '#f43f5e', '#38bdf8', '#c084fc', '#ef4444', '#6366f1', '#f8fafc'],
  },
  kny: {
    rings: ['#ef4444', '#f59e0b', '#06b6d4'],
    sparks: ['#fffbeb', '#f97316', '#facc15', '#06b6d4', '#ef4444', '#fb7185'],
    confetti: ['#ef4444', '#f97316', '#facc15', '#06b6d4', '#38bdf8', '#fb7185', '#fff7ed'],
  },
};

export class VfxRenderer {
  constructor(isCoarsePointer = false, prefersReducedMotion = false) {
    this.isCoarsePointer = isCoarsePointer;
    this.prefersReducedMotion = prefersReducedMotion;

    this.container = new Container();
    this.glowGfx = new Graphics();
    this.glowGfx.blendMode = 'add';
    this.solidGfx = new Graphics();
    this.container.addChild(this.glowGfx, this.solidGfx);

    // 翻卡跃迁连续背景光场层（置于卡牌后方，暗房加色柔光 + 白昼宝石色双层）
    this.bgContainer = new Container();
    this.bgSolidGfx = new Graphics();
    this.bgGlowGfx = new Graphics();
    this.bgGlowGfx.blendMode = 'add';
    this.bgContainer.addChild(this.bgSolidGfx, this.bgGlowGfx);
    this.cardMistParticles = [];
    this._mistSpawnAcc = 0;

    this.shockRings = [];
    this.sparkParticles = [];
    this.inwardMotes = [];
    this.flashBursts = [];
    this.peekPixelParticles = [];
    this.pendingTearEmitters = [];
    this._prevNotchLeft = null;
    this._prevNotchRight = null;
    this.confettiBits = [];
    this._polyScratch = new Array(16);
  }

  preloadConfettiPool(isGodPack = false, ipId = 'frieren') {
    this.confettiBits = [];
    this.confettiIpId = ipId || 'frieren';
    const count = this.isCoarsePointer ? 96 : isGodPack ? 210 : 168;
    const ipPal = IP_BURST_PALETTES[ipId]?.confetti || [...RAINBOW_PALETTE, '#ffffff'];
    const palette = isGodPack
      ? ['#ffd454', '#fff4b8', ipPal[0], ipPal[1], ipPal[3], '#ffffff']
      : ipPal;
    for (let i = 0; i < count; i++) {
      this.confettiBits.push({
        ipMode: this.confettiIpId,
        shapeIdx: i % 3,
        color: hexStrToInt(palette[i % palette.length]),
      });
    }
  }

  launchConfetti(vw, tearVertices) {
    this.confettiBits.forEach((bit, i) => {
      if (bit.age !== undefined) return;
      const lx = rand(6, 94);
      const termVel = 260 + 400 * Math.pow(Math.random(), 1.5);
      Object.assign(bit, {
        insidePouch: true,
        lx,
        ly: tearYAt(tearVertices, lx) + rand(1, 16),
        lz: rand(4.5, 7.0),
        upSpeed: rand(900, 2550),
        spreadAngle: ((lx - 50) / 50 + rand(-0.5, 0.5)) * clamp(vw / 1000, 0.5, 1),
        burstSpeed: rand(520, 2650),
        rot: rand(0, 360),
        spin: rand(-700, 700),
        dragCoeff: 2600 / (termVel * termVel),
        flutterAmp: rand(900, 2500),
        driftX: Math.sign(lx - 50) * rand(-180, 880),
        scale: rand(0.9, 1.85),
        phase: rand(0, Math.PI * 2),
        age: i < 48 ? 0 : -rand(0, 0.22),
        x: 0,
        y: 0,
        z: 0,
      });
    });
  }

  pushShockRing({ x, y, r0, r1, age = 0, life = 0.5, color = '#ffd454', width = 4 }) {
    if (this.prefersReducedMotion) return;
    this.shockRings.push({ x, y, r0, r1, age, life, color: hexStrToInt(color), width });
  }

  emitScreenSparks(
    sx,
    sy,
    {
      count = 12,
      colors = ['#ffffff'],
      speedMin = 120,
      speedMax = 420,
      gravity = 680,
      lifeMin = 0.28,
      lifeMax = 0.62,
      scaleMin = 0.55,
      scaleMax = 1.25,
    } = {}
  ) {
    if (this.prefersReducedMotion) return;
    const colorInts = colors.map(hexStrToInt);
    for (let i = 0; i < count; i++) {
      const ang = rand(0, Math.PI * 2);
      const spd = rand(speedMin, speedMax);
      this.sparkParticles.push({
        x: sx,
        y: sy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - rand(20, 90),
        gravity,
        age: 0,
        life: rand(lifeMin, lifeMax),
        scale: rand(scaleMin, scaleMax),
        rot: rand(0, Math.PI * 2),
        spin: rand(-8, 8),
        color: pickOne(colorInts),
      });
    }
  }

  /** 按下卡片 0.15s 下沉聚光：中性微粒由四周向卡心聚拢 + 向内收束蓄能环 */
  emitInwardCharge(sx, sy, cardW = 200, colorHex = '#f8f5e6', count = null) {
    if (this.prefersReducedMotion) return;
    const total = count ?? (this.isCoarsePointer ? 14 : 20);
    const colInt = hexStrToInt(colorHex);
    const outerR = Math.max(70, cardW * 0.82);

    // 向内压缩环（r0 > r1，营造“光往里收”的蓄力张力）
    this.pushShockRing({
      x: sx,
      y: sy,
      r0: outerR * 0.92,
      r1: outerR * 0.24,
      age: 0,
      life: 0.17,
      color: colorHex,
      width: 2.2,
    });

    for (let i = 0; i < total; i++) {
      const ang = (i / total) * Math.PI * 2 + rand(-0.22, 0.22);
      const dist = outerR * rand(0.72, 1.18);
      this.inwardMotes.push({
        cx: sx,
        cy: sy,
        x0: sx + Math.cos(ang) * dist,
        y0: sy + Math.sin(ang) * dist,
        age: -rand(0, 0.03),
        life: rand(0.14, 0.21),
        size: rand(1.4, 2.8),
        color: colInt,
      });
    }
  }

  /** 翻开前丝滑跃迁节点：叠入双环折射扩张光波与轻盈向上星尘（与连续蓄能光场完美合一，绝不闪断） */
  spawnEscalationPulse(sx, sy, cardW = 200, stageRarity = 'rare', stepIdx = 0) {
    if (this.prefersReducedMotion) return;
    const paletteMap = {
      rare: { main: '#38bdf8', sub: '#bae6fd' },
      holo: { main: '#a855f7', sub: '#e9d5ff' },
      ultra: { main: '#ffd454', sub: '#fff4c2' },
      secret: { main: '#ff5cd6', sub: '#ffe28a' },
      live: { main: '#00f5d4', sub: '#ff66dc' },
    };
    const pal = paletteMap[stageRarity] || paletteMap.rare;
    const baseR = Math.max(72, cardW * (0.64 + stepIdx * 0.13));

    // 主折射光环 + 延迟 55ms 的细丝余波环，营造波澜层叠的破阶跃迁感
    this.pushShockRing({
      x: sx,
      y: sy,
      r0: baseR * 0.34,
      r1: baseR * (1.36 + stepIdx * 0.18),
      age: 0,
      life: 0.38,
      color: pal.main,
      width: 2.3 + stepIdx * 0.42,
    });
    if (stepIdx >= 1 || stageRarity === 'ultra' || stageRarity === 'secret' || stageRarity === 'live') {
      this.pushShockRing({
        x: sx,
        y: sy,
        r0: baseR * 0.24,
        r1: baseR * (1.58 + stepIdx * 0.2),
        age: -0.055,
        life: 0.42,
        color: pal.sub,
        width: 1.5 + stepIdx * 0.25,
      });
    }
    this.emitScreenSparks(sx, sy, {
      count: this.isCoarsePointer ? 7 + stepIdx * 2 : 11 + stepIdx * 3,
      colors: [pal.main, pal.sub, '#ffffff'],
      speedMin: 68,
      speedMax: 205 + stepIdx * 48,
      gravity: -55,
      lifeMin: 0.26,
      lifeMax: 0.48,
      scaleMin: 0.42,
      scaleMax: 0.84 + stepIdx * 0.11,
    });
  }

  spawnFlipBurst(cardObj, packW, vw, vh) {
    if (this.prefersReducedMotion) return;
    const rarity = cardObj.def.rarity;
    const [sx, sy, persp] = stageToScreen(cardObj.pose.x.x, cardObj.pose.y.x, cardObj.pose.z.x + 24, vw, vh);
    const baseRadius = packW * 0.34 * persp;

    // 高等级卡出卡瞬间：精准爆出对应稀有度耀眼光芒并在 ~0.22s 内干脆收住，绝不糊挡原画！
    const burstMap = {
      rare: { col: '#38bdf8', core: '#e0f7ff', r: baseRadius * 1.35, life: 0.20, alpha: 0.42, cross: false },
      holo: { col: '#a855f7', core: '#f3e8ff', r: baseRadius * 1.65, life: 0.22, alpha: 0.58, cross: true },
      ultra: { col: '#ffd454', core: '#fff9d6', r: baseRadius * 2.05, life: 0.25, alpha: 0.72, cross: true },
      secret: { col: '#ff5cd6', core: '#fff0b8', r: baseRadius * 2.35, life: 0.28, alpha: 0.82, cross: true },
      live: { col: '#00f5d4', core: '#ffffff', r: baseRadius * 2.65, life: 0.30, alpha: 0.88, cross: true },
    };
    const bCfg = burstMap[rarity];
    if (bCfg) {
      this.flashBursts.push({
        x: sx,
        y: sy,
        rMax: bCfg.r,
        age: 0,
        peakAt: 0.045,
        life: bCfg.life,
        color: hexStrToInt(bCfg.col),
        coreColor: hexStrToInt(bCfg.core),
        alpha: bCfg.alpha,
        withCross: bCfg.cross,
      });
    }

    if (rarity === 'live') {
      ['#00f5d4', '#ff5cd6', '#ffd454', '#72b6ff'].forEach((col, i) => {
        this.pushShockRing({
          x: sx,
          y: sy,
          r0: baseRadius * 0.32,
          r1: baseRadius * (2.55 + i * 0.42),
          age: -i * 0.042,
          life: 0.48,
          color: col,
          width: 4.8 - i * 0.75,
        });
      });
      this.emitScreenSparks(sx, sy, {
        count: this.isCoarsePointer ? 36 : 62,
        colors: ['#00f5d4', '#75ffe8', '#ff66dc', '#ffd454', '#a98cff', '#ffffff'],
        speedMin: 220,
        speedMax: 740,
        gravity: 480,
        lifeMin: 0.36,
        lifeMax: 0.72,
        scaleMin: 0.82,
        scaleMax: 1.68,
      });
    } else if (rarity === 'secret') {
      ['#ff5cd6', '#ffd454', '#5ce6ff'].forEach((col, i) => {
        this.pushShockRing({
          x: sx,
          y: sy,
          r0: baseRadius * 0.35,
          r1: baseRadius * (2.35 + i * 0.4),
          age: -i * 0.045,
          life: 0.44,
          color: col,
          width: 4.4 - i * 0.8,
        });
      });
      this.emitScreenSparks(sx, sy, {
        count: this.isCoarsePointer ? 30 : 50,
        colors: ['#ffd454', '#ff66dc', '#5ce6ff', '#ffffff', '#a98cff'],
        speedMin: 190,
        speedMax: 660,
        gravity: 520,
        lifeMin: 0.34,
        lifeMax: 0.66,
        scaleMin: 0.75,
        scaleMax: 1.55,
      });
    } else if (rarity === 'ultra') {
      ['#ffd454', '#ffffff'].forEach((col, i) => {
        this.pushShockRing({
          x: sx,
          y: sy,
          r0: baseRadius * 0.35,
          r1: baseRadius * (2.05 + i * 0.32),
          age: -i * 0.04,
          life: 0.38,
          color: col,
          width: 4.0 - i,
        });
      });
      this.emitScreenSparks(sx, sy, {
        count: this.isCoarsePointer ? 22 : 36,
        colors: ['#ffd454', '#fff3b0', '#ff9e44', '#ffffff'],
        speedMin: 170,
        speedMax: 540,
        gravity: 560,
        lifeMin: 0.3,
        lifeMax: 0.58,
        scaleMin: 0.68,
        scaleMax: 1.38,
      });
    } else if (rarity === 'holo') {
      ['#c084fc', '#8b5cf6'].forEach((col, i) => {
        this.pushShockRing({
          x: sx,
          y: sy,
          r0: baseRadius * 0.35,
          r1: baseRadius * (1.75 + i * 0.28),
          age: -i * 0.038,
          life: 0.34,
          color: col,
          width: 3.4 - i * 0.6,
        });
      });
      this.emitScreenSparks(sx, sy, {
        count: this.isCoarsePointer ? 16 : 26,
        colors: ['#d8b4fe', '#a855f7', '#818cf8', '#ffffff'],
        speedMin: 140,
        speedMax: 440,
        gravity: 580,
        lifeMin: 0.26,
        lifeMax: 0.52,
        scaleMin: 0.6,
        scaleMax: 1.24,
      });
    } else if (rarity === 'rare') {
      this.pushShockRing({ x: sx, y: sy, r0: baseRadius * 0.32, r1: baseRadius * 1.48, age: 0, life: 0.30, color: '#38bdf8', width: 2.5 });
      this.emitScreenSparks(sx, sy, {
        count: this.isCoarsePointer ? 10 : 16,
        colors: ['#7dd3fc', '#38bdf8', '#ffffff'],
        speedMin: 100,
        speedMax: 300,
        gravity: 600,
        lifeMin: 0.24,
        lifeMax: 0.44,
        scaleMin: 0.52,
        scaleMax: 0.96,
      });
    } else {
      // Common：极简克制的象牙微尘脉冲，直接利落
      this.pushShockRing({ x: sx, y: sy, r0: baseRadius * 0.28, r1: baseRadius * 1.05, age: 0, life: 0.22, color: '#d8ccb8', width: 1.2 });
      this.emitScreenSparks(sx, sy, {
        count: cardObj.foilVariant ? 12 : 4,
        colors: cardObj.foilVariant ? ['#b8f2ff', '#ffe0a8', '#ffffff'] : ['#e8dfd0', '#cfc4b4'],
        speedMin: 55,
        speedMax: 160,
        gravity: 520,
        lifeMin: 0.18,
        lifeMax: 0.32,
        scaleMin: 0.36,
        scaleMax: 0.62,
      });
    }
  }

  /**
   * 摇包验包 · 实时追踪移动卡包撕裂线左右两端的 1×1 荧光像素微粒发射器
   * - 按包内 5 张卡的实际稀有度分别配色：每张卡固定逸出 20 颗，5 张合计 100 颗
   * - 在摇包晃动全过程（0~0.36s）逐帧按卡包当前实时 3D 矩阵计算左右撕口坐标，确保粒子源点紧跟包体晃动
   */
  emitTearEndPixelParticles(entries = [], tearVertices) {
    if (this.prefersReducedMotion || !entries.length) return;
    const leftNotchY = tearVertices ? tearYAt(tearVertices, 1) : 11.8;
    const rightNotchY = tearVertices ? tearYAt(tearVertices, 99) : 11.8;
    const PARTICLES_PER_CARD = 20;

    for (let cIdx = 0; cIdx < entries.length; cIdx++) {
      const rarity = entries[cIdx]?.def?.rarity || 'common';
      this._queueRarityTearParticles(rarity, PARTICLES_PER_CARD, leftNotchY, rightNotchY, 0.36);
    }
  }

  /** 开发核查工具专用：单测某一稀有度 20 颗 1×1 荧光像素微粒 */
  emitSingleRarityTestParticles(rarity = 'rare', tearVertices) {
    if (this.prefersReducedMotion) return;
    const leftNotchY = tearVertices ? tearYAt(tearVertices, 1) : 11.8;
    const rightNotchY = tearVertices ? tearYAt(tearVertices, 99) : 11.8;
    this._queueRarityTearParticles(rarity, 20, leftNotchY, rightNotchY, 0.28);
  }

  _queueRarityTearParticles(rarity, count, leftNotchY, rightNotchY, spanSec) {
    const style = PEEK_PIXEL_PALETTE[rarity] || PEEK_PIXEL_PALETTE.common;
    for (let i = 0; i < count; i++) {
      const isLeft = i < count / 2;
      this.pendingTearEmitters.push({
        delay: rand(0, spanSec),
        isLeft,
        lx: isLeft ? rand(0.4, 2.5) : rand(97.5, 99.6),
        ly: (isLeft ? leftNotchY : rightNotchY) + rand(-1.5, 1.5),
        style,
      });
    }
  }

  clearPendingTearEmitters() {
    this.pendingTearEmitters.length = 0;
    this._prevNotchLeft = null;
    this._prevNotchRight = null;
  }

  /** 等级徽章「叮」点亮瞬间：6 阶强分化视效（I 轻盈微光 -> III 紫晶双环 -> IV 鎏金星芒 -> V/VI 多环巨星闪耀） */
  spawnBadgeIgnite(sx, sy, rarity = 'common') {
    if (this.prefersReducedMotion) return;
    const rank = RARITY_META[rarity]?.rank || 1;
    const palettes = {
      live: ['#00f5d4', '#ff66dc', '#ffe58f', '#ffffff'],
      secret: ['#ffe28a', '#ff66dc', '#6ae4ff', '#ffffff'],
      ultra: ['#ffd454', '#fff2b0', '#ffaa2e', '#ffffff'],
      holo: ['#d8b4fe', '#a855f7', '#f3e8ff', '#ffffff'],
      rare: ['#7dd3fc', '#38bdf8', '#e0f7ff', '#ffffff'],
      common: ['#ffffff', '#ece5d8', '#cdd9ea'],
    };
    const colors = palettes[rarity] || palettes.common;

    this.pushShockRing({
      x: sx,
      y: sy,
      r0: 4,
      r1: rank === 1 ? 18 : 24 + rank * 5.2,
      age: 0,
      life: 0.26 + rank * 0.035,
      color: colors[0],
      width: 1.4 + rank * 0.36,
    });

    if (rank >= 3) {
      this.pushShockRing({
        x: sx,
        y: sy,
        r0: 3,
        r1: 32 + rank * 6.5,
        age: -0.035,
        life: 0.34 + rank * 0.03,
        color: colors[1] || '#ffffff',
        width: 1.3 + rank * 0.22,
      });
    }

    if (rank >= 6) {
      this.pushShockRing({
        x: sx,
        y: sy,
        r0: 5,
        r1: 74,
        age: -0.075,
        life: 0.52,
        color: colors[2] || '#ffe58f',
        width: 2.0,
      });
    }

    if (rank >= 4) {
      this.flashBursts.push({
        x: sx,
        y: sy,
        rMax: 24 + rank * 7.5,
        age: 0,
        peakAt: 0.04,
        life: 0.26 + (rank - 4) * 0.05,
        color: hexStrToInt(colors[0]),
        coreColor: 0xffffff,
        alpha: 0.52 + (rank - 4) * 0.14,
        withCross: true,
      });
    }

    const sparkCountMap = { 1: 3, 2: 6, 3: 10, 4: 15, 5: 20, 6: 26 };
    const baseCount = Math.max(3, Math.round((sparkCountMap[rank] || 6) * (this.isCoarsePointer ? 0.8 : 1)));
    this.emitScreenSparks(sx, sy, {
      count: baseCount,
      colors,
      speedMin: 36 + rank * 6,
      speedMax: 105 + rank * 28,
      gravity: 110,
      lifeMin: 0.2 + rank * 0.02,
      lifeMax: 0.34 + rank * 0.055,
      scaleMin: 0.28 + rank * 0.04,
      scaleMax: 0.48 + rank * 0.11,
    });
  }

  _drawTransformedStar(gfx, baseVerts, sx, sy, scaleX, scaleY, cosR, sinR, color, alpha) {
    const out = this._polyScratch;
    for (let i = 0; i < 16; i += 2) {
      const px = baseVerts[i] * scaleX;
      const py = baseVerts[i + 1] * scaleY;
      out[i] = sx + px * cosR - py * sinR;
      out[i + 1] = sy + px * sinR + py * cosR;
    }
    gfx.poly(out, true).fill({ color, alpha });
  }

  clearCardMist() {
    this.cardMistParticles.length = 0;
    this.bgSolidGfx.clear();
    this.bgGlowGfx.clear();
  }

  _stepCardBorderMist(escalatingCards = [], clockSec = 0, dayMix = 0) {
    this.cardMistParticles.length = 0;
    this.bgSolidGfx.clear();
    this.bgGlowGfx.clear();
    if (this.prefersReducedMotion || !escalatingCards || !escalatingCards.length) return;
    const dMix = clamp(dayMix, 0, 1);

    // 连续丝滑多阶跃迁背景光场 + 翻面释放余辉（与卡背/音频严格共用同一时间曲线，零断档零跳色）
    for (const ec of escalatingCards) {
      let mainCol = 0x38bdf8;
      let subCol = 0xbae6fd;
      let baseR = Math.max(76, (ec.w || 200) * 0.78);
      let alpha = 0;
      let rayStrength = 0;
      let orbitStrength = 0;
      let u = 0;

      if (ec.chargeState) {
        const esc = sampleEscalationCurve(ec.chargeState, clockSec);
        if (!esc) continue;
        u = esc.u;
        mainCol = lerpColorInt(esc.p0.mainInt, esc.p1.mainInt, esc.blend);
        subCol = lerpColorInt(esc.p0.subInt, esc.p1.subInt, esc.blend);
        const growth = 0.64 + 0.86 * Math.pow(u, 0.72) + esc.breakPulse * 0.22 + esc.climaxWindow * 0.18;
        const breath = 0.96 + 0.04 * Math.sin(clockSec * 14);
        baseR *= growth * breath;
        alpha = clamp(esc.surge * 0.56, 0, 0.84);
        rayStrength = clamp((u - 0.14) / 0.86, 0, 1) * (0.65 + esc.breakPulse * 0.5 + esc.climaxWindow * 0.4);
        orbitStrength = clamp(esc.surge * 0.85, 0, 1);
      } else if (ec.releaseState) {
        const rel = sampleReleaseTail(ec.releaseState, clockSec);
        if (!rel) continue;
        u = 1;
        mainCol = rel.pal.mainInt;
        subCol = rel.pal.subInt;
        baseR *= 1.52 * rel.expand;
        alpha = rel.fade * 0.74;
        rayStrength = rel.fade * 0.95;
        orbitStrength = rel.fade * 0.55;
      } else {
        // 兼容降级路径
        const stages = ec.stages?.length ? ec.stages : ['rare'];
        u = clamp(ec.progress || 0, 0, 1);
        const p0 = ESCALATION_RING_COLORS[stages[0]] || ESCALATION_RING_COLORS.rare;
        mainCol = p0.main;
        subCol = p0.sub;
        baseR *= 0.66 + 0.8 * u;
        alpha = 0.35 + 0.35 * u;
        rayStrength = u;
      }

      if (alpha <= 0.006) continue;

      // 白昼展厅额外铺一层柔和宝石色光晕底（避免加色模式在浅底发白）
      if (dMix > 0.08) {
        const dayMain = lerpColorInt(mainCol, 0x0f172a, 0.22);
        this.bgSolidGfx.circle(ec.sx, ec.sy, baseR * 1.24).fill({ color: dayMain, alpha: alpha * 0.16 * dMix });
        this.bgSolidGfx.circle(ec.sx, ec.sy, baseR * 0.82).fill({ color: dayMain, alpha: alpha * 0.24 * dMix });
        this.bgSolidGfx.circle(ec.sx, ec.sy, baseR * 0.98).stroke({ color: dayMain, alpha: alpha * 0.42 * dMix, width: 2.2 });
      }

      // 四层柔羽径向光场（从外羽化雾光平滑过渡至白热核心）
      const glowScale = 1 - dMix * 0.45;
      this.bgGlowGfx.circle(ec.sx, ec.sy, baseR * 1.55).fill({ color: mainCol, alpha: alpha * 0.16 * glowScale });
      this.bgGlowGfx.circle(ec.sx, ec.sy, baseR * 1.06).fill({ color: mainCol, alpha: alpha * 0.34 * glowScale });
      this.bgGlowGfx.circle(ec.sx, ec.sy, baseR * 0.62).fill({ color: subCol, alpha: alpha * 0.48 * glowScale });
      this.bgGlowGfx.circle(ec.sx, ec.sy, baseR * 0.28).fill({ color: 0xffffff, alpha: Math.min(0.88, alpha * 0.72 * glowScale) });

      // 细密折射能量环
      this.bgGlowGfx
        .circle(ec.sx, ec.sy, baseR * 0.92)
        .stroke({ color: subCol, alpha: alpha * 0.48 * glowScale, width: 1.8 });

      // 双层反向慢旋棱镜星芒（更修长通透）
      if (rayStrength > 0.02) {
        const rayAlpha = rayStrength * alpha * 0.72 * glowScale;
        const rotA = clockSec * 0.72;
        const rotB = -clockSec * 0.46 + 0.785;
        const arm = baseR * 1.46;
        const thin = Math.max(2.2, baseR * 0.072);
        this._drawTransformedStar(this.bgGlowGfx, STAR_BASE, ec.sx, ec.sy, arm / 7, thin / 1.4, Math.cos(rotA), Math.sin(rotA), subCol, rayAlpha);
        this._drawTransformedStar(this.bgGlowGfx, STAR_BASE, ec.sx, ec.sy, thin / 1.4, arm / 7, Math.cos(rotA), Math.sin(rotA), mainCol, rayAlpha * 0.9);
        this._drawTransformedStar(this.bgGlowGfx, STAR_BASE, ec.sx, ec.sy, (arm * 0.76) / 7, (thin * 0.75) / 1.4, Math.cos(rotB), Math.sin(rotB), 0xffffff, rayAlpha * 0.52);
      }

      // 环绕卡缘向心旋卷的流光星尘微粒
      if (orbitStrength > 0.08) {
        const moteCount = this.isCoarsePointer ? 6 : 10;
        for (let m = 0; m < moteCount; m++) {
          const ang = clockSec * (1.85 + (m % 3) * 0.45) + (m * Math.PI * 2) / moteCount;
          const rad = baseR * (0.72 + 0.34 * Math.sin(clockSec * 3.2 + m * 1.7)) * (1.06 - u * 0.24);
          const mx = ec.sx + Math.cos(ang) * rad * 0.88;
          const my = ec.sy + Math.sin(ang) * rad * 1.08;
          const mr = 2.0 + (m % 3) * 0.9;
          const mAlpha = orbitStrength * alpha * (0.65 + 0.35 * Math.sin(clockSec * 5 + m));
          const col = m % 2 === 0 ? subCol : mainCol;
          this.bgGlowGfx.circle(mx, my, mr * 2.2).fill({ color: col, alpha: mAlpha * 0.36 * glowScale });
          this.bgGlowGfx.circle(mx, my, mr * 0.9).fill({ color: 0xffffff, alpha: Math.min(0.95, mAlpha * 0.92 * glowScale) });
          if (dMix > 0.15) {
            this.bgSolidGfx.circle(mx, my, mr * 1.15).fill({ color: lerpColorInt(col, 0x0f172a, 0.25), alpha: mAlpha * 0.65 * dMix });
          }
        }
      }
    }
  }

  step({ dt, vw, vh, packH, tearVertices, packLocalToStage, clockSec = 0, escalatingCards = [], dayMix = 0 }) {
    const dMix = clamp(dayMix, 0, 1);
    this._stepCardBorderMist(escalatingCards, clockSec, dMix);
    this.glowGfx.clear();
    this.solidGfx.clear();

    // 0.5 瞬爆并快速收住的高阶光闪（出卡瞬间爆亮 -> 急收归零不挡画）
    if (this.flashBursts.length) {
      let writeIdx = 0;
      for (let i = 0; i < this.flashBursts.length; i++) {
        const fb = this.flashBursts[i];
        fb.age += dt;
        if (fb.age < 0) {
          this.flashBursts[writeIdx++] = fb;
          continue;
        }
        if (fb.age >= fb.life) continue;

        let env = 0;
        let radScale = 1;
        if (fb.age <= fb.peakAt) {
          const u = fb.age / Math.max(0.001, fb.peakAt);
          env = 1 - Math.pow(1 - u, 2.2);
          radScale = 0.28 + 0.72 * env;
        } else {
          const u = (fb.age - fb.peakAt) / Math.max(0.001, fb.life - fb.peakAt);
          env = Math.pow(1 - u, 2.4);
          // 爆出后向内疾速收住（1.0 -> 0.18）
          radScale = 1.0 - 0.82 * Math.pow(u, 0.75);
        }

        const r = Math.max(4, fb.rMax * radScale);
        const a = fb.alpha * env;
        this.glowGfx.circle(fb.x, fb.y, r).fill({ color: fb.color, alpha: a * 0.34 });
        this.glowGfx.circle(fb.x, fb.y, r * 0.54).fill({ color: fb.color, alpha: a * 0.56 });
        this.glowGfx.circle(fb.x, fb.y, r * 0.24).fill({ color: fb.coreColor, alpha: Math.min(1, a * 0.92) });

        if (fb.withCross) {
          const arm = r * 1.12;
          const thin = Math.max(1.8, r * 0.08);
          this._drawTransformedStar(this.glowGfx, STAR_BASE, fb.x, fb.y, arm / 7, thin / 1.4, 1, 0, fb.coreColor, a * 0.85);
          this._drawTransformedStar(this.glowGfx, STAR_BASE, fb.x, fb.y, thin / 1.4, arm / 7, 1, 0, fb.color, a * 0.72);
        }

        this.flashBursts[writeIdx++] = fb;
      }
      this.flashBursts.length = writeIdx;
    }

    // 0.7 按下 0.15s 向卡心收束的蓄能光粒
    if (this.inwardMotes.length) {
      let writeIdx = 0;
      for (let i = 0; i < this.inwardMotes.length; i++) {
        const m = this.inwardMotes[i];
        m.age += dt;
        if (m.age < 0) {
          this.inwardMotes[writeIdx++] = m;
          continue;
        }
        if (m.age >= m.life) continue;
        const u = m.age / m.life;
        const easeIn = u * u * u;
        const x = m.x0 + (m.cx - m.x0) * easeIn;
        const y = m.y0 + (m.cy - m.y0) * easeIn;
        const prevU = Math.max(0, u - 0.16);
        const prevEase = prevU * prevU * prevU;
        const px = m.x0 + (m.cx - m.x0) * prevEase;
        const py = m.y0 + (m.cy - m.y0) * prevEase;
        const alpha = Math.sin(u * Math.PI) * 0.92;
        this.glowGfx.moveTo(px, py).lineTo(x, y).stroke({ color: m.color, alpha: alpha * 0.65, width: m.size * 1.15 });
        this.glowGfx.circle(x, y, m.size * (1 - u * 0.35)).fill({ color: 0xffffff, alpha });
        if (dMix > 0.15) {
          this.solidGfx.moveTo(px, py).lineTo(x, y).stroke({ color: m.color, alpha: alpha * 0.55 * dMix, width: m.size * 1.1 });
        }
        this.inwardMotes[writeIdx++] = m;
      }
      this.inwardMotes.length = writeIdx;
    }

    // 1. 扩散冲击波光环
    if (this.shockRings.length) {
      let writeIdx = 0;
      for (let i = 0; i < this.shockRings.length; i++) {
        const ring = this.shockRings[i];
        ring.age += dt;
        if (ring.age < 0) {
          this.shockRings[writeIdx++] = ring;
          continue;
        }
        const u = ring.age / ring.life;
        if (u >= 1) continue;

        const ease = 1 - Math.pow(1 - u, 3);
        const r = ring.r0 + (ring.r1 - ring.r0) * ease;
        const alpha = Math.pow(1 - u, 1.6) * 0.92;
        const lineW = Math.max(0.6, ring.width * (1 - u * 0.7));

        if (dMix < 0.95) {
          const darkA = alpha * (1 - dMix * 0.7);
          this.glowGfx.circle(ring.x, ring.y, r).stroke({ color: ring.color, alpha: darkA * 0.38, width: lineW * 2.6 });
          this.glowGfx.circle(ring.x, ring.y, r).stroke({ color: ring.color, alpha: darkA, width: lineW });
        }
        if (dMix > 0.1) {
          const dayRingCol = lerpColorInt(ring.color, 0x0f172a, 0.28);
          this.solidGfx.circle(ring.x, ring.y, r).stroke({ color: dayRingCol, alpha: alpha * 0.78 * dMix, width: lineW * 1.35 });
        }
        this.shockRings[writeIdx++] = ring;
      }
      this.shockRings.length = writeIdx;
    }

    // 2. 四芒星火花粒子
    if (this.sparkParticles.length) {
      let writeIdx = 0;
      for (let i = 0; i < this.sparkParticles.length; i++) {
        const sp = this.sparkParticles[i];
        sp.age += dt;
        if (sp.age < 0) {
          this.sparkParticles[writeIdx++] = sp;
          continue;
        }
        if (sp.age >= sp.life) continue;
        sp.vy += sp.gravity * dt;
        sp.vx *= 1 - Math.min(0.9, 2.4 * dt);
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.rot += sp.spin * dt;

        const u = sp.age / sp.life;
        const k = sp.scale * (1 - u * 0.65);
        const alpha = Math.pow(1 - u, 1.25);
        const cosR = Math.cos(sp.rot);
        const sinR = Math.sin(sp.rot);
        if (dMix < 0.95) {
          this._drawTransformedStar(this.glowGfx, STAR_BASE, sp.x, sp.y, k, k, cosR, sinR, sp.color, alpha * (1 - dMix * 0.65));
        }
        if (dMix > 0.1) {
          const daySparkCol = lerpColorInt(sp.color, 0x0f172a, 0.34);
          this._drawTransformedStar(this.solidGfx, STAR_BASE, sp.x, sp.y, k * 1.12, k * 1.12, cosR, sinR, daySparkCol, alpha * 0.88 * dMix);
        }
        this.sparkParticles[writeIdx++] = sp;
      }
      this.sparkParticles.length = writeIdx;
    }

    // 2.4 实时追踪移动/晃动卡包撕口两端，逐帧在当前最新 3D 位置生成待逸出粒子
    if (this.pendingTearEmitters.length && packLocalToStage) {
      const safeDt = Math.max(0.004, dt);
      const lY = tearVertices ? tearYAt(tearVertices, 1) : 11.8;
      const rY = tearVertices ? tearYAt(tearVertices, 99) : 11.8;
      const curL = stageToScreen(...packLocalToStage(1.2, lY, 10), vw, vh);
      const curR = stageToScreen(...packLocalToStage(98.8, rY, 10), vw, vh);
      const lvX = this._prevNotchLeft ? clamp((curL[0] - this._prevNotchLeft[0]) / safeDt, -520, 520) : 0;
      const lvY = this._prevNotchLeft ? clamp((curL[1] - this._prevNotchLeft[1]) / safeDt, -420, 420) : 0;
      const rvX = this._prevNotchRight ? clamp((curR[0] - this._prevNotchRight[0]) / safeDt, -520, 520) : 0;
      const rvY = this._prevNotchRight ? clamp((curR[1] - this._prevNotchRight[1]) / safeDt, -420, 420) : 0;
      this._prevNotchLeft = curL;
      this._prevNotchRight = curR;

      let pWrite = 0;
      for (let i = 0; i < this.pendingTearEmitters.length; i++) {
        const em = this.pendingTearEmitters[i];
        em.delay -= dt;
        if (em.delay > 0) {
          this.pendingTearEmitters[pWrite++] = em;
          continue;
        }
        const [wx, wy, wz] = packLocalToStage(em.lx, em.ly, 10);
        const [sx, sy] = stageToScreen(wx, wy, wz, vw, vh);
        const spreadAngle = rand(-0.66, 0.66);
        const ang = em.isLeft ? Math.PI + spreadAngle : spreadAngle;
        const speed = rand(46, 205);
        const inheritVx = (em.isLeft ? lvX : rvX) * 0.14;
        const inheritVy = (em.isLeft ? lvY : rvY) * 0.14;

        this.peekPixelParticles.push({
          x: sx,
          y: sy,
          vx: Math.cos(ang) * speed + inheritVx,
          vy: Math.sin(ang) * speed - rand(4, 22) + inheritVy,
          driftY: rand(-18, 14),
          age: 0,
          life: rand(0.62, 1.22),
          coreColor: em.style.core,
          glowColor: em.style.glow,
          dayCoreColor: em.style.dayCore ?? em.style.core,
          dayRimColor: em.style.dayRim ?? em.style.glow,
          dayGlowColor: em.style.dayGlow ?? em.style.glow,
          glowR: em.style.glowR * rand(0.85, 1.18),
          twinklePhase: rand(0, Math.PI * 2),
        });
      }
      this.pendingTearEmitters.length = pWrite;
    } else {
      this._prevNotchLeft = null;
      this._prevNotchRight = null;
    }

    // 2.5 摇包验包荧光/宝石微粒（撕口两端左右逸出；白昼模式自动切换高饱和深描边宝石粒子确保清晰度）
    if (this.peekPixelParticles.length) {
      let writeIdx = 0;
      for (let i = 0; i < this.peekPixelParticles.length; i++) {
        const p = this.peekPixelParticles[i];
        p.age += dt;
        if (p.age < 0) {
          this.peekPixelParticles[writeIdx++] = p;
          continue;
        }
        if (p.age >= p.life) continue;

        const damp = 1 - Math.min(0.88, 1.85 * dt);
        p.vx *= damp;
        p.vy = p.vy * damp + p.driftY * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;

        const u = p.age / p.life;
        const fadeIn = Math.min(1, u / 0.1);
        const fadeOut = Math.pow(1 - u, 1.35);
        const twinkle = 0.78 + 0.22 * Math.sin(clockSec * 15 + p.twinklePhase);
        const alpha = fadeIn * fadeOut * twinkle;
        const glowScale = 1 - u * 0.28;

        // 暗房模式：加法荧光晕 + 锐利中心星点
        if (dMix < 0.96) {
          const darkW = 1 - dMix * 0.88;
          this.glowGfx.circle(p.x, p.y, p.glowR * glowScale).fill({ color: p.glowColor, alpha: alpha * 0.28 * darkW });
          this.glowGfx.circle(p.x, p.y, p.glowR * 0.44 * glowScale).fill({ color: p.coreColor, alpha: alpha * 0.62 * darkW });
          const px = Math.round(p.x) - 0.5;
          const py = Math.round(p.y) - 0.5;
          this.solidGfx.rect(px, py, 1, 1).fill({ color: 0xffffff, alpha: Math.min(1, alpha * 1.15 * darkW) });
          this.glowGfx.rect(px, py, 1, 1).fill({ color: p.coreColor, alpha: alpha * darkW });
        }

        // 白昼模式：正常混合高饱和宝石微粒（饱和色晕 + 深色宝石轮廓 + 亮心高光），在明亮天光展台上依然一目了然
        if (dMix > 0.04) {
          const dayR = p.glowR * glowScale;
          this.solidGfx.circle(p.x, p.y, dayR * 1.18).fill({ color: p.dayGlowColor, alpha: alpha * 0.30 * dMix });
          this.solidGfx.circle(p.x, p.y, Math.max(2.1, dayR * 0.52)).fill({ color: p.dayRimColor, alpha: Math.min(1, alpha * 0.94 * dMix) });
          this.solidGfx.circle(p.x, p.y, Math.max(1.15, dayR * 0.26)).fill({ color: p.dayCoreColor, alpha: Math.min(1, alpha * 0.96 * dMix) });
        }

        this.peekPixelParticles[writeIdx++] = p;
      }
      this.peekPixelParticles.length = writeIdx;
    }

    // 3. 3D 翻滚彩纸屑
    if (this.confettiBits.length) {
      const originX = vw * 0.5;
      const originY = vh * 0.4;
      let writeIdx = 0;
      for (let i = 0; i < this.confettiBits.length; i++) {
        const b = this.confettiBits[i];
        if (b.age === undefined) {
          this.confettiBits[writeIdx++] = b;
          continue;
        }
        b.age += dt;
        if (b.age < 0) {
          this.confettiBits[writeIdx++] = b;
          continue;
        }
        if (b.insidePouch) {
          b.ly -= ((b.upSpeed * dt) / packH) * 100;
          b.rot += b.spin * dt;
          if (b.ly > tearYAt(tearVertices, b.lx)) {
            this.confettiBits[writeIdx++] = b;
            continue;
          }
          [b.x, b.y, b.z] = packLocalToStage(b.lx, b.ly, b.lz);
          b.insidePouch = false;
          b.age = 0;
          b.rot0 = b.rot;
          b.vx = Math.sin(b.spreadAngle) * b.burstSpeed;
          b.vy = -Math.cos(b.spreadAngle) * b.burstSpeed;
          b.vz = rand(0, 160);
        }

        const grav = b.ipMode === 'frieren' ? 1650 : b.ipMode === 'kny' && b.shapeIdx === 0 ? 1150 : 2450;
        b.z += b.vz * dt;
        b.vy += grav * dt;
        b.vx += (Math.sin(b.phase) * b.flutterAmp + b.driftX) * dt;

        const speed = Math.hypot(b.vx, b.vy);
        const dragFactor = 1 / (1 + b.dragCoeff * Math.min(1, 0.06 + b.age / 0.45) * speed * dt);
        const tumbleRate = 0.35 + speed / 800;

        b.vx *= dragFactor;
        b.vy *= dragFactor;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.rot += b.spin * tumbleRate * dt;
        b.phase += 7 * tumbleRate * dt;

        if (b.y >= vh * 0.5 + 48) continue;

        const persp = PERSPECTIVE / Math.max(200, PERSPECTIVE - b.z);
        const k = persp * b.scale;
        const sx = originX + b.x * persp;
        const sy = originY + (vh * 0.1 + b.y) * persp;
        const cr = Math.cos(b.rot * DEG2RAD);
        const sr = Math.sin(b.rot * DEG2RAD);
        const foreshorten = Math.cos((b.rot - b.rot0) * 0.7 * DEG2RAD);

        if (b.ipMode === 'jjk') {
          if (b.shapeIdx === 0) {
            // 咒术回战 · 飘飞封印咒符纸条（米白符纸 + 中央绯红咒纹竖道）
            const hw = 2.6 * k;
            const hh = 8.4 * k * Math.max(0.32, Math.abs(foreshorten));
            const c0x = -hw * cr - -hh * sr, c0y = -hw * sr + -hh * cr;
            const c1x = hw * cr - -hh * sr,  c1y = hw * sr + -hh * cr;
            const c2x = hw * cr - hh * sr,   c2y = hw * sr + hh * cr;
            const c3x = -hw * cr - hh * sr,  c3y = -hw * sr + hh * cr;
            this.solidGfx
              .poly([sx + c0x, sy + c0y, sx + c1x, sy + c1y, sx + c2x, sy + c2y, sx + c3x, sy + c3y], true)
              .fill({ color: 0xf4ead5, alpha: 0.94 });
            this.solidGfx
              .moveTo(sx - sr * hh * 0.65, sy + cr * hh * 0.65)
              .lineTo(sx + sr * hh * 0.65, sy - cr * hh * 0.65)
              .stroke({ color: 0xe11d48, alpha: 0.9, width: Math.max(1, 1.3 * k) });
          } else {
            // 咒力尖锐暗紫/绯红菱形晶体碎片 + 辉光边
            const hw = 3.2 * k;
            const hh = 7.4 * k * Math.max(0.3, Math.abs(foreshorten));
            const pts = [
              sx - sr * hh, sy + cr * hh,
              sx + cr * hw, sy + sr * hw,
              sx + sr * hh, sy - cr * hh,
              sx - cr * hw, sy - sr * hw,
            ];
            this.solidGfx.poly(pts, true).fill({ color: b.shapeIdx === 1 ? 0x160a26 : b.color, alpha: 0.94 });
            this.glowGfx.poly(pts, true).stroke({ color: b.color, alpha: 0.72, width: 1.4 });
          }
        } else if (b.ipMode === 'kny') {
          if (b.shapeIdx === 0) {
            // 鬼灭之刃 · 炽热火星余烬（发光火芯）
            const r = Math.max(1.4, 3.1 * k);
            this.glowGfx.circle(sx, sy, r * 2.2).fill({ color: 0xf97316, alpha: 0.38 });
            this.glowGfx.circle(sx, sy, r).fill({ color: 0xfef08a, alpha: 0.95 });
          } else if (b.shapeIdx === 1) {
            // 浮世绘水滴浪沫（晶莹冰蓝水珠）
            const r = Math.max(1.5, 3.5 * k);
            this.solidGfx.ellipse(sx, sy, r * 0.75, r * 1.25).fill({ color: 0x38bdf8, alpha: 0.88 });
            this.glowGfx.circle(sx, sy - r * 0.25, r * 0.45).fill({ color: 0xf0f9ff, alpha: 0.9 });
          } else {
            // 紫藤/樱色落瓣（微弯花瓣）
            const rx = Math.max(1.2, 4.8 * k);
            const ry = Math.max(0.9, Math.abs(3.0 * k * foreshorten));
            this.solidGfx.ellipse(sx, sy, rx, ry).fill({ color: 0xfb7185, alpha: 0.92 });
            this.glowGfx.ellipse(sx, sy, rx * 0.65, ry * 0.65).fill({ color: 0xffedd5, alpha: 0.4 });
          }
        } else {
          // 葬送的芙莉莲 · 苍月草发光花瓣 + 四芒星辉微尘
          if (b.shapeIdx === 0 || b.shapeIdx === 1) {
            const hw = 4.6 * k;
            const hh = 2.8 * k * Math.max(0.32, Math.abs(foreshorten));
            const pts = [
              sx - cr * hw, sy - sr * hw,
              sx - sr * hh, sy + cr * hh,
              sx + cr * hw * 1.2, sy + sr * hw * 1.2,
              sx + sr * hh, sy - cr * hh,
            ];
            const petalCol = b.shapeIdx === 0 ? 0x67d8ff : 0xa5f3fc;
            this.solidGfx.poly(pts, true).fill({ color: petalCol, alpha: 0.92 });
            this.glowGfx.circle(sx, sy, Math.max(1.8, 3.8 * k)).fill({ color: b.color, alpha: 0.28 });
          } else {
            this._drawTransformedStar(this.glowGfx, CONF_STAR, sx, sy, k * 1.05, k * foreshorten * 1.05, cr, sr, 0xffe8a3, 0.95);
          }
        }
        this.confettiBits[writeIdx++] = b;
      }
      this.confettiBits.length = writeIdx;
    }
  }
}
