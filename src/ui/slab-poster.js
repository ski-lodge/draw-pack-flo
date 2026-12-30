/**
 * PRISM 纯 Canvas 亚克力封盒「典藏鉴卡海报」生成器（720×1180 PNG）
 * - 零外部依赖，0 KB 额外字体/贴图包体积
 * - 双维视觉差异化：6 阶卡牌稀有度主题背景（常驻/稀有/全息/鎏金/秘藏/极光）× 8 档数字评级封盒铭牌（10★/10/R10/9~1）
 * - 含异画斜向虹彩光泽、千年遗物金缮裂纹与朱印、三格核心鉴定数据栏（磨损百分比 / 品相档位 / 馆藏分）
 */

import { getCardCnName, RARITY_META } from '../cards-config.js';
import { evaluateCardAppraisal, foilCodeToLabel } from '../game/card-grading.js';

const POSTER_W = 720;
const POSTER_H = 1180;

const RARITY_POSTER_THEMES = {
  common: {
    label: 'I · 常驻',
    enTag: 'COMMON',
    bgTop: '#0d1015',
    bgMid: '#151a22',
    bgBot: '#0a0d12',
    glow: '#8b9ab0',
    glow2: '#475569',
    frameOuter: '#7f8ea3',
    frameInner: '#cbd5e1',
    pattern: 'slate',
  },
  rare: {
    label: 'II · 稀有',
    enTag: 'RARE',
    bgTop: '#071525',
    bgMid: '#0d2642',
    bgBot: '#06111e',
    glow: '#38bdf8',
    glow2: '#0284c7',
    frameOuter: '#38bdf8',
    frameInner: '#bae6fd',
    pattern: 'crystal',
  },
  holo: {
    label: 'III · 全息',
    enTag: 'HOLO RARE',
    bgTop: '#160b29',
    bgMid: '#261248',
    bgBot: '#0e071c',
    glow: '#c084fc',
    glow2: '#6366f1',
    frameOuter: '#c084fc',
    frameInner: '#e9d5ff',
    pattern: 'prism',
  },
  ultra: {
    label: 'IV · 鎏金',
    enTag: 'ULTRA RARE',
    bgTop: '#1e1404',
    bgMid: '#382406',
    bgBot: '#130c02',
    glow: '#fbbf24',
    glow2: '#f59e0b',
    frameOuter: '#f5c542',
    frameInner: '#fef08a',
    pattern: 'sunburst',
  },
  secret: {
    label: 'V · 秘藏',
    enTag: 'SECRET RARE',
    bgTop: '#24081c',
    bgMid: '#401032',
    bgBot: '#150410',
    glow: '#f472b6',
    glow2: '#a855f7',
    frameOuter: '#f472b6',
    frameInner: '#fbcfe8',
    pattern: 'astrolabe',
  },
  live: {
    label: 'VI · 极光',
    enTag: 'LIVE RARE',
    bgTop: '#041a1d',
    bgMid: '#0d2b38',
    bgBot: '#1d0d2c',
    glow: '#2dd4bf',
    glow2: '#e879f9',
    frameOuter: '#5eead4',
    frameInner: '#fde68a',
    pattern: 'aurora',
  },
};

