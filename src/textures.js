/**
 * 高清卡面、卡背与铝箔包装贴图离屏烘焙器 + 艺术金属字雕刻 + 按需预加载器
 * - 彻底杜绝空白卡：所有卡面规范烘焙至独立 CanvasSource（autoGarbageCollect = false）
 * - 支持多 IP / 多卡包独立封面铭牌、独立卡背系列刻字与金属浮雕艺术字
 * - 同步预热 Tier-6 `LIVE RARE` 动态 GIF/Video 媒体队列
 */

import { CanvasSource, Texture } from 'pixi.js';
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
import { drawCardFrameOverlayToCanvas, resolveCardFrameSpec } from './render/card-frame-composer.js';

const imageCache = new Map(); // url -> Promise<HTMLImageElement>
const cardTextureCache = new Map(); // cardId -> Texture
const cardTexturePending = new Map(); // cardId -> Promise<Texture>
const frameOverlayCache = new Map(); // cacheKey -> Texture
const frameOverlayPending = new Map(); // cacheKey -> Promise<Texture>
const placeholderCache = new Map(); // cardId -> Texture
const cardBackCache = new Map(); // seriesCode -> Texture
const badgeTextureCache = new Map();
const floatingTextCache = new Map(); // cardId -> Texture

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

function createPersistentCanvasTexture(canvas, { mipmaps = true } = {}) {
  const source = new CanvasSource({
    resource: canvas,
    autoGenerateMipmaps: mipmaps,
    autoGarbageCollect: false,
    scaleMode: 'linear',
    mipmapFilter: mipmaps ? 'linear' : 'nearest',
    maxAnisotropy: mipmaps ? 4 : 1,
    addressMode: 'clamp-to-edge',
  });
  return new Texture({ source });
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, rr);
}

