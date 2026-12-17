/**
 * 高清卡面、卡背与铝箔包装贴图离屏烘焙器 + 艺术金属字雕刻 + 按需预加载器
 * - 彻底杜绝空白卡：所有卡面规范烘焙至独立 CanvasSource（autoGarbageCollect = false）
 * - 支持多 IP / 多卡包独立封面铭牌、独立卡背系列刻字与金属浮雕艺术字
 * - 同步预热 Tier-6 `LIVE RARE` 动态 GIF/Video 媒体队列
 */

import { Texture } from 'pixi.js';
import { PACK_BRAND, RARITY_META } from './cards-config.js';
import { rand } from './physics.js';
import {
  drawMetallicArtText,
  drawOrnamentalRule,
  drawTrackedText,
  FONT_ART,
  FONT_MONO,
  FONT_ORNATE,
  FONT_UI,
  measureTrackedText,
} from './render/art-text.js';
import { getOrLoadLiveMedia } from './render/live-media.js';

const imageCache = new Map(); // url -> Promise<HTMLImageElement>
const cardTextureCache = new Map(); // cardId -> Texture
const cardTexturePending = new Map(); // cardId -> Promise<Texture>
const placeholderCache = new Map(); // cardId -> Texture
const cardBackCache = new Map(); // seriesCode -> Texture
const badgeTextureCache = new Map();

function loadImageOnce(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = async () => {
      try {
        if (img.decode) await img.decode();
      } catch {}
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        resolve(img);
      } else {
        reject(new Error(`Empty decoded image: ${url}`));
      }
    };
    img.onerror = () => reject(new Error(`Failed to load image: ${url}`));
    img.src = url;
  });
}

export function loadImage(url, retries = 2) {
  if (imageCache.has(url)) return imageCache.get(url);

  const attempt = async (left) => {
    try {
      return await loadImageOnce(url);
    } catch (err) {
      if (left > 0) {
        await new Promise((r) => setTimeout(r, (3 - left) * 320));
        return attempt(left - 1);
      }
      imageCache.delete(url);
      throw err;
    }
  };

  const promise = attempt(retries);
  imageCache.set(url, promise);
  return promise;
}

export function getCachedCardFrontTexture(cardId) {
  return cardTextureCache.get(cardId) || null;
}

export async function preloadPackAssets(entries) {
  const tasks = entries.map(async ({ def }) => {
    try {
      await getOrBakeCardFrontTexture(def);
    } catch {}
    if (def.liveMedia) {
      getOrLoadLiveMedia(def).catch(() => {});
    }
  });
  await Promise.all(tasks);
}

export function prefetchIdleThumbs(cardPool) {
  const queue = cardPool.map((c) => c.thumb);
  let idx = 0;
  const pump = () => {
    const batch = 3;
    for (let i = 0; i < batch && idx < queue.length; i++, idx++) {
      loadImage(queue[idx], 1).catch(() => {});
    }
    if (idx < queue.length) {
      if ('requestIdleCallback' in window) {
        window.requestIdleCallback(pump, { timeout: 2500 });
      } else {
        setTimeout(pump, 350);
      }
    }
  };
  setTimeout(pump, 1500);
}

function createPersistentCanvasTexture(canvas) {
  const tex = Texture.from(canvas);
  tex.source.autoGarbageCollect = false;
  return tex;
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, rr);
}

