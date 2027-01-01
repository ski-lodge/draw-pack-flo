/**
 * PRISM 典藏卡精雕金属边框 & 底部雕花铭牌多图层合成引擎（纯透明镂空 SVG + 程序化金属立体文字）
 * -----------------------------------------------------------------------------------------
 * 参考标杆卡【千年大魔法使】【苍原魔导】【断头台阿乌拉】工艺结构：
 *   - 6 阶稀有度专属金属材质（秘银 / 冰青 / 紫晶 / 鎏金 / 玫瑰秘藏 / 极光）+ 2 款扩展创意材质（曜石暗金 / 翡翠秘银）
 *   - 4 大可独立自由混搭的透明镂空图层：
 *       1. 主精雕金属外框（frameLayer）：6 套（atelier / celestial / sovereign / filigree / shrine / aurora_prism）
 *       2. 四角与侧边饰纹（cornerLayer）：6 套（acanthus / heraldic / starweb / rivets / crescent / prism_shards）
 *       3. 底部雕花铭牌座（plaqueLayer）：6 套（baroque / banner / rivet_plate / ribbon / crest_plaque / aurora_halo）
 *       4. 前景棱彩/星尘光效（accentLayer）：4 套（prism_edge / stardust / rune_glow / petals_sparks）
 *   - 支持叠加后台上传的自定义透明 PNG/SVG 图层素材（game_frame_layers / customFrameUrl）
 *   - 支持程序化雕刻金属立体铭牌文字（主标题 + 副标题 + 菱形星标分割线），完全可在 Admin 运营后台实时编辑
 */

import { drawMetallicArtText, drawOrnamentalRule, FONT_ART, FONT_ORNATE, FONT_UI, measureTrackedText } from './art-text.js';

export const FRAME_W = 720;
export const FRAME_H = 1280;

/* ---------------- 1. 材质配色方案（6 阶稀有度对应 + 扩展创意材质） ---------------- */
export const FRAME_MATERIALS = {
  silver: {
    key: 'silver',
    label: '秘银锻铁（I阶 常驻）',
    short: '秘银',
    swatch: '#cbd5e1',
    metalLight: '#f8fafc',
    metalMid: '#b8c4d4',
    metalMid2: '#dce4ef',
    metalDark: '#647285',
    metalDeep: '#2b3340',
    enamelTop: '#161b24',
    enamelBot: '#0c1017',
    enamelAlpha: 0.88,
    accent: '#e2e8f0',
    gemA: '#f8fafc',
    gemB: '#94a3b8',
    gemC: '#64748b',
    glow: 'rgba(203, 213, 225, 0.42)',
    textPreset: {
      stops: [
        [0.0, '#ffffff'],
        [0.32, '#e8eef7'],
        [0.58, '#b2bfd2'],
        [0.84, '#eef3fa'],
        [1.0, '#78869c'],
      ],
      stroke: 'rgba(10, 14, 22, 0.92)',
      glow: 'rgba(226, 232, 240, 0.36)',
      shadow: 'rgba(4, 6, 12, 0.92)',
      spec: 'rgba(255, 255, 255, 0.72)',
    },
    subColor: '#d8e2f0',
  },
  ice: {
    key: 'ice',
    label: '冰青星钢（II阶 稀有）',
    short: '冰青',
    swatch: '#5ce1ff',
    metalLight: '#f0fcff',
    metalMid: '#7bc6e8',
    metalMid2: '#c9f0ff',
    metalDark: '#3d6b94',
    metalDeep: '#182b47',
    enamelTop: '#182442',
    enamelBot: '#0e152b',
    enamelAlpha: 0.9,
    accent: '#88e8ff',
    gemA: '#e0fbff',
    gemB: '#56ccf2',
    gemC: '#8b5cf6',
    glow: 'rgba(58, 216, 255, 0.48)',
    textPreset: {
      stops: [
        [0.0, '#ffffff'],
        [0.28, '#ddf8ff'],
        [0.56, '#84d8fa'],
        [0.82, '#e6f9ff'],
        [1.0, '#4ea3d8'],
      ],
      stroke: 'rgba(8, 18, 38, 0.94)',
      glow: 'rgba(86, 214, 255, 0.46)',
      shadow: 'rgba(4, 10, 24, 0.94)',
      spec: 'rgba(240, 253, 255, 0.78)',
    },
    subColor: '#cdefff',
  },
  amethyst: {
    key: 'amethyst',
    label: '紫晶星辉（III阶 全息）',
    short: '紫晶',
    swatch: '#c084fc',
    metalLight: '#fcf4ff',
    metalMid: '#c496f2',
    metalMid2: '#ebd4ff',
    metalDark: '#6b429e',
    metalDeep: '#281442',
    enamelTop: '#24143c',
    enamelBot: '#120a21',
    enamelAlpha: 0.9,
    accent: '#d8b4fe',
    gemA: '#fdf4ff',
    gemB: '#c084fc',
    gemC: '#38bdf8',
    glow: 'rgba(182, 118, 255, 0.5)',
    textPreset: {
      stops: [
        [0.0, '#ffffff'],
        [0.28, '#f4e5ff'],
        [0.55, '#c78eff'],
        [0.82, '#f1deff'],
        [1.0, '#8e51d4'],
      ],
      stroke: 'rgba(18, 8, 34, 0.94)',
      glow: 'rgba(192, 132, 252, 0.48)',
      shadow: 'rgba(10, 4, 22, 0.94)',
      spec: 'rgba(255, 248, 255, 0.76)',
    },
    subColor: '#e9d5ff',
  },
  gold: {
    key: 'gold',
    label: '皇家鎏金（IV阶 超稀有）',
    short: '鎏金',
    swatch: '#f5c55a',
    metalLight: '#fff8de',
    metalMid: '#dfb256',
    metalMid2: '#f7dc94',
    metalDark: '#8c611e',
    metalDeep: '#3d270a',
    enamelTop: '#261d34',
    enamelBot: '#14101f',
    enamelAlpha: 0.9,
    accent: '#ffe394',
    gemA: '#fff9e6',
    gemB: '#ffd166',
    gemC: '#f472b6',
    glow: 'rgba(255, 206, 94, 0.52)',
    textPreset: {
      stops: [
        [0.0, '#fffef4'],
        [0.26, '#ffeaa6'],
        [0.54, '#dea33a'],
        [0.80, '#fae092'],
        [1.0, '#9d6814'],
      ],
      stroke: 'rgba(32, 18, 4, 0.94)',
      glow: 'rgba(255, 212, 92, 0.48)',
      shadow: 'rgba(14, 8, 2, 0.96)',
      spec: 'rgba(255, 255, 242, 0.76)',
    },
    subColor: '#f7e4b0',
  },
  crimson_gold: {
    key: 'crimson_gold',
    label: '玫瑰秘藏金（V阶 秘藏）',
    short: '秘藏金',
    swatch: '#f48fb1',
    metalLight: '#fff4ec',
    metalMid: '#e8b36b',
    metalMid2: '#ffd9be',
    metalDark: '#995248',
    metalDeep: '#3d1722',
    enamelTop: '#2b1530',
    enamelBot: '#150a1a',
    enamelAlpha: 0.91,
    accent: '#ffb5d8',
    gemA: '#fff0f6',
    gemB: '#ff79c6',
    gemC: '#67e8f9',
    glow: 'rgba(255, 118, 210, 0.52)',
    textPreset: {
      stops: [
        [0.0, '#fffaf4'],
        [0.28, '#ffe2b8'],
        [0.54, '#e89d5e'],
        [0.80, '#ffd4e6'],
        [1.0, '#a8524a'],
      ],
      stroke: 'rgba(36, 10, 20, 0.94)',
      glow: 'rgba(255, 134, 204, 0.48)',
      shadow: 'rgba(16, 4, 12, 0.96)',
      spec: 'rgba(255, 248, 244, 0.76)',
    },
    subColor: '#fde2cf',
  },
  aurora: {
    key: 'aurora',
    label: '极光棱晶（VI阶 LIVE）',
    short: '极光',
    swatch: '#00f5d4',
    metalLight: '#f0fffc',
    metalMid: '#58ebd6',
    metalMid2: '#d5b8ff',
    metalDark: '#3c6896',
    metalDeep: '#102230',
    enamelTop: '#102432',
    enamelBot: '#09111c',
    enamelAlpha: 0.88,
    accent: '#7bfce6',
    gemA: '#f0fffc',
    gemB: '#00f5d4',
    gemC: '#f472b6',
    glow: 'rgba(0, 245, 212, 0.55)',
    textPreset: {
      stops: [
        [0.0, '#f7fffe'],
        [0.24, '#86fce9'],
        [0.52, '#a8c8ff'],
        [0.78, '#f6b3ff'],
        [1.0, '#5adbc8'],
      ],
      stroke: 'rgba(6, 20, 30, 0.94)',
      glow: 'rgba(0, 245, 212, 0.52)',
      shadow: 'rgba(4, 10, 20, 0.96)',
      spec: 'rgba(244, 255, 252, 0.82)',
    },
    subColor: '#c4faf2',
  },
  obsidian: {
    key: 'obsidian',
    label: '曜石暗金（创意扩展）',
    short: '曜石金',
    swatch: '#948979',
    metalLight: '#f5e7c6',
    metalMid: '#9a8e7e',
    metalMid2: '#c9bc9f',
    metalDark: '#47423e',
    metalDeep: '#181617',
    enamelTop: '#1a181c',
    enamelBot: '#0b0a0d',
    enamelAlpha: 0.92,
    accent: '#e6c98a',
    gemA: '#fff4d2',
    gemB: '#d4af5a',
    gemC: '#78716c',
    glow: 'rgba(212, 175, 90, 0.42)',
    textPreset: {
      stops: [
        [0.0, '#fff7e0'],
        [0.34, '#e5ca8b'],
        [0.64, '#b59352'],
        [1.0, '#785d2a'],
      ],
      stroke: 'rgba(12, 10, 12, 0.95)',
      glow: 'rgba(229, 202, 139, 0.36)',
      shadow: 'rgba(4, 4, 6, 0.96)',
      spec: 'rgba(255, 249, 232, 0.68)',
    },
    subColor: '#d9ccb2',
  },
  emerald: {
    key: 'emerald',
    label: '翡翠圣银（创意扩展）',
    short: '翡翠银',
    swatch: '#34d399',
    metalLight: '#ecfdf5',
    metalMid: '#6ee7b7',
    metalMid2: '#d1fae5',
    metalDark: '#1f7a5a',
    metalDeep: '#0c2b20',
    enamelTop: '#0e2820',
    enamelBot: '#071510',
    enamelAlpha: 0.9,
    accent: '#6ee7b7',
    gemA: '#ecfdf5',
    gemB: '#34d399',
    gemC: '#fbbf24',
    glow: 'rgba(52, 211, 153, 0.48)',
    textPreset: {
      stops: [
        [0.0, '#f4fff9'],
        [0.30, '#a7f3d0'],
        [0.60, '#34d399'],
        [0.86, '#d1fae5'],
        [1.0, '#14805a'],
      ],
      stroke: 'rgba(6, 22, 16, 0.94)',
      glow: 'rgba(52, 211, 153, 0.44)',
      shadow: 'rgba(4, 14, 10, 0.95)',
      spec: 'rgba(240, 255, 248, 0.74)',
    },
    subColor: '#bbf7d0',
  },
};

