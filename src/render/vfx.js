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

function hexStrToInt(hex) {
  return parseInt(hex.replace('#', ''), 16);
}

const STAR_BASE = [0, -7, 1.4, -1.4, 7, 0, 1.4, 1.4, 0, 7, -1.4, 1.4, -7, 0, -1.4, -1.4];
const CONF_STAR = [0, -6, 1.3, -1.3, 6, 0, 1.3, 1.3, 0, 6, -1.3, 1.3, -6, 0, -1.3, -1.3];

/** 摇包验包 · 6 阶稀有度专属 1x1 像素核心 + 周围荧光色表（Tier II 稀有=冰蓝，Tier III 全息=星紫） */
export const PEEK_PIXEL_PALETTE = {
  common: { core: 0xe2e8f0, glow: 0x94a3b8, glowR: 4.0, label: '银白', hex: '#cbd5e1' },
  rare: { core: 0x67e8f9, glow: 0x0ea5e9, glowR: 4.9, label: '冰蓝', hex: '#38bdf8' },
  holo: { core: 0xd8b4fe, glow: 0x9333ea, glowR: 5.4, label: '星紫', hex: '#a855f7' },
  ultra: { core: 0xffe066, glow: 0xf59e0b, glowR: 5.8, label: '鎏金', hex: '#ffd454' },
  secret: { core: 0xff7ae5, glow: 0xec4899, glowR: 6.2, label: '玫红', hex: '#ff5cd6' },
  live: { core: 0x2effdf, glow: 0x00d9b8, glowR: 6.8, label: '极光翠', hex: '#00f5d4' },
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

    // 每张高等级卡专属 3D 边框迷雾光粒子层（置于卡牌图层后方，无全屏大光束，每张高阶卡各自环绕独立迷雾粒子）
    this.bgContainer = new Container();
    this.bgGlowGfx = new Graphics();
    this.bgGlowGfx.blendMode = 'add';
    this.bgContainer.addChild(this.bgGlowGfx);
    this.cardMistParticles = [];
    this._mistSpawnAcc = 0;

    this.shockRings = [];
    this.sparkParticles = [];
    this.peekPixelParticles = [];
    this.pendingTearEmitters = [];
    this._prevNotchLeft = null;
    this._prevNotchRight = null;
    this.confettiBits = [];
    this._polyScratch = new Array(16);
  }

  preloadConfettiPool(isGodPack = false) {
    this.confettiBits = [];
    const count = this.isCoarsePointer ? 120 : isGodPack ? 260 : 210;
    const palette = isGodPack
      ? ['#ffd454', '#fff4b8', '#ff66dc', '#5ce6ff', '#a288ff', '#ffffff']
      : [...RAINBOW_PALETTE, '#ffffff'];
    for (let i = 0; i < count; i++) {
      this.confettiBits.push({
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

  spawnFlipBurst(cardObj, packW, vw, vh) {
    if (this.prefersReducedMotion) return;
    const rarity = cardObj.def.rarity;
    const meta = RARITY_META[rarity];

    const [sx, sy, persp] = stageToScreen(cardObj.pose.x.x, cardObj.pose.y.x, cardObj.pose.z.x + 24, vw, vh);
    const baseRadius = packW * 0.34 * persp;

    if (rarity === 'live') {
      ['#00f5d4', '#ff5cd6', '#ffd454', '#72b6ff'].forEach((col, i) => {
        this.pushShockRing({
          x: sx,
          y: sy,
          r0: baseRadius * 0.32,
          r1: baseRadius * (2.75 + i * 0.48),
          age: -i * 0.052,
          life: 0.66,
          color: col,
          width: 5.0 - i * 0.75,
        });
      });
      this.emitScreenSparks(sx, sy, {
        count: this.isCoarsePointer ? 42 : 72,
        colors: ['#00f5d4', '#75ffe8', '#ff66dc', '#ffd454', '#a98cff', '#ffffff'],
        speedMin: 210,
        speedMax: 740,
        gravity: 480,
        lifeMin: 0.48,
        lifeMax: 0.96,
        scaleMin: 0.85,
        scaleMax: 1.78,
      });
    } else if (rarity === 'secret') {
      ['#ff5cd6', '#ffd454', '#5ce6ff'].forEach((col, i) => {
        this.pushShockRing({
          x: sx,
          y: sy,
          r0: baseRadius * 0.35,
          r1: baseRadius * (2.5 + i * 0.45),
          age: -i * 0.055,
          life: 0.58,
          color: col,
          width: 4.5 - i * 0.8,
        });
      });
      this.emitScreenSparks(sx, sy, {
        count: this.isCoarsePointer ? 34 : 58,
        colors: ['#ffd454', '#ff66dc', '#5ce6ff', '#ffffff', '#a98cff'],
        speedMin: 180,
        speedMax: 660,
        gravity: 520,
        lifeMin: 0.42,
        lifeMax: 0.88,
        scaleMin: 0.8,
        scaleMax: 1.65,
      });
    } else if (rarity === 'ultra') {
      ['#ffd454', '#ffffff'].forEach((col, i) => {
        this.pushShockRing({
          x: sx,
          y: sy,
          r0: baseRadius * 0.35,
          r1: baseRadius * (2.15 + i * 0.35),
          age: -i * 0.05,
          life: 0.5,
          color: col,
          width: 4 - i,
        });
      });
      this.emitScreenSparks(sx, sy, {
        count: this.isCoarsePointer ? 24 : 40,
        colors: ['#ffd454', '#fff3b0', '#ff9e44', '#ffffff'],
        speedMin: 160,
        speedMax: 540,
        gravity: 560,
        lifeMin: 0.36,
        lifeMax: 0.75,
        scaleMin: 0.7,
        scaleMax: 1.45,
      });
    } else if (rarity === 'holo') {
      ['#c084fc', '#8b5cf6'].forEach((col, i) => {
        this.pushShockRing({
          x: sx,
          y: sy,
          r0: baseRadius * 0.35,
          r1: baseRadius * (1.85 + i * 0.32),
          age: -i * 0.045,
          life: 0.46,
          color: col,
          width: 3.4 - i * 0.6,
        });
      });
      this.emitScreenSparks(sx, sy, {
        count: this.isCoarsePointer ? 18 : 30,
        colors: ['#d8b4fe', '#a855f7', '#818cf8', '#ffffff'],
        speedMin: 140,
        speedMax: 460,
        gravity: 580,
        lifeMin: 0.34,
        lifeMax: 0.68,
        scaleMin: 0.65,
        scaleMax: 1.32,
      });
    } else if (rarity === 'rare') {
      this.pushShockRing({ x: sx, y: sy, r0: baseRadius * 0.32, r1: baseRadius * 1.55, age: 0, life: 0.38, color: '#38bdf8', width: 2.6 });
      this.emitScreenSparks(sx, sy, {
        count: this.isCoarsePointer ? 12 : 18,
        colors: ['#7dd3fc', '#38bdf8', '#ffffff'],
        speedMin: 100,
        speedMax: 320,
        gravity: 600,
        lifeMin: 0.28,
        lifeMax: 0.54,
        scaleMin: 0.55,
        scaleMax: 1.05,
      });
    } else {
      // Common：克制温和的象牙微尘脉冲，与高罕形成鲜明层级落差
      this.pushShockRing({ x: sx, y: sy, r0: baseRadius * 0.28, r1: baseRadius * 1.15, age: 0, life: 0.3, color: '#d8ccb8', width: 1.4 });
      this.emitScreenSparks(sx, sy, {
        count: cardObj.foilVariant ? 14 : 6,
        colors: cardObj.foilVariant ? ['#b8f2ff', '#ffe0a8', '#ffffff'] : ['#e8dfd0', '#cfc4b4'],
        speedMin: 60,
        speedMax: 190,
        gravity: 520,
        lifeMin: 0.22,
        lifeMax: 0.42,
        scaleMin: 0.4,
        scaleMax: 0.72,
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

  /** 等级徽章「叮」点亮瞬间：精准落于徽章屏幕坐标的轻盈圣光环 + 四芒星细闪 */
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
      r0: 5,
      r1: 26 + rank * 3.5,
      age: 0,
      life: 0.34 + rank * 0.02,
      color: colors[0],
      width: 2.0 + rank * 0.25,
    });

    if (rank >= 4) {
      this.pushShockRing({
        x: sx,
        y: sy,
        r0: 4,
        r1: 38 + rank * 4,
        age: -0.04,
        life: 0.42,
        color: colors[1] || '#ffffff',
        width: 1.6,
      });
    }

    const baseCount = this.isCoarsePointer ? 5 + rank : 7 + rank * 2;
    this.emitScreenSparks(sx, sy, {
      count: baseCount,
      colors,
      speedMin: 46,
      speedMax: 135 + rank * 18,
      gravity: 120,
      lifeMin: 0.24,
      lifeMax: 0.44 + rank * 0.035,
      scaleMin: 0.34,
      scaleMax: 0.64 + rank * 0.06,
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
    this.bgGlowGfx.clear();
  }

  _stepCardBorderMist() {
    // 抽卡结果的每卡独立微粒流光与向外羽化光雾已由 Card3DView 的 3D 着色器精准渲染，
    // 此处保持背景层纯净，不再生成大小不一、上下漂移闪烁的 2D 颗粒。
    this.cardMistParticles.length = 0;
    this.bgGlowGfx.clear();
  }

  step({ dt, vw, vh, packH, tearVertices, packLocalToStage, clockSec = 0 }) {
    this._stepCardBorderMist();
    this.glowGfx.clear();
    this.solidGfx.clear();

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

        this.glowGfx.circle(ring.x, ring.y, r).stroke({ color: ring.color, alpha: alpha * 0.38, width: lineW * 2.6 });
        this.glowGfx.circle(ring.x, ring.y, r).stroke({ color: ring.color, alpha, width: lineW });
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
        this._drawTransformedStar(this.glowGfx, STAR_BASE, sp.x, sp.y, k, k, Math.cos(sp.rot), Math.sin(sp.rot), sp.color, alpha);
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
          glowR: em.style.glowR * rand(0.85, 1.18),
          twinklePhase: rand(0, Math.PI * 2),
        });
      }
      this.pendingTearEmitters.length = pWrite;
    } else {
      this._prevNotchLeft = null;
      this._prevNotchRight = null;
    }

    // 2.5 摇包验包 1×1 像素荧光微粒（撕口两端左右逸出）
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

        // 外圈柔和荧光晕 + 内圈高饱和荧光 + 中心锐利 1x1 像素点
        this.glowGfx.circle(p.x, p.y, p.glowR * glowScale).fill({ color: p.glowColor, alpha: alpha * 0.28 });
        this.glowGfx.circle(p.x, p.y, p.glowR * 0.44 * glowScale).fill({ color: p.coreColor, alpha: alpha * 0.62 });
        const px = Math.round(p.x) - 0.5;
        const py = Math.round(p.y) - 0.5;
        this.solidGfx.rect(px, py, 1, 1).fill({ color: 0xffffff, alpha: Math.min(1, alpha * 1.15) });
        this.glowGfx.rect(px, py, 1, 1).fill({ color: p.coreColor, alpha });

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

        b.z += b.vz * dt;
        b.vy += 2600 * dt;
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

        if (b.shapeIdx === 0) {
          const rx = Math.max(0.8, 4.4 * k);
          const ry = Math.max(0.6, Math.abs(4.4 * k * foreshorten));
          this.solidGfx.ellipse(sx, sy, rx, ry).fill({ color: b.color, alpha: 0.96 });
        } else if (b.shapeIdx === 1) {
          const hw = 3.4 * k;
          const hh = 6.0 * k * foreshorten;
          const c0x = -hw * cr - -hh * sr, c0y = -hw * sr + -hh * cr;
          const c1x = hw * cr - -hh * sr,  c1y = hw * sr + -hh * cr;
          const c2x = hw * cr - hh * sr,   c2y = hw * sr + hh * cr;
          const c3x = -hw * cr - hh * sr,  c3y = -hw * sr + hh * cr;
          this.solidGfx
            .poly([sx + c0x, sy + c0y, sx + c1x, sy + c1y, sx + c2x, sy + c2y, sx + c3x, sy + c3y], true)
            .fill({ color: b.color, alpha: 0.96 });
        } else {
          this._drawTransformedStar(this.solidGfx, CONF_STAR, sx, sy, k, k * foreshorten, cr, sr, b.color, 0.96);
        }
        this.confettiBits[writeIdx++] = b;
      }
      this.confettiBits.length = writeIdx;
    }
  }
}
