# PRISM 批量新增卡牌、语音自动化入库与全自动响度均衡手册（方案 C）

> **适用场景**：你已经按 IP 分类整理好了大批量卡图/动图与语音对照表，希望先交给 **Gemini 任务模式**按项目规范自动整理命名与配对语音，再一键批量导入阿里云服务器上的 **PocketBase 数据库 + 托管存储（`pb_data/storage/`）**，**全程无需重编游戏前端、不污染公开 Git 仓库、迁移服务器一步带走，且所有语音自动对齐一致音量、无需人工逐条调音**。

---

## 一、架构总览（方案 C + 双层全自动响度均衡）

### 1. 存储位置（为什么选方案 C）
- **结构化配置与双语台词** → 写入 PocketBase 数据库 `game_ips` / `game_packs` / `game_cards`（含 `voice_speaker`、`voice_line_jp`、`voice_line_cn`）。
- **卡图、缩略图、LIVE 动卡、角色语音 MP3** → 写入 PocketBase 托管文件存储 `/opt/prism/pb_data/storage/`。
- **核心优势**：
  1. **零前端发版**：上新 200 张卡、修改中英文卡名或双语台词，无需重新 `npm run build` 或上传 `game-dist.zip`，玩家刷新即见；
  2. **白名单与隐私安全**：新 IP 素材不进入公开仓库 `draw-pack-flo`，未获白名单授权的玩家完全不可见；
  3. **单目录备份与整机迁移**：全部数据库与上传素材都在 `/opt/prism/pb_data/` 内，100% 兼容 [UBUNTU_IP_TEST_DEPLOY_GUIDE.md](./UBUNTU_IP_TEST_DEPLOY_GUIDE.md) 的备份与 5 阶段迁移流程；
  4. **未来零改代码切阿里云 OSS/CDN**：在 PocketBase `/_/` 控制台填好 OSS 参数即可无缝迁移对象存储。

### 2. 语音音量不一致的终极解法（无需任何手动调音滑块）
系统采用 **「双层全自动响度标准化」**，彻底告别靠人耳逐条调音量：

- **第一层（前端播放端 · 100% 全覆盖兜底，对全部旧音频与新上传音频即时生效）**：
  - [voice-engine.js](../src/audio/voice-engine.js) 内置 **双阶人声门限有效响度算法（ITU-R BS.1770 / EBU R128 思路）**：
    1. 首次解码音频时（耗时 `< 1.5 ms` 并缓存），按 `50 ms` 窗口自动剔除 `-45 dBFS` 以下绝对静音及低于有效均值 `-10 dB` 的呼吸/空停顿，仅测算真正人声发声段的有效响度（Active Speech RMS）；
    2. 自动计算单条增益并对齐至移动设备广播语音标准 **`-15.9 dBFS`（RMS = 0.16，贴合 `-16 LUFS`）**，安全限幅在 `0.32x ~ 7.5x`（`-10 dB ~ +17.5 dB`）之间并带 `1.25` 峰值天花板保护；
    3. 后端串联 Web Audio **`DynamicsCompressorNode` 动态防爆音限幅器**（`-2.5 dB` 阈值、`12:1` 压缩比），高潮呐喊台词绝不削波破音，轻声台词清晰饱满。
- **第二层（素材入库前 · 源头广播级标准化，可选自动增强）**：
  - 在 Gemini 整理脚本与本仓库 CLI 批量导入脚本 `prism-admin/backend/scripts/import-pack-manifest.mjs` 中，若本机装有 `ffmpeg`，会自动执行 **`loudnorm=I=-16:TP=-1.5:LRA=11`** 将源文件本身也统一至 `-16 LUFS` 标准 MP3。即便本机未装 `ffmpeg`，也可直接通过浏览器一键导入，第一层前端自动均衡仍能保证听感一致。

---

## 二、第 1 步：交给 Gemini 任务模式的完整提示词

复制下面整段提示词，仅修改顶部 **`【本次任务参数】`** 中的填空项即可直接运行：