function drawCoverImage(ctx, img, x, y, w, h, alignY = 0.35) {
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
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
  const bagStyle =
    brand.bagStyle ||
    (brand.ipId === 'jjk' ? 'cursed' : brand.ipId === 'kny' ? 'haori' : 'atelier');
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

    // IP 专属底纹氛围罩层
    if (bagStyle === 'cursed') {
      // 咒术回战：深邃特级黑紫结界罩层 + 暗电流咒力脉络
      const cursedVeil = ctx.createLinearGradient(0, 0, W, H);
      cursedVeil.addColorStop(0, 'rgba(10, 6, 22, 0.44)');
      cursedVeil.addColorStop(0.5, 'rgba(28, 10, 52, 0.26)');
      cursedVeil.addColorStop(1, 'rgba(6, 4, 14, 0.56)');
      ctx.fillStyle = cursedVeil;
      ctx.fillRect(0, 0, W, H);
      drawCursedEnergyVeins(ctx, W, H, crimpH);
    } else if (bagStyle === 'haori') {
      // 鬼灭之刃：传统麻叶金箔暗纹 + 温润漆器光泽
      drawAsanohaLattice(ctx, 0, crimpH, W, H - crimpH * 2, 56, 'rgba(255, 228, 166, 0.14)');
      const lacquerGlow = ctx.createRadialGradient(W * 0.5, H * 0.46, 20, W * 0.5, H * 0.46, W * 0.72);
      lacquerGlow.addColorStop(0, 'rgba(255, 210, 128, 0.22)');
      lacquerGlow.addColorStop(0.6, 'rgba(180, 26, 42, 0.08)');
      lacquerGlow.addColorStop(1, 'rgba(12, 6, 10, 0.34)');
      ctx.fillStyle = lacquerGlow;
      ctx.fillRect(0, 0, W, H);
    } else {
      // 葬送的芙莉莲：星盘旅途微光 + 细腻天体轨迹圆弧
      const centerSheen = ctx.createRadialGradient(W * 0.44, H * 0.45, 10, W * 0.44, H * 0.45, W * 0.62);
      centerSheen.addColorStop(0, 'rgba(255,255,255,0.34)');
      centerSheen.addColorStop(0.55, 'rgba(255,255,255,0.06)');
      centerSheen.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = centerSheen;
      ctx.fillRect(0, 0, W, H);
      drawCelestialArcs(ctx, W, H, 'rgba(255, 248, 226, 0.14)');
    }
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

  drawCrimpBand(ctx, W, 0, crimpH, isGodPack, bagStyle, 'top');
  drawCrimpBand(ctx, W, H - crimpH, crimpH, isGodPack, bagStyle, 'bottom');

  // 压边下方 IP 专属封条装饰带
  if (bagStyle === 'cursed') {
    drawHazardStripeBand(
      ctx,
      W,
      crimpH + 3,
      14,
      isGodPack ? 'rgba(255, 214, 102, 0.85)' : 'rgba(244, 63, 94, 0.86)',
      'rgba(10, 6, 20, 0.88)'
    );
    drawHazardStripeBand(
      ctx,
      W,
      H - crimpH - 17,
      14,
      isGodPack ? 'rgba(255, 214, 102, 0.82)' : 'rgba(168, 85, 247, 0.82)',
      'rgba(10, 6, 20, 0.88)'
    );
  } else if (bagStyle === 'haori') {
    drawIchimatsuBand(ctx, W, crimpH + 3, 22, 11, isGodPack ? 0.36 : 0.28);
    drawIchimatsuBand(ctx, W, H - crimpH - 25, 22, 11, isGodPack ? 0.36 : 0.28);
    ctx.fillStyle = 'rgba(255, 212, 118, 0.62)';
    ctx.fillRect(0, crimpH + 25, W, 2);
    ctx.fillRect(0, H - crimpH - 27, W, 2);
  }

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

  // 顶部易撕提示（按 IP 配色定制）
  ctx.save();
  ctx.font = `700 ${Math.round(W * 0.025)}px ${FONT_MONO}`;
  ctx.fillStyle = isGodPack
    ? 'rgba(255, 240, 190, 0.94)'
    : bagStyle === 'cursed'
      ? 'rgba(253, 164, 175, 0.94)'
      : bagStyle === 'haori'
        ? 'rgba(255, 232, 168, 0.94)'
        : 'rgba(255, 255, 255, 0.88)';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;
  drawTrackedText(ctx, brand.tearHint, W * 0.085, crimpH + H * 0.036, W * 0.0042);
  ctx.restore();

  // 撕裂虚线（IP 专属样式）
  ctx.save();
  if (bagStyle === 'cursed') {
    ctx.strokeStyle = isGodPack ? 'rgba(255, 224, 134, 0.72)' : 'rgba(244, 63, 94, 0.84)';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([12, 5, 3, 5]);
    ctx.beginPath();
    ctx.moveTo(W * 0.04, H * 0.122);
    ctx.lineTo(W * 0.96, H * 0.122);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(192, 132, 252, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(W * 0.04, H * 0.128);
    ctx.lineTo(W * 0.96, H * 0.128);
    ctx.stroke();
  } else if (bagStyle === 'haori') {
    const slashGrad = ctx.createLinearGradient(W * 0.05, 0, W * 0.95, 0);
    slashGrad.addColorStop(0, 'rgba(255, 214, 118, 0.28)');
    slashGrad.addColorStop(0.5, 'rgba(255, 240, 185, 0.92)');
    slashGrad.addColorStop(1, 'rgba(239, 68, 68, 0.45)');
    ctx.strokeStyle = slashGrad;
    ctx.lineWidth = 2.4;
    ctx.setLineDash([10, 4]);
    ctx.beginPath();
    ctx.moveTo(W * 0.05, H * 0.122);
    ctx.lineTo(W * 0.95, H * 0.122);
    ctx.stroke();
  } else {
    ctx.strokeStyle = isGodPack ? 'rgba(255, 228, 148, 0.56)' : 'rgba(255, 255, 255, 0.52)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(W * 0.05, H * 0.116);
    ctx.lineTo(W * 0.95, H * 0.116);
    ctx.stroke();
  }
  ctx.restore();

  const frameX = W * 0.075;
  const frameY = H * 0.202;
  const frameW = W * 0.85;
  const frameH = H - crimpH - H * 0.036 - frameY;
  const frameR = W * 0.032;

  // 主视觉内框（atelier 圆角博物馆框 / cursed 切角战术封印框 / haori 鎏金和风绘卷双框）
  ctx.save();
  if (bagStyle === 'cursed') {
    drawChamferRectPath(ctx, frameX, frameY, frameW, frameH, 28);
    const frameFill = ctx.createLinearGradient(0, frameY, 0, frameY + frameH);
    frameFill.addColorStop(0, 'rgba(18, 10, 34, 0.42)');
    frameFill.addColorStop(0.4, 'rgba(12, 8, 24, 0.14)');
    frameFill.addColorStop(1, 'rgba(4, 3, 12, 0.52)');
    ctx.fillStyle = frameFill;
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = isGodPack ? 'rgba(255, 224, 132, 0.72)' : 'rgba(192, 132, 252, 0.62)';
    ctx.stroke();
    // 战术亮红四角折线角标
    drawCornerBrackets(ctx, frameX - 5, frameY - 5, frameW + 10, frameH + 10, 26, isGodPack ? '#ffd454' : '#f43f5e', 3.2);
    // 右侧特级封印咒符条
    drawCursedTalismanStrip(ctx, frameX + frameW - 44, frameY + frameH * 0.24, 34, frameH * 0.36);
  } else if (bagStyle === 'haori') {
    roundRectPath(ctx, frameX, frameY, frameW, frameH, 10);
    const frameFill = ctx.createLinearGradient(0, frameY, 0, frameY + frameH);
    frameFill.addColorStop(0, 'rgba(255, 224, 152, 0.11)');
    frameFill.addColorStop(0.32, 'rgba(12, 6, 10, 0.04)');
    frameFill.addColorStop(1, 'rgba(16, 4, 8, 0.36)');
    ctx.fillStyle = frameFill;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = isGodPack ? 'rgba(255, 224, 132, 0.76)' : 'rgba(255, 214, 122, 0.66)';
    ctx.stroke();
    // 绘卷双线内框
    roundRectPath(ctx, frameX + 8, frameY + 8, frameW - 16, frameH - 16, 6);
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.52)';
    ctx.stroke();
    // 四角和风金箔角花
    drawHaoriCornerInlays(ctx, frameX + 8, frameY + 8, frameW - 16, frameH - 16, 18, '#ffd470');
    // 朱红「滅」字印章
    drawHankoStamp(ctx, frameX + frameW - 48, frameY + frameH * 0.245, 42, '滅');
  } else {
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
    // 典藏星辉四角星点
    const starC = isGodPack ? 'rgba(255, 226, 140, 0.78)' : 'rgba(255, 255, 255, 0.55)';
    drawFourPointStar(ctx, frameX + 18, frameY + 18, 5.5, starC);
    drawFourPointStar(ctx, frameX + frameW - 18, frameY + 18, 5.5, starC);
    drawFourPointStar(ctx, frameX + 18, frameY + frameH - 18, 5.5, starC);
    drawFourPointStar(ctx, frameX + frameW - 18, frameY + frameH - 18, 5.5, starC);
  }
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
  const tagText = isGodPack
    ? 'GOD PACK · LIVE'
    : bagStyle === 'cursed'
      ? `特級 · ${theme.code}`
      : bagStyle === 'haori'
        ? `日輪 · ${theme.code}`
        : `${theme.name} · ${theme.code}`;
  ctx.save();
  ctx.font = `700 ${Math.round(W * 0.0235)}px ${FONT_MONO}`;
  const pillTextW = measureTrackedText(ctx, tagText, W * 0.002);
  const pillW = pillTextW + W * 0.052;
  const pillH = W * 0.054;
  const pillX = frameX + frameW * 0.94 - pillW;
  const pillY = headerY - pillH * 0.84;
  if (bagStyle === 'cursed') {
    drawChamferRectPath(ctx, pillX, pillY, pillW, pillH, 7);
    ctx.fillStyle = isGodPack ? 'rgba(34, 24, 8, 0.82)' : 'rgba(26, 8, 38, 0.78)';
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = isGodPack ? 'rgba(255, 218, 118, 0.86)' : 'rgba(244, 63, 94, 0.78)';
    ctx.stroke();
  } else {
    roundRectPath(ctx, pillX, pillY, pillW, pillH, bagStyle === 'haori' ? 6 : pillH * 0.5);
    ctx.fillStyle = isGodPack
      ? 'rgba(34, 24, 8, 0.74)'
      : bagStyle === 'haori'
        ? 'rgba(42, 10, 14, 0.74)'
        : 'rgba(8, 12, 28, 0.42)';
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = isGodPack
      ? 'rgba(255, 218, 118, 0.82)'
      : bagStyle === 'haori'
        ? 'rgba(255, 212, 118, 0.74)'
        : 'rgba(255, 255, 255, 0.38)';
    ctx.stroke();
  }
  ctx.fillStyle = isGodPack
    ? '#ffe699'
    : bagStyle === 'cursed'
      ? '#fda4af'
      : bagStyle === 'haori'
        ? '#fde68a'
        : 'rgba(255,255,255,0.94)';
  ctx.textBaseline = 'middle';
  drawTrackedText(ctx, tagText, pillX + W * 0.026, pillY + pillH * 0.52, W * 0.002);
  ctx.restore();

  // 中央收藏徽章视窗（atelier 星盘圆徽 / cursed 八角领域结界 / haori 12瓣日轮刀镡）
  const cx = W * 0.5;
  const cy = frameY + frameH * 0.525;
  const haloR = frameW * 0.385;
  const artR = haloR * 0.88;

  ctx.save();
  const haloGlow = ctx.createRadialGradient(cx, cy, haloR * 0.28, cx, cy, haloR * 1.18);
  if (bagStyle === 'cursed') {
    haloGlow.addColorStop(0, isGodPack ? 'rgba(255, 218, 120, 0.36)' : 'rgba(168, 85, 247, 0.42)');
    haloGlow.addColorStop(0.58, 'rgba(244, 63, 94, 0.16)');
    haloGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  } else if (bagStyle === 'haori') {
    haloGlow.addColorStop(0, isGodPack ? 'rgba(255, 218, 120, 0.38)' : 'rgba(251, 191, 36, 0.34)');
    haloGlow.addColorStop(0.6, 'rgba(239, 68, 68, 0.14)');
    haloGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  } else {
    haloGlow.addColorStop(0, isGodPack ? 'rgba(255, 218, 120, 0.30)' : 'rgba(255, 255, 255, 0.22)');
    haloGlow.addColorStop(0.75, 'rgba(255, 255, 255, 0.04)');
    haloGlow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  }
  ctx.fillStyle = haloGlow;
  ctx.beginPath();
  ctx.arc(cx, cy, haloR * 1.18, 0, Math.PI * 2);
  ctx.fill();

  if (bagStyle === 'cursed') {
    // 外层旋转八角咒印阵
    drawPolygonPath(ctx, cx, cy, haloR * 1.07, 8, Math.PI / 8);
    ctx.setLineDash([7, 5]);
    ctx.strokeStyle = isGodPack ? 'rgba(255, 224, 130, 0.56)' : 'rgba(244, 63, 94, 0.58)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);

    drawPolygonPath(ctx, cx, cy, haloR, 8, Math.PI / 8);
    ctx.strokeStyle = isGodPack ? 'rgba(255, 224, 130, 0.72)' : 'rgba(192, 132, 252, 0.76)';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // 暗影底盘 + 八角裁切展示窗
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.62)';
    ctx.shadowBlur = 26;
    ctx.shadowOffsetY = 12;
    drawPolygonPath(ctx, cx, cy, artR, 8, Math.PI / 8);
    ctx.fillStyle = '#090614';
    ctx.fill();
    ctx.restore();

    ctx.save();
    drawPolygonPath(ctx, cx, cy, artR, 8, Math.PI / 8);
    ctx.clip();
    if (emblemImg) {
      drawCoverImage(ctx, emblemImg, cx - artR, cy - artR, artR * 2, artR * 2, 0.42);
    }
    const rimVig = ctx.createRadialGradient(cx, cy, artR * 0.58, cx, cy, artR);
    rimVig.addColorStop(0, 'rgba(0,0,0,0)');
    rimVig.addColorStop(1, 'rgba(16,4,28,0.56)');
    ctx.fillStyle = rimVig;
    ctx.fillRect(cx - artR, cy - artR, artR * 2, artR * 2);
    ctx.restore();

    drawPolygonPath(ctx, cx, cy, artR, 8, Math.PI / 8);
    ctx.strokeStyle = isGodPack ? 'rgba(255, 224, 134, 0.92)' : 'rgba(232, 121, 249, 0.88)';
    ctx.lineWidth = 3.2;
    ctx.stroke();

    // 8 顶点能量铆钉
    for (let i = 0; i < 8; i++) {
      const a = Math.PI / 8 + (i * Math.PI) / 4;
      const vx = cx + Math.cos(a) * haloR;
      const vy = cy + Math.sin(a) * haloR;
      ctx.fillStyle = i % 2 === 0 ? '#f43f5e' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(vx, vy, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (bagStyle === 'haori') {
    // 鬼灭之刃：12 瓣日轮刀镡/花窗金纹徽章
    drawScallopedSunPath(ctx, cx, cy, haloR * 1.08, haloR * 0.95, 12);
    ctx.fillStyle = 'rgba(24, 6, 10, 0.34)';
    ctx.fill();
    ctx.strokeStyle = isGodPack ? 'rgba(255, 224, 134, 0.84)' : 'rgba(255, 212, 118, 0.78)';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // 放射日轮细芒刻度
    ctx.strokeStyle = 'rgba(255, 218, 128, 0.42)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI * 2) / 24;
      const r0 = artR + 5;
      const r1 = i % 2 === 0 ? haloR * 0.97 : haloR * 0.93;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.stroke();
    }

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.56)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 12;
    ctx.beginPath();
    ctx.arc(cx, cy, artR, 0, Math.PI * 2);
    ctx.fillStyle = '#14080a';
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
    rimVig.addColorStop(1, 'rgba(26,6,8,0.48)');
    ctx.fillStyle = rimVig;
    ctx.fillRect(cx - artR, cy - artR, artR * 2, artR * 2);
    ctx.restore();

    // 朱红 + 鎏金双圈刀镡边
    ctx.strokeStyle = 'rgba(220, 38, 38, 0.85)';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.arc(cx, cy, artR + 1.5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = isGodPack ? '#ffe494' : '#ffd26a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, cy, artR - 1, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // 葬送的芙莉莲：经典皇家星盘圆窗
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
  }
  ctx.restore();

  // 底部系列雕刻铭文 + 菱形装饰分割线
  const footY = H - crimpH - H * 0.092;
  const footPreset = isGodPack ? 'gold' : bagStyle === 'haori' ? 'gold' : 'platinum';
  drawMetallicArtText(ctx, brand.footerLeft, W * 0.12, footY, {
    font: `700 ${Math.round(W * 0.029)}px ${FONT_ART}`,
    preset: footPreset,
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
    preset: footPreset,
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
    isGodPack
      ? 'rgba(255, 224, 134, 0.58)'
      : bagStyle === 'cursed'
        ? 'rgba(244, 63, 94, 0.62)'
        : bagStyle === 'haori'
          ? 'rgba(255, 212, 118, 0.62)'
          : 'rgba(255, 255, 255, 0.36)',
    4.2
  );

  ctx.save();
  ctx.font = `600 ${Math.round(W * 0.0205)}px ${FONT_MONO}`;
  ctx.fillStyle = isGodPack ? 'rgba(255, 234, 174, 0.84)' : 'rgba(255,255,255,0.74)';
  const specW = measureTrackedText(ctx, brand.microSpec, W * 0.0022);
  drawTrackedText(ctx, brand.microSpec, (W - specW) * 0.5, footY + H * 0.036, W * 0.0022);
  ctx.restore();

  return createPersistentCanvasTexture(canvas);
}

export function bakePackBackTexture(theme, isGodPack, packBrand = PACK_BRAND) {
  const brand = packBrand || PACK_BRAND;
  const bagStyle =
    brand.bagStyle ||
    (brand.ipId === 'jjk' ? 'cursed' : brand.ipId === 'kny' ? 'haori' : 'atelier');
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
    if (bagStyle === 'cursed') {
      ctx.fillStyle = 'rgba(10, 6, 22, 0.42)';
      ctx.fillRect(0, 0, W, H);
      drawCursedEnergyVeins(ctx, W, H, crimpH);
    } else if (bagStyle === 'haori') {
      drawAsanohaLattice(ctx, 0, crimpH, W, H - crimpH * 2, 56, 'rgba(255, 228, 166, 0.12)');
    } else {
      drawCelestialArcs(ctx, W, H, 'rgba(255, 248, 226, 0.10)');
    }
  }

  drawCrimpBand(ctx, W, 0, crimpH, isGodPack, bagStyle, 'top');
  drawCrimpBand(ctx, W, H - crimpH, crimpH, isGodPack, bagStyle, 'bottom');

  if (bagStyle === 'cursed') {
    drawHazardStripeBand(ctx, W, crimpH + 3, 12, 'rgba(244, 63, 94, 0.82)', 'rgba(10, 6, 20, 0.88)');
    drawHazardStripeBand(ctx, W, H - crimpH - 15, 12, 'rgba(168, 85, 247, 0.82)', 'rgba(10, 6, 20, 0.88)');
  } else if (bagStyle === 'haori') {
    drawIchimatsuBand(ctx, W, crimpH + 3, 20, 10, 0.26);
    drawIchimatsuBand(ctx, W, H - crimpH - 23, 20, 10, 0.26);
  }

  const boxX = W * 0.1;
  const boxY = H * 0.22;
  const boxW = W * 0.8;
  const boxH = H * 0.25;
  if (bagStyle === 'cursed') {
    drawChamferRectPath(ctx, boxX, boxY, boxW, boxH, 20);
  } else {
    roundRectPath(ctx, boxX, boxY, boxW, boxH, bagStyle === 'haori' ? 8 : W * 0.028);
  }
  ctx.fillStyle = 'rgba(6, 10, 24, 0.34)';
  ctx.fill();
  ctx.strokeStyle =
    bagStyle === 'cursed'
      ? 'rgba(192, 132, 252, 0.45)'
      : bagStyle === 'haori'
        ? 'rgba(255, 212, 118, 0.48)'
        : 'rgba(255, 255, 255, 0.24)';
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

  if (bagStyle === 'haori') {
    drawHankoStamp(ctx, W * 0.83, H * 0.56, 38, '滅');
  }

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

function drawCrimpBand(ctx, W, y0, h, isGodPack, bagStyle = 'atelier', edge = 'top') {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, y0, W, h);
  ctx.clip();

  const innerY = edge === 'top' ? y0 + h : y0;
  const outerY = edge === 'top' ? y0 : y0 + h;
  const dir = edge === 'top' ? 1 : -1;

  if (bagStyle === 'cursed') {
    // 咒术回战：暗哑黑钛拉丝金属压边 + 45° 双向菱形工业滚花咬合纹 + 特级封印铆钉
    const baseGrad = ctx.createLinearGradient(0, outerY, 0, innerY);
    baseGrad.addColorStop(0, isGodPack ? '#2d2312' : '#100c1c');
    baseGrad.addColorStop(0.55, isGodPack ? '#473619' : '#1f1633');
    baseGrad.addColorStop(1, isGodPack ? '#1d1509' : '#090612');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, y0, W, h);

    // 45° 双向工业斜纹滚花（菱形咬合金属压痕）
    const pitch = 14;
    ctx.lineWidth = 2.2;
    for (let x = -h; x < W + h; x += pitch) {
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.52)';
      ctx.beginPath();
      ctx.moveTo(x, y0);
      ctx.lineTo(x + h, y0 + h);
      ctx.stroke();

      ctx.strokeStyle = isGodPack ? 'rgba(255, 224, 130, 0.28)' : 'rgba(192, 132, 252, 0.26)';
      ctx.beginPath();
      ctx.moveTo(x + 2.4, y0);
      ctx.lineTo(x + h + 2.4, y0 + h);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.beginPath();
      ctx.moveTo(x + h, y0);
      ctx.lineTo(x, y0 + h);
      ctx.stroke();
    }

    // 中央咒力光导压缝 + 战术封印六角铆钉
    const midY = y0 + h * 0.5;
    const seamGrad = ctx.createLinearGradient(0, 0, W, 0);
    seamGrad.addColorStop(0, 'rgba(244, 63, 94, 0.15)');
    seamGrad.addColorStop(0.25, isGodPack ? 'rgba(255, 214, 102, 0.9)' : 'rgba(244, 63, 94, 0.92)');
    seamGrad.addColorStop(0.5, isGodPack ? 'rgba(255, 245, 198, 0.95)' : 'rgba(192, 132, 252, 0.92)');
    seamGrad.addColorStop(0.75, isGodPack ? 'rgba(255, 214, 102, 0.9)' : 'rgba(244, 63, 94, 0.92)');
    seamGrad.addColorStop(1, 'rgba(244, 63, 94, 0.15)');
    ctx.fillStyle = seamGrad;
    ctx.fillRect(0, midY - 1.5, W, 3);

    // 规律分布的工业封印六角铆钉与齿口
    const rivetXs = [36, 136, W * 0.5, W - 136, W - 36];
    for (const rx of rivetXs) {
      drawPolygonPath(ctx, rx, midY, 8.5, 6, Math.PI / 6);
      ctx.fillStyle = isGodPack ? '#3d2c10' : '#191028';
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = isGodPack ? '#ffd454' : '#f43f5e';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(rx, midY, 2.5, 0, Math.PI * 2);
      ctx.fillStyle = isGodPack ? '#fff3c4' : '#fda4af';
      ctx.fill();
    }

    // 外沿工业梯形压齿微切口
    ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
    for (let x = 8; x < W; x += 28) {
      ctx.fillRect(x, outerY + (dir > 0 ? 0 : -6), 12, 6);
    }
  } else if (bagStyle === 'haori') {
    // 鬼灭之刃：暖铜鎏金漆器压边 + 满铺传统和风「青海波」重瓣浮雕波纹 + 水引双绳边
    const baseGrad = ctx.createLinearGradient(0, outerY, 0, innerY);
    baseGrad.addColorStop(0, isGodPack ? '#4d3209' : '#3b1116');
    baseGrad.addColorStop(0.45, isGodPack ? '#8f6419' : '#7a2520');
    baseGrad.addColorStop(0.82, isGodPack ? '#5a3b0b' : '#4a1518');
    baseGrad.addColorStop(1, '#1e080a');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, y0, W, h);

    // 青海波（Seigaiha）重瓣浮雕暗纹铺满压边带
    const waveR = 20;
    const rowStep = 14;
    for (let row = 0; row < 5; row++) {
      const cy = y0 + row * rowStep + 6;
      const xOff = (row % 2) * waveR;
      for (let cx = -waveR + xOff; cx <= W + waveR; cx += waveR * 2) {
        for (let ring = 3; ring >= 1; ring--) {
          const rr = (waveR * ring) / 3;
          ctx.beginPath();
          ctx.arc(cx, cy, rr, Math.PI, Math.PI * 2);
          ctx.strokeStyle =
            ring === 3
              ? isGodPack
                ? 'rgba(255, 228, 146, 0.52)'
                : 'rgba(255, 212, 120, 0.48)'
              : ring === 2
                ? 'rgba(255, 232, 176, 0.24)'
                : 'rgba(239, 68, 68, 0.34)';
          ctx.lineWidth = ring === 3 ? 1.8 : 1.1;
          ctx.stroke();
        }
      }
    }

    // 漆金双股水引绳饰线（靠近袋身侧）
    const cordY1 = innerY - dir * 11;
    const cordY2 = innerY - dir * 5;
    ctx.fillStyle = 'rgba(255, 218, 126, 0.82)';
    ctx.fillRect(0, cordY1 - 1.2, W, 2.4);
    ctx.fillStyle = 'rgba(220, 38, 38, 0.78)';
    ctx.fillRect(0, cordY2 - 1, W, 2);

    // 压边中部金色菱形和风纹钉
    const midY = y0 + h * 0.44;
    for (let x = 22; x < W; x += 44) {
      ctx.fillStyle = isGodPack ? 'rgba(255, 240, 186, 0.78)' : 'rgba(255, 218, 126, 0.64)';
      ctx.beginPath();
      ctx.moveTo(x, midY - 6);
      ctx.lineTo(x + 7, midY);
      ctx.lineTo(x, midY + 6);
      ctx.lineTo(x - 7, midY);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(185, 28, 28, 0.85)';
      ctx.beginPath();
      ctx.arc(x, midY, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 细密和风外沿压痕齿
    for (let x = 0; x < W; x += 12) {
      ctx.fillStyle = 'rgba(255, 224, 144, 0.28)';
      ctx.fillRect(x, outerY + (dir > 0 ? 0 : -8), 3, 8);
    }
  } else {
    // 葬送的芙莉莲：苍月银铂拉丝压边 + 连续四芒星与菱钻浮雕 + 古典扇贝蕾丝切齿内沿
    const baseGrad = ctx.createLinearGradient(0, outerY, 0, innerY);
    baseGrad.addColorStop(0, isGodPack ? 'rgba(255, 224, 134, 0.34)' : 'rgba(220, 240, 236, 0.24)');
    baseGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.08)');
    baseGrad.addColorStop(1, 'rgba(0, 0, 0, 0.22)');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, y0, W, h);

    // 细腻银丝垂直微压棱
    const step = 8;
    for (let x = 0; x < W; x += step) {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(x, y0, 2.0, h);
      ctx.fillStyle = isGodPack ? 'rgba(255,228,142,0.34)' : 'rgba(232,252,246,0.26)';
      ctx.fillRect(x + 2.0, y0, 2.2, h);
    }

    // 中部苍月星辰浮雕（四芒星 + 菱钻交替）
    const midY = y0 + h * 0.48;
    const starCol = isGodPack ? 'rgba(255, 236, 168, 0.86)' : 'rgba(220, 255, 244, 0.72)';
    for (let x = 24, i = 0; x < W - 12; x += 40, i++) {
      if (i % 2 === 0) {
        drawFourPointStar(ctx, x, midY, 6.2, starCol);
      } else {
        ctx.strokeStyle = isGodPack ? 'rgba(255, 222, 128, 0.65)' : 'rgba(200, 242, 236, 0.56)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(x, midY - 4.8);
        ctx.lineTo(x + 4.8, midY);
        ctx.lineTo(x, midY + 4.8);
        ctx.lineTo(x - 4.8, midY);
        ctx.closePath();
        ctx.stroke();
      }
    }

    // 面向袋身一侧的古典扇贝花边浮雕线
    ctx.strokeStyle = isGodPack ? 'rgba(255, 226, 138, 0.68)' : 'rgba(220, 252, 242, 0.54)';
    ctx.lineWidth = 1.5;
    const scallopR = 11;
    for (let x = scallopR; x < W + scallopR; x += scallopR * 2) {
      ctx.beginPath();
      if (edge === 'top') {
        ctx.arc(x, innerY - 3, scallopR, Math.PI, Math.PI * 2);
      } else {
        ctx.arc(x, innerY + 3, scallopR, 0, Math.PI);
      }
      ctx.stroke();
    }
  }

  ctx.restore();
}

