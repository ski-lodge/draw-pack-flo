/**
 * 游戏规则与文案总配置（所有数值、概率、签语、赠礼信笺、60 项隐藏探索成就与好运分享规则）
 * ---------------------------------------------------------------------------
 * 小白提示：这里只放「数字和文案」，不放复杂代码。后续你想改给朋友的赠礼留言、
 * 每日补给数量、保底次数、星尘价格或签语文案，只需要改这个文件。
 */

import { FORTUNE_CATALOG } from './fortunes.js';

export const GAME_CONFIG = {
  /** 时区：用于判断「今天 / 昨天 / 周一刷新」，保证 0 点准时刷新每日补给 */
  timeZone: 'Asia/Shanghai',

  /** 功能总开关与渐进解锁配置（远端 prism-admin 实时覆盖；设为 false 时 100% 隐藏品相/养护/海报/社交展馆） */
  features: {
    gradingAndAlchemy: true,
    galleryVoiceSubtitles: true,
    gradingSystem: {
      enabled: true,
      unlockMode: 'progress', // 'progress' | 'always'
      unlockCriteria: {
        minLoginDays: 2,
        minPacksOpened: 5,
      },
      socialUnlockCriteria: {
        minLoginDays: 3,
        minPacksOpened: 10,
      },
      enableWearShader: true,
      enablePolishCare: true,
      enableSlabPoster: true,
      enableSocialHub: true,
    },
  },

  /** 轻量品相养护与店老板每周免费大师精修配置 */
  cardCare: {
    dailyLimit: 3,
    dustCostByRarity: {
      common: 8,
      rare: 12,
      holo: 20,
      ultra: 35,
      secret: 60,
      live: 85,
    },
    floorBps: 100, // 常规养护最低降至 1.00%（10 金标）
    masterCareMinAffinityLv: 3, // 店老板好感 Lv.3+ 每周赠送 1 次免费大师精修
    masterEligibleMaxBps: 300, // 大师精修面向 <=3.00% 极品胚，可冲击 10★ 黑金（<=0.10%）
    masterFloorBps: 0,
  },

  /** 是否显示开发调试按钮（默认仅本地开发显示，正式打包上线自动隐藏） */
  debugTools: typeof import.meta.env !== 'undefined' && Boolean(import.meta.env.DEV),

  /* ---------------- 1. 专属赠礼纪念信笺（送朋友前把下面的文字改成你的心里话！） ---------------- */
  giftLetter: {
    enabled: true,
    kicker: 'GIFT KEEPSAKE · 专属赠礼手札',
    title: '致打开这份礼物的你',
    paragraphs: [
      '当你用手机碰一碰这个小玩具、看到这封信的时候，属于你的私人全息典藏馆就已经正式开启啦。',
      '每天这里都会为你准备一包新的卡牌补给，碰一碰玩具还会有额外的小惊喜。不用着急集齐，也不用担心非洲手气——每一次拆包，都是一份轻松的小确幸。',
      '愿你在忙碌的日子里，随时都能在这里拆出一道属于自己的星光。',
    ],
    signature: '—— 祝天天开心 · 好运常伴',
  },

  /* ---------------- 2. 卡包补给 ---------------- */
  tickets: {
    /** 新玩家首次进入赠送的初始欢迎卡包数 */
    welcomeTickets: 3,
    /** 每天自动补给的卡包数 */
    dailySupply: 1,
    /** 卡包库存无上限（已取消 20 包封顶，null 表示不限制累积） */
    maxStock: null,
    /** 几天没上线时，是否自动补发错过的每日补给 */
    backfillMissedDays: true,
  },

  /* ---------------- 3. 保底与心愿定轨规则（每个卡包系列独立计数） ---------------- */
  pity: {
    /** 小保底：连续 N 包没出「超稀有 ULTRA 及以上」，第 N 包必出 ULTRA 及以上 */
    soft: { threshold: 5, minRarity: 'ultra', label: '小保底' },
    /** 大保底：连续 N 包没出「秘藏 SECRET 及以上」，第 N 包必出秘藏 */
    hard: { threshold: 15, minRarity: 'secret', label: '大保底' },
  },

  /** 心愿单定轨：在典藏册选定 1 张心愿卡后，当抽中该稀有度时，有 60% 概率优先出你的心愿卡 */
  wish: {
    rateUpChance: 0.60,
  },

  /** 自然触发欧皇全闪包的概率（0.03 = 3%） */
  naturalGodPackChance: 0.03,

  /* ---------------- 4. 好运分享系统（每周 1 次分享 + 每 48 小时可用 1 张收到的卡） ---------------- */
  luckyShare: {
    weeklyLimit: 1,
    cooldownHours: 48,
    redeemBonusStardust: 15,
  },

  /* ---------------- 5. 重复卡转化「星尘」与星尘工坊兑换 ---------------- */
  stardust: {
    /** 抽到已拥有的重复卡时，按稀有度自动凝结的星尘数量 */
    duplicateYield: {
      common: 2,
      rare: 5,
      holo: 12,
      ultra: 30,
      secret: 60,
      live: 100,
    },
    /** 如果重复卡带有「逆闪异画 / 棱镜星尘」闪膜，星尘产量额外 ×1.5 */
    foilBonusMultiplier: 1.5,
    /** 在 3D 赏卡展台中，为任意已拥有卡牌永久点亮一种异画闪膜所需的星尘 */
    foilUpgradeCost: 160,
    /** 星尘工坊可兑换道具列表 */
    shopItems: [
      { id: 'shop-ticket', cost: 25, type: 'ticket', amount: 1, iconKey: 'pack', title: '补充包 +1', desc: '凝结星尘，兑换 1 个未拆封补充包' },
      { id: 'shop-luck', cost: 40, type: 'buff', buff: 'luck', amount: 1, iconKey: 'luck', title: '幸运加持', desc: '下一包高罕出货权重提升至约 2.8 倍' },
      { id: 'shop-wish', cost: 45, type: 'buff', buff: 'wish', amount: 1, iconKey: 'wish', title: '心愿定轨符', desc: '在典藏册锁定 1 张未拥有卡，抽中同阶时 60% 优先命中' },
      { id: 'shop-regret', cost: 55, type: 'buff', buff: 'regret', amount: 1, iconKey: 'regret', title: '后悔卡', desc: '对当包结果不满意时，可撤销并免费重拆' },
      { id: 'shop-selector', cost: 110, type: 'buff', buff: 'selector', amount: 1, iconKey: 'selector', title: '自选典藏契约', desc: '在典藏册任选 1 张未拥有卡（至高 SECRET）直接收录' },
      { id: 'shop-god', cost: 200, type: 'buff', buff: 'god', amount: 1, iconKey: 'god', title: '欧皇全闪包', desc: '独立装填 1 包五张全高罕的至尊欧皇包' },
      { id: 'shop-box-expand', cost: 680, type: 'buff', buff: 'boxExpand', amount: 1, iconKey: 'boxExpand', title: '典藏扩盒令', desc: '稀世秘钥！指定任一 IP 卡包盒永久扩容 +1 槽位（上限 5 包，各 IP 独立）' },
    ],
  },

  /* ---------------- 5.2 卡片磨损百分比与炼金工坊（分解 / 5合1升阶 / 2合1精修 / 图鉴定向锻造） ---------------- */
  alchemy: {
    maxCopiesPerCard: 8,
    /** 5合1 汰换升阶所需催化星尘（按投入材料稀有度） */
    tradeUpDustCost: {
      common: 5,
      rare: 12,
      holo: 30,
      ultra: 75,
      secret: 180,
    },
    /** 2合1 同名融合精修（削减磨损百分比 40%~55%）所需星尘 */
    polishDustCost: {
      common: 10,
      rare: 20,
      holo: 38,
      ultra: 68,
      secret: 95,
      live: 120,
    },
    /** 纯星尘定向锻造未收录图鉴卡费用（最高至 SECRET，LIVE 仅限拆包与 5秘藏->1LIVE 终极升阶） */
    targetCraftDustCost: {
      common: 25,
      rare: 55,
      holo: 120,
      ultra: 260,
      secret: 520,
    },
  },

  /* ---------------- 5.5 典藏卡包盒系统（累计签到解锁 · 各 IP 独立容量 2~5 包 · 店家彩蛋） ---------------- */
  packBox: {
    /** 累计签到满 N 天自动解锁抽卡台「典藏卡包盒」 */
    unlockLoginDays: 3,
    /** 首次解锁时每个 IP 卡盒初始可选卡包数量 */
    initialSlots: 2,
    /** 单个 IP 卡盒可选卡包上限 */
    maxSlots: 5,
    /** 开启欧皇全闪包时极低概率附赠「典藏扩盒令」的奇迹概率（0.8%） */
    godPackDropChance: 0.008,
    /** 反复换包/摇包验包触发的卡牌店老板催促彩蛋台词 */
    shopkeeperNags: [
      { threshold: 4, mood: 'smile', text: '老板探出头笑道：「客人，这几包手感都不错，挑顺眼的赶紧撕一包试试手气呗～」' },
      { threshold: 7, mood: 'sweat', text: '老板擦着柜台调侃：「再摇下去里面的高罕卡都要摇晕啦！放心，咱家店从不称重，全凭缘分！」' },
      { threshold: 10, mood: 'urge', text: '老板扶了扶眼镜：「后面还有好几位藏家排队挑盒呢……您都换着捏了十来回了，真不带走一包？」' },
      { threshold: 14, mood: 'tea', text: '老板无奈端来一杯麦茶：「行行行，卡店玄学大师认证！这盒给你留着慢慢挑，别把铝箔搓掉漆就行哈哈～」' },
    ],
    shopkeeperLoopNags: [
      { mood: 'cat', text: '店里的招财猫都在盯着你手里的包摇尾巴：「喵——快撕开吧！」' },
      { mood: 'sweat', text: '老板小声嘀咕：「开卡牌店十年，头一回见把整盒补充包摇出火星子的……」' },
      { mood: 'urge', text: '老板笑眯眯敲了敲桌面：「再挑下去天都要黑啦，不如就撕手头这一包见分晓！」' },
    ],
    /** 触发老板催促后，拆完这一包时老板根据实际抽卡结果给出的不同彩蛋反应 */
    shopkeeperReactions: {
      god: '老板手里的抹布直接掉在柜台上：「天呐……真让你从盒里摸出整包欧皇全闪了？！以后您来挑盒我亲自泡好茶伺候！」',
      live: '老板眼睛瞬间瞪得滚圆：「极光动态神迹卡！！怪不得你刚才死活不松手，你这双手是自带玄学雷达吧？！」',
      secret: '老板拍案叫绝：「好家伙，秘藏全幅都被你精准摸出来了！卡店玄学大师实至名归，这波我服！」',
      ultra: '老板笑着竖起大拇指：「漂亮！鎏金超稀有到手，果然好包不怕慢挑，恭喜出货！」',
      holo: '老板乐呵呵地点点头：「稳稳拿下一张全息紫闪！不亏不亏，挑包眼光挺准的嘛～」',
      low: '老板憋住笑拍了拍你肩膀：「哈哈哈哈摇了半天结果就这？别灰心，保底进度又往前一大步，下包肯定出金！」',
    },
  },

  /* ---------------- 6. 隐藏成就星盘占卜（仅每日免费 1 次，每周上限 2 次） ---------------- */
  oracle: {
    freeDailyClues: 1,
    weeklyLimit: 2,
  },

  /* ---------------- 6.5 听声鉴卡 · 声纹试音室（每日 3 次盲听挑战，无粒子提示） ---------------- */
  soundChallenge: {
    dailyLimit: 3,
    maxListensPerRound: 3,
  },

  nfc: {
    tagKeys: [],
    rewards: [
      { id: 'ticket1', weight: 30, type: 'ticket', amount: 1, iconKey: 'pack', title: '卡包补给 +1', desc: '实体玩具共鸣，额外获得 1 个补充包' },
      { id: 'ticket2', weight: 9, type: 'ticket', amount: 2, iconKey: 'pack', title: '双倍补给 +2', desc: '强力共鸣！额外获得 2 个补充包' },
      { id: 'luck', weight: 20, type: 'buff', buff: 'luck', amount: 1, iconKey: 'luck', title: '幸运加持', desc: '下一包高罕与异画出现概率大幅提升' },
      { id: 'wish', weight: 10, type: 'buff', buff: 'wish', amount: 1, iconKey: 'wish', title: '心愿定轨符', desc: '在典藏册锁定 1 张心仪未拥有卡，抽中同阶时 60% 优先命中' },
      { id: 'stardust35', weight: 11, type: 'stardust', amount: 35, iconKey: 'stardust', title: '璀璨星尘 +35', desc: '可在星尘工坊兑换自选卡、卡包或异画升华' },
      { id: 'regret', weight: 11, type: 'buff', buff: 'regret', amount: 1, iconKey: 'regret', title: '时光后悔卡', desc: '对某一包结果不满意时，可一键回退整包重抽' },
      { id: 'selector', weight: 7, type: 'buff', buff: 'selector', amount: 1, iconKey: 'selector', title: '自选典藏契约', desc: '在典藏册里任选 1 张心仪角色直接收录' },
      { id: 'god', weight: 4, type: 'buff', buff: 'god', amount: 1, iconKey: 'god', title: '至尊欧皇包', desc: '不消耗普通库存，直接开启一包全闪高罕包' },
      { id: 'boxExpand', weight: 1, type: 'buff', buff: 'boxExpand', amount: 1, iconKey: 'boxExpand', title: '奇迹 · 典藏扩盒令', desc: '百里挑一的共鸣奇迹！可为任一 IP 卡包盒永久扩容 +1 槽位（上限 5 包）' },
    ],
  },

  /** 自选卡最高可选稀有度（rank：1 普通 … 5 秘藏，6 LIVE） */
  selectorMaxRank: 5,

  /* ---------------- 7. 每天第一包的「今日命运签语」（8 大特色签类 · 共 100 支正向吉签） ---------------- */
  fortunes: FORTUNE_CATALOG,
};

