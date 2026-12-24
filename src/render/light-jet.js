/**
 * 多 IP 专属开包动效 PixiJS WebGL 渲染器（彻底摆脱单一彩虹喷流）
 * - frieren（葬送的芙莉莲）：苍月星穹极光轻纱 + 旋转双环六芒星魔法阵 + 上浮苍月草四瓣光花
 * - jjk（咒术回战）：领域展开暗紫空间裂隙 + 高频黑闪（红黑/霓紫）锯齿闪电弧 + 爆包奇点十字空间斩
 * - kny（鬼灭之刃）：水之呼吸浮世绘涡流浪涛 × 日之呼吸金红炎浪 + 爆包巨型新月火刃斩击弧光
 */

import { Container, Graphics } from 'pixi.js';
import {
  clamp,
  m4Identity,
  m4RotateX,
  m4RotateY,
  m4RotateZ,
  m4Scale,
  m4TransformPoint,
  m4Translate,
  rand,
  SpringValue,
  stageToScreen,
  TEAR_BASE_Y,
  TEAR_MAX_Y,
} from '../physics.js';

export const RAINBOW_PALETTE = [
  '#4fd9a0',
  '#63f0cf',
  '#ffd34d',
  '#6cc8ff',
  '#a288ff',
  '#ff8ad4',
  '#38e8b0',
];

export const IP_JET_PALETTES = {
  frieren: ['#56e3b6', '#8be9fd', '#ffe58f', '#c4b5fd', '#7dd3fc', '#a7f3d0'],
  jjk: ['#7c3aed', '#a855f7', '#f43f5e', '#1e1038', '#ec4899', '#38bdf8'],
  kny: ['#ef4444', '#f97316', '#facc15', '#06b6d4', '#38bdf8', '#fb7185'],
};

const STREAM_COUNT = 16;
const JET_ORIGIN_Y = 107.5;
const JET_TIP = 36;

function hexStrToInt(hex) {
  return parseInt(hex.replace('#', ''), 16);
}

function drawFourPetalFlower(gfx, sx, sy, r, rot, color, alpha) {
  const petals = 4;
  for (let i = 0; i < petals; i++) {
    const a = rot + (i * Math.PI) / 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const px = sx + ca * r * 0.62;
    const py = sy + sa * r * 0.62;
    const nx = -sa * r * 0.34;
    const ny = ca * r * 0.34;
    const tipX = sx + ca * r * 1.25;
    const tipY = sy + sa * r * 1.25;
    gfx
      .poly([sx, sy, px + nx, py + ny, tipX, tipY, px - nx, py - ny], true)
      .fill({ color, alpha });
  }
  gfx.circle(sx, sy, Math.max(1.2, r * 0.24)).fill({ color: 0xfff8dc, alpha: Math.min(1, alpha * 1.1) });
}

