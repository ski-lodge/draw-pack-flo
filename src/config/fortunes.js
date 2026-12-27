/**
 * PRISM 每日命运签语库（8 大特色签类 · 共 100 支原创正向签语）
 * - 每种签类均配有专属特效主色、辅色、印章称谓与日历格同步光效标识
 * - 100% 向后兼容旧存档中的 legend / great / good / calm 四个历史分类
 */

export const FORTUNE_TIER_ORDER = [
  'aurora',
  'legend',
  'miracle',
  'great',
  'serendipity',
  'good',
  'dawn',
  'calm',
];

export const FORTUNE_TIERS = {
  aurora: {
    key: 'aurora',
    label: '极光神签',
    shortLabel: '极光',
    grade: 'SSS',
    color: '#00f5d4',
    accent: '#ff66dc',
    glow: 'rgba(0, 245, 212, 0.48)',
    desc: '天选流彩 · 欧皇极光降临',
  },
  legend: {
    key: 'legend',
    label: '鎏金上上签',
    shortLabel: '上上',
    grade: 'SS',
    color: '#ffd454',
    accent: '#ff9d2e',
    glow: 'rgba(255, 212, 84, 0.46)',
    desc: '日冕金辉 · 万事顺遂高光',
  },
  miracle: {
    key: 'miracle',
    label: '星云奇遇签',
    shortLabel: '奇遇',
    grade: 'S',
    color: '#c084fc',
    accent: '#6366f1',
    glow: 'rgba(192, 132, 252, 0.44)',
    desc: '异画星芒 · 意外惊喜降临',
  },
  great: {
    key: 'great',
    label: '翡翠上吉签',
    shortLabel: '上吉',
    grade: 'A+',
    color: '#34d399',
    accent: '#6ee7b7',
    glow: 'rgba(52, 211, 153, 0.42)',
    desc: '苍翠明朗 · 收获如约而至',
  },
  serendipity: {
    key: 'serendipity',
    label: '绯樱福缘签',
    shortLabel: '福缘',
    grade: 'A',
    color: '#ff7eb3',
    accent: '#ffb86c',
    glow: 'rgba(255, 126, 179, 0.42)',
    desc: '良缘花信 · 温柔善意相逢',
  },
  good: {
    key: 'good',
    label: '晴空朗吉签',
    shortLabel: '中吉',
    grade: 'B+',
    color: '#38bdf8',
    accent: '#818cf8',
    glow: 'rgba(56, 189, 248, 0.40)',
    desc: '澄空微风 · 轻快舒展前行',
  },
  dawn: {
    key: 'dawn',
    label: '破晓转运签',
    shortLabel: '转运',
    grade: 'B',
    color: '#fb923c',
    accent: '#facc15',
    glow: 'rgba(251, 146, 60, 0.40)',
    desc: '晨曦破云 · 好运正在蓄势',
  },
  calm: {
    key: 'calm',
    label: '月银静谧签',
    shortLabel: '安宁',
    grade: 'C',
    color: '#94a3b8',
    accent: '#cbd5e1',
    glow: 'rgba(148, 163, 184, 0.36)',
    desc: '月华休整 · 积蓄下一次闪耀',
  },
};