/* ---------------- 8. 概率图鉴说明（面向玩家的稀有度概率、异画闪膜规则与保底公示） ---------------- */
export const RARITY_CODEX = [
  {
    rarity: 'live',
    tierCode: 'VI 阶 · 极光',
    cnName: '动态实况极光卡',
    color: '#00f5d4',
    rateDesc: '命中槽约 3.2% · 欧皇包约 72%（稀有偶遇，不计入大保底）',
    dustDesc: '重复 +100 星尘',
  },
  {
    rarity: 'secret',
    tierCode: 'V 阶 · 秘藏',
    cnName: '秘藏全幅典藏卡',
    color: '#ff66dc',
    rateDesc: '命中槽约 11.5% · 欧皇包保底 · 大保底（15包）必出',
    dustDesc: '重复 +60 星尘',
  },
  {
    rarity: 'ultra',
    tierCode: 'IV 阶 · 鎏金',
    cnName: '皇家鎏金超稀有卡',
    color: '#ffbe2e',
    rateDesc: '命中槽 31.3%（前 4 槽另有 1%~8.5%）· 小保底（5包）必出或更高',
    dustDesc: '重复 +30 星尘',
  },
  {
    rarity: 'holo',
    tierCode: 'III 阶 · 全息',
    cnName: '全息虹彩紫闪卡',
    color: '#b07cff',
    rateDesc: '命中槽基础保底（54%）· 前 4 槽另有 3%~26% 掉落',
    dustDesc: '重复 +12 星尘',
  },
  {
    rarity: 'rare',
    tierCode: 'II 阶 · 稀有',
    cnName: '星轨冰蓝稀有卡',
    color: '#3ad8ff',
    rateDesc: '第 4 槽基础保底（64%）· 前 3 槽约 23%~28%',
    dustDesc: '重复 +5 星尘',
  },
  {
    rarity: 'common',
    tierCode: 'I 阶 · 常驻',
    cnName: '旅途记忆典藏卡',
    color: '#b4c3dc',
    rateDesc: '每包前 3 槽基础产出（附带异画闪膜时触发悬念翻牌）',
    dustDesc: '重复 +2 星尘',
  },
];

