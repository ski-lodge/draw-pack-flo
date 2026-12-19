# PRISM 音频资源与后期替换说明（BGM & V/VI 阶人物台词语音）

## 1. 卡包纯音乐 BGM（按动漫 IP 自动切换）

当前内置三套 Web Audio 实时合成的纯音乐主题，切换 IP 卡包时自动交叉淡入淡出，且受顶栏静音开关与人物语音自动闪避（Ducking）控制：

| IP ID | 卡包系列 | 默认内置风格 | 后期自定义 MP3 路径 |
| :--- | :--- | :--- | :--- |
| `frieren` | 葬送的芙莉莲 · S01 | 凯尔特旅途田园室内乐（竖琴 / 长笛 / 暖弦） | `public/assets/audio/bgm/frieren.mp3` |
| `jjk` | 咒术回战 · J01 | 涉谷夜幕暗黑爵士电子（电钢琴 / 低音脉冲） | `public/assets/audio/bgm/jjk.mp3` |
| `kny` | 鬼灭之刃 · K01 | 大正和风雅乐（古筝拨弦 / 尺八竹笛 / 太鼓） | `public/assets/audio/bgm/kny.mp3` |

**替换方法**：将纯音乐 `.mp3` 放入 `public/assets/audio/bgm/` 后，在 `src/config/voice-lines.js` 的 `PACK_BGM_CONFIG` 中把对应 IP 的 `customUrl` 改为 `'assets/audio/bgm/<ipId>.mp3'` 即可无缝优先加载真实音频（断网或加载失败自动回退内置纯音乐）。

---

## 2. Tier V（SECRET）& Tier VI（LIVE）人物台词语音

全部 19 张高阶典藏卡已预生成占位语音 MP3（存放于 `public/assets/audio/voices/`）。  
**后期替换真实动漫角色语音无需改代码**：只需将剪辑好的真实语音重命名为下表同名 `.mp3` 文件并覆盖即可！

| 卡包 | 稀有度 | 卡牌 ID（对应文件名 `<id>.mp3`） | 角色 | 默认台词 |
| :--- | :---: | :--- | :--- | :--- |
| 芙莉莲 S01 | SECRET | `secret-frieren-elven-mage.mp3` | 芙莉莲 | 让我想要去了解人类的契机，正是辛美尔啊。 |
| 芙莉莲 S01 | SECRET | `secret-winter-forest.mp3` | 芙莉莲 | 魔法啊，在寻找它的时候才是最快乐的。 |
| 芙莉莲 S01 | SECRET | `secret-symphony-of-shadows.mp3` | 阿乌拉 | 服从之天平——你的魔力，已经是我的囊中之物了。 |
| 芙莉莲 S01 | SECRET | `secret-fern-blue-field.mp3` | 菲伦 | 一般攻击魔法——芙莉莲大人，这里请交给我吧。 |
| 芙莉莲 S01 | SECRET | `secret-fern-stark-waterfall.mp3` | 休塔尔克 | 就算是我，为了守护同伴也能勇敢迈出这一步！ |
| 芙莉莲 S01 | SECRET | `secret-aura-scales.mp3` | 芙莉莲 | 阿乌拉，站在你面前的，是活了一千年以上的魔法使。 |
| 芙莉莲 S01 | SECRET | `secret-prism-resonance.mp3` | 芙莉莲 | 好耀眼的光芒啊，这一定又是崭新旅途的起点吧。 |
| 芙莉莲 S01 | LIVE | `live-frieren-astral-bloom.mp3` | 芙莉莲 | 变出花田的魔法——那是辛美尔最喜欢的魔法哦。 |
| 芙莉莲 S01 | LIVE | `live-winter-aurora.mp3` | 芙莉莲 | 在霜雪森林的彼方，一定还有珍贵的回忆在等待着我们。 |
| 咒术回战 J01 | SECRET | `jjk-secret-gojo-six-eyes.mp3` | 五条悟 | 没关系，因为我是最强的。领域展开——无量空处。 |
| 咒术回战 J01 | SECRET | `jjk-secret-gojo-nebula.mp3` | 五条悟 | 天上天下，唯我独尊。虚式——「茈」。 |
| 咒术回战 J01 | SECRET | `jjk-secret-toji-abyss.mp3` | 伏黑甚尔 | 我根本不需要咒力。你的项上人头，我就收下了。 |
| 咒术回战 J01 | LIVE | `jjk-live-yuji-divergent.mp3` | 虎杖悠仁 | 这里就是决胜时刻！径庭拳——还有黑闪，由我来轰碎！ |
| 鬼灭之刃 K01 | SECRET | `kny-secret-tanjiro-pop.mp3` | 灶门炭治郎 | 加油啊炭治郎！一直以来我都做得很好，今天也一定能做到！ |
| 鬼灭之刃 K01 | SECRET | `kny-secret-rengoku-ember.mp3` | 炼狱杏寿郎 | 点燃心火吧！我会履行我的职责，在场的所有人一个都不会死！ |
| 鬼灭之刃 K01 | SECRET | `kny-secret-tanjiro-hinokami.mp3` | 灶门炭治郎 | 火之神神乐·圆舞！这份羁绊，谁也无法斩断！ |
| 鬼灭之刃 K01 | SECRET | `kny-secret-kokushibo.mp3` | 黑死牟 | 月之呼吸·壹之型——暗月·宵之宫。 |
| 鬼灭之刃 K01 | SECRET | `kny-secret-tengen-prism.mp3` | 宇髓天元 | 从这里开始，就华丽地大干一场吧！谱面已经完成了！ |
| 鬼灭之刃 K01 | LIVE | `kny-live-inosuke-tempest.mp3` | 嘴平伊之助 | 猪突猛进！兽之呼吸——本大爷可是山大王啊！ |
