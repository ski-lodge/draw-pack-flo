/**
 * PRISM 纯 Canvas 亚克力封盒「典藏鉴卡海报」生成器（720×1180 PNG）
 * - 零外部依赖，0 KB 额外字体/贴图包体积
 * - 根据数字品相等级（10★ 黑金 / 10 金标 / R10 千年遗物 / 9 银 / 8 翠 / 7 冰 / 5~6 铜 / 1~4 铁）绘制差异化金属铭牌
 * - 自动兼容同源与跨源图片（CORS 兜底防 Canvas 污染）
 */

import { getCardCnName, RARITY_META } from '../cards-config.js';
import { evaluateCardAppraisal, foilCodeToLabel } from '../game/card-grading.js';

const POSTER_W = 720;
const POSTER_H = 1180;

const GRADE_THEMES = {
  'black-gold': {
    bgTop: '#0c0d10',
    bgBot: '#1b160c',
    plaqueBg: ['#111216', '#211c12'],
    plaqueBorder: '#f5cf6b',
    badgeBg: ['#121216', '#2a2210'],
    badgeStroke: '#ffe182',
    badgeText: '#ffd96a',
    subText: '#f5df9c',
    titleText: '#fff4d2',
    accent: '#ffd866',
  },
  gold: {
    bgTop: '#16120a',
    bgBot: '#291f0c',
    plaqueBg: ['#2d220e', '#4f3a12'],
    plaqueBorder: '#ffd45d',
    badgeBg: ['#ffdf7c', '#d89b1e'],
    badgeStroke: '#fff3c4',
    badgeText: '#231604',
    subText: '#ffe9a8',
    titleText: '#fff8e2',
    accent: '#ffca44',
  },
  relic: {
    bgTop: '#190f0c',
    bgBot: '#2b1912',
    plaqueBg: ['#2b1712', '#47261b'],
    plaqueBorder: '#e88b5a',
    badgeBg: ['#632216', '#9b3d24'],
    badgeStroke: '#f4b078',
    badgeText: '#ffe3c6',
    subText: '#f3c19d',
    titleText: '#ffecdc',
    accent: '#ee8a58',
  },
  silver: {
    bgTop: '#0e131a',
    bgBot: '#1b2430',
    plaqueBg: ['#1d2531', '#2f3c4e'],
    plaqueBorder: '#d6e3f5',
    badgeBg: ['#edf4ff', '#aebfd6'],
    badgeStroke: '#ffffff',
    badgeText: '#142030',
    subText: '#d6e3f5',
    titleText: '#f4f8ff',
    accent: '#cfe0f7',
  },
  emerald: {
    bgTop: '#0a1612',
    bgBot: '#112920',
    plaqueBg: ['#122b22', '#1d4637'],
    plaqueBorder: '#5ee8ad',
    badgeBg: ['#3cd293', '#15885c'],
    badgeStroke: '#aaf6d5',
    badgeText: '#052216',
    subText: '#9ef2cc',
    titleText: '#e9fff5',
    accent: '#4be3a2',
  },
  ice: {
    bgTop: '#0b141d',
    bgBot: '#132638',
    plaqueBg: ['#14283b', '#1e3c57'],
    plaqueBorder: '#69cfff',
    badgeBg: ['#7cd8ff', '#2a89c4'],
    badgeStroke: '#c8eeff',
    badgeText: '#072034',
    subText: '#a8e4ff',
    titleText: '#ecf8ff',
    accent: '#5ec9ff',
  },
  bronze: {
    bgTop: '#16110d',
    bgBot: '#291e16',
    plaqueBg: ['#2a1f17', '#423022'],
    plaqueBorder: '#d29969',
    badgeBg: ['#c78a57', '#7f4d28'],
    badgeStroke: '#f0c59f',
    badgeText: '#fff5ec',
    subText: '#e4be9c',
    titleText: '#fcf0e4',
    accent: '#d29969',
  },
  iron: {
    bgTop: '#111418',
    bgBot: '#1f252c',
    plaqueBg: ['#1f252d', '#313a45'],
    plaqueBorder: '#97a6b8',
    badgeBg: ['#576474', '#333d49'],
    badgeStroke: '#bcc8d6',
    badgeText: '#f0f5fa',
    subText: '#bec9d6',
    titleText: '#edf2f7',
    accent: '#97a6b8',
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
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}.${m}.${day}`;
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

export async function renderSlabPosterDataUrl({
  pack,
  def,
  copy,
  appraisal = null,
  collectorName = '星光藏家',
} = {}) {
  const app = appraisal || evaluateCardAppraisal(def, copy);
  const theme = GRADE_THEMES[app.gradeVisual] || GRADE_THEMES.silver;
  const cnName = getCardCnName(def);
  const serialShort = String(def?.serial || '001').split('/')[0];
  const rarityMeta = RARITY_META[def?.rarity] || RARITY_META.common;
  const foilLabel = foilCodeToLabel(app.foilCode);

  const canvas = document.createElement('canvas');
  canvas.width = POSTER_W;
  canvas.height = POSTER_H;
  const ctx = canvas.getContext('2d');

  // 1. 暗房画廊渐变背景 + 顶部星芒光晕
  const bgGrad = ctx.createLinearGradient(0, 0, 0, POSTER_H);
  bgGrad.addColorStop(0, theme.bgTop);
  bgGrad.addColorStop(1, theme.bgBot);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, POSTER_W, POSTER_H);

  const radGlow = ctx.createRadialGradient(POSTER_W / 2, 220, 30, POSTER_W / 2, 420, 520);
  radGlow.addColorStop(0, `${theme.accent}33`);
  radGlow.addColorStop(0.55, `${theme.accent}12`);
  radGlow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = radGlow;
  ctx.fillRect(0, 0, POSTER_W, POSTER_H);

  // 2. 亚克力鉴定封盒外壳（Acrylic Slab）
  const slabX = 48;
  const slabY = 44;
  const slabW = POSTER_W - 96;
  const slabH = POSTER_H - 134;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.56)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 18;
  drawRoundRect(ctx, slabX, slabY, slabW, slabH, 34);
  const slabFill = ctx.createLinearGradient(slabX, slabY, slabX + slabW, slabY + slabH);
  slabFill.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
  slabFill.addColorStop(0.4, 'rgba(255, 255, 255, 0.05)');
  slabFill.addColorStop(1, 'rgba(255, 255, 255, 0.11)');
  ctx.fillStyle = slabFill;
  ctx.fill();
  ctx.restore();

  drawRoundRect(ctx, slabX, slabY, slabW, slabH, 34);
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.stroke();

  drawRoundRect(ctx, slabX + 10, slabY + 10, slabW - 20, slabH - 20, 26);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = `${theme.plaqueBorder}55`;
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
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.34)';
    ctx.stroke();
  }

  // 3. 顶部金属鉴卡铭牌
  const plaqueX = slabX + 26;
  const plaqueY = slabY + 28;
  const plaqueW = slabW - 52;
  const plaqueH = 164;

  drawRoundRect(ctx, plaqueX, plaqueY, plaqueW, plaqueH, 20);
  const pGrad = ctx.createLinearGradient(plaqueX, plaqueY, plaqueX + plaqueW, plaqueY + plaqueH);
  pGrad.addColorStop(0, theme.plaqueBg[0]);
  pGrad.addColorStop(1, theme.plaqueBg[1]);
  ctx.fillStyle = pGrad;
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = theme.plaqueBorder;
  ctx.stroke();

  // 铭牌左侧信息
  const textMaxW = plaqueW - 196;
  ctx.fillStyle = theme.subText;
  ctx.font = '600 18px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(`PRISM 典藏鉴定 · ${pack?.shortName || pack?.name || '全息典藏'}`, plaqueX + 22, plaqueY + 36);

  ctx.fillStyle = theme.titleText;
  ctx.font = '700 32px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(truncateText(ctx, cnName, textMaxW), plaqueX + 22, plaqueY + 80);

  const metaLine = [
    `NO.${serialShort}`,
    app.wearCategoryLabel,
    `磨损 ${app.wearPctStr}`,
    app.foilCode > 0 ? foilLabel : '',
  ]
    .filter(Boolean)
    .join(' · ');
  ctx.fillStyle = theme.subText;
  ctx.font = '500 19px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(truncateText(ctx, metaLine, textMaxW), plaqueX + 22, plaqueY + 116);

  // 特殊词条小印章（黑金无瑕 / 千年遗物 / 吉祥靓号）
  const tagChips = [];
  if (app.isBlackGold) tagChips.push('黑金典范');
  else if (app.isGoldOrBetter) tagChips.push('满评金标');
  if (app.isRelic) tagChips.push('时光封印');
  if (app.isLuckyWear) tagChips.push('吉祥靓号');
  if (tagChips.length === 0) tagChips.push(app.gradeTitle);

  let chipX = plaqueX + 22;
  const chipY = plaqueY + 128;
  ctx.font = '600 15px "PingFang SC", "Microsoft YaHei", sans-serif';
  for (const chip of tagChips.slice(0, 2)) {
    const tw = ctx.measureText(chip).width + 20;
    drawRoundRect(ctx, chipX, chipY, tw, 24, 12);
    ctx.fillStyle = `${theme.accent}28`;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = `${theme.accent}99`;
    ctx.stroke();
    ctx.fillStyle = theme.titleText;
    ctx.fillText(chip, chipX + 10, chipY + 17);
    chipX += tw + 8;
  }

  // 铭牌右侧：大号数字评级徽章（10★ / 10 / R10 / 9~1）
  const badgeW = 148;
  const badgeH = 128;
  const badgeX = plaqueX + plaqueW - badgeW - 18;
  const badgeY = plaqueY + 18;

  drawRoundRect(ctx, badgeX, badgeY, badgeW, badgeH, 16);
  const bGrad = ctx.createLinearGradient(badgeX, badgeY, badgeX + badgeW, badgeY + badgeH);
  bGrad.addColorStop(0, theme.badgeBg[0]);
  bGrad.addColorStop(1, theme.badgeBg[1]);
  ctx.fillStyle = bGrad;
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = theme.badgeStroke;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = theme.badgeText;
  const gradeFontSize = app.gradeShort.length >= 3 ? 52 : 62;
  ctx.font = `800 ${gradeFontSize}px "Georgia", "PingFang SC", serif`;
  ctx.fillText(app.gradeShort, badgeX + badgeW / 2, badgeY + 78);

  ctx.font = '700 17px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(app.gradeTitle, badgeX + badgeW / 2, badgeY + 109);
  ctx.textAlign = 'left';

  // 4. 中央内嵌卡槽与高清卡牌画作（9:16 比例居中裁切）
  const artW = 434;
  const artH = 772;
  const artX = Math.round((POSTER_W - artW) / 2);
  const artY = plaqueY + plaqueH + 26;

  // 内嵌槽阴影边框
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;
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
    fallbackGrad.addColorStop(0, '#182230');
    fallbackGrad.addColorStop(1, '#0e131b');
    ctx.fillStyle = fallbackGrad;
    ctx.fillRect(artX, artY, artW, artH);
  }

  // 轻微亚克力斜向玻璃反光带
  const sheen = ctx.createLinearGradient(artX, artY, artX + artW, artY + artH * 0.72);
  sheen.addColorStop(0, 'rgba(255,255,255,0.14)');
  sheen.addColorStop(0.28, 'rgba(255,255,255,0.03)');
  sheen.addColorStop(0.55, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.85, 'rgba(255,255,255,0.06)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(artX, artY, artW, artH);

  // R10 千年遗物：羊皮卷暗角光晕点缀
  if (app.isRelic) {
    const relicVig = ctx.createRadialGradient(
      artX + artW / 2,
      artY + artH * 0.45,
      artW * 0.28,
      artX + artW / 2,
      artY + artH / 2,
      artH * 0.62
    );
    relicVig.addColorStop(0, 'rgba(0,0,0,0)');
    relicVig.addColorStop(1, 'rgba(62, 26, 12, 0.42)');
    ctx.fillStyle = relicVig;
    ctx.fillRect(artX, artY, artW, artH);
  }
  ctx.restore();

  // 卡面金线外框
  drawRoundRect(ctx, artX, artY, artW, artH, 20);
  ctx.lineWidth = app.isBlackGold || app.isGoldOrBetter || app.isRelic ? 3.2 : 2;
  ctx.strokeStyle =
    app.isBlackGold
      ? '#ffd866'
      : app.isRelic
        ? '#e88b5a'
        : rarityMeta?.aura || theme.plaqueBorder;
  ctx.stroke();

  // 5. 底部藏家签名栏
  const footY = slabY + slabH + 48;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
  ctx.font = '600 21px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(`藏家：${truncateText(ctx, collectorName || '星光藏家', 260)}`, slabX + 8, footY);

  ctx.textAlign = 'right';
  ctx.fillStyle = theme.subText;
  ctx.font = '600 20px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(`馆藏分 ${app.pointScore} · ${formatTodayDot()}`, slabX + slabW - 8, footY);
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
