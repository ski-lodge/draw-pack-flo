/**
 * 多 IP / 多卡包扩展注册表（数据驱动）
 * -----------------------------------------------------------------------------
 * 当前收录三大正式 IP 典藏系列（全实图高清 WebP + 高清 MP4/GIF LIVE 动卡）：
 *   1. 葬送的芙莉莲（FRIEREN · S01，40 张含 7 张全幅 Secret 与 2 张 LIVE 动卡）
 *   2. 咒术回战（JUJUTSU · J01，19 张含 3 张全幅 Secret 与 1 张 MP4 视频 LIVE 动卡）
 *   3. 鬼灭之刃（KIMETSU · K01，34 张含 5 张全幅 Secret 与 1 张 MP4 视频 LIVE 动卡）
 */

import {
  DARK_PLAQUE,
  FRIEREN_S01_CARDS,
  GOLD_PLAQUE,
  LIGHT_PLAQUE,
  LIVE_PLAQUE,
  makeCard,
  PACK_BRAND,
  PACK_THEMES,
  PRISM_PLAQUE,
  SECRET_PLAQUE,
} from './cards-config.js';
import { setRemoteFrameLayers } from './render/card-frame-composer.js';
import { invalidateCardTextures } from './textures.js';

const THEME_BY_NAME = Object.fromEntries(PACK_THEMES.map((t) => [t.name, t]));

/* =========================================================================
 * IP 2：咒术回战 · JUJUTSU KAISEN（J01 · 领域展开典藏包，19 张含 1 张 MP4 视频 LIVE）
 * ========================================================================= */
