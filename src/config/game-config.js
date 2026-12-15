/**
 * 游戏规则与文案总配置（所有数值、概率、签语、赠礼信笺都可以直接改，保存即生效）
 * ---------------------------------------------------------------------------
 * 小白提示：这里只放「数字和文案」，不放复杂代码。后续你想改给朋友的赠礼留言、
 * 每日补给数量、保底次数、星尘价格或签语文案，只需要改这个文件。
 */

export const GAME_CONFIG = {
  /** 时区：用于判断「今天 / 昨天」，保证 0 点准时刷新每日补给 */
  timeZone: 'Asia/Shanghai',

  /** 是否显示开发调试按钮（默认仅本地开发显示，正式打包上线自动隐藏） */
  debugTools: import.meta.env.DEV,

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
    /** 卡包库存上限（当天不拆会自动存着，上限 20 包） */
    maxStock: 20,
    /** 几天没上线时，是否自动补发错过的每日补给（仍受 20 包上限限制） */
    backfillMissedDays: true,
  },

  /* ---------------- 3. 保底与心愿定轨规则（每个卡包系列独立计数） ---------------- */
  pity: {
    /** 小保底：连续 N 包没出「超稀有 ULTRA 及以上」，第 N 包必出 ULTRA 及以上 */
    soft: { threshold: 5, minRarity: 'ultra', label: '小保底' },
    /** 大保底：连续 N 包没出「本系列最高阶（含 LIVE 则必出 LIVE，否则 SECRET）」，第 N 包必出 */
    hard: { threshold: 15, label: '大保底' },
  },

  /** 心愿单定轨：在典藏册选定 1 张心愿卡后，当抽中该稀有度时，有 60% 概率优先出你的心愿卡 */
  wish: {
    rateUpChance: 0.60,
  },

  /** 自然触发欧皇全闪包的概率（0.03 = 3%） */
  naturalGodPackChance: 0.03,

  /* ---------------- 4. 重复卡转化「星尘」与星尘工坊兑换 ---------------- */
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
    foilUpgradeCost: 150,
    /** 星尘工坊可兑换道具列表 */
    shopItems: [
      { id: 'shop-ticket', cost: 25, type: 'ticket', amount: 1, iconKey: 'pack', title: '补充包 +1', desc: '凝结星尘，兑换 1 个未拆封补充包' },
      { id: 'shop-luck', cost: 40, type: 'buff', buff: 'luck', amount: 1, iconKey: 'luck', title: '幸运加持', desc: '下一包高罕出货权重提升至约 2.8 倍' },
      { id: 'shop-regret', cost: 55, type: 'buff', buff: 'regret', amount: 1, iconKey: 'regret', title: '后悔卡', desc: '对当包结果不满意时，可撤销并免费重拆' },
      { id: 'shop-selector', cost: 110, type: 'buff', buff: 'selector', amount: 1, iconKey: 'selector', title: '自选典藏契约', desc: '在典藏册任选 1 张未拥有卡（至高 SECRET）直接收录' },
      { id: 'shop-god', cost: 200, type: 'buff', buff: 'god', amount: 1, iconKey: 'god', title: '欧皇全闪包', desc: '独立装填 1 包五张全高罕的至尊欧皇包' },
    ],
  },

  /* ---------------- 5. 每日第一次通过 NFC 碰一碰的随机奖励 ---------------- */
  nfc: {
    tagKeys: [],
    rewards: [
      { id: 'ticket1', weight: 32, type: 'ticket', amount: 1, iconKey: 'pack', title: '卡包补给 +1', desc: '实体玩具共鸣，额外获得 1 个补充包' },
      { id: 'ticket2', weight: 10, type: 'ticket', amount: 2, iconKey: 'pack', title: '双倍补给 +2', desc: '强力共鸣！额外获得 2 个补充包' },
      { id: 'luck', weight: 22, type: 'buff', buff: 'luck', amount: 1, iconKey: 'luck', title: '幸运加持', desc: '下一包高罕与异画出现概率大幅提升' },
      { id: 'stardust35', weight: 12, type: 'stardust', amount: 35, iconKey: 'stardust', title: '璀璨星尘 +35', desc: '可在星尘工坊兑换自选卡、卡包或异画升华' },
      { id: 'regret', weight: 12, type: 'buff', buff: 'regret', amount: 1, iconKey: 'regret', title: '时光后悔卡', desc: '对某一包结果不满意时，可一键回退整包重抽' },
      { id: 'selector', weight: 8, type: 'buff', buff: 'selector', amount: 1, iconKey: 'selector', title: '自选典藏契约', desc: '在典藏册里任选 1 张心仪角色直接收录' },
      { id: 'god', weight: 4, type: 'buff', buff: 'god', amount: 1, iconKey: 'god', title: '至尊欧皇包', desc: '不消耗普通库存，直接开启一包全闪高罕包' },
    ],
  },

  /** 自选卡最高可选稀有度（rank：1 普通 … 5 秘藏，6 LIVE） */
  selectorMaxRank: 5,

  /* ---------------- 6. 每天第一包的「今日鎏金签语」（共 24 支暖心正向吉签） ---------------- */
  fortunes: {
    legend: [
      { seal: '极光上上签', text: '今天运气爆棚！想做的事，放手去做吧。', todo: '宜：推进一件酝酿已久的计划 · 把好运分给喜欢的人' },
      { seal: '星冕特吉签', text: '群星正朝你眨眼，今天许下的心愿格外容易生根发芽。', todo: '宜：大胆表达心意 · 吃一顿平时舍不得的大餐' },
      { seal: '天选流光签', text: '欧气满溢的一天，连路边的微风都在替你鼓掌。', todo: '宜：拍照记录生活 · 尝试一件新鲜有趣的小事' },
      { seal: '鎏金神迹签', text: '万分之一的光芒落在了你手心，今天你就是主角。', todo: '宜：奖励自己一份礼物 · 带着好心情出门走走' },
      { seal: '破晓极昼签', text: '好运像刚撕开的彩虹光流一样挡都挡不住！', todo: '宜：听一首燃曲 · 把棘手的小任务一口气搞定' },
      { seal: '星穹满愿签', text: '所念皆有回响，今天会遇到让你嘴角上扬的瞬间。', todo: '宜：和朋友分享趣事 · 留心身边的温柔细节' },
    ],
    great: [
      { seal: '晴风上吉签', text: '今天手气很棒，适合主动联系一位好久不见的朋友。', todo: '宜：发一条问候消息 · 点一杯加冰或温热的招牌饮品' },
      { seal: '金辉吉庆签', text: '好运正在路上，今天适合做点有意义的事。', todo: '宜：读几页书或看一部好片 · 为自己鼓个掌' },
      { seal: '晨星明朗签', text: '金色光芒已经亮起，今天的努力都会变成看得见的收获。', todo: '宜：专注完成一件小目标 · 傍晚去吹吹晚风' },
      { seal: '暖阳顺遂签', text: '诸事顺心的一天，连等红绿灯都会刚刚好。', todo: '宜：穿一件喜欢的衣服 · 吃一块香甜的点心' },
      { seal: '苍月澄明签', text: '像在草地上偶遇盛开的苍月草，惊喜就在转角等你。', todo: '宜：散步放空十分钟 · 听一张舒缓的歌单' },
      { seal: '流金喜乐签', text: '状态在线、灵感充沛，今天做什么都会很顺手！', todo: '宜：动手整理桌面 · 记录一个突然冒出来的好点子' },
    ],
    good: [
      { seal: '微光小吉签', text: '平稳就是福气，今天适合按自己的节奏慢慢来。', todo: '宜：泡一杯热茶或咖啡 · 不赶时间地吃顿好饭' },
      { seal: '林间清风签', text: '小小的闪光也值得开心，生活本就是由温柔碎片拼成的。', todo: '宜：伸个懒腰深呼吸 · 抬头看看今天的云' },
      { seal: '花径怡然签', text: '今天适合整理房间或相册，好运会从干净的角落冒出来。', todo: '宜：断舍离一件旧物 · 给桌面换个顺眼的摆设' },
      { seal: '琥珀温润签', text: '不疾不徐刚刚好，今天没有需要焦虑的事。', todo: '宜：听雨声或白噪音 · 准点下班/收工休息' },
      { seal: '银羽轻盈签', text: '像旅途中安静的午后茶歇，松弛感会带来意想不到的好心情。', todo: '宜：少看一会儿手机 · 发呆充电五分钟' },
      { seal: '翠影常安签', text: '步履轻快、心绪澄澈，今天也是稳稳向前的一天。', todo: '宜：吃点清爽的水果 · 给自己一句肯定' },
    ],
    calm: [
      { seal: '蓄力安宁签', text: '今天的运气不在这里，在其他地方，去现实里发现它吧。', todo: '宜：留心生活中的小确幸 · 也许晚饭会有意外惊喜' },
      { seal: '静夜守望签', text: '卡池正在悄悄为你蓄力，真正的大惊喜留在了更重要的时刻。', todo: '宜：早点洗漱休息 · 把精力留给重要的人和事' },
      { seal: '篝火微暖签', text: '就算没有满天烟花，篝火旁安静的夜晚也同样珍贵。', todo: '宜：早睡半小时 · 盖好被子做个好梦' },
      { seal: '霜林潜光签', text: '保底进度又往前迈了一步，所有的等待都在铺垫下一次闪耀。', todo: '宜：喝杯温水润润嗓子 · 明天再来碰碰运气' },
      { seal: '云端小憩签', text: '把这包平淡留在卡桌，把今天的好运全部带进生活里。', todo: '宜：放下紧绷的神经 · 奖励自己一段完全自由的时间' },
      { seal: '星轨蓄能签', text: '旅途总有平缓的路段，走过它，前面就是漫天星河。', todo: '宜：听一首治愈的老歌 · 对镜子里的自己笑一下' },
    ],
  },
};