/* ---------------- 2. 四大可混搭图层选项目录（供前端与 Admin 后台共享） ---------------- */
export const FRAME_LAYER_OPTIONS = [
  { key: 'atelier', label: '圣典秘银框（阿乌拉同款利落双轨）' },
  { key: 'celestial', label: '苍穹星轨框（苍原魔导同款弧拱）' },
  { key: 'sovereign', label: '千年鎏金框（大魔法使同款宫廷三轨）' },
  { key: 'filigree', label: '蔷薇藤蔓框（哥特卷草珍珠轨）' },
  { key: 'shrine', label: '绘卷神龛框（东方切角双金框）' },
  { key: 'aurora_prism', label: '极光星环框（棱面星轨未来风）' },
  { key: 'none', label: '无主外框' },
];

export const CORNER_LAYER_OPTIONS = [
  { key: 'rivets', label: '冷铁铆钉 + 十字星（阿乌拉风）' },
  { key: 'heraldic', label: '双悬纹章旗徽 + 菱晶（苍原魔导风）' },
  { key: 'acanthus', label: '巴洛克卷叶 + 星网（大魔法使风）' },
  { key: 'starweb', label: '星象蛛网 + 宝石铆钉' },
  { key: 'crescent', label: '弦月花藤 + 漂浮星珠' },
  { key: 'prism_shards', label: '极光碎晶 + 流星弧线' },
  { key: 'none', label: '无四角饰纹' },
];

export const PLAQUE_LAYER_OPTIONS = [
  { key: 'rivet_plate', label: '精钢铆钉铭牌（阿乌拉风）' },
  { key: 'banner', label: '星辉双层铭牌（苍原魔导风）' },
  { key: 'baroque', label: '宫廷卷云铭牌（大魔法使风）' },
  { key: 'ribbon', label: '丝带卷轴铭牌' },
  { key: 'crest_plaque', label: '神龛八角铭牌（东方番剧适配）' },
  { key: 'aurora_halo', label: '极光晶羽铭牌（通透视野）' },
  { key: 'none', label: '无底部铭牌座' },
];

export const ACCENT_LAYER_OPTIONS = [
  { key: 'prism_edge', label: '全息棱彩高光边（标杆卡同款彩虹框边）' },
  { key: 'stardust', label: '星尘四芒微光' },
  { key: 'rune_glow', label: '侧轨古符文微光' },
  { key: 'petals_sparks', label: '流光飞羽与星芒' },
  { key: 'none', label: '无前景光效' },
];

/** 6 阶稀有度开箱默认套装映射 */
export const RARITY_DEFAULT_FRAME_PRESETS = {
  common: {
    material: 'silver',
    frameLayer: 'atelier',
    cornerLayer: 'rivets',
    plaqueLayer: 'rivet_plate',
    accentLayer: 'none',
  },
  rare: {
    material: 'ice',
    frameLayer: 'celestial',
    cornerLayer: 'heraldic',
    plaqueLayer: 'banner',
    accentLayer: 'stardust',
  },
  holo: {
    material: 'amethyst',
    frameLayer: 'filigree',
    cornerLayer: 'starweb',
    plaqueLayer: 'ribbon',
    accentLayer: 'rune_glow',
  },
  ultra: {
    material: 'gold',
    frameLayer: 'sovereign',
    cornerLayer: 'acanthus',
    plaqueLayer: 'baroque',
    accentLayer: 'prism_edge',
  },
  secret: {
    material: 'crimson_gold',
    frameLayer: 'sovereign',
    cornerLayer: 'acanthus',
    plaqueLayer: 'baroque',
    accentLayer: 'prism_edge',
  },
  live: {
    material: 'aurora',
    frameLayer: 'aurora_prism',
    cornerLayer: 'prism_shards',
    plaqueLayer: 'aurora_halo',
    accentLayer: 'petals_sparks',
  },
};

/* ---------------- 3. 全局自定义图层素材表（由 bootstrap 注入） ---------------- */
let _customFrameLayersByCode = new Map();

export function setRemoteFrameLayers(layers = []) {
  const next = new Map();
  if (Array.isArray(layers)) {
    for (const item of layers) {
      if (item?.code && item?.url) {
        next.set(String(item.code), item);
      }
    }
  }
  _customFrameLayersByCode = next;
}

export function getRemoteFrameLayer(code) {
  return _customFrameLayersByCode.get(String(code || '')) || null;
}

/* ---------------- 4. 配置解析：判断卡牌是否启用精雕边框及最终参数 ---------------- */
export function resolveCardFrameSpec(def) {
  if (!def) return { enabled: false };
  const rarity = def.rarity || 'common';
  const raw = def.frameConfig && typeof def.frameConfig === 'object' ? def.frameConfig : null;
  const mode = raw?.mode || 'auto';

  if (mode === 'none') {
    return { enabled: false, mode: 'none' };
  }

  // 关键保护：已有预装框原画（如 6 张原版 Secret 典藏卡 / LIVE 卡）在 auto 模式下默认不叠加双框
  // 只有后台显式切换为 custom，或上传了 customFrameUrl 时才叠加
  if (mode === 'auto' && def.fullArt && !def.customFrameUrl) {
    return { enabled: false, mode: 'auto-fullart-skip' };
  }

  const preset = RARITY_DEFAULT_FRAME_PRESETS[rarity] || RARITY_DEFAULT_FRAME_PRESETS.common;
  const pick = (val, fallback) => (!val || val === 'auto' ? fallback : val);

  const materialKey = pick(raw?.material, preset.material);
  const material = FRAME_MATERIALS[materialKey] || FRAME_MATERIALS[preset.material] || FRAME_MATERIALS.silver;
  const frameLayer = pick(raw?.frameLayer, preset.frameLayer);
  const cornerLayer = pick(raw?.cornerLayer, preset.cornerLayer);
  const plaqueLayer = pick(raw?.plaqueLayer, preset.plaqueLayer);
  const accentLayer = pick(raw?.accentLayer, preset.accentLayer);
  const textToneKey = pick(raw?.plaqueTextTone, materialKey);
  const textMat = FRAME_MATERIALS[textToneKey] || material;

  const cnFallback =
    String(def.cnName || def.cn_name || '').trim() ||
    String(def.trait || '').split(/\s*[·•]\s*/)[0].trim() ||
    String(def.name || def.enName || '').trim();
  const enFallback = String(def.name || def.enName || def.en_name || '').trim();
  const hasExplicitTitle = raw && typeof raw.plaqueTitle === 'string' && raw.plaqueTitle.trim() !== '';
  const hasExplicitSub = raw && typeof raw.plaqueSubtitle === 'string';

  // 默认铭牌文字：英文名存在且与中文不同时，主标走中文名/短名或英文名（若后台显式填了则 100% 以后台为准）
  const plaqueTitle = hasExplicitTitle
    ? raw.plaqueTitle.trim()
    : cnFallback || enFallback;
  const plaqueSubtitle = hasExplicitSub
    ? raw.plaqueSubtitle.trim()
    : enFallback && enFallback !== plaqueTitle
      ? enFallback.toUpperCase()
      : '';

  const plaqueScale = Math.max(0.82, Math.min(1.18, Number(raw?.plaqueScale) || 1));
  const customOverlayCode = String(raw?.customOverlayCode || '').trim();
  const customOverlayUrl =
    def.customFrameUrl ||
    (customOverlayCode ? getRemoteFrameLayer(customOverlayCode)?.url || '' : '');

  const hasAnyLayer =
    frameLayer !== 'none' ||
    cornerLayer !== 'none' ||
    plaqueLayer !== 'none' ||
    accentLayer !== 'none' ||
    Boolean(customOverlayUrl);

  if (!hasAnyLayer) {
    return { enabled: false, mode };
  }

  return {
    enabled: true,
    mode,
    rarity,
    materialKey,
    material,
    textMat,
    frameLayer,
    cornerLayer,
    plaqueLayer,
    accentLayer,
    plaqueTitle,
    plaqueSubtitle,
    plaqueScale,
    customOverlayCode,
    customOverlayUrl,
    hasPlaqueText: plaqueLayer !== 'none' && Boolean(plaqueTitle),
  };
}

