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
      ['#5ce6ff', '#a896ff'].forEach((col, i) => {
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
        colors: ['#5ce6ff', '#a896ff', '#75ffe8', '#ffffff'],
        speedMin: 140,
        speedMax: 460,
        gravity: 580,
        lifeMin: 0.34,
        lifeMax: 0.68,
        scaleMin: 0.65,
        scaleMax: 1.32,
      });
    } else if (rarity === 'rare') {
      this.pushShockRing({ x: sx, y: sy, r0: baseRadius * 0.32, r1: baseRadius * 1.55, age: 0, life: 0.38, color: '#9c8cff', width: 2.6 });
      this.emitScreenSparks(sx, sy, {
        count: this.isCoarsePointer ? 12 : 18,
        colors: ['#b5a8ff', '#7c6bff', '#ffffff'],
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