function drawChamferRectPath(ctx, x, y, w, h, cut) {
  ctx.beginPath();
  ctx.moveTo(x + cut, y);
  ctx.lineTo(x + w - cut, y);
  ctx.lineTo(x + w, y + cut);
  ctx.lineTo(x + w, y + h - cut);
  ctx.lineTo(x + w - cut, y + h);
  ctx.lineTo(x + cut, y + h);
  ctx.lineTo(x, y + h - cut);
  ctx.lineTo(x, y + cut);
  ctx.closePath();
}

function drawPolygonPath(ctx, cx, cy, r, sides, rotOffset = 0) {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = rotOffset + (i * Math.PI * 2) / sides;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawScallopedSunPath(ctx, cx, cy, rOuter, rInner, petals = 12) {
  ctx.beginPath();
  const steps = petals * 2;
  for (let i = 0; i <= steps; i++) {
    const a = (i * Math.PI * 2) / steps - Math.PI / 2;
    const rad = i % 2 === 0 ? rOuter : rInner;
    const px = cx + Math.cos(a) * rad;
    const py = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else {
      const prevA = ((i - 0.5) * Math.PI * 2) / steps - Math.PI / 2;
      const ctrlR = (rOuter + rInner) * 0.54;
      ctx.quadraticCurveTo(cx + Math.cos(prevA) * ctrlR, cy + Math.sin(prevA) * ctrlR, px, py);
    }
  }
  ctx.closePath();
}

function drawHazardStripeBand(ctx, W, y, h, colorA, colorB) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, y, W, h);
  ctx.clip();
  ctx.fillStyle = colorB;
  ctx.fillRect(0, y, W, h);
  ctx.fillStyle = colorA;
  const stripeW = 16;
  for (let x = -h; x < W + h; x += stripeW * 2) {
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x + stripeW, y + h);
    ctx.lineTo(x + stripeW + h, y);
    ctx.lineTo(x + h, y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawIchimatsuBand(ctx, W, y, h, cell = 11, alpha = 0.28) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, y, W, h);
  ctx.clip();
  const cols = Math.ceil(W / cell);
  const rows = Math.ceil(h / cell);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle =
        (r + c) % 2 === 0
          ? `rgba(8, 12, 10, ${(alpha * 1.45).toFixed(2)})`
          : `rgba(52, 211, 153, ${alpha.toFixed(2)})`;
      ctx.fillRect(c * cell, y + r * cell, cell, cell);
    }
  }
  ctx.restore();
}