const JJK_S01_CARDS = [
  // ---------- COMMON (4) ----------
  makeCard({
    serial: '001/019',
    id: 'jjk-higuruma-dossier',
    name: 'Monochrome Brief',
    tag: 'TRIAL',
    trait: '素描卷宗 · Trial Dossier',
    rarity: 'common',
    assetSubdir: 'jjk',
    cropY: 0.35,
    frameColors: ['#e4e6eb', '#bec3ce', '#838996'],
    plaqueColors: LIGHT_PLAQUE,
    edgeColor: '#6f7582',
    textColor: '#191c24',
  }),
  makeCard({
    serial: '002/019',
    id: 'jjk-higuruma-panels',
    name: 'Deadlocked Panels',
    tag: 'COURT',
    trait: '黑白庭审 · Inked Trial',
    rarity: 'common',
    assetSubdir: 'jjk',
    cropY: 0.35,
    frameColors: ['#dfe2e8', '#b5bac6', '#7b818f'],
    plaqueColors: LIGHT_PLAQUE,
    edgeColor: '#686e7a',
    textColor: '#171a22',
  }),
  makeCard({
    serial: '003/019',
    id: 'jjk-storm-watchers',
    name: 'Storm Watchers',
    tag: 'THUNDER',
    trait: '紫电并肩 · Thunder Vigil',
    rarity: 'common',
    assetSubdir: 'jjk',
    cropY: 0.45,
    frameColors: ['#ded8f0', '#b5a8d6', '#7c6da3'],
    plaqueColors: ['rgba(246, 243, 254, 0.94)', 'rgba(230, 224, 246, 0.96)'],
    edgeColor: '#695b8c',
    textColor: '#1d162e',
  }),
  makeCard({
    serial: '004/019',
    id: 'jjk-nanami-cleaver',
    name: 'Blunt Cleaver',
    tag: 'RATIO',
    trait: '沉稳十划 · Quiet Blade',
    rarity: 'common',
    assetSubdir: 'jjk',
    cropY: 0.32,
    frameColors: ['#e8e3d2', '#c7be9e', '#8e8463'],
    plaqueColors: LIGHT_PLAQUE,
    edgeColor: '#7a7154',
    textColor: '#221f14',
  }),

  // ---------- RARE (4) ----------
  makeCard({
    serial: '005/019',
    id: 'jjk-gojo-rose',
    name: 'Blindfolded Rose',
    tag: 'LIMITLESS',
    trait: '晦夜玫瑰 · Silent Rose',
    rarity: 'rare',
    assetSubdir: 'jjk',
    cropY: 0.34,
    frameColors: ['#26325e', '#131a36', '#090c1c'],
    plaqueColors: DARK_PLAQUE,
    edgeColor: '#1a2448',
    textColor: '#edf2ff',
  }),
  makeCard({
    serial: '006/019',
    id: 'jjk-higuruma-wanted',
    name: 'Wanted Counsel',
    tag: 'WANTED',
    trait: '残血通缉 · Fallen Lawyer',
    rarity: 'rare',
    assetSubdir: 'jjk',
    cropY: 0.34,
    frameColors: ['#57282b', '#2d1316', '#16090b'],
    plaqueColors: ['rgba(38, 16, 19, 0.93)', 'rgba(20, 8, 10, 0.96)'],
    edgeColor: '#3b191c',
    textColor: '#fff0f2',
  }),
  makeCard({
    serial: '007/019',
    id: 'jjk-higuruma-guilt',
    name: 'Weight of Guilt',
    tag: 'JUDGMENT',
    trait: '墨龙噬心 · Heavy Burden',
    rarity: 'rare',
    assetSubdir: 'jjk',
    cropY: 0.62,
    frameColors: ['#3d2130', '#1f0f19', '#0e070c'],
    plaqueColors: ['rgba(30, 14, 24, 0.93)', 'rgba(15, 7, 13, 0.96)'],
    edgeColor: '#291420',
    textColor: '#fceef5',
  }),
  makeCard({
    serial: '008/019',
    id: 'jjk-nanami-overtime',
    name: 'Overtime Precision',
    tag: 'GRADE-1',
    trait: '七三时刻 · Clocked In',
    rarity: 'rare',
    assetSubdir: 'jjk',
    cropY: 0.32,
    frameColors: ['#233e54', '#112130', '#08111a'],
    plaqueColors: ['rgba(14, 28, 42, 0.93)', 'rgba(8, 16, 25, 0.96)'],
    edgeColor: '#193044',
    textColor: '#ebf6ff',
  }),

  // ---------- HOLO RARE (4) ----------
  makeCard({
    serial: '009/019',
    id: 'jjk-gojo-ink',
    name: 'Limitless Ink',
    tag: 'SIX-EYES',
    trait: '墨染无下限 · Inked Limitless',
    rarity: 'holo',
    assetSubdir: 'jjk',
    cropY: 0.34,
    frameColors: ['#1a4b68', '#0c2638', '#05121c'],
    plaqueColors: ['rgba(10, 30, 46, 0.93)', 'rgba(5, 16, 26, 0.96)'],
    edgeColor: '#133a52',
    textColor: '#e8faff',
  }),
  makeCard({
    serial: '010/019',
    id: 'jjk-higuruma-verdict',
    name: 'Golden Verdict',
    tag: 'GAVEL',
    trait: '金芒裁决 · Radiant Gavel',
    rarity: 'holo',
    assetSubdir: 'jjk',
    cropY: 0.48,
    frameColors: ['#69541c', '#362a0c', '#1a1405'],
    plaqueColors: ['rgba(42, 33, 12, 0.93)', 'rgba(22, 17, 6, 0.96)'],
    edgeColor: '#4c3c13',
    textColor: '#fff8e2',
  }),
  makeCard({
    serial: '011/019',
    id: 'jjk-judgeman-decree',
    name: "Judgeman's Decree",
    tag: 'DOMAIN',
    trait: '审判降临 · Courtroom Shadow',
    rarity: 'holo',
    assetSubdir: 'jjk',
    cropY: 0.46,
    frameColors: ['#6b4218', '#38200a', '#1a0e04'],
    plaqueColors: ['rgba(44, 26, 10, 0.93)', 'rgba(22, 12, 5, 0.96)'],
    edgeColor: '#4f3011',
    textColor: '#fff4e0',
  }),
  makeCard({
    serial: '012/019',
    id: 'jjk-nanami-ratio',
    name: 'Dissolving Ratio',
    tag: 'CURSE',
    trait: '墨散残躯 · Fading Ratio',
    rarity: 'holo',
    assetSubdir: 'jjk',
    cropY: 0.34,
    frameColors: ['#2c4252', '#15222c', '#091017'],
    plaqueColors: DARK_PLAQUE,
    edgeColor: '#1f3240',
    textColor: '#edf6ff',
  }),

  // ---------- ULTRA RARE (3) ----------
  makeCard({
    serial: '013/019',
    id: 'jjk-choso-blood',
    name: 'Blood Convergence',
    tag: 'BLOOD',
    trait: '赤血凝拳 · Piercing Aura',
    rarity: 'ultra',
    assetSubdir: 'jjk',
    cropY: 0.34,
    frameColors: ['#f4f0ff', '#d6c2ff', '#a8b8ff'],
    plaqueColors: PRISM_PLAQUE,
    edgeColor: '#8c7ec2',
    textColor: '#1b1433',
  }),
  makeCard({
    serial: '014/019',
    id: 'jjk-higuruma-sentence',
    name: 'Edge of Sentencing',
    tag: 'EXECUTION',
    trait: '破暗金锋 · Blind Justice',
    rarity: 'ultra',
    assetSubdir: 'jjk',
    cropY: 0.46,
    frameColors: ['#fff0b8', '#e0a92d', '#b87d14'],
    plaqueColors: GOLD_PLAQUE,
    edgeColor: '#8f6210',
    textColor: '#2e1d00',
  }),
  makeCard({
    serial: '015/019',
    id: 'jjk-toji-restriction',
    name: 'Heavenly Restriction',
    tag: 'ZENIN',
    trait: '白昼凶刃 · Sorcerer Killer',
    rarity: 'ultra',
    assetSubdir: 'jjk',
    cropY: 0.44,
    frameColors: ['#f6f8ff', '#cfd8ec', '#b6c2dc'],
    plaqueColors: PRISM_PLAQUE,
    edgeColor: '#7c8ba8',
    textColor: '#141a2b',
  }),

  // ---------- SECRET RARE (3 全幅精装) ----------
  makeCard({
    serial: '016/019',
    id: 'jjk-secret-gojo-six-eyes',
    name: 'Satoru Gojo · Six Eyes',
    tag: 'SECRET',
    trait: '紫夜苍瞳 · Limitless Gaze',
    rarity: 'secret',
    assetSubdir: 'jjk',
    fullArt: true,
    cropY: 0.30,
    frameColors: ['#1a1338', '#33226b', '#0b081c'],
    plaqueColors: SECRET_PLAQUE,
    edgeColor: '#88e8ff',
    textColor: '#eefcff',
  }),
  makeCard({
    serial: '017/019',
    id: 'jjk-secret-gojo-nebula',
    name: 'Hollow Nebula',
    tag: 'HOLLOW',
    trait: '星尘虚式 · Cosmic Void',
    rarity: 'secret',
    assetSubdir: 'jjk',
    fullArt: true,
    cropY: 0.30,
    frameColors: ['#1e2246', '#462c63', '#0e1024'],
    plaqueColors: SECRET_PLAQUE,
    edgeColor: '#ffb578',
    textColor: '#fff4ea',
  }),
  makeCard({
    serial: '018/019',
    id: 'jjk-secret-toji-abyss',
    name: 'Toji · Abyssal Descent',
    tag: 'KILLER',
    trait: '沧澜坠影 · Sunken Zenin',
    rarity: 'secret',
    assetSubdir: 'jjk',
    fullArt: true,
    cropY: 0.35,
    frameColors: ['#222738', '#3d4866', '#10131e'],
    plaqueColors: SECRET_PLAQUE,
    edgeColor: '#c4d4ff',
    textColor: '#f2f6ff',
  }),

  // ---------- TIER-6 LIVE RARE (1 — 高清 MP4 视频实况神迹卡) ----------
  makeCard({
    serial: '019/019',
    id: 'jjk-live-yuji-divergent',
    name: 'Yuji · Divergent Surge',
    tag: 'LIVE VIDEO',
    trait: '跃动苍拳 · Divergent Live',
    rarity: 'live',
    assetSubdir: 'jjk',
    fullArt: true,
    cropY: 0.35,
    image: 'assets/cards/jjk/live/019_jjk-live-yuji-divergent.webp',
    thumb: 'assets/thumbs/jjk/live/019_jjk-live-yuji-divergent.webp',
    liveMedia: { type: 'video', url: 'assets/cards/jjk/live/019_jjk-live-yuji-divergent.mp4' },
    frameColors: ['#101f3d', '#1c3f73', '#080e1f'],
    plaqueColors: LIVE_PLAQUE,
    edgeColor: '#00f5d4',
    textColor: '#e8fffb',
  }),
];

/* =========================================================================
 * IP 3：鬼灭之刃 · KIMETSU NO YAIBA（K01 · 呼吸剑影典藏包，34 张含 1 张 MP4 视频 LIVE）
 * ========================================================================= */