export const CRAFT_CODEX = [
  {
    key: 'foils',
    foilKeys: ['reverse', 'prism'],
    title: '异画闪膜（逆闪异画 / 棱镜星尘）',
    rules: [
      { label: '出现规则', text: '逆闪异画与棱镜星尘共用同一规则：拆包任意稀有度卡牌均可随机附带，也可在 3D 展台消耗 160 星尘为已拥有卡牌永久解锁任一种。' },
      { label: '出现概率', text: '常规包：常驻 16% / 稀有及以上 24%；幸运加持 34%；欧皇全闪包 55%（触发异画时，逆闪异画与棱镜星尘各占 50%）。' },
      { label: '星尘转化', text: '重复抽中任意异画时，按基础星尘 ×1.5 转化（常驻 +3 · 稀有 +8 · 全息 +18 · 鎏金 +45 · 秘藏 +90 · 极光 +150）。' },
    ],
  },
  {
    key: 'pity',
    title: '双档保底与心愿定轨',
    rules: [
      { label: '保底规则', text: '各系列独立计数：每 5 包小保底必出鎏金及以上，每 15 包大保底必出秘藏。' },
      { label: '心愿定轨', text: '消耗 1 张心愿定轨符在图鉴锁定未收录卡后，抽中同稀有度时有 60% 概率优先获得该目标卡（抽中后自动完成消耗）。' },
      { label: '好运分享', text: '每周可免费将今日获得的 1 份 Buff 分享给好友（不扣库存），好友每 48 小时可激活 1 份并附赠 15 星尘。' },
    ],
  },
  {
    key: 'grading',
    featureFlag: 'gradingAndAlchemy',
    title: '品相鉴定与五档收藏',
    rules: [
      { label: '数字评级', text: '每张卡附带 1~10 级品相与磨损度：0.00%~0.10% 授予「10★ 黑金无瑕」，0.11%~1.00% 授予「10 璀璨金标」，98.00%~100.00% 反向封印为「R10 千年遗物」。' },
      { label: '五档择优', text: '磨损分为无瑕、崭新、轻痕、战痕、遗物五档，每张卡各档仅保留最佳 1 张并自动继承最高闪膜；重复抽中始终即时凝结星尘。' },
      { label: '品相养护', text: '可在 3D 展台消耗少量星尘轻拂卡片降低磨损（每日 3 次，最高养护至 10 金标；千年遗物受时光封印不可抛光）。店老板好感 Lv.3+ 每周再赠 1 次免费大师精修，可冲刺 10★ 黑金！' },
      { label: '展柜互助', text: '可生成亚克力封盒鉴卡海报、邀请好友用短口令帮忙擦卡，或在「藏友展馆」陈列 3 张镇馆卡并互相沾欧气。' },
    ],
  },
];

/* ---------------- 9. 五阶藏家头衔晋升体系 ---------------- */
export const COLLECTOR_RANKS = [
  { level: 1, minScore: 0, title: '微光旅人', en: 'Glimmer Wayfarer', desc: '踏入全息典藏馆的起点' },
  { level: 2, minScore: 45, title: '寻星学徒', en: 'Starlight Apprentice', desc: '渐入佳境的卡牌收集者' },
  { level: 3, minScore: 120, title: '秘银典藏家', en: 'Mithril Archivist', desc: '深谙全息光影的资深藏家' },
  { level: 4, minScore: 240, title: '极光守望者', en: 'Aurora Warden', desc: '见证无数金芒与极光的欧气行者' },
  { level: 5, minScore: 420, title: '千年秘典宗师', en: 'Sovereign Grandmaster', desc: '执掌全馆星辉传奇的最高荣誉' },
];

/* ---------------- 10. 本命守护卡分时段陪伴寄语 ---------------- */
export const COMPANION_LINES = {
  morning: [
    '早安呀，新的一天开始了，今天也按自己舒服的步调出发吧。',
    '清晨的光线真好，拆一包卡开启今天的小幸运吧。',
  ],
  afternoon: [
    '午后辛苦啦，记得喝口水歇一歇，我一直都在展台等你。',
    '阳光正好，累了的话就来赏卡展台转转卡片放空一下吧。',
  ],
  evening: [
    '今天也辛苦你啦，卸下疲惫，享受属于自己的安静夜晚吧。',
    '夜深星亮，不管今天过得怎样，你都已经做得很好了。',
  ],
};

