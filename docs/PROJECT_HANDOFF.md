# PRISM · 全息典藏拆包台 项目交接与架构总览

> **文档用途**：供新开对话窗口快速恢复完整项目上下文（技术架构、代码地图、已定型的产品/美术决策、素材路径、构建与验收规范、后续待办）。  
> **更新日期**：2026-12-23 | **当前分支**：`feat/prism-v2-upgrade`

---

## 1. 产品定位与最终目标

- **产品形态**：面向朋友间娱乐赠送的 **NFC 实体玩具联名全息抽卡 H5 / PWA Web 应用**（非商业化，零微信包体/审核限制，**以现代手机端如 iPhone 17 `402×740` 为核心体验基准**，同时完整适配桌面端 `1280×800` 及以上全分辨率）。
- **核心使用链路**：朋友用手机 NFC 碰一碰实体玩具（携带 `?nfc=1` 参数跳转）或直接访问网址 → 首次进入按当前默认 IP 短暂加载并持久化缓存素材（后续打开直接秒进免加载，切换新 IP 时按需加载对应 IP 素材）→ 自主注册/登录极简账号（支持任意中文/英文昵称，无需短信/邮箱验证）→ 每日领取无上限累积免费补给、签语日历与首次 NFC 碰一碰随机好礼 → 单包撕开、卡包盒挑包验包或手机物理摇一摇验包 → 沉浸式逐张大卡叠翻（含连续丝滑多阶跃迁爆光演出、6 阶全息/视频 LIVE 卡、IP 专属纯音乐与 III~VI 阶 54 条角色台词语音）→ 原生底部 4 格导航切换典藏册、星尘工坊与「我的」中心 → 3D 赏卡展台鉴赏与跨设备云端自动合并存档。
- **技术路线**：前端 **PixiJS v8 (`^8.9.2`) WebGL2 自定义 3D 透视着色器 + Vite 6 + 原生 Service Worker (`public/sw.js`) & PWA Manifest**；后端 **PocketBase (`^0.29.0`)** 单文件云存档与账号服务（断网/无后端自动静默降级为本地 `localStorage` 游客模式）。

---

## 2. 本地开发环境与常用命令

- **操作系统 / Shell**：Windows（PowerShell 5.1；命令串联使用 `;`，不要用 `&&`）
- **项目根目录**：`d:\AI-coding\draw-pack-flo\project`
- **启动命令**：
  - 前端开发服（`http://127.0.0.1:4180/`）：`npm run dev`
  - 本地 PocketBase（`http://127.0.0.1:8090/`，Vite 已代理 `/api` 与 `/_`）：
    `.\server\bin\pocketbase.exe serve --http 127.0.0.1:8090 --dir server\pb_data --migrationsDir server\pb_migrations --publicDir dist`
  - 生产构建：`npm run build`（输出 `dist/`）
- **本地素材处理环境**：Python 3.13 + `Pillow` + `imageio_ffmpeg`（内含 `ffmpeg-win-x86_64-v9.0.2.exe`，已用于压缩 BGM MP3、转码 WebP / MP4）+ `edge-tts`。
- **全局验收工作流约束（已安装全局插件 `browser-verify-workflow`）**：
  - 每次前端改动并 `npm run build` 通过后，生成精简 4 段式 `.agent/VERIFY.md`（已加入 `.git/info/exclude` 防止误提交），派发独立全新 `browser` 子智能体（`Model: "flash"`）以 **iPhone 17 `402×740` 移动端为主 + `1280×800` 桌面端回归**逐项验收并返回纯文本报告。
  - 若验收发现问题，**严禁直接自动改代码**，先向用户汇报问题清单等待确认；全部通过后自动删除 `.agent/VERIFY.md`。

---

## 3. 代码库与目录职责地图

