/**
 * 艺术金属特效字引擎（Canvas 2D 多重雕刻烘焙器）
 * 用于铝箔卡包封面/背面标题、典藏卡铭牌艺术标题、星盘卡背铭文与稀有度徽章：
 *   1. 深层雕刻压印阴影（Engraved Drop Shadow）
 *   2. 柔和稀有度光晕（Metallic Aura Glow）
 *   3. 精细金属描边轮廓（Chiseled Outline）
 *   4. 多段金属拉丝渐变填充（Multi-stop Foil Gradient）
 *   5. 顶部微高光镜面掠影（Specular Rim Highlight）
 */

export const FONT_ART = '"Cinzel", "Noto Serif SC", "Songti SC", Georgia, serif';
export const FONT_ORNATE = '"Cinzel Decorative", "Cinzel", "Noto Serif SC", Georgia, serif';
export const FONT_MONO = '"JetBrains Mono", "SFMono-Regular", Consolas, monospace';
export const FONT_UI = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif';

export const METALLIC_PRESETS = {
  gold: {
    stops: [
      [0.0, '#fffdf2'],
      [0.26, '#ffe59c'],
      [0.52, '#d89b2b'],
      [0.76, '#f6cf6d'],
      [1.0, '#9e6811'],
    ],
    stroke: 'rgba(54, 30, 4, 0.72)',
    glow: 'rgba(255, 212, 92, 0.42)',
    shadow: 'rgba(18, 10, 2, 0.62)',
    spec: 'rgba(255, 255, 245, 0.58)',
  },
  platinum: {
    stops: [
      [0.0, '#ffffff'],
      [0.30, '#e8f1ff'],
      [0.54, '#aebfd9'],
      [0.78, '#eef5ff'],
      [1.0, '#7889a6'],
    ],
    stroke: 'rgba(14, 22, 42, 0.52)',
    glow: 'rgba(184, 218, 255, 0.34)',
    shadow: 'rgba(6, 10, 22, 0.55)',
    spec: 'rgba(255, 255, 255, 0.62)',
  },
  aurora: {
    stops: [
      [0.0, '#f4fffc'],
      [0.24, '#7bfce6'],
      [0.52, '#92b8ff'],
      [0.78, '#f0a6ff'],
      [1.0, '#7be8d8'],
    ],
    stroke: 'rgba(8, 24, 34, 0.66)',
    glow: 'rgba(0, 245, 212, 0.46)',
    shadow: 'rgba(4, 14, 22, 0.62)',
    spec: 'rgba(240, 255, 252, 0.62)',
  },
  crimson: {
    stops: [
      [0.0, '#fff5f0'],
      [0.28, '#ffbe9e'],
      [0.55, '#e86878'],
      [0.82, '#ffd6b0'],
      [1.0, '#962838'],
    ],
    stroke: 'rgba(44, 8, 14, 0.68)',
    glow: 'rgba(255, 118, 134, 0.42)',
    shadow: 'rgba(24, 4, 8, 0.6)',
    spec: 'rgba(255, 244, 238, 0.52)',
  },
  obsidianLight: {
    stops: [
      [0.0, '#ffffff'],
      [0.45, '#eef2fb'],
      [1.0, '#c6d0e4'],
    ],
    stroke: 'rgba(8, 12, 24, 0.48)',
    glow: 'rgba(148, 186, 255, 0.22)',
    shadow: 'rgba(0, 0, 0, 0.48)',
    spec: 'rgba(255, 255, 255, 0.45)',
  },
  bronzeDark: {
    stops: [
      [0.0, '#3a2414'],
      [0.48, '#23150b'],
      [1.0, '#5a3a1e'],
    ],
    stroke: 'rgba(255, 248, 236, 0.36)',
    glow: 'rgba(255, 224, 168, 0.14)',
    shadow: 'rgba(255, 255, 255, 0.28)',
    spec: 'rgba(255, 248, 232, 0.16)',
  },
};

export function measureTrackedText(ctx, text, tracking = 0) {
  if (!text || !text.length) return 0;
  let w = 0;
  for (let i = 0; i < text.length; i++) {
    w += ctx.measureText(text[i]).width;
    if (i < text.length - 1) w += tracking;
  }
  return w;
}

export function drawTrackedText(ctx, text, x, y, tracking = 0, mode = 'fill') {
  let cursor = x;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (mode === 'stroke') {
      ctx.strokeText(ch, cursor, y);
    } else {
      ctx.fillText(ch, cursor, y);
    }
    cursor += ctx.measureText(ch).width + tracking;
  }
}