/* ---------------- 11. 60 项隐藏探索式惊喜成就（未解锁前完全不可见，达成即惊喜弹出） ---------------- */
export const ACHIEVEMENT_TIERS = {
  bronze: { label: '铜章', color: '#d8a678' },
  silver: { label: '银章', color: '#b7d4f2' },
  gold: { label: '金章', color: '#ffd15c' },
  aurora: { label: '极光', color: '#00f5d4' },
};

export const ACHIEVEMENTS = [
  // ---- 拆包里程碑 (8 · 平滑拉长新手期阶梯，首包仅破冰 1 项) ----
  { id: 'packs-1', visible: true, group: '拆包', tier: 'bronze', title: '第一道撕裂声', desc: '亲手撕开人生中第 1 包补充包', stat: 'packsOpened', goal: 1, reward: { stardust: 15 } },
  { id: 'packs-5', group: '拆包', tier: 'bronze', title: '拆包上瘾', desc: '累计拆开 8 包补充包', stat: 'packsOpened', goal: 8, reward: { tickets: 1 } },
  { id: 'packs-10', visible: true, group: '拆包', tier: 'bronze', title: '拆包熟手', desc: '累计拆开 20 包补充包', stat: 'packsOpened', goal: 20, reward: { tickets: 1 } },
  { id: 'packs-25', group: '拆包', tier: 'silver', title: '卡桌常客', desc: '累计拆开 45 包补充包', stat: 'packsOpened', goal: 45, reward: { tickets: 2 } },
  { id: 'packs-50', visible: true, group: '拆包', tier: 'silver', title: '拆包达人', desc: '累计拆开 80 包补充包', stat: 'packsOpened', goal: 80, reward: { tickets: 3 } },
  { id: 'packs-100', visible: true, group: '拆包', tier: 'gold', title: '百五传说', desc: '累计拆开 150 包补充包', stat: 'packsOpened', goal: 150, reward: { buff: 'god', amount: 1 } },
  { id: 'packs-200', group: '拆包', tier: 'gold', title: '铝箔终结者', desc: '累计拆开 260 包补充包', stat: 'packsOpened', goal: 260, reward: { tickets: 5 } },
  { id: 'packs-365', group: '拆包', tier: 'aurora', title: '一整年的星光', desc: '累计拆开 400 包补充包', stat: 'packsOpened', goal: 400, reward: { buff: 'god', amount: 2 } },

  // ---- 签到与长情陪伴 (9) ----
  { id: 'login-days-7', visible: true, group: '签到', tier: 'bronze', title: '七日星约', desc: '累计登录 7 天', stat: 'loginDays', goal: 7, reward: { tickets: 1 } },
  { id: 'login-days-30', visible: true, group: '签到', tier: 'silver', title: '满月守望', desc: '累计登录 30 天', stat: 'loginDays', goal: 30, reward: { buff: 'boxExpand', amount: 1 } },
  { id: 'login-days-60', group: '签到', tier: 'gold', title: '两季同行', desc: '累计登录 60 天', stat: 'loginDays', goal: 60, reward: { buff: 'selector', amount: 1 } },
  { id: 'login-days-100', group: '签到', tier: 'aurora', title: '百日典藏家', desc: '累计登录 100 天', stat: 'loginDays', goal: 100, reward: { buff: 'god', amount: 1 } },
  { id: 'login-3', group: '签到', tier: 'bronze', title: '初来乍到', desc: '连续签到 3 天', stat: 'maxLoginStreak', goal: 3, reward: { tickets: 1 } },
  { id: 'login-7', group: '签到', tier: 'silver', title: '一周之约', desc: '连续签到 7 天', stat: 'maxLoginStreak', goal: 7, reward: { tickets: 2 } },
  { id: 'login-14', group: '签到', tier: 'silver', title: '双周不辍', desc: '连续签到 14 天', stat: 'maxLoginStreak', goal: 14, reward: { buff: 'luck', amount: 2 } },
  { id: 'login-30', group: '签到', tier: 'gold', title: '月光常伴', desc: '连续签到 30 天', stat: 'maxLoginStreak', goal: 30, reward: { tickets: 5 } },
  { id: 'login-60', group: '签到', tier: 'aurora', title: '时光铭刻', desc: '连续签到 60 天', stat: 'maxLoginStreak', goal: 60, reward: { buff: 'god', amount: 1 } },

  // ---- NFC 实体玩具共鸣 (5) ----
  { id: 'nfc-1', visible: true, group: '玩具', tier: 'bronze', title: '第一次触碰', desc: '用手机碰一碰实体玩具进入游戏', stat: 'nfcDays', goal: 1, reward: { tickets: 1 } },
  { id: 'nfc-3', group: '玩具', tier: 'bronze', title: '掌心共鸣', desc: '累计 3 天碰一碰实体玩具', stat: 'nfcDays', goal: 3, reward: { stardust: 35 } },
  { id: 'nfc-7', visible: true, group: '玩具', tier: 'silver', title: '形影不离', desc: '累计 7 天碰一碰实体玩具', stat: 'nfcDays', goal: 7, reward: { buff: 'luck', amount: 1 } },
  { id: 'nfc-15', group: '玩具', tier: 'gold', title: '羁绊频率', desc: '累计 15 天碰一碰实体玩具', stat: 'nfcDays', goal: 15, reward: { buff: 'selector', amount: 1 } },
  { id: 'nfc-30', group: '玩具', tier: 'aurora', title: '玩具守护灵', desc: '累计 30 天碰一碰实体玩具', stat: 'nfcDays', goal: 30, reward: { buff: 'god', amount: 1 } },

  // ---- 高罕与欧气时刻 (10 · 避开首包连炸) ----
  { id: 'holo-5', group: '稀有', tier: 'bronze', title: '虹彩初现', desc: '累计抽到 12 张 HOLO 全息闪卡', stat: 'holoHits', goal: 12, reward: { stardust: 25 } },
  { id: 'holo-25', group: '稀有', tier: 'silver', title: '折射大师', desc: '累计抽到 45 张 HOLO 全息闪卡', stat: 'holoHits', goal: 45, reward: { tickets: 2 } },
  { id: 'ultra-1', group: '稀有', tier: 'bronze', title: '金芒初绽', desc: '累计抽到 3 张 Tier-4 ULTRA 鎏金超稀有卡', stat: 'ultraHits', goal: 3, reward: { stardust: 30 } },
  { id: 'ultra-10', group: '稀有', tier: 'silver', title: '鎏金猎手', desc: '累计抽到 15 张 ULTRA 鎏金超稀有卡', stat: 'ultraHits', goal: 15, reward: { tickets: 2 } },
  { id: 'ultra-30', group: '稀有', tier: 'gold', title: '黄金殿堂', desc: '累计抽到 40 张 ULTRA 鎏金超稀有卡', stat: 'ultraHits', goal: 40, reward: { buff: 'selector', amount: 1 } },
  { id: 'secret-1', group: '稀有', tier: 'silver', title: '秘藏揭幕', desc: '首次抽到 Tier-5 SECRET 秘藏全幅卡', stat: 'secretHits', goal: 1, reward: { tickets: 1 } },
  { id: 'secret-5', group: '稀有', tier: 'gold', title: '秘境收藏家', desc: '累计抽到 8 张 SECRET 秘藏全幅卡', stat: 'secretHits', goal: 8, reward: { tickets: 3 } },
  { id: 'live-1', group: '欧气', tier: 'gold', title: '极光降临', desc: '首次抽到 Tier-6 LIVE 动态实况卡', stat: 'liveHits', goal: 1, reward: { tickets: 2 } },
  { id: 'live-3', group: '欧气', tier: 'aurora', title: '极光三重奏', desc: '累计抽到 3 张 LIVE 动态实况卡', stat: 'liveHits', goal: 3, reward: { buff: 'god', amount: 1 } },
  { id: 'god-1', group: '欧气', tier: 'gold', title: '天降欧皇包', desc: '首次开启一包五张全高罕的欧皇全闪包', stat: 'godPacks', goal: 1, reward: { stardust: 60 } },

  // ---- 欧气连击与一包双黄 (4) ----
  { id: 'double-high-1', group: '欧气', tier: 'silver', title: '一包双黄蛋', desc: '单包内同时开出 2 张及以上 ULTRA 以上高罕卡', stat: 'doubleHighPacks', goal: 1, reward: { tickets: 1 } },
  { id: 'double-high-5', group: '欧气', tier: 'gold', title: '双黄收割机', desc: '累计 5 次在单包中开出双黄及以上', stat: 'doubleHighPacks', goal: 5, reward: { buff: 'luck', amount: 2 } },
  { id: 'high-2', group: '欧气', tier: 'silver', title: '好运连连', desc: '连续 3 天抽到 ULTRA 及以上高罕卡', stat: 'maxHighStreak', goal: 3, reward: { buff: 'regret', amount: 1 } },
  { id: 'high-5', group: '欧气', tier: 'aurora', title: '天选之人', desc: '连续 6 天抽到 ULTRA 及以上高罕卡', stat: 'maxHighStreak', goal: 6, reward: { buff: 'luck', amount: 2 } },

  // ---- 异画闪膜与工艺升华 (6) ----
  { id: 'foil-1', group: '异画', tier: 'bronze', title: '偏光初识', desc: '累计抽到 4 张带有「逆闪」或「棱镜」闪膜工艺的卡牌', stat: 'foilHits', goal: 4, reward: { stardust: 25 } },
  { id: 'foil-10', group: '异画', tier: 'silver', title: '流彩鉴赏家', desc: '累计抽到 18 张带异画闪膜工艺的卡牌', stat: 'foilHits', goal: 18, reward: { tickets: 2 } },
  { id: 'foil-30', group: '异画', tier: 'gold', title: '万花筒藏馆', desc: '累计抽到 50 张带异画闪膜工艺的卡牌', stat: 'foilHits', goal: 50, reward: { buff: 'selector', amount: 1 } },
  { id: 'prism-5', group: '异画', tier: 'silver', title: '碎冰钻石火彩', desc: '累计抽到 8 张「棱镜星尘」工艺异画卡', stat: 'prismHits', goal: 8, reward: { stardust: 50 } },
  { id: 'sublimate-1', group: '异画', tier: 'silver', title: '点石成金', desc: '在 3D 赏卡展台首次用星尘为卡牌永久升华异画', stat: 'foilUpgrades', goal: 1, reward: { tickets: 1 } },
  { id: 'sublimate-5', group: '异画', tier: 'gold', title: '首席镀膜师', desc: '累计在 3D 展台升华 5 次卡牌异画工艺', stat: 'foilUpgrades', goal: 5, reward: { buff: 'god', amount: 1 } },

  // ---- 图鉴收藏与跨界探索 (7) ----
  { id: 'unique-10', visible: true, group: '收藏', tier: 'bronze', title: '初具规模', desc: '全馆累计收录 15 张不同卡牌', stat: 'totalUniqueCards', goal: 15, reward: { tickets: 1 } },
  { id: 'unique-25', visible: true, group: '收藏', tier: 'silver', title: '琳琅满目', desc: '全馆累计收录 35 张不同卡牌', stat: 'totalUniqueCards', goal: 35, reward: { tickets: 2 } },
  { id: 'unique-45', visible: true, group: '收藏', tier: 'gold', title: '博物典藏', desc: '全馆累计收录 60 张不同卡牌', stat: 'totalUniqueCards', goal: 60, reward: { buff: 'selector', amount: 1 } },
  { id: 'unique-65', group: '收藏', tier: 'aurora', title: '全馆大满贯', desc: '全馆累计收录 90 张不同卡牌', stat: 'totalUniqueCards', goal: 90, reward: { buff: 'god', amount: 2 } },
  { id: 'multi-ip-2', group: '探索', tier: 'bronze', title: '跨界旅人', desc: '在至少 2 个不同卡包系列中收录卡牌', stat: 'packsExplored', goal: 2, reward: { tickets: 1 } },
  { id: 'multi-ip-4', group: '探索', tier: 'silver', title: '全馆巡礼', desc: '在全部 4 个卡包系列中均有收录卡牌', stat: 'packsExplored', goal: 4, reward: { tickets: 2 } },
  { id: 'complete-1', group: '收藏', tier: 'aurora', title: '集齐一套', desc: '任意一个卡包系列收集率达到 100%', stat: 'completedSets', goal: 1, reward: { buff: 'boxExpand', amount: 1 } },

  // ---- 星尘工坊、保底、心愿与道具 (7) ----
  { id: 'dust-100', visible: true, group: '工坊', tier: 'bronze', title: '星尘炼金', desc: '累计凝结获得 150 点星尘', stat: 'stardustEarned', goal: 150, reward: { buff: 'luck', amount: 1 } },
  { id: 'dust-500', visible: true, group: '工坊', tier: 'silver', title: '银河铸币厂', desc: '累计凝结获得 680 点星尘', stat: 'stardustEarned', goal: 680, reward: { tickets: 3 } },
  { id: 'shop-1', group: '工坊', tier: 'bronze', title: '工坊常客', desc: '在星尘工坊累计兑换 2 次物品', stat: 'shopPurchases', goal: 2, reward: { stardust: 20 } },
  { id: 'shop-10', visible: true, group: '工坊', tier: 'silver', title: '工坊贵宾', desc: '在星尘工坊累计兑换 15 次物品', stat: 'shopPurchases', goal: 15, reward: { buff: 'regret', amount: 1 } },
  { id: 'wish-1', group: '心愿', tier: 'silver', title: '心愿回响', desc: '首次抽中自己在典藏册定轨的心愿卡', stat: 'wishesFulfilled', goal: 1, reward: { stardust: 45 } },
  { id: 'soft-3', group: '保底', tier: 'silver', title: '保底也是缘', desc: '累计触发 3 次小保底', stat: 'softPityCount', goal: 3, reward: { tickets: 1 } },
  { id: 'hard-1', group: '保底', tier: 'gold', title: '终于等到你', desc: '触发 1 次大保底', stat: 'hardPityCount', goal: 1, reward: { buff: 'selector', amount: 1 } },

  // ---- 好运分享与好友羁绊 (4) ----
  { id: 'share-1', group: '分享', tier: 'bronze', title: '欧气传递者', desc: '首次将今日获得的好运 Buff 分享给好友', stat: 'luckShared', goal: 1, reward: { tickets: 1 } },
  { id: 'share-4', group: '分享', tier: 'silver', title: '月度锦鲤使者', desc: '累计向好友分享 4 次好运 Buff', stat: 'luckShared', goal: 4, reward: { buff: 'luck', amount: 2 } },
  { id: 'redeem-1', group: '分享', tier: 'bronze', title: '礼轻情意重', desc: '首次激活好友分享来的好运 Buff', stat: 'luckRedeemed', goal: 1, reward: { stardust: 30 } },
  { id: 'redeem-5', group: '分享', tier: 'gold', title: '挚友星辉', desc: '累计激活 5 次好友分享的好运 Buff', stat: 'luckRedeemed', goal: 5, reward: { buff: 'selector', amount: 1 } },

  // ---- 隐藏奇遇与互动彩蛋 (6) ----
  { id: 'fav-1', group: '羁绊', tier: 'bronze', title: '本命缔结', desc: '在 3D 赏卡展台选定 1 张本命守护卡', stat: 'hasFavorite', goal: 1, reward: { stardust: 25 } },
  { id: 'shake-10', visible: true, group: '奇遇', tier: 'bronze', title: '玄学摇包手', desc: '在拆包前累计摇包听声验包 12 次，永久解锁摇包粒子光效提示', stat: 'shakeCount', goal: 12, reward: { stardust: 20, unlock: 'shakeParticles' } },
  { id: 'sound-quiz-1', group: '奇遇', tier: 'bronze', title: '初识声纹', desc: '在「听声鉴卡」声纹试音室累计完成 2 次盲听鉴卡', stat: 'soundQuizPlayed', goal: 2, reward: { stardust: 25 } },
  { id: 'sound-quiz-3', visible: true, group: '奇遇', tier: 'silver', title: '金耳鉴卡师', desc: '在「听声鉴卡」累计精准命中 3 次最高稀有度，永久解锁摇包粒子光效提示', stat: 'soundQuizCorrect', goal: 3, reward: { stardust: 40, unlock: 'shakeParticles' } },
  { id: 'sound-quiz-10', group: '奇遇', tier: 'gold', title: '绝对音感宗师', desc: '在「听声鉴卡」累计精准命中 10 次最高稀有度', stat: 'soundQuizCorrect', goal: 10, reward: { buff: 'god', amount: 1 } },
  { id: 'gallery-flip-5', group: '奇遇', tier: 'bronze', title: '星盘鉴背师', desc: '在 3D 赏卡展台翻转查看卡背 8 次', stat: 'galleryFlips', goal: 8, reward: { stardust: 20 } },
  { id: 'theme-switch-1', group: '奇遇', tier: 'bronze', title: '光影摄影师', desc: '切换 3 次暗房聚光与白昼展台灯光，感受不同折射质感', stat: 'themeSwitches', goal: 3, reward: { stardust: 15 } },
  { id: 'night-owl-1', group: '奇遇', tier: 'silver', title: '午夜拆包人', desc: '在凌晨 00:00 ~ 04:59 的静谧深夜拆开一包卡', stat: 'nightPulls', goal: 1, reward: { buff: 'luck', amount: 1 } },
  { id: 'early-bird-1', group: '奇遇', tier: 'silver', title: '破晓第一束光', desc: '在清晨 05:00 ~ 08:59 拆开清晨第一包卡', stat: 'morningPulls', goal: 1, reward: { tickets: 1 } },

  // ---- 节日限定奇遇 (6，全部为隐藏成就) ----
  { id: 'fest-any-1', group: '节日', tier: 'bronze', title: '佳节星礼', desc: '在任意传统或现代节日当天拆开一包补充包', stat: 'festivalPulls', goal: 1, reward: { tickets: 1 } },
  { id: 'fest-spring', group: '节日', tier: 'gold', title: '岁序迎春', desc: '在元旦、春节或元宵佳节期间拆开一包补充包', stat: 'festSpring', goal: 1, reward: { buff: 'luck', amount: 1 } },
  { id: 'fest-valentine', group: '节日', tier: 'silver', title: '玫瑰星语', desc: '在情人节或七夕佳节期间拆开一包补充包', stat: 'festLove', goal: 1, reward: { stardust: 45 } },
  { id: 'fest-midautumn', group: '节日', tier: 'silver', title: '月下拾星', desc: '在端午或中秋佳节期间拆开一包补充包', stat: 'festMoon', goal: 1, reward: { tickets: 2 } },
  { id: 'fest-winter', group: '节日', tier: 'gold', title: '霜夜礼赞', desc: '在万圣夜、冬至或圣诞佳节期间拆开一包补充包', stat: 'festWinter', goal: 1, reward: { buff: 'regret', amount: 1 } },
  { id: 'fest-all-3', group: '节日', tier: 'aurora', title: '四季巡礼', desc: '在 3 个不同的节日中都留下过拆包足迹', stat: 'distinctFestivals', goal: 3, reward: { buff: 'god', amount: 1 } },
  { id: 'oracle-3', group: '奇遇', tier: 'bronze', title: '星盘问卜', desc: '通过隐藏成就星盘占卜探寻过 3 条线索', stat: 'oracleUsed', goal: 3, reward: { stardust: 25 } },
  { id: 'box-shopkeeper', group: '奇遇', tier: 'silver', title: '卡店玄学大师', desc: '在卡包盒反复挑包摇包验包，触发老板催促彩蛋', stat: 'shopkeeperNags', goal: 1, reward: { stardust: 35 } },
  { id: 'shopkeeper-strike-1', group: '奇遇', tier: 'silver', title: '把老板气到打烊', desc: '在卡包盒反复摇包把卡牌店老板气到宣布今日歇业', stat: 'shopkeeperStrikes', goal: 1, reward: { stardust: 30 } },
  { id: 'shopkeeper-reopen-1', group: '奇遇', tier: 'silver', title: '一杯麦茶泯恩仇', desc: '消耗星尘哄好生气的卡牌店老板重新开张', stat: 'shopkeeperReopens', goal: 1, reward: { buff: 'luck', amount: 1 } },
  { id: 'box-expand-1', group: '收藏', tier: 'gold', title: '藏盒掌柜', desc: '首次使用典藏扩盒令为任意 IP 卡包盒扩容槽位', stat: 'boxExpansions', goal: 1, reward: { tickets: 2 } },

  // ---- 品相鉴定与社交展馆 (6) ----
  { id: 'grade-sss-1', featureFlag: 'gradingAndAlchemy', visible: true, group: '鉴定', tier: 'gold', title: '满评金标', desc: '获得首张 10 金标或 10★ 黑金无瑕评级卡牌', stat: 'sssCards', goal: 1, reward: { tickets: 2 } },
  { id: 'grade-blackgold-1', featureFlag: 'gradingAndAlchemy', group: '鉴定', tier: 'aurora', title: '黑金典范', desc: '获得一张磨损度 ≤0.10% 的「10★ 黑金无瑕」评级卡牌', stat: 'blackGoldCards', goal: 1, reward: { buff: 'god', amount: 1 } },
  { id: 'wear-relic-1', featureFlag: 'gradingAndAlchemy', group: '鉴定', tier: 'silver', title: '千年旧日遗物', desc: '获得一张「R10 千年遗物」或吉祥靓号磨损卡', stat: 'relicOrLuckyCards', goal: 1, reward: { stardust: 45 } },
  { id: 'polish-1', featureFlag: 'gradingAndAlchemy', visible: true, group: '鉴定', tier: 'bronze', title: '匠心养护师', desc: '在 3D 展台累计完成 2 次「品相养护」，改善心仪卡牌的品相等级', stat: 'cardPolishes', goal: 2, reward: { stardust: 25 } },
  { id: 'polish-5', featureFlag: 'gradingAndAlchemy', group: '鉴定', tier: 'silver', title: '光影修护大师', desc: '累计完成 10 次卡牌品相养护或大师精修', stat: 'cardPolishes', goal: 10, reward: { tickets: 2 } },
  { id: 'social-showcase-1', featureFlag: 'socialHub', visible: true, group: '社交', tier: 'bronze', title: '镇馆开张', desc: '在「藏友展馆」陈列镇馆展品或给好友展柜沾欧气累计 2 次', stat: 'socialInteractions', goal: 2, reward: { stardust: 30 } },
];

