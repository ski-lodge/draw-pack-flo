/**
 * 卡牌店老板动态交互台词库（严格绑定卡包盒 3 天解锁后生态）
 * 涵盖：第 3 天初解锁见面礼、断签回归、佳节问候、时段寒暄、上包/历史战绩点评、
 *       好友 Buff 引荐八卦、随机心情好送礼、偷偷剧透卡盒/秘密、连摇催促、打烊罢工与星尘赔礼复工
 */

export const SHOPKEEPER_CONFIG = {
  /** 连续摇包/换包达到此阈值触发老板发火打烊（当日未重开过时） */
  strikeThreshold: 16,
  /** 当日已花星尘赔礼重开后，老板耐心提高，仅循环打趣不再二次封店 */
  reopenedLoopStart: 18,
  /** 星尘赔礼重开标准费用（余额不足时降级为诚恳道歉，永不软锁） */
  reopenDustCost: 20,
  /** 离线回归赠礼门槛（天） */
  comebackGiftDays: 5,
  /** 连黑心疼安慰门槛（连续未出鎏金及以上包数） */
  dryStreakComfortAt: 4,
};

export const DAY3_UNLOCK_DIALOGUE = {
  id: 'day3-unlock-gift',
  mood: 'gift',
  badge: '熟客礼',
  text: '哟呵，这孩子第三天来了，快来快来，送你一包！卡包盒摆上柜台了，教你一招——拆前先点右边摇包听声验手感，后屋的【听声鉴卡】试音室也一并为你开放啦！',
  voiceText: '哟呵，这孩子第三天来了，快来快来，送你一包！摇包听声和听声鉴卡都给你解锁啦！',
};

export const FESTIVAL_GREETINGS = {
  spring_festival: {
    id: 'fest-spring',
    text: '新春大吉！刚贴好春联你就推门进来了，来来来，老板给你包份新春开运茶水礼，今年保准包弹出金！',
  },
  lantern_festival: {
    id: 'fest-lantern',
    text: '元宵节快乐！锅里热乎的汤圆刚出锅，拆包前先沾沾团圆喜气，说不定今天能摸出双黄！',
  },
  new_year: {
    id: 'fest-newyear',
    text: '新年好呀！新的一年第一批卡盒刚开封，头彩留给最先来的熟客～',
  },
  valentine: {
    id: 'fest-valentine',
    text: '今天玫瑰花香都飘进卡店啦！要不要替自己或重要的人拆一包带着星光的纪念卡？',
  },
  qixi: {
    id: 'fest-qixi',
    text: '七夕星河亮着呢！今晚店里全息箔的反光都格外温柔，来试试今晚的缘分吧～',
  },
  dragon_boat: {
    id: 'fest-dragonboat',
    text: '端午安康！柜台角挂了艾草香囊，听说今天拆包特别容易「高粽」高罕卡哟！',
  },
  mid_autumn: {
    id: 'fest-midautumn',
    text: '中秋快乐！月亮圆得像枚鎏金徽章，切了块月饼放柜台上，边歇脚边挑一包吧！',
  },
  halloween: {
    id: 'fest-halloween',
    text: '不给糖就捣蛋？哈哈，老板不给糖，倒是给今晚来的客人准备了份小惊喜～',
  },
  winter_solstice: {
    id: 'fest-solstice',
    text: '冬至天冷，快进屋暖和暖和！刚沏好热麦茶，寒夜里最容易出极光大卡了！',
  },
  christmas: {
    id: 'fest-christmas',
    text: '圣诞快乐！门上铃铛叮当响，老板提前在卡盒里藏了圣诞好运，拆一包看看圣诞老人偏不偏心你！',
  },
  default: {
    id: 'fest-generic',
    text: '今天过节店里喜气洋洋的，快进来挑两包沾沾节日欧气！',
  },
};

export const COMEBACK_GREETINGS = {
  oneDay: [
    { id: 'cb-1a', text: '昨天店里没见着你，我还以为你跑别家卡店去了呢～今天手气攒足了吧？' },
    { id: 'cb-1b', text: '哟，歇了一天回来啦？隔天拆包玄学可是出了名的稳，快试试手！' },
  ],
  fewDays: [
    { id: 'cb-2a', text: '好几天没见着{title}啦！你常挑的那盒我一直替你留着位子呢，快摸两包找找手感！' },
    { id: 'cb-2b', text: '一晃 {days} 天没露面，柜台上的小风铃都想你了～今天准备拆哪个系列？' },
  ],
  longAway: [
    { id: 'cb-5a', text: '稀客稀客！都 {days} 天没见着{title}了，回来就是缘分，老板先送你点星尘当重逢茶水费！' },
    { id: 'cb-5b', text: '哟，终于回来逛卡店啦！这 {days} 天店里新货我都替你留着呢，拿好老板这份回店小礼！' },
  ],
};