function drawAsanohaLattice(ctx, x0, y0, w, h, step = 56, color = 'rgba(255,224,150,0.14)') {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.rect(x0, y0, w, h);
  ctx.clip();
  const half = step * 0.5;
  for (let y = y0; y <= y0 + h + step; y += step) {
    for (let x = x0; x <= x0 + w + step; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, y - half);
      ctx.lineTo(x + half, y);
      ctx.lineTo(x, y + half);
      ctx.lineTo(x - half, y);
      ctx.closePath();
      ctx.moveTo(x - half, y - half);
      ctx.lineTo(x + half, y + half);
      ctx.moveTo(x + half, y - half);
      ctx.lineTo(x - half, y + half);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawCursedEnergyVeins(ctx, W, H, crimpH) {
  ctx.save();
  ctx.strokeStyle = 'rgba(168, 85, 247, 0.26)';
  ctx.lineWidth = 2;
  const seeds = [
    [W * 0.08, crimpH + 60, W * 0.34, H * 0.36],
    [W * 0.92, crimpH + 110, W * 0.64, H * 0.44],
    [W * 0.12, H * 0.72, W * 0.42, H * 0.84],
    [W * 0.88, H * 0.66, W * 0.58, H * 0.82],
  ];
  for (const [x1, y1, x2, y2] of seeds) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    const mx1 = x1 + (x2 - x1) * 0.36 + 22;
    const my1 = y1 + (y2 - y1) * 0.32 - 14;
    const mx2 = x1 + (x2 - x1) * 0.68 - 18;
    const my2 = y1 + (y2 - y1) * 0.7 + 16;
    ctx.lineTo(mx1, my1);
    ctx.lineTo(mx2, my2);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCelestialArcs(ctx, W, H, color = 'rgba(255,248,226,0.14)') {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(W * 0.5, H * 0.56, W * 0.58, -Math.PI * 0.82, -Math.PI * 0.18);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W * 0.5, H * 0.56, W * 0.68, Math.PI * 0.16, Math.PI * 0.84);
  ctx.stroke();
  ctx.restore();
}

function drawCornerBrackets(ctx, x, y, w, h, len, color, lineW = 3) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineW;
  const corners = [
    [x, y + len, x, y, x + len, y],
    [x + w - len, y, x + w, y, x + w, y + len],
    [x, y + h - len, x, y + h, x + len, y + h],
    [x + w - len, y + h, x + w, y + h, x + w, y + h - len],
  ];
  for (const [x1, y1, x2, y2, x3, y3] of corners) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineTo(x3, y3);
    ctx.stroke();
  }
  ctx.restore();
}

