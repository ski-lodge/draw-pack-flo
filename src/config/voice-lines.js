/**
 * Tier III (HOLO RARE) ~ Tier VI (LIVE RARE) 全量 54 张高阶卡牌人物台词语音清单
 * - 共覆盖 3 大 IP 卡池全部 54 张 III 级及以上卡牌：
 *   · 44 张已接入真实日语声优原声（芙莉莲种崎敦美切片 17 条 + 咒术回战 8 条 + 鬼灭之刃 19 条）
 *   · 10 张为尚未覆盖角色保留的日语 Edge Neural TTS 高品质占位语音（可随时同名覆盖无缝替换）
 *
 * 【后期替换任意角色语音指南】
 * - 每张卡默认加载 `public/assets/audio/voices/<cardId>.mp3`（运行时路径 `assets/audio/voices/<cardId>.mp3`）。
 * - 直接用同名 `.mp3` 文件覆盖 `public/assets/audio/voices/` 下的音频即可生效，并按需同步更新 `speaker` / `lineJp` / `lineCn` 字幕。
 */

export const VOICED_RARITIES = new Set(['holo', 'ultra', 'secret', 'live']);

export const CARD_VOICE_LINES = {
  // =========================================================================
  // 葬送的芙莉莲 · S01 (22 张：8 Holo + 5 Ultra + 7 Secret + 2 LIVE)
  // 17 张真实种崎敦美原声 + 5 张非芙莉莲角色占位 TTS
  // =========================================================================

  // ---------- Frieren S01 · HOLO RARE (8) ----------
  'party-starlight-hill': {
    packId: 'frieren-s01',
    rarity: 'holo',
    speaker: '芙莉莲',
    lineJp: 'すっかり日も沈んできたね。星がよく見えるようになってきたよ。',
    lineCn: '天色已经完全暗下来了呢。星星也变得清晰可见了哦。',
    voiceUrl: 'assets/audio/voices/party-starlight-hill.mp3',
  },
  'party-stone-bridge': {
    packId: 'frieren-s01',
    rarity: 'holo',
    speaker: '芙莉莲',
    lineJp: '冒険だね。任せて、色々な魔法があるからね。',
    lineCn: '是冒险呢。交给我吧，我可是会各种各样的魔法哦。',
    voiceUrl: 'assets/audio/voices/party-stone-bridge.mp3',
  },
  'fern-stark-sunset': {
    packId: 'frieren-s01',
    rarity: 'holo',
    speaker: '菲伦',
    lineJp: 'シュタルク様、日が暮れる前に次の町へ向かいましょう。',
    lineCn: '休塔尔克大人，趁天黑前我们赶往下一座城镇吧。',
    voiceUrl: 'assets/audio/voices/fern-stark-sunset.mp3',
    isPlaceholder: true,
  },
  'frieren-lotus-lake': {
    packId: 'frieren-s01',
    rarity: 'holo',
    speaker: '芙莉莲',
    lineJp: 'ここには魅力的なものがたくさんあるね。伝説の魔法がないか、ゆっくり探したいな。',
    lineCn: '这里有好多迷人的东西呢。真想慢慢找找看有没有传说中的魔法呀。',
    voiceUrl: 'assets/audio/voices/frieren-lotus-lake.mp3',
  },
  'frieren-crimson-eclipse': {
    packId: 'frieren-s01',
    rarity: 'holo',
    speaker: '芙莉莲',
    lineJp: '魔族の言葉に傾ける耳は持ち合わせていないよ。',
    lineCn: '我可没有闲工夫去听魔族的花言巧语。',
    voiceUrl: 'assets/audio/voices/frieren-crimson-eclipse.mp3',
  },
  'ubel-emerald-blade': {
    packId: 'frieren-s01',
    rarity: 'holo',
    speaker: '尤贝尔',
    lineJp: '大体何でも切る魔法。イメージできれば、切れないものなんてないよ。',
    lineCn: '大体什么都能切开的魔法——只要能想象出来，就没有切不断的东西哦。',
    voiceUrl: 'assets/audio/voices/ubel-emerald-blade.mp3',
    isPlaceholder: true,
  },
  'frieren-winter-footsteps': {
    packId: 'frieren-s01',
    rarity: 'holo',
    speaker: '芙莉莲',
    lineJp: '私たちも行こう。魔導書を読む時間が惜しいからね。',
    lineCn: '我们也出发吧，毕竟连读魔导书的时间都很宝贵呢。',
    voiceUrl: 'assets/audio/voices/frieren-winter-footsteps.mp3',
  },
  'frieren-crystalline-gaze': {
    packId: 'frieren-s01',
    rarity: 'holo',
    speaker: '芙莉莲',
    lineJp: 'この世界の魔法体系は、私たちのものとは違うようだね。',
    lineCn: '这个世界的魔法体系，似乎和我们的不太一样呢。',
    voiceUrl: 'assets/audio/voices/frieren-crystalline-gaze.mp3',
  },

  // ---------- Frieren S01 · ULTRA RARE (5) ----------
  'stained-glass-legacy': {
    packId: 'frieren-s01',
    rarity: 'ultra',
    speaker: '芙莉莲',
    lineJp: 'いつまででも待てるからいいよ。50年でも、100年でも。',
    lineCn: '无论多久我都可以等哦。不管是五十年，还是一百年。',
    voiceUrl: 'assets/audio/voices/stained-glass-legacy.mp3',
  },
  'northern-snow-party': {
    packId: 'frieren-s01',
    rarity: 'ultra',
    speaker: '芙莉莲',
    lineJp: '長年旅をしているけれど、こんな豪勢な野営はそうそうないよ。',
    lineCn: '虽然旅途走过了这么多年，但如此丰盛的露营还真是少见呢。',
    voiceUrl: 'assets/audio/voices/northern-snow-party.mp3',
  },
  'frieren-himmel-memory': {
    packId: 'frieren-s01',
    rarity: 'ultra',
    speaker: '芙莉莲',
    lineJp: 'この指輪、前にヒンメルにもらったんだ。多分フェルンとお揃いだよ。',
    lineCn: '这枚戒指，是以前辛美尔送给我的。大概和菲伦的那枚是同款哦。',
    voiceUrl: 'assets/audio/voices/frieren-himmel-memory.mp3',
  },
  'frieren-beyond-end': {
    packId: 'frieren-s01',
    rarity: 'ultra',
    speaker: '芙莉莲',
    lineJp: 'そういう魔法を集めるのが私の趣味なんだよ。',
    lineCn: '收集那样的魔法，正是我的兴趣爱好呀。',
    voiceUrl: 'assets/audio/voices/frieren-beyond-end.mp3',
  },
  'hero-party-meadow': {
    packId: 'frieren-s01',
    rarity: 'ultra',
    speaker: '芙莉莲',
    lineJp: 'この世界にも遺跡や迷宮がたくさんあるんだね。',
    lineCn: '这个世界里也有好多遗迹和迷宫呢。',
    voiceUrl: 'assets/audio/voices/hero-party-meadow.mp3',
  },

  // ---------- Frieren S01 · SECRET RARE (7) ----------
  'secret-frieren-elven-mage': {
    packId: 'frieren-s01',
    rarity: 'secret',
    speaker: '芙莉莲',
    lineJp: '魔法使いのフリーレンだよ。',
    lineCn: '我是魔法使芙莉莲哦。',
    voiceUrl: 'assets/audio/voices/secret-frieren-elven-mage.mp3',
  },
  'secret-winter-forest': {
    packId: 'frieren-s01',
    rarity: 'secret',
    speaker: '芙莉莲',
    lineJp: '図書館に行ってみようかな。珍しい魔導書が見つかるかもしれないよね。',
    lineCn: '去图书馆看看吧，说不定能找到稀有的魔导书呢。',
    voiceUrl: 'assets/audio/voices/secret-winter-forest.mp3',
  },
  'secret-symphony-of-shadows': {
    packId: 'frieren-s01',
    rarity: 'secret',
    speaker: '阿乌拉',
    lineJp: '服従させる魔法。お前の魔力はもう私のものよ。',
    lineCn: '服从之天平——你的魔力，已经是我的囊中之物了。',
    voiceUrl: 'assets/audio/voices/secret-symphony-of-shadows.mp3',
    isPlaceholder: true,
  },
  'secret-fern-blue-field': {
    packId: 'frieren-s01',
    rarity: 'secret',
    speaker: '菲伦',
    lineJp: 'ゾルトラーク。フリーレン様、私にお任せください。',
    lineCn: '一般攻击魔法——芙莉莲大人，这里请交给我吧。',
    voiceUrl: 'assets/audio/voices/secret-fern-blue-field.mp3',
    isPlaceholder: true,
  },
  'secret-fern-stark-waterfall': {
    packId: 'frieren-s01',
    rarity: 'secret',
    speaker: '休塔尔克',
    lineJp: '俺だって、仲間を守るためなら前へ踏み出せるんだ！',
    lineCn: '就算是我，为了守护同伴也能勇敢迈出这一步！',
    voiceUrl: 'assets/audio/voices/secret-fern-stark-waterfall.mp3',
    isPlaceholder: true,
  },
  'secret-aura-scales': {
    packId: 'frieren-s01',
    rarity: 'secret',
    speaker: '芙莉莲',
    lineJp: 'お前の前にいるのは、1000年以上生きた魔法使いだ。',
    lineCn: '站在你面前的，是活了一千年以上的魔法使。',
    voiceUrl: 'assets/audio/voices/secret-aura-scales.mp3',
  },
  'secret-prism-resonance': {
    packId: 'frieren-s01',
    rarity: 'secret',
    speaker: '芙莉莲',
    lineJp: 'こんなものじゃないかな。どんな魔法でも撃てそうだ。',
    lineCn: '也就这种程度吧。感觉现在什么魔法都能施放出来呢。',
    voiceUrl: 'assets/audio/voices/secret-prism-resonance.mp3',
  },

  // ---------- Frieren S01 · LIVE RARE (2) ----------
  'live-frieren-astral-bloom': {
    packId: 'frieren-s01',
    rarity: 'live',
    speaker: '芙莉莲',
    lineJp: 'ちゅ。投げキッスだよ。坊やにはまだ早かったかな？',
    lineCn: '啾。这是飞吻哦，对小鬼头来说是不是还太早了点呢？',
    voiceUrl: 'assets/audio/voices/live-frieren-astral-bloom.mp3',
  },
  'live-winter-aurora': {
    packId: 'frieren-s01',
    rarity: 'live',
    speaker: '芙莉莲',
    lineJp: 'ありがとうね。お礼にとっておきの魔法を見せてあげようかな。',
    lineCn: '谢谢你呢。作为回礼，就给你看看我珍藏的拿手魔法吧。',
    voiceUrl: 'assets/audio/voices/live-winter-aurora.mp3',
  },

  // =========================================================================
  // 咒术回战 · J01 (11 张：4 Holo + 3 Ultra + 3 Secret + 1 LIVE)
  // 8 张真实日语声优原声 + 3 张日车宽见/审理人占位 TTS
  // =========================================================================

  // ---------- JJK J01 · HOLO RARE (4) ----------
  'jjk-gojo-ink': {
    packId: 'jjk-s01',
    rarity: 'holo',
    speaker: '五条悟',
    lineJp: '無限はね、至るところにあるんだよ。',
    lineCn: '所谓无下限啊，可是无处不在的哦。',
    voiceUrl: 'assets/audio/voices/jjk-gojo-ink.mp3',
  },
  'jjk-higuruma-verdict': {
    packId: 'jjk-s01',
    rarity: 'holo',
    speaker: '日车宽见',
    lineJp: '領域展開、誅伏賜死。法廷は開かれた。',
    lineCn: '领域展开——诛伏赐死。法庭现已开庭。',
    voiceUrl: 'assets/audio/voices/jjk-higuruma-verdict.mp3',
    isPlaceholder: true,
  },
  'jjk-judgeman-decree': {
    packId: 'jjk-s01',
    rarity: 'holo',
    speaker: '审理人',
    lineJp: '有罪、没収。そして死刑を言い渡す。',
    lineCn: '有罪、没收——并判处死刑。',
    voiceUrl: 'assets/audio/voices/jjk-judgeman-decree.mp3',
    isPlaceholder: true,
  },
  'jjk-nanami-ratio': {
    packId: 'jjk-s01',
    rarity: 'holo',
    speaker: '七海建人',
    lineJp: '残念ですが、ここからは時間外労働です。',
    lineCn: '很遗憾，从现在起进入加班时间。',
    voiceUrl: 'assets/audio/voices/jjk-nanami-ratio.mp3',
  },

  // ---------- JJK J01 · ULTRA RARE (3) ----------
  'jjk-choso-blood': {
    packId: 'jjk-s01',
    rarity: 'ultra',
    speaker: '胀相',
    lineJp: '赤血操術、百斂。',
    lineCn: '赤血操术，百敛。',
    voiceUrl: 'assets/audio/voices/jjk-choso-blood.mp3',
  },
  'jjk-higuruma-sentence': {
    packId: 'jjk-s01',
    rarity: 'ultra',
    speaker: '日车宽见',
    lineJp: '処刑人の剣。この刃に触れれば、例外なく死ぬ。',
    lineCn: '处刑人之剑——只要触及此刃，无一例外皆死。',
    voiceUrl: 'assets/audio/voices/jjk-higuruma-sentence.mp3',
    isPlaceholder: true,
  },
  'jjk-toji-restriction': {
    packId: 'jjk-s01',
    rarity: 'ultra',
    speaker: '伏黑甚尔',
    lineJp: '特級呪具、天逆鉾。',
    lineCn: '特级咒具——天逆鉾。',
    voiceUrl: 'assets/audio/voices/jjk-toji-restriction.mp3',
  },

  // ---------- JJK J01 · SECRET RARE (3) ----------
  'jjk-secret-gojo-six-eyes': {
    packId: 'jjk-s01',
    rarity: 'secret',
    speaker: '五条悟',
    lineJp: '術式順転、蒼。',
    lineCn: '术式顺转，苍。',
    voiceUrl: 'assets/audio/voices/jjk-secret-gojo-six-eyes.mp3',
  },
  'jjk-secret-gojo-nebula': {
    packId: 'jjk-s01',
    rarity: 'secret',
    speaker: '五条悟',
    lineJp: '虚式、茈。',
    lineCn: '虚式，茈。',
    voiceUrl: 'assets/audio/voices/jjk-secret-gojo-nebula.mp3',
  },
  'jjk-secret-toji-abyss': {
    packId: 'jjk-s01',
    rarity: 'secret',
    speaker: '伏黑甚尔',
    lineJp: '恨みはねぇが、ここで殺す。',
    lineCn: '咱俩无冤无仇，但你得死在这儿。',
    voiceUrl: 'assets/audio/voices/jjk-secret-toji-abyss.mp3',
  },

  // ---------- JJK J01 · LIVE RARE (1) ----------
  'jjk-live-yuji-divergent': {
    packId: 'jjk-s01',
    rarity: 'live',
    speaker: '虎杖悠仁',
    lineJp: 'ここまで来たら負ける気がしねえ！',
    lineCn: '都打到这份上了，我可一点都不觉得会输！',
    voiceUrl: 'assets/audio/voices/jjk-live-yuji-divergent.mp3',
  },

  // =========================================================================
  // 鬼灭之刃 · K01 (21 张：8 Holo + 7 Ultra + 5 Secret + 1 LIVE)
  // 19 张真实日语声优原声 + 2 张继国缘一/黑死牟占位 TTS
  // =========================================================================

  // ---------- KNY K01 · HOLO RARE (8) ----------
  'kny-inosuke-gale': {
    packId: 'kny-s01',
    rarity: 'holo',
    speaker: '嘴平伊之助',
    lineJp: '獣の呼吸！',
    lineCn: '兽之呼吸！',
    voiceUrl: 'assets/audio/voices/kny-inosuke-gale.mp3',
  },
  'kny-inosuke-fangs': {
    packId: 'kny-s01',
    rarity: 'holo',
    speaker: '嘴平伊之助',
    lineJp: 'ちぎり裂く切れ味が自慢なのさ！',
    lineCn: '我最自豪的就是这把锯齿刀撕裂一切的锋利劲儿！',
    voiceUrl: 'assets/audio/voices/kny-inosuke-fangs.mp3',
  },
  'kny-zenitsu-flash': {
    packId: 'kny-s01',
    rarity: 'holo',
    speaker: '我妻善逸',
    lineJp: '壱ノ型、霹靂一閃！',
    lineCn: '壹之型，霹雳一闪！',
    voiceUrl: 'assets/audio/voices/kny-zenitsu-flash.mp3',
  },
  'kny-tengen-sound': {
    packId: 'kny-s01',
    rarity: 'holo',
    speaker: '宇髓天元',
    lineJp: '派手を司る神、祭りの神だ。',
    lineCn: '司掌华丽之神——祭典之神！',
    voiceUrl: 'assets/audio/voices/kny-tengen-sound.mp3',
  },
  'kny-akaza-compass': {
    packId: 'kny-s01',
    rarity: 'holo',
    speaker: '猗窝座',
    lineJp: '破壊殺、羅針！',
    lineCn: '破坏杀，罗针！',
    voiceUrl: 'assets/audio/voices/kny-akaza-compass.mp3',
  },
  'kny-inosuke-sumie': {
    packId: 'kny-s01',
    rarity: 'holo',
    speaker: '嘴平伊之助',
    lineJp: '壱ノ牙、穿ち抜き！',
    lineCn: '壹之牙，穿透！',
    voiceUrl: 'assets/audio/voices/kny-inosuke-sumie.mp3',
  },
  'kny-shinobu-hydrangea': {
    packId: 'kny-s01',
    rarity: 'holo',
    speaker: '蝴蝶忍',
    lineJp: 'あなたにふさわしい毒を差し上げます。',
    lineCn: '让我为您献上最适合您的剧毒吧。',
    voiceUrl: 'assets/audio/voices/kny-shinobu-hydrangea.mp3',
  },
  'kny-rengoku-woodblock': {
    packId: 'kny-s01',
    rarity: 'holo',
    speaker: '炼狱杏寿郎',
    lineJp: '壱ノ型、不知火！',
    lineCn: '壹之型，不知火！',
    voiceUrl: 'assets/audio/voices/kny-rengoku-woodblock.mp3',
  },

  // ---------- KNY K01 · ULTRA RARE (7) ----------
  'kny-giyu-starlit': {
    packId: 'kny-s01',
    rarity: 'ultra',
    speaker: '富冈义勇',
    lineJp: '例え何が起きても、俺の心は揺らぐことはない。',
    lineCn: '无论发生什么，我的内心都绝不会动摇。',
    voiceUrl: 'assets/audio/voices/kny-giyu-starlit.mp3',
  },
  'kny-tsugikuni-twins': {
    packId: 'kny-s01',
    rarity: 'ultra',
    speaker: '继国缘一',
    lineJp: '日の呼吸。人の命を何だと思っているのだ。',
    lineCn: '日之呼吸——你究竟把人的性命当成了什么。',
    voiceUrl: 'assets/audio/voices/kny-tsugikuni-twins.mp3',
    isPlaceholder: true,
  },
  'kny-zenitsu-godspeed': {
    packId: 'kny-s01',
    rarity: 'ultra',
    speaker: '我妻善逸',
    lineJp: '霹靂一閃、神速！',
    lineCn: '霹雳一闪——神速！',
    voiceUrl: 'assets/audio/voices/kny-zenitsu-godspeed.mp3',
  },
  'kny-inosuke-charcoal': {
    packId: 'kny-s01',
    rarity: 'ultra',
    speaker: '嘴平伊之助',
    lineJp: '参ノ牙、喰い裂き！',
    lineCn: '叁之牙，獠牙撕扯！',
    voiceUrl: 'assets/audio/voices/kny-inosuke-charcoal.mp3',
  },
  'kny-shinobu-wisteria': {
    packId: 'kny-s01',
    rarity: 'ultra',
    speaker: '蝴蝶忍',
    lineJp: '蝶ノ舞、戯れ。',
    lineCn: '蝶之舞，戏弄。',
    voiceUrl: 'assets/audio/voices/kny-shinobu-wisteria.mp3',
  },
  'kny-giyu-wave': {
    packId: 'kny-s01',
    rarity: 'ultra',
    speaker: '富冈义勇',
    lineJp: '拾壱ノ型、凪。',
    lineCn: '拾壹之型，凪。',
    voiceUrl: 'assets/audio/voices/kny-giyu-wave.mp3',
  },
  'kny-giyu-abyss': {
    packId: 'kny-s01',
    rarity: 'ultra',
    speaker: '富冈义勇',
    lineJp: '肆ノ型、打ち潮。',
    lineCn: '肆之型，击打潮。',
    voiceUrl: 'assets/audio/voices/kny-giyu-abyss.mp3',
  },

  // ---------- KNY K01 · SECRET RARE (5) ----------
  'kny-secret-tanjiro-pop': {
    packId: 'kny-s01',
    rarity: 'secret',
    speaker: '灶门炭治郎',
    lineJp: '俺と禰豆子の絆は、誰にも引き裂けない！',
    lineCn: '我和祢豆子的羁绊，谁也休想斩断！',
    voiceUrl: 'assets/audio/voices/kny-secret-tanjiro-pop.mp3',
  },
  'kny-secret-rengoku-ember': {
    packId: 'kny-s01',
    rarity: 'secret',
    speaker: '炼狱杏寿郎',
    lineJp: '俺は俺の責務を全うする！',
    lineCn: '我会履行我的职责！',
    voiceUrl: 'assets/audio/voices/kny-secret-rengoku-ember.mp3',
  },
  'kny-secret-tanjiro-hinokami': {
    packId: 'kny-s01',
    rarity: 'secret',
    speaker: '灶门炭治郎',
    lineJp: '水の呼吸とヒノカミ神楽を混ぜる！',
    lineCn: '将水之呼吸与火之神神乐融为一体！',
    voiceUrl: 'assets/audio/voices/kny-secret-tanjiro-hinokami.mp3',
  },
  'kny-secret-kokushibo': {
    packId: 'kny-s01',
    rarity: 'secret',
    speaker: '黑死牟',
    lineJp: '月の呼吸、壱ノ型、闇月、宵の宮。',
    lineCn: '月之呼吸·壹之型——暗月·宵之宫。',
    voiceUrl: 'assets/audio/voices/kny-secret-kokushibo.mp3',
    isPlaceholder: true,
  },
  'kny-secret-tengen-prism': {
    packId: 'kny-s01',
    rarity: 'secret',
    speaker: '宇髓天元',
    lineJp: '譜面が完成した！勝ちに行くぞ！',
    lineCn: '谱面完成了！去拿下胜利吧！',
    voiceUrl: 'assets/audio/voices/kny-secret-tengen-prism.mp3',
  },

  // ---------- KNY K01 · LIVE RARE (1) ----------
  'kny-live-inosuke-tempest': {
    packId: 'kny-s01',
    rarity: 'live',
    speaker: '嘴平伊之助',
    lineJp: '行くぜ！猪突猛進！',
    lineCn: '上吧！猪突猛进！',
    voiceUrl: 'assets/audio/voices/kny-live-inosuke-tempest.mp3',
  },
};