export function cardHasBakedNameplate(def) {
  const spec = resolveCardFrameSpec(def);
  return Boolean(spec.enabled && spec.hasPlaqueText);
}

/* ---------------- 5. 透明镂空 SVG 生成器（高精雕矢量，可直出独立 .svg 文件或渲染到 Canvas） ---------------- */
function escXml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildSvgDefs(mat, uid) {
  return `
  <defs>
    <linearGradient id="${uid}-mV" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${mat.metalLight}"/>
      <stop offset="22%" stop-color="${mat.metalMid}"/>
      <stop offset="48%" stop-color="${mat.metalDark}"/>
      <stop offset="72%" stop-color="${mat.metalMid2}"/>
      <stop offset="90%" stop-color="${mat.metalMid}"/>
      <stop offset="100%" stop-color="${mat.metalDark}"/>
    </linearGradient>
    <linearGradient id="${uid}-mH" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${mat.metalDark}"/>
      <stop offset="18%" stop-color="${mat.metalLight}"/>
      <stop offset="50%" stop-color="${mat.metalMid}"/>
      <stop offset="82%" stop-color="${mat.metalLight}"/>
      <stop offset="100%" stop-color="${mat.metalDark}"/>
    </linearGradient>
    <linearGradient id="${uid}-mEdge" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${mat.metalLight}"/>
      <stop offset="30%" stop-color="${mat.metalMid}"/>
      <stop offset="55%" stop-color="${mat.metalDark}"/>
      <stop offset="80%" stop-color="${mat.metalMid2}"/>
      <stop offset="100%" stop-color="${mat.metalDeep}"/>
    </linearGradient>
    <linearGradient id="${uid}-enamel" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${mat.enamelTop}" stop-opacity="${mat.enamelAlpha}"/>
      <stop offset="100%" stop-color="${mat.enamelBot}" stop-opacity="${Math.min(0.96, mat.enamelAlpha + 0.05)}"/>
    </linearGradient>
    <linearGradient id="${uid}-gem" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${mat.gemA}"/>
      <stop offset="48%" stop-color="${mat.gemB}"/>
      <stop offset="100%" stop-color="${mat.gemC}"/>
    </linearGradient>
    <linearGradient id="${uid}-prism" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#fff8d6" stop-opacity="0"/>
      <stop offset="18%" stop-color="#7bfce6" stop-opacity="0.72"/>
      <stop offset="36%" stop-color="#ffd97d" stop-opacity="0.82"/>
      <stop offset="54%" stop-color="#f472b6" stop-opacity="0.72"/>
      <stop offset="72%" stop-color="#93c5fd" stop-opacity="0.78"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="${uid}-prismR" x1="100%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0"/>
      <stop offset="26%" stop-color="#f472b6" stop-opacity="0.68"/>
      <stop offset="52%" stop-color="#67e8f9" stop-opacity="0.82"/>
      <stop offset="78%" stop-color="#fde047" stop-opacity="0.72"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
    <filter id="${uid}-sh" x="-12%" y="-12%" width="124%" height="124%">
      <feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="#000000" flood-opacity="0.72"/>
    </filter>
    <filter id="${uid}-glow" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="3.2" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>`;
}

function star4Path(cx, cy, r, ir = r * 0.28) {
  return `M${cx},${cy - r} L${cx + ir},${cy - ir} L${cx + r},${cy} L${cx + ir},${cy + ir} L${cx},${cy + r} L${cx - ir},${cy + ir} L${cx - r},${cy} L${cx - ir},${cy - ir} Z`;
}

function diamondPath(cx, cy, rx, ry) {
  return `M${cx},${cy - ry} L${cx + rx},${cy} L${cx},${cy + ry} L${cx - rx},${cy} Z`;
}