/* ---------------- 7. 六阶稀有度与闪膜光学图鉴说明（用于「等级说明」展板） ---------------- */
export const RARITY_CODEX = [
  {
    rarity: 'live',
    tierCode: 'TIER VI · 极光实况神迹',
    cnName: '动态实况极光卡',
    enName: 'LIVE RARE',
    color: '#00f5d4',
    rateDesc: '命中槽约 3.2% · 欧皇包约 72% · 大保底（15包）必出',
    craftDesc: '原生帧级动态画面（GIF / 循环实况）+ 三棱极光对旋流彩 + 液态极光呼吸钻边 + 4 环极光爆发与 8 音阶天籁和弦。',
    dustDesc: '重复转化：+100 星尘',
  },
  {
    rarity: 'secret',
    tierCode: 'TIER V · 秘藏全幅精装',
    cnName: '秘藏全幅典藏卡',
    enName: 'SECRET RARE',
    color: '#ff66dc',
    rateDesc: '命中槽约 11.5% · 欧皇包保底 · 无 LIVE 系列大保底必出',
    craftDesc: '无框全幅精雕原画直出 + 双向对旋激光星芒 + 亮部人像护眼光学（不泛白遮挡原画）+ 粉青双色悬念呼吸卡背。',
    dustDesc: '重复转化：+60 星尘',
  },
  {
    rarity: 'ultra',
    tierCode: 'TIER IV · 鎏金超稀有',
    cnName: '皇家鎏金超稀有卡',
    enName: 'ULTRA RARE',
    color: '#ffbe2e',
    rateDesc: '命中槽约 31.3%（第4槽另有 8%）· 小保底（5包）必出此阶或更高',
    craftDesc: '香槟金/铂金拉丝日冕暗纹卡框 + 放射状鎏金光束 + 青铜浮雕铭牌 + 双环金芒冲击波与舞台微震。',
    dustDesc: '重复转化：+30 星尘',
  },
  {
    rarity: 'holo',
    tierCode: 'TIER III · 全息虹彩',
    cnName: '全息棱镜闪卡',
    enName: 'HOLO RARE',
    color: '#3ad8ff',
    rateDesc: '命中槽基础保底（约 54%）· 前4槽亦有概率惊喜升阶',
    craftDesc: '几何棱镜晶格卡框 + 112° 倾角随动宝石级彩虹光谱折射 + 双尺度微晶星尘细闪 + 哑光高可读铭牌保护。',
    dustDesc: '重复转化：+12 星尘',
  },
  {
    rarity: 'rare',
    tierCode: 'TIER II · 星轨稀有',
    cnName: '星轨微光稀有卡',
    enName: 'RARE',
    color: '#9b8cff',
    rateDesc: '第4槽基础保底（约 68%）· 前3槽约 23%~26%',
    craftDesc: '深色星盘弧线暗纹金属框 + 克制柔光薄膜偏振折射 + 未翻开时透出紫晶悬念微光。',
    dustDesc: '重复转化：+5 星尘',
  },
  {
    rarity: 'common',
    tierCode: 'TIER I · 旅途常驻',
    cnName: '旅途记忆典藏卡',
    enName: 'COMMON',
    color: '#b4c3dc',
    rateDesc: '每包前3槽基础产出（若附带异画闪膜则升级为手动悬念翻牌）',
    craftDesc: '温润亚麻织纹典藏边框 + 画窗内轻盈微星尘点缀 + 落定自动翻开，记录旅途中的静谧日常瞬间。',
    dustDesc: '重复转化：+2 星尘',
  },
];

