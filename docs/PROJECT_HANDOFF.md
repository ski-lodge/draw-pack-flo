# PRISM · 全息典藏拆包台 项目交接与架构总览

> **文档用途**：供新开对话窗口快速恢复完整项目上下文（技术架构、代码地图、已定型的产品/美术决策、素材路径、构建与验收规范、后续待办）。  
> **更新日期**：2026-12-23 | **当前分支**：`feat/prism-v2-upgrade`  
> **线上静态预览（Google Cloud Run）**：`https://prism-pack-preview-16223970576.asia-southeast1.run.app`（项目 `feisty-oasis-34flp`，区域 `asia-southeast1`）

---

## 1. 产品定位与最终目标

- **产品形态**：面向朋友间娱乐赠送的 **NFC 实体玩具联名全息抽卡 H5 / PWA Web 应用**（非商业化，零微信包体/审核限制，**以现代手机端如 iPhone 17 `402×740` 为核心体验基准**，同时完整适配 `360×640` 短屏与桌面端 `1280×800` 及以上全分辨率）。
- **核心使用链路**：朋友用手机 NFC 碰一碰实体玩具（携带 `?nfc=1` 参数跳转）或直接访问网址 → 首次进入按当前默认 IP 短暂加载并持久化缓存素材（后续打开直接秒进免加载，切换新 IP 时按需加载对应 IP 素材）→ 自主注册/登录极简账号（支持任意中文/英文昵称，无需短信/邮箱验证）→ 每日领取无上限累积免费补给、签语日历与首次 NFC 碰一碰随机好礼 → 单包撕开、卡包盒挑包验包或手机物理摇一摇验包 → 沉浸式居中逐张大卡叠翻（含连续丝滑多阶跃迁爆光演出、6 阶全息/视频 LIVE 卡、IP 专属纯音乐与 III~VI 阶 54 条角色台词语音）→ 原生底部 4 格导航切换典藏册、星尘工坊与「我的」中心 → 3D 赏卡展台鉴赏与跨设备云端自动合并存档。
- **技术路线**：前端 **PixiJS v8 (`^8.9.2`) WebGL2 自定义 3D 透视着色器 + Vite 6 + VitePWA Workbox (`dist/sw.js`) & 开发期 `public/sw.js`**；后端 **PocketBase (`^0.29.0`)** 单文件云存档与账号服务（断网/纯静态预览自动静默降级为本地 `localStorage` 游客模式）；云端静态预览由零依赖 Node HTTP 静态服务 `server/static-server.mjs`（支持 MP4/MP3 HTTP 206 Range）托管于 Google Cloud Run。

---

## 2. 本地开发、云端预览与常用命令

- **操作系统 / Shell**：Windows（PowerShell 5.1；命令串联使用 `;`，不要用 `&&`）及 Linux 远程容器环境
- **本地项目根目录**：`d:\AI-coding\draw-pack-flo\project`
- **常用命令**：
  - 前端开发服（`http://127.0.0.1:4180/`）：`npm run dev`
  - 本地 PocketBase（`http://127.0.0.1:8090/`，Vite 已代理 `/api` 与 `/_`）：
    `.\server\bin\pocketbase.exe serve --http 127.0.0.1:8090 --dir server\pb_data --migrationsDir server\pb_migrations --publicDir dist`
  - 生产构建：`npm run build`（输出 `dist/`）
  - 生产静态服务（Cloud Run 启动入口）：`npm start`（`node server/static-server.mjs`，监听 `PORT` 默认 `8080`，提供 `/healthz` 健康检查与静态资源 Range 206 分段响应）
- **云端手机实时预览部署（Google Cloud Run Starter Tier）**：
  - 配置文件：`.firebaserc`（项目 `feisty-oasis-34flp`）、`Procfile`、`.gcloudignore`、`server/static-server.mjs`；
  - 部署流程：`npm run build` → `npm prune --omit=dev` → `gcloud alpha run deploy prism-pack-preview --project="feisty-oasis-34flp" --billing-project="feisty-oasis-34flp" --source . --no-build --base-image=nodejs22 --run-upload --region=asia-southeast1 --allow-unauthenticated --max=1 --no-cpu-boost --labels=managed-by=antigravity --quiet`。