| 路径 | 核心职责 |
| :--- | :--- |
| `vite.config.js` & `public/sw.js` | **生产 Workbox PWA + 开发环境统一本地持久化缓存（`prism-media-v2`）**：生产构建由 `vite-plugin-pwa` 自动生成 `dist/sw.js` 与 `dist/manifest.webmanifest`，拦截全部 `/assets/**` 图片/视频/MP3 音频执行 Cache-First + `rangeRequests: true`（HTTP 206 分段响应）最长 365 天留存；开发环境由 `public/sw.js` 提供一致缓存行为，配合 PWA「添加到主屏幕」获得 iOS 长期留存 |
| `src/assets-preloader.js` | **按当前 IP 分包预加载管理器**：启动时注册 `/sw.js` 并申请 `navigator.storage.persist()`；首次访问仅 6 路并发拉取当前默认 IP 全部卡图/缩略图/LIVE 视频/角色语音/压缩 BGM 与 90KB 共享 SFX 落盘缓存；后续启动或切回已缓存 IP 直接跳过进度浮层秒进；切换至未访问新 IP 时二次按需短暂加载 |
| `index.html` | 页面 DOM 结构：极简大厅浮层（上方居中黄色卡包库存 `#stageStockPill`、右上方竖排纯图标工具列 `#stageRightTools` 含摇手机 `#shakeBtn` 与道具背包 `#stageItemsBtn`、道具弹窗 `#itemsPopover`、底部极简保底文字 `#stagePityText`）、4 格移动端底部主导航 `#mobileBottomNav`、实底全屏一级 Tab 页（图鉴 `#binderModal` 含右上进度胶囊 `#binderProgressPill` / 工坊 `#achModal` / 我的 `#mobileProfileModal`）、卡包选择弹窗（含「说明」入口 `#packOpenCodexBtn`）、按 IP 分包预加载进度浮层 `#packPreloadOverlay` 及全站纯 SVG 图标关闭/返回按钮 |
| `src/main.js` | 应用主入口：PixiJS v8 初始化、启动离屏 WebGL 卡面着色器预热（`warmupCardShaders`）、物理撕包与移动端 TCG Pocket 叠翻/3+2 总览交互、主循环 `tick()`、卡包盒会话（已隐藏大厅多选与五连抽入口，保留底层能力）与老板催促/抽卡反应联动、独立 BGM/SFX 音量控制台、移动端 4 格底栏切换与开发调试栏（`#devDebugBar`，正式构建自动隐藏） |
| `src/styles.css` | 暗房/白昼双光效 UI 样式、移动端优先全分辨率响应式布局、极简抽卡大厅定位、高对比度「我的」双模式中心、移动端原生实底全屏 Tab 页（自动隐藏顶栏与关闭按钮）、居中防裁切 NFC/赠礼弹窗、图鉴进度胶囊与分包加载浮层样式 |
| `src/game/reveal-choreography.js` | **翻卡蓄力与多阶跃迁演出编排器**：管理点击下沉 `0.15s`（光内收）→ 松手回弹 → 低阶直翻 / 高阶连续多阶时间线（Blue → Violet → Gold → Rose → Aurora）与停拍爆开节奏 |
| `src/input/motion-shake.js` | **手机物理摇一摇体感验包控制器**：封装 `DeviceMotionEvent` 加速度峰值检测、防抖冷却与 iOS 13+ HTTPS 授权请求，联动「我的」中心开关与抽卡台摇包验包 |
| `src/ui/multi-stage.js` | 原生 WebGL 多包与 3D 叠放卡堆控制器（复用真实 `FoilPackRenderer` 与 `Card3DView`、Tier I/II 自动飞入卡池、高阶卡点击/拖入卡池，当前大厅入口已按需隐藏，底层保持修复完好） |
| `src/audio/bgm-engine.js` | 真·双轨 Deck A/B 流式等功率交叉淡入淡出 BGM 引擎：驱动 6 首已压缩 IP 常态与欧皇包 MP3，支持语音柔和闪避（Ducking）、独立开关与 0–100% 音量调节 |
| `src/audio/voice-engine.js` | **Tier III (`HOLO`) ~ Tier VI (`LIVE`) 人物台词语音引擎**：全覆盖 54 张高阶卡牌台词 MP3，联动电影感双语字幕 `#voiceCaption` 与静音优雅降级 |
| `src/audio/shake-sfx.js` | 真实 Foley 摇包验包音效引擎：11 条 CC0 真实音效 MP3，每次摇包随机叠加播放包内 1~3 张卡片对应稀有度音效（`0.10~0.20s` 随机错峰） |
| `src/sound.js` | Web Audio 实时合成交互音效控制器：含铝箔揉捏/撕裂、按压蓄力 `cardPressCharge`、**连续跃迁上扬音扫 `cardAnticipateSwell`**、阶梯跃迁音、翻卡和弦、分阶徽章点亮 `badgeDing` 与独立 SFX 音量控制 |
| `src/config/voice-lines.js` | 三大 IP 常态与欧皇包 BGM 路径配置（`PACK_BGM_CONFIG`）及 **54 张 Tier III~VI 卡牌**中日双语台词与语音文件路径映射（44 条真实声优原声切片 + 10 条日语占位 TTS） |
| `src/config/fortunes.js` & `src/ui/fortune-calendar.js` | 100 条原创日常签语、8 大签种特效色彩配置与月历视图组件（默认仅展示当天，支持按月点选回看往日签语） |
| `src/cards-config.js` & `src/packs-registry.js` | 6 阶稀有度常量 `RARITY_META`、异画工艺 `FOIL_VARIANTS` 与三大正式卡包注册表（共 93 张实图/视频卡） |
| `src/gacha.js` | 6 阶概率抽卡引擎：前 3 槽/第 4 槽/第 5 命中槽严格对齐 `RARITY_CODEX`（54% / 31.3% / 11.5% / 3.2%），含小保底/大保底、心愿单 60% 定轨、幸运加持、欧皇全闪包与逆闪/棱镜异画判定 |
| `src/textures.js` | 离屏高清卡面烘焙（全幅纯净原画 + 无底块悬浮中英文卡名贴图）、**三大 IP 专属无人物高清典藏卡背**（芙莉莲魔法星盘 / 咒术无下限结界 / 鬼灭麻叶和纹）、铝箔卡包正/背面、6 阶纯图标宝石纹章与 2 款异画纯图标烘焙 |
| `src/render/shaders.js` & `card-renderer.js` | PixiJS v8 WebGL2 着色器与 `Card3DView`：去除翻卡前稀有度颜色剧透光圈、新增**连续丝滑 RGB 多阶跃迁着色器与 60fps 渐进光晕**、全息/鎏金/秘藏/实况 4 档差异化华丽流光边框、徽章点亮后斜向高光扫过、重复卡星尘向上渐隐浮升及 `liveMedia` 帧驱动 |
| `src/render/gallery-stage.js` | 独立 3D 赏卡展台：单卡全屏 360° 拖拽回正、移动端零溢出顶部纯图标工具栏（设为本命 / 光学调参贴底零滚动抽屉 / 角色语音高可靠点击）、异画永久点亮（`160 星尘`）与底部收藏胶片条 |
| `src/render/stage-pack.js`, `light-jet.js`, `vfx.js` | 3D 铝箔补充包渲染器、撕包光束喷发、摇包撕口两端 `1×1` 荧光微粒实时追踪溢出（100 粒）、按压光内收粒子、连续跃迁背景渐变光环与翻卡瞬爆收束特效 |
| `src/config/game-config.js`, `src/game/profile.js`, `engine.js`, `lucky-share.js` | 核心数值配置（**已移除卡包库存 20 上限** `maxStock: null`、补全 `BUFF_META` 道具中文说明、73 项成就与隐藏成就占卜）、玩家存档合并、每日签到/NFC/后悔卡原子回滚与好友好运 Buff 分享 |
| `public/assets/audio/` | `bgm/`（6 首已压缩 80kbps 44.1kHz 立体声 MP3，总计 **10.97 MB**，较原 22.55 MB 缩减 51.4%）、`sfx/`（11 条 CC0 音效 MP3，0.09 MB）、`voices/`（54 条 III~VI 阶角色语音 MP3，2.29 MB） |