function buildFrameLayerSvg(frameLayer, mat, uid) {
  if (!frameLayer || frameLayer === 'none') return '';
  const mV = `url(#${uid}-mV)`;
  const mH = `url(#${uid}-mH)`;
  const mE = `url(#${uid}-mEdge)`;
  const gem = `url(#${uid}-gem)`;
  const sh = `filter="url(#${uid}-sh)"`;

  // 通用外层金属倒角框（中空镂空：fill="none" + fill-rule="evenodd" 暗珐琅槽）
  const baseOuter = `
    <g ${sh}>
      <!-- 外倒角暗影与主金属槽 -->
      <path fill-rule="evenodd" fill="url(#${uid}-enamel)"
        d="M28,10 H692 Q710,10 710,28 V1252 Q710,1270 692,1270 H28 Q10,1270 10,1252 V28 Q10,10 28,10 Z
           M44,36 H676 Q684,36 684,44 V1236 Q684,1244 676,1244 H44 Q36,1244 36,1236 V44 Q36,36 44,36 Z"/>
      <rect x="11" y="11" width="698" height="1258" rx="22" fill="none" stroke="${mV}" stroke-width="5.5"/>
      <rect x="17" y="17" width="686" height="1246" rx="18" fill="none" stroke="${mat.metalDeep}" stroke-width="2"/>
      <rect x="35" y="35" width="650" height="1210" rx="12" fill="none" stroke="${mE}" stroke-width="3.2"/>
      <rect x="40" y="40" width="640" height="1200" rx="9" fill="none" stroke="${mat.metalDeep}" stroke-width="1.3" opacity="0.85"/>
    </g>`;

  // 左右侧中点对称金属菱形扣（标杆三卡共同特征）
  const sideClasps = `
    <g ${sh}>
      <path d="M12,592 L38,640 L12,688 L22,640 Z" fill="${mE}" stroke="${mat.metalLight}" stroke-width="1.3"/>
      <path d="M22,616 L46,640 L22,664 L10,640 Z" fill="url(#${uid}-enamel)" stroke="${mV}" stroke-width="2.4"/>
      <path d="${diamondPath(24, 640, 6.5, 11)}" fill="${gem}" stroke="${mat.metalLight}" stroke-width="1"/>
      <path d="M708,592 L682,640 L708,688 L698,640 Z" fill="${mE}" stroke="${mat.metalLight}" stroke-width="1.3"/>
      <path d="M698,616 L674,640 L698,664 L710,640 Z" fill="url(#${uid}-enamel)" stroke="${mV}" stroke-width="2.4"/>
      <path d="${diamondPath(696, 640, 6.5, 11)}" fill="${gem}" stroke="${mat.metalLight}" stroke-width="1"/>
    </g>`;

  if (frameLayer === 'atelier') {
    // 圣典秘银框（致敬断头台阿乌拉：利落双轨 + 顶部尖拱冠 + 细腻中点铆扣）
    return `
      ${baseOuter}
      <g ${sh}>
        <path d="M236,12 Q316,12 360,46 Q404,12 484,12 L462,36 Q400,32 360,58 Q320,32 258,36 Z"
          fill="url(#${uid}-enamel)" stroke="${mH}" stroke-width="3"/>
        <path d="M278,24 Q332,24 360,48 Q388,24 442,24" fill="none" stroke="${mat.metalLight}" stroke-width="1.5" opacity="0.85"/>
        <path d="${diamondPath(360, 34, 8, 13)}" fill="${gem}" stroke="${mat.metalLight}" stroke-width="1.2"/>
        <line x1="23" y1="150" x2="23" y2="570" stroke="${mat.metalMid}" stroke-width="1.3" opacity="0.55"/>
        <line x1="23" y1="710" x2="23" y2="1125" stroke="${mat.metalMid}" stroke-width="1.3" opacity="0.55"/>
        <line x1="697" y1="150" x2="697" y2="570" stroke="${mat.metalMid}" stroke-width="1.3" opacity="0.55"/>
        <line x1="697" y1="710" x2="697" y2="1125" stroke="${mat.metalMid}" stroke-width="1.3" opacity="0.55"/>
      </g>
      ${sideClasps}`;
  }

  if (frameLayer === 'celestial') {
    // 苍穹星轨框（致敬苍原魔导：顶拱双翼 + 侧轨星象符点与弧线）
    const ticks = [180, 230, 280, 330, 410, 460, 510, 770, 820, 870, 920, 970, 1020]
      .map(
        (y, i) => `
        <circle cx="24" cy="${y}" r="${i % 2 === 0 ? 2.4 : 1.5}" fill="${mat.accent}" opacity="0.82"/>
        <circle cx="696" cy="${y}" r="${i % 2 === 0 ? 2.4 : 1.5}" fill="${mat.accent}" opacity="0.82"/>`
      )
      .join('');
    return `
      ${baseOuter}
      <g ${sh}>
        <path d="M124,36 Q240,12 316,22 L360,54 L404,22 Q480,12 596,36" fill="none" stroke="${mH}" stroke-width="3"/>
        <path d="M312,14 L360,56 L408,14 L388,14 L360,40 L332,14 Z" fill="url(#${uid}-enamel)" stroke="${mH}" stroke-width="2.6"/>
        <path d="${star4Path(360, 32, 12, 3.6)}" fill="${gem}" stroke="${mat.metalLight}" stroke-width="0.9"/>
        <path d="M190,23 H294 M426,23 H530" stroke="${mat.accent}" stroke-width="1.6" stroke-dasharray="14 6 3 6" opacity="0.8"/>
        <path d="M44,120 Q56,280 44,440 M676,120 Q664,280 676,440" fill="none" stroke="${mat.metalLight}" stroke-width="1.2" opacity="0.45"/>
        <path d="M44,820 Q56,960 44,1080 M676,820 Q664,960 676,1080" fill="none" stroke="${mat.metalLight}" stroke-width="1.2" opacity="0.45"/>
        ${ticks}
      </g>
      ${sideClasps}`;
  }

  if (frameLayer === 'sovereign') {
    // 千年鎏金框（致敬千年大魔法使：三层皇家线脚 + 顶央双卷拱冠 + 侧轨雕花线）
    return `
      ${baseOuter}
      <g ${sh}>
        <rect x="24" y="24" width="672" height="1232" rx="15" fill="none" stroke="${mH}" stroke-width="1.8" opacity="0.85"/>
        <!-- 顶部皇冠尖拱与双卷蔓 -->
        <path d="M210,12 C284,12 326,26 360,54 C394,26 436,12 510,12 L486,36 C432,26 392,36 360,64 C328,36 288,26 234,36 Z"
          fill="url(#${uid}-enamel)" stroke="${mH}" stroke-width="3.2"/>
        <path d="M254,23 C304,22 336,32 360,52 C384,32 416,22 466,23" fill="none" stroke="${mat.metalLight}" stroke-width="1.6"/>
        <path d="${diamondPath(360, 36, 9, 14)}" fill="${gem}" stroke="${mat.metalLight}" stroke-width="1.2"/>
        <!-- 内框上下柔弧过渡 -->
        <path d="M52,160 C52,96 76,62 128,48 M668,160 C668,96 644,62 592,48" fill="none" stroke="${mV}" stroke-width="2.2" opacity="0.82"/>
        <path d="M52,1020 C52,1095 76,1152 132,1184 M668,1020 C668,1095 644,1152 588,1184" fill="none" stroke="${mV}" stroke-width="2.2" opacity="0.82"/>
        <!-- 侧轨双细金线 -->
        <line x1="28" y1="160" x2="28" y2="578" stroke="${mat.metalLight}" stroke-width="1.2" opacity="0.55"/>
        <line x1="28" y1="702" x2="28" y2="1090" stroke="${mat.metalLight}" stroke-width="1.2" opacity="0.55"/>
        <line x1="692" y1="160" x2="692" y2="578" stroke="${mat.metalLight}" stroke-width="1.2" opacity="0.55"/>
        <line x1="692" y1="702" x2="692" y2="1090" stroke="${mat.metalLight}" stroke-width="1.2" opacity="0.55"/>
      </g>
      ${sideClasps}`;
  }

  if (frameLayer === 'filigree') {
    // 蔷薇藤蔓框（哥特卷草镂空 + 珍珠串珠轨）
    const pearls = [];
    for (let y = 140; y <= 1120; y += 36) {
      if (Math.abs(y - 640) < 62) continue;
      pearls.push(`<circle cx="23" cy="${y}" r="2.2" fill="${mat.metalLight}" opacity="0.72"/>`);
      pearls.push(`<circle cx="697" cy="${y}" r="2.2" fill="${mat.metalLight}" opacity="0.72"/>`);
    }
    return `
      ${baseOuter}
      <g ${sh}>
        <path d="M230,36 C272,16 322,18 360,54 C398,18 448,16 490,36" fill="none" stroke="${mH}" stroke-width="3.2"/>
        <path d="M284,22 C310,6 340,12 360,36 C380,12 410,6 436,22" fill="none" stroke="${mat.metalLight}" stroke-width="1.8"/>
        <path d="${star4Path(360, 34, 13, 4)}" fill="${gem}" stroke="${mat.metalLight}" stroke-width="1"/>
        ${pearls.join('')}
        <path d="M40,220 C58,250 58,290 40,320 M40,940 C58,970 58,1010 40,1040" fill="none" stroke="${mV}" stroke-width="2" opacity="0.78"/>
        <path d="M680,220 C662,250 662,290 680,320 M680,940 C662,970 662,1010 680,1040" fill="none" stroke="${mV}" stroke-width="2" opacity="0.78"/>
      </g>
      ${sideClasps}`;
  }

  if (frameLayer === 'shrine') {
    // 绘卷神龛框（东方切角双金框 + 结界几何菱纹，适配鬼灭/咒术）
    return `
      <g ${sh}>
        <path fill-rule="evenodd" fill="url(#${uid}-enamel)"
          d="M42,10 H678 L710,42 V1238 L678,1270 H42 L10,1238 V42 Z
             M58,36 H662 L684,58 V1222 L662,1244 H58 L36,1222 V58 Z"/>
        <path d="M42,10 H678 L710,42 V1238 L678,1270 H42 L10,1238 V42 Z" fill="none" stroke="${mV}" stroke-width="5.2"/>
        <path d="M58,36 H662 L684,58 V1222 L662,1244 H58 L36,1222 V58 Z" fill="none" stroke="${mE}" stroke-width="3"/>
        <path d="M50,23 H670 L697,50 V1230 L670,1257 H50 L23,1230 V50 Z" fill="none" stroke="${mat.accent}" stroke-width="1.2" stroke-dasharray="18 8" opacity="0.65"/>
        <!-- 顶部神社门额结界菱徽 -->
        <path d="M262,10 H458 L440,42 H280 Z" fill="url(#${uid}-enamel)" stroke="${mH}" stroke-width="2.8"/>
        <path d="${diamondPath(360, 26, 20, 10)}" fill="none" stroke="${mat.metalLight}" stroke-width="1.8"/>
        <path d="${diamondPath(360, 26, 8, 8)}" fill="${gem}"/>
        <!-- 左右中腰折角结界扣 -->
        <path d="M10,596 L36,616 V664 L10,684 Z" fill="url(#${uid}-enamel)" stroke="${mV}" stroke-width="2.6"/>
        <path d="M710,596 L684,616 V664 L710,684 Z" fill="url(#${uid}-enamel)" stroke="${mV}" stroke-width="2.6"/>
        <path d="${diamondPath(23, 640, 6, 12)}" fill="${gem}"/>
        <path d="${diamondPath(697, 640, 6, 12)}" fill="${gem}"/>
      </g>`;
  }

  // aurora_prism: 极光星环框（棱面切割 + 悬浮极光细轨，极大保留中间动卡视野）
  return `
    <g ${sh}>
      <path fill-rule="evenodd" fill="url(#${uid}-enamel)"
        d="M36,10 H684 L710,36 V1244 L684,1270 H36 L10,1244 V36 Z
           M48,30 H672 L690,48 V1232 L672,1250 H48 L30,1232 V48 Z"/>
      <path d="M36,10 H684 L710,36 V1244 L684,1270 H36 L10,1244 V36 Z" fill="none" stroke="${mV}" stroke-width="4.5"/>
      <path d="M48,30 H672 L690,48 V1232 L672,1250 H48 L30,1232 V48 Z" fill="none" stroke="url(#${uid}-prism)" stroke-width="2.8"/>
      <!-- 顶部棱镜星环 -->
      <path d="M270,10 L360,46 L450,10" fill="none" stroke="${mH}" stroke-width="2.8"/>
      <path d="M312,10 L360,34 L408,10" fill="url(#${uid}-enamel)" stroke="${mat.metalLight}" stroke-width="1.8"/>
      <path d="${star4Path(360, 26, 14, 3.8)}" fill="${gem}" filter="url(#${uid}-glow)"/>
      <!-- 侧边棱面光标 -->
      <path d="M10,602 L34,640 L10,678" fill="url(#${uid}-enamel)" stroke="${mV}" stroke-width="2.6"/>
      <path d="M710,602 L686,640 L710,678" fill="url(#${uid}-enamel)" stroke="${mV}" stroke-width="2.6"/>
      <path d="${star4Path(22, 640, 9, 2.8)}" fill="${gem}"/>
      <path d="${star4Path(698, 640, 9, 2.8)}" fill="${gem}"/>
    </g>`;
}