- **本地素材处理环境**：Python 3.13 + `Pillow` + `imageio_ffmpeg`（内含 `ffmpeg-win-x86_64-v9.0.2.exe`，已用于压缩 BGM MP3、转码 WebP / MP4）+ `edge-tts`。
- **全局验收工作流约束（已安装全局插件 `browser-verify-workflow`）**：
  - 每次前端改动并 `npm run build` 通过后，以 **iPhone 17 `402×740`（暗房 + 白昼）为主 + `360×640` 短屏与 `1280×800` 桌面端回归**逐项验收并核查截图。

---

## 3. 代码库与目录职责地图

| 路径 | 核心职责 |
| :--- | :--- |
| `vite.config.js` & `public/sw.js` | **生产 Workbox PWA + 开发环境统一本地持久化缓存（`prism-media-v2`）**：生产构建由 `vite-plugin-pwa` 自动生成 `dist/sw.js` 与 `dist/manifest.webmanifest`，拦截全部 `/assets/**` 图片/视频/MP3 音频执行 Cache-First + `rangeRequests: true`（HTTP 206 分段响应）最长 365 天留存；开发环境由 `public/sw.js` 提供一致缓存行为，配合 PWA「添加到主屏幕」获得 iOS 长期留存 |
| `server/static-server.mjs`, `Procfile`, `.gcloudignore`, `.firebaserc` | **Google Cloud Run 轻量静态预览托管**：零依赖 Node 22 HTTP 服务，支持 MP4/MP3 HTTP 206 Range 响应、`index.html`/`sw.js` 禁用缓存防旧壳粘滞、`/api/*` 优雅返回离线降级提示及 `/healthz` 探活 |
| `src/assets-preloader.js` | **按当前 IP 分包预加载管理器**：启动时注册 `/sw.js` 并申请 `navigator.storage.persist()`；首次访问仅 6 路并发拉取当前默认 IP 全部卡图/缩略图/LIVE 视频/角色语音/压缩 BGM 与 90KB 共享 SFX 落盘缓存；后续启动或切回已缓存 IP 直接跳过进度浮层秒进；切换至未访问新 IP 时二次按需短暂加载 |
| `index.html` | 页面 DOM 结构：顶部卡包切换与星尘余额栏、抽卡大厅卡包盒与库存左右并排条（`#stageSubBar`）、右上方竖排纯图标工具列（`#shakeBtn` + `#stageItemsBtn`）、道具弹窗（`#itemsPopover`）、极简保底提示（`#stagePityText`）、卡片左上角说话人+声音图标浮标（`#voiceCaption`，无字幕行）、原神风格精简成就浮标（`#achToast`）、4 格移动端底部主导航（`#mobileBottomNav`）、全屏一级页签（图鉴 `#binderModal` / 工坊 `#achModal` / 我的 `#mobileProfileModal` 含统一道具背包 `#mpBackpackGrid`）、3D 展台（`#galleryView` 含右上「本命·语音·调参」纯图标列与向下展开 `#galleryTuningMenu`）、精简标题卡包展馆（`#packModal`：`PRISM · 卡包展馆`）与全局按需说明气泡（`#infoPopoverLayer`） |
| `src/main.js` | 应用主入口：PixiJS v8 初始化、启动离屏 WebGL 卡面着色器预热（`warmupCardShaders`）、物理撕包与移动端居中逐张叠翻（去除底部按钮，翻完再点直入 3+2 总览）、弹窗防冲突队列（高罕横幅/每日首签/成就浮标/语音浮标互不遮挡）、统一返回栈（`modalReturnStack` + `galleryReturnContext`，关闭任意子弹窗或展台返回精确回到来源页签）、图鉴纯中文卡名（`getCardCnName`）、星尘工坊 3×2 极简图标格、隐藏成就整合栏+免费占卜、紧凑好运分享与开发调试栏（`#devDebugBar`，正式构建自动隐藏） |
| `src/styles.css` | 暗房/白昼双光效 UI 样式（含 Sections 12–15）：全局顶部控件统一半高上边距、单行无浮动标题栏、纯图标稀有度筛选、响应式 `clamp()` 等比字号、对称贴底 4 格导航、全页面白昼高对比度适配、3×2 工坊图标格（`.workshop-icon-wrap` 解耦角标与 `.relic-halo` 裁切）、3D 展台向下展开纯图标调参菜单、全站轻通透暗化磨砂弹窗遮罩（保留触发源可见性） |
| `src/game/reveal-choreography.js` | **翻卡蓄力与多阶跃迁演出编排器**：管理点击下沉 `0.15s`（光内收）→ 松手回弹 → 低阶直翻 / 高阶连续多阶时间线（Blue → Violet → Gold → Rose → Aurora）与停拍爆开节奏 |
| `src/input/motion-shake.js` | **手机物理摇一摇体感验包控制器**：封装 `DeviceMotionEvent` 加速度峰值检测、防抖冷却与 iOS 13+ HTTPS 授权请求，联动「我的」中心开关与抽卡台摇包验包 |
| `src/ui/multi-stage.js` | 原生 WebGL 多包与 3D 叠放卡堆控制器（复用真实 `FoilPackRenderer` 与 `Card3DView`、Tier I/II 自动飞入卡池、高阶卡点击/拖入卡池，当前大厅入口已按需隐藏，底层保持完好） |
| `src/audio/bgm-engine.js` | 真·双轨 Deck A/B 流式等功率交叉淡入淡出 BGM 引擎：驱动 6 首已压缩 IP 常态与欧皇包 MP3，支持语音柔和闪避（Ducking）、独立开关与 0–100% 音量调节 |
| `src/audio/voice-engine.js` | **Tier III (`HOLO`) ~ Tier VI (`LIVE`) 人物台词语音引擎**：全覆盖 54 张高阶卡牌台词 MP3，联动卡片左上角说话人+声音图标浮标 `#voiceCaption` 与静音优雅降级 |
| `src/audio/shake-sfx.js` | 真实 Foley 摇包验包音效引擎：11 条 CC0 真实音效 MP3，每次摇包随机叠加播放包内 1~3 张卡片对应稀有度音效（`0.10~0.20s` 随机错峰） |
| `src/sound.js` | Web Audio 实时合成交互音效控制器：含铝箔揉捏/撕裂、按压蓄力 `cardPressCharge`、**连续跃迁上扬音扫 `cardAnticipateSwell`**、阶梯跃迁音、翻卡和弦、分阶徽章点亮 `badgeDing` 与独立 SFX 音量控制 |
| `src/config/voice-lines.js` | 三大 IP 常态与欧皇包 BGM 路径配置（`PACK_BGM_CONFIG`）及 **54 张 Tier III~VI 卡牌**角色名与语音文件路径映射（44 条真实声优原声切片 + 10 条日语占位 TTS） |
| `src/config/fortunes.js` & `src/ui/fortune-calendar.js` | 100 条原创日常签语、8 大签种特效色彩配置与月历视图组件（默认仅展示当天，支持按月点选回看往日签语） |
| `src/cards-config.js` & `src/packs-registry.js` | 6 阶稀有度常量 `RARITY_META`、异画工艺 `FOIL_VARIANTS` 与三大正式卡包注册表（共 93 张实图/视频卡，每张均含中文名 `trait` 前缀） |
| `src/gacha.js` | 6 阶概率抽卡引擎：前 3 槽/第 4 槽/第 5 命中槽严格对齐 `RARITY_CODEX`（54% / 31.3% / 11.5% / 3.2%），含小保底/大保底、心愿单 60% 定轨、幸运加持、欧皇全闪包与逆闪/棱镜异画判定 |
| `src/textures.js` | 离屏高清卡面烘焙（全幅纯净原画 + 无底块悬浮中英文卡名贴图）、**三大 IP 专属无人物高清典藏卡背**（芙莉莲魔法星盘 / 咒术无下限结界 / 鬼灭麻叶和纹）、铝箔卡包正/背面、6 阶纯图标宝石纹章与 2 款异画纯图标烘焙 |
| `src/render/shaders.js` & `card-renderer.js` | PixiJS v8 WebGL2 着色器与 `Card3DView`：**升级双光效典藏穹拱展厅舞台着色器 `BACKDROP_FRAG`**（暗房墨玉香槟金圣殿 / 白昼天光青岚石壁龛展廊 + 同心展台光环 + 双层飘浮星尘微粒）、连续丝滑 RGB 多阶跃迁卡面着色器、4 档流光边框、徽章斜向扫光、重复卡星尘浮升及 `liveMedia` 帧驱动 |
| `src/render/gallery-stage.js` | 独立 3D 赏卡展台：实时测量顶部标题底边与底部卡册顶边净空（`_measureCardBand` / `_computeCardWidth`）实现零遮挡上下对称居中；右上顺序固定为 **本命爱心 → 语音喇叭 → 调参图标**；点击调参向下展开纯图标列（**双向箭弧翻背 / 逆闪 / 棱镜**，固定默认光学参数 `1.0`，去除滑块与底部弹窗、卡片永不缩小，未解锁工艺置灰点击弹 160 星尘解锁确认气泡） |
| `src/render/stage-pack.js`, `light-jet.js`, `vfx.js` | 3D 铝箔补充包渲染器、撕包光束喷发、摇包撕口两端 6 阶粒子溢出（**按 `dayMix` 实时自适应：暗房荧光微粒 / 白昼正常混合高饱和深描边宝石微粒**，同时增强白昼下冲击波与星火清晰度）、按压光内收粒子、连续跃迁背景渐变光环与翻卡瞬爆收束特效 |
| `src/config/game-config.js`, `src/game/profile.js`, `engine.js`, `lucky-share.js` | 核心数值配置（无库存上限 `maxStock: null`、隐藏成就占卜仅保留**每日免费 1 次且每周上限 2 次** `getOracleStatus` / `oracleWeek` / `oracleWeekCount`、取消星尘付费占卜、73 项成就）、玩家存档云端合并、每日签到/NFC/后悔卡原子回滚与好友好运 Buff 分享 |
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