const KNY_S01_CARDS = [
  // ---------- COMMON (6) ----------
  makeCard({
    serial: '001/034',
    id: 'kny-nezuko-inosuke',
    name: 'Meadow Buddies',
    tag: 'CHIBI',
    trait: '萌趣同行 · Playful Duo',
    rarity: 'common',
    assetSubdir: 'kny',
    cropY: 0.35,
    frameColors: ['#f2e4e4', '#d8baba', '#a38080'],
    plaqueColors: LIGHT_PLAQUE,
    edgeColor: '#8c6b6b',
    textColor: '#261414',
  }),
  makeCard({
    serial: '002/034',
    id: 'kny-nezuko-doorway',
    name: 'Doorway Peek',
    tag: 'NEZUKO',
    trait: '门隙萌影 · Tiny Demon',
    rarity: 'common',
    assetSubdir: 'kny',
    cropY: 0.35,
    frameColors: ['#ead9cb', '#c9ab94', '#8f7059'],
    plaqueColors: LIGHT_PLAQUE,
    edgeColor: '#7a5f4b',
    textColor: '#24160e',
  }),
  makeCard({
    serial: '003/034',
    id: 'kny-inosuke-tempura',
    name: 'Tempura Bliss',
    tag: 'FEAST',
    trait: '天妇罗宴 · Crispy Joy',
    rarity: 'common',
    assetSubdir: 'kny',
    cropY: 0.48,
    frameColors: ['#f0e1d4', '#d4b8a0', '#9c7c63'],
    plaqueColors: LIGHT_PLAQUE,
    edgeColor: '#876b54',
    textColor: '#261910',
  }),
  makeCard({
    serial: '004/034',
    id: 'kny-inosuke-manga',
    name: 'Manga Rush',
    tag: 'BEAST',
    trait: '漫格突击 · Panel Charge',
    rarity: 'common',
    assetSubdir: 'kny',
    cropY: 0.35,
    frameColors: ['#e3e5ec', '#bcc2d0', '#828aa0'],
    plaqueColors: LIGHT_PLAQUE,
    edgeColor: '#6f778c',
    textColor: '#161b26',
  }),
  makeCard({
    serial: '005/034',
    id: 'kny-rengoku-lineart',
    name: 'Maple Lineart',
    tag: 'FLAME',
    trait: '白描炎刃 · Lineart Flame',
    rarity: 'common',
    assetSubdir: 'kny',
    cropY: 0.35,
    frameColors: ['#ece9e6', '#cac4be', '#918a82'],
    plaqueColors: LIGHT_PLAQUE,
    edgeColor: '#7d7770',
    textColor: '#1f1c19',
  }),
  makeCard({
    serial: '006/034',
    id: 'kny-swirl-kimono',
    name: 'Crimson Kimono',
    tag: 'TWILIGHT',
    trait: '绯纹和装 · Twilight Doll',
    rarity: 'common',
    assetSubdir: 'kny',
    cropY: 0.35,
    frameColors: ['#e0d8eb', '#b9aad0', '#806e9e'],
    plaqueColors: ['rgba(246, 242, 254, 0.94)', 'rgba(230, 222, 245, 0.96)'],
    edgeColor: '#6d5c8a',
    textColor: '#1e152c',
  }),

  // ---------- RARE (7) ----------
  makeCard({
    serial: '007/034',
    id: 'kny-daki-oiran',
    name: 'Crimson Oiran',
    tag: 'UPPER-6',
    trait: '赤夜花魁 · Upper Six',
    rarity: 'rare',
    assetSubdir: 'kny',
    cropY: 0.30,
    frameColors: ['#6e1d28', '#380c13', '#1a0508'],
    plaqueColors: ['rgba(46, 12, 18, 0.93)', 'rgba(24, 6, 10, 0.96)'],
    edgeColor: '#4f141d',
    textColor: '#fff0f3',
  }),
  makeCard({
    serial: '008/034',
    id: 'kny-tokito-twins',
    name: 'Twin Mist',
    tag: 'MIST',
    trait: '双生薄雾 · Misty Twins',
    rarity: 'rare',
    assetSubdir: 'kny',
    cropY: 0.35,
    frameColors: ['#224554', '#10242e', '#071218'],
    plaqueColors: ['rgba(12, 30, 38, 0.93)', 'rgba(6, 17, 22, 0.96)'],
    edgeColor: '#183642',
    textColor: '#ebfbff',
  }),
  makeCard({
    serial: '009/034',
    id: 'kny-zenitsu-zap',
    name: 'Thunder ZAP!',
    tag: 'THUNDER',
    trait: '极黑雷鸣 · Comic Flash',
    rarity: 'rare',
    assetSubdir: 'kny',
    cropY: 0.62,
    frameColors: ['#5c4412', '#2e2107', '#140e02'],
    plaqueColors: ['rgba(38, 28, 8, 0.93)', 'rgba(20, 14, 4, 0.96)'],
    edgeColor: '#45330c',
    textColor: '#fff8de',
  }),
  makeCard({
    serial: '010/034',
    id: 'kny-gyomei-tears',
    name: 'Stone Compassion',
    tag: 'STONE',
    trait: '慈悲泪珠 · Gentle Giant',
    rarity: 'rare',
    assetSubdir: 'kny',
    cropY: 0.35,
    frameColors: ['#6e3729', '#381a13', '#1a0b08'],
    plaqueColors: ['rgba(46, 22, 16, 0.93)', 'rgba(24, 11, 8, 0.96)'],
    edgeColor: '#4f261c',
    textColor: '#fff2ec',
  }),
  makeCard({
    serial: '011/034',
    id: 'kny-rui-threads',
    name: 'Blood Threads',
    tag: 'LOWER-5',
    trait: '苍白蛛丝 · Web of Bonds',
    rarity: 'rare',
    assetSubdir: 'kny',
    cropY: 0.35,
    frameColors: ['#3c3852', '#1d1b2c', '#0d0c16'],
    plaqueColors: DARK_PLAQUE,
    edgeColor: '#2c2840',
    textColor: '#f2f0ff',
  }),
  makeCard({
    serial: '012/034',
    id: 'kny-sanemi-snow',
    name: 'Quiet Scar',
    tag: 'WIND',
    trait: '风雪静谧 · Silent Wind',
    rarity: 'rare',
    assetSubdir: 'kny',
    cropY: 0.48,
    frameColors: ['#2a4d42', '#142922', '#091410'],
    plaqueColors: ['rgba(14, 34, 28, 0.93)', 'rgba(8, 19, 16, 0.96)'],
    edgeColor: '#1d3a31',
    textColor: '#ebfff7',
  }),
  makeCard({
    serial: '013/034',
    id: 'kny-inosuke-king',
    name: 'Mountain King',
    tag: 'BEAST',
    trait: '山巅野性 · Boar Sovereign',
    rarity: 'rare',
    assetSubdir: 'kny',
    cropY: 0.34,
    frameColors: ['#2a3b5e', '#141e33', '#090e1a'],
    plaqueColors: DARK_PLAQUE,
    edgeColor: '#1e2c48',
    textColor: '#edf4ff',
  }),

  // ---------- HOLO RARE (8) ----------
  makeCard({
    serial: '014/034',
    id: 'kny-inosuke-gale',
    name: 'Beast Gale',
    tag: 'BREATH',
    trait: '狂猪裂风 · Boar Rush',
    rarity: 'holo',
    assetSubdir: 'kny',
    cropY: 0.34,
    frameColors: ['#244675', '#112442', '#071022'],
    plaqueColors: DARK_PLAQUE,
    edgeColor: '#1a355c',
    textColor: '#ebf4ff',
  }),
  makeCard({
    serial: '015/034',
    id: 'kny-inosuke-fangs',
    name: 'Unmasked Fang',
    tag: 'NICHIRIN',
    trait: '卸面孤锋 · Blue Fangs',
    rarity: 'holo',
    assetSubdir: 'kny',
    cropY: 0.34,
    frameColors: ['#1e4260', '#0e2236', '#06101b'],
    plaqueColors: ['rgba(12, 28, 44, 0.93)', 'rgba(6, 15, 25, 0.96)'],
    edgeColor: '#16334a',
    textColor: '#e8f8ff',
  }),
  makeCard({
    serial: '016/034',
    id: 'kny-zenitsu-flash',
    name: 'First Form Flash',
    tag: 'LIGHTNING',
    trait: '霹雳一闪 · Lightning Stance',
    rarity: 'holo',
    assetSubdir: 'kny',
    cropY: 0.48,
    frameColors: ['#6e4f16', '#382709', '#1a1103'],
    plaqueColors: ['rgba(44, 30, 10, 0.93)', 'rgba(22, 15, 5, 0.96)'],
    edgeColor: '#523a0f',
    textColor: '#fff7de',
  }),
  makeCard({
    serial: '017/034',
    id: 'kny-tengen-sound',
    name: 'Flashy Resonance',
    tag: 'SOUND',
    trait: '华丽音律 · Sound Hashira',
    rarity: 'holo',
    assetSubdir: 'kny',
    cropY: 0.34,
    frameColors: ['#4d2875', '#25113d', '#11071f'],
    plaqueColors: ['rgba(30, 14, 48, 0.93)', 'rgba(15, 7, 26, 0.96)'],
    edgeColor: '#391d59',
    textColor: '#f7ecff',
  }),
  makeCard({
    serial: '018/034',
    id: 'kny-akaza-compass',
    name: 'Destructive Death',
    tag: 'UPPER-3',
    trait: '霓紫罗刹 · Compass Needle',
    rarity: 'holo',
    assetSubdir: 'kny',
    cropY: 0.34,
    frameColors: ['#4f1e6b', '#260d38', '#11051c'],
    plaqueColors: ['rgba(32, 12, 46, 0.93)', 'rgba(16, 6, 24, 0.96)'],
    edgeColor: '#3b1552',
    textColor: '#fbeeff',
  }),
  makeCard({
    serial: '019/034',
    id: 'kny-inosuke-sumie',
    name: 'Sumi-e Beast',
    tag: 'INK',
    trait: '水墨狂兽 · Inked Beast',
    rarity: 'holo',
    assetSubdir: 'kny',
    cropY: 0.46,
    frameColors: ['#384252', '#1c222c', '#0c0f15'],
    plaqueColors: DARK_PLAQUE,
    edgeColor: '#28313e',
    textColor: '#f0f5ff',
  }),
  makeCard({
    serial: '020/034',
    id: 'kny-shinobu-hydrangea',
    name: 'Hydrangea Grace',
    tag: 'INSECT',
    trait: '紫阳蝶舞 · Gentle Poison',
    rarity: 'holo',
    assetSubdir: 'kny',
    cropY: 0.34,
    frameColors: ['#3b417d', '#1d2147', '#0d1026'],
    plaqueColors: DARK_PLAQUE,
    edgeColor: '#2c3163',
    textColor: '#f0f2ff',
  }),
  makeCard({
    serial: '021/034',
    id: 'kny-rengoku-woodblock',
    name: 'Woodblock Flame',
    tag: 'HASHIRA',
    trait: '版画烈焰 · Carved Spirit',
    rarity: 'holo',
    assetSubdir: 'kny',
    cropY: 0.34,
    frameColors: ['#6b281c', '#36120c', '#1a0704'],
    plaqueColors: ['rgba(44, 16, 12, 0.93)', 'rgba(22, 8, 6, 0.96)'],
    edgeColor: '#4f1d14',
    textColor: '#fff1eb',
  }),

  // ---------- ULTRA RARE (7) ----------
  makeCard({
    serial: '022/034',
    id: 'kny-giyu-starlit',
    name: 'Starlit Current',
    tag: 'WATER',
    trait: '星夜水龙 · Midnight Tide',
    rarity: 'ultra',
    assetSubdir: 'kny',
    cropY: 0.35,
    frameColors: ['#e8f6ff', '#a8d5ff', '#b9c4ff'],
    plaqueColors: PRISM_PLAQUE,
    edgeColor: '#5c8bc4',
    textColor: '#101f36',
  }),
  makeCard({
    serial: '023/034',
    id: 'kny-tsugikuni-twins',
    name: 'Twin Sun & Moon',
    tag: 'ORIGIN',
    trait: '日月双影 · Fated Twins',
    rarity: 'ultra',
    assetSubdir: 'kny',
    cropY: 0.34,
    frameColors: ['#fff0be', '#dca338', '#b57c18'],
    plaqueColors: GOLD_PLAQUE,
    edgeColor: '#8c5e12',
    textColor: '#2d1c00',
  }),
  makeCard({
    serial: '024/034',
    id: 'kny-zenitsu-godspeed',
    name: 'Godspeed Ribbon',
    tag: 'GODSPEED',
    trait: '金雷破空 · Golden Arc',
    rarity: 'ultra',
    assetSubdir: 'kny',
    cropY: 0.35,
    frameColors: ['#fff2ba', '#e5b232', '#bf8416'],
    plaqueColors: GOLD_PLAQUE,
    edgeColor: '#916410',
    textColor: '#2e1e00',
  }),
  makeCard({
    serial: '025/034',
    id: 'kny-inosuke-charcoal',
    name: 'Charcoal Frenzy',
    tag: 'FURY',
    trait: '炭墨狂刃 · Monochrome Fury',
    rarity: 'ultra',
    assetSubdir: 'kny',
    cropY: 0.34,
    frameColors: ['#f2f4fa', '#c2cadc', '#9da8c4'],
    plaqueColors: PRISM_PLAQUE,
    edgeColor: '#6d7994',
    textColor: '#131926',
  }),
  makeCard({
    serial: '026/034',
    id: 'kny-shinobu-wisteria',
    name: 'Wisteria Twilight',
    tag: 'WISTERIA',
    trait: '紫藤星夜 · Butterfly Dance',
    rarity: 'ultra',
    assetSubdir: 'kny',
    cropY: 0.35,
    frameColors: ['#f5eeff', '#d0baff', '#b4ccff'],
    plaqueColors: PRISM_PLAQUE,
    edgeColor: '#8070bd',
    textColor: '#1b1436',
  }),
  makeCard({
    serial: '027/034',
    id: 'kny-giyu-wave',
    name: 'Dead Calm Wave',
    tag: 'ELEVENTH',
    trait: '怒涛水斩 · Surging Form',
    rarity: 'ultra',
    assetSubdir: 'kny',
    cropY: 0.35,
    frameColors: ['#ebf8ff', '#a8d8f8', '#b8cbff'],
    plaqueColors: PRISM_PLAQUE,
    edgeColor: '#5e8fc2',
    textColor: '#112238',
  }),
  makeCard({
    serial: '028/034',
    id: 'kny-giyu-abyss',
    name: 'Abyssal Tide',
    tag: 'TIDE',
    trait: '深海奔流 · Roaring Water',
    rarity: 'ultra',
    assetSubdir: 'kny',
    cropY: 0.35,
    frameColors: ['#e8f2ff', '#adc6f2', '#c8beff'],
    plaqueColors: PRISM_PLAQUE,
    edgeColor: '#687eb5',
    textColor: '#131d36',
  }),

  // ---------- SECRET RARE (5 全幅精装) ----------
  makeCard({
    serial: '029/034',
    id: 'kny-secret-tanjiro-pop',
    name: 'Tanjiro · Scarlet Sun',
    tag: 'SECRET',
    trait: '霓虹日轮 · Scarlet Pop',
    rarity: 'secret',
    assetSubdir: 'kny',
    fullArt: true,
    cropY: 0.35,
    frameColors: ['#3b1420', '#6e2038', '#1a080e'],
    plaqueColors: SECRET_PLAQUE,
    edgeColor: '#ff7ca8',
    textColor: '#fff0f5',
  }),
  makeCard({
    serial: '030/034',
    id: 'kny-secret-rengoku-ember',
    name: 'Rengoku · Ashen Flame',
    tag: 'EMBER',
    trait: '炽烬残阳 · Ember Hashira',
    rarity: 'secret',
    assetSubdir: 'kny',
    fullArt: true,
    cropY: 0.35,
    frameColors: ['#361814', '#6b281c', '#180907'],
    plaqueColors: SECRET_PLAQUE,
    edgeColor: '#ffae5c',
    textColor: '#fff3e6',
  }),
  makeCard({
    serial: '031/034',
    id: 'kny-secret-tanjiro-hinokami',
    name: 'Hinokami Blaze',
    tag: 'SUN',
    trait: '赫炎炽瞳 · Sun Flames',
    rarity: 'secret',
    assetSubdir: 'kny',
    fullArt: true,
    cropY: 0.35,
    frameColors: ['#401d0e', '#7a3414', '#1c0b05'],
    plaqueColors: SECRET_PLAQUE,
    edgeColor: '#ffbe4f',
    textColor: '#fff5e0',
  }),
  makeCard({
    serial: '032/034',
    id: 'kny-secret-kokushibo',
    name: 'Kokushibo · Six Eyes',
    tag: 'UPPER-1',
    trait: '六目蚀月 · Moon Overlord',
    rarity: 'secret',
    assetSubdir: 'kny',
    fullArt: true,
    cropY: 0.35,
    frameColors: ['#0d2420', '#18423b', '#061210'],
    plaqueColors: SECRET_PLAQUE,
    edgeColor: '#66f0c8',
    textColor: '#ebfff8',
  }),
  makeCard({
    serial: '033/034',
    id: 'kny-secret-tengen-prism',
    name: 'Tengen · Prism Flash',
    tag: 'PRISM',
    trait: '棱镜华彩 · Crystal Flash',
    rarity: 'secret',
    assetSubdir: 'kny',
    fullArt: true,
    cropY: 0.35,
    frameColors: ['#221c3b', '#443273', '#100d1e'],
    plaqueColors: SECRET_PLAQUE,
    edgeColor: '#c9a6ff',
    textColor: '#f7f0ff',
  }),

  // ---------- TIER-6 LIVE RARE (1 — 高清 MP4 视频实况神迹卡) ----------
  makeCard({
    serial: '034/034',
    id: 'kny-live-inosuke-tempest',
    name: 'Inosuke · Beast Tempest',
    tag: 'LIVE VIDEO',
    trait: '跃动兽息 · Unmasked Live',
    rarity: 'live',
    assetSubdir: 'kny',
    fullArt: true,
    cropY: 0.35,
    image: 'assets/cards/kny/live/034_kny-live-inosuke-tempest.webp',
    thumb: 'assets/thumbs/kny/live/034_kny-live-inosuke-tempest.webp',
    liveMedia: { type: 'video', url: 'assets/cards/kny/live/034_kny-live-inosuke-tempest.mp4' },
    frameColors: ['#0f2b36', '#1c4d5e', '#07151c'],
    plaqueColors: LIVE_PLAQUE,
    edgeColor: '#00f5d4',
    textColor: '#e8fffb',
  }),
];