export const CRAFT_CODEX = [
  {
    title: '逆闪异画（Reverse Foil）',
    badge: '异画闪膜 · 约 12%~28%',
    desc: '任意等级卡牌均有机会附带「逆闪异画」印记，全息折射增益提升并激活双重亚克力清漆流光；亦可在 3D 赏卡展台用星尘永久点亮。',
  },
  {
    title: '棱镜星尘（Prism Stardust）',
    badge: '高阶异画 · 约 12%~28%',
    desc: '高密度微晶星尘颗粒与多角度虹彩叠加，随手指/鼠标倾角产生璀璨的钻石火彩闪烁；重复抽中异画卡可多得 50% 星尘。',
  },
  {
    title: '双档保底 & 心愿定轨',
    badge: '5包小保底 · 15包大保底 · 60%定轨',
    desc: '每个卡包系列独立累计：5 包必出 ULTRA 及以上，15 包必出该系列最高阶（LIVE/SECRET）；在典藏册给未拥有卡点亮「心愿」后，同阶出货时享 60% 定向优先率。',
  },
];

/* ---------------- 8. 五阶藏家头衔晋升体系 ---------------- */
export const COLLECTOR_RANKS = [
  { level: 1, minScore: 0, title: '微光旅人', en: 'Glimmer Wayfarer', desc: '踏入全息典藏馆的起点' },
  { level: 2, minScore: 22, title: '寻星学徒', en: 'Starlight Apprentice', desc: '渐入佳境的卡牌收集者' },
  { level: 3, minScore: 55, title: '秘银典藏家', en: 'Mithril Archivist', desc: '深谙全息光影的资深藏家' },
  { level: 4, minScore: 100, title: '极光守望者', en: 'Aurora Warden', desc: '见证无数金芒与极光的欧气行者' },
  { level: 5, minScore: 155, title: '千年秘典宗师', en: 'Sovereign Grandmaster', desc: '执掌全馆星辉传奇的最高荣誉' },
];