function drawPolygonRing(gfx, cx, cy, r, sides, rot, color, alpha, width) {
  const pts = [];
  for (let i = 0; i < sides; i++) {
    const a = rot + (i * Math.PI * 2) / sides;
    pts.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  gfx.poly(pts, true).stroke({ color, alpha, width });
}

export class LightJetRenderer {
  constructor(isCoarsePointer = false, prefersReducedMotion = false) {
    this.isCoarsePointer = isCoarsePointer;
    this.prefersReducedMotion = prefersReducedMotion;
    this.jetStep = isCoarsePointer ? 5.2 : 3.8;

    this.container = new Container();
    this.bloomGfx = new Graphics();
    this.bloomGfx.blendMode = 'add';
    this.mainGfx = new Graphics();
    this.moteGfx = new Graphics();
    this.moteGfx.blendMode = 'add';
    this.container.addChild(this.bloomGfx, this.mainGfx, this.moteGfx);

    this.ipId = 'frieren';
    this.edges = [];
    this.streams = [];
    this.motes = [];
    this.bolts = [];
    this.jetReach = 120;
    this.jetDrained = false;
    this.jetStartY = 62.5;
    this.jetRadius0 = 45;

    this.packW = 265;
    this.packH = 420;
    this.vw = 1280;
    this.vh = 720;

    this._anchorMat = m4Identity();
    this._pt3 = [0, 0, 0];
  }

  init(vw, vh, packW, packH, ipId = 'frieren') {
    this.vw = vw;
    this.vh = vh;
    this.packW = packW;
    this.packH = packH;
    this.ipId = ipId || 'frieren';
    this.jetDrained = false;

    const palette = IP_JET_PALETTES[this.ipId] || RAINBOW_PALETTE;
    const unit = packW / 100;
    this.jetStartY = 62.5 + (((TEAR_MAX_Y - TEAR_BASE_Y) / 100) * packH) / unit;
    this.jetRadius0 = JET_ORIGIN_Y - this.jetStartY;

    this.edges = Array.from({ length: STREAM_COUNT + 1 }, (_, j) => {
      const ox = 4 + (92 * j) / STREAM_COUNT;
      const x = 50 + ((ox - 50) * this.jetRadius0) / 45;
      const angle = Math.atan2(x - 50, this.jetRadius0) + rand(-0.02, 0.02);
      return {
        ox,
        x,
        ux: Math.sin(angle),
        uy: -Math.cos(angle),
        phase: j * 0.52 + rand(-0.18, 0.18),
        r: Math.hypot(x - 50, this.jetRadius0),
      };
    });

    this.streams = Array.from({ length: STREAM_COUNT }, (_, j) => {
      const r = (this.edges[j].r + this.edges[j + 1].r) / 2;
      const isLeftHalf = j < STREAM_COUNT / 2;
      let hexStr = palette[j % palette.length];
      if (this.ipId === 'kny') {
        // 鬼灭之刃：左半水之呼吸（沧蓝/碧青），右半日之呼吸（烈红/赤橙/金焰）
        const waterPal = ['#0284c7', '#06b6d4', '#38bdf8', '#7dd3fc'];
        const firePal = ['#dc2626', '#f97316', '#facc15', '#fb7185'];
        hexStr = isLeftHalf ? waterPal[j % waterPal.length] : firePal[j % firePal.length];
      }
      return {
        midX: (this.edges[j].ox + this.edges[j + 1].ox) / 2,
        r,
        maxLen: 0,
        color: hexStrToInt(hexStr),
        isLeftHalf,
        active: false,
        len: 0,
        growth: new SpringValue(0, 0.42, this.prefersReducedMotion ? 0 : 0.32),
      };
    });

    const moteCount = this.isCoarsePointer ? 16 : 24;
    this.motes = Array.from({ length: moteCount }, (_, idx) => ({
      bandIdx: -1,
      u: Math.random(),
      v: rand(0.15, 0.85),
      speed: rand(0.32, 0.65),
      radius: rand(3.2, 6.4),
      rot: rand(0, Math.PI * 2),
      spin: rand(-2.4, 2.4),
      side: idx % 2 === 0 ? -1 : 1,
      seed: Math.random() * 100,
    }));

    // 咒术回战专用黑闪雷电分支种子
    this.bolts = Array.from({ length: this.isCoarsePointer ? 6 : 9 }, (_, i) => ({
      angle: -Math.PI * 0.88 + (i / 8) * Math.PI * 0.76 + rand(-0.08, 0.08),
      lenScale: rand(0.75, 1.35),
      seed: i * 17.3 + rand(0, 10),
      crimson: i % 2 === 0,
    }));

    this.resize(vw, vh, packW, packH);
    this.clear();
  }

  resize(vw, vh, packW, packH) {
    this.vw = vw;
    this.vh = vh;
    this.packW = packW;
    this.packH = packH;

    const unit = packW / 100;
    const topRoom = 2.5 + (vh * 0.5 - packH * (0.5 - TEAR_BASE_Y / 100)) / unit;
    this.jetReach = this.prefersReducedMotion
      ? 45 + topRoom * 0.55
      : (45 + topRoom) * Math.hypot(47 / 45, 1) + JET_TIP + 16;
    for (const s of this.streams) s.maxLen = this.jetReach - s.r;
  }

  clear() {
    this.bloomGfx.clear();
    this.mainGfx.clear();
    this.moteGfx.clear();
    this.container.visible = false;
  }

  getSprings() {
    return this.streams.map((s) => s.growth);
  }

  boostActive(deltaV) {
    for (const s of this.streams) {
      if (s.active) s.growth.v += deltaV;
    }
  }

  _jetToScreen(jx, jy) {
    const unit = this.packW / 100;
    const lx = (jx - 50) * unit;
    const topLocalY = (0.105 - 0.5) * this.packH - this.packW * 0.6;
    const ly = topLocalY + jy * unit;
    m4TransformPoint(this._anchorMat, lx, ly, -6, this._pt3);
    const [sx, sy] = stageToScreen(this._pt3[0], this._pt3[1], this._pt3[2], this.vw, this.vh);
    return [sx, sy];
  }

  step({ dt, clockSec, stageState, openedAtSec, tearState, jetAnchorFrozen, packPoseX, opacity, stageShakeX, stageShakeY }) {
    if (opacity <= 0.004 || !this.streams.length) {
      this.clear();
      return;
    }
    this.container.visible = true;

    const M = m4Identity(this._anchorMat);
    m4Translate(M, packPoseX + stageShakeX, jetAnchorFrozen.y + stageShakeY, 0);
    m4RotateX(M, jetAnchorFrozen.rx);
    m4RotateY(M, jetAnchorFrozen.ry);
    m4RotateZ(M, jetAnchorFrozen.rz);
    m4Scale(M, 1 + 0.03 * jetAnchorFrozen.sq, 1 - 0.06 * jetAnchorFrozen.sq, 1);

    const animT = this.prefersReducedMotion ? 0 : clockSec;
    const tearP = clamp(tearState.p.x, 0, 1);
    const tipX = tearState.dir > 0 ? tearP * 100 : 100 - tearP * 100;
    const released = !this.prefersReducedMotion && (stageState === 'open' || stageState === 'spread');
    const elapsed = Math.max(0, clockSec - openedAtSec);

    for (const s of this.streams) {
      if (stageState === 'idle' && tearP > 0 && (tearState.dir > 0 ? s.midX < tipX : s.midX > tipX)) {
        s.active = true;
      }
      s.growth.to = s.active ? 1 : 0;
      s.len = s.maxLen * Math.max(0, s.growth.x);
    }

    this.bloomGfx.clear();
    this.mainGfx.clear();
    this.moteGfx.clear();

    const drainFade = released ? clamp(1 - (elapsed - 0.56) / 0.42, 0, 1) : 1;
    const masterAlpha = opacity * drainFade;
    if (masterAlpha <= 0.005) {
      this.jetDrained = released && elapsed > 0.98;
      return;
    }

    const [cx, cy] = this._jetToScreen(50, this.jetStartY - 4);
    const [leftX, leftY] = this._jetToScreen(6, this.jetStartY);
    const [rightX, rightY] = this._jetToScreen(94, this.jetStartY);
    const mouthW = Math.max(80, Math.hypot(rightX - leftX, rightY - leftY));

    if (this.ipId === 'jjk') {
      this._renderJjkDomainRift({ dt, animT, tearP, released, elapsed, masterAlpha, cx, cy, leftX, leftY, rightX, rightY, mouthW });
    } else if (this.ipId === 'kny') {
      this._renderKnyBreathingSlash({ dt, animT, tearP, released, elapsed, masterAlpha, cx, cy, leftX, leftY, rightX, rightY, mouthW });
    } else {
      this._renderFrierenArcaneBloom({ dt, animT, tearP, released, elapsed, masterAlpha, cx, cy, leftX, leftY, rightX, rightY, mouthW });
    }

    this.jetDrained = released && elapsed > 0.98;
  }

  /* =========================================================================
   * IP 1：葬送的芙莉莲 — 苍月星穹极光轻纱 + 旋转六芒星魔法阵 + 上浮苍月草光花
   * ========================================================================= */
  _renderFrierenArcaneBloom({ dt, animT, tearP, released, elapsed, masterAlpha, cx, cy, mouthW }) {
    const openPower = released ? clamp(1 + elapsed * 1.4, 1, 2.1) : 0.35 + tearP * 0.85;
    const auraR = mouthW * (0.48 + (released ? Math.min(1.15, elapsed * 2.1) : tearP * 0.48));

    // 1. 袋口柔光苍月极光轻纱（优雅低饱和羽化光幕，绝非生硬彩虹条）
    const veilColors = [0x4fd9a0, 0x7dd3fc, 0xffe58f, 0xc4b5fd];
    for (let v = 0; v < 4; v++) {
      const sway = Math.sin(animT * 1.6 + v * 1.4) * mouthW * 0.14;
      const vh = mouthW * (0.75 + v * 0.24) * openPower;
      const vw = mouthW * (0.58 - v * 0.08);
      const vx = cx + (v - 1.5) * mouthW * 0.14 + sway * 0.5;
      const poly = [
        vx - vw * 0.35, cy + 4,
        vx + vw * 0.35, cy + 4,
        vx + vw * 0.62 + sway, cy - vh,
        vx - vw * 0.62 + sway, cy - vh * 0.92,
      ];
      this.bloomGfx.poly(poly, true).fill({ color: veilColors[v], alpha: 0.14 * masterAlpha });
    }

    // 2. 旋转苍月星盘双环六芒星魔法阵（随撕开浮现、爆包瞬间向天空盛放展开！）
    const circleY = cy - mouthW * (released ? 0.32 + Math.min(0.65, elapsed * 1.25) : 0.22 + tearP * 0.16);
    const circleR = auraR * (released ? 0.62 : 0.42);
    const rotA = animT * 1.1 + (released ? elapsed * 2.6 : 0);
    const rotB = -rotA * 0.72;
    const ringAlpha = masterAlpha * (released ? clamp(1 - elapsed * 0.95, 0, 1) : 0.35 + tearP * 0.65);

    if (ringAlpha > 0.02 && circleR > 12) {
      // 柔和圣光晕底
      this.bloomGfx.circle(cx, circleY, circleR * 1.15).fill({ color: 0x56e3b6, alpha: ringAlpha * 0.16 });
      this.bloomGfx.circle(cx, circleY, circleR * 0.68).fill({ color: 0xffe8a3, alpha: ringAlpha * 0.18 });
      // 外双环 + 内六芒星
      this.bloomGfx.circle(cx, circleY, circleR).stroke({ color: 0xffe58f, alpha: ringAlpha * 0.82, width: 2.0 });
      this.bloomGfx.circle(cx, circleY, circleR * 0.86).stroke({ color: 0x7df9d4, alpha: ringAlpha * 0.68, width: 1.3 });
      drawPolygonRing(this.bloomGfx, cx, circleY, circleR * 0.84, 3, rotA, 0xffe58f, ringAlpha * 0.78, 1.5);
      drawPolygonRing(this.bloomGfx, cx, circleY, circleR * 0.84, 3, rotA + Math.PI, 0x7dd3fc, ringAlpha * 0.78, 1.5);
      drawPolygonRing(this.bloomGfx, cx, circleY, circleR * 0.46, 6, rotB, 0xffffff, ringAlpha * 0.55, 1.1);

      // 8 颗环绕魔法阵的苍月星点
      for (let k = 0; k < 8; k++) {
        const a = rotA * 1.3 + (k * Math.PI) / 4;
        const px = cx + Math.cos(a) * circleR * 0.93;
        const py = circleY + Math.sin(a) * circleR * 0.93;
        this.moteGfx.circle(px, py, 3.2).fill({ color: k % 2 === 0 ? 0xfff3c4 : 0x7dd3fc, alpha: ringAlpha * 0.9 });
      }
    }

    // 3. 沿袋口飘升绽放的苍月草四瓣小花（Blue Moonweed Blossoms）
    const flowerCols = [0x60c5ff, 0x93e2ff, 0x7df9d4, 0xc4b5fd, 0xffe8a3];
    for (let i = 0; i < this.motes.length; i++) {
      const m = this.motes[i];
      if (!this.prefersReducedMotion) {
        m.u += dt * (released ? m.speed * 1.85 : m.speed * 0.95);
        m.rot += dt * m.spin;
      }
      if (m.u > 1) m.u -= 1;
      const spreadX = (m.v - 0.5) * mouthW * (0.9 + m.u * 1.35) + Math.sin(animT * 2.4 + m.seed) * 18;
      const riseY = m.u * mouthW * (released ? 2.1 : 1.15) * openPower;
      const sx = cx + spreadX;
      const sy = cy - riseY;
      const a = Math.sin(Math.PI * m.u) * masterAlpha * (released ? 0.95 : 0.35 + tearP * 0.65);
      if (a > 0.03) {
        const col = flowerCols[i % flowerCols.length];
        this.bloomGfx.circle(sx, sy, m.radius * 1.8).fill({ color: col, alpha: a * 0.25 });
        drawFourPetalFlower(this.moteGfx, sx, sy, m.radius * (0.85 + m.u * 0.45), m.rot, col, a * 0.92);
      }
    }
  }

  /* =========================================================================
   * IP 2：咒术回战 — 领域展开暗紫空间裂隙 + 黑闪红黑闪电弧 + 虚式奇点十字斩
   * ========================================================================= */
  _renderJjkDomainRift({ dt, animT, tearP, released, elapsed, masterAlpha, cx, cy, leftX, leftY, rightX, rightY, mouthW }) {
    const riftSpan = mouthW * (released ? 1.15 + Math.min(0.65, elapsed * 1.6) : Math.max(0.2, tearP * 0.98));
    const riftH = mouthW * (released ? 0.28 * Math.exp(-elapsed * 2.2) + 0.06 : 0.05 + tearP * 0.09);

    // 1. 深邃虚空空间裂隙（纯黑奇点内核 + 霓紫与绯红双层撕裂电边）
    this.bloomGfx.ellipse(cx, cy - 4, riftSpan * 0.64, riftH * 2.3).fill({ color: 0x7c3aed, alpha: 0.34 * masterAlpha });
    this.bloomGfx.ellipse(cx, cy - 4, riftSpan * 0.52, riftH * 1.5).fill({ color: 0xf43f5e, alpha: 0.28 * masterAlpha });
    this.mainGfx.ellipse(cx, cy - 4, riftSpan * 0.48, riftH).fill({ color: 0x07030e, alpha: 0.92 * masterAlpha });
    this.bloomGfx.ellipse(cx, cy - 4, riftSpan * 0.49, riftH * 1.05).stroke({ color: 0xd8b4fe, alpha: 0.82 * masterAlpha, width: 2.0 });

    // 2. 向上翻卷的暗黑咒力涡旋丝带（非彩虹，暗紫与黑红双色扭曲脉络）
    const tendrilCount = this.isCoarsePointer ? 6 : 10;
    for (let i = 0; i < tendrilCount; i++) {
      const frac = i / (tendrilCount - 1) - 0.5;
      const reach = mouthW * (released ? 1.15 + elapsed * 1.9 : 0.35 + tearP * 0.78) * (0.8 + (i % 3) * 0.16);
      const baseX = cx + frac * riftSpan * 0.85;
      const steps = 8;
      this.mainGfx.moveTo(baseX, cy);
      this.bloomGfx.moveTo(baseX, cy);
      for (let s = 1; s <= steps; s++) {
        const u = s / steps;
        const twist = Math.sin(u * 8 - animT * 11 + i * 1.7) * (10 + u * 26);
        const px = baseX + frac * u * mouthW * 0.55 + twist;
        const py = cy - u * reach;
        this.mainGfx.lineTo(px, py);
        this.bloomGfx.lineTo(px, py);
      }
      const isCrimson = i % 3 === 0;
      this.mainGfx.stroke({ color: 0x0c0518, alpha: 0.72 * masterAlpha, width: 4.5 });
      this.bloomGfx.stroke({ color: isCrimson ? 0xf43f5e : 0xa855f7, alpha: 0.65 * masterAlpha, width: 2.2 });
    }

    // 3. 高频跳动「黑闪」锯齿分叉闪电弧（Black Flash：黑芯 + 猩红/亮紫电芒）
    const flashTick = Math.floor(animT * 18);
    const boltReach = mouthW * (released ? 1.1 + Math.min(1.4, elapsed * 3.1) : 0.45 + tearP * 0.75);
    const boltAlpha = masterAlpha * (released ? clamp(1 - elapsed * 1.15, 0, 1) : 0.45 + tearP * 0.55);

    if (boltAlpha > 0.03) {
      for (let bi = 0; bi < this.bolts.length; bi++) {
        const b = this.bolts[bi];
        const segs = 6;
        const pts = [[cx + Math.cos(b.angle) * 10, cy - 4]];
        for (let s = 1; s <= segs; s++) {
          const u = s / segs;
          const jitter = Math.sin(flashTick * 12.7 + b.seed + s * 5.3) * (14 + u * 28);
          const dist = u * boltReach * b.lenScale;
          const bx = cx + Math.cos(b.angle) * dist - Math.sin(b.angle) * jitter;
          const by = cy - 4 + Math.sin(b.angle) * dist + Math.cos(b.angle) * jitter;
          pts.push([bx, by]);
        }
        // 外层霓红/霓紫电晕
        this.bloomGfx.moveTo(pts[0][0], pts[0][1]);
        for (let k = 1; k < pts.length; k++) this.bloomGfx.lineTo(pts[k][0], pts[k][1]);
        this.bloomGfx.stroke({ color: b.crimson ? 0xf43f5e : 0xc084fc, alpha: boltAlpha * 0.9, width: released ? 5.2 : 3.6 });

        // 核心「黑闪」深黑电流芯
        this.mainGfx.moveTo(pts[0][0], pts[0][1]);
        for (let k = 1; k < pts.length; k++) this.mainGfx.lineTo(pts[k][0], pts[k][1]);
        this.mainGfx.stroke({ color: 0x050208, alpha: boltAlpha * 0.95, width: released ? 2.4 : 1.7 });
      }
    }

    // 4. 爆包瞬间：虚式奇点结界球 + 十字空间斩闪光
    if (released && elapsed < 0.55) {
      const p = clamp(elapsed / 0.55, 0, 1);
      const fade = Math.pow(1 - p, 1.5);
      const orbR = mouthW * (0.24 + p * 0.92);
      this.bloomGfx.circle(cx, cy - mouthW * 0.16, orbR).fill({ color: 0x9333ea, alpha: fade * 0.32 });
      this.bloomGfx.circle(cx, cy - mouthW * 0.16, orbR * 0.96).stroke({ color: 0xf43f5e, alpha: fade * 0.85, width: 3.0 });
      this.mainGfx.circle(cx, cy - mouthW * 0.16, orbR * 0.36).fill({ color: 0x05020a, alpha: fade * 0.86 });

      // 十字空间斩光刃
      const slashLen = mouthW * (0.9 + p * 1.4);
      const slashY = cy - mouthW * 0.14;
      this.moteGfx
        .poly([cx - slashLen, slashY, cx, slashY - 5 * fade, cx + slashLen, slashY, cx, slashY + 5 * fade], true)
        .fill({ color: 0xfda4af, alpha: fade * 0.95 });
      this.moteGfx
        .poly([cx, slashY - slashLen * 0.55, cx + 4 * fade, slashY, cx, slashY + slashLen * 0.55, cx - 4 * fade, slashY], true)
        .fill({ color: 0xe9d5ff, alpha: fade * 0.85 });
    }

    // 5. 四散咒力菱晶微粒
    for (let i = 0; i < this.motes.length; i++) {
      const m = this.motes[i];
      if (!this.prefersReducedMotion) m.u += dt * m.speed * 1.4;
      if (m.u > 1) m.u -= 1;
      const ang = -Math.PI * (0.1 + m.v * 0.8);
      const dist = m.u * boltReach * 1.05;
      const sx = cx + Math.cos(ang) * dist;
      const sy = cy + Math.sin(ang) * dist;
      const a = Math.sin(Math.PI * m.u) * masterAlpha;
      if (a > 0.03) {
        const col = i % 2 === 0 ? 0xf43f5e : 0xc084fc;
        this.moteGfx.circle(sx, sy, m.radius * 0.72).fill({ color: col, alpha: a * 0.88 });
      }
    }
  }

  /* =========================================================================
   * IP 3：鬼灭之刃 — 水之呼吸浮世绘浪涡 × 日之呼吸烈焰炎流 + 新月火刃斩击弧光
   * ========================================================================= */
  _renderKnyBreathingSlash({ dt, animT, tearP, released, elapsed, masterAlpha, cx, cy, leftX, leftY, rightX, rightY, mouthW }) {
    const reach = mouthW * (released ? 1.15 + Math.min(1.1, elapsed * 2.4) : 0.4 + tearP * 0.82);

    // 1. 左侧：水之呼吸 · 深蓝浮世绘弧形浪涛与卷浪白沫
    const waterWaves = this.isCoarsePointer ? 4 : 6;
    for (let i = 0; i < waterWaves; i++) {
      const u0 = i / waterWaves;
      const startX = leftX + (cx - leftX) * (0.2 + u0 * 0.78);
      const segs = 9;
      const pts = [];
      for (let s = 0; s <= segs; s++) {
        const u = s / segs;
        // 浮世绘经典向外旋卷的水龙弧线
        const curlX = -Math.sin(u * Math.PI * 1.25) * mouthW * (0.34 + u0 * 0.24) + Math.sin(u * 9 - animT * 8 + i) * 6;
        const riseY = u * reach * (0.78 + u0 * 0.26);
        pts.push([startX + curlX, cy - riseY]);
      }
      this.mainGfx.moveTo(pts[0][0], pts[0][1]);
      this.bloomGfx.moveTo(pts[0][0], pts[0][1]);
      for (let k = 1; k < pts.length; k++) {
        this.mainGfx.lineTo(pts[k][0], pts[k][1]);
        this.bloomGfx.lineTo(pts[k][0], pts[k][1]);
      }
      this.mainGfx.stroke({ color: i % 2 === 0 ? 0x0284c7 : 0x06b6d4, alpha: 0.76 * masterAlpha, width: 7.5 - i * 0.6 });
      this.bloomGfx.stroke({ color: 0xe0f2fe, alpha: 0.62 * masterAlpha, width: 2.2 });
    }

    // 2. 右侧：日之呼吸 · 炽烈金红火龙卷焰舌
    const fireRibbons = this.isCoarsePointer ? 4 : 6;
    for (let i = 0; i < fireRibbons; i++) {
      const u0 = i / fireRibbons;
      const startX = cx + (rightX - cx) * (0.08 + u0 * 0.78);
      const segs = 9;
      const pts = [];
      for (let s = 0; s <= segs; s++) {
        const u = s / segs;
        const curlX = Math.sin(u * Math.PI * 1.25) * mouthW * (0.34 + u0 * 0.24) + Math.cos(u * 10 - animT * 10 + i) * 7;
        const riseY = u * reach * (0.82 + u0 * 0.28);
        pts.push([startX + curlX, cy - riseY]);
      }
      this.mainGfx.moveTo(pts[0][0], pts[0][1]);
      this.bloomGfx.moveTo(pts[0][0], pts[0][1]);
      for (let k = 1; k < pts.length; k++) {
        this.mainGfx.lineTo(pts[k][0], pts[k][1]);
        this.bloomGfx.lineTo(pts[k][0], pts[k][1]);
      }
      this.mainGfx.stroke({ color: i % 2 === 0 ? 0xef4444 : 0xf97316, alpha: 0.82 * masterAlpha, width: 7.5 - i * 0.6 });
      this.bloomGfx.stroke({ color: 0xfef08a, alpha: 0.72 * masterAlpha, width: 2.6 });
    }

    // 3. 爆包瞬间：巨型新月「火之神神乐」鎏金弧形斩击刀气（Giant Crescent Katana Slash）
    if (released && elapsed < 0.62) {
      const p = clamp(elapsed / 0.62, 0, 1);
      const fade = Math.pow(1 - p, 1.45);
      const slashR = mouthW * (0.52 + p * 0.95);
      const slashCy = cy - mouthW * (0.05 + p * 0.45);
      const sweep = Math.PI * (0.72 + p * 0.28);
      const a0 = -Math.PI * 0.5 - sweep * 0.52;
      const a1 = -Math.PI * 0.5 + sweep * 0.52;
      const arcSegs = 20;
      const outerPts = [];
      const innerPts = [];
      for (let k = 0; k <= arcSegs; k++) {
        const t = k / arcSegs;
        const ang = a0 + (a1 - a0) * t;
        const taper = Math.sin(Math.PI * t);
        const thick = (18 + 16 * (1 - p)) * taper;
        outerPts.push([cx + Math.cos(ang) * (slashR + thick * 0.6), slashCy + Math.sin(ang) * (slashR * 0.62 + thick * 0.6)]);
        innerPts.push([cx + Math.cos(ang) * (slashR - thick * 0.5), slashCy + Math.sin(ang) * (slashR * 0.62 - thick * 0.5)]);
      }
      const crescentPoly = [];
      for (let k = 0; k <= arcSegs; k++) crescentPoly.push(outerPts[k][0], outerPts[k][1]);
      for (let k = arcSegs; k >= 0; k--) crescentPoly.push(innerPts[k][0], innerPts[k][1]);

      this.bloomGfx.poly(crescentPoly, true).fill({ color: 0xf97316, alpha: fade * 0.65 });
      this.moteGfx.poly(crescentPoly, true).fill({ color: 0xfff7cc, alpha: fade * 0.92 });
    }

    // 4. 漂浮浪花白沫（左）与炽热火星余烬（右）
    for (let i = 0; i < this.motes.length; i++) {
      const m = this.motes[i];
      if (!this.prefersReducedMotion) m.u += dt * m.speed * 1.35;
      if (m.u > 1) m.u -= 1;
      const isWater = m.side < 0;
      const sx = cx + m.side * (mouthW * 0.18 + m.u * mouthW * 0.85) + Math.sin(animT * 6 + m.seed) * 14;
      const sy = cy - m.u * reach * 1.15;
      const a = Math.sin(Math.PI * m.u) * masterAlpha;
      if (a > 0.03) {
        const col = isWater ? 0x7dd3fc : i % 3 === 0 ? 0xfef08a : 0xf97316;
        this.bloomGfx.circle(sx, sy, m.radius * 1.45).fill({ color: col, alpha: a * 0.34 });
        this.moteGfx.circle(sx, sy, m.radius * 0.58).fill({ color: isWater ? 0xf0f9ff : 0xfffbeb, alpha: a * 0.92 });
      }
    }
  }
}