export const IP_CATALOG = [
  {
    id: 'frieren',
    name: '葬送的芙莉莲',
    enName: 'SOUSOU NO FRIEREN',
    wordmarkSub: 'FRIEREN',
    accent: '#32ad62',
    isPlaceholder: false,
    badgeLabel: '40 卡全收',
    description: '千年魔法使的北境旅途典藏系列，已扩容至 40 张全 6 阶稀有度（含 7 张全幅 Secret 与 2 张 LIVE 动卡）。',
    packs: [
      {
        id: 'frieren-s01',
        ipId: 'frieren',
        code: 'S01',
        name: 'S01 · 旅途典藏包',
        shortLabel: '芙莉莲 · S01',
        subtitle: '40 张完整卡池 · 含 7 张全幅 Secret 与 2 张 LIVE 动态卡',
        isPlaceholder: false,
        coverThumb: 'assets/thumbs/secret/040_secret-prism-resonance.webp',
        brand: PACK_BRAND,
        themes: PACK_THEMES,
        cards: FRIEREN_S01_CARDS,
      },
    ],
  },
  {
    id: 'jjk',
    name: '咒术回战',
    enName: 'JUJUTSU KAISEN',
    wordmarkSub: 'JUJUTSU',
    accent: '#7a68ff',
    isPlaceholder: false,
    badgeLabel: '新卡包 · MP4 LIVE',
    description: '五条悟、虎杖悠仁、伏黑甚尔、七海建人与日车宽见集结，内置高清 MP4 视频 LIVE 神迹卡。',
    packs: [
      {
        id: 'jjk-s01',
        ipId: 'jjk',
        code: 'J01',
        name: 'J01 · 领域展开典藏包',
        shortLabel: '咒术 · J01',
        subtitle: '19 张全实图卡池 · 含 3 张全幅 Secret 与 1 张高清 MP4 视频 LIVE 卡',
        isPlaceholder: false,
        coverThumb: 'assets/thumbs/jjk/live/019_jjk-live-yuji-divergent.webp',
        brand: {
          ipId: 'jjk',
          bagStyle: 'cursed',
          logo: 'JUJUTSU',
          seriesCode: 'JUJUTSU · J01',
          ipBadge: '咒术 · J01',
          tearHint: '◀ UNSEAL DOMAIN ⟶',
          footerLeft: 'SERIES 01 // JUJUTSU KAISEN',
          footerRight: '5 FOIL CARDS',
          microSpec: 'SPECIAL GRADE SEAL · MP4 LIVE INSIDE',
          backHeadline: '19 Cursed Chronicles\nHolo Foil & Live Video Inside',
          backSpec: 'CURSED GRADE FOIL PACK · LOT 2026-J01',
          backTag: 'JUJUTSU ARCHIVE',
          coverEmblem: 'assets/pack/cover-emblem-jjk.webp',
          artPreset: 'aurora',
        },
        themes: [THEME_BY_NAME.VIOLET, THEME_BY_NAME.OBSIDIAN, THEME_BY_NAME.CRIMSON, THEME_BY_NAME.COBALT],
        cards: JJK_S01_CARDS,
      },
    ],
  },
  {
    id: 'kny',
    name: '鬼灭之刃',
    enName: 'KIMETSU NO YAIBA',
    wordmarkSub: 'KIMETSU',
    accent: '#e85568',
    isPlaceholder: false,
    badgeLabel: '新卡包 · MP4 LIVE',
    description: '炭治郎、伊之助、善逸、炼狱杏寿郎、富冈义勇、胡蝶忍与十二鬼月全收录，含高清 MP4 视频 LIVE 动卡。',
    packs: [
      {
        id: 'kny-s01',
        ipId: 'kny',
        code: 'K01',
        name: 'K01 · 呼吸剑影典藏包',
        shortLabel: '鬼灭 · K01',
        subtitle: '34 张全实图卡池 · 含 5 张全幅 Secret 与 1 张高清 MP4 视频 LIVE 卡',
        isPlaceholder: false,
        coverThumb: 'assets/thumbs/kny/live/034_kny-live-inosuke-tempest.webp',
        brand: {
          ipId: 'kny',
          bagStyle: 'haori',
          logo: 'KIMETSU',
          seriesCode: 'KIMETSU · K01',
          ipBadge: '鬼灭 · K01',
          tearHint: '◀ SLASH SEAL ⟶',
          footerLeft: 'SERIES 01 // KIMETSU NO YAIBA',
          footerRight: '5 FOIL CARDS',
          microSpec: 'NICHIRIN FOIL EDITION · MP4 LIVE INSIDE',
          backHeadline: '34 Breathing Chronicles\nHolo Foil & Live Video Inside',
          backSpec: 'DEMON SLAYER FOIL PACK · LOT 2026-K01',
          backTag: 'KIMETSU ARCHIVE',
          coverEmblem: 'assets/pack/cover-emblem-kny.webp',
          artPreset: 'crimson',
        },
        themes: [THEME_BY_NAME.CRIMSON, THEME_BY_NAME.EMERALD, THEME_BY_NAME.OBSIDIAN, THEME_BY_NAME.ROSE],
        cards: KNY_S01_CARDS,
      },
    ],
  },
];