function buildCornerLayerSvg(cornerLayer, mat, uid) {
  if (!cornerLayer || cornerLayer === 'none') return '';
  const mV = `url(#${uid}-mV)`;
  const gem = `url(#${uid}-gem)`;
  const sh = `filter="url(#${uid}-sh)"`;

  const mirror4 = (tlContent) => `
    <g ${sh}>
      <g>${tlContent}</g>
      <g transform="translate(720,0) scale(-1,1)">${tlContent}</g>
      <g transform="translate(0,1280) scale(1,-1)">${tlContent}</g>
      <g transform="translate(720,1280) scale(-1,-1)">${tlContent}</g>
    </g>`;

  if (cornerLayer === 'acanthus') {
    // 巴洛克卷叶 + 星网丝线 + 棱彩四角星（致敬千年大魔法使）
    const tl = `
      <path d="M18,18 L92,18 C64,34 48,48 34,92 L18,92 Z" fill="url(#${uid}-enamel)" stroke="${mV}" stroke-width="3"/>
      <path d="M24,24 C56,28 70,42 82,78 C54,68 42,56 24,24 Z" fill="${mV}" opacity="0.92"/>
      <path d="M36,36 C68,38 96,52 126,76 M36,36 C38,68 52,96 76,126" fill="none" stroke="${mat.metalLight}" stroke-width="1.8" opacity="0.78"/>
      <!-- 精致蛛网星丝 -->
      <path d="M40,86 Q76,76 86,40 M40,118 Q94,94 118,40" fill="none" stroke="${mat.accent}" stroke-width="1.2" opacity="0.62"/>
      <path d="M38,64 Q108,52 146,42 M64,38 Q52,108 42,146" fill="none" stroke="${mat.metalMid}" stroke-width="1.2" opacity="0.58"/>
      <path d="${star4Path(108, 108, 16, 4.5)}" fill="${gem}" stroke="${mat.metalLight}" stroke-width="1"/>
      <circle cx="146" cy="72" r="2.2" fill="${mat.metalLight}" opacity="0.88"/>
      <circle cx="72" cy="146" r="2.2" fill="${mat.metalLight}" opacity="0.88"/>`;
    return mirror4(tl);
  }

  if (cornerLayer === 'heraldic') {
    // 双悬纹章旗徽 + 棱面角晶（1:1 致敬苍原魔导顶角双旗徽！）
    const tlCorner = `
      <path d="M16,16 L108,16 L84,42 L42,42 L42,84 L16,108 Z" fill="url(#${uid}-enamel)" stroke="${mV}" stroke-width="3"/>
      <path d="${diamondPath(44, 44, 15, 22)}" transform="rotate(-45 44 44)" fill="${gem}" stroke="${mat.metalLight}" stroke-width="1.4"/>
      <path d="M84,42 L134,42 M42,84 L42,134" stroke="${mat.metalLight}" stroke-width="1.8" opacity="0.8"/>`;
    // 顶部左右悬垂纹章旗徽（左：星盘法阵，右：苍月花纹）
    const banners = `
      <g ${sh}>
        <!-- 左悬纹章旗 -->
        <path d="M100,36 H166 V116 L133,144 L100,116 Z" fill="url(#${uid}-enamel)" stroke="${mV}" stroke-width="2.8"/>
        <path d="M107,42 H159 V112 L133,134 L107,112 Z" fill="none" stroke="${mat.metalLight}" stroke-width="1.2" opacity="0.72"/>
        <circle cx="133" cy="84" r="14" fill="none" stroke="${mat.accent}" stroke-width="1.8"/>
        <path d="${star4Path(133, 84, 21, 5.2)}" fill="${mat.metalLight}" opacity="0.92"/>
        <!-- 右悬纹章旗 -->
        <path d="M554,36 H620 V116 L587,144 L554,116 Z" fill="url(#${uid}-enamel)" stroke="${mV}" stroke-width="2.8"/>
        <path d="M561,42 H613 V112 L587,134 L561,112 Z" fill="none" stroke="${mat.metalLight}" stroke-width="1.2" opacity="0.72"/>
        <circle cx="587" cy="84" r="5" fill="${mat.metalLight}"/>
        <g stroke="${mat.accent}" stroke-width="1.8" fill="none">
          <ellipse cx="587" cy="69" rx="4.5" ry="9"/>
          <ellipse cx="587" cy="99" rx="4.5" ry="9"/>
          <ellipse cx="572" cy="84" rx="9" ry="4.5"/>
          <ellipse cx="602" cy="84" rx="9" ry="4.5"/>
          <ellipse cx="576" cy="73" rx="4" ry="8" transform="rotate(-45 576 73)"/>
          <ellipse cx="598" cy="73" rx="4" ry="8" transform="rotate(45 598 73)"/>
          <ellipse cx="576" cy="95" rx="4" ry="8" transform="rotate(45 576 95)"/>
          <ellipse cx="598" cy="95" rx="4" ry="8" transform="rotate(-45 598 95)"/>
        </g>
      </g>`;
    return mirror4(tlCorner) + banners;
  }

  if (cornerLayer === 'rivets') {
    // 冷铁铆钉 + 十字星角饰（致敬断头台阿乌拉）
    const tl = `
      <path d="M14,14 H92 L78,38 L38,38 L38,78 L14,92 Z" fill="url(#${uid}-enamel)" stroke="${mV}" stroke-width="3"/>
      <rect x="20" y="20" width="54" height="54" rx="10" fill="url(#${uid}-enamel)" stroke="${mV}" stroke-width="2.4"/>
      <path d="${star4Path(47, 47, 17, 4.2)}" fill="${gem}" stroke="${mat.metalLight}" stroke-width="0.9"/>
      <circle cx="88" cy="24" r="3.4" fill="${mV}" stroke="${mat.metalDeep}" stroke-width="1"/>
      <circle cx="24" cy="88" r="3.4" fill="${mV}" stroke="${mat.metalDeep}" stroke-width="1"/>`;
    return mirror4(tl);
  }

  if (cornerLayer === 'starweb') {
    const tl = `
      <path d="M36,36 A76,76 0 0,0 112,36 M36,36 A110,110 0 0,0 146,36" fill="none" stroke="${mV}" stroke-width="1.8" opacity="0.72"/>
      <path d="M36,36 L112,112 M36,36 L128,74 M36,36 L74,128" stroke="${mat.accent}" stroke-width="1.1" opacity="0.58"/>
      <circle cx="48" cy="48" r="14" fill="url(#${uid}-enamel)" stroke="${mV}" stroke-width="2.6"/>
      <path d="${star4Path(48, 48, 12, 3.4)}" fill="${gem}"/>
      <path d="${star4Path(96, 96, 11, 3)}" fill="${mat.metalLight}" opacity="0.88"/>`;
    return mirror4(tl);
  }

  if (cornerLayer === 'crescent') {
    const tl = `
      <path d="M26,120 C26,64 64,26 120,26" fill="none" stroke="${mV}" stroke-width="3"/>
      <path d="M38,136 C44,78 78,44 136,38" fill="none" stroke="${mat.metalLight}" stroke-width="1.4" opacity="0.7"/>
      <path d="M54,38 A20,20 0 1,0 74,72 A15,15 0 1,1 54,38 Z" fill="${gem}" stroke="${mat.metalLight}" stroke-width="1"/>
      <circle cx="96" cy="54" r="3" fill="${mat.accent}"/>
      <circle cx="54" cy="96" r="3" fill="${mat.accent}"/>
      <path d="${star4Path(84, 84, 9, 2.6)}" fill="${mat.metalLight}"/>`;
    return mirror4(tl);
  }

  // prism_shards
  const tl = `
    <polygon points="16,16 118,16 86,34 34,34 34,86 16,118" fill="url(#${uid}-enamel)" stroke="${mV}" stroke-width="2.6"/>
    <polygon points="28,28 74,28 48,54 28,74" fill="${gem}" opacity="0.85" stroke="${mat.metalLight}" stroke-width="1.2"/>
    <polygon points="94,46 116,42 104,64" fill="${gem}" opacity="0.75"/>
    <polygon points="46,94 64,104 42,116" fill="${gem}" opacity="0.75"/>
    <path d="M74,74 L126,126" stroke="url(#${uid}-prism)" stroke-width="1.8" opacity="0.75"/>`;
  return mirror4(tl);
}