```markdown
# 角色与任务目标
你是一名二次元典藏卡牌（PRISM Holographic Pack）的资产整理与配置专家。
请根据我提供的原始图片/动图素材文件夹与语音对照表，**批量完成卡牌稀有度分级、中英文命名、语音精准匹配、标准目录重命名整理与结构化配置导出**。

⚠️ 铁律：
1. **严禁修改、删除或移动原始目录中的任何原文件**，所有输出一律复制到全新的输出目录。
2. **严禁编造不存在的文件名或语音台词**；语音必须严格来自我提供的语音对照表与真实音频文件，找不到的明确标出。
3. **严格遵守下方项目命名规范**，不得自行发明新字段名或新稀有度代号。

---

## 【本次任务参数】（由我填写）
- **IP 中文名**：`<例如：进击的巨人>`
- **IP 英文全称**：`<例如：ATTACK ON TITAN>`
- **IP 英文短代号 (`ipCode`)**：`<2~12位纯小写字母/数字，例如：aot / onepiece / naruto>`
- **卡包编号 (`packCode`)**：`<固定格式 <ipCode>-s01 或 <ipCode>-s02，例如：aot-s01>`
- **卡包展示名 / 起始编号**：`<例如：A01 · 自由之翼典藏包；全新卡包填起始编号 001，若是往已有卡包追加请填接续编号如 041>`
- **原始素材位置**：
  - 图片/视频目录：`<填写本地路径或已上传附件说明>`
  - 语音音频目录：`<填写本地路径>`
  - 语音对照表格：`<填写 CSV / XLSX / Markdown 文件路径>`
- **输出目录**：`./prism_pack_output/<packCode>/`

---

## 一、必须严格遵守的 PRISM 项目规范

### 1. 六阶稀有度代号（严格 6 选 1，全小写）
按稀有度从低到高排序，同一卡包内编号 `serialNum` 必须按以下顺序递增：
1. `common`（I · 常驻）：普通日常/黑白线稿/常规构图（建议占全包 ~24%~28%）
2. `rare`（II · 稀有）：氛围感较好的常规彩色插画（建议占 ~20%~24%）
3. `holo`（III · 全息）：光影/构图突出、角色辨识度高（建议占 ~20%~24%）
4. `ultra`（IV · 鎏金）：高质量名场面/双人或群像/大招特写（建议占 ~14%~18%）
5. `secret`（V · 秘藏）：最具收藏价值的顶级满幅艺术插画（建议占 ~10%~14%，`fullArt: true`）
6. `live`（VI · 极光）：**所有 MP4 / WebM / GIF 动态视频卡必须归入此阶**（一般 1~3 张，`fullArt: true`，`isLive: true`）

### 2. 全局唯一 `cardId` 命名规则
- 格式：全小写英文 + 数字 + 短横线（kebab-case），长度 ≤ 60 字符，禁止中文/空格/下划线。
- 必须以 `<ipCode>-` 开头防跨 IP 撞名：
  - `common` / `rare` / `holo` / `ultra`：`<ipCode>-<角色拼音或英文名>-<画面关键词>`（如 `jjk-gojo-ink`）
  - `secret`：`<ipCode>-secret-<角色>-<画面关键词>`（如 `kny-secret-tanjiro-hinokami`）
  - `live`：`<ipCode>-live-<角色>-<画面关键词>`（如 `kny-live-inosuke-tempest`）

### 3. 中英文卡名与卡片元数据规则
- `serial`：3 位补零格式 `"NNN/TOTAL"`（如 `"001/034"`），`serialNum` 为对应整数 `1`~`34`。
- `cnName`（中文主卡名）：**纯中文，2~6 字（强烈优先 4 字）**，凝练有画面感，严禁夹杂英文、数字或技术词。
- `enName`（英文副标题名）：2~4 个英文词，Title Case（如 `Limitless Ink`、`Astral Bloom`）。
- `tag`（全大写英文主题标签）：1 个词（4~12 字母），如 `SIX-EYES`、`BREATH`、`DOMAIN`。
- `trait`（双语短签）：严格格式 `"<cnName> · <2~3词英文短意象>"`（如 `"墨染无下限 · Inked Limitless"`）。
- `fullArt`：`secret` 与 `live` 设为 `true`，其余为 `false`；`isLive`：仅 `live` 为 `true`。
- `cropY`：根据画面人物视觉中心估算 `0.25`~`0.55`（特写 `0.28~0.35`，全景 `0.38~0.48`）。
- `edgeColor` / `textColor` / `frameBg`：根据画面主色调配一组和谐的十六进制颜色。

### 4. 语音匹配与音频命名规则
- **配音覆盖范围**：默认给 **III 阶及以上（`holo`、`ultra`、`secret`、`live`）** 全部配语音；`common` 与 `rare` 保持无语音（`voice: null`）。
- **匹配优先级**：先严控同一角色，再按场景情绪贴合度挑选，同包内尽量不重复；完全找不到合适语音时将 `status` 标为 `"missing"` 严禁编造。
- **音频目标文件名**：严格命名为 `voices/<cardId>.mp3`（**不带数字序号前缀**！）。
- **语音响度标准化**：若环境有 `ffmpeg`，转码音频时统一加滤镜 `-af loudnorm=I=-16:TP=-1.5:LRA=11 -ar 44100 -ac 2 -b:a 128k`，使全部语音源响度统一至 `-16 LUFS` 广播标准。
- **语音字幕字段**：`speaker`（中文角色名）、`lineJp`（日文原声台词）、`lineCn`（自然中文翻译）。

### 5. 输出目录与文件命名规则
```text
prism_pack_output/<packCode>/
├── manifest.json                                          # 完整结构化配置（供后台/脚本一键导入）
├── review-table.csv                                       # UTF-8 with BOM，供 Excel/WPS 人工核对
├── audit-report.md                                        # 数量分布、非 9:16 比例清单、缺失语音与自检报告
├── cards/<ipCode>/<rarity>/<NNN>_<cardId>.webp            # 高清卡面（9:16 竖图，720×1280~900×1600，WebP Q84）
├── cards/<ipCode>/live/<NNN>_<cardId>.mp4                 # LIVE 动卡视频（必须配同名 .webp 首帧静图）
├── thumbs/<ipCode>/<rarity>/<NNN>_<cardId>.webp           # 图鉴缩略图（9:16，360×640，WebP Q78）
└── voices/<cardId>.mp3                                    # 角色语音（仅 holo/ultra/secret/live，按 cardId 命名）
```
- **防误裁切保护**：接近 9:16（`0.50 <= width/height <= 0.63`）可直接微调；**明显偏离 9:16 的横图/方图严禁粗暴裁掉头部**，先按原比例转换并列入 `audit-report.md` 的「需人工二次裁剪清单」。

---

## 二、`manifest.json` 输出 Schema
```json
{
  "schemaVersion": 1,
  "ip": {
    "code": "<ipCode>",
    "name": "<IP中文名>",
    "shortName": "<2~3字简称>",
    "enName": "<IP英文全称>",
    "accent": "#38bdf8",
    "tagline": "<一句话IP简介>"
  },
  "pack": {
    "code": "<packCode>",
    "ipCode": "<ipCode>",
    "seriesCode": "<如 A01>",
    "name": "<如 A01 · 自由之翼典藏包>",
    "shortLabel": "<如 巨人 · A01>",
    "bagStyle": "atelier",
    "description": "<卡池数量与亮点简介>"
  },
  "cards": [
    {
      "cardId": "jjk-gojo-ink",
      "packCode": "jjk-s01",
      "serial": "009/019",
      "serialNum": 9,
      "rarity": "holo",
      "cnName": "墨染无下限",
      "enName": "Limitless Ink",
      "tag": "SIX-EYES",
      "trait": "墨染无下限 · Inked Limitless",
      "fullArt": false,
      "isLive": false,
      "cropY": 0.34,
      "edgeColor": "#133a52",
      "textColor": "#e8faff",
      "frameBg": "linear-gradient(155deg, #1a4b68 0%, #0c2638 48%, #05121c 100%)",
      "sourceImage": "原始相对路径/xxx.png",
      "assetImagePath": "cards/jjk/holo/009_jjk-gojo-ink.webp",
      "assetThumbPath": "thumbs/jjk/holo/009_jjk-gojo-ink.webp",
      "assetLivePath": "",
      "voice": {
        "status": "matched",
        "sourceAudio": "原始语音路径/gojo_03.mp3",
        "assetVoicePath": "voices/jjk-gojo-ink.mp3",
        "speaker": "五条悟",
        "lineJp": "無限はね、至るところにあるんだよ。",
        "lineCn": "所谓无下限啊，可是无处不在的哦。"
      }
    }
  ]
}
```
```