---

## 4. 当前已收录三大正式卡包（总计 93 张，0 占位包）

| IP / Pack ID | 名称 | 卡数 | 稀有度分布 | LIVE 动态卡 | 专属 BGM（已压缩） | 专属无人物卡背 |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| `frieren` / `frieren-s01` | 葬送的芙莉莲 · S01 旅途典藏包 | **40** | C10 / R8 / H8 / U5 / S7 / L2 | `032` & `033`（GIF 占位动卡） | `frieren.mp3` (1.79MB) + `frieren-god.mp3` (2.19MB) | 鎏金翠玉魔法星盘 |
| `jjk` / `jjk-s01` | 咒术回战 · J01 领域展开典藏包 | **19** | C4 / R4 / H4 / U3 / S3 / L1 | `019_jjk-live-yuji-divergent.mp4` | `jjk.mp3` (1.58MB) + `jjk-god.mp3` (1.79MB) | 深渊六眼无下限咒印结界 |
| `kny` / `kny-s01` | 鬼灭之刃 · K01 呼吸剑影典藏包 | **34** | C6 / R7 / H8 / U7 / S5 / L1 | `034_kny-live-inosuke-tempest.mp4` | `kny.mp3` (1.83MB) + `kny-god.mp3` (1.79MB) | 绯金日轮麻叶和风织纹 |