const GRADE_THEMES = {
  'black-gold': {
    plaqueBg: ['#0b0c10', '#241c0c'],
    plaqueBorder: '#ffd966',
    badgeBg: ['#101014', '#2e2410'],
    badgeStroke: '#ffe694',
    badgeText: '#ffdf75',
    subText: '#f5dfa0',
    titleText: '#fff8de',
    accent: '#ffd866',
    sealSymbol: '♛',
    metricTone: '#ffd866',
  },
  gold: {
    plaqueBg: ['#2c2008', '#5c410d'],
    plaqueBorder: '#ffd45d',
    badgeBg: ['#ffe388', '#d29316'],
    badgeStroke: '#fff6cc',
    badgeText: '#231604',
    subText: '#ffebb0',
    titleText: '#fff9e6',
    accent: '#ffca44',
    sealSymbol: '★',
    metricTone: '#ffdb6e',
  },
  relic: {
    plaqueBg: ['#2c150f', '#4f2418'],
    plaqueBorder: '#e88b5a',
    badgeBg: ['#712314', '#a84023'],
    badgeStroke: '#f7b984',
    badgeText: '#ffe8cf',
    subText: '#f5c7a4',
    titleText: '#fff0e2',
    accent: '#f08b55',
    sealSymbol: '印',
    metricTone: '#f4a261',
  },
  silver: {
    plaqueBg: ['#1a2330', '#314054'],
    plaqueBorder: '#dce7f7',
    badgeBg: ['#f1f6ff', '#a9bcd6'],
    badgeStroke: '#ffffff',
    badgeText: '#142030',
    subText: '#d6e3f5',
    titleText: '#f4f8ff',
    accent: '#cfe0f7',
    sealSymbol: '◆',
    metricTone: '#e2ecfa',
  },
  emerald: {
    plaqueBg: ['#0f2b21', '#1c4d3b'],
    plaqueBorder: '#5ee8ad',
    badgeBg: ['#41d99a', '#14865a'],
    badgeStroke: '#b7f9dd',
    badgeText: '#052216',
    subText: '#a5f4d2',
    titleText: '#e9fff5',
    accent: '#4be3a2',
    sealSymbol: '◇',
    metricTone: '#6ee7b7',
  },
  ice: {
    plaqueBg: ['#122638', '#1e3e5c'],
    plaqueBorder: '#69cfff',
    badgeBg: ['#7cd8ff', '#2584bf'],
    badgeStroke: '#d1f0ff',
    badgeText: '#072034',
    subText: '#aee6ff',
    titleText: '#ecf8ff',
    accent: '#5ec9ff',
    sealSymbol: '◈',
    metricTone: '#7dd3fc',
  },
  bronze: {
    plaqueBg: ['#291d14', '#473222'],
    plaqueBorder: '#d29969',
    badgeBg: ['#c78a57', '#7f4d28'],
    badgeStroke: '#f0c59f',
    badgeText: '#fff5ec',
    subText: '#e4be9c',
    titleText: '#fcf0e4',
    accent: '#d29969',
    sealSymbol: '●',
    metricTone: '#e4a878',
  },
  iron: {
    plaqueBg: ['#1d232b', '#313a45'],
    plaqueBorder: '#97a6b8',
    badgeBg: ['#576474', '#333d49'],
    badgeStroke: '#bcc8d6',
    badgeText: '#f0f5fa',
    subText: '#bec9d6',
    titleText: '#edf2f7',
    accent: '#97a6b8',
    sealSymbol: '·',
    metricTone: '#b0bece',
  },
};

function drawRoundRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function loadImageSafe(src) {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = setTimeout(() => resolve(null), 7000);
    img.onload = () => {
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

function formatTodayDot() {
  const d = new Date();
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
}

function truncateText(ctx, text, maxW) {
  const str = String(text || '');
  if (ctx.measureText(str).width <= maxW) return str;
  let out = str;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxW) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

function drawStarSpark(ctx, cx, cy, r, color, alpha = 0.7) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(0, 0, r, 0);
  ctx.quadraticCurveTo(0, 0, 0, r);
  ctx.quadraticCurveTo(0, 0, -r, 0);
  ctx.quadraticCurveTo(0, 0, 0, -r);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawRarityBackdrop(ctx, rarTheme, gradeTheme, app) {
  // 基础多层渐变底
  const bg = ctx.createLinearGradient(0, 0, POSTER_W, POSTER_H);
  bg.addColorStop(0, rarTheme.bgTop);
  bg.addColorStop(0.5, rarTheme.bgMid);
  bg.addColorStop(1, rarTheme.bgBot);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, POSTER_W, POSTER_H);

  // 双核心径向光晕（稀有度色 + 等级色）
  const g1 = ctx.createRadialGradient(POSTER_W * 0.5, 250, 20, POSTER_W * 0.5, 420, 560);
  g1.addColorStop(0, `${rarTheme.glow}44`);
  g1.addColorStop(0.5, `${rarTheme.glow}18`);
  g1.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, POSTER_W, POSTER_H);

  const g2 = ctx.createRadialGradient(POSTER_W * 0.78, 980, 10, POSTER_W * 0.72, 920, 420);
  g2.addColorStop(0, `${gradeTheme.accent}36`);
  g2.addColorStop(0.55, `${rarTheme.glow2}18`);
  g2.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, POSTER_W, POSTER_H);

  // 稀有度专属几何底纹
  ctx.save();
  if (rarTheme.pattern === 'sunburst') {
    ctx.translate(POSTER_W * 0.5, 520);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * 860, Math.sin(a) * 860);
      ctx.lineTo(Math.cos(a + 0.09) * 860, Math.sin(a + 0.09) * 860);
      ctx.closePath();
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 214, 102, 0.055)' : 'rgba(255, 214, 102, 0.015)';
      ctx.fill();
    }
  } else if (rarTheme.pattern === 'prism') {
    ctx.strokeStyle = 'rgba(216, 180, 254, 0.11)';
    ctx.lineWidth = 1.2;
    for (let y = -40; y < POSTER_H + 80; y += 72) {
      for (let x = -40; x < POSTER_W + 80; x += 72) {
        ctx.beginPath();
        ctx.moveTo(x, y - 36);
        ctx.lineTo(x + 36, y);
        ctx.lineTo(x, y + 36);
        ctx.lineTo(x - 36, y);
        ctx.closePath();
        ctx.stroke();
      }
    }
  } else if (rarTheme.pattern === 'crystal') {
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 7; i++) {
      const y0 = 120 + i * 165;
      ctx.beginPath();
      ctx.moveTo(-20, y0);
      ctx.lineTo(POSTER_W + 20, y0 - 190);
      ctx.stroke();
    }
  } else if (rarTheme.pattern === 'astrolabe') {
    ctx.translate(POSTER_W * 0.5, 560);
    ctx.strokeStyle = 'rgba(244, 114, 182, 0.18)';
    [220, 310, 390].forEach((rad, i) => {
      ctx.lineWidth = i === 1 ? 1.8 : 1.0;
      ctx.beginPath();
      ctx.arc(0, 0, rad, 0, Math.PI * 2);
      ctx.stroke();
    });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 220, Math.sin(a) * 220);
      ctx.lineTo(Math.cos(a) * 390, Math.sin(a) * 390);
      ctx.stroke();
    }
  } else if (rarTheme.pattern === 'aurora') {
    const wave1 = ctx.createLinearGradient(0, 120, POSTER_W, 740);
    wave1.addColorStop(0, 'rgba(45, 212, 191, 0.24)');
    wave1.addColorStop(0.5, 'rgba(192, 132, 252, 0.18)');
    wave1.addColorStop(1, 'rgba(253, 224, 71, 0.14)');
    ctx.fillStyle = wave1;
    ctx.beginPath();
    ctx.moveTo(0, 160);
    ctx.bezierCurveTo(220, 40, 490, 340, POSTER_W, 190);
    ctx.lineTo(POSTER_W, 470);
    ctx.bezierCurveTo(500, 580, 210, 310, 0, 450);
    ctx.closePath();
    ctx.fill();

    const wave2 = ctx.createLinearGradient(POSTER_W, 700, 0, 1180);
    wave2.addColorStop(0, 'rgba(232, 121, 249, 0.22)');
    wave2.addColorStop(1, 'rgba(45, 212, 191, 0.12)');
    ctx.fillStyle = wave2;
    ctx.beginPath();
    ctx.moveTo(0, 820);
    ctx.bezierCurveTo(240, 960, 460, 720, POSTER_W, 880);
    ctx.lineTo(POSTER_W, POSTER_H);
    ctx.lineTo(0, POSTER_H);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.06)';
    ctx.lineWidth = 1;
    for (let x = 36; x < POSTER_W; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, POSTER_H);
      ctx.stroke();
    }
  }
  ctx.restore();

  // 10★ 黑金 / 高罕星芒颗粒点缀
  if (app.isBlackGold || rarTheme.pattern === 'aurora' || rarTheme.pattern === 'astrolabe' || rarTheme.pattern === 'sunburst') {
    const sparks = [
      [82, 148, 12],
      [642, 190, 14],
      [74, 480, 9],
      [656, 560, 11],
      [86, 870, 10],
      [636, 912, 13],
      [34, 300, 7],
      [682, 340, 8],
    ];
    for (const [sx, sy, sr] of sparks) {
      drawStarSpark(ctx, sx, sy, sr, app.isBlackGold ? '#ffe384' : rarTheme.frameInner, app.isBlackGold ? 0.78 : 0.56);
    }
  }

  // R10 遗物金缮裂纹装饰
  if (app.isRelic) {
    ctx.save();
    ctx.strokeStyle = 'rgba(244, 176, 120, 0.42)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 290);
    ctx.lineTo(48, 340);
    ctx.lineTo(36, 405);
    ctx.lineTo(94, 468);
    ctx.moveTo(POSTER_W, 740);
    ctx.lineTo(POSTER_W - 60, 780);
    ctx.lineTo(POSTER_W - 38, 845);
    ctx.lineTo(POSTER_W - 96, 910);
    ctx.stroke();
    ctx.restore();
  }
}