const _gradingRuntimeState = {
  gradingUnlocked: false,
  socialUnlocked: false,
};

export function isGradingGlobalEnabled() {
  const gs = GAME_CONFIG.features?.gradingSystem;
  if (gs && typeof gs.enabled === 'boolean') {
    return Boolean(gs.enabled && GAME_CONFIG.features?.gradingAndAlchemy !== false);
  }
  return Boolean(GAME_CONFIG.features?.gradingAndAlchemy);
}

export function setGradingGlobalEnabled(enabled) {
  const flag = Boolean(enabled);
  GAME_CONFIG.features.gradingAndAlchemy = flag;
  if (GAME_CONFIG.features.gradingSystem) {
    GAME_CONFIG.features.gradingSystem.enabled = flag;
  }
}

export function isGradingUnlockedForProfile(profile) {
  if (!isGradingGlobalEnabled()) return false;
  const gs = GAME_CONFIG.features?.gradingSystem;
  if (gs?.unlockMode === 'always') return true;
  if (!profile) return false;
  if (profile.unlocks?.grading) return true;
  const minDays = Math.max(1, Number(gs?.unlockCriteria?.minLoginDays) || 2);
  const minPacks = Math.max(1, Number(gs?.unlockCriteria?.minPacksOpened) || 3);
  return (Number(profile.stats?.loginDays) || 0) >= minDays || (Number(profile.stats?.packsOpened) || 0) >= minPacks;
}