function drawHaoriCornerInlays(ctx, x, y, w, h, s, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  const pts = [
    [x + 6, y + 6],
    [x + w - 6 - s, y + 6],
    [x + 6, y + h - 6 - s],
    [x + w - 6 - s, y + h - 6 - s],
  ];
  for (const [px, py] of pts) {
    ctx.strokeRect(px, py, s, s);
    ctx.strokeRect(px + 4, py + 4, s - 8, s - 8);
  }
  ctx.restore();
}

function drawCursedTalismanStrip(ctx, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = 'rgba(20, 6, 26, 0.86)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(244, 63, 94, 0.86)';
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(192, 132, 252, 0.45)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 4, y + 4, w - 8, h - 8);
  ctx.fillStyle = '#fda4af';
  ctx.font = `700 18px "Noto Serif SC", "PingFang SC", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const chars = ['特', '級', '封', '印'];
  const step = (h - 24) / chars.length;
  chars.forEach((ch, idx) => {
    ctx.fillText(ch, x + w * 0.5, y + 18 + idx * step + step * 0.35);
  });
  ctx.restore();
}

function drawHankoStamp(ctx, cx, cy, size, ch) {
  ctx.save();
  const half = size * 0.5;
  roundRectPath(ctx, cx - half, cy - half, size, size, 6);
  ctx.fillStyle = 'rgba(185, 28, 28, 0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(254, 215, 170, 0.88)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#fff7ed';
  ctx.font = `900 ${Math.round(size * 0.6)}px "Noto Serif SC", "Songti SC", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ch, cx, cy + 1);
  ctx.restore();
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

function resolveCardBackIp(brand) {
  const probe = `${brand?.seriesCode || ''} ${brand?.logo || ''} ${brand?.backTag || ''}`.toUpperCase();
  if (probe.includes('JUJUTSU') || probe.includes('J01')) return 'jjk';
  if (probe.includes('KIMETSU') || probe.includes('K01')) return 'kny';
  return 'frieren';
}