export const FORTUNE_CATALOG = {
  /* ==================== 1. 极光神签 aurora (12 支) ==================== */
  aurora: [
    { id: 'f-au-01', seal: '极光神迹签', omen: '极光青 · 星芒', text: '今天运气彻底爆棚！心中酝酿已久的想法，放手去追吧。', todo: '宜：推进一件重要决定 · 把这份欧气分给喜欢的人' },
    { id: 'f-au-02', seal: '星穹满愿签', omen: '虹彩白 · 满愿', text: '群星正顺着你的轨迹排成直线，所念皆有回响。', todo: '宜：大胆许下新愿望 · 吃一顿平时舍不得的大餐' },
    { id: 'f-au-03', seal: '苍月极昼签', omen: '冰晶青 · 花海', text: '像在永夜雪原邂逅整片极光与花田，奇迹今天偏爱你。', todo: '宜：拍照留住今天的风景 · 给自己买一份小纪念' },
    { id: 'f-au-04', seal: '天选流光签', omen: '幻彩紫 · 闪耀', text: '欧气满溢的一天，连路过街角的微风都在替你喝彩。', todo: '宜：尝试一件新鲜有趣的事 · 记录脑海里的灵感' },
    { id: 'f-au-05', seal: '万象星冠签', omen: '星辰蓝 · 加冕', text: '万分之一的光芒稳稳落在你掌心，今天你就是绝对主角。', todo: '宜：穿出最自信的搭配 · 主动迎接一次新机会' },
    { id: 'f-au-06', seal: '虹桥破界签', omen: '棱镜虹 · 突破', text: '好运像撕开的彩虹光流一样势不可挡，瓶颈即将松动。', todo: '宜：攻克卡住许久的小难题 · 听一首燃曲提气' },
    { id: 'f-au-07', seal: '时穹映辉签', omen: '翡翠极光 · 澄明', text: '过去悄悄埋下的伏笔，正准备在今天开出灿烂的花。', todo: '宜：复盘阶段成果 · 给一路陪伴的朋友道声谢' },
    { id: 'f-au-08', seal: '银河倾瀑签', omen: '银青流光 · 丰盛', text: '意想不到的好消息正在向你奔来，请保持手机电量充足。', todo: '宜：留意未读消息与邀约 · 保持松弛微笑' },
    { id: 'f-au-09', seal: '无量空明签', omen: '深空青 · 洞察', text: '头脑前所未有地澄澈敏锐，复杂局面一眼就能看穿关键。', todo: '宜：整理长期规划 · 做一次干脆利落的取舍' },
    { id: 'f-au-10', seal: '火神圆舞签', omen: '炽焰金青 · 炽热', text: '满腔热忱与顶格好运共振，你迈出的每一步都自带光芒。', todo: '宜：全力投入热爱的爱好 · 运动流汗释放多巴胺' },
    { id: 'f-au-11', seal: '千年花信签', omen: '月白极光 · 永恒', text: '此刻的温柔与闪耀值得被长久珍藏，今天注定难忘。', todo: '宜：写几句日记留给未来的自己 · 享受慢时光' },
    { id: 'f-au-12', seal: '星海同频签', omen: '极光玫瑰 · 共鸣', text: '宇宙今天调到了与你完全一致的频道，心想事成概率拉满。', todo: '宜：分享好运 Buff 给好友 · 庆祝每一个小胜利' },
  ],

  /* ==================== 2. 鎏金上上签 legend (13 支) ==================== */
  legend: [
    { id: 'f-lg-01', seal: '星冕特吉签', omen: '皇家金 · 星冕', text: '金色光环已为你点亮，今天许下的心愿格外容易生根发芽。', todo: '宜：把待办清单里最重要的一件一口气做完' },
    { id: 'f-lg-02', seal: '鎏金凯旋签', omen: '日冕金 · 凯旋', text: '付出过的汗水正悄悄换算成耀眼回报，好戏即将开场。', todo: '宜：大方展示自己的作品 · 给自己点一杯招牌饮品' },
    { id: 'f-lg-03', seal: '辉光丰收签', omen: '琥珀金 · 丰盈', text: '财运与灵感双双在线，挑中的东西大概率物超所值。', todo: '宜：清点心愿单 · 入手一件提升幸福感的小物' },
    { id: 'f-lg-04', seal: '晨曦金殿签', omen: '香槟金 · 朗照', text: '从睁眼开始就顺风顺水，连等电梯和红绿灯都恰到好处。', todo: '宜：早起呼吸新鲜空气 · 用元气早餐开启一天' },
    { id: 'f-lg-05', seal: '赤阳耀世签', omen: '烈焰金 · 笃定', text: '气场全开、思路清晰，今天说出口的建议格外有说服力。', todo: '宜：勇敢表达观点 · 推进合作与沟通' },
    { id: 'f-lg-06', seal: '金箔鸿运签', omen: '古铜金 · 顺遂', text: '看似偶然的小插曲，转过弯竟会变成让你惊喜的礼物。', todo: '宜：换一条平时不常走的路散步 · 保持好奇心' },
    { id: 'f-lg-07', seal: '圣焰长明签', omen: '炽金橙 · 炽烈', text: '点燃心火的时刻到了！今天你的专注力能创造双倍效率。', todo: '宜：开启 45 分钟深度心流 · 完成后好好犒劳自己' },
    { id: 'f-lg-08', seal: '流金满匣签', omen: '耀金黄 · 珍藏', text: '手气滚烫如刚出炉的鎏金徽章，收藏运与人缘一同攀升。', todo: '宜：整理喜欢的收藏品 · 和同好畅聊热爱的作品' },
    { id: 'f-lg-09', seal: '天枢吉照签', omen: '星耀金 · 领航', text: '迷雾已散，前方的路标亮如白昼，放心按直觉选择即可。', todo: '宜：拍板一件犹豫已久的小决定 · 轻装出发' },
    { id: 'f-lg-10', seal: '金穗盈门签', omen: '麦浪金 · 满足', text: '平淡生活里藏着金闪闪的彩蛋，仔细看，它就在手边。', todo: '宜：品尝一道热腾腾的美食 · 对服务人员说声谢谢' },
    { id: 'f-lg-11', seal: '云霄摘星签', omen: '鎏金白 · 跃升', text: '今天适合把目标定高一点，你的上限远比自己以为的更高。', todo: '宜：学一个新技巧 · 挑战一次更高难度的任务' },
    { id: 'f-lg-12', seal: '璀璨加冕签', omen: '钻光金 · 荣光', text: '你认真生活的样子本身就闪闪发光，今天会被更多人看见。', todo: '宜：抬头挺胸微笑 · 坦然接受别人的赞美' },
    { id: 'f-lg-13', seal: '日轮圆满签', omen: '暖阳金 · 圆满', text: '诸多零散线索在今天拼成完整拼图，一切都刚刚好。', todo: '宜：给未收尾的小事画上句号 · 傍晚看一场日落' },
  ],

  /* ==================== 3. 星云奇遇签 miracle (13 支) ==================== */
  miracle: [
    { id: 'f-mr-01', seal: '星云奇遇签', omen: '星云紫 · 奇遇', text: '意料之外的彩蛋正在转角潜伏，保持开放的心去迎接它。', todo: '宜：逛一家没去过的小店 · 点一份盲盒风味饮品' },
    { id: 'f-mr-02', seal: '棱镜异画签', omen: '幻紫青 · 变奏', text: '换个角度看世界，原本普通的事物会折射出惊艳虹彩。', todo: '宜：用全新配色整理桌面 · 尝试反向思考难题' },
    { id: 'f-mr-03', seal: '秘境星轨签', omen: '紫晶蓝 · 探索', text: '灵感如同深夜划过的流星，随手记下来会成为宝藏。', todo: '宜：打开备忘录速记脑洞 · 看一部奇幻题材作品' },
    { id: 'f-mr-04', seal: '幻夜灵光签', omen: '靛蓝紫 · 灵犀', text: '直觉在今天精准得像装了雷达，跟着第一感觉走不会错。', todo: '宜：听从内心的微弱信号 · 避免过度纠结' },
    { id: 'f-mr-05', seal: '逆闪奇缘签', omen: '银紫流光 · 反转', text: '原本担心的小波折，反倒会阴差阳错引出更好的结局。', todo: '宜：遇事多笑一笑 · 给变化留出一点弹性空间' },
    { id: 'f-mr-06', seal: '星盘解谜签', omen: '秘银紫 · 洞察', text: '一个困扰你许久的小疑问，今天会在不经意间豁然开朗。', todo: '宜：翻翻旧书或笔记 · 和思维跳脱的朋友聊两句' },
    { id: 'f-mr-07', seal: '时空漂流签', omen: '幽影靛 · 重逢', text: '某首老歌、某段旧回忆或老朋友，会在今天温柔敲门。', todo: '宜：翻看相册里的快乐瞬间 · 给老友点个赞' },
    { id: 'f-mr-08', seal: '魔导秘典签', omen: '魔力紫 · 领悟', text: '寻找魔法的过程本身就充满惊喜，今天会学到有趣的新知。', todo: '宜：读一篇长文或科普 · 满足自己的好奇心' },
    { id: 'f-mr-09', seal: '紫微星动签', omen: '星辉紫 · 跃迁', text: '一次不经意的善举或随口分享，会带来奇妙的连锁好运。', todo: '宜：真诚夸奖身边人 · 分享一张喜欢的壁纸或歌单' },
    { id: 'f-mr-10', seal: '碎冰火彩签', omen: '钻紫青 · 惊艳', text: '细节里藏着惊艳时光的魔法，慢下来就能一眼捕捉。', todo: '宜：留意街边光影与植物 · 给自己冲一杯手冲饮品' },
    { id: 'f-mr-11', seal: '月下伏笔签', omen: '暮紫银 · 蓄势', text: '今天遇见的某个名字或灵感，会在未来悄悄派上大用场。', todo: '宜：收藏打动你的句子 · 保持温柔的敏锐度' },
    { id: 'f-mr-12', seal: '领域觉悟签', omen: '苍紫电 · 专注', text: '一旦进入自己的节奏，外界嘈杂都会自动退散。', todo: '宜：戴上耳机沉浸式做事 · 屏蔽无关信息干扰' },
    { id: 'f-mr-13', seal: '星穹彩蛋签', omen: '虹紫金 · 惊喜', text: '生活偶尔也会偷偷塞给你一张隐藏款，今天记得查收。', todo: '宜：检查口袋与抽屉 · 也许会翻出遗忘的小确幸' },
  ],

  /* ==================== 4. 翡翠上吉签 great (13 支) ==================== */
  great: [
    { id: 'f-gr-01', seal: '晴风上吉签', omen: '苍翠绿 · 晴风', text: '今天手气与状态都很棒，适合推进让你开心的正事。', todo: '宜：主动联系想见的人 · 点一杯清爽招牌饮品' },
    { id: 'f-gr-02', seal: '碧野花信签', omen: '新芽翠 · 生机', text: '像在微风草地上偶遇盛开的苍月草，美好正在悄悄发芽。', todo: '宜：去有绿植的地方走走 · 深呼吸放松肩颈' },
    { id: 'f-gr-03', seal: '金辉吉庆签', omen: '翠金光 · 喜悦', text: '好运正稳稳走在路上，今天的每一份认真都会有回应。', todo: '宜：读几页好书或看一集番剧 · 为自己鼓个掌' },
    { id: 'f-gr-04', seal: '晨星明朗签', omen: '薄荷青 · 明朗', text: '思路清爽、步伐轻快，原本觉得麻烦的事做起来意外顺手。', todo: '宜：先搞定最容易的 3 件小事 · 攒足顺滑惯性' },
    { id: 'f-gr-05', seal: '暖阳顺遂签', omen: '嫩叶绿 · 顺意', text: '诸事顺心的一天，节奏刚好、温度刚好、心情也刚刚好。', todo: '宜：穿一件舒适好看的衣服 · 吃块香甜的小点心' },
    { id: 'f-gr-06', seal: '流翠喜乐签', omen: '翡翠青 · 欢欣', text: '灵感像林间清泉源源不断，动手创造会有意外佳作。', todo: '宜：整理桌面或相册 · 记录突然冒出来的好点子' },
    { id: 'f-gr-07', seal: '森屿清辉签', omen: '松石绿 · 丰沛', text: '精力充沛且内心踏实，今天非常适宜做长期主义的积累。', todo: '宜：坚持一项好习惯 · 睡前给自己打个满分' },
    { id: 'f-gr-08', seal: '青岚得意签', omen: '青竹翠 · 畅快', text: '烦恼像薄雾见了阳光一样迅速消散，只剩下轻盈好心情。', todo: '宜：开窗通风晒太阳 · 听几首轻快节拍的音乐' },
    { id: 'f-gr-09', seal: '玉露呈祥签', omen: '琉璃碧 · 润泽', text: '你释放出的善意正悄悄绕回身边，今天会收获暖心反馈。', todo: '宜：请朋友喝杯小饮料 · 给家人发一句暖心问候' },
    { id: 'f-gr-10', seal: '星林佳音签', omen: '祖母绿 · 佳音', text: '期待已久的物流、回复或进展，今天很可能传来好消息。', todo: '宜：整理好迎接好消息的心情 · 保持从容微笑' },
    { id: 'f-gr-11', seal: '春风化雨签', omen: '青苹绿 · 和润', text: '沟通格外顺畅的一天，容易达成默契与双赢。', todo: '宜：温和表达需求 · 倾听对方的心声' },
    { id: 'f-gr-12', seal: '灵草常青签', omen: '苍兰翠 · 蓬勃', text: '身体与情绪都在稳步回血，充满向上生长的鲜活力量。', todo: '宜：吃一顿清爽均衡的饭菜 · 多喝几口温水' },
    { id: 'f-gr-13', seal: '翠影满载签', omen: '碧玉金 · 收获', text: '小步快跑也会收获满满，今天结束时你会为自己骄傲。', todo: '宜：盘点今日 3 件小成就 · 带着踏实入眠' },
  ],

  /* ==================== 5. 绯樱福缘签 serendipity (12 支) ==================== */
  serendipity: [
    { id: 'f-sr-01', seal: '绯樱结缘签', omen: '樱花粉 · 良缘', text: '今天的人际磁场格外温柔，很容易遇到合拍又暖心的人。', todo: '宜：主动发一句问候 · 和投缘的朋友约顿小聚' },
    { id: 'f-sr-02', seal: '桃华映笑签', omen: '蜜桃粉 · 欢笑', text: '今天至少会有一件让你忍不住嘴角上扬的小趣事发生。', todo: '宜：分享一个好笑的段子 · 把快乐传染给身边人' },
    { id: 'f-sr-03', seal: '玫瑰星语签', omen: '玫瑰金 · 心动', text: '温柔的细节最能打动人心，今天不妨把喜欢说出口。', todo: '宜：夸夸朋友今天的新变化 · 送出一份小祝福' },
    { id: 'f-sr-04', seal: '落霞甜梦签', omen: '晚霞粉 · 浪漫', text: '连傍晚的天空都在为你调色，生活自带一层电影滤镜。', todo: '宜：抬头看看黄昏晚霞 · 吃一口甜甜的水果或甜品' },
    { id: 'f-sr-05', seal: '羁绊同心签', omen: '绯红金 · 陪伴', text: '有人正悄悄惦记着你，你的存在本身就是别人的小幸运。', todo: '宜：翻翻聊天记录里的温暖对话 · 及时回应关心' },
    { id: 'f-sr-06', seal: '花瓣信笺签', omen: '粉雪白 · 情谊', text: '适合寄出思念与祝福的日子，每份真诚都会被好好珍藏。', todo: '宜：把好运 Buff 分享给好友 · 写一句走心祝福' },
    { id: 'f-sr-07', seal: '暖樱微醺签', omen: '珊瑚粉 · 惬意', text: '不必急着赶路，去感受那些柔软可爱的小瞬间吧。', todo: '宜：摸摸路边可爱的小猫小狗 · 买一束顺眼的小花' },
    { id: 'f-sr-08', seal: '初见倾心签', omen: '海棠粉 · 惊喜', text: '今天可能会邂逅一首单曲循环的新歌，或一部宝藏作品。', todo: '宜：随机点开推荐歌单 · 逛逛喜欢的创作者主页' },
    { id: 'f-sr-09', seal: '绮梦连心签', omen: '浅绛红 · 默契', text: '心有灵犀指数飙升，无需多言就能被懂你的人接住情绪。', todo: '宜：聊聊彼此最近的心事 · 一起吃顿热气腾腾的饭' },
    { id: 'f-sr-10', seal: '云霓织锦签', omen: '霞光粉 · 丰美', text: '审美力全开的一天，挑衣穿搭、拍照构图都自带美感。', todo: '宜：随手拍张好看的生活照 · 换一张治愈系壁纸' },
    { id: 'f-sr-11', seal: '蜜糖星尘签', omen: '莓果粉 · 甜蜜', text: '给生活加一勺刚刚好的甜度，疲惫就会立刻融化掉。', todo: '宜：奖励自己最爱的小零食 · 看几分钟轻松喜剧' },
    { id: 'f-sr-12', seal: '春樱满袖签', omen: '淡樱金 · 温柔', text: '温柔对待自己，世界也会回以加倍的柔和与偏爱。', todo: '宜：拒绝无谓的内耗 · 早点洗个热水澡放松身心' },
  ],

  /* ==================== 6. 晴空朗吉签 good (13 支) ==================== */
  good: [
    { id: 'f-gd-01', seal: '微光小吉签', omen: '晴空蓝 · 稳步', text: '平稳本身就是难得的福气，按自己舒服的节奏慢慢来就好。', todo: '宜：泡一杯热茶或咖啡 · 不赶时间地吃顿好饭' },
    { id: 'f-gd-02', seal: '苍岚轻风签', omen: '天青色 · 清爽', text: '小小的闪光也值得开心，生活本就是由温柔碎片拼成的。', todo: '宜：伸个懒腰深呼吸 · 抬头看看今天的云朵' },
    { id: 'f-gd-03', seal: '澄水明心签', omen: '冰川蓝 · 澄澈', text: '思绪像晴朗湖面般平静清晰，非常适合整理秩序与计划。', todo: '宜：断舍离一件旧物 · 给桌面换个整洁清爽的布局' },
    { id: 'f-gd-04', seal: '银羽轻盈签', omen: '蔚蓝白 · 松弛', text: '像旅途中安静的午后茶歇，松弛感会悄悄带来好心情。', todo: '宜：少刷一会儿碎片信息 · 闭眼发呆充电五分钟' },
    { id: 'f-gd-05', seal: '晴海漫步签', omen: '海盐蓝 · 舒展', text: '步履轻快、心情通透，今天也是稳稳向前迈进的一天。', todo: '宜：出门散步 15 分钟 · 吃点清脆多汁的水果' },
    { id: 'f-gd-06', seal: '云帆顺风签', omen: '钴蓝银 · 流畅', text: '虽无惊涛骇浪，却有一路微风相送，进度条悄悄涨了一截。', todo: '宜：顺手清理电脑/手机相册 · 备份重要资料' },
    { id: 'f-gd-07', seal: '青空拾羽签', omen: '雾霾蓝 · 恬淡', text: '不攀比、不焦虑，把今天的每一刻都过成自己的节奏。', todo: '宜：准点收工休息 · 听一张轻柔纯音乐歌单' },
    { id: 'f-gd-08', seal: '琉璃晴昼签', omen: '矢车菊蓝 · 明净', text: '光线透亮、心情明亮，适合给生活增添一点清爽仪式感。', todo: '宜：换洗干净的床单或杯具 · 擦亮眼镜与屏幕' },
    { id: 'f-gd-09', seal: '水色星尘签', omen: '浅湖蓝 · 润心', text: '哪怕只有一点点进步，也已经比昨天更靠近向往的自己。', todo: '宜：肯定今天做到的小事 · 不必对自己太严苛' },
    { id: 'f-gd-10', seal: '风铃清响签', omen: '风铃蓝 · 悦耳', text: '清脆的风铃声正提醒你：美好就藏在寻常烟火气里。', todo: '宜：打开窗听听自然声 · 喝一杯冰爽或温润的茶' },
    { id: 'f-gd-11', seal: '北境晴雪签', omen: '霜蓝白 · 纯净', text: '心无杂念时效率最高，今天适合把一件小事打磨到极致。', todo: '宜：专注做好手头一件事 · 享受纯粹的掌控感' },
    { id: 'f-gd-12', seal: '蓝调漫游签', omen: '宝石蓝 · 自在', text: '给自己留一点不被打扰的独处时光，灵魂会迅速满血。', todo: '宜：逛逛书店或听播客 · 享受自由自在的节奏' },
    { id: 'f-gd-13', seal: '碧空如洗签', omen: '晴蓝金 · 舒朗', text: '小小乌云已经飘走，接下来迎接你的是整片蔚蓝晴空。', todo: '宜：深吸一口气放下顾虑 · 轻快迎接明天' },
  ],

  /* ==================== 7. 破晓转运签 dawn (12 支) ==================== */
  dawn: [
    { id: 'f-dw-01', seal: '破晓转运签', omen: '朝霞橙 · 转机', text: '低谷已经悄悄翻篇，第一缕晨光正沿着地平线升起。', todo: '宜：甩掉昨天的包袱 · 用崭新心态开启下一局' },
    { id: 'f-dw-02', seal: '琥珀温润签', omen: '琥珀暖 · 回暖', text: '不疾不徐刚刚好，看似平缓的阶段正悄悄把好运推近。', todo: '宜：喝一杯热饮暖胃 · 给自己留一段缓坡期' },
    { id: 'f-dw-03', seal: '初阳蓄势签', omen: '日出橘 · 蓄势', text: '保底进度又扎实前进了一步，高光时刻已经在倒计时！', todo: '宜：保持耐心继续前进 · 明天再来展台试试手气' },
    { id: 'f-dw-04', seal: '微焰重燃签', omen: '暖橘红 · 复燃', text: '哪怕只是一点微弱火苗，也能在关键时刻照亮整片夜空。', todo: '宜：做一件 5 分钟就能启动的小行动 · 找回手感' },
    { id: 'f-dw-05', seal: '橘光破雾签', omen: '柑橘金 · 豁朗', text: '纠结的事很快就会水落石出，别被眼前的短暂迷雾吓到。', todo: '宜：把担心写在纸上逐条划掉 · 轻装上阵' },
    { id: 'f-dw-06', seal: '晨露微甜签', omen: '杏子橙 · 清新', text: '换个心情就像换个滤镜，转运往往从一个微笑开始。', todo: '宜：吃一颗橘子或柑橘风味食物 · 给自己打气' },
    { id: 'f-dw-07', seal: '星火待发签', omen: '绯焰橙 · 跃动', text: '能量正在悄悄充满，只需一个契机便能瞬间绽放耀眼光芒。', todo: '宜：做好前期准备 · 静待东风吹来' },
    { id: 'f-dw-08', seal: '暖风拂晓签', omen: '蜜桃橙 · 舒缓', text: '所有的迂回都不是白走，它正带你绕开暗礁奔向晴天。', todo: '宜：散散步活动筋骨 · 给肩膀做个拉伸放松' },
    { id: 'f-dw-09', seal: '金橘开运签', omen: '暖阳橘 · 开运', text: '把平淡留在卡桌，把双倍转运的好兆头带进今天的现实里！', todo: '宜：整理一下钱包或桌面 · 迎接新气象' },
    { id: 'f-dw-10', seal: '拂云见日签', omen: '赤霞金 · 拨云', text: '卡住的小事情马上迎来松动迹象，再坚持一小步就过关。', todo: '宜：再试一次之前放弃的小事 · 换个思路破局' },
    { id: 'f-dw-11', seal: '朝晖引路签', omen: '晨曦黄 · 方向', text: '方向对了就不怕路远，今天迈出的这一步格外有分量。', todo: '宜：列一个简短的明日计划 · 从容收尾今天' },
    { id: 'f-dw-12', seal: '燃灯守晓签', omen: '灯火暖 · 希望', text: '黑暗越深，破晓越近；你心里那盏灯一直都在稳稳亮着。', todo: '宜：点亮一盏温暖的台灯 · 好好吃顿热乎晚饭' },
  ],

  /* ==================== 8. 月银静谧签 calm (12 支) ==================== */
  calm: [
    { id: 'f-cm-01', seal: '蓄力安宁签', omen: '月光银 · 守恒', text: '今天的运气没留在卡包里，而是藏在现实生活中等你发现。', todo: '宜：留心日常里的小确幸 · 晚饭或许有意外美味' },
    { id: 'f-cm-02', seal: '静夜守望签', omen: '星霜银 · 积淀', text: '卡池正在悄悄为你蓄力，真正的大惊喜留给了更重要的时刻。', todo: '宜：早点洗漱休息 · 把精力留给值得的人和事' },
    { id: 'f-cm-03', seal: '篝火微暖签', omen: '灰蓝暖 · 慰藉', text: '就算没有满天烟花，篝火旁安静温暖的夜晚也同样珍贵。', todo: '宜：早睡半小时 · 盖好柔软被子做个好梦' },
    { id: 'f-cm-04', seal: '霜林潜光签', omen: '冷银青 · 潜龙', text: '每一次沉淀都在为下一次极光铺垫，静水流深自有力量。', todo: '宜：喝一杯温水润润嗓子 · 放松双眼远眺片刻' },
    { id: 'f-cm-05', seal: '云端小憩签', omen: '云雾白 · 休整', text: '允许自己今天什么宏伟目标都不追，痛痛快快歇一歇吧。', todo: '宜：放下紧绷神经 · 拥有一段完全自由的放空时光' },
    { id: 'f-cm-06', seal: '星轨蓄能签', omen: '月影蓝 · 充能', text: '漫长旅途总有平缓路段，走过它，前方就是整片星河。', todo: '宜：听一首治愈老歌 · 对镜子里的自己温柔笑一笑' },
    { id: 'f-cm-07', seal: '素月清辉签', omen: '珍珠白 · 宁静', text: '热闹属于世界，安宁属于你；内心笃定时便百邪不侵。', todo: '宜：关掉多余提醒 · 泡脚或敷片面膜宠爱自己' },
    { id: 'f-cm-08', seal: '枕星听雨签', omen: '雨雾银 · 疗愈', text: '像雨夜窗边的一盏热茶，安静本身就是最顶级的治愈。', todo: '宜：听听雨声或白噪音 · 读几页轻松散文' },
    { id: 'f-cm-09', seal: '慢旅记事签', omen: '亚麻银 · 留白', text: '不必事事追求轰烈，平平安安度过一天已是莫大幸运。', todo: '宜：细嚼慢咽吃顿家常菜 · 感受当下安稳' },
    { id: 'f-cm-10', seal: '月魄潜行签', omen: '深海银 · 内省', text: '把喧嚣调成静音，倾听内心的声音，你会更清楚想要什么。', todo: '宜：写下三件让你感到安心的事 · 睡前远离焦虑' },
    { id: 'f-cm-11', seal: '银松雪落签', omen: '冷杉灰 · 坚韧', text: '松柏在寒霜里悄悄扎根，待到春来便是最先披绿的风景。', todo: '宜：不急不躁稳住心态 · 相信时间的复利' },
    { id: 'f-cm-12', seal: '归巢星语签', omen: '暖银白 · 归心', text: '忙完今天的一切，回到属于自己的小窝，世界立刻温柔下来。', todo: '宜：换上最舒服的家居服 · 今晚好好睡到自然醒' },
  ],
};