---

## 5. 已定型的用户核心审美与技术约束（后续迭代务必遵守！）

1. **移动端优先（以 iPhone 17 `402×740` 为主基准）**：
   - 底部常驻 4 格主导航栏（抽卡 / 图鉴 / 工坊 / 我的），进入翻卡或 3D 展台自动隐退进入沉浸态；
   - **一级页签（图鉴 / 工坊 / 我的）在移动端为原生实底全屏页（`z-index: 43`），彻底隐藏全局顶栏与抽卡台浮层，且不显示右上角关闭 `×` 图标**（玩家点击底栏「抽卡」直接返回）；
   - 「图鉴」顶部去除冗长副标题，右上角以紧凑进度胶囊展示收集进度，移除 3D 展台与概率说明按钮（点已拥有卡直接进入 3D 展台，概率说明迁至卡包选择弹窗并精简为「说明」）；「工坊」去除顶部副标题，占卜按钮精简为紧凑的「免费占卜」；「我的」在暗房与白昼模式下均保持高对比度卡片与清晰边框；
   - 全站所有「关闭 / 返回」按钮统一使用纯 SVG 图标（无文字标签）。
2. **极简抽卡大厅布局规范**：
   - 去除底部库存卡片与 20 上限限制，仅在上方居中展示黄色卡包图标 + 拥有数量（`#stageStockPill`）；
   - 去除底部摇包按钮与文字，仅在右上方展示竖排纯图标列：上为「摇动手机图标 (`#shakeBtn`)」，下为「道具背包图标 (`#stageItemsBtn`)」点击弹出 Buff 选择面板 (`#itemsPopover`)；
   - 去除保底进度条与点阵，底部仅保留极简文字提示（`再抽 N 包必出鎏金 · 再抽 M 包必出...`）；
   - 大厅隐藏「五连抽」与卡盒「多选」入口（保留底层逻辑）；卡包盒各槽位激活边框统一使用高亮度 `theme.highlight`（杜绝深色主题与背景融合）；开发版 `#devShakeInspector` 移动端固定左下角避免遮挡右侧工具栏。
3. **翻卡悬念与丝滑多阶跃迁演出规范**：
   - 拆包后 5 张未翻卡面保持统一未知感，严禁提前泄露稀有度色圈；
   - 点击下沉 `0.15s` 光内收 → 松手回弹 → 低阶直翻，高阶触发**连续丝滑 RGB 多阶跃迁爆光**（无断续闪断，伴随连续上扬音效）→ 停一拍瞬间爆光并迅速收住 → 纯净全画展示 → 无底块悬浮中英文卡名显现 → 左上角等级徽章「叮」点亮并斜向扫过高光（各阶音效与视效递增区分）；重复卡转换星尘向上渐隐浮升；
   - 手机端单包采用 TCG Pocket 风格逐张大卡叠翻 + 结算 3+2 零遮挡总览阵；卡背按 IP 独立定制且绝不出现人物。