function drawCoverImage(ctx, img, x, y, w, h, alignY = 0.35) {
  const imgRatio = img.naturalWidth / img.naturalHeight;
  const boxRatio = w / h;
  let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
  if (imgRatio > boxRatio) {
    sw = img.naturalHeight * boxRatio;
    sx = (img.naturalWidth - sw) * 0.5;
  } else {
    sh = img.naturalWidth / boxRatio;
    sy = (img.naturalHeight - sh) * alignY;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

/* ---------- 1. 镀铝复合膜补充包正/背面高清贴图（支持多 IP/多卡包与金属雕刻艺术字） ---------- */
export function bakePackFrontTexture(theme, isGodPack, emblemImg, packBrand = PACK_BRAND) {
  const brand = packBrand || PACK_BRAND;
  const W = 640;
  const H = 1016;
  const crimpH = H * 0.068;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  if (isGodPack) {
    const bgRad = ctx.createRadialGradient(W * 0.45, H * 0.46, W * 0.05, W * 0.48, H * 0.48, H * 0.65);
    bgRad.addColorStop(0, '#3d3159');
    bgRad.addColorStop(0.58, '#1c172e');
    bgRad.addColorStop(1, '#0b0914');
    ctx.fillStyle = bgRad;
    ctx.fillRect(0, 0, W, H);

    const holoGrad = ctx.createLinearGradient(0, 0, W, H);
    holoGrad.addColorStop(0, 'rgba(255, 218, 106, 0.46)');
    holoGrad.addColorStop(0.35, 'rgba(0, 245, 212, 0.24)');
    holoGrad.addColorStop(0.68, 'rgba(255, 108, 214, 0.28)');
    holoGrad.addColorStop(1, 'rgba(255, 214, 102, 0.50)');
    ctx.fillStyle = holoGrad;
    ctx.fillRect(0, 0, W, H);
  } else {
    const bgRad = ctx.createRadialGradient(W * 0.44, H * 0.47, W * 0.04, W * 0.46, H * 0.47, H * 0.62);
    bgRad.addColorStop(0, theme.highlight);
    bgRad.addColorStop(0.34, theme.color);
    bgRad.addColorStop(0.76, theme.color);
    bgRad.addColorStop(1, theme.shadow);
    ctx.fillStyle = bgRad;
    ctx.fillRect(0, 0, W, H);

    const centerSheen = ctx.createRadialGradient(W * 0.44, H * 0.45, 10, W * 0.44, H * 0.45, W * 0.62);
    centerSheen.addColorStop(0, 'rgba(255,255,255,0.34)');
    centerSheen.addColorStop(0.55, 'rgba(255,255,255,0.06)');
    centerSheen.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = centerSheen;
    ctx.fillRect(0, 0, W, H);
  }

  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let x = 0; x < W; x += 4) ctx.fillRect(x, 0, 1.2, H);

  const sideVol = ctx.createLinearGradient(0, 0, W, 0);
  sideVol.addColorStop(0, 'rgba(0,0,0,0.42)');
  sideVol.addColorStop(0.036, 'rgba(255,255,255,0.26)');
  sideVol.addColorStop(0.11, 'rgba(0,0,0,0)');
  sideVol.addColorStop(0.88, 'rgba(0,0,0,0)');
  sideVol.addColorStop(0.945, 'rgba(255,255,255,0.14)');
  sideVol.addColorStop(1, 'rgba(0,0,0,0.48)');
  ctx.fillStyle = sideVol;
  ctx.fillRect(0, crimpH, W, H - crimpH * 2);

  drawCrimpBand(ctx, W, 0, crimpH, isGodPack);
  drawCrimpBand(ctx, W, H - crimpH, crimpH, isGodPack);

  ctx.fillStyle = 'rgba(0,0,0,0.46)';
  ctx.fillRect(0, crimpH, W, 2.5);
  ctx.fillStyle = isGodPack ? 'rgba(255,232,160,0.52)' : 'rgba(255,255,255,0.36)';
  ctx.fillRect(0, crimpH + 2.5, W, 2.5);

  ctx.fillStyle = 'rgba(0,0,0,0.48)';
  ctx.fillRect(0, H - crimpH - 2.5, W, 2.5);
  ctx.fillStyle = isGodPack ? 'rgba(255,232,160,0.42)' : 'rgba(255,255,255,0.28)';
  ctx.fillRect(0, H - crimpH - 5, W, 2.5);

  ctx.save();
  for (let x = 0; x < W; ) {
    const rw = rand(W * 0.006, W * 0.026);
    const rh = rand(H * 0.032, H * 0.084);
    const g = ctx.createLinearGradient(0, crimpH, 0, crimpH + rh);
    const op = rand(0.08, 0.34);
    g.addColorStop(0, `rgba(255,255,255,${op.toFixed(3)})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, crimpH, rw, rh);
    x += rw + rand(0, W * 0.014);
  }
  ctx.beginPath();
  ctx.moveTo(0, H - crimpH);
  ctx.lineTo(0, H * 0.916);
  for (let x = 0; x < W; ) {
    const segW = rand(W * 0.03, W * 0.07);
    const peak = x + segW * rand(0.35, 0.65);
    x = Math.min(W, x + segW);
    ctx.quadraticCurveTo(peak, rand(H * 0.87, H * 0.9), x, rand(H * 0.912, H * 0.918));
  }
  ctx.lineTo(W, H - crimpH);
  ctx.closePath();
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  ctx.fill();
  ctx.restore();

  // 顶部易撕提示（等宽科技铭文）
  ctx.save();
  ctx.font = `700 ${Math.round(W * 0.026)}px ${FONT_MONO}`;
  ctx.fillStyle = isGodPack ? 'rgba(255, 240, 190, 0.92)' : 'rgba(255, 255, 255, 0.88)';
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;
  drawTrackedText(ctx, brand.tearHint, W * 0.085, crimpH + H * 0.027, W * 0.0045);
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = isGodPack ? 'rgba(255, 228, 148, 0.56)' : 'rgba(255, 255, 255, 0.52)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(W * 0.05, H * 0.114);
  ctx.lineTo(W * 0.95, H * 0.114);
  ctx.stroke();
  ctx.restore();

  const frameX = W * 0.075;
  const frameY = H * 0.202;
  const frameW = W * 0.85;
  const frameH = H - crimpH - H * 0.028 - frameY;
  const frameR = W * 0.032;

  ctx.save();
  roundRectPath(ctx, frameX, frameY, frameW, frameH, frameR);
  const frameFill = ctx.createLinearGradient(0, frameY, 0, frameY + frameH);
  frameFill.addColorStop(0, 'rgba(255,255,255,0.09)');
  frameFill.addColorStop(0.28, 'rgba(255,255,255,0)');
  frameFill.addColorStop(1, 'rgba(0,0,0,0.24)');
  ctx.fillStyle = frameFill;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = isGodPack ? 'rgba(255, 224, 132, 0.56)' : 'rgba(255, 255, 255, 0.30)';
  ctx.stroke();
  ctx.restore();

  // 金属浮雕艺术字主标（Cinzel Decorative + 多重拉丝鎏金/铂金/极光工艺）
  const headerY = frameY + frameW * 0.135;
  const logoSize = Math.round(W * (brand.logo.length > 5 ? 0.074 : 0.092));
  drawMetallicArtText(ctx, brand.logo, frameX + frameW * 0.055, headerY, {
    font: `700 ${logoSize}px ${FONT_ORNATE}`,
    preset: isGodPack ? 'gold' : brand.artPreset || 'platinum',
    align: 'left',
    baseline: 'alphabetic',
    tracking: W * 0.008,
    maxWidth: frameW * 0.53,
    strokeWidth: 2.8,
    glowBlur: isGodPack ? 16 : 11,
    shadowOffsetY: 4,
    lineHeight: logoSize,
  });

  // 右上角系列/欧皇金属铭牌胶囊
  const tagText = isGodPack ? 'GOD PACK · LIVE' : `${theme.name} · ${theme.code}`;
  ctx.save();
  ctx.font = `700 ${Math.round(W * 0.0235)}px ${FONT_MONO}`;
  const pillTextW = measureTrackedText(ctx, tagText, W * 0.002);
  const pillW = pillTextW + W * 0.052;
  const pillH = W * 0.054;
  const pillX = frameX + frameW * 0.94 - pillW;
  const pillY = headerY - pillH * 0.84;
  roundRectPath(ctx, pillX, pillY, pillW, pillH, pillH * 0.5);
  ctx.fillStyle = isGodPack ? 'rgba(34, 24, 8, 0.74)' : 'rgba(8, 12, 28, 0.42)';
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = isGodPack ? 'rgba(255, 218, 118, 0.82)' : 'rgba(255, 255, 255, 0.38)';
  ctx.stroke();
  ctx.fillStyle = isGodPack ? '#ffe699' : 'rgba(255,255,255,0.94)';
  ctx.textBaseline = 'middle';
  drawTrackedText(ctx, tagText, pillX + W * 0.026, pillY + pillH * 0.52, W * 0.002);
  ctx.restore();

  // 中央圆形收藏徽章
  const cx = W * 0.5;
  const cy = frameY + frameH * 0.525;
  const haloR = frameW * 0.39;

  ctx.save();
  const haloGlow = ctx.createRadialGradient(cx, cy, haloR * 0.3, cx, cy, haloR * 1.12);
  haloGlow.addColorStop(0, isGodPack ? 'rgba(255, 218, 120, 0.30)' : 'rgba(255, 255, 255, 0.22)');
  haloGlow.addColorStop(0.75, 'rgba(255, 255, 255, 0.04)');
  haloGlow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = haloGlow;
  ctx.beginPath();
  ctx.arc(cx, cy, haloR * 1.12, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = isGodPack ? 'rgba(255, 224, 130, 0.48)' : 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(cx, cy, haloR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([5, 7]);
  ctx.strokeStyle = isGodPack ? 'rgba(255, 224, 130, 0.32)' : 'rgba(255, 255, 255, 0.18)';
  ctx.beginPath();
  ctx.arc(cx, cy, haloR * 1.07, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  const artR = haloR * 0.89;
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.52)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 12;
  ctx.beginPath();
  ctx.arc(cx, cy, artR, 0, Math.PI * 2);
  ctx.fillStyle = '#0d1020';
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, artR, 0, Math.PI * 2);
  ctx.clip();
  if (emblemImg) {
    drawCoverImage(ctx, emblemImg, cx - artR, cy - artR, artR * 2, artR * 2, 0.42);
  }
  const rimVig = ctx.createRadialGradient(cx, cy, artR * 0.62, cx, cy, artR);
  rimVig.addColorStop(0, 'rgba(0,0,0,0)');
  rimVig.addColorStop(1, 'rgba(6,8,18,0.45)');
  ctx.fillStyle = rimVig;
  ctx.fillRect(cx - artR, cy - artR, artR * 2, artR * 2);

  const glassArc = ctx.createLinearGradient(cx - artR, cy - artR, cx + artR * 0.4, cy + artR * 0.3);
  glassArc.addColorStop(0, 'rgba(255,255,255,0.22)');
  glassArc.addColorStop(0.42, 'rgba(255,255,255,0.02)');
  glassArc.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glassArc;
  ctx.fillRect(cx - artR, cy - artR, artR * 2, artR * 2);
  ctx.restore();

  ctx.strokeStyle = isGodPack ? 'rgba(255, 224, 134, 0.88)' : 'rgba(255, 255, 255, 0.66)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, artR, 0, Math.PI * 2);
  ctx.stroke();

  const starColor = isGodPack ? '#ffe494' : '#ffffff';
  drawFourPointStar(ctx, cx, cy - haloR, 9, starColor);
  drawFourPointStar(ctx, cx, cy + haloR, 9, starColor);
  drawFourPointStar(ctx, cx - haloR, cy, 7, starColor);
  drawFourPointStar(ctx, cx + haloR, cy, 7, starColor);
  ctx.restore();

  // 底部系列雕刻铭文 + 菱形装饰分割线
  const footY = H - crimpH - H * 0.088;
  drawMetallicArtText(ctx, brand.footerLeft, W * 0.12, footY, {
    font: `700 ${Math.round(W * 0.029)}px ${FONT_ART}`,
    preset: isGodPack ? 'gold' : 'platinum',
    align: 'left',
    baseline: 'alphabetic',
    tracking: W * 0.0025,
    maxWidth: W * 0.46,
    strokeWidth: 1.2,
    glowBlur: 6,
    shadowOffsetY: 2,
    lineHeight: Math.round(W * 0.03),
    specular: false,
  });

  drawMetallicArtText(ctx, brand.footerRight, W * 0.88, footY, {
    font: `700 ${Math.round(W * 0.027)}px ${FONT_ART}`,
    preset: isGodPack ? 'gold' : 'platinum',
    align: 'right',
    baseline: 'alphabetic',
    tracking: W * 0.0025,
    maxWidth: W * 0.30,
    strokeWidth: 1.2,
    glowBlur: 6,
    shadowOffsetY: 2,
    lineHeight: Math.round(W * 0.03),
    specular: false,
  });

  drawOrnamentalRule(
    ctx,
    W * 0.12,
    W * 0.88,
    footY + H * 0.013,
    isGodPack ? 'rgba(255, 224, 134, 0.58)' : 'rgba(255, 255, 255, 0.36)',
    4.2
  );

  ctx.save();
  ctx.font = `600 ${Math.round(W * 0.0205)}px ${FONT_MONO}`;
  ctx.fillStyle = isGodPack ? 'rgba(255, 234, 174, 0.84)' : 'rgba(255,255,255,0.72)';
  const specW = measureTrackedText(ctx, brand.microSpec, W * 0.0022);
  drawTrackedText(ctx, brand.microSpec, (W - specW) * 0.5, footY + H * 0.036, W * 0.0022);
  ctx.restore();

  return createPersistentCanvasTexture(canvas);
}

export function bakePackBackTexture(theme, isGodPack, packBrand = PACK_BRAND) {
  const brand = packBrand || PACK_BRAND;
  const W = 640;
  const H = 1016;
  const crimpH = H * 0.068;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  if (isGodPack) {
    const bgRad = ctx.createRadialGradient(W * 0.5, H * 0.46, W * 0.05, W * 0.5, H * 0.46, H * 0.65);
    bgRad.addColorStop(0, '#362b4f');
    bgRad.addColorStop(0.6, '#181428');
    bgRad.addColorStop(1, '#090710');
    ctx.fillStyle = bgRad;
    ctx.fillRect(0, 0, W, H);
  } else {
    const bgRad = ctx.createRadialGradient(W * 0.5, H * 0.47, W * 0.06, W * 0.5, H * 0.47, H * 0.62);
    bgRad.addColorStop(0, theme.highlight);
    bgRad.addColorStop(0.36, theme.color);
    bgRad.addColorStop(1, theme.shadow);
    ctx.fillStyle = bgRad;
    ctx.fillRect(0, 0, W, H);
  }

  drawCrimpBand(ctx, W, 0, crimpH, isGodPack);
  drawCrimpBand(ctx, W, H - crimpH, crimpH, isGodPack);

  const boxX = W * 0.1;
  const boxY = H * 0.22;
  const boxW = W * 0.8;
  const boxH = H * 0.25;
  roundRectPath(ctx, boxX, boxY, boxW, boxH, W * 0.028);
  ctx.fillStyle = 'rgba(6, 10, 24, 0.28)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const backLogoSize = Math.round(W * (brand.logo.length > 5 ? 0.072 : 0.086));
  drawMetallicArtText(ctx, brand.logo, W * 0.5, boxY + boxH * 0.34, {
    font: `700 ${backLogoSize}px ${FONT_ORNATE}`,
    preset: isGodPack ? 'gold' : brand.artPreset || 'platinum',
    align: 'center',
    baseline: 'alphabetic',
    tracking: W * 0.008,
    maxWidth: boxW * 0.82,
    strokeWidth: 2.2,
    glowBlur: 10,
    shadowOffsetY: 3,
    lineHeight: backLogoSize,
  });

  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = `600 ${Math.round(W * 0.032)}px ${FONT_ART}`;
  const lines = brand.backHeadline.split('\n');
  lines.forEach((ln, i) => ctx.fillText(ln, W * 0.5, boxY + boxH * 0.57 + i * W * 0.056));

  ctx.fillStyle = 'rgba(255,255,255,0.58)';
  ctx.font = `600 ${Math.round(W * 0.0205)}px ${FONT_MONO}`;
  ctx.fillText(brand.backSpec, W * 0.5, boxY + boxH * 0.89);
  ctx.restore();

  const finX = W * 0.445;
  const finW = W * 0.11;
  const finGrad = ctx.createLinearGradient(finX, 0, finX + finW, 0);
  finGrad.addColorStop(0, 'rgba(0,0,0,0.38)');
  finGrad.addColorStop(0.45, 'rgba(255,255,255,0.22)');
  finGrad.addColorStop(1, 'rgba(0,0,0,0.3)');
  ctx.fillStyle = finGrad;
  ctx.fillRect(finX, 0, finW, H);
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  for (let y = 0; y < H; y += 8) ctx.fillRect(finX, y, finW, 2);

  const bcX = W * 0.28;
  const bcW = W * 0.44;
  const bcH = H * 0.092;
  const bcY = H - crimpH - H * 0.06 - bcH;
  roundRectPath(ctx, bcX, bcY, bcW, bcH, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.94)';
  ctx.fill();
  const padX = 16;
  const padY = 12;
  ctx.fillStyle = '#101218';
  const pattern = [4, 2, 2, 6, 6, 4, 2, 2, 8, 3, 4, 2, 2, 5, 6, 3, 2, 4, 6, 2, 4, 3, 2, 6, 4];
  let cx = bcX + padX;
  let draw = true;
  let pi = 0;
  while (cx < bcX + bcW - padX - 4) {
    const bw = pattern[pi % pattern.length];
    if (draw) ctx.fillRect(cx, bcY + padY, Math.min(bw, bcX + bcW - padX - cx), bcH - padY * 2);
    cx += bw;
    draw = !draw;
    pi++;
  }

  return createPersistentCanvasTexture(canvas);
}

function drawCrimpBand(ctx, W, y0, h, isGodPack) {
  const step = 10;
  for (let x = 0; x < W; x += step) {
    ctx.fillStyle = 'rgba(0,0,0,0.36)';
    ctx.fillRect(x, y0, 2.6, h);
    ctx.fillStyle = isGodPack ? 'rgba(255,226,138,0.32)' : 'rgba(255,255,255,0.22)';
    ctx.fillRect(x + 2.6, y0, 2.6, h);
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.fillRect(x + 5.2, y0, 4.8, h);
  }
}

function drawFourPointStar(ctx, cx, cy, r, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r * 0.26, cy - r * 0.26);
  ctx.lineTo(cx + r, cy);
  ctx.lineTo(cx + r * 0.26, cy + r * 0.26);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r * 0.26, cy + r * 0.26);
  ctx.lineTo(cx - r, cy);
  ctx.lineTo(cx - r * 0.26, cy - r * 0.26);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/* ---------- 2. 精密星盘玑镂压纹卡背（支持按卡包系列独立刻字） ---------- */
export function getCardBackTexture(packBrand = PACK_BRAND) {
  const brand = packBrand || PACK_BRAND;
  const cacheKey = `${brand.seriesCode || 'PRISM'}|${brand.backTag || 'PRISM COLLECTIBLE'}`;
  if (cardBackCache.has(cacheKey)) return cardBackCache.get(cacheKey);

  const W = 540;
  const H = 960;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const bg = ctx.createLinearGradient(0, 0, W * 0.45, H);
  bg.addColorStop(0, '#171c34');
  bg.addColorStop(0.52, '#0b0e1d');
  bg.addColorStop(1, '#14172b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const cx = W * 0.5;
  const cy = H * 0.472;

  const core = ctx.createRadialGradient(cx, cy, 10, cx, cy, W * 0.65);
  core.addColorStop(0, 'rgba(124, 152, 255, 0.24)');
  core.addColorStop(0.65, 'rgba(124, 152, 255, 0.04)');
  core.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(255,255,255,0.036)';
  ctx.lineWidth = 1.6;
  for (let r = 24; r < H * 0.65; r += 22) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  const gold = '228, 211, 168';
  ctx.strokeStyle = `rgba(${gold}, 0.28)`;
  ctx.lineWidth = 2.4;
  roundRectPath(ctx, 36, 36, W - 72, H - 72, 26);
  ctx.stroke();

  ctx.save();
  ctx.setLineDash([7, 8]);
  ctx.strokeStyle = `rgba(${gold}, 0.16)`;
  ctx.lineWidth = 1.8;
  roundRectPath(ctx, 52, 52, W - 104, H - 104, 18);
  ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = `rgba(${gold}, 0.34)`;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(36, 92); ctx.lineTo(92, 36);
  ctx.moveTo(W - 92, 36); ctx.lineTo(W - 36, 92);
  ctx.moveTo(36, H - 92); ctx.lineTo(92, H - 36);
  ctx.moveTo(W - 92, H - 36); ctx.lineTo(W - 36, H - 92);
  ctx.stroke();

  const r1 = W * 0.34;
  const r2 = W * 0.285;
  ctx.strokeStyle = `rgba(${gold}, 0.18)`;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(cx, cy, r1, 0, Math.PI * 2);
  ctx.stroke();

  ctx.save();
  ctx.setLineDash([6, 9]);
  ctx.strokeStyle = `rgba(${gold}, 0.28)`;
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.arc(cx, cy, r2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  for (const ang of [-32, 32]) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((ang * Math.PI) / 180);
    ctx.strokeStyle = `rgba(${gold}, 0.24)`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, W * 0.34, W * 0.135, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  drawCompassStar(ctx, cx, cy, W * 0.36, W * 0.058, `rgba(${gold}, 0.08)`, `rgba(${gold}, 0.38)`, 2.2);
  drawCompassStar(ctx, cx, cy, W * 0.25, W * 0.036, null, `rgba(${gold}, 0.30)`, 1.8);

  const crestR = W * 0.125;
  ctx.save();
  const crestGrad = ctx.createRadialGradient(cx - crestR * 0.3, cy - crestR * 0.3, 4, cx, cy, crestR);
  crestGrad.addColorStop(0, 'rgba(255, 255, 255, 0.42)');
  crestGrad.addColorStop(0.55, 'rgba(42, 54, 108, 0.92)');
  crestGrad.addColorStop(1, 'rgba(18, 24, 56, 0.98)');
  ctx.fillStyle = crestGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, crestR, 0, Math.PI * 2);
  ctx.fill();

  const rainbowRing = ctx.createLinearGradient(cx - crestR, cy - crestR, cx + crestR, cy + crestR);
  rainbowRing.addColorStop(0, '#ff87b8');
  rainbowRing.addColorStop(0.25, '#ffd878');
  rainbowRing.addColorStop(0.5, '#00f5d4');
  rainbowRing.addColorStop(0.75, '#a896ff');
  rainbowRing.addColorStop(1, '#ff87b8');
  ctx.strokeStyle = rainbowRing;
  ctx.lineWidth = 3.2;
  ctx.stroke();

  ctx.fillStyle = '#fff6dc';
  ctx.shadowColor = 'rgba(255, 230, 168, 0.7)';
  ctx.shadowBlur = 16;
  ctx.font = `700 ${Math.round(W * 0.09)}px ${FONT_ART}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('◆', cx, cy + 2);
  ctx.restore();

  // 卡背上下雕刻烫金艺术字铭文
  drawMetallicArtText(ctx, brand.seriesCode || 'PRISM · S01', W * 0.5, H * 0.105, {
    font: `700 ${Math.round(W * 0.036)}px ${FONT_ART}`,
    preset: 'gold',
    align: 'center',
    baseline: 'middle',
    tracking: W * 0.0085,
    maxWidth: W * 0.74,
    strokeWidth: 1.2,
    glowBlur: 8,
    shadowOffsetY: 2,
    lineHeight: Math.round(W * 0.04),
    specular: false,
  });

  drawMetallicArtText(ctx, brand.backTag || 'PRISM COLLECTIBLE', W * 0.5, H * 0.895, {
    font: `700 ${Math.round(W * 0.032)}px ${FONT_ART}`,
    preset: 'gold',
    align: 'center',
    baseline: 'middle',
    tracking: W * 0.009,
    maxWidth: W * 0.74,
    strokeWidth: 1.2,
    glowBlur: 8,
    shadowOffsetY: 2,
    lineHeight: Math.round(W * 0.036),
    specular: false,
  });

  ctx.strokeStyle = `rgba(${gold}, 0.34)`;
  ctx.lineWidth = 3;
  roundRectPath(ctx, 2, 2, W - 4, H - 4, W * 0.052);
  ctx.stroke();

  const tex = createPersistentCanvasTexture(canvas);
  cardBackCache.set(cacheKey, tex);
  return tex;
}

function drawCompassStar(ctx, cx, cy, outerR, innerR, fillStyle, strokeStyle, lineWidth) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerR);
  ctx.lineTo(cx + innerR, cy - innerR);
  ctx.lineTo(cx + outerR, cy);
  ctx.lineTo(cx + innerR, cy + innerR);
  ctx.lineTo(cx, cy + outerR);
  ctx.lineTo(cx - innerR, cy + innerR);
  ctx.lineTo(cx - outerR, cy);
  ctx.lineTo(cx - innerR, cy - innerR);
  ctx.closePath();
  if (fillStyle) {
    ctx.fillStyle = fillStyle;
    ctx.fill();
  }
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
  ctx.restore();
}

/* ---------- 3. 深色典藏占位底图（贴图加载中或异常时优雅兜底，彻底杜绝纯白卡） ---------- */
export function getCardPlaceholderTexture(def) {
  if (placeholderCache.has(def.id)) return placeholderCache.get(def.id);
  const W = 540;
  const H = 960;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, def.frameColors[0] || '#1b2034');
  bg.addColorStop(0.5, '#121626');
  bg.addColorStop(1, '#090c16');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  roundRectPath(ctx, W * 0.064, H * 0.042, W * 0.872, H * 0.645, W * 0.034);
  ctx.fillStyle = 'rgba(10, 14, 24, 0.72)';
  ctx.fill();
  ctx.strokeStyle = def.rarity === 'live' ? 'rgba(0, 245, 212, 0.5)' : 'rgba(232, 212, 162, 0.36)';
  ctx.lineWidth = 2;
  ctx.stroke();

  drawCompassStar(ctx, W * 0.5, H * 0.36, 56, 12, 'rgba(232, 212, 162, 0.14)', 'rgba(232, 212, 162, 0.55)', 2);

  roundRectPath(ctx, W * 0.064, H * 0.706, W * 0.872, H * 0.252, W * 0.03);
  ctx.fillStyle = 'rgba(14, 18, 30, 0.9)';
  ctx.fill();

  drawMetallicArtText(ctx, def.name, W * 0.108, H * 0.785, {
    font: `700 32px ${FONT_ART}`,
    preset: def.rarity === 'live' ? 'aurora' : 'gold',
    align: 'left',
    baseline: 'alphabetic',
    tracking: 1.2,
    maxWidth: W * 0.78,
    strokeWidth: 1.2,
    glowBlur: 8,
    shadowOffsetY: 2,
    lineHeight: 34,
  });

  ctx.fillStyle = 'rgba(230, 224, 212, 0.72)';
  ctx.font = `500 20px ${FONT_UI}`;
  ctx.fillText(def.trait, W * 0.108, H * 0.84, W * 0.78);
  ctx.font = `600 17px ${FONT_MONO}`;
  ctx.fillText(`NO. ${def.serial}`, W * 0.108, H * 0.91);
  drawRarityCrestCanvas(ctx, W * 0.86, H * 0.90, 34, def.rarity);

  const tex = createPersistentCanvasTexture(canvas);
  placeholderCache.set(def.id, tex);
  return tex;
}