1. **移动端优先与全局对齐规范（基准 `402×740`，兼顾 `360×640` 与 `1280×800`）**：
   - 顶部控件（卡包切换 / 星尘余额等）统一上移至距视窗顶部约 `0.5×` 控件高度；全站按钮与字号使用 `clamp()` 随窗口等比同步缩放；
   - 底部常驻 4 格主导航栏（抽卡 / 图鉴 / 工坊 / 我的），底部留白与顶部对称且选中态边框零遮挡；进入翻卡或 3D 展台自动隐退进入沉浸态；
   - **一级页签（图鉴 / 工坊 / 我的）在移动端为原生实底全屏页（`z-index: 43`），彻底隐藏全局顶栏与抽卡台浮层，且不显示右上角关闭 `×` 图标**；暗房与白昼双模式下所有面板/按钮/状态色保持清晰高对比度；
   - **全局返回栈路由约束**：从「我的」进入概率图鉴 / 云端账号 / 赠礼信笺 / 扩盒令 / 音量设置 / 3D 展台，或从「工坊 · 好运分享」进入赠礼信笺、从「卡包展馆」进入概率图鉴后，关闭或点返回必须精确回到来源页签/弹窗，严禁误跳回抽卡台；
   - 全站所有「关闭 / 返回」按钮统一使用纯 SVG 图标；所有弹窗与信息气泡弹出时使用**轻通透暗化磨砂遮罩**（浮层 `0.26–0.42` + `1.5–2px` 模糊，模态 `0.38–0.56` + `4px` 模糊），既突出前景弹窗又清晰保留背后触发来源。