export async function renderSlabPosterDataUrl({
  pack,
  def,
  copy,
  appraisal = null,
  collectorName = '星光藏家',
} = {}) {
  const app = appraisal || evaluateCardAppraisal(def, copy);
  const rarKey = def?.rarity && RARITY_POSTER_THEMES[def.rarity] ? def.rarity : 'common';
  const rarTheme = RARITY_POSTER_THEMES[rarKey];
  const gradeTheme = GRADE_THEMES[app.gradeVisual] || GRADE_THEMES.silver;
  const cnName = getCardCnName(def);
  const serialShort = String(def?.serial || '001').split('/')[0];
  const rarityMeta = RARITY_META[def?.rarity] || RARITY_META.common;
  const foilLabel = foilCodeToLabel(app.foilCode);

  const canvas = document.createElement('canvas');
  canvas.width = POSTER_W;
  canvas.height = POSTER_H;
  const ctx = canvas.getContext('2d');

  // 1. 稀有度 × 等级双维画廊背景
  drawRarityBackdrop(ctx, rarTheme, gradeTheme, app);

  // 2. 亚克力鉴定封盒外壳（Acrylic Slab）
  const slabX = 44;
  const slabY = 38;
  const slabW = POSTER_W - 88;
  const slabH = POSTER_H - 122;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.62)';
  ctx.shadowBlur = 38;
  ctx.shadowOffsetY = 20;
  drawRoundRect(ctx, slabX, slabY, slabW, slabH, 34);
  const slabFill = ctx.createLinearGradient(slabX, slabY, slabX + slabW, slabY + slabH);
  slabFill.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
  slabFill.addColorStop(0.42, 'rgba(255, 255, 255, 0.04)');
  slabFill.addColorStop(1, 'rgba(255, 255, 255, 0.12)');
  ctx.fillStyle = slabFill;
  ctx.fill();
  ctx.restore();

  // 双层主题边框（外层按评级，内层按稀有度）
  drawRoundRect(ctx, slabX, slabY, slabW, slabH, 34);
  const outerBorderGrad = ctx.createLinearGradient(slabX, slabY, slabX + slabW, slabY + slabH);
  outerBorderGrad.addColorStop(0, gradeTheme.plaqueBorder);
  outerBorderGrad.addColorStop(0.5, rarTheme.frameInner);
  outerBorderGrad.addColorStop(1, rarTheme.frameOuter);
  ctx.lineWidth = app.isBlackGold || rarKey === 'live' ? 3.4 : 2.6;
  ctx.strokeStyle = outerBorderGrad;
  ctx.stroke();

  drawRoundRect(ctx, slabX + 10, slabY + 10, slabW - 20, slabH - 20, 26);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = `${rarTheme.frameOuter}66`;
  ctx.stroke();

  // 四角亚克力固定铆钉点
  const rivetPos = [
    [slabX + 26, slabY + 26],
    [slabX + slabW - 26, slabY + 26],
    [slabX + 26, slabY + slabH - 26],
    [slabX + slabW - 26, slabY + slabH - 26],
  ];
  for (const [rx, ry] of rivetPos) {
    ctx.beginPath();
    ctx.arc(rx, ry, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = gradeTheme.plaqueBorder;
    ctx.stroke();
  }

  // 3. 顶部金属鉴卡铭牌
  const plaqueX = slabX + 24;
  const plaqueY = slabY + 24;
  const plaqueW = slabW - 48;
  const plaqueH = 162;

  drawRoundRect(ctx, plaqueX, plaqueY, plaqueW, plaqueH, 20);
  const pGrad = ctx.createLinearGradient(plaqueX, plaqueY, plaqueX + plaqueW, plaqueY + plaqueH);
  pGrad.addColorStop(0, gradeTheme.plaqueBg[0]);
  pGrad.addColorStop(1, gradeTheme.plaqueBg[1]);
  ctx.fillStyle = pGrad;
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = gradeTheme.plaqueBorder;
  ctx.stroke();

  // 铭牌左侧：稀有度徽章 + 卡包 + 中文卡名 + 特殊印记
  const textMaxW = plaqueW - 196;
  ctx.font = '700 14px "PingFang SC", "Microsoft YaHei", sans-serif';
  const rarPillText = `${rarTheme.label} · ${rarTheme.enTag}`;
  const rarPillW = ctx.measureText(rarPillText).width + 20;
  drawRoundRect(ctx, plaqueX + 20, plaqueY + 18, rarPillW, 24, 12);
  ctx.fillStyle = `${rarTheme.glow}2e`;
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = `${rarTheme.frameOuter}cc`;
  ctx.stroke();
  ctx.fillStyle = rarTheme.frameInner;
  ctx.fillText(rarPillText, plaqueX + 30, plaqueY + 35);

  ctx.fillStyle = gradeTheme.subText;
  ctx.font = '600 16px "PingFang SC", "Microsoft YaHei", sans-serif';
  const packShort = pack?.shortName || pack?.name || '全息典藏';
  if (plaqueX + 28 + rarPillW < plaqueX + textMaxW + 10) {
    ctx.fillText(truncateText(ctx, packShort, textMaxW - rarPillW - 10), plaqueX + 30 + rarPillW, plaqueY + 36);
  }

  ctx.fillStyle = gradeTheme.titleText;
  ctx.font = '800 32px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(truncateText(ctx, cnName, textMaxW), plaqueX + 20, plaqueY + 84);

  const metaLine = [`NO.${serialShort}`, app.foilCode > 0 ? foilLabel : '原生典藏面', app.isBlackGold ? '黑金典范' : app.isRelic ? '千年遗物' : app.wearCategoryLabel]
    .filter(Boolean)
    .join(' · ');
  ctx.fillStyle = gradeTheme.subText;
  ctx.font = '600 18px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(truncateText(ctx, metaLine, textMaxW), plaqueX + 20, plaqueY + 118);

  // 特殊词条小印章
  const tagChips = [];
  if (app.isBlackGold) tagChips.push('♛ 黑金典范');
  else if (app.isGoldOrBetter) tagChips.push('★ 满评金标');
  if (app.isRelic) tagChips.push('时光封印');
  if (app.isLuckyWear) tagChips.push('吉祥靓号');
  if (tagChips.length === 0) tagChips.push(app.gradeTitle);

  let chipX = plaqueX + 20;
  const chipY = plaqueY + 129;
  ctx.font = '700 14px "PingFang SC", "Microsoft YaHei", sans-serif';
  for (const chip of tagChips.slice(0, 2)) {
    const tw = ctx.measureText(chip).width + 18;
    drawRoundRect(ctx, chipX, chipY, tw, 23, 11.5);
    ctx.fillStyle = `${gradeTheme.accent}2b`;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = `${gradeTheme.accent}aa`;
    ctx.stroke();
    ctx.fillStyle = gradeTheme.titleText;
    ctx.fillText(chip, chipX + 9, chipY + 16);
    chipX += tw + 8;
  }

  // 铭牌右侧：雕塑感数字评级印章（10★ / 10 / R10 / 9~1）
  const badgeW = 148;
  const badgeH = 128;
  const badgeX = plaqueX + plaqueW - badgeW - 16;
  const badgeY = plaqueY + 17;

  drawRoundRect(ctx, badgeX, badgeY, badgeW, badgeH, 16);
  const bGrad = ctx.createLinearGradient(badgeX, badgeY, badgeX + badgeW, badgeY + badgeH);
  bGrad.addColorStop(0, gradeTheme.badgeBg[0]);
  bGrad.addColorStop(1, gradeTheme.badgeBg[1]);
  ctx.fillStyle = bGrad;
  ctx.fill();
  ctx.lineWidth = app.isBlackGold ? 2.8 : 2.2;
  ctx.strokeStyle = gradeTheme.badgeStroke;
  ctx.stroke();

  if (app.isBlackGold || app.isRelic) {
    drawRoundRect(ctx, badgeX + 5, badgeY + 5, badgeW - 10, badgeH - 10, 12);
    ctx.lineWidth = 1;
    ctx.strokeStyle = `${gradeTheme.accent}88`;
    ctx.stroke();
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = gradeTheme.badgeText;
  ctx.font = '700 13px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(gradeTheme.sealSymbol, badgeX + badgeW / 2, badgeY + 23);

  const gradeFontSize = app.gradeShort.length >= 3 ? 50 : 60;
  ctx.font = `800 ${gradeFontSize}px "Georgia", "PingFang SC", serif`;
  ctx.fillText(app.gradeShort, badgeX + badgeW / 2, badgeY + 80);

  ctx.font = '700 16px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(app.gradeTitle, badgeX + badgeW / 2, badgeY + 111);
  ctx.textAlign = 'left';

  // 4. 中央内嵌卡槽与高清卡牌画作（9:16 居中裁切）
  const artW = 408;
  const artH = 724;
  const artX = Math.round((POSTER_W - artW) / 2);
  const artY = plaqueY + plaqueH + 22;

  ctx.save();
  ctx.shadowColor = `${rarTheme.glow}66`;
  ctx.shadowBlur = rarKey === 'common' ? 18 : 30;
  ctx.shadowOffsetY = 8;
  drawRoundRect(ctx, artX - 8, artY - 8, artW + 16, artH + 16, 26);
  ctx.fillStyle = '#090b0f';
  ctx.fill();
  ctx.restore();

  const img = await loadImageSafe(def?.image || '');
  ctx.save();
  drawRoundRect(ctx, artX, artY, artW, artH, 20);
  ctx.clip();
  if (img && img.naturalWidth > 0) {
    const imgRatio = img.naturalWidth / img.naturalHeight;
    const boxRatio = artW / artH;
    let dw = artW;
    let dh = artH;
    let dx = artX;
    let dy = artY;
    if (imgRatio > boxRatio) {
      dh = artH;
      dw = artH * imgRatio;
      dx = artX - (dw - artW) / 2;
    } else {
      dw = artW;
      dh = artW / imgRatio;
      dy = artY - (dh - artH) / 2;
    }
    ctx.drawImage(img, dx, dy, dw, dh);
  } else {
    const fallbackGrad = ctx.createLinearGradient(artX, artY, artX + artW, artY + artH);
    fallbackGrad.addColorStop(0, rarTheme.bgMid);
    fallbackGrad.addColorStop(1, rarTheme.bgBot);
    ctx.fillStyle = fallbackGrad;
    ctx.fillRect(artX, artY, artW, artH);
  }

  // 异画闪膜虹彩光泽带
  if (app.foilCode > 0) {
    const foilGrad = ctx.createLinearGradient(artX, artY, artX + artW, artY + artH);
    foilGrad.addColorStop(0, 'rgba(94, 234, 212, 0.14)');
    foilGrad.addColorStop(0.35, 'rgba(192, 132, 252, 0.10)');
    foilGrad.addColorStop(0.65, 'rgba(253, 224, 71, 0.12)');
    foilGrad.addColorStop(1, 'rgba(244, 114, 182, 0.16)');
    ctx.fillStyle = foilGrad;
    ctx.fillRect(artX, artY, artW, artH);
  }

  // 亚克力斜向玻璃反光带
  const sheen = ctx.createLinearGradient(artX, artY, artX + artW, artY + artH * 0.72);
  sheen.addColorStop(0, 'rgba(255,255,255,0.16)');
  sheen.addColorStop(0.28, 'rgba(255,255,255,0.03)');
  sheen.addColorStop(0.55, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.85, 'rgba(255,255,255,0.07)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(artX, artY, artW, artH);

  // R10 遗物暗角与朱红封印章
  if (app.isRelic) {
    const relicVig = ctx.createRadialGradient(
      artX + artW / 2,
      artY + artH * 0.45,
      artW * 0.25,
      artX + artW / 2,
      artY + artH / 2,
      artH * 0.62
    );
    relicVig.addColorStop(0, 'rgba(0,0,0,0)');
    relicVig.addColorStop(1, 'rgba(68, 24, 10, 0.48)');
    ctx.fillStyle = relicVig;
    ctx.fillRect(artX, artY, artW, artH);

    drawRoundRect(ctx, artX + artW - 108, artY + 18, 90, 32, 8);
    ctx.fillStyle = 'rgba(153, 27, 27, 0.88)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#fbbf24';
    ctx.stroke();
    ctx.fillStyle = '#fef3c7';
    ctx.textAlign = 'center';
    ctx.font = '700 14px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('时光封印', artX + artW - 63, artY + 39);
    ctx.textAlign = 'left';
  }
  ctx.restore();

  // 卡面双色高光边框
  drawRoundRect(ctx, artX, artY, artW, artH, 20);
  ctx.lineWidth = app.isBlackGold || app.isGoldOrBetter || app.isRelic || rarKey === 'live' ? 3.4 : 2.2;
  ctx.strokeStyle = app.isBlackGold
    ? '#ffd866'
    : app.isRelic
      ? '#e88b5a'
      : rarTheme.frameOuter || rarityMeta?.aura || gradeTheme.plaqueBorder;
  ctx.stroke();

  // 5. 三格差异化核心鉴定证书栏（磨损百分比 | 品相档位 | 馆藏分）
  const metricsY = artY + artH + 22;
  const metricsH = 74;
  const metricsW = plaqueW;
  const gap = 12;
  const cellW = (metricsW - gap * 2) / 3;
  const metricCells = [
    { label: '磨损百分比', val: app.wearPctStr, color: gradeTheme.metricTone },
    { label: '品相档位', val: app.wearCategoryLabel, color: rarTheme.frameInner },
    { label: '馆藏分', val: `${app.pointScore} 分`, color: '#ffd866' },
  ];
  metricCells.forEach((cell, i) => {
    const cx = plaqueX + i * (cellW + gap);
    drawRoundRect(ctx, cx, metricsY, cellW, metricsH, 14);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = `${gradeTheme.plaqueBorder}55`;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(226, 232, 240, 0.7)';
    ctx.font = '600 13px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(cell.label, cx + cellW / 2, metricsY + 25);

    ctx.fillStyle = cell.color;
    ctx.font = '800 22px "Georgia", "PingFang SC", sans-serif';
    ctx.fillText(cell.val, cx + cellW / 2, metricsY + 56);
    ctx.textAlign = 'left';
  });

  // 6. 底部藏家签名栏
  const footY = slabY + slabH + 46;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.font = '600 20px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(`藏家：${truncateText(ctx, collectorName || '星光藏家', 290)}`, slabX + 10, footY);

  ctx.textAlign = 'right';
  ctx.fillStyle = gradeTheme.subText;
  ctx.font = '600 18px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(`PRISM 典藏馆 · ${formatTodayDot()}`, slabX + slabW - 10, footY);
  ctx.textAlign = 'left';

  try {
    return canvas.toDataURL('image/png');
  } catch {
    return '';
  }
}

export function downloadPosterDataUrl(dataUrl, filename = 'prism-slab-card.png') {
  if (!dataUrl) return false;
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  return true;
}