export const DEFAULT_PACK_ID = 'frieren-s01';

const BUILTIN_IPS = IP_CATALOG.map((ip) => ({
  ...ip,
  packs: ip.packs.map((p) => ({ ...p, cards: [...p.cards] })),
}));
const BUILTIN_ALL_PACKS = BUILTIN_IPS.flatMap((ip) => ip.packs);
const BUILTIN_PACK_MAP = new Map(BUILTIN_ALL_PACKS.map((p) => [p.id, p]));
const BUILTIN_IP_MAP = new Map(BUILTIN_IPS.map((ip) => [ip.id, ip]));
const BUILTIN_CARD_MAP = new Map(BUILTIN_ALL_PACKS.flatMap((p) => p.cards.map((c) => [c.id, c])));

let activeIps = BUILTIN_IPS;
let activePacks = BUILTIN_ALL_PACKS;
let activePackMap = new Map(activePacks.map((p) => [p.id, p]));
let activeIpMap = new Map(activeIps.map((ip) => [ip.id, ip]));
let activeCardMap = new Map(BUILTIN_CARD_MAP);
let catalogMeta = {
  fromRemote: false,
  strictPackWhitelist: false,
  allowedPacks: BUILTIN_ALL_PACKS.map((p) => p.id),
  hasZeroPacks: false,
};

