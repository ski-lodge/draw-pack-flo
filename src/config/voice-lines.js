/**
 * Tier V (SECRET RARE) & Tier VI (LIVE RARE) 典藏卡牌人物台词语音清单
 *
 * 【后期替换真实动漫角色语音指南】
 * - 每张卡默认加载 `public/assets/audio/voices/<cardId>.mp3`（运行时路径 `assets/audio/voices/<cardId>.mp3`）。
 * - 直接用同名 `.mp3` 文件覆盖 `public/assets/audio/voices/` 下的占位音频即可生效，无需修改任何代码！
 * - 也可修改此处 `voiceUrl` 指向自定义 `.mp3` / `.ogg` / `.wav` 文件，并同步更新 `speaker` / `lineJp` / `lineCn` 字幕。
 */

export const CARD_VOICE_LINES = {
  // ---------- 葬送的芙莉莲 · S01 (7 Secret + 2 LIVE) ----------
  'secret-frieren-elven-mage': {
    packId: 'frieren-s01',
    rarity: 'secret',
    speaker: '芙莉莲',
    lineJp: '人をよく知ろうと思うきっかけをくれたのは、ヒンメルなんだ。',
    lineCn: '让我想要去了解人类的契机，正是辛美尔啊。',
    voiceUrl: 'assets/audio/voices/secret-frieren-elven-mage.mp3',
  },
  'secret-winter-forest': {
    packId: 'frieren-s01',
    rarity: 'secret',
    speaker: '芙莉莲',
    lineJp: '魔法は、探している時が一番楽しいんだよ。',
    lineCn: '魔法啊，在寻找它的时候才是最快乐的。',
    voiceUrl: 'assets/audio/voices/secret-winter-forest.mp3',
  },
  'secret-symphony-of-shadows': {
    packId: 'frieren-s01',
    rarity: 'secret',
    speaker: '阿乌拉',
    lineJp: '服従させる魔法。お前の魔力はもう私のものよ。',
    lineCn: '服从之天平——你的魔力，已经是我的囊中之物了。',
    voiceUrl: 'assets/audio/voices/secret-symphony-of-shadows.mp3',
  },
  'secret-fern-blue-field': {
    packId: 'frieren-s01',
    rarity: 'secret',
    speaker: '菲伦',
    lineJp: 'ゾルトラーク。フリーレン様、私にお任せください。',
    lineCn: '一般攻击魔法——芙莉莲大人，这里请交给我吧。',
    voiceUrl: 'assets/audio/voices/secret-fern-blue-field.mp3',
  },
  'secret-fern-stark-waterfall': {
    packId: 'frieren-s01',
    rarity: 'secret',
    speaker: '休塔尔克',
    lineJp: '俺だって、仲間を守るためなら前へ踏み出せるんだ！',
    lineCn: '就算是我，为了守护同伴也能勇敢迈出这一步！',
    voiceUrl: 'assets/audio/voices/secret-fern-stark-waterfall.mp3',
  },
  'secret-aura-scales': {
    packId: 'frieren-s01',
    rarity: 'secret',
    speaker: '芙莉莲',
    lineJp: 'アウラ、お前の前にいるのは、千年以上生きた魔法使いだ。',
    lineCn: '阿乌拉，站在你面前的，是活了一千年以上的魔法使。',
    voiceUrl: 'assets/audio/voices/secret-aura-scales.mp3',
  },
  'secret-prism-resonance': {
    packId: 'frieren-s01',
    rarity: 'secret',
    speaker: '芙莉莲',
    lineJp: '綺麗な光だね。きっと、また新しい旅の始まりだよ。',
    lineCn: '好耀眼的光芒啊，这一定又是崭新旅途的起点吧。',
    voiceUrl: 'assets/audio/voices/secret-prism-resonance.mp3',
  },
  'live-frieren-astral-bloom': {
    packId: 'frieren-s01',
    rarity: 'live',
    speaker: '芙莉莲',
    lineJp: '花畑を出す魔法。ヒンメルが一番好きだった魔法だよ。',
    lineCn: '变出花田的魔法——那是辛美尔最喜欢的魔法哦。',
    voiceUrl: 'assets/audio/voices/live-frieren-astral-bloom.mp3',
  },
  'live-winter-aurora': {
    packId: 'frieren-s01',
    rarity: 'live',
    speaker: '芙莉莲',
    lineJp: '雪の森の向こうに、きっとまた大切な思い出が待っている。',
    lineCn: '在霜雪森林的彼方，一定还有珍贵的回忆在等待着我们。',
    voiceUrl: 'assets/audio/voices/live-winter-aurora.mp3',
  },

  // ---------- 咒术回战 · J01 (3 Secret + 1 LIVE) ----------
  'jjk-secret-gojo-six-eyes': {
    packId: 'jjk-s01',
    rarity: 'secret',
    speaker: '五条悟',
    lineJp: '大丈夫。僕、最強だから。領域展開、無量空処。',
    lineCn: '没关系，因为我是最强的。领域展开——无量空处。',
    voiceUrl: 'assets/audio/voices/jjk-secret-gojo-six-eyes.mp3',
  },
  'jjk-secret-gojo-nebula': {
    packId: 'jjk-s01',
    rarity: 'secret',
    speaker: '五条悟',
    lineJp: '天上天下、唯我独尊。虚式、茈。',
    lineCn: '天上天下，唯我独尊。虚式——「茈」。',
    voiceUrl: 'assets/audio/voices/jjk-secret-gojo-nebula.mp3',
  },
  'jjk-secret-toji-abyss': {
    packId: 'jjk-s01',
    rarity: 'secret',
    speaker: '伏黑甚尔',
    lineJp: '俺に呪力は必要ない。その首、もらっていくぜ。',
    lineCn: '我根本不需要咒力。你的项上人头，我就收下了。',
    voiceUrl: 'assets/audio/voices/jjk-secret-toji-abyss.mp3',
  },
  'jjk-live-yuji-divergent': {
    packId: 'jjk-s01',
    rarity: 'live',
    speaker: '虎杖悠仁',
    lineJp: 'ここが正念場だ！径庭拳、そして黒閃、決めてやる！',
    lineCn: '这里就是决胜时刻！径庭拳——还有黑闪，由我来轰碎！',
    voiceUrl: 'assets/audio/voices/jjk-live-yuji-divergent.mp3',
  },

  // ---------- 鬼灭之刃 · K01 (5 Secret + 1 LIVE) ----------
  'kny-secret-tanjiro-pop': {
    packId: 'kny-s01',
    rarity: 'secret',
    speaker: '灶门炭治郎',
    lineJp: '頑張れ炭治郎、頑張れ！俺は今までよくやってきた！',
    lineCn: '加油啊炭治郎！一直以来我都做得很好，今天也一定能做到！',
    voiceUrl: 'assets/audio/voices/kny-secret-tanjiro-pop.mp3',
  },
  'kny-secret-rengoku-ember': {
    packId: 'kny-s01',
    rarity: 'secret',
    speaker: '炼狱杏寿郎',
    lineJp: '心を燃やせ！俺は俺の責務を全うする！',
    lineCn: '点燃心火吧！我会履行我的职责，在场的所有人一个都不会死！',
    voiceUrl: 'assets/audio/voices/kny-secret-rengoku-ember.mp3',
  },
  'kny-secret-tanjiro-hinokami': {
    packId: 'kny-s01',
    rarity: 'secret',
    speaker: '灶门炭治郎',
    lineJp: 'ヒノカミ神楽、円舞！この絆は、誰にも引き裂けない！',
    lineCn: '火之神神乐·圆舞！这份羁绊，谁也无法斩断！',
    voiceUrl: 'assets/audio/voices/kny-secret-tanjiro-hinokami.mp3',
  },
  'kny-secret-kokushibo': {
    packId: 'kny-s01',
    rarity: 'secret',
    speaker: '黑死牟',
    lineJp: '月の呼吸、壱ノ型、闇月、宵の宮。',
    lineCn: '月之呼吸·壹之型——暗月·宵之宫。',
    voiceUrl: 'assets/audio/voices/kny-secret-kokushibo.mp3',
  },
  'kny-secret-tengen-prism': {
    packId: 'kny-s01',
    rarity: 'secret',
    speaker: '宇髓天元',
    lineJp: 'ここから先は、ド派手に行くぜ！譜面は完成した！',
    lineCn: '从这里开始，就华丽地大干一场吧！谱面已经完成了！',
    voiceUrl: 'assets/audio/voices/kny-secret-tengen-prism.mp3',
  },
  'kny-live-inosuke-tempest': {
    packId: 'kny-s01',
    rarity: 'live',
    speaker: '嘴平伊之助',
    lineJp: '猪突猛進！獣の呼吸、俺様が山の王だぁ！',
    lineCn: '猪突猛进！兽之呼吸——本大爷可是山大王啊！',
    voiceUrl: 'assets/audio/voices/kny-live-inosuke-tempest.mp3',
  },
};