function buildPlaqueLayerSvg(plaqueLayer, mat, uid) {
  if (!plaqueLayer || plaqueLayer === 'none') return '';
  const mV = `url(#${uid}-mV)`;
  const mH = `url(#${uid}-mH)`;
  const gem = `url(#${uid}-gem)`;
  const sh = `filter="url(#${uid}-sh)"`;

  if (plaqueLayer === 'baroque') {
    // 宫廷卷云铭牌（1:1 致敬千年大魔法使底部雕花铭牌！）
    return `
      <g ${sh}>
        <!-- 底层外雕花轮廓 -->
        <path d="M138,1088 H292 C314,1088 334,1074 360,1060 C386,1074 406,1088 428,1088 H582
                 C596,1088 606,1098 606,1112 V1124 C624,1134 636,1144 648,1158
                 C636,1172 624,1182 606,1192 V1204 C606,1218 596,1228 582,1228 H428
                 C406,1228 386,1242 360,1254 C334,1242 314,1228 292,1228 H138
                 C124,1228 114,1218 114,1204 V1192 C96,1182 84,1172 72,1158
                 C84,1144 96,1134 114,1124 V1112 C114,1098 124,1088 138,1088 Z"
          fill="url(#${uid}-enamel)" stroke="${mH}" stroke-width="4.5"/>
        <!-- 内层精致金丝线脚 -->
        <path d="M148,1099 H296 C322,1099 340,1086 360,1075 C380,1086 398,1099 424,1099 H572
                 Q593,1099 593,1120 V1196 Q593,1217 572,1217 H424
                 C398,1217 380,1228 360,1239 C340,1228 322,1217 296,1217 H148
                 Q127,1217 127,1196 V1120 Q127,1099 148,1099 Z"
          fill="none" stroke="${mV}" stroke-width="2" opacity="0.88"/>
        <!-- 四角卷云装饰涡纹 -->
        <path d="M146,1110 C134,1110 134,1126 146,1126 C154,1126 156,1118 150,1116" fill="none" stroke="${mat.metalLight}" stroke-width="1.8"/>
        <path d="M574,1110 C586,1110 586,1126 574,1126 C566,1126 564,1118 570,1116" fill="none" stroke="${mat.metalLight}" stroke-width="1.8"/>
        <path d="M146,1206 C134,1206 134,1190 146,1190 C154,1190 156,1198 150,1200" fill="none" stroke="${mat.metalLight}" stroke-width="1.8"/>
        <path d="M574,1206 C586,1206 586,1190 574,1190 C566,1190 564,1198 570,1200" fill="none" stroke="${mat.metalLight}" stroke-width="1.8"/>
        <!-- 顶/底/左/右四枚主棱彩宝石 -->
        <path d="${diamondPath(360, 1072, 16, 20)}" fill="${gem}" stroke="${mat.metalLight}" stroke-width="1.6"/>
        <path d="${diamondPath(360, 1244, 18, 22)}" fill="${gem}" stroke="${mat.metalLight}" stroke-width="1.8"/>
        <path d="${diamondPath(100, 1158, 12, 14)}" fill="${gem}" stroke="${mat.metalLight}" stroke-width="1.4"/>
        <path d="${diamondPath(620, 1158, 12, 14)}" fill="${gem}" stroke="${mat.metalLight}" stroke-width="1.4"/>
        <path d="${star4Path(154, 1158, 10, 3)}" fill="${mat.metalLight}" opacity="0.88"/>
        <path d="${star4Path(566, 1158, 10, 3)}" fill="${mat.metalLight}" opacity="0.88"/>
      </g>`;
  }

  if (plaqueLayer === 'banner') {
    // 星辉双层铭牌（1:1 致敬苍原魔导：顶冠五连星 + 宽主体牌 + 底部副标条！）
    return `
      <g ${sh}>
        <!-- 顶部五连星冠拱 -->
        <path d="M262,1094 C282,1072 318,1068 360,1056 C402,1068 438,1072 458,1094 Z"
          fill="url(#${uid}-enamel)" stroke="${mH}" stroke-width="3.2"/>
        <path d="${star4Path(360, 1076, 13, 3.8)}" fill="${gem}" stroke="${mat.metalLight}" stroke-width="0.9"/>
        <path d="${star4Path(324, 1081, 8, 2.5)}" fill="${mat.accent}"/>
        <path d="${star4Path(396, 1081, 8, 2.5)}" fill="${mat.accent}"/>
        <path d="${star4Path(294, 1085, 6, 2)}" fill="${mat.metalLight}" opacity="0.85"/>
        <path d="${star4Path(426, 1085, 6, 2)}" fill="${mat.metalLight}" opacity="0.85"/>
        <!-- 主铭牌主体 -->
        <path d="M152,1094 H568 C584,1094 594,1104 598,1118 L636,1144 L598,1170 C594,1184 584,1194 568,1194 H152
                 C136,1194 126,1184 122,1170 L84,1144 L122,1118 C126,1104 136,1094 152,1094 Z"
          fill="url(#${uid}-enamel)" stroke="${mH}" stroke-width="4.2"/>
        <path d="M160,1104 H560 L618,1144 L560,1184 H160 L102,1144 Z"
          fill="none" stroke="${mV}" stroke-width="1.6" opacity="0.82"/>
        <!-- 下嵌副标题条带 -->
        <path d="M188,1190 H532 L552,1212 L532,1234 H188 L168,1212 Z"
          fill="url(#${uid}-enamel)" stroke="${mH}" stroke-width="3.2"/>
        <path d="${star4Path(132, 1144, 10, 3)}" fill="${gem}"/>
        <path d="${star4Path(588, 1144, 10, 3)}" fill="${gem}"/>
        <path d="${star4Path(360, 1250, 9, 2.8)}" fill="${mat.metalLight}" opacity="0.9"/>
      </g>`;
  }

  if (plaqueLayer === 'rivet_plate') {
    // 精钢铆钉铭牌（1:1 致敬断头台阿乌拉：利落倒角钢牌 + 双圆铆钉 + 上下三叶花饰）
    return `
      <g ${sh}>
        <!-- 上下对称三叶花冠 -->
        <path d="M312,1106 Q360,1076 408,1106 Z" fill="url(#${uid}-enamel)" stroke="${mH}" stroke-width="2.8"/>
        <path d="M312,1218 Q360,1248 408,1218 Z" fill="url(#${uid}-enamel)" stroke="${mH}" stroke-width="2.8"/>
        <path d="${diamondPath(360, 1094, 7, 10)}" fill="${gem}"/>
        <path d="${diamondPath(360, 1230, 7, 10)}" fill="${gem}"/>
        <!-- 钢牌本体 -->
        <path d="M158,1106 H562 L584,1124 V1142 L606,1162 L584,1182 V1200 L562,1218 H158
                 L136,1200 V1182 L114,1162 L136,1142 V1124 Z"
          fill="url(#${uid}-enamel)" stroke="${mH}" stroke-width="4.4"/>
        <path d="M166,1116 H554 L573,1131 V1193 L554,1208 H166 L147,1193 V1131 Z"
          fill="none" stroke="${mV}" stroke-width="1.8" opacity="0.86"/>
        <!-- 左右圆铆钉 -->
        <circle cx="170" cy="1162" r="7.5" fill="${mV}" stroke="${mat.metalDeep}" stroke-width="1.8"/>
        <circle cx="168" cy="1160" r="2.2" fill="${mat.metalLight}"/>
        <circle cx="550" cy="1162" r="7.5" fill="${mV}" stroke="${mat.metalDeep}" stroke-width="1.8"/>
        <circle cx="548" cy="1160" r="2.2" fill="${mat.metalLight}"/>
      </g>`;
  }

  if (plaqueLayer === 'ribbon') {
    // 丝带卷轴铭牌
    return `
      <g ${sh}>
        <path d="M74,1124 L152,1114 V1210 L74,1200 L98,1162 Z" fill="url(#${uid}-enamel)" stroke="${mV}" stroke-width="3"/>
        <path d="M646,1124 L568,1114 V1210 L646,1200 L622,1162 Z" fill="url(#${uid}-enamel)" stroke="${mV}" stroke-width="3"/>
        <rect x="138" y="1096" width="444" height="126" rx="18" fill="url(#${uid}-enamel)" stroke="${mH}" stroke-width="4"/>
        <rect x="148" y="1106" width="424" height="106" rx="12" fill="none" stroke="${mV}" stroke-width="1.6" opacity="0.85"/>
        <path d="${diamondPath(360, 1096, 14, 14)}" fill="${gem}" stroke="${mat.metalLight}" stroke-width="1.4"/>
        <path d="${diamondPath(360, 1222, 12, 12)}" fill="${gem}" stroke="${mat.metalLight}" stroke-width="1.4"/>
      </g>`;
  }

  if (plaqueLayer === 'crest_plaque') {
    // 神龛八角铭牌（东方漆器金边切角）
    return `
      <g ${sh}>
        <path d="M162,1096 H558 L594,1132 V1188 L558,1224 H162 L126,1188 V1132 Z"
          fill="url(#${uid}-enamel)" stroke="${mH}" stroke-width="4.2"/>
        <path d="M170,1106 H550 L582,1138 V1182 L550,1214 H170 L138,1182 V1138 Z"
          fill="none" stroke="${mat.accent}" stroke-width="1.6" opacity="0.82"/>
        <line x1="158" y1="1126" x2="158" y2="1194" stroke="${mV}" stroke-width="2.6"/>
        <line x1="562" y1="1126" x2="562" y2="1194" stroke="${mV}" stroke-width="2.6"/>
        <path d="${diamondPath(360, 1096, 18, 9)}" fill="${gem}" stroke="${mat.metalLight}" stroke-width="1.2"/>
        <path d="${diamondPath(360, 1224, 18, 9)}" fill="${gem}" stroke="${mat.metalLight}" stroke-width="1.2"/>
      </g>`;
  }

  // aurora_halo: 极光悬浮晶羽铭牌（半透明轻量，适合 LIVE 动卡）
  return `
    <g ${sh}>
      <path d="M156,1104 H564 L608,1160 L564,1216 H156 L112,1160 Z"
        fill="url(#${uid}-enamel)" fill-opacity="0.78" stroke="url(#${uid}-prism)" stroke-width="3.6"/>
      <path d="M168,1114 H552 L592,1160 L552,1206 H168 L128,1160 Z"
        fill="none" stroke="${mat.metalLight}" stroke-width="1.3" opacity="0.72"/>
      <path d="M90,1160 H134 M586,1160 H630" stroke="${mat.accent}" stroke-width="2.2"/>
      <path d="${star4Path(112, 1160, 11, 3)}" fill="${gem}" filter="url(#${uid}-glow)"/>
      <path d="${star4Path(608, 1160, 11, 3)}" fill="${gem}" filter="url(#${uid}-glow)"/>
      <path d="${star4Path(360, 1104, 12, 3.2)}" fill="${gem}" filter="url(#${uid}-glow)"/>
    </g>`;
}