export function isSocialHubUnlockedForProfile(profile) {
  if (!isGradingGlobalEnabled()) return false;
  const gs = GAME_CONFIG.features?.gradingSystem;
  if (gs && gs.enableSocialHub === false) return false;
  if (gs?.unlockMode === 'always') return true;
  if (!profile) return false;
  if (profile.unlocks?.socialHub) return true;
  const minDays = Math.max(1, Number(gs?.socialUnlockCriteria?.minLoginDays) || 3);
  const minPacks = Math.max(1, Number(gs?.socialUnlockCriteria?.minPacksOpened) || 5);
  return (Number(profile.stats?.loginDays) || 0) >= minDays || (Number(profile.stats?.packsOpened) || 0) >= minPacks;
}

export function setGradingRuntimeState({ gradingUnlocked = false, socialUnlocked = false } = {}) {
  _gradingRuntimeState.gradingUnlocked = Boolean(gradingUnlocked);
  _gradingRuntimeState.socialUnlocked = Boolean(socialUnlocked);
}

export function isGradingAlchemyEnabled() {
  return Boolean(isGradingGlobalEnabled() && _gradingRuntimeState.gradingUnlocked);
}

export function isWearShaderActive() {
  return Boolean(
    isGradingAlchemyEnabled() &&
    GAME_CONFIG.features?.gradingSystem?.enableWearShader !== false
  );
}