/* ---------------- 9. 本命守护卡分时段陪伴寄语 ---------------- */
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

/* ---------------- 10. 18 项里程碑成就列表 ---------------- */
export const ACHIEVEMENTS = [
  { id: 'login-3', group: '签到', title: '初来乍到', desc: '连续签到 3 天', stat: 'maxLoginStreak', goal: 3, reward: { tickets: 1 } },
  { id: 'login-7', group: '签到', title: '一周之约', desc: '连续签到 7 天', stat: 'maxLoginStreak', goal: 7, reward: { tickets: 2 } },
  { id: 'login-30', group: '签到', title: '月光常伴', desc: '连续签到 30 天', stat: 'maxLoginStreak', goal: 30, reward: { tickets: 5 } },
  { id: 'nfc-1', group: '玩具', title: '第一次触碰', desc: '用手机碰一碰实体玩具进入游戏', stat: 'nfcDays', goal: 1, reward: { tickets: 1 } },
  { id: 'nfc-7', group: '玩具', title: '形影不离', desc: '累计 7 天碰一碰实体玩具', stat: 'nfcDays', goal: 7, reward: { buff: 'luck', amount: 1 } },
  { id: 'packs-10', group: '拆包', title: '拆包新手', desc: '累计拆开 10 包补充包', stat: 'packsOpened', goal: 10, reward: { tickets: 1 } },
  { id: 'packs-50', group: '拆包', title: '拆包达人', desc: '累计拆开 50 包补充包', stat: 'packsOpened', goal: 50, reward: { tickets: 3 } },
  { id: 'packs-100', group: '拆包', title: '百包传说', desc: '累计拆开 100 包补充包', stat: 'packsOpened', goal: 100, reward: { buff: 'god', amount: 1 } },
  { id: 'high-2', group: '欧气', title: '好运连连', desc: '连续 2 天抽到 ULTRA 及以上高罕卡', stat: 'maxHighStreak', goal: 2, reward: { buff: 'regret', amount: 1 } },
  { id: 'high-5', group: '欧气', title: '天选之人', desc: '连续 5 天抽到 ULTRA 及以上高罕卡', stat: 'maxHighStreak', goal: 5, reward: { buff: 'luck', amount: 2 } },
  { id: 'live-1', group: '欧气', title: '极光降临', desc: '首次抽到 Tier-6 LIVE 动态实况卡', stat: 'liveHits', goal: 1, reward: { tickets: 2 } },
  { id: 'wish-1', group: '心愿', title: '心愿回响', desc: '首次抽中自己在典藏册定轨的心愿卡', stat: 'wishesFulfilled', goal: 1, reward: { stardust: 45 } },
  { id: 'fav-1', group: '羁绊', title: '本命缔结', desc: '在 3D 赏卡展台选定 1 张本命守护卡', stat: 'hasFavorite', goal: 1, reward: { stardust: 25 } },
  { id: 'dust-100', group: '工坊', title: '星尘炼金', desc: '累计凝结获得 100 点星尘', stat: 'stardustEarned', goal: 100, reward: { buff: 'luck', amount: 1 } },
  { id: 'soft-3', group: '保底', title: '保底也是缘', desc: '累计触发 3 次小保底', stat: 'softPityCount', goal: 3, reward: { tickets: 1 } },
  { id: 'hard-1', group: '保底', title: '终于等到你', desc: '触发 1 次大保底', stat: 'hardPityCount', goal: 1, reward: { buff: 'selector', amount: 1 } },
  { id: 'multi-ip-2', group: '探索', title: '跨界旅人', desc: '在至少 2 个不同卡包系列中收录卡牌', stat: 'packsExplored', goal: 2, reward: { tickets: 1 } },
  { id: 'complete-1', group: '收藏', title: '集齐一套', desc: '任意一个卡包系列收集率达到 100%', stat: 'completedSets', goal: 1, reward: { buff: 'god', amount: 1 } },
];

/** 道具显示元数据（搭配 src/ui/icons.js 矢量图标渲染） */
export const BUFF_META = {
  luck: { iconKey: 'luck', name: '幸运加持', short: '幸运' },
  regret: { iconKey: 'regret', name: '后悔卡', short: '后悔' },
  selector: { iconKey: 'selector', name: '自选契约', short: '自选' },
  god: { iconKey: 'god', name: '欧皇包', short: '欧皇' },
};