/* ---------- 4. 典藏卡正面高清贴图烘焙（全卡 CanvasSource 持久化缓存 + 艺术雕刻铭牌） ---------- */
export function getOrBakeCardFrontTexture(def) {
  if (cardTextureCache.has(def.id)) {
    return Promise.resolve(cardTextureCache.get(def.id));
  }
  if (cardTexturePending.has(def.id)) {
    return cardTexturePending.get(def.id);
  }

  const job = (async () => {
    try {
      const img = await loadImage(def.image, 2);
      if (cardTextureCache.has(def.id)) return cardTextureCache.get(def.id);
      const tex = def.fullArt ? bakeFullArtCardTexture(def, img) : bakeFramedCardTexture(def, img);
      cardTextureCache.set(def.id, tex);
      return tex;
    } finally {
      cardTexturePending.delete(def.id);
    }
  })();

  cardTexturePending.set(def.id, job);
  return job;
}

function bakeFullArtCardTexture(def, artImg) {
  const W = 720;
  const H = 1280;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0e101c';
  ctx.fillRect(0, 0, W, H);
  // 保持全幅原画 100% 纯净无文字遮挡；稀有度与异画工艺改由底部角落紧凑 3D 纯图标徽章展示
  drawCoverImage(ctx, artImg, 0, 0, W, H, 0.5);
  return createPersistentCanvasTexture(canvas);
}