const FALLBACK_FRAME_BY_RARITY = {
  common: { frameColors: ['#e4e6eb', '#bec3ce', '#838996'], plaqueColors: LIGHT_PLAQUE, edgeColor: '#6f7582', textColor: '#191c24' },
  rare: { frameColors: ['#233e54', '#112130', '#08111a'], plaqueColors: DARK_PLAQUE, edgeColor: '#193044', textColor: '#ebf6ff' },
  holo: { frameColors: ['#3b417d', '#1d2147', '#0d1026'], plaqueColors: DARK_PLAQUE, edgeColor: '#2c3163', textColor: '#f0f2ff' },
  ultra: { frameColors: ['#fff0b8', '#e0a92d', '#b87d14'], plaqueColors: GOLD_PLAQUE, edgeColor: '#8f6210', textColor: '#2e1d00' },
  secret: { frameColors: ['#221c3b', '#443273', '#100d1e'], plaqueColors: SECRET_PLAQUE, edgeColor: '#c9a6ff', textColor: '#f7f0ff' },
  live: { frameColors: ['#0f2b36', '#1c4d5e', '#07151c'], plaqueColors: LIVE_PLAQUE, edgeColor: '#00f5d4', textColor: '#e8fffb' },
};

function normalizeRemoteLiveMedia(rawLive, resolveUrl) {
  if (!rawLive) return null;
  if (typeof rawLive === 'object' && rawLive.url) {
    const resolved = resolveUrl(rawLive.url);
    return resolved ? { type: rawLive.type || (/\.gif(\?|$)/i.test(resolved) ? 'gif' : 'video'), url: resolved } : null;
  }
  if (typeof rawLive === 'string') {
    const resolved = resolveUrl(rawLive);
    if (!resolved) return null;
    return { type: /\.gif(\?|$)/i.test(resolved) ? 'gif' : 'video', url: resolved };
  }
  return null;
}