const REMOTE_VOICE_LINES = {};

export function registerRemoteCardVoices(cards = []) {
  for (const key of Object.keys(REMOTE_VOICE_LINES)) {
    delete REMOTE_VOICE_LINES[key];
  }
  for (const c of cards || []) {
    if (!c?.id) continue;
    const base = CARD_VOICE_LINES[c.id] || {};
    const voiceUrl = c.voiceUrl || base.voiceUrl || '';
    const hasRemoteSubs = Boolean(c.voiceSpeaker || c.voiceLineJp || c.voiceLineCn);
    if (!c.voiceUrl && !hasRemoteSubs) continue;
    REMOTE_VOICE_LINES[c.id] = {
      packId: c.packId || base.packId || '',
      rarity: c.rarity || base.rarity || 'holo',
      speaker: c.voiceSpeaker || base.speaker || c.cnName || c.name || '典藏角色',
      lineJp: c.voiceLineJp || base.lineJp || '',
      lineCn: c.voiceLineCn || base.lineCn || c.trait || c.cnName || '',
      voiceUrl,
    };
  }
}

export function getCardVoiceEntry(def) {
  if (!def) return null;
  if (REMOTE_VOICE_LINES[def.id]) return REMOTE_VOICE_LINES[def.id];
  const base = CARD_VOICE_LINES[def.id] || {};
  if (def.voiceUrl || def.voiceSpeaker || def.voiceLineJp || def.voiceLineCn) {
    return {
      packId: def.packId || base.packId || '',
      rarity: def.rarity || base.rarity || 'holo',
      speaker: def.voiceSpeaker || base.speaker || def.cnName || def.name || '典藏角色',
      lineJp: def.voiceLineJp || base.lineJp || '',
      lineCn: def.voiceLineCn || base.lineCn || def.trait || def.cnName || '',
      voiceUrl: def.voiceUrl || base.voiceUrl || '',
    };
  }
  if (!VOICED_RARITIES.has(def.rarity)) return null;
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

const BUILTIN_PACK_BGM_CONFIG = Object.fromEntries(
  Object.entries(PACK_BGM_CONFIG).map(([k, v]) => [k, { ...v }])
);

/**
 * 同步后台上传的 IP 专属大厅 BGM（支持为现有 IP 替换或为新建自定义 IP 动态注册）
 */
export function registerRemoteIpBgm(ips = []) {
  for (const key of Object.keys(PACK_BGM_CONFIG)) {
    delete PACK_BGM_CONFIG[key];
  }
  for (const [k, v] of Object.entries(BUILTIN_PACK_BGM_CONFIG)) {
    PACK_BGM_CONFIG[k] = { ...v };
  }
  if (!Array.isArray(ips)) return;
  for (const ip of ips) {
    const id = String(ip?.id || '').trim();
    const bgmUrl = typeof ip?.bgmUrl === 'string' ? ip.bgmUrl.trim() : '';
    if (!id || !bgmUrl) continue;
    const base = PACK_BGM_CONFIG[id] || {
      ipId: id,
      title: `${ip.name || id} · 专属原声`,
      style: 'celtic',
    };
    PACK_BGM_CONFIG[id] = {
      ...base,
      ipId: id,
      title: base.title || `${ip.name || id} · 专属原声`,
      customUrl: bgmUrl,
    };
  }
}