function drawPolygon(ctx, cx, cy, r, sides, rotRad = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = rotRad + (i * Math.PI * 2) / sides;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawAsanohaPattern(ctx, x0, y0, w, h, step, strokeStyle) {
  ctx.save();
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = 1.15;
  const hStep = step * 0.866;
  for (let row = -1; row <= Math.ceil(h / hStep) + 1; row++) {
    for (let col = -1; col <= Math.ceil(w / step) + 1; col++) {
      const cx = x0 + col * step + (row % 2 === 0 ? 0 : step * 0.5);
      const cy = y0 + row * hStep;
      const r = step * 0.5;
      drawPolygon(ctx, cx, cy, r, 6, Math.PI / 6);
      ctx.stroke();
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = Math.PI / 6 + (k * Math.PI) / 3;
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}

/* ---------- 2. 三大 IP 专属无人物高清典藏卡背（720×1280，各具标志性纹章与织纹） ---------- */
export function getCardBackTexture(packBrand = PACK_BRAND) {
  const brand = packBrand || PACK_BRAND;
  const ipKey = resolveCardBackIp(brand);
  const cacheKey = `${ipKey}|${brand.seriesCode || 'PRISM'}|${brand.backTag || 'PRISM COLLECTIBLE'}`;
  if (cardBackCache.has(cacheKey)) return cardBackCache.get(cacheKey);

  const W = 720;
  const H = 1280;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const cx = W * 0.5;
  const cy = H * 0.485;

  if (ipKey === 'jjk') {
    // =========================================================================
    // 咒术回战（JJK）：深渊咒印 · 六眼无下限几何结界卡背（纯符文几何，零人物）
    // =========================================================================
    const bg = ctx.createLinearGradient(0, 0, W * 0.4, H);
    bg.addColorStop(0, '#16112d');
    bg.addColorStop(0.5, '#080713');
    bg.addColorStop(1, '#1a0c24');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 中心无下限紫蓝深渊辉光
    const core = ctx.createRadialGradient(cx, cy, 18, cx, cy, W * 0.68);
    core.addColorStop(0, 'rgba(56, 189, 248, 0.24)');
    core.addColorStop(0.38, 'rgba(139, 92, 246, 0.16)');
    core.addColorStop(0.74, 'rgba(225, 29, 72, 0.06)');
    core.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = core;
    ctx.fillRect(0, 0, W, H);

    // 内嵌菱形咒印编织格纹（裁切于内框）
    ctx.save();
    roundRectPath(ctx, 56, 56, W - 112, H - 112, 28);
    ctx.clip();
    ctx.strokeStyle = 'rgba(167, 139, 250, 0.055)';
    ctx.lineWidth = 1.4;
    const gridStep = 44;
    for (let x = -H; x < W + H; x += gridStep) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + H, H);
      ctx.moveTo(x + H, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    ctx.restore();

    // 咒术御札双层折角结界框（紫银 + 绯红符条）
    ctx.strokeStyle = 'rgba(196, 181, 253, 0.36)';
    ctx.lineWidth = 3;
    roundRectPath(ctx, 38, 38, W - 76, H - 76, 30);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(244, 63, 94, 0.34)';
    ctx.lineWidth = 2;
    roundRectPath(ctx, 56, 56, W - 112, H - 112, 20);
    ctx.stroke();

    // 四角御札符条与银蓝菱钻
    const corners = [
      [38, 38, 1, 1],
      [W - 38, 38, -1, 1],
      [38, H - 38, 1, -1],
      [W - 38, H - 38, -1, -1],
    ];
    for (const [x, y, sx, sy] of corners) {
      ctx.save();
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.56)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x + sx * 18, y + sy * 88);
      ctx.lineTo(x + sx * 18, y + sy * 18);
      ctx.lineTo(x + sx * 88, y + sy * 18);
      ctx.stroke();
      drawFourPointStar(ctx, x + sx * 42, y + sy * 42, 10, 'rgba(244, 63, 94, 0.78)');
      ctx.restore();
    }

    // 领域展开同心蚀环 + 刻度结界
    const rOuter = W * 0.365;
    const rMid = W * 0.305;
    const rInner = W * 0.22;

    ctx.strokeStyle = 'rgba(167, 139, 250, 0.26)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, cy, rOuter, 0, Math.PI * 2);
    ctx.stroke();

    ctx.save();
    ctx.setLineDash([12, 10]);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.38)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(cx, cy, rMid, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 24 方位结界刻度短线
    ctx.save();
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.34)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI * 2) / 24;
      const len = i % 3 === 0 ? 18 : 9;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (rOuter - len), cy + Math.sin(a) * (rOuter - len));
      ctx.lineTo(cx + Math.cos(a) * rOuter, cy + Math.sin(a) * rOuter);
      ctx.stroke();
    }
    ctx.restore();

    // 交错六芒咒印棱镜（双反三角 + 菱形折射核心）
    ctx.save();
    const hexGrad = ctx.createLinearGradient(cx - rMid, cy - rMid, cx + rMid, cy + rMid);
    hexGrad.addColorStop(0, 'rgba(56, 189, 248, 0.72)');
    hexGrad.addColorStop(0.5, 'rgba(168, 85, 247, 0.75)');
    hexGrad.addColorStop(1, 'rgba(244, 63, 94, 0.72)');
    ctx.strokeStyle = hexGrad;
    ctx.lineWidth = 3.2;
    drawPolygon(ctx, cx, cy, rMid * 0.92, 3, -Math.PI / 2);
    ctx.stroke();
    drawPolygon(ctx, cx, cy, rMid * 0.92, 3, Math.PI / 2);
    ctx.stroke();

    // 蚀日黑洞与无下限苍蓝光环
    const eclipseGrad = ctx.createRadialGradient(cx, cy, rInner * 0.15, cx, cy, rInner);
    eclipseGrad.addColorStop(0, '#04050c');
    eclipseGrad.addColorStop(0.68, '#0c1028');
    eclipseGrad.addColorStop(0.88, 'rgba(56, 189, 248, 0.45)');
    eclipseGrad.addColorStop(1, 'rgba(139, 92, 246, 0.12)');
    ctx.fillStyle = eclipseGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, rInner, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#7dd3fc';
    ctx.shadowColor = 'rgba(56, 189, 248, 0.85)';
    ctx.shadowBlur = 22;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.arc(cx, cy, rInner * 0.74, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // 中心“苍·赫·茈”几何双环与星核
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.78)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(cx - 28, cy, 46, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.82)';
    ctx.beginPath();
    ctx.arc(cx + 28, cy, 46, 0, Math.PI * 2);
    ctx.stroke();

    drawFourPointStar(ctx, cx, cy, 34, '#eef8ff');
    drawFourPointStar(ctx, cx, cy, 18, '#a855f7');
    ctx.restore();

    drawMetallicArtText(ctx, brand.seriesCode || 'JUJUTSU · J01', cx, H * 0.098, {
      font: `700 ${Math.round(W * 0.036)}px ${FONT_ART}`,
      preset: 'aurora',
      align: 'center',
      baseline: 'middle',
      tracking: W * 0.0085,
      maxWidth: W * 0.74,
      strokeWidth: 1.4,
      glowBlur: 10,
      shadowOffsetY: 2,
      lineHeight: Math.round(W * 0.042),
      specular: false,
    });

    drawMetallicArtText(ctx, brand.backTag || 'JUJUTSU ARCHIVE', cx, H * 0.902, {
      font: `700 ${Math.round(W * 0.032)}px ${FONT_ART}`,
      preset: 'aurora',
      align: 'center',
      baseline: 'middle',
      tracking: W * 0.009,
      maxWidth: W * 0.74,
      strokeWidth: 1.4,
      glowBlur: 10,
      shadowOffsetY: 2,
      lineHeight: Math.round(W * 0.038),
      specular: false,
    });

    ctx.strokeStyle = 'rgba(167, 139, 250, 0.42)';
    ctx.lineWidth = 4;
    roundRectPath(ctx, 2, 2, W - 4, H - 4, W * 0.052);
    ctx.stroke();
  } else if (ipKey === 'kny') {
    // =========================================================================
    // 鬼灭之刃（KNY）：绯漆麻叶纹 · 日轮刀镡鎏金家纹卡背（纯和风纹样，零人物）
    // =========================================================================
    const bg = ctx.createLinearGradient(0, 0, W * 0.35, H);
    bg.addColorStop(0, '#2a0d16');
    bg.addColorStop(0.52, '#10060c');
    bg.addColorStop(1, '#210a15');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 绯金日轮暖光 + 紫藤暗晕
    const core = ctx.createRadialGradient(cx, cy, 16, cx, cy, W * 0.68);
    core.addColorStop(0, 'rgba(255, 196, 88, 0.25)');
    core.addColorStop(0.42, 'rgba(232, 68, 92, 0.16)');
    core.addColorStop(0.76, 'rgba(168, 85, 247, 0.08)');
    core.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = core;
    ctx.fillRect(0, 0, W, H);

    // 传统和风麻叶纹（Asanoha）全幅织纹（裁切于内框）
    ctx.save();
    roundRectPath(ctx, 52, 52, W - 104, H - 104, 26);
    ctx.clip();
    drawAsanohaPattern(ctx, 40, 40, W - 80, H - 80, 66, 'rgba(255, 206, 128, 0.068)');
    ctx.restore();

    // 漆金二重和风画框 + 隅木折角
    const lacquerGold = '246, 204, 126';
    ctx.strokeStyle = `rgba(${lacquerGold}, 0.44)`;
    ctx.lineWidth = 3.2;
    roundRectPath(ctx, 38, 38, W - 76, H - 76, 30);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(244, 92, 114, 0.36)';
    ctx.lineWidth = 2;
    roundRectPath(ctx, 56, 56, W - 112, H - 112, 20);
    ctx.stroke();

    const kCorners = [
      [56, 56, 1, 1],
      [W - 56, 56, -1, 1],
      [56, H - 56, 1, -1],
      [W - 56, H - 56, -1, -1],
    ];
    for (const [x, y, sx, sy] of kCorners) {
      ctx.save();
      ctx.strokeStyle = `rgba(${lacquerGold}, 0.65)`;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(x, y + sy * 62);
      ctx.lineTo(x + sx * 22, y + sy * 62);
      ctx.lineTo(x + sx * 22, y + sy * 22);
      ctx.lineTo(x + sx * 62, y + sy * 22);
      ctx.lineTo(x + sx * 62, y);
      ctx.stroke();
      drawFourPointStar(ctx, x + sx * 38, y + sy * 38, 8, 'rgba(216, 180, 254, 0.72)');
      ctx.restore();
    }

    // 中央「日轮刀镡（Nichirin Sun Tsuba）」八芒锻金家纹
    const tsubaR = W * 0.34;
    ctx.save();
    // 外层紫藤金丝圆环
    ctx.strokeStyle = `rgba(${lacquerGold}, 0.32)`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(cx, cy, tsubaR * 1.12, 0, Math.PI * 2);
    ctx.stroke();

    ctx.setLineDash([8, 10]);
    ctx.strokeStyle = 'rgba(216, 180, 254, 0.34)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(cx, cy, tsubaR * 1.04, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // 刀镡本体锻金底盘
    const tsubaBg = ctx.createRadialGradient(cx, cy, tsubaR * 0.14, cx, cy, tsubaR);
    tsubaBg.addColorStop(0, '#3a141a');
    tsubaBg.addColorStop(0.65, '#19090f');
    tsubaBg.addColorStop(1, '#2d1215');
    ctx.fillStyle = tsubaBg;
    ctx.beginPath();
    ctx.arc(cx, cy, tsubaR, 0, Math.PI * 2);
    ctx.fill();

    const goldRing = ctx.createLinearGradient(cx - tsubaR, cy - tsubaR, cx + tsubaR, cy + tsubaR);
    goldRing.addColorStop(0, '#ffe8a8');
    goldRing.addColorStop(0.4, '#e69b3a');
    goldRing.addColorStop(0.7, '#ff6e7f');
    goldRing.addColorStop(1, '#ffe8a8');
    ctx.strokeStyle = goldRing;
    ctx.lineWidth = 5;
    ctx.stroke();

    // 8 道日轮火焰放射剑瓣（几何镂空纹）
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(0, -tsubaR * 0.30);
      ctx.quadraticCurveTo(tsubaR * 0.15, -tsubaR * 0.56, 0, -tsubaR * 0.90);
      ctx.quadraticCurveTo(-tsubaR * 0.15, -tsubaR * 0.56, 0, -tsubaR * 0.30);
      ctx.closePath();
      const petalGrad = ctx.createLinearGradient(0, -tsubaR * 0.9, 0, -tsubaR * 0.3);
      petalGrad.addColorStop(0, 'rgba(255, 224, 130, 0.72)');
      petalGrad.addColorStop(0.55, 'rgba(235, 76, 94, 0.58)');
      petalGrad.addColorStop(1, 'rgba(255, 214, 118, 0.25)');
      ctx.fillStyle = petalGrad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 232, 168, 0.76)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // 中心日轮内环与菱形锻芯
    ctx.beginPath();
    ctx.arc(cx, cy, tsubaR * 0.29, 0, Math.PI * 2);
    ctx.fillStyle = '#14070c';
    ctx.fill();
    ctx.strokeStyle = '#ffdf88';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.shadowColor = 'rgba(255, 180, 74, 0.75)';
    ctx.shadowBlur = 18;
    drawFourPointStar(ctx, cx, cy, tsubaR * 0.21, '#fff3c4');
    ctx.shadowBlur = 0;
    ctx.restore();

    drawMetallicArtText(ctx, brand.seriesCode || 'KIMETSU · K01', cx, H * 0.098, {
      font: `700 ${Math.round(W * 0.036)}px ${FONT_ART}`,
      preset: 'crimson',
      align: 'center',
      baseline: 'middle',
      tracking: W * 0.0085,
      maxWidth: W * 0.74,
      strokeWidth: 1.4,
      glowBlur: 10,
      shadowOffsetY: 2,
      lineHeight: Math.round(W * 0.042),
      specular: false,
    });

    drawMetallicArtText(ctx, brand.backTag || 'KIMETSU ARCHIVE', cx, H * 0.902, {
      font: `700 ${Math.round(W * 0.032)}px ${FONT_ART}`,
      preset: 'gold',
      align: 'center',
      baseline: 'middle',
      tracking: W * 0.009,
      maxWidth: W * 0.74,
      strokeWidth: 1.4,
      glowBlur: 10,
      shadowOffsetY: 2,
      lineHeight: Math.round(W * 0.038),
      specular: false,
    });

    ctx.strokeStyle = `rgba(${lacquerGold}, 0.44)`;
    ctx.lineWidth = 4;
    roundRectPath(ctx, 2, 2, W - 4, H - 4, W * 0.052);
    ctx.stroke();
  } else {
    // =========================================================================
    // 葬送的芙莉莲（Frieren）：苍月草星盘 · 魔法古书鎏金卡背（纯星象花卉纹章，零人物）
    // =========================================================================
    const bg = ctx.createLinearGradient(0, 0, W * 0.42, H);
    bg.addColorStop(0, '#132238');
    bg.addColorStop(0.5, '#09101f');
    bg.addColorStop(1, '#10202b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const core = ctx.createRadialGradient(cx, cy, 14, cx, cy, W * 0.66);
    core.addColorStop(0, 'rgba(92, 198, 255, 0.25)');
    core.addColorStop(0.45, 'rgba(56, 178, 154, 0.12)');
    core.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = core;
    ctx.fillRect(0, 0, W, H);

    // 细腻同心星盘经纬细纹
    ctx.strokeStyle = 'rgba(220, 240, 255, 0.042)';
    ctx.lineWidth = 1.6;
    for (let r = 34; r < H * 0.62; r += 28) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    const gold = '232, 212, 162';
    ctx.strokeStyle = `rgba(${gold}, 0.36)`;
    ctx.lineWidth = 3;
    roundRectPath(ctx, 38, 38, W - 76, H - 76, 30);
    ctx.stroke();

    ctx.save();
    ctx.setLineDash([8, 9]);
    ctx.strokeStyle = `rgba(${gold}, 0.20)`;
    ctx.lineWidth = 2;
    roundRectPath(ctx, 58, 58, W - 116, H - 116, 20);
    ctx.stroke();
    ctx.restore();

    // 魔法书四角斜切金角与四芒小星
    ctx.strokeStyle = `rgba(${gold}, 0.46)`;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(38, 108); ctx.lineTo(108, 38);
    ctx.moveTo(W - 108, 38); ctx.lineTo(W - 38, 108);
    ctx.moveTo(38, H - 108); ctx.lineTo(108, H - 38);
    ctx.moveTo(W - 108, H - 38); ctx.lineTo(W - 38, H - 108);
    ctx.stroke();
    drawFourPointStar(ctx, 84, 84, 8, `rgba(${gold}, 0.72)`);
    drawFourPointStar(ctx, W - 84, 84, 8, `rgba(${gold}, 0.72)`);
    drawFourPointStar(ctx, 84, H - 84, 8, `rgba(${gold}, 0.72)`);
    drawFourPointStar(ctx, W - 84, H - 84, 8, `rgba(${gold}, 0.72)`);

    // 魔法星盘外环与双倾椭圆星轨
    const r1 = W * 0.355;
    const r2 = W * 0.298;
    ctx.strokeStyle = `rgba(${gold}, 0.24)`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(cx, cy, r1, 0, Math.PI * 2);
    ctx.stroke();

    ctx.save();
    ctx.setLineDash([7, 10]);
    ctx.strokeStyle = `rgba(${gold}, 0.34)`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, cy, r2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    for (const ang of [-34, 34]) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((ang * Math.PI) / 180);
      ctx.strokeStyle = `rgba(${gold}, 0.28)`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, W * 0.365, W * 0.145, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    drawCompassStar(ctx, cx, cy, W * 0.375, W * 0.056, `rgba(${gold}, 0.08)`, `rgba(${gold}, 0.42)`, 2.4);

    // 中央「苍月草（Blue-Moon Weed）」五瓣晶花几何徽章
    ctx.save();
    const crestR = W * 0.185;
    const crestBg = ctx.createRadialGradient(cx, cy, 8, cx, cy, crestR);
    crestBg.addColorStop(0, 'rgba(34, 72, 128, 0.92)');
    crestBg.addColorStop(0.68, 'rgba(13, 28, 56, 0.96)');
    crestBg.addColorStop(1, 'rgba(8, 16, 34, 0.98)');
    ctx.fillStyle = crestBg;
    ctx.beginPath();
    ctx.arc(cx, cy, crestR, 0, Math.PI * 2);
    ctx.fill();

    const moonRing = ctx.createLinearGradient(cx - crestR, cy - crestR, cx + crestR, cy + crestR);
    moonRing.addColorStop(0, '#a5f3fc');
    moonRing.addColorStop(0.32, '#ffe8a8');
    moonRing.addColorStop(0.66, '#60a5fa');
    moonRing.addColorStop(1, '#34d399');
    ctx.strokeStyle = moonRing;
    ctx.lineWidth = 3.8;
    ctx.stroke();

    // 五瓣苍月草对称晶瓣
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.bezierCurveTo(28, -42, 34, -92, 0, -crestR * 0.82);
      ctx.bezierCurveTo(-34, -92, -28, -42, 0, -14);
      ctx.closePath();
      const pGrad = ctx.createLinearGradient(0, -crestR * 0.82, 0, -14);
      pGrad.addColorStop(0, 'rgba(186, 230, 253, 0.92)');
      pGrad.addColorStop(0.55, 'rgba(56, 189, 248, 0.65)');
      pGrad.addColorStop(1, 'rgba(16, 185, 129, 0.32)');
      ctx.fillStyle = pGrad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.85)';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.restore();
    }

    ctx.shadowColor = 'rgba(255, 232, 168, 0.85)';
    ctx.shadowBlur = 18;
    drawFourPointStar(ctx, cx, cy, 26, '#fff8de');
    ctx.shadowBlur = 0;
    ctx.restore();

    drawMetallicArtText(ctx, brand.seriesCode || 'FRIEREN · S01', cx, H * 0.098, {
      font: `700 ${Math.round(W * 0.036)}px ${FONT_ART}`,
      preset: 'gold',
      align: 'center',
      baseline: 'middle',
      tracking: W * 0.0085,
      maxWidth: W * 0.74,
      strokeWidth: 1.4,
      glowBlur: 10,
      shadowOffsetY: 2,
      lineHeight: Math.round(W * 0.042),
      specular: false,
    });

    drawMetallicArtText(ctx, brand.backTag || 'PRISM COLLECTIBLE', cx, H * 0.902, {
      font: `700 ${Math.round(W * 0.032)}px ${FONT_ART}`,
      preset: 'gold',
      align: 'center',
      baseline: 'middle',
      tracking: W * 0.009,
      maxWidth: W * 0.74,
      strokeWidth: 1.4,
      glowBlur: 10,
      shadowOffsetY: 2,
      lineHeight: Math.round(W * 0.038),
      specular: false,
    });

    ctx.strokeStyle = `rgba(${gold}, 0.40)`;
    ctx.lineWidth = 4;
    roundRectPath(ctx, 2, 2, W - 4, H - 4, W * 0.052);
    ctx.stroke();
  }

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

