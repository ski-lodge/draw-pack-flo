/**
 * 袋口 32 道矢量彩虹喷流 PixiJS 渲染器（1:1 复刻原项目 SVG lightJet 动力学与光学表现）
 * - 32 道渐变波纹彩带沿袋口 3D 平面喷射而出，附带发光 Bloom 柔光层、白色缝线与 10 颗漂浮光尘
 * - 撕开进度推进时逐道激活，爆包瞬间冻结锚点并全速向上冲出屏顶消散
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
  '#ff3d6e',
  '#ff8a3d',
  '#ffd34d',
  '#4fd9a0',
  '#4fb2ff',
  '#8b6cff',
  '#ff5cc8',
];

const RIBBON_COUNT = 32;
const JET_ORIGIN_Y = 107.5;
const JET_TIP = 36;

function hexStrToInt(hex) {
  return parseInt(hex.replace('#', ''), 16);
}

function lightenColorInt(hexInt, ratio) {
  const r = Math.min(255, Math.round(((hexInt >> 16) & 255) * (1 - ratio) + 255 * ratio));
  const g = Math.min(255, Math.round(((hexInt >> 8) & 255) * (1 - ratio) + 255 * ratio));
  const b = Math.min(255, Math.round((hexInt & 255) * (1 - ratio) + 255 * ratio));
  return (r << 16) | (g << 8) | b;
}

export class LightJetRenderer {
  constructor(isCoarsePointer = false, prefersReducedMotion = false) {
    this.isCoarsePointer = isCoarsePointer;
    this.prefersReducedMotion = prefersReducedMotion;
    this.jetStep = isCoarsePointer ? 4.5 : 3.2;

    this.container = new Container();
    this.bloomGfx = new Graphics();
    this.bloomGfx.blendMode = 'add';
    this.mainGfx = new Graphics();
    this.moteGfx = new Graphics();
    this.moteGfx.blendMode = 'add';
    this.container.addChild(this.bloomGfx, this.mainGfx, this.moteGfx);

    this.edges = [];
    this.ribbons = [];
    this.motes = [];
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

  init(vw, vh, packW, packH) {
    this.vw = vw;
    this.vh = vh;
    this.packW = packW;
    this.packH = packH;
    this.jetDrained = false;

    const colorOffset = Math.floor(rand(0, 7));
    const unit = packW / 100;
    this.jetStartY = 62.5 + (((TEAR_MAX_Y - TEAR_BASE_Y) / 100) * packH) / unit;
    this.jetRadius0 = JET_ORIGIN_Y - this.jetStartY;

    this.edges = Array.from({ length: RIBBON_COUNT + 1 }, (_, j) => {
      const ox = 3 + (94 * j) / RIBBON_COUNT;
      const x = 50 + ((ox - 50) * this.jetRadius0) / 45;
      const angle = Math.atan2(x - 50, this.jetRadius0) + rand(-0.012, 0.012);
      return {
        ox,
        x,
        ux: Math.sin(angle),
        uy: -Math.cos(angle),
        phase: j * 0.35 + rand(-0.1, 0.1),
        r: Math.hypot(x - 50, this.jetRadius0),
      };
    });

    this.ribbons = Array.from({ length: RIBBON_COUNT }, (_, j) => {
      const r = (this.edges[j].r + this.edges[j + 1].r) / 2;
      const baseHex = hexStrToInt(RAINBOW_PALETTE[(j + colorOffset) % 7]);
      return {
        midX: (this.edges[j].ox + this.edges[j + 1].ox) / 2,
        r,
        maxLen: 0,
        color: baseHex,
        hotColor: lightenColorInt(baseHex, 0.65),
        active: false,
        len: 0,
        growth: new SpringValue(0, 0.4, this.prefersReducedMotion ? 0 : 0.3),
      };
    });

    this.motes = Array.from({ length: 10 }, () => ({
      bandIdx: -1,
      u: Math.random(),
      v: rand(0.2, 0.8),
      speed: rand(0.3, 0.5),
      radius: rand(2.2, 4.2),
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
      ? 45 + topRoom * 0.6
      : (45 + topRoom) * Math.hypot(47 / 45, 1) + JET_TIP + 20;
    for (const b of this.ribbons) b.maxLen = this.jetReach - b.r;
  }

  clear() {
    this.bloomGfx.clear();
    this.mainGfx.clear();
    this.moteGfx.clear();
    this.container.visible = false;
  }

  getSprings() {
    return this.ribbons.map((r) => r.growth);
  }

  boostActive(deltaV) {
    for (const b of this.ribbons) {
      if (b.active) b.growth.v += deltaV;
    }
  }

  _jetToScreen(jx, jy) {
    // 将原 SVG viewBox(0..100, 0..76) 且 top = 10.5% - packW * 0.6 的坐标映射到卡包本地 3D 坐标
    const unit = this.packW / 100;
    const lx = (jx - 50) * unit;
    const topLocalY = (0.105 - 0.5) * this.packH - this.packW * 0.6;
    const ly = topLocalY + jy * unit;
    m4TransformPoint(this._anchorMat, lx, ly, -6, this._pt3);
    const [sx, sy] = stageToScreen(this._pt3[0], this._pt3[1], this._pt3[2], this.vw, this.vh);
    return [sx, sy];
  }

  step({ dt, clockSec, stageState, openedAtSec, tearState, jetAnchorFrozen, packPoseX, opacity, stageShakeX, stageShakeY }) {
    if (opacity <= 0.004 || !this.ribbons.length) {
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
    const tipX = tearState.dir > 0 ? tearState.p.x * 100 : 100 - tearState.p.x * 100;
    const sway = Math.sin(animT * 0.9) * 1.5;
    const released = !this.prefersReducedMotion && (stageState === 'open' || stageState === 'spread');
    const elapsed = clockSec - openedAtSec;
    const unit = this.packW / 100;
    const rzRad = (jetAnchorFrozen.rz * Math.PI) / 180;
    const screenRoof =
      60 + ((-this.vh * 0.5 - jetAnchorFrozen.y) / Math.max(0.25, Math.cos(rzRad)) + this.packH * (0.5 - TEAR_BASE_Y / 100)) / unit;

    const fullThrow = ((this.jetStartY + this.jetRadius0 - screenRoof) * this.ribbons[0].r) / this.jetRadius0 + JET_TIP + 20;
    const farDist = released ? this.jetReach + (fullThrow - this.jetReach) * (1 - Math.pow(1 - Math.min(1, elapsed / 0.5), 2)) : this.jetReach;
    const tailDist =
      this.jetRadius0 - 5 + (released ? (fullThrow + 21 - this.jetRadius0) * Math.pow(clamp((elapsed - 0.35) / 0.55, 0, 1), 2) : 0);
    const waveCarry = released ? (45 * elapsed * elapsed) / (elapsed + 0.25) : 0;

    for (const b of this.ribbons) {
      if (stageState === 'idle' && tearState.p.x > 0 && (tearState.dir > 0 ? b.midX < tipX : b.midX > tipX)) {
        b.active = true;
      }
      b.growth.to = b.active ? 1 : 0;
      b.len = b.maxLen * Math.max(0, b.growth.x) + farDist - this.jetReach;
    }

    const pointAlongEdge = (edgeIdx, dist) => {
      const e = this.edges[edgeIdx];
      const k = Math.min(1, dist / 90);
      const wave =
        (0.4 + 2 * k) * Math.sin(((dist - waveCarry) / 22 - animT * 1.4) * Math.PI * 2 + e.phase) + sway * k;
      return [e.x + e.ux * dist - e.uy * wave, this.jetStartY + e.uy * dist + e.ux * wave];
    };

    const maxSide = this.vw * 0.5 / unit + 18;
    const sampledEdges = this.edges.map((e, j) => {
      const stopLimit = Math.min((this.jetStartY - screenRoof) / Math.max(0.1, -e.uy), (maxSide - Math.abs(e.x - 50)) / Math.max(0.05, Math.abs(e.ux))) + 24;
      const len = Math.min(Math.max(this.ribbons[j - 1]?.len || 0, this.ribbons[j]?.len || 0), stopLimit);
      const dStart = Math.max(0, tailDist - e.r);
      const pts = [];
      if (len > dStart + 0.5) {
        for (let d = dStart; ; d += this.jetStep) {
          const clampedD = Math.min(d, len);
          const [jx, jy] = pointAlongEdge(j, clampedD);
          const [sx, sy] = this._jetToScreen(jx, jy);
          pts.push([sx, sy, clampedD]);
          if (clampedD >= len) break;
        }
      }
      return { dStart, pts };
    });

    this.bloomGfx.clear();
    this.mainGfx.clear();
    this.moteGfx.clear();

    const drainFade = released ? clamp(1 - (elapsed - 0.55) / 0.37, 0, 1) : 1;
    const masterAlpha = opacity * drainFade;
    if (masterAlpha <= 0.005) {
      this.jetDrained = released && elapsed > 0.92;
      return;
    }

    // 绘制 32 道彩虹彩带（分段绘制以呈现袋口灼白高光过渡与尖端淡出）
    for (let j = 0; j < RIBBON_COUNT; j++) {
      const b = this.ribbons[j];
      if (b.len <= 0.6) continue;
      const left = sampledEdges[j].pts;
      const right = sampledEdges[j + 1].pts;
      const count = Math.min(left.length, right.length);
      if (count < 2) continue;

      // 整条彩带主填充
      const poly = [];
      for (let i = 0; i < count; i++) poly.push(left[i][0], left[i][1]);
      for (let i = count - 1; i >= 0; i--) poly.push(right[i][0], right[i][1]);

      this.mainGfx.poly(poly, true).fill({ color: b.color, alpha: 0.88 * masterAlpha });

      // 袋口热核亮白柔光段（前 30% 区间）
      const hotCount = Math.max(2, Math.min(count, Math.ceil(count * 0.34)));
      const hotPoly = [];
      for (let i = 0; i < hotCount; i++) hotPoly.push(left[i][0], left[i][1]);
      for (let i = hotCount - 1; i >= 0; i--) hotPoly.push(right[i][0], right[i][1]);
      this.bloomGfx.poly(hotPoly, true).fill({ color: b.hotColor, alpha: 0.44 * masterAlpha });

      // 白色高光分缝线
      if (!this.isCoarsePointer) {
        this.mainGfx.moveTo(left[0][0], left[0][1]);
        for (let i = 1; i < count; i++) this.mainGfx.lineTo(left[i][0], left[i][1]);
        this.mainGfx.stroke({ color: 0xffffff, alpha: 0.42 * masterAlpha, width: 1.1 });
      }
    }

    // 10 颗沿彩虹喷流上浮的发光微尘
    const activeIndices = [];
    for (let j = 0; j < RIBBON_COUNT; j++) {
      if (this.ribbons[j].active) activeIndices.push(j);
    }

    for (const m of this.motes) {
      if (!this.prefersReducedMotion) m.u += dt * m.speed;
      if (m.u > 1 || !this.ribbons[m.bandIdx]?.active) {
        if (m.u > 1) m.u -= 1;
        if (!activeIndices.length) continue;
        m.bandIdx = activeIndices[Math.floor(rand(0, activeIndices.length))];
      }
      const len = this.ribbons[m.bandIdx].len;
      const d0 = Math.max(0, tailDist - this.edges[m.bandIdx].r);
      if (len <= d0 + 1) continue;
      const dist = d0 + m.u * (len - d0);
      const [x1, y1] = pointAlongEdge(m.bandIdx, dist);
      const [x2, y2] = pointAlongEdge(m.bandIdx + 1, dist);
      const [sx, sy] = this._jetToScreen(x1 + (x2 - x1) * m.v, y1 + (y2 - y1) * m.v);
      const r = m.radius * (0.6 + m.u * 0.75);
      const a = Math.sin(Math.PI * m.u) * Math.min(1, len / 20) * masterAlpha;
      if (a > 0.02) {
        this.moteGfx.circle(sx, sy, r * 2.1).fill({ color: 0xffffff, alpha: a * 0.25 });
        this.moteGfx.circle(sx, sy, r).fill({ color: 0xffffff, alpha: a * 0.92 });
      }
    }

    this.jetDrained = released && elapsed > 0.92;
  }
}