export function getCardVoiceEntry(def) {
  if (!def) return null;
  if (def.rarity !== 'secret' && def.rarity !== 'live') return null;
  return CARD_VOICE_LINES[def.id] || null;
}

/**
 * 各 IP 卡包纯音乐 BGM 配置
 * - 默认启用内置 Web Audio 贴合 IP 风格的实时纯音乐合成（零外部依赖、零 404）；
 * - 若后期准备了真实 MP3 背景音乐，放入 `public/assets/audio/bgm/<ipId>.mp3` 并将对应 `customUrl` 改为该路径即可自动优先播放！
 */
export const PACK_BGM_CONFIG = {
  frieren: {
    ipId: 'frieren',
    title: '旅途与花海 · 凯尔特室内乐',
    style: 'celtic',
    customUrl: 'assets/audio/bgm/frieren.mp3',
    godCustomUrl: 'assets/audio/bgm/frieren-god.mp3',
  },
  jjk: {
    ipId: 'jjk',
    title: '涉谷夜幕 · 暗黑爵士电子',
    style: 'darkjazz',
    customUrl: 'assets/audio/bgm/jjk.mp3',
    godCustomUrl: 'assets/audio/bgm/jjk-god.mp3',
  },
  kny: {
    ipId: 'kny',
    title: '月下呼吸 · 大正和风雅乐',
    style: 'wagakki',
    customUrl: 'assets/audio/bgm/kny.mp3',
    godCustomUrl: 'assets/audio/bgm/kny-god.mp3',
  },
};