/* ---------- 3. 深色典藏占位底图（全幅无铭牌遮挡，贴图加载中或异常时优雅兜底） ---------- */
export function getCardPlaceholderTexture(def) {
  if (placeholderCache.has(def.id)) return placeholderCache.get(def.id);
  const W = 540;
  const H = 960;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, def.frameColors?.[0] || '#1b2034');
  bg.addColorStop(0.5, '#111524');
  bg.addColorStop(1, '#080b14');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(W * 0.5, H * 0.46, 8, W * 0.5, H * 0.46, W * 0.62);
  glow.addColorStop(0, def.rarity === 'live' ? 'rgba(0, 245, 212, 0.18)' : 'rgba(232, 212, 162, 0.14)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  drawCompassStar(ctx, W * 0.5, H * 0.46, 62, 12, 'rgba(232, 212, 162, 0.14)', 'rgba(232, 212, 162, 0.52)', 2);

  const tex = createPersistentCanvasTexture(canvas);
  placeholderCache.set(def.id, tex);
  return tex;
}

export function invalidateCardTextures() {
  for (const tex of cardTextureCache.values()) {
    try { tex.destroy(true); } catch {}
  }
  cardTextureCache.clear();
  cardTexturePending.clear();
  for (const tex of frameOverlayCache.values()) {
    try { tex.destroy(true); } catch {}
  }
  frameOverlayCache.clear();
  frameOverlayPending.clear();
  for (const tex of floatingTextCache.values()) {
    try { tex.destroy(true); } catch {}
  }
  floatingTextCache.clear();
}

/* ---------- 4. 典藏卡正面高清贴图烘焙（全幅原画 + 透明镂空精雕金属边框 + 程序化金属立体铭牌文字） ---------- */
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
      const tex = await bakeFullArtCardTexture(def, img);
      cardTextureCache.set(def.id, tex);
      return tex;
    } finally {
      cardTexturePending.delete(def.id);
    }
  })();

  cardTexturePending.set(def.id, job);
  return job;
}

async function bakeFullArtCardTexture(def, artImg) {
  const W = 720;
  const H = 1280;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0e101c';
  ctx.fillRect(0, 0, W, H);
  // 全幅原画底图
  drawCoverImage(ctx, artImg, 0, 0, W, H, def.fullArt ? 0.5 : (def.cropY ?? 0.45));
  // 叠绘 6 阶稀有度透明镂空精雕金属边框、角花纹章与程序化立体金属铭牌文字（预装框 fullArt 卡自动跳过防双框）
  await drawCardFrameOverlayToCanvas(ctx, 0, 0, W, H, def);
  return createPersistentCanvasTexture(canvas);
}