export function isPolishCareEnabled() {
  return Boolean(
    isGradingAlchemyEnabled() &&
    GAME_CONFIG.features?.gradingSystem?.enablePolishCare !== false
  );
}

export function isSlabPosterEnabled() {
  return Boolean(
    isGradingAlchemyEnabled() &&
    GAME_CONFIG.features?.gradingSystem?.enableSlabPoster !== false
  );
}

export function isSocialHubActive() {
  return Boolean(
    isGradingGlobalEnabled() &&
    GAME_CONFIG.features?.gradingSystem?.enableSocialHub !== false &&
    _gradingRuntimeState.socialUnlocked
  );
}

export function isFeatureFlagActive(flag, profile = null) {
  if (!flag) return true;
  if (flag === 'gradingAndAlchemy' || flag === 'grading') {
    return profile ? isGradingUnlockedForProfile(profile) : isGradingAlchemyEnabled();
  }
  if (flag === 'socialHub') {
    return profile ? isSocialHubUnlockedForProfile(profile) : isSocialHubActive();
  }
  return Boolean(GAME_CONFIG.features?.[flag]);
}

export function getActiveAchievements(profile = null) {
  return ACHIEVEMENTS.filter((a) => !a.featureFlag || isFeatureFlagActive(a.featureFlag, profile));
}

/** 道具显示元数据（搭配 src/ui/icons.js 矢量图标渲染） */
export const BUFF_META = {
  luck: {
    iconKey: 'luck',
    name: '幸运加持',
    short: '幸运',
    desc: '启用后下一包高阶稀有与鎏金/秘藏概率大幅提升',
  },
  wish: {
    iconKey: 'wish',
    name: '心愿定轨符',
    short: '心愿',
    desc: '消耗 1 张在典藏册锁定未收录卡牌，抽中同阶时 60% 优先命中（抽中后完成消耗）',
  },
  regret: {
    iconKey: 'regret',
    name: '后悔卡',
    short: '后悔',
    desc: '拆包后可在结算界面撤销当前卡包并免费重抽',
  },
  selector: {
    iconKey: 'selector',
    name: '自选契约',
    short: '自选',
    desc: '前往典藏册任选一张未收录卡牌立即点亮（最高秘藏）',
  },
  god: {
    iconKey: 'god',
    name: '欧皇包',
    short: '欧皇',
    desc: '将当前卡包直接升级为全高罕至尊全闪包',
  },
  boxExpand: {
    iconKey: 'boxExpand',
    name: '典藏扩盒令',
    short: '扩盒',
    desc: '为指定 IP 卡包盒永久扩容 1 个可选槽位（上限 5 包）',
  },
};