/**
 * 在 Canvas 上绘制多层雕刻金属艺术字
 */
export function drawMetallicArtText(
  ctx,
  text,
  x,
  y,
  {
    font = `700 42px ${FONT_ART}`,
    preset = 'platinum',
    align = 'left',
    baseline = 'alphabetic',
    tracking = 0,
    maxWidth = null,
    strokeWidth = 2.0,
    glowBlur = 12,
    shadowOffsetY = 3,
    lineHeight = 42,
    specular = true,
  } = {}
) {
  const pal = typeof preset === 'string' ? (METALLIC_PRESETS[preset] || METALLIC_PRESETS.platinum) : preset;

  ctx.save();
  ctx.font = font;
  ctx.textAlign = 'left';
  ctx.textBaseline = baseline;

  const rawW = measureTrackedText(ctx, text, tracking);
  const scaleX = maxWidth && rawW > maxWidth ? maxWidth / rawW : 1;
  const drawW = rawW * scaleX;

  let originX = x;
  if (align === 'center') originX = x - drawW * 0.5;
  else if (align === 'right') originX = x - drawW;

  ctx.translate(originX, y);
  if (scaleX < 1) ctx.scale(scaleX, 1);

  const gradTop = baseline === 'middle' ? -lineHeight * 0.52 : -lineHeight * 0.82;
  const gradBot = baseline === 'middle' ? lineHeight * 0.52 : lineHeight * 0.18;

  // Pass 1: 雕刻压印阴影
  if (shadowOffsetY > 0) {
    ctx.save();
    ctx.shadowColor = pal.shadow;
    ctx.shadowBlur = Math.max(4, glowBlur * 0.55);
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = shadowOffsetY;
    ctx.fillStyle = pal.shadow;
    drawTrackedText(ctx, text, 0, 0, tracking, 'fill');
    ctx.restore();
  }

  // Pass 2: 金属氛围外辉光 + 精雕外轮廓
  if (strokeWidth > 0) {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    ctx.lineWidth = strokeWidth;
    ctx.strokeStyle = pal.stroke;
    if (glowBlur > 0) {
      ctx.shadowColor = pal.glow;
      ctx.shadowBlur = glowBlur;
    }
    drawTrackedText(ctx, text, 0, 0, tracking, 'stroke');
    ctx.restore();
  }

  // Pass 3: 多段金属拉丝渐变主色
  const fillGrad = ctx.createLinearGradient(0, gradTop, 0, gradBot);
  for (const [stop, col] of pal.stops) {
    fillGrad.addColorStop(stop, col);
  }
  ctx.fillStyle = fillGrad;
  drawTrackedText(ctx, text, 0, 0, tracking, 'fill');

  // Pass 4: 上沿微高光掠影（强化浮雕厚度感）
  if (specular && pal.spec) {
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    const specGrad = ctx.createLinearGradient(0, gradTop, 0, gradTop + lineHeight * 0.44);
    specGrad.addColorStop(0, pal.spec);
    specGrad.addColorStop(0.55, 'rgba(255,255,255,0.06)');
    specGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = specGrad;
    drawTrackedText(ctx, text, 0, -0.8, tracking, 'fill');
    ctx.restore();
  }

  ctx.restore();
}

/**
 * 绘制带中心菱形星标的装饰金属分割线
 */
export function drawOrnamentalRule(ctx, x1, x2, y, color = 'rgba(255, 232, 168, 0.52)', diamondR = 4.5) {
  const cx = (x1 + x2) * 0.5;
  const gap = diamondR * 2.4;
  ctx.save();
  const gradL = ctx.createLinearGradient(x1, y, cx - gap, y);
  gradL.addColorStop(0, 'rgba(255,255,255,0)');
  gradL.addColorStop(0.35, color);
  gradL.addColorStop(1, color);
  ctx.strokeStyle = gradL;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(cx - gap, y);
  ctx.stroke();

  const gradR = ctx.createLinearGradient(cx + gap, y, x2, y);
  gradR.addColorStop(0, color);
  gradR.addColorStop(0.65, color);
  gradR.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.strokeStyle = gradR;
  ctx.beginPath();
  ctx.moveTo(cx + gap, y);
  ctx.lineTo(x2, y);
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, y - diamondR);
  ctx.lineTo(cx + diamondR * 0.85, y);
  ctx.lineTo(cx, y + diamondR);
  ctx.lineTo(cx - diamondR * 0.85, y);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