const BUILTIN_FORTUNE_CATALOG = Object.fromEntries(
  FORTUNE_TIER_ORDER.map((tier) => [tier, (FORTUNE_CATALOG[tier] || []).map((f) => ({ ...f }))])
);

export const TOTAL_FORTUNE_COUNT = Object.values(FORTUNE_CATALOG).reduce((sum, arr) => sum + arr.length, 0);

export function applyRemoteFortunes(remoteFortunes = []) {
  if (!Array.isArray(remoteFortunes) || remoteFortunes.length === 0) return;
  const grouped = Object.fromEntries(FORTUNE_TIER_ORDER.map((t) => [t, []]));
  for (const item of remoteFortunes) {
    if (!item?.text) continue;
    const tier = FORTUNE_TIERS[item.tier] ? item.tier : 'good';
    grouped[tier].push({
      id: item.id || `remote-${tier}-${grouped[tier].length + 1}`,
      seal: item.seal || FORTUNE_TIERS[tier].label,
      omen: item.omen || FORTUNE_TIERS[tier].desc,
      text: item.text,
      todo: item.todo || '',
    });
  }
  for (const tier of FORTUNE_TIER_ORDER) {
    FORTUNE_CATALOG[tier] = grouped[tier].length > 0 ? grouped[tier] : BUILTIN_FORTUNE_CATALOG[tier].map((f) => ({ ...f }));
  }
}