export const TIME_GREETINGS = {
  lateNight: [
    { id: 'tm-ln1', text: '都凌晨 {hour} 点了还不睡呀{title}？偷偷摸黑拆卡最有仪式感对吧，嘘，聚光灯给你留着～' },
    { id: 'tm-ln2', text: '深夜场开门！这个点店里安静得能听见铝箔呼吸，最适合赌一手深夜奇迹！' },
  ],
  earlyMorning: [
    { id: 'tm-em1', text: '大清早头一个推门进来的{title}！刚把卷帘门拉起来，早起的藏家最容易摸到头彩～' },
    { id: 'tm-em2', text: '早安呀！晨光刚洒到柜台上，新拆开的一盒货还带着露水气呢，先来一包提提神？' },
  ],
  morning: [
    { id: 'tm-m1', text: '上午好呀{title}！刚把卡盒码得整整齐齐，精神头正好，挑一包顺眼的试试？' },
    { id: 'tm-m2', text: '欢迎光临！上午店里光线透亮，正好适合细细欣赏闪膜折射呢～' },
  ],
  noon: [
    { id: 'tm-n1', text: '午休摸鱼溜过来拆两包呀{title}？刚冰好的麦茶在手边，坐下慢慢挑不着急！' },
    { id: 'tm-n2', text: '中午好！吃完午饭顺手来一包消消食，说不定下午干活都带欧气呢～' },
  ],
  afternoon: [
    { id: 'tm-a1', text: '下午茶时间到！卡店里放着舒缓音乐，挑包验包最解压不过啦～' },
    { id: 'tm-a2', text: '午后懒洋洋的，要不要拆一包高罕金光把瞌睡虫直接轰跑？' },
  ],
  evening: [
    { id: 'tm-e1', text: '傍晚顺路拐来卡店转一圈啦{title}？忙了一天辛苦咯，撕开铝箔的脆响最治愈了！' },
    { id: 'tm-e2', text: '夕阳刚落，店里暗房聚光刚好亮起来，这个钟点出金率玄学上可是黄金档！' },
  ],
  night: [
    { id: 'tm-nt1', text: '晚上好呀{title}！睡前例行拆一包，给今天画个闪闪发光的句号对吧～' },
    { id: 'tm-nt2', text: '夜色正好，进来坐坐吧！晚上安安静静摇包听声，挑卡最准了。' },
  ],
};

export const HISTORY_LINES = {
  afterGodOrLive: [
    { id: 'hi-god1', text: '我可还记得你上回摸出【{card}】时那一声欢呼呢！今天还打算继续封神？' },
    { id: 'hi-god2', text: '上次那张【{card}】直接把咱们小店招牌都照亮了，{title}今天手还热着吧！' },
  ],
  afterUltra: [
    { id: 'hi-u1', text: '上回那张鎏金【{card}】差点晃花我老花眼，趁热打铁再来一包？' },
    { id: 'hi-u2', text: '上次手感那么顺，摸出【{card}】还意犹未尽吧？今天卡盒我刚补过新货！' },
  ],
  dryStreak: [
    { id: 'hi-dry1', text: '我看你最近连着 {dry} 包手气有点闷啊……别灰心，保底越攒越厚，老板给你吹口仙气！' },
    { id: 'hi-dry2', text: '连黑 {dry} 包最考验心态啦，不过行话讲「黑到极处必爆金」，这包稳住！' },
  ],
  nearPity: [
    { id: 'hi-pity1', text: '偷偷瞄了眼你的出货账本，离保底就差最后 {left} 包啦！今天可千万盯紧咯～' },
    { id: 'hi-pity2', text: '算算账本，再拆 {left} 包保底光芒就压不住了，快把顺眼那包挑出来吧！' },
  ],
  nearComplete: [
    { id: 'hi-comp1', text: '你这本【{pack}】图鉴都收了 {pct}% 啦，镇店典藏都要被你搬空咯！' },
    { id: 'hi-comp2', text: '【{pack}】只差最后几张就满图鉴了，记得在图鉴里挂上心愿单定轨呀！' },
  ],
  afterPastStrike: [
    { id: 'hi-str1', text: '欢迎回来呀{title}！今天可别再把卡包摇冒烟了啊，上次我拉卷帘门腰都酸了哈哈～' },
    { id: 'hi-str2', text: '哟，咱们大名鼎鼎的「摇包狂魔」又来啦？放心，今天我提前喝了降火茶！' },
  ],
};