function hydrateRemoteCard(rc, resolveUrl) {
  const builtin = BUILTIN_CARD_MAP.get(rc.id);
  const rarity = rc.rarity || builtin?.rarity || 'common';
  const fallbackStyle = FALLBACK_FRAME_BY_RARITY[rarity] || FALLBACK_FRAME_BY_RARITY.common;
  const serial = rc.serial || builtin?.serial || '001/001';
  const image = resolveUrl(rc.image) || builtin?.image || '';
  const thumb = resolveUrl(rc.thumb) || image || builtin?.thumb || '';
  const liveMedia = normalizeRemoteLiveMedia(rc.liveMedia, resolveUrl) || builtin?.liveMedia || null;
  const voiceUrl = resolveUrl(rc.voiceUrl) || builtin?.voiceUrl || null;
  const cnName = String(rc.cnName || builtin?.cnName || '').trim();
  const enName = String(rc.name || builtin?.name || cnName || rc.id).trim();
  const autoTrait = cnName && enName && enName !== cnName ? `${cnName} · ${enName}` : cnName || enName;
  const trait = rc.trait || builtin?.trait || autoTrait;

  const card = makeCard({
    serial,
    id: rc.id,
    name: enName,
    tag: rc.tag || builtin?.tag || rarity.toUpperCase(),
    trait,
    rarity,
    fullArt: rc.fullArt !== undefined ? Boolean(rc.fullArt) : Boolean(builtin?.fullArt || rarity === 'secret' || rarity === 'live'),
    cropY: Number.isFinite(Number(rc.cropY)) ? Number(rc.cropY) : builtin?.cropY ?? 0.35,
    image,
    thumb,
    liveMedia,
    frameColors: builtin?.frameColors || fallbackStyle.frameColors,
    plaqueColors: builtin?.plaqueColors || fallbackStyle.plaqueColors,
    edgeColor: rc.edgeColor || builtin?.edgeColor || fallbackStyle.edgeColor,
    textColor: rc.textColor || builtin?.textColor || fallbackStyle.textColor,
  });

  if (cnName) card.cnName = cnName;
  if (rc.packId) card.packId = rc.packId;
  if (rc.frameBg && !builtin?.frameBg) card.frameBg = rc.frameBg;
  if (rc.isLive !== undefined) card.isLive = Boolean(rc.isLive) || Boolean(liveMedia);
  if (voiceUrl) card.voiceUrl = voiceUrl;
  if (rc.voiceSpeaker) card.voiceSpeaker = String(rc.voiceSpeaker).trim();
  if (rc.voiceLineJp) card.voiceLineJp = String(rc.voiceLineJp).trim();
  if (rc.voiceLineCn) card.voiceLineCn = String(rc.voiceLineCn).trim();
  if (rc.frameConfig && typeof rc.frameConfig === 'object') card.frameConfig = rc.frameConfig;
  const customFrameUrl = resolveUrl(rc.customFrameUrl);
  if (customFrameUrl) card.customFrameUrl = customFrameUrl;
  return card;
}

function normalizeBagStyle(rawStyle, fallback = 'atelier') {
  const s = String(rawStyle || '').trim().toLowerCase();
  if (s === 'cursed' || s === 'curse') return 'cursed';
  if (s === 'haori' || s === 'blade') return 'haori';
  if (s === 'atelier') return 'atelier';
  return fallback;
}

/**
 * 使用 prism-admin 后端 GET /api/prism/bootstrap 返回的动态目录更新前端卡池与严格卡包白名单
 */