---

## 三、第 2 步：一键批量入库到阿里云服务器（2 种方式任选）

### 方式 1（最推荐 · 纯网页点一下，零命令行）
1. 用电脑浏览器打开运营后台 **`http://你的公网IP:8080/admin/`** 并登录。
2. 左侧进入 **卡包与卡牌**，点击右上角 **「导入标准卡包」**。
3. 点击 **「选择卡包文件夹」**，直接选中 Gemini 输出的 `prism_pack_output/<packCode>/` 文件夹。
4. 弹窗自动解析 `manifest.json` 并展示全部卡牌、命中卡图/缩略图/动卡/语音与双语台词预览。
5. 核对无误后点击 **「开始一键批量入库」**，等待进度条走完即全部写入 PocketBase 数据库与 `/opt/prism/pb_data/storage/`！
   - 若某张卡被列入「需人工裁剪清单」，导入后直接在卡牌列表点编辑图标即可在线裁剪/旋转。
   - 若需要给测试玩家开放该新卡包，在「卡包管理」点击 **「授权全员」** 或在「玩家账号」勾选对应玩家即可。

### 方式 2（CLI 命令行批量脚本 · 自动 `ffmpeg` 响度标准化）
如果电脑已安装 Node.js 18+（可选安装 `ffmpeg` 做源头 `-16 LUFS` 标准化），可以直接在本地 `project-admin` 目录执行：

```powershell
# 1) 先本地预演校验（不修改服务器数据）
node backend/scripts/import-pack-manifest.mjs `
  --dir "D:\prism_pack_output\aot-s01" `
  --dry-run

# 2) 正式一键批量入库到阿里云服务器
node backend/scripts/import-pack-manifest.mjs `
  --dir "D:\prism_pack_output\aot-s01" `
  --url "http://你的公网IP:8080" `
  --email "你的后台超管邮箱" `
  --password "你的后台超管密码"
```

> 可选参数：`--skip-existing`（跳过已存在同 ID 卡牌，适合断点续传）、`--default-allow`（新玩家默认可见）、`--no-normalize`（跳过 `ffmpeg` 响度重编码）。