export const FRIEND_GOSSIP_LINES = {
  withCard: [
    { id: 'fg-c1', text: '哟，你是「{friend}」介绍过来的吧？听说他前阵子刚摸出【{card}】，在群里嘚瑟了好半天呢，快沾沾欧气！' },
    { id: 'fg-c2', text: '「{friend}」推荐来的熟人呀！听说他最近刚出了【{card}】，特意把这份好运分你一份！' },
  ],
  white: [
    { id: 'fg-w1', text: '你是「{friend}」介绍过来的吧？听说他最近抽卡脸白得发亮，赶紧借着他的好运 Buff 冲一包！' },
    { id: 'fg-w2', text: '哦～「{friend}」把今日欧气转给你啦？那家伙最近手气红得发紫，趁热打铁别浪费！' },
  ],
  black: [
    { id: 'fg-b1', text: '你是「{friend}」介绍过来的吧？哈哈听说他最近抽卡脸黑得不行，把欧气全留给你啦！' },
    { id: 'fg-b2', text: '收到了「{friend}」的好运口令呀？偷偷告诉你，他最近净吃保底了，看来全店的金光都往你这儿跑咯！' },
  ],
};

export const MOOD_GIFT_LINES = [
  { id: 'mg-1', text: '老板我今天心情好，看{title}顺眼，顺手送你一份【{reward}】！别客气，拿去玩！' },
  { id: 'mg-2', text: '今天店里阳光正好、账本也顺心，老板请客——这份【{reward}】直接塞你背包啦！' },
  { id: 'mg-3', text: '哈哈，看你这么照顾小店生意，老板今天大方一回，送你【{reward}】，祝下包必闪！' },
];

export const SECRET_TIP_LINES = {
  boxHigh: [
    { id: 'sec-bh1', text: '偷偷告诉你，我刚才码盒时掂了掂分量，第 {slot} 包沉甸甸的，八成藏着好货……嘘，别声张！' },
    { id: 'sec-bh2', text: '凑近点——偷偷告诉你，第 {slot} 包刚才在柜台灯下反光不太一样，老板赌一杯麦茶里面有惊喜！' },
  ],
  boxGod: [
    { id: 'sec-bg1', text: '嘘！！偷偷告诉你，第 {slot} 包我拿手里的时候都在微微发烫，该不会是传说里的全闪包吧？！' },
  ],
  boxMild: [
    { id: 'sec-bm1', text: '偷偷告诉你，这批货里目前手感最顺的是第 {slot} 包；要是都不合眼缘，拆掉一包就会补新货进来哦～' },
  ],
  clueSecret: [
    { id: 'sec-cl1', text: '偷偷告诉你个卡店秘闻（不算你占卜次数哦）：「{hint}」——试试看会有惊喜！' },
  ],
  craftTip: [
    { id: 'sec-ct1', text: '偷偷告诉你，进 3D 赏卡展台点右上角调参图标，能把喜欢的卡镀成逆闪或棱镜星尘，还能翻背面看隐藏纹章哦！' },
    { id: 'sec-ct2', text: '偷偷告诉你，抽卡前把最想要的未收录卡在图鉴点亮「心愿」，抽到同阶时有 60% 几率直接偏爱她呢！' },
  ],
};

export const CASUAL_CHAT_LINES = [
  { id: 'ch-1', text: '慢慢挑慢慢摇，听听里面的金属清脆声——不过别摇过头把老板摇急眼了哈哈～' },
  { id: 'ch-2', text: '今天店里放的这首曲子配拆包挺有感觉吧？右上角随时可以单独调音乐和音效音量哦。' },
  { id: 'ch-3', text: '咱家店主打一个童叟无欺，保底透明、绝不称重！全凭{title}的直觉与羁绊！' },
  { id: 'ch-4', text: '听说连续不同节日来小店打卡，墙上的隐藏成就徽章会悄悄点亮一整套呢～' },
  { id: 'ch-5', text: '有空也多去 3D 展台转转卡片嘛，白天和暗房两套灯光下，全息折射完全是两种风景！' },
  { id: 'ch-6', text: '要是摸出重复卡也别皱眉，会自动凝成星尘，攒够了去工坊换扩盒令或欧皇包可香啦！' },
];