/** 隐藏成就的诗意神秘线索（用于星尘占卜提示玩法，不直接剧透标题与精准数值） */
const HIDDEN_HINT_BY_ID = {
  'fest-any-1': '当人间张灯结彩、历法标出佳节之日，撕开一包铝箔或许会有意外回响。',
  'fest-spring': '旧岁辞去、烟火升空或花灯初上之时，来展台迎取新年第一道星光。',
  'fest-valentine': '在玫瑰与鹊桥相会的浪漫之日拆包，星光会记住这份悸动。',
  'fest-midautumn': '粽香或满月悬空的团圆佳节里，别忘了拆开一包典藏纪念。',
  'fest-winter': '南瓜灯、长夜冬至或冬日铃铛响起时，寒夜展台藏着一份礼赞。',
  'fest-all-3': '跨越三个不同的佳节归来拆包，四季流转将为你加冕。',
  'night-owl-1': '当城市沉入午夜零点至黎明前的寂静，独自点亮展台撕开一包。',
  'early-bird-1': '赶在晨曦微露的清晨时分拆开今日第一包，捕捉破晓之光。',
  'shake-10': '拆包前别急着撕开，多晃动几次卡包听听里面的金属回响，还可解锁粒子光效提示。',
  'sound-quiz-1': '听完老板的提示后，走进后屋的「声纹试音室」闭眼盲听一次神秘试音包。',
  'sound-quiz-10': '日复一日在试音室凝神分辨每一道微叩、晶响与天籁，终将炼就绝对音感。',
  'gallery-flip-5': '在 3D 赏卡展台细细端详时，试着把卡片翻到星盘背面多看几次。',
  'theme-switch-1': '试试切换右上角的暗房与白昼展台灯光，看看全息折射的不同面貌。',
  'fav-1': '在 3D 赏卡展台选出一张最让你心动的卡片，将它设为本命守护。',
  'double-high-1': '好运爆发的瞬间，同一包铝箔中同时绽放出两道以上鎏金光芒。',
  'double-high-5': '双黄并非偶遇——反复迎来一包多道高罕光芒的欧皇时刻。',
  'high-2': '欧气连成线：接连数日都抽中鎏金或更高阶的珍稀典藏。',
  'high-5': '连续多日高罕不断，仿佛整个星盘都在偏爱你。',
  'god-1': '传说中五张皆为高罕的至尊全闪包，终将在某次拆包中降临。',
  'live-1': '当卡面不再静止、流淌起极光动态画面时，你便触碰到了最高阶的奇迹。',
  'live-3': '集齐数张极光动态实况卡，奏响属于你的流彩三重奏。',
  'sublimate-1': '进入 3D 赏卡展台，用星尘亲手为心仪的卡片镀上永久异画闪膜。',
  'sublimate-5': '在 3D 展台反复雕琢镀膜工艺，成为真正的首席异画工匠。',
  'prism-5': '留意那些闪耀着碎冰钻石火彩的「棱镜星尘」异画卡。',
  'wish-1': '先在典藏册为心仪的角色点亮星轨心愿，再亲手把她抽回家。',
  'share-1': '把今日获得的幸运 Buff 传递给好友，好运在流转中加倍。',
  'share-4': '持续把每周一次的好运祝福送给身边的伙伴。',
  'redeem-1': '打开好友送来的好运口令，在收件箱里激活这份跨越屏幕的祝福。',
  'redeem-5': '多次接收并激活挚友赠予的好运 Buff，见证羁绊星辉。',
  'oracle-3': '在成就圣殿里多次轻点星盘占卜，窥探更多隐藏星象。',
  'multi-ip-2': '切换不同系列的卡包，在多个世界线里留下你的收藏足迹。',
  'multi-ip-4': '踏遍展台收录的每一个卡包系列，成为真正的全馆巡礼者。',
  'complete-1': '将某一个系列的每一张图鉴尽数点亮，达成完美典藏。',
  'box-shopkeeper': '解锁卡包盒后别急着撕开，试着在盒里反复换包、摇包验包，老板也许会坐不住。',
  'shopkeeper-strike-1': '据说卡店老板的耐心也是有尽头的——要是你一包都不撕、光顾着疯狂摇个没完……',
  'shopkeeper-reopen-1': '不小心把卡店老板气到打烊也别慌，带着星尘诚恳赔个礼，说不定还能听见老板心软的新语音。',
  'box-expand-1': '获得稀世「典藏扩盒令」后，挑选你最偏爱的 IP 卡盒进行首次扩容。',
  'grade-blackgold-1': '极致的零点一以内磨损，或是请店老板施展每周一次的大师精修，方能触碰黑金十阶。',
  'wear-relic-1': '完美并非唯一奇珍——留意那些磨损逼近 100% 的千年遗物，或是定格在吉祥百分比的靓号卡。',
  'polish-5': '在 3D 赏卡展台点击顶部评级徽章，细心养护你最心仪的典藏卡牌。',
};

const HIDDEN_HINT_BY_GROUP = {
  '拆包': '持续撕开更多补充包，铝箔深处还藏着更高的拆包里程碑。',
  '签到': '保持每日回访或连续签到，时光会为长情的收藏家准备惊喜。',
  '玩具': '多用手机轻触实体 NFC 玩具，让掌心的共鸣不断累积。',
  '稀有': '追寻更高阶的 HOLO、ULTRA 或 SECRET 典藏，稀有度终将回应你的坚持。',
  '欧气': '等待欧气爆发的高光瞬间，连击与奇迹往往不期而遇。',
  '异画': '探索逆闪与棱镜异画闪膜，发现不同镀膜工艺的魅力。',
  '收藏': '不断扩充你的典藏图鉴，让馆藏规模迈向全新高度。',
  '工坊': '在星尘工坊多多凝结与兑换，总会收获意外奖赏。',
  '鉴定': '细看每张卡的数字品相标与磨损度，极致的黑金无瑕与沧桑遗物皆有奇遇。',
  '社交': '去藏友展馆陈列你的镇馆展品，或与好友互相沾欧气、帮擦卡。',
  '保底': '即便运气偶有起伏，保底机制也会在关键时刻为你托底。',
  '分享': '和好友互相传递每周的好运 Buff，共同解锁羁绊奖励。',
  '节日': '在特别的佳节之日回到展台拆包，会触发限定节日彩蛋。',
  '奇遇': '多探索展台上的小交互、不同时段与灯光细节，惊喜就藏在角落。',
};

export function getAchievementHint(ach) {
  if (!ach) return '';
  return HIDDEN_HINT_BY_ID[ach.id] || HIDDEN_HINT_BY_GROUP[ach.group] || '在展台的日常探索与拆包中，达成某种特别条件即可触发。';
}