2. **极简抽卡大厅与双光效穹拱舞台规范**：
   - 抽卡大厅采用「卡包盒 + 卡包库存」**左右并排排版**（防遮挡下方卡包）；右上方竖排纯图标列为「摇包图标 + 道具背包图标」；底部仅保留极简保底文字；
   - 舞台背景采用升级版 WebGL2 典藏穹拱展厅（暗房墨玉香槟金圣殿 / 白昼天光青岚石壁龛展廊 + 展台光环 + 飘浮星尘微粒）；白昼模式下摇包验包 6 阶粒子与翻牌星火自动切换为**高饱和深描边正常混合宝石粒子**，彻底避免在浅色背景下融色看不清；
   - 卡包选择弹窗（`#packModal`）顶部移除统计副标题，仅保留单行无截断标题 `PRISM · 卡包展馆` + `说明` + `×`。
3. **翻卡界面与 3D 展台极简规范**：
   - 单包逐张翻卡界面去除底部操作按钮（翻完 5 张后再次点击卡片直入 3+2 总览），3D 主卡严格水平与垂直居中；单包翻卡阶段高罕出货横幅落至居中卡牌下方净空区，不遮卡面；
   - **语音浮标规范**：彻底移除中/英/日文字幕行与白底卡片，翻卡与展台播放角色语音时仅在**卡牌左上方**浮现「声音图标 + 说话人名称 + 声波」轻浮标（展台内严格避让顶部元数据胶囊）；
   - **3D 赏卡展台规范**：3D 卡牌按顶部标题底边与底部多卡卡册顶边实时居中、上下留白对称且零遮挡；右上角纯图标顺序固定为 **本命爱心 → 语音喇叭 → 调参图标**；点击调参向正下方展开纯图标胶囊（**双向箭弧翻背 / 逆闪 / 棱镜**），去除全部文字说明、光学滑块与底部弹窗（光学参数固定默认 `1.0`，展开时卡片绝不缩小），未解锁工艺图标置灰，点击弹出 160 星尘解锁确认气泡。