function buildAccentLayerSvg(accentLayer, mat, uid) {
  if (!accentLayer || accentLayer === 'none') return '';
  const glow = `filter="url(#${uid}-glow)"`;

  if (accentLayer === 'prism_edge') {
    // 标杆三卡同款：沿金属框外缘流淌的全息彩虹折射光带
    return `
      <g opacity="0.9">
        <rect x="10" y="10" width="700" height="1260" rx="22" fill="none" stroke="url(#${uid}-prism)" stroke-width="6.5"/>
        <rect x="10" y="10" width="700" height="1260" rx="22" fill="none" stroke="url(#${uid}-prismR)" stroke-width="3.2" opacity="0.8"/>
        <path d="${star4Path(490, 22, 16, 2.5)}" fill="#ffffff" ${glow}/>
        <path d="${star4Path(22, 340, 13, 2.2)}" fill="#fff8d6" ${glow}/>
        <path d="${star4Path(698, 920, 14, 2.4)}" fill="#d8fff8" ${glow}/>
        <path d="${star4Path(210, 1256, 12, 2.2)}" fill="#ffffff" ${glow}/>
      </g>`;
  }

  if (accentLayer === 'stardust') {
    const pts = [
      [168, 24, 10], [560, 26, 8], [22, 240, 9], [698, 290, 11],
      [24, 860, 10], [696, 810, 8], [130, 1250, 9], [590, 1248, 10],
      [82, 178, 6], [638, 194, 7], [88, 1020, 6], [634, 1012, 7],
    ];
    return `
      <g ${glow}>
        ${pts
          .map(
            ([x, y, r], i) =>
              `<path d="${star4Path(x, y, r, r * 0.25)}" fill="${i % 2 === 0 ? '#ffffff' : mat.accent}" opacity="${i % 3 === 0 ? 0.95 : 0.72}"/>`
          )
          .join('')}
      </g>`;
  }

  if (accentLayer === 'rune_glow') {
    // 侧轨微光古符文与星象刻度
    const glyphs = [180, 245, 310, 375, 440, 505, 760, 825, 890, 955, 1020];
    return `
      <g stroke="${mat.accent}" stroke-width="1.4" fill="none" opacity="0.78" ${glow}>
        ${glyphs
          .map(
            (y, i) => `
          <path d="M24,${y - 8} L29,${y} L24,${y + 8} L19,${y} Z"/>
          <path d="M696,${y - 8} L701,${y} L696,${y + 8} L691,${y} Z"/>
          ${i % 2 === 0 ? `<line x1="20" y1="${y + 20}" x2="28" y2="${y + 20}"/><line x1="692" y1="${y + 20}" x2="700" y2="${y + 20}"/>` : ''}`
          )
          .join('')}
      </g>`;
  }

  // petals_sparks
  return `
    <g ${glow}>
      <path d="M40,210 Q96,154 152,118" fill="none" stroke="url(#${uid}-prism)" stroke-width="2.2" opacity="0.82"/>
      <path d="M680,1040 Q624,1096 568,1132" fill="none" stroke="url(#${uid}-prismR)" stroke-width="2.2" opacity="0.82"/>
      <path d="${star4Path(626, 134, 15, 3.2)}" fill="#ffffff"/>
      <path d="${star4Path(96, 1068, 14, 3)}" fill="${mat.accent}"/>
      <circle cx="648" cy="180" r="3.5" fill="${mat.gemB}" opacity="0.85"/>
      <circle cx="76" cy="240" r="3" fill="${mat.gemC}" opacity="0.8"/>
      <circle cx="644" cy="960" r="3.2" fill="${mat.gemB}" opacity="0.85"/>
      <circle cx="84" cy="988" r="2.6" fill="#ffffff" opacity="0.85"/>
    </g>`;
}

/**
 * 构建完整透明镂空精雕边框 SVG 字符串（720×1280）
 * @param {object} spec - resolveCardFrameSpec() 返回值或手工参数
 * @param {object} opts - { includeVectorText?: boolean, uid?: string }
 */
