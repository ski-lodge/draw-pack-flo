/**
 * PRISM 纯 Canvas 亚克力封盒「典藏鉴卡海报」生成器（720×1180 PNG）
 * - 零外部依赖，0 KB 额外字体/贴图包体积
 * - 双维视觉差异化：6 阶卡牌稀有度艺术画廊背景（秘银石板 / 苍穹晶簇 / 幻彩棱镜 / 圣殿鎏金 / 星穹密仪 / 极境虹霓）
 *   × 8 档数字评级封盒铭牌（10★/10/R10/9~1）
 * - 卡面主色柔雾氛围浸染 + 稀有度专属多层光影与纹样 + 艺术外框角饰 + 异画虹彩光泽 + 千年遗物金缮裂纹与朱印
 */

import { getCardCnName, RARITY_META } from '../cards-config.js';
import { evaluateCardAppraisal, foilCodeToLabel } from '../game/card-grading.js';
import { drawCardFrameOverlayToCanvas } from '../render/card-frame-composer.js';

const POSTER_W = 720;
const POSTER_H = 1180;

const RARITY_POSTER_THEMES = {
  common: {
    label: 'I · 常驻',
    enTag: 'COMMON',
    bgTop: '#0b0f17',
    bgUpper: '#141c28',
    bgMid: '#182130',
    bgBot: '#080b11',
    glow: '#94a3b8',
    glow2: '#64748b',
    glow3: '#cbd5e1',
    frameOuter: '#8a99ae',
    frameInner: '#dce4ef',
    washAlpha: 0.12,
    pattern: 'slate',
  },
  rare: {
    label: 'II · 稀有',
    enTag: 'RARE',
    bgTop: '#041022',
    bgUpper: '#0a2240',
    bgMid: '#0d2e54',
    bgBot: '#040c1a',
    glow: '#38bdf8',
    glow2: '#0284c7',
    glow3: '#bae6fd',
    frameOuter: '#38bdf8',
    frameInner: '#cffafe',
    washAlpha: 0.14,
    pattern: 'crystal',
  },
  holo: {
    label: 'III · 全息',
    enTag: 'HOLO RARE',
    bgTop: '#110724',
    bgUpper: '#211044',
    bgMid: '#2a1454',
    bgBot: '#0a0518',
    glow: '#c084fc',
    glow2: '#38bdf8',
    glow3: '#f472b6',
    frameOuter: '#c084fc',
    frameInner: '#f3e8ff',
    washAlpha: 0.16,
    pattern: 'prism',
  },
  ultra: {
    label: 'IV · 鎏金',
    enTag: 'ULTRA RARE',
    bgTop: '#1a1002',
    bgUpper: '#342105',
    bgMid: '#432a07',
    bgBot: '#100901',
    glow: '#fbbf24',
    glow2: '#f59e0b',
    glow3: '#fef08a',
    frameOuter: '#f5c542',
    frameInner: '#fef3c7',
    washAlpha: 0.16,
    pattern: 'sunburst',
  },
  secret: {
    label: 'V · 秘藏',
    enTag: 'SECRET RARE',
    bgTop: '#1c0518',
    bgUpper: '#360c2d',
    bgMid: '#461038',
    bgBot: '#110310',
    glow: '#f472b6',
    glow2: '#a855f7',
    glow3: '#fde68a',
    frameOuter: '#f472b6',
    frameInner: '#fde2f3',
    washAlpha: 0.17,
    pattern: 'astrolabe',
  },
  live: {
    label: 'VI · 极光',
    enTag: 'LIVE RARE',
    bgTop: '#03131b',
    bgUpper: '#092638',
    bgMid: '#122244',
    bgBot: '#180929',
    glow: '#2dd4bf',
    glow2: '#a855f7',
    glow3: '#fde68a',
    frameOuter: '#5eead4',
    frameInner: '#fef08a',
    washAlpha: 0.18,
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

function createSeededRng(seedStr) {
  let h = 2166136261 >>> 0;
  const s = String(seedStr || 'prism-poster');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = (h || 1) >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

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
  const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 2.1);
  halo.addColorStop(0, color);
  halo.addColorStop(0.35, color);
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = alpha * 0.38;
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, r * 2.1, 0, Math.PI * 2);
  ctx.fill();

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

  ctx.fillStyle = '#ffffff';
  ctx.globalAlpha = Math.min(1, alpha * 1.15);
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(1.2, r * 0.18), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBokehOrb(ctx, x, y, r, color, alpha = 0.25) {
  ctx.save();
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(0.55, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCardAmbientWash(ctx, img, alpha = 0.15) {
  if (!img || !img.naturalWidth || !img.naturalHeight) return;
  try {
    // 借由极小离屏画布二次柔焦缩放，无浏览器 filter 兼容问题，让海报底色自然呼应卡面主色调
    const tiny = document.createElement('canvas');
    tiny.width = 24;
    tiny.height = 40;
    const tctx = tiny.getContext('2d');
    tctx.imageSmoothingEnabled = true;
    tctx.drawImage(img, 0, 0, tiny.width, tiny.height);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.globalCompositeOperation = 'screen';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(tiny, -40, -40, POSTER_W + 80, POSTER_H + 80);
    ctx.restore();
  } catch {
    // 跨域降级时静默跳过，纯稀有度画廊背景仍完整呈现
  }
}

function drawSlateAtelierPattern(ctx, rng) {
  // 秘银画廊石板：顶置博物馆射灯 + 黄金比例刻度圆环 + 银丝斜纹
  ctx.save();
  const spot = ctx.createLinearGradient(POSTER_W * 0.5, 0, POSTER_W * 0.5, 680);
  spot.addColorStop(0, 'rgba(226, 232, 240, 0.13)');
  spot.addColorStop(0.45, 'rgba(148, 163, 184, 0.05)');
  spot.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = spot;
  ctx.beginPath();
  ctx.moveTo(POSTER_W * 0.2, 0);
  ctx.lineTo(POSTER_W * 0.8, 0);
  ctx.lineTo(POSTER_W * 1.06, 700);
  ctx.lineTo(-POSTER_W * 0.06, 700);
  ctx.closePath();
  ctx.fill();

  // 精细建筑制图网格
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.055)';
  ctx.lineWidth = 1;
  for (let x = 40; x < POSTER_W; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, POSTER_H);
    ctx.stroke();
  }
  for (let y = 40; y < POSTER_H; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(POSTER_W, y);
    ctx.stroke();
  }

  // 中心同心制图环与准星
  ctx.translate(POSTER_W * 0.5, 560);
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.11)';
  ctx.setLineDash([4, 8]);
  ctx.beginPath();
  ctx.arc(0, 0, 290, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
  ctx.beginPath();
  ctx.arc(0, 0, 368, 0, Math.PI * 2);
  ctx.stroke();

  // 拉丝银光泽斜带
  ctx.rotate(-0.34);
  const sheen = ctx.createLinearGradient(-460, 0, 460, 0);
  sheen.addColorStop(0, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.45, 'rgba(226,232,240,0.06)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0.11)');
  sheen.addColorStop(0.55, 'rgba(226,232,240,0.06)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(-520, -140, 1040, 280);
  ctx.restore();

  // 细微秘银尘粒
  for (let i = 0; i < 28; i++) {
    const x = rng() * POSTER_W;
    const y = rng() * POSTER_H;
    const r = 1 + rng() * 2.2;
    drawBokehOrb(ctx, x, y, r * 3, '#cbd5e1', 0.12 + rng() * 0.12);
  }
}

function drawCrystalSanctuaryPattern(ctx, rng) {
  // 苍穹晶簇冰殿：冰蓝水纹折射光束 + 立体多面晶体簇 + 冰晶星光
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // 斜向冰蓝折射光柱
  const beams = [
    [-80, 140, 420, 640, 130, 0.13],
    [140, -60, 760, 520, 165, 0.11],
    [-40, 560, 660, 1140, 150, 0.1],
  ];
  for (const [x1, y1, x2, y2, width, alpha] of beams) {
    const g = ctx.createLinearGradient(x1, y1, x2, y2);
    g.addColorStop(0, `rgba(186, 230, 253, ${alpha})`);
    g.addColorStop(0.5, `rgba(56, 189, 248, ${alpha * 0.72})`);
    g.addColorStop(1, 'rgba(14, 165, 233, 0)');
    ctx.strokeStyle = g;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  ctx.restore();

  // 四角与两侧生长的多面透明冰晶簇
  const shards = [
    [[0, 0], [185, 0], [112, 195], [0, 135]],
    [[0, 110], [92, 185], [46, 360], [0, 290]],
    [[POSTER_W, 0], [POSTER_W - 195, 0], [POSTER_W - 96, 210], [POSTER_W, 150]],
    [[POSTER_W, 210], [POSTER_W - 88, 290], [POSTER_W - 54, 470], [POSTER_W, 410]],
    [[0, 760], [118, 860], [64, 1070], [0, 1020]],
    [[0, 990], [190, POSTER_H], [0, POSTER_H]],
    [[POSTER_W, 740], [POSTER_W - 120, 865], [POSTER_W - 60, 1090], [POSTER_W, 1040]],
    [[POSTER_W, 970], [POSTER_W - 210, POSTER_H], [POSTER_W, POSTER_H]],
  ];

  ctx.save();
  for (let i = 0; i < shards.length; i++) {
    const pts = shards[i];
    const minX = Math.min(...pts.map((p) => p[0]));
    const maxX = Math.max(...pts.map((p) => p[0]));
    const minY = Math.min(...pts.map((p) => p[1]));
    const maxY = Math.max(...pts.map((p) => p[1]));
    const sg = ctx.createLinearGradient(minX, minY, maxX, maxY);
    sg.addColorStop(0, i % 2 === 0 ? 'rgba(186, 230, 253, 0.22)' : 'rgba(56, 189, 248, 0.18)');
    sg.addColorStop(1, 'rgba(12, 74, 110, 0.04)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    pts.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = i % 2 === 0 ? 'rgba(224, 242, 254, 0.32)' : 'rgba(125, 211, 252, 0.24)';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // 晶体内部折痕高光线
    if (pts.length >= 4) {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      ctx.lineTo(pts[2][0], pts[2][1]);
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.16)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  ctx.restore();

  // 悬浮冰蓝菱形散景与微光
  for (let i = 0; i < 30; i++) {
    const x = rng() * POSTER_W;
    const y = rng() * POSTER_H;
    const r = 4 + rng() * 14;
    drawBokehOrb(ctx, x, y, r, i % 3 === 0 ? '#e0f2fe' : '#38bdf8', 0.12 + rng() * 0.16);
  }
  const glints = [
    [62, 248, 9],
    [662, 315, 11],
    [54, 835, 10],
    [664, 920, 12],
  ];
  for (const [gx, gy, gr] of glints) {
    drawStarSpark(ctx, gx, gy, gr, '#bae6fd', 0.65);
  }
}

function drawHoloPrismPattern(ctx, rng) {
  // 幻彩棱镜：斜向光谱色散光带 + 等距菱形全息折射晶格 + 幻彩散景
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // 多道光谱折射虹带
  const ribbons = [
    { y0: 90, y1: 580, colors: ['rgba(56,189,248,0)', 'rgba(56,189,248,0.18)', 'rgba(192,132,252,0.22)', 'rgba(244,114,182,0.16)', 'rgba(253,224,71,0)'] },
    { y0: 540, y1: 1090, colors: ['rgba(192,132,252,0)', 'rgba(244,114,182,0.18)', 'rgba(94,234,212,0.19)', 'rgba(129,140,248,0.16)', 'rgba(56,189,248,0)'] },
  ];
  for (const rib of ribbons) {
    const g = ctx.createLinearGradient(0, rib.y0, POSTER_W, rib.y1);
    rib.colors.forEach((c, i) => g.addColorStop(i / (rib.colors.length - 1), c));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, rib.y0);
    ctx.lineTo(POSTER_W, rib.y0 + 210);
    ctx.lineTo(POSTER_W, rib.y1);
    ctx.lineTo(0, rib.y1 - 210);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 等距菱形全息晶格（部分晶面点亮柔彩折射）
  ctx.save();
  const facetTints = [
    'rgba(192, 132, 252, 0.12)',
    'rgba(56, 189, 248, 0.10)',
    'rgba(244, 114, 182, 0.10)',
    'rgba(253, 224, 71, 0.08)',
  ];
  const step = 64;
  for (let row = -1; row < Math.ceil(POSTER_H / step) + 2; row++) {
    for (let col = -1; col < Math.ceil(POSTER_W / step) + 2; col++) {
      const cx = col * step + (row % 2 === 0 ? 0 : step / 2);
      const cy = row * step;
      const roll = rng();
      ctx.beginPath();
      ctx.moveTo(cx, cy - step * 0.5);
      ctx.lineTo(cx + step * 0.5, cy);
      ctx.lineTo(cx, cy + step * 0.5);
      ctx.lineTo(cx - step * 0.5, cy);
      ctx.closePath();

      if (roll < 0.24) {
        ctx.fillStyle = facetTints[Math.floor(rng() * facetTints.length)];
        ctx.fill();
      }
      ctx.strokeStyle = roll < 0.35 ? 'rgba(233, 213, 255, 0.14)' : 'rgba(192, 132, 252, 0.07)';
      ctx.lineWidth = roll < 0.2 ? 1.25 : 0.85;
      ctx.stroke();
    }
  }
  ctx.restore();

  // 幻彩漂浮光球与星芒
  const holoCols = ['#c084fc', '#5eead4', '#f472b6', '#fde047', '#38bdf8'];
  for (let i = 0; i < 34; i++) {
    const x = rng() * POSTER_W;
    const y = rng() * POSTER_H;
    const r = 6 + rng() * 20;
    drawBokehOrb(ctx, x, y, r, holoCols[i % holoCols.length], 0.12 + rng() * 0.16);
  }
  for (let i = 0; i < 8; i++) {
    const edgeX = i % 2 === 0 ? 28 + rng() * 68 : POSTER_W - 28 - rng() * 68;
    const edgeY = 90 + (i / 8) * 980 + rng() * 40;
    drawStarSpark(ctx, edgeX, edgeY, 7 + rng() * 6, holoCols[i % holoCols.length], 0.68);
  }
}

function drawImperialSunburstPattern(ctx, rng) {
  // 圣殿鎏金：双层大教堂圣光射线 + 装饰艺术鎏金弧环 + 飘落金箔与暖金余烬
  ctx.save();
  ctx.translate(POSTER_W * 0.5, 550);

  // 宽幅柔和鎏金圣光柱
  ctx.globalCompositeOperation = 'lighter';
  const rayCount = 24;
  for (let i = 0; i < rayCount; i++) {
    const a = (i / rayCount) * Math.PI * 2;
    const spread = i % 2 === 0 ? 0.085 : 0.04;
    const g = ctx.createRadialGradient(0, 0, 50, 0, 0, 820);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(254, 240, 138, 0.15)' : 'rgba(251, 191, 36, 0.07)');
    g.addColorStop(0.55, 'rgba(245, 158, 11, 0.04)');
    g.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a - spread) * 860, Math.sin(a - spread) * 860);
    ctx.lineTo(Math.cos(a + spread) * 860, Math.sin(a + spread) * 860);
    ctx.closePath();
    ctx.fill();
  }

  // 纤细拉丝金光针线
  ctx.strokeStyle = 'rgba(254, 240, 138, 0.14)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2 + 0.04;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 180, Math.sin(a) * 180);
    ctx.lineTo(Math.cos(a) * 760, Math.sin(a) * 760);
    ctx.stroke();
  }

  // Art-Deco 鎏金同心浮雕圣环与菱形铆钉
  const rings = [
    { r: 270, w: 1.6, a: 0.24, dash: [] },
    { r: 330, w: 1.0, a: 0.18, dash: [6, 6] },
    { r: 392, w: 2.0, a: 0.26, dash: [] },
  ];
  for (const ring of rings) {
    ctx.strokeStyle = `rgba(253, 224, 71, ${ring.a})`;
    ctx.lineWidth = ring.w;
    ctx.setLineDash(ring.dash);
    ctx.beginPath();
    ctx.arc(0, 0, ring.r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const x = Math.cos(a) * 392;
    const y = Math.sin(a) * 392;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a + Math.PI / 4);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(254, 240, 138, 0.55)' : 'rgba(251, 191, 36, 0.35)';
    const sz = i % 2 === 0 ? 5 : 3.2;
    ctx.fillRect(-sz / 2, -sz / 2, sz, sz);
    ctx.restore();
  }
  ctx.restore();

  // 飘浮碎金箔片与暖金余烬散景
  ctx.save();
  for (let i = 0; i < 38; i++) {
    const x = rng() * POSTER_W;
    const y = rng() * POSTER_H;
    const w = 3 + rng() * 6.5;
    const h = 2 + rng() * 4.5;
    const ang = rng() * Math.PI * 2;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(254, 240, 138, 0.42)' : 'rgba(245, 158, 11, 0.36)';
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.restore();
  }
  ctx.restore();

  for (let i = 0; i < 26; i++) {
    drawBokehOrb(ctx, rng() * POSTER_W, rng() * POSTER_H, 5 + rng() * 18, i % 2 === 0 ? '#fde68a' : '#f59e0b', 0.14 + rng() * 0.16);
  }
}

function drawCelestialAstrolabePattern(ctx, rng) {
  // 星穹密仪：玫瑰紫星云 + 精密星盘刻度与神圣几何法阵 + 星座连线
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const clouds = [
    [140, 210, 320, 'rgba(244, 114, 182, 0.24)'],
    [600, 320, 300, 'rgba(168, 85, 247, 0.22)'],
    [120, 880, 340, 'rgba(192, 132, 252, 0.20)'],
    [590, 960, 330, 'rgba(253, 224, 71, 0.14)'],
  ];
  for (const [cx, cy, cr, col] of clouds) {
    const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, cr);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, POSTER_W, POSTER_H);
  }
  ctx.restore();

  // 中心精密星穹星盘法阵
  ctx.save();
  ctx.translate(POSTER_W * 0.5, 565);

  const circles = [
    { r: 230, w: 1.4, col: 'rgba(253, 224, 71, 0.26)', dash: [] },
    { r: 292, w: 1.0, col: 'rgba(244, 114, 182, 0.28)', dash: [3, 5] },
    { r: 344, w: 2.0, col: 'rgba(251, 207, 232, 0.28)', dash: [] },
    { r: 396, w: 1.2, col: 'rgba(244, 114, 182, 0.22)', dash: [] },
  ];
  for (const c of circles) {
    ctx.strokeStyle = c.col;
    ctx.lineWidth = c.w;
    ctx.setLineDash(c.dash);
    ctx.beginPath();
    ctx.arc(0, 0, c.r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // 72 刻度星盘分度尺
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const major = i % 6 === 0;
    const r0 = major ? 330 : 344;
    const r1 = major ? 396 : 360;
    ctx.strokeStyle = major ? 'rgba(253, 224, 71, 0.34)' : 'rgba(251, 207, 232, 0.2)';
    ctx.lineWidth = major ? 1.5 : 0.9;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
    ctx.stroke();
  }

  // 内嵌双六芒星神圣几何弦线
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.16)';
  ctx.lineWidth = 1.2;
  for (let shift = 0; shift < 2; shift++) {
    ctx.beginPath();
    for (let i = 0; i <= 3; i++) {
      const a = ((i * 2 + shift) / 6) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(a) * 344;
      const y = Math.sin(a) * 344;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
  }

  // 倾斜星轨椭圆与行星节点
  ctx.save();
  ctx.rotate(-0.42);
  ctx.strokeStyle = 'rgba(244, 114, 182, 0.24)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 420, 148, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.arc(420, 0, 5.5, 0, Math.PI * 2);
  ctx.arc(-420, 0, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.restore();

  // 四角星座连线与微星尘
  const constellations = [
    [[38, 128], [94, 78], [156, 112], [120, 174]],
    [[POSTER_W - 42, 118], [POSTER_W - 102, 74], [POSTER_W - 160, 126], [POSTER_W - 110, 184]],
    [[44, 960], [104, 1022], [68, 1094], [158, 1118]],
    [[POSTER_W - 48, 950], [POSTER_W - 118, 1018], [POSTER_W - 76, 1096], [POSTER_W - 168, 1124]],
  ];
  ctx.save();
  for (const group of constellations) {
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.24)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    group.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
    for (const [x, y] of group) {
      drawStarSpark(ctx, x, y, 5.5, '#fde68a', 0.72);
    }
  }
  ctx.restore();

  for (let i = 0; i < 65; i++) {
    const x = rng() * POSTER_W;
    const y = rng() * POSTER_H;
    const r = 0.8 + rng() * 1.9;
    ctx.fillStyle = i % 3 === 0 ? '#fde68a' : '#fbcfe8';
    ctx.globalAlpha = 0.22 + rng() * 0.55;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawAuroraSymphonyPattern(ctx, rng) {
  // 极境虹霓：深空极地星海 + 三层流动极光幕帘（含纵向极光光丝）+ 虹彩流光丝带
  ctx.save();
  // 1) 极地星海
  for (let i = 0; i < 120; i++) {
    const x = rng() * POSTER_W;
    const y = rng() * POSTER_H;
    const r = 0.7 + rng() * 2.0;
    const col = i % 5 === 0 ? '#5eead4' : i % 7 === 0 ? '#fde68a' : i % 9 === 0 ? '#f0abfc' : '#ffffff';
    ctx.fillStyle = col;
    ctx.globalAlpha = 0.2 + rng() * 0.65;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // 2) 多层叠加极光幕帘
  ctx.globalCompositeOperation = 'lighter';

  const drawCurtain = (yStart, cp1x, cp1y, cp2x, cp2y, yEnd, thickness, stops) => {
    const grad = ctx.createLinearGradient(0, Math.min(yStart, cp1y, cp2y, yEnd) - 40, POSTER_W, Math.max(yStart, cp1y, cp2y, yEnd) + thickness);
    stops.forEach(([pos, col]) => grad.addColorStop(pos, col));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-20, yStart);
    ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, POSTER_W + 20, yEnd);
    ctx.lineTo(POSTER_W + 20, yEnd + thickness);
    ctx.bezierCurveTo(cp2x + 30, cp2y + thickness * 1.15, cp1x - 20, cp1y + thickness * 0.85, -20, yStart + thickness);
    ctx.closePath();
    ctx.fill();

    // 极光特征纵向垂丝光柱
    const pillars = 28;
    for (let i = 0; i <= pillars; i++) {
      const t = i / pillars;
      const mt = 1 - t;
      const px = mt * mt * mt * -20 + 3 * mt * mt * t * cp1x + 3 * mt * t * t * cp2x + t * t * t * (POSTER_W + 20);
      const py = mt * mt * mt * yStart + 3 * mt * mt * t * cp1y + 3 * mt * t * t * cp2y + t * t * t * yEnd;
      const len = thickness * (0.55 + 0.5 * Math.sin(i * 1.7));
      const pg = ctx.createLinearGradient(px, py - 24, px, py + len);
      pg.addColorStop(0, 'rgba(255,255,255,0)');
      pg.addColorStop(0.32, stops[1][1]);
      pg.addColorStop(0.75, stops[Math.min(2, stops.length - 1)][1]);
      pg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = pg;
      ctx.lineWidth = 4 + (i % 3) * 3;
      ctx.beginPath();
      ctx.moveTo(px, py - 20);
      ctx.lineTo(px + 8, py + len);
      ctx.stroke();
    }
  };

  drawCurtain(120, 190, -10, 480, 290, 150, 220, [
    [0, 'rgba(45, 212, 191, 0.24)'],
    [0.36, 'rgba(56, 189, 248, 0.20)'],
    [0.7, 'rgba(168, 85, 247, 0.20)'],
    [1, 'rgba(253, 224, 71, 0.14)'],
  ]);

  drawCurtain(450, 230, 310, 520, 620, 430, 210, [
    [0, 'rgba(168, 85, 247, 0.16)'],
    [0.45, 'rgba(45, 212, 191, 0.22)'],
    [0.8, 'rgba(244, 114, 182, 0.18)'],
    [1, 'rgba(253, 224, 71, 0.12)'],
  ]);

  drawCurtain(810, 200, 960, 490, 720, 860, 280, [
    [0, 'rgba(244, 114, 182, 0.22)'],
    [0.45, 'rgba(168, 85, 247, 0.20)'],
    [0.85, 'rgba(45, 212, 191, 0.18)'],
    [1, 'rgba(56, 189, 248, 0.08)'],
  ]);

  // 纤细虹彩流光能量丝带
  const silkGrad = ctx.createLinearGradient(0, 180, POSTER_W, 1020);
  silkGrad.addColorStop(0, 'rgba(94, 234, 212, 0.52)');
  silkGrad.addColorStop(0.35, 'rgba(192, 132, 252, 0.45)');
  silkGrad.addColorStop(0.7, 'rgba(244, 114, 182, 0.46)');
  silkGrad.addColorStop(1, 'rgba(253, 224, 71, 0.48)');
  ctx.strokeStyle = silkGrad;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-10, 260);
  ctx.bezierCurveTo(180, 140, 560, 430, POSTER_W + 10, 270);
  ctx.moveTo(-10, 930);
  ctx.bezierCurveTo(210, 1040, 520, 770, POSTER_W + 10, 910);
  ctx.stroke();
  ctx.restore();

  // 极光虹彩散景
  const auroraCols = ['#5eead4', '#38bdf8', '#c084fc', '#f472b6', '#fde68a'];
  for (let i = 0; i < 32; i++) {
    drawBokehOrb(ctx, rng() * POSTER_W, rng() * POSTER_H, 6 + rng() * 20, auroraCols[i % auroraCols.length], 0.14 + rng() * 0.16);
  }
}

function drawOuterGalleryFrame(ctx, rarTheme, gradeTheme, app) {
  // 海报外缘艺术画框线与稀有度专属四角纹饰（16px 边距，不遮挡亚克力封盒主体）
  const pad = 16;
  const w = POSTER_W - pad * 2;
  const h = POSTER_H - pad * 2;

  ctx.save();
  drawRoundRect(ctx, pad, pad, w, h, 24);
  const borderGrad = ctx.createLinearGradient(pad, pad, pad + w, pad + h);
  borderGrad.addColorStop(0, `${rarTheme.frameInner}88`);
  borderGrad.addColorStop(0.5, `${gradeTheme.plaqueBorder}66`);
  borderGrad.addColorStop(1, `${rarTheme.frameOuter}88`);
  ctx.lineWidth = app.isBlackGold || rarTheme.pattern === 'aurora' ? 1.8 : 1.25;
  ctx.strokeStyle = borderGrad;
  ctx.stroke();

  // 四角艺术角饰（按稀有度分化）
  const corners = [
    [pad + 10, pad + 10, 1, 1],
    [POSTER_W - pad - 10, pad + 10, -1, 1],
    [pad + 10, POSTER_H - pad - 10, 1, -1],
    [POSTER_W - pad - 10, POSTER_H - pad - 10, -1, -1],
  ];
  for (const [cx, cy, sx, sy] of corners) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(sx, sy);
    ctx.strokeStyle = app.isBlackGold ? '#ffe384' : rarTheme.frameInner;
    ctx.fillStyle = app.isBlackGold ? '#ffe384' : rarTheme.frameInner;
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 1.6;

    // 外直角金线
    ctx.beginPath();
    ctx.moveTo(0, 26);
    ctx.lineTo(0, 0);
    ctx.lineTo(26, 0);
    ctx.stroke();

    if (rarTheme.pattern === 'sunburst' || app.isBlackGold) {
      // Art-Deco 扇形金纹
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(6, 20);
      ctx.lineTo(6, 6);
      ctx.lineTo(20, 6);
      ctx.moveTo(0, 0);
      ctx.lineTo(14, 14);
      ctx.stroke();
    } else if (rarTheme.pattern === 'astrolabe' || rarTheme.pattern === 'aurora') {
      // 星芒菱钻角饰
      ctx.beginPath();
      ctx.moveTo(10, 4);
      ctx.lineTo(16, 10);
      ctx.lineTo(10, 16);
      ctx.lineTo(4, 10);
      ctx.closePath();
      ctx.fill();
    } else if (rarTheme.pattern === 'prism' || rarTheme.pattern === 'crystal') {
      // 棱镜双折角
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(5, 18);
      ctx.lineTo(5, 5);
      ctx.lineTo(18, 5);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(7, 7, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawKintsugiCracks(ctx) {
  // R10 千年遗物专属：深暗裂隙底影 + 熔金金缮漆线 + 金粉余光
  const paths = [
    [[0, 265], [46, 318], [32, 386], [88, 452], [68, 512]],
    [[46, 318], [96, 336], [122, 364]],
    [[POSTER_W, 710], [POSTER_W - 58, 756], [POSTER_W - 36, 824], [POSTER_W - 94, 892], [POSTER_W - 72, 954]],
    [[POSTER_W - 58, 756], [POSTER_W - 112, 742], [POSTER_W - 134, 772]],
  ];

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const pts of paths) {
    // 1. 裂隙暗影
    ctx.strokeStyle = 'rgba(26, 8, 4, 0.72)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();

    // 2. 暖铜金边晕
    ctx.strokeStyle = 'rgba(240, 148, 86, 0.56)';
    ctx.lineWidth = 3.2;
    ctx.stroke();

    // 3. 亮金漆芯线
    ctx.strokeStyle = 'rgba(255, 232, 168, 0.88)';
    ctx.lineWidth = 1.3;
    ctx.stroke();
  }
  ctx.restore();
}

function drawRarityBackdrop(ctx, rarTheme, gradeTheme, app, img, seedKey) {
  const rng = createSeededRng(`${seedKey || ''}:${rarTheme.pattern}:${app.gradeShort || ''}`);

  // 1. 四段深邃画廊底色渐变
  const bg = ctx.createLinearGradient(0, 0, POSTER_W * 0.72, POSTER_H);
  bg.addColorStop(0, rarTheme.bgTop);
  bg.addColorStop(0.32, rarTheme.bgUpper || rarTheme.bgMid);
  bg.addColorStop(0.68, rarTheme.bgMid);
  bg.addColorStop(1, rarTheme.bgBot);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, POSTER_W, POSTER_H);

  // 2. 卡面主色柔雾氛围浸染（使背景色彩与卡片本身浑然一体，同时保持稀有度主导视觉）
  drawCardAmbientWash(ctx, img, rarTheme.washAlpha || 0.14);

  // 3. 三点氛围径向光晕（顶光 + 卡后主辉 + 底角评级回光）
  const gTop = ctx.createRadialGradient(POSTER_W * 0.5, 160, 18, POSTER_W * 0.5, 280, 520);
  gTop.addColorStop(0, `${rarTheme.glow}4d`);
  gTop.addColorStop(0.48, `${rarTheme.glow}1a`);
  gTop.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gTop;
  ctx.fillRect(0, 0, POSTER_W, POSTER_H);

  const gMid = ctx.createRadialGradient(POSTER_W * 0.5, 580, 40, POSTER_W * 0.5, 580, 430);
  gMid.addColorStop(0, `${rarTheme.glow3 || rarTheme.glow}34`);
  gMid.addColorStop(0.55, `${rarTheme.glow2}18`);
  gMid.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gMid;
  ctx.fillRect(0, 0, POSTER_W, POSTER_H);

  const gBot = ctx.createRadialGradient(POSTER_W * 0.78, 1020, 12, POSTER_W * 0.7, 940, 440);
  gBot.addColorStop(0, `${gradeTheme.accent}3c`);
  gBot.addColorStop(0.52, `${rarTheme.glow2}1c`);
  gBot.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gBot;
  ctx.fillRect(0, 0, POSTER_W, POSTER_H);

  // 4. 六阶稀有度专属艺术画廊背景主视觉
  if (rarTheme.pattern === 'sunburst') {
    drawImperialSunburstPattern(ctx, rng);
  } else if (rarTheme.pattern === 'prism') {
    drawHoloPrismPattern(ctx, rng);
  } else if (rarTheme.pattern === 'crystal') {
    drawCrystalSanctuaryPattern(ctx, rng);
  } else if (rarTheme.pattern === 'astrolabe') {
    drawCelestialAstrolabePattern(ctx, rng);
  } else if (rarTheme.pattern === 'aurora') {
    drawAuroraSymphonyPattern(ctx, rng);
  } else {
    drawSlateAtelierPattern(ctx, rng);
  }

  // 5. 微妙艺术纸感微粒（消除大面积渐变色带，提升印刷海报质感）
  ctx.save();
  for (let i = 0; i < 180; i++) {
    const gx = rng() * POSTER_W;
    const gy = rng() * POSTER_H;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(gx, gy, 1.4, 1.4);
  }
  ctx.restore();

  // 6. 画廊暗角收束（让视线聚焦中央封盒与卡面）
  const vignette = ctx.createRadialGradient(
    POSTER_W * 0.5,
    POSTER_H * 0.48,
    POSTER_W * 0.34,
    POSTER_W * 0.5,
    POSTER_H * 0.5,
    POSTER_H * 0.68
  );
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vignette.addColorStop(0.72, 'rgba(0, 0, 0, 0.14)');
  vignette.addColorStop(1, 'rgba(0, 0, 0, 0.48)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, POSTER_W, POSTER_H);

  // 7. 10★ 黑金 / 高罕星芒颗粒点缀
  if (app.isBlackGold || rarTheme.pattern === 'aurora' || rarTheme.pattern === 'astrolabe' || rarTheme.pattern === 'sunburst') {
    const sparks = [
      [80, 146, 12],
      [644, 186, 14],
      [72, 476, 9],
      [654, 558, 11],
      [84, 868, 10],
      [638, 910, 13],
      [34, 304, 7],
      [682, 344, 8],
    ];
    for (const [sx, sy, sr] of sparks) {
      drawStarSpark(
        ctx,
        sx,
        sy,
        sr,
        app.isBlackGold ? '#ffe384' : rarTheme.frameInner,
        app.isBlackGold ? 0.84 : 0.62
      );
    }
  }

  // 8. R10 遗物金缮裂纹装饰
  if (app.isRelic) {
    drawKintsugiCracks(ctx);
  }

  // 9. 海报外缘艺术画框与稀有度专属角饰
  drawOuterGalleryFrame(ctx, rarTheme, gradeTheme, app);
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

  // 提前加载卡牌主图，供背景氛围色浸染与中央卡槽共用
  const img = await loadImageSafe(def?.image || '');

  // 1. 稀有度 × 等级双维艺术画廊背景
  drawRarityBackdrop(ctx, rarTheme, gradeTheme, app, img, def?.id || cnName);

  // 2. 亚克力鉴定封盒外壳（Acrylic Slab）
  const slabX = 44;
  const slabY = 38;
  const slabW = POSTER_W - 88;
  const slabH = POSTER_H - 122;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.66)';
  ctx.shadowBlur = 42;
  ctx.shadowOffsetY = 22;
  drawRoundRect(ctx, slabX, slabY, slabW, slabH, 34);
  const slabFill = ctx.createLinearGradient(slabX, slabY, slabX + slabW, slabY + slabH);
  slabFill.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
  slabFill.addColorStop(0.38, 'rgba(10, 14, 22, 0.28)');
  slabFill.addColorStop(0.75, 'rgba(255, 255, 255, 0.05)');
  slabFill.addColorStop(1, 'rgba(255, 255, 255, 0.13)');
  ctx.fillStyle = slabFill;
  ctx.fill();
  ctx.restore();

  // 顶部亚克力玻璃倒角高光条
  ctx.save();
  drawRoundRect(ctx, slabX + 2, slabY + 2, slabW - 4, 28, 30);
  const topBevel = ctx.createLinearGradient(slabX, slabY, slabX, slabY + 28);
  topBevel.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
  topBevel.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = topBevel;
  ctx.fill();
  ctx.restore();

  // 双层主题边框（外层按评级 × 稀有度流光，内层稀有度晶边）
  drawRoundRect(ctx, slabX, slabY, slabW, slabH, 34);
  const outerBorderGrad = ctx.createLinearGradient(slabX, slabY, slabX + slabW, slabY + slabH);
  outerBorderGrad.addColorStop(0, gradeTheme.plaqueBorder);
  outerBorderGrad.addColorStop(0.5, rarTheme.frameInner);
  outerBorderGrad.addColorStop(1, rarTheme.frameOuter);
  ctx.lineWidth = app.isBlackGold || rarKey === 'live' ? 3.5 : 2.7;
  ctx.strokeStyle = outerBorderGrad;
  ctx.stroke();

  drawRoundRect(ctx, slabX + 10, slabY + 10, slabW - 20, slabH - 20, 26);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = `${rarTheme.frameOuter}70`;
  ctx.stroke();

  // 四角亚克力金属固定铆钉点
  const rivetPos = [
    [slabX + 26, slabY + 26],
    [slabX + slabW - 26, slabY + 26],
    [slabX + 26, slabY + slabH - 26],
    [slabX + slabW - 26, slabY + slabH - 26],
  ];
  for (const [rx, ry] of rivetPos) {
    const rg = ctx.createRadialGradient(rx - 1.5, ry - 1.5, 0.6, rx, ry, 5.5);
    rg.addColorStop(0, 'rgba(255,255,255,0.65)');
    rg.addColorStop(1, 'rgba(255,255,255,0.12)');
    ctx.beginPath();
    ctx.arc(rx, ry, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = rg;
    ctx.fill();
    ctx.lineWidth = 1.1;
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
  ctx.shadowColor = `${rarTheme.glow}80`;
  ctx.shadowBlur = rarKey === 'common' ? 20 : 36;
  ctx.shadowOffsetY = 10;
  drawRoundRect(ctx, artX - 8, artY - 8, artW + 16, artH + 16, 26);
  ctx.fillStyle = '#090b0f';
  ctx.fill();
  ctx.restore();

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

  // 叠加精雕金属边框与程序化立体金属铭牌文字（预装框 fullArt 卡自动跳过防双框）
  await drawCardFrameOverlayToCanvas(ctx, artX, artY, artW, artH, def);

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
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = `${gradeTheme.plaqueBorder}5c`;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
    ctx.font = '600 13px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(cell.label, cx + cellW / 2, metricsY + 25);

    ctx.fillStyle = cell.color;
    ctx.font = '800 22px "Georgia", "PingFang SC", sans-serif';
    ctx.fillText(cell.val, cx + cellW / 2, metricsY + 56);
    ctx.textAlign = 'left';
  });

  // 6. 底部藏家签名栏
  const footY = slabY + slabH + 46;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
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