export const STRIKE_CLOSE_LINES = [
  {
    id: 'strike-1',
    text: '摇摇摇，怎么还在摇！铝箔都要给你搓出火星子啦！这生意我不做了，今天打烊歇业！',
    voiceText: '摇摇摇，怎么还在摇！这生意我不做了，今天打烊！',
  },
  {
    id: 'strike-2',
    text: '够啦够啦！半天光摇不撕，后面藏家都要投诉了！拉卷帘门，今日歇业，除非你拿星尘赔礼道歉！',
    voiceText: '够啦够啦，这生意我不做了，今天打烊歇业！',
  },
];

export const CLOSED_REJECT_LINES = [
  '说了今天打烊不做生意啦！除非你掏点星尘诚恳赔个礼，我再考虑拉不拉卷帘门！',
  '哼，卷帘门都拉下来了还戳卡包呢？拿点星尘给老板买杯降火茶才重新营业！',
  '本店今日因「过度摇包」临时歇业中～想继续拆包，先点下面赔礼哄好老板吧！',
];

export const REOPEN_DIALOGUES = [
  {
    id: 'reopen-1',
    text: '咳咳……看在你这么有诚意（还有亮闪闪的星尘）份上，卷帘门给你重新拉开！下不为例，快挑一包！',
    voiceText: '哼，看在你这么有诚意的份上，重新开张！下不为例啊！',
  },
  {
    id: 'reopen-2',
    text: '行吧行吧，气消了！风铃重新挂上，本店恢复营业——刚才气归气，祝你这包直接爆金转运！',
    voiceText: '行吧行吧，气消了，本店恢复营业，快挑一包吧！',
  },
  {
    id: 'reopen-3',
    text: '哈哈算你懂事！收下这杯星尘赔礼茶，卷帘门拉开咯～这回可得痛快撕一包让我瞧瞧！',
    voiceText: '哈哈算你懂事，卷帘门拉开咯，快撕一包瞧瞧！',
  },
];

export const REOPEN_LOOP_LINES = [
  '都收了你星尘重新开张了，行行行今天随你摇个够，别把聚光灯摇灭就行哈哈～',
  '又开始玄学摇包啦？没事，刚才喝了你的赔礼茶，今天老板脾气好着呢！',
];

let remoteShopkeeperLines = [];

const FACTORY_DAY3 = JSON.parse(JSON.stringify(DAY3_UNLOCK_DIALOGUE));
const FACTORY_FESTIVALS = JSON.parse(JSON.stringify(FESTIVAL_GREETINGS));
const FACTORY_COMEBACK = JSON.parse(JSON.stringify(COMEBACK_GREETINGS));
const FACTORY_TIME = JSON.parse(JSON.stringify(TIME_GREETINGS));
const FACTORY_HISTORY = JSON.parse(JSON.stringify(HISTORY_LINES));
const FACTORY_FRIEND_GOSSIP = JSON.parse(JSON.stringify(FRIEND_GOSSIP_LINES));
const FACTORY_MOOD_GIFTS = JSON.parse(JSON.stringify(MOOD_GIFT_LINES));
const FACTORY_SECRETS = JSON.parse(JSON.stringify(SECRET_TIP_LINES));
const FACTORY_CASUAL = JSON.parse(JSON.stringify(CASUAL_CHAT_LINES));
const FACTORY_STRIKE = JSON.parse(JSON.stringify(STRIKE_CLOSE_LINES));
const FACTORY_CLOSED = [...CLOSED_REJECT_LINES];
const FACTORY_REOPEN = JSON.parse(JSON.stringify(REOPEN_DIALOGUES));
const FACTORY_REOPEN_LOOP = [...REOPEN_LOOP_LINES];

function applyOverridesToArray(target, factoryArr, overrideMap, keyPrefix = null) {
  const next = [];
  for (let i = 0; i < factoryArr.length; i++) {
    const raw = factoryArr[i];
    const isString = typeof raw === 'string';
    const bKey = isString ? `${keyPrefix}-${i + 1}` : raw.id;
    const ov = bKey ? overrideMap.get(bKey) : null;
    if (ov && ov.enabled === false) continue;
    if (isString) {
      next.push(ov && ov.text ? ov.text : raw);
    } else {
      next.push(ov && ov.text ? { ...raw, text: ov.text } : { ...raw });
    }
  }
  target.length = 0;
  // 若全部内置台词都被停用，保留原数组第 1 条兜底避免运行时空引用异常
  if (next.length === 0 && factoryArr.length > 0) {
    target.push(typeof factoryArr[0] === 'string' ? factoryArr[0] : { ...factoryArr[0] });
  } else {
    target.push(...next);
  }
}