4. **图鉴 / 星尘工坊 / 隐藏成就 / 好运分享 / 我的 极简信息架构**：
   - **图鉴（`#binderModal`）**：标题栏严格单行（左标题 + 右进度胶囊），稀有度筛选按钮为纯宝石纹章图标，**卡牌下方仅保留中文名**（消除中英文混排截断）；
   - **星尘工坊（`#paneWorkshop`）**：手机端 **3×2 超精简图标格**（桌面端单行 6 格），卡片内仅保留道具图标（右上角 `×数量` 悬浮角标，`.relic-halo` 严格裁切在图标盒内）+ 底部星尘兑换按钮；点击图标按需弹出说明气泡；所有 Buff/道具库存统一收纳在「我的 → 道具背包」；
   - **隐藏成就池（`#paneMilestones`）**：藏家等级改为默认居中当前等级的左右滑动卡片轮播；隐藏成就进度与占卜整合为同一行（左进度条 + 右纯占卜图标，无说明文字），**取消星尘付费占卜，仅保留每日免费 1 次且每周上限 2 次**（跨周一自动重置）；
   - **好运分享（`#paneShare`）**：紧凑卡片排版，分享按钮与收件箱提交按钮均简化为输入框右侧 `36×36` 纯图标按钮；「赠礼纪念信笺」迁移至此并压缩为单行入口；
   - **我的（`#mobileProfileModal`）**：集成 5 格道具背包（点击弹出说明与快捷使用/兑换），内容未溢出时自动隐藏滚动条；
   - **防冲突弹窗体验**：成就触发采用原神风格精简成就名浮标，每日首签精简高度防手机端遮挡，与语音浮标按优先级排队防重叠。
5. **音频、缓存与核心概率不变量**：
   - 6 首 BGM MP3 保持无封面 80kbps 44.1kHz 立体声压缩体积（总计 10.97 MB）；54 条 Tier III~VI 角色语音（44 真实声优 + 10 占位 TTS）；
   - `prism-media-v2` Cache Storage + Workbox Range 206 + `warmupCardShaders` 预热保持不变；
   - LIVE 动卡锁定高清短视频（`720×1280`, 30fps, H.264 `yuv420p`, `-an -movflags +faststart`）；
   - 稀有度色阶与 `gacha.js` 五槽概率、后悔卡原子回滚约束保持不变。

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
2. **正式云端后端与实体 NFC / PWA 实机联调**：
   - 当前纯前端静态预览已部署至 Google Cloud Run（`https://prism-pack-preview-16223970576.asia-southeast1.run.app`，游客本地存档模式）；正式上线时将 `dist/` 与 PocketBase 部署至轻量云服务器（或升级云端持久化方案）并配置 HTTPS 域名，启用跨设备云存档、iOS 摇手机体感授权与 Service Worker 长期缓存；
   - 引导朋友在 iPhone Safari「分享 → 添加到主屏幕」以 PWA 模式运行，写入 `https://<your-domain>/?nfc=1` 到实体 NFC 芯片完成碰一碰联调。
3. **赠礼个性化定制**：
   - 定制赠礼纪念信笺文案（替换成送给特定朋友的专属祝福语）。

---

## 8. 新对话开场推荐提示词（直接复制使用）

```text
请先阅读项目根目录下的 docs/PROJECT_HANDOFF.md 了解完整架构、当前进度与既定设计规范，检查 git status 后确认本地预览环境（Vite 4180 + PocketBase 8090），然后我们继续在这个项目上进行下一步迭代：[填写你的新需求]
```