export function applyRemoteCatalog(bootstrapData, { resolveUrl = (u) => u } = {}) {
  if (!bootstrapData || !Array.isArray(bootstrapData.packs)) {
    return getCatalogMeta();
  }

  if (Array.isArray(bootstrapData.frameLayers)) {
    setRemoteFrameLayers(
      bootstrapData.frameLayers.map((fl) => ({
        ...fl,
        url: resolveUrl(fl.url),
      }))
    );
  }
  invalidateCardTextures();

  const remoteIpById = new Map();
  for (const rip of bootstrapData.ips || []) {
    if (rip?.id) remoteIpById.set(rip.id, rip);
  }

  const remoteCardsByPack = new Map();
  for (const rc of bootstrapData.cards || []) {
    if (!rc?.id || !rc?.packId) continue;
    const card = hydrateRemoteCard(rc, resolveUrl);
    if (!remoteCardsByPack.has(rc.packId)) remoteCardsByPack.set(rc.packId, []);
    remoteCardsByPack.get(rc.packId).push(card);
  }

  const nextPacksByIp = new Map();
  const nextAllPacks = [];

  for (const rp of bootstrapData.packs) {
    if (!rp?.id) continue;
    const builtinPack = BUILTIN_PACK_MAP.get(rp.id);
    const cards = remoteCardsByPack.get(rp.id) || [];
    if (cards.length === 0 && !builtinPack) continue;
    const finalCards = cards.length > 0 ? cards : [...builtinPack.cards];
    const resolvedCover = resolveUrl(rp.coverUrl) || builtinPack?.coverThumb || finalCards[0]?.thumb || '';
    const rawBrand = rp.brand && typeof rp.brand === 'object' ? rp.brand : {};
    const remoteIp = remoteIpById.get(rp.ipId);
    const bagStyle = normalizeBagStyle(rp.bagStyle || rawBrand.bagStyle, builtinPack?.brand?.bagStyle || 'atelier');
    const liveCount = finalCards.filter((c) => c.rarity === 'live' || c.isLive).length;
    const secretCount = finalCards.filter((c) => c.rarity === 'secret').length;

    const customBrandBase = builtinPack?.brand || {
      ...PACK_BRAND,
      logo: String(remoteIp?.enName || remoteIp?.shortName || remoteIp?.name || rp.ipId || 'PRISM')
        .toUpperCase()
        .slice(0, 14),
      footerLeft: `${String(rp.seriesCode || rp.id).toUpperCase()} // ${String(remoteIp?.enName || rp.ipId || 'ARCHIVE').toUpperCase()}`,
      microSpec: liveCount > 0 ? 'METALLIZED EDITION · LIVE RARE INSIDE' : 'METALLIZED EDITION · HOLO FOIL INSIDE',
      backHeadline: `${finalCards.length} Archival Chronicles\n${liveCount > 0 ? 'Holo Foil & Live Rare Inside' : 'Holo & Secret Foil Inside'}`,
      backSpec: `AUTHENTIC MYLAR FOIL PACK · ${String(rp.seriesCode || rp.id).toUpperCase()}`,
      backTag: 'PRISM ARCHIVE',
      coverEmblem: resolvedCover,
      artPreset: bagStyle === 'cursed' ? 'aurora' : bagStyle === 'haori' ? 'crimson' : 'platinum',
    };

    const mergedBrand = {
      ...customBrandBase,
      ...rawBrand,
      ipId: rp.ipId || builtinPack?.ipId || rawBrand.ipId || 'frieren',
      bagStyle,
      seriesCode: rp.seriesCode || rawBrand.seriesCode || builtinPack?.brand?.seriesCode || rp.id.toUpperCase(),
      ipBadge: rp.shortLabel || rawBrand.ipBadge || builtinPack?.brand?.ipBadge || rp.name,
    };
    const isUploadedCover = typeof rp.coverUrl === 'string' && rp.coverUrl.includes('/api/files/');
    if (isUploadedCover && !rawBrand.coverEmblem) {
      mergedBrand.coverEmblem = resolvedCover;
    } else if (mergedBrand.coverEmblem) {
      mergedBrand.coverEmblem = resolveUrl(mergedBrand.coverEmblem);
    } else if (resolvedCover) {
      mergedBrand.coverEmblem = resolvedCover;
    }

    const rawThemes = Array.isArray(rp.themes) && rp.themes.length > 0 ? rp.themes : null;
    const resolvedThemes = rawThemes
      ? rawThemes
          .map((t) => {
            if (typeof t === 'string') return THEME_BY_NAME[t] || THEME_BY_NAME[t.toUpperCase()] || null;
            return t && t.color ? t : null;
          })
          .filter(Boolean)
      : builtinPack?.themes || PACK_THEMES;

    const codeMatch = String(rp.seriesCode || rp.name || '').match(/[A-Z]\d{2}/i);
    const packObj = {
      id: rp.id,
      ipId: rp.ipId || builtinPack?.ipId || 'frieren',
      code: builtinPack?.code || (codeMatch ? codeMatch[0].toUpperCase() : rp.id.slice(0, 4).toUpperCase()),
      name: rp.name || builtinPack?.name || rp.id,
      shortLabel: rp.shortLabel || builtinPack?.shortLabel || rp.name || rp.id,
      subtitle:
        rp.description ||
        builtinPack?.subtitle ||
        `${finalCards.length} 张典藏卡池${secretCount ? ` · 含 ${secretCount} 张秘藏` : ''}${liveCount ? `与 ${liveCount} 张 LIVE 动卡` : ''}`,
      isPlaceholder: false,
      coverThumb: resolvedCover,
      brand: mergedBrand,
      themes: resolvedThemes.length > 0 ? resolvedThemes : PACK_THEMES,
      cards: finalCards,
    };

    nextAllPacks.push(packObj);
    if (!nextPacksByIp.has(packObj.ipId)) nextPacksByIp.set(packObj.ipId, []);
    nextPacksByIp.get(packObj.ipId).push(packObj);
  }

  const nextIps = [];
  const seenIpIds = new Set();
  for (const rip of bootstrapData.ips || []) {
    const packsForIp = nextPacksByIp.get(rip.id);
    if (!packsForIp || packsForIp.length === 0) continue;
    const builtinIp = BUILTIN_IP_MAP.get(rip.id);
    seenIpIds.add(rip.id);
    nextIps.push({
      id: rip.id,
      name: rip.name || builtinIp?.name || rip.id,
      enName: rip.enName || builtinIp?.enName || rip.id.toUpperCase(),
      wordmarkSub: rip.shortName || builtinIp?.wordmarkSub || String(rip.enName || rip.id).toUpperCase().slice(0, 10),
      accent: rip.accent || builtinIp?.accent || '#32ad62',
      isPlaceholder: false,
      badgeLabel: builtinIp?.badgeLabel || `${packsForIp.reduce((s, p) => s + p.cards.length, 0)} 卡`,
      description: rip.tagline || builtinIp?.description || '',
      packs: packsForIp,
    });
  }

  // 若有卡包的 ipId 未在 ips 表出现，自动兜底生成 IP 分组
  for (const [ipId, packsForIp] of nextPacksByIp.entries()) {
    if (seenIpIds.has(ipId)) continue;
    const builtinIp = BUILTIN_IP_MAP.get(ipId);
    nextIps.push({
      id: ipId,
      name: builtinIp?.name || ipId,
      enName: builtinIp?.enName || ipId.toUpperCase(),
      wordmarkSub: builtinIp?.wordmarkSub || ipId.toUpperCase(),
      accent: builtinIp?.accent || '#32ad62',
      isPlaceholder: false,
      badgeLabel: `${packsForIp.reduce((s, p) => s + p.cards.length, 0)} 卡`,
      description: builtinIp?.description || '',
      packs: packsForIp,
    });
  }

  activeIps = nextIps;
  activePacks = nextAllPacks;
  activePackMap = new Map(activePacks.map((p) => [p.id, p]));
  activeIpMap = new Map(activeIps.map((ip) => [ip.id, ip]));
  activeCardMap = new Map(activePacks.flatMap((p) => p.cards.map((c) => [c.id, c])));
  catalogMeta = {
    fromRemote: true,
    strictPackWhitelist: Boolean(bootstrapData.strictPackWhitelist),
    allowedPacks: Array.isArray(bootstrapData.allowedPacks) ? [...bootstrapData.allowedPacks] : activePacks.map((p) => p.id),
    hasZeroPacks: activePacks.length === 0,
  };

  return getCatalogMeta();
}

export function resetCatalogToBuiltin() {
  activeIps = BUILTIN_IPS;
  activePacks = BUILTIN_ALL_PACKS;
  activePackMap = new Map(activePacks.map((p) => [p.id, p]));
  activeIpMap = new Map(activeIps.map((ip) => [ip.id, ip]));
  activeCardMap = new Map(BUILTIN_CARD_MAP);
  catalogMeta = {
    fromRemote: false,
    strictPackWhitelist: false,
    allowedPacks: BUILTIN_ALL_PACKS.map((p) => p.id),
    hasZeroPacks: false,
  };
}

export function getCatalogMeta() {
  return { ...catalogMeta, allowedPacks: [...catalogMeta.allowedPacks] };
}

export function isPackAllowed(packId) {
  return activePackMap.has(packId);
}

export function getAllIps() {
  return activeIps;
}

export function getAllPacks() {
  return activePacks;
}

export function getPackById(packId) {
  return (
    activePackMap.get(packId) ||
    activePacks[0] ||
    BUILTIN_PACK_MAP.get(packId) ||
    BUILTIN_PACK_MAP.get(DEFAULT_PACK_ID)
  );
}

export function getIpById(ipId) {
  return activeIpMap.get(ipId) || activeIps[0] || BUILTIN_IP_MAP.get(ipId) || BUILTIN_IPS[0];
}

export function getIpForPack(packId) {
  const pack = getPackById(packId);
  return getIpById(pack.ipId);
}

export function findAnyCardById(cardId) {
  return activeCardMap.get(cardId) || BUILTIN_CARD_MAP.get(cardId) || null;
}

export function getBuiltinPackName(packId) {
  return activePackMap.get(packId)?.name || BUILTIN_PACK_MAP.get(packId)?.name || packId;
}