function applyOverridesToMapOfArrays(targetMap, factoryMap, overrideMap) {
  for (const key of Object.keys(factoryMap)) {
    if (!Array.isArray(targetMap[key])) targetMap[key] = [];
    applyOverridesToArray(targetMap[key], factoryMap[key], overrideMap);
  }
}

/**
 * 同步后台热更新的店老板语录、节日问候、好友专属定向彩蛋及内置台词热覆盖/禁用状态
 */
export function applyRemoteShopkeeperLines(lines = [], overrides = []) {
  if (!Array.isArray(lines)) {
    remoteShopkeeperLines = [];
  } else {
    remoteShopkeeperLines = lines
      .filter((item) => item && typeof item.text === 'string' && item.text.trim())
      .map((item) => ({
        id: `remote-${item.id || Math.random().toString(36).slice(2, 8)}`,
        rawId: String(item.id || ''),
        category: String(item.category || 'greeting'),
        title: String(item.title || '').trim(),
        text: String(item.text || '').trim(),
        minAffinity: Math.max(0, Number(item.minAffinity) || 0),
        isPersonal: Boolean(item.isPersonal),
      }));
  }

  const ovMap = new Map();
  if (Array.isArray(overrides)) {
    for (const ov of overrides) {
      if (ov && ov.builtinKey) {
        ovMap.set(String(ov.builtinKey), {
          text: typeof ov.text === 'string' && ov.text.trim() ? ov.text.trim() : '',
          enabled: ov.enabled !== false,
        });
      }
    }
  }

  // 1. 第 3 天见面礼
  const d3Ov = ovMap.get(FACTORY_DAY3.id);
  DAY3_UNLOCK_DIALOGUE.text = d3Ov && d3Ov.text ? d3Ov.text : FACTORY_DAY3.text;
  // 2. 节日问候 Map
  for (const fk of Object.keys(FACTORY_FESTIVALS)) {
    const fBase = FACTORY_FESTIVALS[fk];
    const fOv = ovMap.get(fBase.id);
    FESTIVAL_GREETINGS[fk] = fOv && fOv.text ? { ...fBase, text: fOv.text } : { ...fBase };
  }
  // 3. 其余分组数组
  applyOverridesToMapOfArrays(COMEBACK_GREETINGS, FACTORY_COMEBACK, ovMap);
  applyOverridesToMapOfArrays(TIME_GREETINGS, FACTORY_TIME, ovMap);
  applyOverridesToMapOfArrays(HISTORY_LINES, FACTORY_HISTORY, ovMap);
  applyOverridesToMapOfArrays(FRIEND_GOSSIP_LINES, FACTORY_FRIEND_GOSSIP, ovMap);
  applyOverridesToArray(MOOD_GIFT_LINES, FACTORY_MOOD_GIFTS, ovMap);
  applyOverridesToMapOfArrays(SECRET_TIP_LINES, FACTORY_SECRETS, ovMap);
  applyOverridesToArray(CASUAL_CHAT_LINES, FACTORY_CASUAL, ovMap);
  applyOverridesToArray(STRIKE_CLOSE_LINES, FACTORY_STRIKE, ovMap);
  applyOverridesToArray(CLOSED_REJECT_LINES, FACTORY_CLOSED, ovMap, 'closed');
  applyOverridesToArray(REOPEN_DIALOGUES, FACTORY_REOPEN, ovMap);
  applyOverridesToArray(REOPEN_LOOP_LINES, FACTORY_REOPEN_LOOP, ovMap, 'reopen-loop');
}

export function getRemoteShopkeeperLines(categories = null, affinityPoints = 0) {
  const aff = Math.max(0, Number(affinityPoints) || 0);
  const allow = Array.isArray(categories) && categories.length > 0 ? new Set(categories) : null;
  return remoteShopkeeperLines.filter(
    (line) => line.minAffinity <= aff && (!allow || allow.has(line.category))
  );
}

/**
 * 获取当前生效的定向个人彩蛋或后台配置的节日专属问候（个人定向彩蛋优先级最高）
 */
export function getRemoteSpecialGreetings(affinityPoints = 0) {
  const aff = Math.max(0, Number(affinityPoints) || 0);
  const specials = remoteShopkeeperLines.filter(
    (line) => line.minAffinity <= aff && (line.isPersonal || line.category === 'personal' || line.category === 'festival')
  );
  return specials.sort((a, b) => Number(b.isPersonal) - Number(a.isPersonal));
}