function drawFrameMicroPattern(ctx, W, H, rarity) {
  ctx.save();
  if (rarity === 'ultra') {
    // 皇家日冕放射暗纹
    const cx = W * 0.5;
    const cy = H * 0.34;
    ctx.strokeStyle = 'rgba(255, 252, 235, 0.16)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 36; i++) {
      const ang = (i * Math.PI * 2) / 36;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * 40, cy + Math.sin(ang) * 40);
      ctx.lineTo(cx + Math.cos(ang) * H * 0.75, cy + Math.sin(ang) * H * 0.75);
      ctx.stroke();
    }
  } else if (rarity === 'holo') {
    // 几何棱镜斜交晶格暗纹
    ctx.strokeStyle = 'rgba(160, 236, 255, 0.085)';
    ctx.lineWidth = 1;
    const step = 28;
    for (let d = -H; d < W + H; d += step) {
      ctx.beginPath();
      ctx.moveTo(d, 0);
      ctx.lineTo(d + H * 0.58, H);
      ctx.moveTo(d + H * 0.58, 0);
      ctx.lineTo(d, H);
      ctx.stroke();
    }
  } else if (rarity === 'rare') {
    // 星盘同心轨线暗纹
    ctx.strokeStyle = 'rgba(205, 195, 255, 0.075)';
    ctx.lineWidth = 1.1;
    for (let r = 90; r < H * 0.75; r += 36) {
      ctx.beginPath();
      ctx.arc(W * 0.5, H * 0.36, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else {
    // 温润亚麻细织纹
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    for (let y = 8; y < H; y += 10) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawCornerFiligree(ctx, W, H, colorMain, colorSub) {
  ctx.save();
  const m = W * 0.036;
  const arm = W * 0.068;
  ctx.strokeStyle = colorMain;
  ctx.lineWidth = 2.1;

  const corners = [
    [m, H * 0.022, 1, 1],
    [W - m, H * 0.022, -1, 1],
    [m, H * 0.978, 1, -1],
    [W - m, H * 0.978, -1, -1],
  ];
  for (const [cx, cy, sx, sy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + sy * arm);
    ctx.lineTo(cx, cy + sy * 8);
    ctx.quadraticCurveTo(cx, cy, cx + sx * 8, cy);
    ctx.lineTo(cx + sx * arm, cy);
    ctx.stroke();

    drawFourPointStar(ctx, cx + sx * 12, cy + sy * 12, 4.5, colorSub);
  }

  // 顶部中央典藏星徽横饰
  const topY = H * 0.029;
  ctx.strokeStyle = colorSub;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(W * 0.35, topY);
  ctx.lineTo(W * 0.468, topY);
  ctx.moveTo(W * 0.532, topY);
  ctx.lineTo(W * 0.65, topY);
  ctx.stroke();
  drawFourPointStar(ctx, W * 0.5, topY, 5.5, colorMain);
  ctx.restore();
}

function drawFacetedGem(ctx, cx, cy, r, fillTop, fillBot, rimColor) {
  ctx.save();
  const g = ctx.createLinearGradient(cx, cy - r, cx, cy + r);
  g.addColorStop(0, fillTop);
  g.addColorStop(1, fillBot);
  ctx.fillStyle = g;
  ctx.strokeStyle = rimColor;
  ctx.lineWidth = 1.3;

  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r * 0.78, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r * 0.78, cy);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 左上切面高光
  ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 0.86);
  ctx.lineTo(cx, cy);
  ctx.lineTo(cx - r * 0.66, cy);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}


/** 绘制与图鉴等级说明完全一致的 6 阶稀有度精雕宝石徽标（Canvas 2D 矢量版） */
export function drawRarityCrestCanvas(ctx, cx, cy, size, rarity) {
  const s = size / 36;
  ctx.save();
  ctx.translate(cx - size * 0.5, cy - size * 0.5);
  ctx.scale(s, s);

  if (rarity === 'live') {
    const g = ctx.createLinearGradient(0, 0, 36, 36);
    g.addColorStop(0, '#00f5d4');
    g.addColorStop(0.48, '#a78bfa');
    g.addColorStop(1, '#ff66dc');
    ctx.beginPath();
    ctx.arc(18, 18, 15, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(10, 22, 34, 0.72)';
    ctx.fill();
    ctx.strokeStyle = g;
    ctx.lineWidth = 2.0;
    ctx.stroke();

    ctx.save();
    ctx.setLineDash([2.5, 2.5]);
    ctx.beginPath();
    ctx.arc(18, 18, 11.5, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 229, 143, 0.7)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();

    ctx.beginPath();
    ctx.moveTo(18, 4.5); ctx.lineTo(21.2, 14.8); ctx.lineTo(31.5, 18);
    ctx.lineTo(21.2, 21.2); ctx.lineTo(18, 31.5); ctx.lineTo(14.8, 21.2);
    ctx.lineTo(4.5, 18); ctx.lineTo(14.8, 14.8); ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(18, 18, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  } else if (rarity === 'secret') {
    const g = ctx.createLinearGradient(0, 0, 36, 36);
    g.addColorStop(0, '#ffe28a');
    g.addColorStop(0.52, '#ff66dc');
    g.addColorStop(1, '#6ae4ff');
    ctx.beginPath();
    ctx.moveTo(18, 3); ctx.lineTo(29, 9.5); ctx.lineTo(29, 26.5);
    ctx.lineTo(18, 33); ctx.lineTo(7, 26.5); ctx.lineTo(7, 9.5); ctx.closePath();
    ctx.fillStyle = 'rgba(24, 14, 34, 0.78)';
    ctx.fill();
    ctx.strokeStyle = g;
    ctx.lineWidth = 2.0;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(18, 6.5); ctx.lineTo(20.8, 15.2); ctx.lineTo(29.5, 18);
    ctx.lineTo(20.8, 20.8); ctx.lineTo(18, 29.5); ctx.lineTo(15.2, 20.8);
    ctx.lineTo(6.5, 18); ctx.lineTo(15.2, 15.2); ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(18, 11.5); ctx.lineTo(24.5, 18); ctx.lineTo(18, 24.5); ctx.lineTo(11.5, 18); ctx.closePath();
    ctx.fillStyle = 'rgba(255, 247, 223, 0.85)';
    ctx.fill();
  } else if (rarity === 'ultra') {
    const g = ctx.createLinearGradient(18, 3, 18, 33);
    g.addColorStop(0, '#fff6cc');
    g.addColorStop(0.5, '#ffbe2e');
    g.addColorStop(1, '#b8730e');
    ctx.beginPath();
    ctx.moveTo(18, 3.5); ctx.lineTo(31, 18); ctx.lineTo(18, 32.5); ctx.lineTo(5, 18); ctx.closePath();
    ctx.fillStyle = 'rgba(72, 46, 8, 0.42)';
    ctx.fill();
    ctx.strokeStyle = g;
    ctx.lineWidth = 2.0;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(18, 7.2); ctx.lineTo(20.7, 14.3); ctx.lineTo(28.2, 14.8);
    ctx.lineTo(22.3, 19.5); ctx.lineTo(24.3, 26.8); ctx.lineTo(18, 22.6);
    ctx.lineTo(11.7, 26.8); ctx.lineTo(13.7, 19.5); ctx.lineTo(7.8, 14.8);
    ctx.lineTo(15.3, 14.3); ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
  } else if (rarity === 'holo') {
    const g = ctx.createLinearGradient(0, 0, 36, 36);
    g.addColorStop(0, '#9cf6ff');
    g.addColorStop(0.55, '#3ad8ff');
    g.addColorStop(1, '#6b8aff');
    ctx.beginPath();
    ctx.moveTo(18, 4.5); ctx.lineTo(30, 11.5); ctx.lineTo(30, 24.5);
    ctx.lineTo(18, 31.5); ctx.lineTo(6, 24.5); ctx.lineTo(6, 11.5); ctx.closePath();
    ctx.fillStyle = 'rgba(10, 28, 46, 0.72)';
    ctx.fill();
    ctx.strokeStyle = g;
    ctx.lineWidth = 2.0;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(18, 8.5); ctx.lineTo(25.5, 18); ctx.lineTo(18, 27.5); ctx.lineTo(10.5, 18); ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(18, 12.5); ctx.lineTo(22, 18); ctx.lineTo(18, 23.5); ctx.lineTo(14, 18); ctx.closePath();
    ctx.fillStyle = 'rgba(239, 255, 255, 0.8)';
    ctx.fill();
  } else if (rarity === 'rare') {
    const g = ctx.createLinearGradient(0, 0, 36, 36);
    g.addColorStop(0, '#c6bdff');
    g.addColorStop(1, '#7c6bff');
    roundRectPath(ctx, 6.5, 6.5, 23, 23, 6);
    ctx.fillStyle = 'rgba(22, 18, 48, 0.72)';
    ctx.fill();
    ctx.strokeStyle = g;
    ctx.lineWidth = 1.9;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(14.5, 10.5); ctx.lineTo(20, 18); ctx.lineTo(14.5, 25.5); ctx.lineTo(9, 18); ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(21.5, 10.5); ctx.lineTo(27, 18); ctx.lineTo(21.5, 25.5); ctx.lineTo(16, 18); ctx.closePath();
    ctx.fillStyle = 'rgba(223, 217, 255, 0.88)';
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(18, 18, 13.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(54, 46, 38, 0.22)';
    ctx.fill();
    ctx.strokeStyle = '#8f9eb5';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(18, 10); ctx.lineTo(25, 18); ctx.lineTo(18, 26); ctx.lineTo(11, 18); ctx.closePath();
    ctx.fillStyle = '#d0dae8';
    ctx.fill();
    ctx.strokeStyle = 'rgba(60, 50, 42, 0.45)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }

  ctx.restore();
}

/** 绘制异画闪膜工艺纯图标纹章（Canvas 2D 矢量版，与图鉴 SVG 一致，不含任何文字） */
export function drawFoilCraftIconCanvas(ctx, cx, cy, size, craftKey) {
  const s = size / 36;
  ctx.save();
  ctx.translate(cx - size * 0.5, cy - size * 0.5);
  ctx.scale(s, s);

  if (craftKey === 'prism') {
    const rim = ctx.createLinearGradient(0, 0, 36, 36);
    rim.addColorStop(0, '#00f5d4');
    rim.addColorStop(0.5, '#ffd86e');
    rim.addColorStop(1, '#ff66dc');
    ctx.beginPath();
    ctx.moveTo(18, 2.5); ctx.lineTo(32.5, 18); ctx.lineTo(18, 33.5); ctx.lineTo(3.5, 18); ctx.closePath();
    ctx.fillStyle = 'rgba(11, 16, 32, 0.90)';
    ctx.fill();
    ctx.strokeStyle = rim;
    ctx.lineWidth = 2.0;
    ctx.stroke();

    // 四面碎冰虹彩棱钻切面
    const facets = [
      [[18, 6.8], [25.5, 18], [18, 18], 'rgba(0, 245, 212, 0.94)'],
      [[18, 6.8], [10.5, 18], [18, 18], 'rgba(255, 230, 140, 0.94)'],
      [[18, 29.2], [25.5, 18], [18, 18], 'rgba(255, 102, 220, 0.92)'],
      [[18, 29.2], [10.5, 18], [18, 18], 'rgba(124, 150, 255, 0.90)'],
    ];
    for (const [p1, p2, p3, fill] of facets) {
      ctx.beginPath();
      ctx.moveTo(p1[0], p1[1]);
      ctx.lineTo(p2[0], p2[1]);
      ctx.lineTo(p3[0], p3[1]);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(18, 11.5); ctx.lineTo(22.2, 18); ctx.lineTo(18, 24.5); ctx.lineTo(13.8, 18); ctx.closePath();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.fill();
  } else {
    // reverse: 八角拉丝银紫激光斜切徽记
    const rim = ctx.createLinearGradient(0, 0, 36, 36);
    rim.addColorStop(0, '#f4f8ff');
    rim.addColorStop(0.52, '#c39bff');
    rim.addColorStop(1, '#58e0ff');
    ctx.beginPath();
    ctx.moveTo(12, 3.5); ctx.lineTo(24, 3.5); ctx.lineTo(32.5, 12); ctx.lineTo(32.5, 24);
    ctx.lineTo(24, 32.5); ctx.lineTo(12, 32.5); ctx.lineTo(3.5, 24); ctx.lineTo(3.5, 12);
    ctx.closePath();
    ctx.fillStyle = 'rgba(18, 21, 40, 0.90)';
    ctx.fill();
    ctx.strokeStyle = rim;
    ctx.lineWidth = 2.0;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(8.5, 24.5); ctx.lineTo(21.5, 8.5); ctx.lineTo(25.7, 8.5); ctx.lineTo(12.7, 24.5); ctx.closePath();
    ctx.fillStyle = rim;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(15.2, 27.5); ctx.lineTo(25.8, 14.2); ctx.lineTo(29.2, 14.2); ctx.lineTo(18.6, 27.5); ctx.closePath();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.76)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(11.5, 12, 1.9, 0, Math.PI * 2);
    ctx.fillStyle = '#fff3c4';
    ctx.fill();
  }

  ctx.restore();
}

/** 3D 悬浮纯图标稀有度宝石徽章（128×128 精雕无文字圆形珠宝印章，彻底杜绝遮挡角色名或原画角标） */
export function getRarityCrestBadgeTexture(rarity) {
  const key = `crest-icon:${rarity}`;
  if (badgeTextureCache.has(key)) return badgeTextureCache.get(key);
  const S = 128;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  const cx = S * 0.5;
  const cy = S * 0.5;
  const R = 50;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.62)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  const bg = ctx.createRadialGradient(cx - 12, cy - 16, 4, cx, cy, R);
  bg.addColorStop(0, 'rgba(30, 36, 56, 0.94)');
  bg.addColorStop(1, 'rgba(8, 11, 20, 0.95)');
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.restore();

  // 金属外圈描边
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  const ring = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
  if (rarity === 'live') {
    ring.addColorStop(0, '#00f5d4');
    ring.addColorStop(0.5, '#ffe58f');
    ring.addColorStop(1, '#ff66dc');
  } else if (rarity === 'secret') {
    ring.addColorStop(0, '#ffe28a');
    ring.addColorStop(0.5, '#ff66dc');
    ring.addColorStop(1, '#6ae4ff');
  } else if (rarity === 'ultra') {
    ring.addColorStop(0, '#fff4bf');
    ring.addColorStop(1, '#d69012');
  } else if (rarity === 'holo') {
    ring.addColorStop(0, '#9cf6ff');
    ring.addColorStop(1, '#4b86ff');
  } else if (rarity === 'rare') {
    ring.addColorStop(0, '#d2c9ff');
    ring.addColorStop(1, '#7c6bff');
  } else {
    ring.addColorStop(0, '#dde6f2');
    ring.addColorStop(1, '#7d8ba0');
  }
  ctx.strokeStyle = ring;
  ctx.lineWidth = 3.2;
  ctx.stroke();

  // 内层玻璃高光弧
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, R - 3, Math.PI * 1.05, Math.PI * 1.95);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.lineWidth = 2.0;
  ctx.stroke();
  ctx.restore();

  drawRarityCrestCanvas(ctx, cx, cy, 80, rarity);

  const tex = createPersistentCanvasTexture(canvas);
  badgeTextureCache.set(key, tex);
  return tex;
}

/** 3D 悬浮纯图标异画工艺徽章（128×128，逆闪 / 棱镜，不含任何文字） */
export function getCraftIconBadgeTexture(craftKey) {
  const key = `craft-icon:${craftKey}`;
  if (badgeTextureCache.has(key)) return badgeTextureCache.get(key);
  const S = 128;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  const cx = S * 0.5;
  const cy = S * 0.5;
  const R = 48;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.62)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(10, 14, 26, 0.92)';
  ctx.fill();
  ctx.restore();

  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  const rim = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
  if (craftKey === 'prism') {
    rim.addColorStop(0, '#00f5d4');
    rim.addColorStop(0.5, '#ffd86e');
    rim.addColorStop(1, '#ff66dc');
  } else {
    rim.addColorStop(0, '#f4f8ff');
    rim.addColorStop(0.5, '#c39bff');
    rim.addColorStop(1, '#58e0ff');
  }
  ctx.strokeStyle = rim;
  ctx.lineWidth = 3.0;
  ctx.stroke();

  drawFoilCraftIconCanvas(ctx, cx, cy, 74, craftKey);

  const tex = createPersistentCanvasTexture(canvas);
  badgeTextureCache.set(key, tex);
  return tex;
}

function drawRarityGemCluster(ctx, rightX, cy, rarity) {
  if (rarity === 'ultra') {
    const step = 15;
    for (let i = 0; i < 3; i++) {
      const x = rightX - i * step - 7;
      drawFourPointStar(ctx, x, cy, 8.2, '#b57409');
      drawFourPointStar(ctx, x, cy - 0.6, 6.8, '#ffd86b');
    }
    return 3 * step + 4;
  }
  if (rarity === 'holo') {
    const step = 13.5;
    for (let i = 0; i < 3; i++) {
      drawFacetedGem(ctx, rightX - i * step - 6, cy, 7.2, '#b5fbff', '#26b0e6', 'rgba(255,255,255,0.75)');
    }
    return 3 * step + 4;
  }
  if (rarity === 'rare') {
    const step = 14;
    for (let i = 0; i < 2; i++) {
      drawFacetedGem(ctx, rightX - i * step - 6, cy, 7.2, '#d8d0ff', '#6d5ce8', 'rgba(255,255,255,0.7)');
    }
    return 2 * step + 4;
  }
  drawFacetedGem(ctx, rightX - 6, cy, 7.0, '#f0e2cf', '#8c6d53', 'rgba(70,48,32,0.55)');
  return 18;
}

function bakeFramedCardTexture(def, artImg) {
  const W = 540;
  const H = 960;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const [c0, c1, c2] = def.frameColors;
  const frameGrad = ctx.createLinearGradient(0, 0, W * 0.72, H);
  if (def.rarity === 'ultra') {
    frameGrad.addColorStop(0, c0);
    frameGrad.addColorStop(0.28, c1);
    frameGrad.addColorStop(0.5, '#fffcf0');
    frameGrad.addColorStop(0.74, c2);
    frameGrad.addColorStop(1, c0);
  } else {
    frameGrad.addColorStop(0, c0);
    frameGrad.addColorStop(0.48, c1);
    frameGrad.addColorStop(1, c2);
  }
  ctx.fillStyle = frameGrad;
  ctx.fillRect(0, 0, W, H);

  // 分阶底纹（日冕/棱镜晶格/星盘弧线/亚麻织纹）
  drawFrameMicroPattern(ctx, W, H, def.rarity);

  ctx.save();
  roundRectPath(ctx, W * 0.036, H * 0.022, W * 0.928, H * 0.956, W * 0.038);
  ctx.strokeStyle = def.rarity === 'ultra' ? 'rgba(255, 244, 200, 0.65)' : 'rgba(255, 255, 255, 0.34)';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  roundRectPath(ctx, W * 0.041, H * 0.025, W * 0.918, H * 0.950, W * 0.035);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.16)';
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.restore();

  // 四角精雕花饰与顶部星徽
  drawCornerFiligree(
    ctx,
    W,
    H,
    def.rarity === 'ultra' ? 'rgba(136, 86, 12, 0.62)' : 'rgba(255, 255, 255, 0.56)',
    def.rarity === 'ultra' ? 'rgba(165, 110, 18, 0.42)' : 'rgba(255, 255, 255, 0.32)'
  );

  const winX = W * 0.064;
  const winY = H * 0.044;
  const winW = W * 0.872;
  const winH = H * 0.642;
  const winR = W * 0.034;

  ctx.save();
  roundRectPath(ctx, winX, winY, winW, winH, winR);
  ctx.clip();
  ctx.fillStyle = '#0e111c';
  ctx.fillRect(winX, winY, winW, winH);
  drawCoverImage(ctx, artImg, winX, winY, winW, winH, def.cropY ?? 0.35);

  const vig = ctx.createRadialGradient(winX + winW * 0.5, winY + winH * 0.44, winW * 0.24, winX + winW * 0.5, winY + winH * 0.48, winH * 0.68);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = vig;
  ctx.fillRect(winX, winY, winW, winH);
  ctx.restore();

  // 画窗内外双层金属压边
  ctx.save();
  roundRectPath(ctx, winX, winY, winW, winH, winR);
  ctx.strokeStyle = def.rarity === 'ultra' ? 'rgba(255, 238, 178, 0.82)' : 'rgba(255,255,255,0.48)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  roundRectPath(ctx, winX + 3, winY + 3, winW - 6, winH - 6, Math.max(4, winR - 2.5));
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.24)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();

  // 画窗保持 100% 纯净无遮挡（所有稀有度与工艺图标统一收纳在下方铭牌专属徽槽中）
  const plX = W * 0.064;
  const plY = H * 0.706;
  const plW = W * 0.872;
  const plH = H * 0.252;
  const plR = W * 0.03;
  const isLightPlaque = def.rarity === 'common' || def.rarity === 'ultra';

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
  ctx.shadowBlur = 15;
  ctx.shadowOffsetY = 6;
  roundRectPath(ctx, plX, plY, plW, plH, plR);
  const plGrad = ctx.createLinearGradient(0, plY, 0, plY + plH);
  plGrad.addColorStop(0, def.plaqueColors[0]);
  plGrad.addColorStop(1, def.plaqueColors[1]);
  ctx.fillStyle = plGrad;
  ctx.fill();
  ctx.restore();

  // 铭牌内部微压印星盘暗纹水印
  ctx.save();
  roundRectPath(ctx, plX, plY, plW, plH, plR);
  ctx.clip();
  const wmColor = isLightPlaque ? 'rgba(110, 82, 36, 0.055)' : 'rgba(190, 215, 255, 0.055)';
  drawCompassStar(ctx, plX + plW * 0.82, plY + plH * 0.52, plH * 0.46, plH * 0.08, null, wmColor, 1.5);
  ctx.beginPath();
  ctx.arc(plX + plW * 0.82, plY + plH * 0.52, plH * 0.34, 0, Math.PI * 2);
  ctx.strokeStyle = wmColor;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();

  ctx.save();
  roundRectPath(ctx, plX, plY, plW, plH, plR);
  ctx.strokeStyle = def.rarity === 'ultra' ? 'rgba(216, 166, 56, 0.72)' : isLightPlaque ? 'rgba(120, 96, 72, 0.28)' : 'rgba(255, 255, 255, 0.32)';
  ctx.lineWidth = 2;
  ctx.stroke();
  roundRectPath(ctx, plX + 4, plY + 4, plW - 8, plH - 8, Math.max(4, plR - 3));
  ctx.strokeStyle = isLightPlaque ? 'rgba(255, 255, 255, 0.55)' : 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const padX = W * 0.044;
  const padTop = H * 0.036;
  const ink = def.textColor;
  const titleY = plY + padTop + W * 0.032;

  // 典藏卡名：雕刻艺术衬线金属字（移除了分类文字胶囊，卡名空间更舒展）
  const titleSize = Math.round(W * 0.062);
  drawMetallicArtText(ctx, def.name, plX + padX, titleY, {
    font: `700 ${titleSize}px ${FONT_ART}`,
    preset: isLightPlaque ? 'bronzeDark' : def.rarity === 'holo' ? 'platinum' : 'obsidianLight',
    align: 'left',
    baseline: 'middle',
    tracking: 0.9,
    maxWidth: plW * 0.74,
    strokeWidth: isLightPlaque ? 0.9 : 1.4,
    glowBlur: isLightPlaque ? 3 : 8,
    shadowOffsetY: isLightPlaque ? 1.2 : 2.2,
    lineHeight: titleSize,
    specular: !isLightPlaque,
  });

  // 铭牌右上角专属「6 阶稀有度纯图标宝石徽槽」（无等级文字，高辨识度珠宝嵌槽）
  const crestSocketX = plX + plW - padX - 22;
  const crestSocketY = titleY + 1;
  ctx.save();
  ctx.beginPath();
  ctx.arc(crestSocketX, crestSocketY, 23, 0, Math.PI * 2);
  ctx.fillStyle = isLightPlaque ? 'rgba(26, 22, 18, 0.86)' : 'rgba(8, 12, 22, 0.78)';
  ctx.fill();
  ctx.strokeStyle = def.rarity === 'ultra' ? 'rgba(232, 178, 56, 0.75)' : isLightPlaque ? 'rgba(110, 88, 66, 0.45)' : 'rgba(255, 255, 255, 0.34)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
  drawRarityCrestCanvas(ctx, crestSocketX, crestSocketY, 38, def.rarity);

  // 中文特质副标
  ctx.save();
  ctx.globalAlpha = 0.82;
  ctx.fillStyle = ink;
  ctx.font = `500 ${Math.round(W * 0.032)}px ${FONT_UI}`;
  ctx.fillText(def.trait, plX + padX, plY + plH * 0.535, plW - padX * 2);
  ctx.restore();

  // 菱形装饰分割线
  const divY = plY + plH * 0.705;
  drawOrnamentalRule(
    ctx,
    plX + padX,
    plX + plW - padX,
    divY,
    def.rarity === 'ultra' ? 'rgba(180, 128, 28, 0.55)' : isLightPlaque ? 'rgba(60, 48, 36, 0.28)' : 'rgba(220, 232, 255, 0.30)',
    3.8
  );

  // 底部编号（右侧留白专供 3D 异画工艺纯图标徽章精准落位，彻底移除等级文字）
  const footY = plY + plH * 0.852;
  ctx.save();
  ctx.globalAlpha = 0.74;
  ctx.fillStyle = ink;
  ctx.font = `600 ${Math.round(W * 0.0275)}px ${FONT_MONO}`;
  ctx.fillText(`NO. ${def.serial}`, plX + padX, footY);
  ctx.restore();

  ctx.restore();
  return createPersistentCanvasTexture(canvas);
}

/* ---------- 5. 精雕双框收藏级 3D 角标纹理（NEW / 心愿达成 / 星尘转化 / LIVE / 异画戳记） ---------- */
export function getBadgeTexture(type, text) {
  const key = `${type}:${text}`;
  if (badgeTextureCache.has(key)) return badgeTextureCache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 72;
  const ctx = canvas.getContext('2d');

  const isArtFont = type === 'new' || type === 'live';
  ctx.font = isArtFont ? `800 24px ${FONT_ART}` : `700 23px ${FONT_UI}`;
  const tw = ctx.measureText(text).width;
  const bw = Math.min(244, Math.max(124, tw + 56));
  const bh = 52;
  const bx = (256 - bw) * 0.5;
  const by = (72 - bh) * 0.5;

  // 柔和底阴影
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;
  roundRectPath(ctx, bx, by, bw, bh, bh * 0.5);

  let textColor = '#ffffff';
  let starColor = '#fff2be';

  if (type === 'new') {
    const g = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
    g.addColorStop(0, '#d92658');
    g.addColorStop(0.52, '#f25749');
    g.addColorStop(1, '#e8962e');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();

    roundRectPath(ctx, bx, by, bw, bh, bh * 0.5);
    ctx.strokeStyle = 'rgba(255, 242, 198, 0.86)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    starColor = '#fff7d6';
  } else if (type === 'wish') {
    const g = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
    g.addColorStop(0, 'rgba(58, 22, 46, 0.95)');
    g.addColorStop(0.5, 'rgba(84, 48, 18, 0.95)');
    g.addColorStop(1, 'rgba(46, 20, 40, 0.95)');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();

    roundRectPath(ctx, bx, by, bw, bh, bh * 0.5);
    const border = ctx.createLinearGradient(bx, by, bx + bw, by);
    border.addColorStop(0, '#ffd454');
    border.addColorStop(0.5, '#ff85d8');
    border.addColorStop(1, '#ffd454');
    ctx.strokeStyle = border;
    ctx.lineWidth = 2.8;
    ctx.stroke();
    textColor = '#fff3c8';
    starColor = '#ffd454';
  } else if (type === 'dust') {
    const g = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
    g.addColorStop(0, 'rgba(14, 30, 38, 0.92)');
    g.addColorStop(1, 'rgba(22, 24, 44, 0.94)');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();

    roundRectPath(ctx, bx, by, bw, bh, bh * 0.5);
    ctx.strokeStyle = 'rgba(116, 242, 226, 0.72)';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    textColor = '#d8fff8';
    starColor = '#00f5d4';
  } else if (type === 'live') {
    const bg = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
    bg.addColorStop(0, 'rgba(6, 28, 34, 0.95)');
    bg.addColorStop(0.52, 'rgba(18, 22, 46, 0.95)');
    bg.addColorStop(1, 'rgba(34, 14, 42, 0.95)');
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.restore();

    roundRectPath(ctx, bx, by, bw, bh, bh * 0.5);
    const border = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
    border.addColorStop(0, '#00f5d4');
    border.addColorStop(0.5, '#ff66dc');
    border.addColorStop(1, '#ffd454');
    ctx.strokeStyle = border;
    ctx.lineWidth = 2.8;
    ctx.stroke();
    textColor = '#e8fffb';
    starColor = '#00f5d4';
  } else {
    const bg = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
    bg.addColorStop(0, 'rgba(18, 20, 34, 0.93)');
    bg.addColorStop(1, 'rgba(10, 12, 22, 0.95)');
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.restore();

    roundRectPath(ctx, bx, by, bw, bh, bh * 0.5);
    ctx.strokeStyle = 'rgba(244, 212, 138, 0.78)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    textColor = '#fff3c8';
    starColor = '#ffd454';
  }

  // 内层细金线与上半部玻璃高光
  ctx.save();
  roundRectPath(ctx, bx + 4, by + 4, bw - 8, bh - 8, (bh - 8) * 0.5);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();

  roundRectPath(ctx, bx + 2, by + 2, bw - 4, bh * 0.46, bh * 0.25);
  const sheen = ctx.createLinearGradient(0, by, 0, by + bh * 0.48);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
  sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sheen;
  ctx.fill();
  ctx.restore();

  // 左侧精雕星芒 + 居中文字
  const cleanLabel = text.replace(/^[✧✦★]\s*/, '');
  drawFourPointStar(ctx, bx + 20, 36, 7.2, starColor);

  ctx.save();
  if (type === 'live' || type === 'dust') {
    ctx.shadowColor = 'rgba(0, 245, 212, 0.55)';
    ctx.shadowBlur = 8;
  }
  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(cleanLabel, 128 + 8, 37);
  ctx.restore();

  const tex = createPersistentCanvasTexture(canvas);
  badgeTextureCache.set(key, tex);
  return tex;
}