export function resetFortunesToBuiltin() {
  for (const tier of FORTUNE_TIER_ORDER) {
    FORTUNE_CATALOG[tier] = BUILTIN_FORTUNE_CATALOG[tier].map((f) => ({ ...f }));
  }
}

export function getFortuneTierMeta(tierKey) {
  return FORTUNE_TIERS[tierKey] || FORTUNE_TIERS.good;
}

/**
 * 根据拆包结果、异画与奇遇情况，智能映射到 8 大签类之一
 */
export function selectFortuneForPackRoll(packRoll, { wishTriggered = false, isFestival = false, hadLuckBuff = false } = {}) {
  const maxRank = packRoll?.maxRank || 1;
  const isGodPack = Boolean(packRoll?.isGodPack);
  const entries = Array.isArray(packRoll?.entries) ? packRoll.entries : [];
  const highCount = entries.filter((e) => (e?.def?.rarity === 'ultra' || e?.def?.rarity === 'secret' || e?.def?.rarity === 'live')).length;
  const hasFoil = entries.some((e) => Boolean(e?.foilVariant));

  let tier = 'calm';
  if (isGodPack || maxRank >= 6) {
    tier = 'aurora';
  } else if (maxRank === 5 || highCount >= 2) {
    tier = Math.random() < 0.22 && hasFoil ? 'aurora' : 'legend';
  } else if (wishTriggered || (hasFoil && maxRank >= 3)) {
    tier = 'miracle';
  } else if (maxRank === 4) {
    tier = Math.random() < 0.28 ? 'miracle' : 'great';
  } else if (isFestival || hadLuckBuff) {
    tier = 'serendipity';
  } else if (maxRank === 3) {
    tier = Math.random() < 0.36 ? 'serendipity' : 'good';
  } else if (maxRank === 2) {
    tier = Math.random() < 0.52 ? 'dawn' : 'calm';
  } else {
    tier = Math.random() < 0.38 ? 'dawn' : 'calm';
  }

  const pool = FORTUNE_CATALOG[tier] || FORTUNE_CATALOG.good;
  const picked = pool[Math.floor(Math.random() * pool.length)];
  return {
    id: picked.id,
    tier,
    seal: picked.seal,
    omen: picked.omen,
    text: picked.text,
    todo: picked.todo,
  };
}