/** LIVE 动态视频/GIF 卡专用透明精雕边框叠层贴图（720×1280 透明底，浮于动态画面之上） */
export function getOrBakeCardFrameOverlayTexture(def) {
  const spec = resolveCardFrameSpec(def);
  if (!spec.enabled) return Promise.resolve(null);
  const key = `${def.id}::${spec.materialKey}|${spec.frameLayer}|${spec.cornerLayer}|${spec.plaqueLayer}|${spec.accentLayer}|${spec.plaqueTitle}|${spec.plaqueSubtitle}|${spec.customOverlayUrl || ''}`;
  if (frameOverlayCache.has(key)) return Promise.resolve(frameOverlayCache.get(key));
  if (frameOverlayPending.has(key)) return frameOverlayPending.get(key);

  const job = (async () => {
    try {
      const W = 720;
      const H = 1280;
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, W, H);
      const drawn = await drawCardFrameOverlayToCanvas(ctx, 0, 0, W, H, def);
      if (!drawn) return null;
      const tex = createPersistentCanvasTexture(canvas);
      frameOverlayCache.set(key, tex);
      return tex;
    } finally {
      frameOverlayPending.delete(key);
    }
  })();

  frameOverlayPending.set(key, job);
  return job;
}

/** 独立 3D 悬浮卡片文字贴图（720×240 纯透明底，无任何矩形区块/色带遮挡，显示英文卡名 + 中文卡名，不再显示卡号） */
export function getCardFloatingTextTexture(def) {
  if (floatingTextCache.has(def.id)) return floatingTextCache.get(def.id);

  const W = 720;
  const H = 240;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  const cx = W * 0.5;
  const safeMaxW = 520; // 等级徽章移至左上角后，底部获得更舒展空间，同时留出右下异画徽章安全区

  // 动态适配字号，优先优雅缩字而非横向压扁
  let titleSize = 42;
  const titleTracking = 1.2;
  ctx.font = `700 ${titleSize}px ${FONT_ART}`;
  while (titleSize > 28 && measureTrackedText(ctx, def.name, titleTracking) > safeMaxW) {
    titleSize -= 2;
    ctx.font = `700 ${titleSize}px ${FONT_ART}`;
  }

  const rarityTextPalettes = {
    ultra: {
      stops: [
        [0.0, '#fffef4'],
        [0.32, '#ffeaa0'],
        [0.64, '#f0ba42'],
        [1.0, '#d18e1c'],
      ],
      stroke: 'rgba(18, 10, 2, 0.96)',
      glow: 'rgba(255, 212, 92, 0.45)',
      shadow: 'rgba(4, 4, 10, 0.98)',
      spec: 'rgba(255, 255, 245, 0.65)',
    },
    holo: {
      stops: [
        [0.0, '#ffffff'],
        [0.36, '#f3e8ff'],
        [0.72, '#c084fc'],
        [1.0, '#9333ea'],
      ],
      stroke: 'rgba(14, 6, 28, 0.96)',
      glow: 'rgba(168, 85, 247, 0.48)',
      shadow: 'rgba(6, 4, 16, 0.98)',
      spec: 'rgba(255, 255, 255, 0.70)',
    },
    rare: {
      stops: [
        [0.0, '#ffffff'],
        [0.38, '#dffbff'],
        [0.76, '#7dd3fc'],
        [1.0, '#38bdf8'],
      ],
      stroke: 'rgba(4, 12, 24, 0.96)',
      glow: 'rgba(56, 189, 248, 0.44)',
      shadow: 'rgba(3, 6, 16, 0.98)',
      spec: 'rgba(255, 255, 255, 0.66)',
    },
    common: {
      stops: [
        [0.0, '#ffffff'],
        [0.45, '#f8f5ef'],
        [1.0, '#ded7cc'],
      ],
      stroke: 'rgba(6, 8, 16, 0.96)',
      glow: 'rgba(255, 250, 240, 0.22)',
      shadow: 'rgba(3, 5, 12, 0.98)',
      spec: 'rgba(255, 255, 255, 0.56)',
    },
  };

  const titlePreset = rarityTextPalettes[def.rarity] || rarityTextPalettes.common;

  // 第一行：纯悬浮雕刻卡名（紧贴字形的清晰暗轮廓描边，在手机小卡上保持高锐度不发糊）
  drawMetallicArtText(ctx, def.name, cx, 92, {
    font: `700 ${titleSize}px ${FONT_ART}`,
    preset: titlePreset,
    align: 'center',
    baseline: 'middle',
    tracking: titleTracking,
    maxWidth: safeMaxW,
    strokeWidth: 4.8,
    glowBlur: 9,
    shadowOffsetY: 3,
    lineHeight: titleSize,
    specular: true,
  });

  // 第二行：纯悬浮中文卡名（采用无衬线粗体以保证手机高 DPR 缩小时笔画依然锐利清晰）
  const cnTitle = (def.trait || '').split(/\s*[·•]\s*/)[0].trim() || def.name;
  const cnY = 148;
  const cnTracking = 2.6;
  let cnSize = 30;
  const cnFontFamily = `"PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Microsoft YaHei", ${FONT_UI}`;
  ctx.save();
  ctx.font = `700 ${cnSize}px ${cnFontFamily}`;
  while (cnSize > 22 && measureTrackedText(ctx, cnTitle, cnTracking) > safeMaxW) {
    cnSize -= 1;
    ctx.font = `700 ${cnSize}px ${cnFontFamily}`;
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const cnW = measureTrackedText(ctx, cnTitle, cnTracking);
  const cnX = cx - cnW * 0.5;

  // 紧贴字形双层暗轮廓 + 柔和贴字投影（确保白底线稿与暗景皆高对比易读，绝无背景块）
  ctx.save();
  ctx.shadowColor = 'rgba(3, 6, 14, 0.94)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 2;
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  ctx.lineWidth = 4.0;
  ctx.strokeStyle = 'rgba(5, 8, 16, 0.94)';
  drawTrackedText(ctx, cnTitle, cnX, cnY, cnTracking, 'stroke');
  ctx.restore();

  ctx.fillStyle =
    def.rarity === 'ultra'
      ? '#fff2c8'
      : def.rarity === 'holo'
        ? '#e2fbff'
        : def.rarity === 'rare'
          ? '#efeaff'
          : '#f8f6f0';
  drawTrackedText(ctx, cnTitle, cnX, cnY, cnTracking, 'fill');
  ctx.restore();

  const tex = createPersistentCanvasTexture(canvas);
  floatingTextCache.set(def.id, tex);
  return tex;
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
    g.addColorStop(0, '#f3d8ff');
    g.addColorStop(0.55, '#a855f7');
    g.addColorStop(1, '#6366f1');
    ctx.beginPath();
    ctx.moveTo(18, 4.5); ctx.lineTo(30, 11.5); ctx.lineTo(30, 24.5);
    ctx.lineTo(18, 31.5); ctx.lineTo(6, 24.5); ctx.lineTo(6, 11.5); ctx.closePath();
    ctx.fillStyle = 'rgba(30, 14, 52, 0.74)';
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
    ctx.fillStyle = 'rgba(250, 240, 255, 0.84)';
    ctx.fill();
  } else if (rarity === 'rare') {
    const g = ctx.createLinearGradient(0, 0, 36, 36);
    g.addColorStop(0, '#aef7ff');
    g.addColorStop(0.55, '#3ad8ff');
    g.addColorStop(1, '#2563eb');
    roundRectPath(ctx, 6.5, 6.5, 23, 23, 6);
    ctx.fillStyle = 'rgba(10, 28, 48, 0.74)';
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
    ctx.fillStyle = 'rgba(224, 249, 255, 0.9)';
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
  const R = 43;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.64)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  const bg = ctx.createRadialGradient(cx - 10, cy - 14, 4, cx, cy, R);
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
  ctx.lineWidth = 3.0;
  ctx.stroke();

  // 内层玻璃高光弧
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, R - 3, Math.PI * 1.05, Math.PI * 1.95);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.restore();

  drawRarityCrestCanvas(ctx, cx, cy, 68, rarity);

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
  const R = 43;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.64)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 3;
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
  ctx.lineWidth = 2.8;
  ctx.stroke();

  drawFoilCraftIconCanvas(ctx, cx, cy, 66, craftKey);

  const tex = createPersistentCanvasTexture(canvas);
  badgeTextureCache.set(key, tex);
  return tex;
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
  } else if (type === 'sss') {
    const bg = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
    bg.addColorStop(0, 'rgba(10, 9, 14, 0.97)');
    bg.addColorStop(0.5, 'rgba(34, 25, 10, 0.97)');
    bg.addColorStop(1, 'rgba(12, 10, 16, 0.98)');
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.restore();

    roundRectPath(ctx, bx, by, bw, bh, bh * 0.5);
    const border = ctx.createLinearGradient(bx, by, bx + bw, by);
    border.addColorStop(0, '#ffe484');
    border.addColorStop(0.5, '#ffae2b');
    border.addColorStop(1, '#fff1b0');
    ctx.strokeStyle = border;
    ctx.lineWidth = 3.0;
    ctx.stroke();
    textColor = '#ffe999';
    starColor = '#ffd859';
  } else if (type === 'relic') {
    const bg = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
    bg.addColorStop(0, 'rgba(38, 20, 16, 0.96)');
    bg.addColorStop(1, 'rgba(22, 14, 14, 0.97)');
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.restore();

    roundRectPath(ctx, bx, by, bw, bh, bh * 0.5);
    ctx.strokeStyle = 'rgba(232, 144, 106, 0.88)';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    textColor = '#ffd7c2';
    starColor = '#f0936d';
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