4. **音频、缓存与首抽流畅度规范**：
   - 6 首 BGM MP3 保持无封面 80kbps 44.1kHz 立体声压缩体积（总计 10.97 MB）；支持双轨 Deck A/B 交叉淡入淡出与独立 BGM/SFX 混音台；
   - 54 条 Tier III~VI 角色台词语音（44 真实声优 + 10 占位 TTS）按需播放并联动双语字幕；
   - 首次启动通过 `#packPreloadOverlay` 仅加载当前默认 IP 素材并持久化至 `prism-media-v2` Cache Storage（配合 `/sw.js` HTTP 206 支持与 `storage.persist()`），启动同步执行离屏 `warmupCardShaders` 预热 WebGL 着色器；后续启动直接命中缓存免加载，切换新 IP 二次按需加载。
5. **LIVE 动卡与逻辑概率不变量**：
   - LIVE 动卡锁定高清短视频（`.mp4` / `.webm`，`720×1280`, 30fps, H.264 `yuv420p`, `-an -movflags +faststart`）；
   - 稀有度色阶锁定：Tier II `rare` = 冰蓝 `#3ad8ff`，Tier III `holo` = 紫晶 `#9b6bff`，Tier IV `ultra` = 鎏金，Tier V `secret` = 秘藏粉金，Tier VI `live` = 极光青金；
   - `gacha.js` 五槽概率严格对齐图鉴公示；后悔卡原子回滚禁止用于欧皇全闪包与开发免费包。

---

## 6. 外部原始素材与参考资产目录

- **原始图片/视频素材库**：`D:\AI-coding\draw-pack-flo\pic-download\asset\`
  - 已导入：`sousou no frieren\`（38 独特原画）、`Jujutsu Kaisen\`（18 图 + 1 MP4）、`kimetsu no yaiba\`（33 图 + 1 MP4）
  - 尚未使用（可用于后续新增卡包）：`chainsaw man\`（4 张）、`Gintama\`（4 张）、`fav\`（含 1 张 29MB 高清芙莉莲原画）
- **角色语音原始整理目录**：
  - `D:\AI-coding\draw-pack-flo\pic-download\voice\jjk_kimetsu_30chars_complete_bundle`（咒术回战 + 鬼灭之刃真实角色语音素材）
  - `D:\AI-coding\draw-pack-flo\pic-download\voice\frieren`（芙莉莲联动角色语音视频与时间戳文稿）

---

## 7. 后续迭代待办（按优先级）

1. **素材品质持续升级**：
   - 将剩余 10 条非主力角色占位日语 TTS（`public/assets/audio/voices/*.mp3`）逐步替换为真实动漫声优原声切片；
   - 为「葬送的芙莉莲 · S01」替换 2 张占位 GIF LIVE 卡为高清 MP4 视频卡；
   - 扩充 `chainsaw man`（电锯人）、`Gintama`（银魂）等新 IP 卡包。
2. **线上部署与实体 NFC / PWA 实机联调**：
   - 将 `dist/` 静态产物与 PocketBase 部署至轻量云服务器并配置 HTTPS 域名（HTTPS 下可正式启用 iOS 摇手机体感授权与 Service Worker 完整缓存）；
   - 建议引导朋友在 iPhone Safari 点击「分享 → 添加到主屏幕」以 PWA 模式运行，从而豁免 iOS Safari 7 天未访问缓存回收机制，真正实现一次缓存长期秒开；
   - 写入 `https://<your-domain>/?nfc=1` 到实体 NFC 芯片完成实机碰一碰联调。
3. **赠礼个性化定制**：
   - 定制赠礼纪念信笺文案（替换成送给特定朋友的专属祝福语）。

---

## 8. 新对话开场推荐提示词（直接复制使用）

```text
请先阅读项目根目录下的 docs/PROJECT_HANDOFF.md 了解完整架构、当前进度与既定设计规范，检查 git status 后确认本地预览环境（Vite 4180 + PocketBase 8090），然后我们继续在这个项目上进行下一步迭代：[填写你的新需求]
```