export function buildCardFrameSvgString(spec, { includeVectorText = false, uid = 'pf' } = {}) {
  if (!spec || !spec.enabled) return '';
  const mat = spec.material || FRAME_MATERIALS[spec.materialKey] || FRAME_MATERIALS.silver;
  const textMat = spec.textMat || mat;

  let vectorTextSvg = '';
  if (includeVectorText && spec.plaqueLayer && spec.plaqueLayer !== 'none' && spec.plaqueTitle) {
    const layout = getPlaqueTextLayout(spec.plaqueLayer, Boolean(spec.plaqueSubtitle));
    const titleStr = escXml(spec.plaqueTitle);
    const subStr = escXml(spec.plaqueSubtitle || '');
    const tStops = textMat.textPreset.stops
      .map(([o, c]) => `<stop offset="${Math.round(o * 100)}%" stop-color="${c}"/>`)
      .join('');
    const titleSize = Math.round(layout.titleSize * (spec.plaqueScale || 1) * (spec.plaqueTitle.length > 12 ? 0.78 : spec.plaqueTitle.length > 8 ? 0.88 : 1));
    const subSize = Math.round(layout.subSize * (spec.plaqueScale || 1) * ((spec.plaqueSubtitle || '').length > 20 ? 0.82 : 1));
    vectorTextSvg = `
      <defs>
        <linearGradient id="${uid}-txtG" x1="0%" y1="0%" x2="0%" y2="100%">${tStops}</linearGradient>
      </defs>
      <g filter="url(#${uid}-sh)">
        <text x="360" y="${layout.titleY}" text-anchor="middle" dominant-baseline="central"
          font-family="Cinzel, 'Noto Serif SC', Georgia, serif" font-weight="700" font-size="${titleSize}" letter-spacing="2.4"
          fill="url(#${uid}-txtG)" stroke="${textMat.textPreset.stroke}" stroke-width="2.6" paint-order="stroke fill">${titleStr}</text>
        ${
          subStr
            ? `<text x="360" y="${layout.subY}" text-anchor="middle" dominant-baseline="central"
          font-family="Cinzel, 'PingFang SC', 'Noto Serif SC', sans-serif" font-weight="600" font-size="${subSize}" letter-spacing="2.2"
          fill="${textMat.subColor}" stroke="rgba(6,8,16,0.86)" stroke-width="1.8" paint-order="stroke fill">${subStr}</text>`
            : ''
        }
      </g>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${FRAME_W} ${FRAME_H}" width="${FRAME_W}" height="${FRAME_H}">
  ${buildSvgDefs(mat, uid)}
  ${buildFrameLayerSvg(spec.frameLayer, mat, uid)}
  ${buildCornerLayerSvg(spec.cornerLayer, mat, uid)}
  ${buildPlaqueLayerSvg(spec.plaqueLayer, mat, uid)}
  ${buildAccentLayerSvg(spec.accentLayer, mat, uid)}
  ${vectorTextSvg}
</svg>`;
}

export function getPlaqueTextLayout(plaqueLayer, hasSubtitle) {
  if (plaqueLayer === 'banner') {
    return {
      titleY: hasSubtitle ? 1144 : 1146,
      subY: 1212,
      titleSize: 44,
      subSize: 19,
      maxTitleW: 392,
      maxSubW: 318,
      showFlankRule: false,
    };
  }
  if (plaqueLayer === 'rivet_plate') {
    return {
      titleY: hasSubtitle ? 1148 : 1162,
      subY: 1188,
      titleSize: hasSubtitle ? 40 : 48,
      subSize: 18,
      maxTitleW: 336,
      maxSubW: 310,
      showFlankRule: hasSubtitle,
    };
  }
  if (plaqueLayer === 'aurora_halo') {
    return {
      titleY: hasSubtitle ? 1148 : 1160,
      subY: 1186,
      titleSize: 42,
      subSize: 19,
      maxTitleW: 368,
      maxSubW: 330,
      showFlankRule: hasSubtitle,
    };
  }
  // baroque / ribbon / crest_plaque
  return {
    titleY: hasSubtitle ? 1142 : 1158,
    subY: 1188,
    titleSize: hasSubtitle ? 46 : 50,
    subSize: 20,
    maxTitleW: 390,
    maxSubW: 344,
    showFlankRule: hasSubtitle,
  };
}

/* ---------------- 6. Canvas 2D 高清合成器（供 PixiJS 3D 烘焙与鉴卡海报共用） ---------------- */
const _svgImgCache = new Map();

function loadSvgImage(svgString) {
  if (_svgImgCache.has(svgString)) return _svgImgCache.get(svgString);
  const p = new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgString)}`;
    img.onload = () => resolve(img);
    img.onerror = (err) => {
      _svgImgCache.delete(svgString);
      reject(err);
    };
    img.src = url;
  });
  if (_svgImgCache.size > 48) {
    const firstKey = _svgImgCache.keys().next().value;
    _svgImgCache.delete(firstKey);
  }
  _svgImgCache.set(svgString, p);
  return p;
}

function loadExternalOverlayImage(url) {
  if (!url) return Promise.resolve(null);
  const cacheKey = `ext::${url}`;
  if (_svgImgCache.has(cacheKey)) return _svgImgCache.get(cacheKey);
  const p = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    const timer = setTimeout(() => resolve(null), 6000);
    img.onload = () => {
      clearTimeout(timer);
      resolve(img.naturalWidth > 0 ? img : null);
    };
    img.onerror = () => {
      clearTimeout(timer);
      _svgImgCache.delete(cacheKey);
      resolve(null);
    };
    img.src = url;
  });
  _svgImgCache.set(cacheKey, p);
  return p;
}

function containsCjk(str) {
  return /[\u3040-\u30ff\u3400-\u9fff]/.test(str || '');
}

/**
 * 在目标 Canvas 区域内绘制程序化雕刻金属立体铭牌文字（支持中文/英文双行或单行 + 星标装饰线）
 */
export function drawPlaqueTypographyToCanvas(ctx, x, y, w, h, spec) {
  if (!spec?.enabled || !spec.hasPlaqueText || !spec.plaqueTitle) return;
  const sx = w / FRAME_W;
  const sy = h / FRAME_H;
  const textMat = spec.textMat || spec.material || FRAME_MATERIALS.gold;
  const hasSub = Boolean(spec.plaqueSubtitle);
  const layout = getPlaqueTextLayout(spec.plaqueLayer, hasSub);
  const scale = spec.plaqueScale || 1;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sx, sy);

  const titleText = spec.plaqueTitle;
  const isCjkTitle = containsCjk(titleText);
  const titleFontFamily = isCjkTitle ? `"Noto Serif SC", "Songti SC", "PingFang SC", ${FONT_ART}` : FONT_ORNATE;
  let titleSize = Math.round(layout.titleSize * scale);
  const titleTrack = isCjkTitle ? 3.2 : 2.6;
  ctx.font = `700 ${titleSize}px ${titleFontFamily}`;
  while (titleSize > 26 && measureTrackedText(ctx, titleText, titleTrack) > layout.maxTitleW) {
    titleSize -= 2;
    ctx.font = `700 ${titleSize}px ${titleFontFamily}`;
  }

  drawMetallicArtText(ctx, titleText, FRAME_W * 0.5, layout.titleY, {
    font: `700 ${titleSize}px ${titleFontFamily}`,
    preset: textMat.textPreset,
    align: 'center',
    baseline: 'middle',
    tracking: titleTrack,
    maxWidth: layout.maxTitleW,
    strokeWidth: 3.4,
    glowBlur: 11,
    shadowOffsetY: 3.2,
    lineHeight: titleSize,
    specular: true,
  });

  if (hasSub) {
    const subText = spec.plaqueSubtitle;
    const isCjkSub = containsCjk(subText);
    const subFontFamily = isCjkSub ? `"PingFang SC", "Noto Sans SC", ${FONT_UI}` : FONT_ART;
    let subSize = Math.round(layout.subSize * scale);
    const subTrack = isCjkSub ? 2.2 : 2.4;
    ctx.font = `700 ${subSize}px ${subFontFamily}`;
    while (subSize > 13 && measureTrackedText(ctx, subText, subTrack) > layout.maxSubW) {
      subSize -= 1;
      ctx.font = `700 ${subSize}px ${subFontFamily}`;
    }

    const subW = measureTrackedText(ctx, subText, subTrack);
    const clampedSubW = Math.min(subW, layout.maxSubW);

    // 致敬【千年大魔法使】的 — ✦ SUBTITLE ✦ — 两侧对称金属微线与菱星
    if (layout.showFlankRule && clampedSubW < layout.maxSubW - 32) {
      const halfGap = clampedSubW * 0.5 + 16;
      const wingLen = Math.min(54, Math.max(18, (layout.maxSubW - clampedSubW) * 0.38));
      const ruleCol = textMat.accent || textMat.subColor;
      ctx.save();
      ctx.strokeStyle = ruleCol;
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(FRAME_W * 0.5 - halfGap - wingLen, layout.subY);
      ctx.lineTo(FRAME_W * 0.5 - halfGap, layout.subY);
      ctx.moveTo(FRAME_W * 0.5 + halfGap, layout.subY);
      ctx.lineTo(FRAME_W * 0.5 + halfGap + wingLen, layout.subY);
      ctx.stroke();
      ctx.fillStyle = ruleCol;
      for (const sxPos of [FRAME_W * 0.5 - halfGap + 5, FRAME_W * 0.5 + halfGap - 5]) {
        ctx.beginPath();
        ctx.moveTo(sxPos, layout.subY - 4.5);
        ctx.lineTo(sxPos + 3.6, layout.subY);
        ctx.lineTo(sxPos, layout.subY + 4.5);
        ctx.lineTo(sxPos - 3.6, layout.subY);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    } else if (spec.plaqueLayer === 'baroque') {
      drawOrnamentalRule(ctx, 210, 510, layout.subY - 19, 'rgba(255, 232, 168, 0.35)', 3);
    }

    drawMetallicArtText(ctx, subText, FRAME_W * 0.5, layout.subY, {
      font: `700 ${subSize}px ${subFontFamily}`,
      preset: {
        stops: [
          [0.0, '#ffffff'],
          [0.45, textMat.subColor],
          [1.0, textMat.metalMid],
        ],
        stroke: 'rgba(6, 8, 16, 0.9)',
        glow: textMat.glow,
        shadow: 'rgba(4, 6, 12, 0.9)',
        spec: 'rgba(255, 255, 255, 0.55)',
      },
      align: 'center',
      baseline: 'middle',
      tracking: subTrack,
      maxWidth: layout.maxSubW,
      strokeWidth: 2.2,
      glowBlur: 6,
      shadowOffsetY: 2,
      lineHeight: subSize,
      specular: false,
    });
  }

  ctx.restore();
}

/**
 * 异步将透明镂空精雕边框 + 自定义叠加图层 + 程序化金属立体铭牌文字绘制至指定 Canvas 矩形
 */
export async function drawCardFrameOverlayToCanvas(ctx, x, y, w, h, def) {
  const spec = resolveCardFrameSpec(def);
  if (!spec.enabled) return false;

  const hasBuiltInLayers =
    spec.frameLayer !== 'none' ||
    spec.cornerLayer !== 'none' ||
    spec.plaqueLayer !== 'none' ||
    spec.accentLayer !== 'none';

  if (hasBuiltInLayers) {
    try {
      const svgStr = buildCardFrameSvgString(spec, {
        includeVectorText: false,
        uid: `cf-${spec.materialKey}-${spec.frameLayer}`,
      });
      const svgImg = await loadSvgImage(svgStr);
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(svgImg, x, y, w, h);
      ctx.restore();
    } catch {}
  }

  if (spec.customOverlayUrl) {
    const extImg = await loadExternalOverlayImage(spec.customOverlayUrl);
    if (extImg) {
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(extImg, x, y, w, h);
      ctx.restore();
    }
  }

  if (spec.hasPlaqueText) {
    drawPlaqueTypographyToCanvas(ctx, x, y, w, h, spec);
  }
  return true;
}

/** 生成用于图鉴/缩略图 <img> 轻量叠加的 SVG Data URI（已带缓存） */
const _domOverlayUriCache = new Map();
export function getCardFrameDomOverlayUri(def, { includeText = true } = {}) {
  const spec = resolveCardFrameSpec(def);
  if (!spec.enabled) return '';
  if (spec.customOverlayUrl && spec.frameLayer === 'none' && spec.plaqueLayer === 'none') {
    return spec.customOverlayUrl;
  }
  const cacheKey = `${spec.materialKey}|${spec.frameLayer}|${spec.cornerLayer}|${spec.plaqueLayer}|${spec.accentLayer}|${includeText ? spec.plaqueTitle : ''}|${includeText ? spec.plaqueSubtitle : ''}|${spec.plaqueScale}`;
  if (_domOverlayUriCache.has(cacheKey)) return _domOverlayUriCache.get(cacheKey);
  const svg = buildCardFrameSvgString(spec, {
    includeVectorText: includeText && spec.hasPlaqueText,
    uid: `dom-${spec.materialKey}`,
  });
  const uri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  if (_domOverlayUriCache.size > 160) {
    const first = _domOverlayUriCache.keys().next().value;
    _domOverlayUriCache.delete(first);
  }
  _domOverlayUriCache.set(cacheKey, uri);
  return uri;
}
