# PRISM · 全息典藏拆包台 项目交接与架构总览

> **文档用途**：供新开对话窗口快速恢复完整项目上下文（技术架构、代码地图、已定型的产品/美术决策、功能开关、测试账号、构建与验收规范、后续待办）。  
> **更新日期**：2026-12-24 | **当前分支**：`feat/prism-v2-upgrade`  
> **线上静态预览（Google Cloud Run）**：`https://prism-pack-preview-16223970576.asia-southeast1.run.app`（项目 `feisty-oasis-34flp`，区域 `asia-southeast1`，最新部署版本 `prism-pack-preview-00012-c2k`）  
> **全解锁内置测试账号**：账号 `admin`，密码 `112233`（兼容云端 PocketBase 与纯静态预览模式）

---

## 1. 产品定位与最终目标

- **产品形态**：面向朋友间娱乐赠送的 **NFC 实体玩具联名全息抽卡 H5 / PWA Web 应用**（非商业化，零微信包体/审核限制，**以现代手机端如 iPhone 17 `402×740` 为核心体验基准**，同时完整适配 `360×640` 短屏与桌面端 `1280×800` 及以上全分辨率）。
- **核心使用链路**：朋友用手机 NFC 碰一碰实体玩具（携带 `?nfc=1` 或 `?src=nfc` 参数跳转）或直接访问网址 → 首次进入按当前默认 IP 短暂加载并持久化缓存素材（后续打开直接秒进免加载，切换新 IP 时按需加载对应 IP 素材）→ 自主注册/登录极简账号（支持任意中文/英文昵称，无需短信/邮箱验证）→ 每日领取无上限累积免费补给、签语日历与首次 NFC 碰一碰随机好礼 → 单包撕开、第 3 天解锁卡包盒与店老板动态互动（含随机赏赐/情报/打烊惩戒）、渐进解锁摇包听声与「听声鉴卡」独立玩法 → 沉浸式居中逐张大卡叠翻（含三 IP 定制压边与开包动效、连续丝滑多阶跃迁爆光演出、6 阶全息/视频 LIVE 卡、IP 专属纯音乐与 III~VI 阶 54 条角色台词语音）→ 原生底部 4 格导航切换典藏册、星尘工坊（含 20 字内防屏蔽好运口令分享与手动领奖成就池）与「我的」中心 → 3D 赏卡展台鉴赏与跨设备云端自动合并存档。
- **技术路线**：前端 **PixiJS v8 (`^8.9.2`) WebGL2 自定义 3D 透视着色器 + Vite 6 + VitePWA Workbox (`dist/sw.js`) & 开发期 `public/sw.js`**；后端 **PocketBase (`^0.29.0`)** 单文件云存档与账号/好运分享数据库服务（断网/纯静态预览自动静默降级为本地 `localStorage` 模式，内置 `admin/112233` 全解锁演示档案）；云端静态预览由零依赖 Node HTTP 静态服务 `server/static-server.mjs`（支持 MP4/MP3 HTTP 206 Range）托管于 Google Cloud Run。

---

## 2. 本地开发、云端预览与常用命令

- **操作系统 / Shell**：Windows（PowerShell 5.1；命令串联使用 `;`）及 Linux 远程容器环境
- **本地项目根目录**：`d:\AI-coding\draw-pack-flo\project`（远程容器：`/home/antigravity/ski-lodge/draw-pack-flo`）
- **常用命令**：
  - 安装依赖（若部署前执行过 `npm prune --omit=dev`，再次构建前需先安装）：`npm ci`
  - 前端开发服（`http://127.0.0.1:4180/`）：`npm run dev`
  - 本地 PocketBase（`http://127.0.0.1:8090/`，Vite 已代理 `/api` 与 `/_`）：
    `.\server\bin\pocketbase.exe serve --http 127.0.0.1:8090 --dir server\pb_data --migrationsDir server\pb_migrations --publicDir dist`
  - 生产构建：`npm run build`（输出 `dist/`）
  - 生产静态服务（Cloud Run 启动入口）：`npm start`（`node server/static-server.mjs`，监听 `PORT` 默认 `8080`，提供 `/healthz` 健康检查与静态资源 Range 206 分段响应）
- **云端手机实时预览部署（Google Cloud Run Starter Tier）**：
  - 配置文件：`.firebaserc`（项目 `feisty-oasis-34flp`）、`Procfile`、`.gcloudignore`、`server/static-server.mjs`；
  - 部署流程：`npm ci && npm run build` → `npm prune --omit=dev` → `gcloud alpha run deploy prism-pack-preview --source . --project="feisty-oasis-34flp" --billing-project="feisty-oasis-34flp" --region=asia-southeast1 --allow-unauthenticated --no-build --base-image=nodejs22 --command="npm" --args="run,start" --run-upload --max=1 --no-cpu-boost --labels=managed-by=antigravity --quiet`。
- **全局验收工作流约束**：
  - 每次前端改动并 `npm run build` 通过后，以 **iPhone 17 `402×740`（暗房 + 白昼）为主 + `360×640` 短屏与 `1280×800` 桌面端回归**逐项验收并核查截图；验收前使用新本地端口避免旧端口 `sw.js` 缓存干扰。

---

## 3. 代码库与目录职责地图

| 路径 | 核心职责 |
| :--- | :--- |
| `vite.config.js` & `public/sw.js` | **生产 Workbox PWA + 开发环境统一本地持久化缓存（`prism-media-v2`）**：生产构建由 `vite-plugin-pwa` 自动生成 `dist/sw.js` 与 `dist/manifest.webmanifest`，拦截全部 `/assets/**` 图片/视频/MP3 音频执行 Cache-First + `rangeRequests: true`（HTTP 206 分段响应）最长 365 天留存 |
| `server/static-server.mjs`, `Procfile`, `.gcloudignore`, `.firebaserc` | **Google Cloud Run 轻量静态预览托管**：零依赖 Node 22 HTTP 服务，支持 MP4/MP3 HTTP 206 Range 响应、`index.html`/`sw.js` 禁用缓存、`/api/*` 优雅离线降级及 `/healthz` 探活 |
| `server/pb_migrations/` | **PocketBase 数据库迁移脚本**：包含用户云存档表、`1797268000_lucky_shares.js`（好友好运口令与引荐八卦数据库集合 `lucky_shares`）、`1797268100_seed_admin_tester.js`（自动初始化全解锁测试账号 `admin` / `112233`） |
| `src/assets-preloader.js` | **按当前 IP 分包预加载管理器**：首次访问仅 6 路并发拉取当前默认 IP 全部素材落盘缓存；后续启动或切回已缓存 IP 秒进跳过进度条；切至未缓存新 IP 时二次按需短暂加载 |
| `index.html` | 页面 DOM 结构：顶部卡包切换与星尘余额栏、抽卡大厅卡包盒与库存左右并排条（`#stageSubBar`）、右上方竖排纯图标工具列（`#shakeBtn` + `#stageItemsBtn` + 听声鉴卡入口 `#soundChallengeBtn`）、店老板无关闭按钮通知气泡（`#shopkeeperBubble`，标题 `店老板`）、单行富文本保底与剩余卡包提示、声纹试音室全屏场景（`#soundChallengeView`）、4 格移动端底部主导航（`#mobileBottomNav`）、全屏一级页签（图鉴 `#binderModal` / 工坊 `#achModal` / 我的 `#mobileProfileModal`）、3D 展台（`#galleryView`）、精简卡包展馆（`#packModal`）与全局按需说明气泡（`#infoPopoverLayer`） |
| `src/main.js` | 应用主入口：PixiJS v8 初始化、着色器预热、物理撕包与移动端居中逐张叠翻（总览去除「再来一包」按钮，底部改为不换行富文本保底+剩余包数，点击下方任意空白区域返回抽卡台）、共用 `#pullBanner` 通知短副标映射与渐隐队列、统一返回栈（`modalReturnStack` + `galleryReturnContext`）、店老板气泡自适应时长展示与向上渐隐、听声鉴卡流程与聚光引导联动、图鉴纯中文卡名、工坊 4 选项卡与手动领奖成就池、以及 `isGradingAlchemyEnabled()` 功能开关门控 |
| `src/styles.css` | 暗房/白昼双光效 UI 样式（含 Sections 12–20）：移动端优先响应式布局、全站轻通透暗化磨砂弹窗遮罩、白昼图鉴非选中筛选按钮高对比轮廓、声纹试音室居中极简排版、Section 19 评分/磨损/炼金完整样式、以及 Section 20 紧凑 `#pullBanner`（卡包盒展开时自动下移防遮挡）、店老板无关闭气泡与 `html.grading-alchemy-hidden` 4 选项卡/经典图鉴恢复规则 |
| `src/game/shopkeeper.js` & `src/config/shopkeeper-lines.js` | **店老板动态好感与事件系统**：保留第 3 天卡包盒解锁门槛（初解锁赠 +1 包彩蛋）；综合登录时段、节日、缺勤回归、历史/上一包欧非记录、好友好运引荐数据库八卦生成动态对话；内置随机心情赏赐 Buff、偷偷透露高罕包、连摇过多触发打烊惩戒（星尘复业解锁新台词）；提供紧凑好感短标 `getAffinityBadge`（`Lv.1 初识`~`Lv.4 挚友`）与 2~4 字场景徽标，无语音仅文字 |
| `src/game/sound-challenge.js` & `src/assets/sound-challenge/art-inline.js` | **「听声鉴卡 · 声纹试音室」独立玩法**：每日 3 次免费机会，无粒子光效纯凭声纹辨认暗盒内 5 张卡中的最高稀有度赢星尘；`createSoundChallengeRound` 生成 `shakeSchedule`（3 摇 × 每摇 2 张互异卡），数学上 **100% 保证三次摇包覆盖全部 5 张卡至少发声一次**；内嵌定制声纹音叉试音包与标本卡插画 |
| `src/ui/feature-guide.js` | **新功能解锁聚光引导系统**：摇包听声、听声鉴卡、摇包粒子光效、卡包盒等功能首次解锁时弹出高亮定位引导，帮助玩家记住入口 |
| `src/game/lucky-share.js` & `src/game/cloud-sync.js` | **≤20 字符防屏蔽好运口令分享 & 云端同步**：口令压缩为 `PR#...` / `PR$...` 短字母数字串（无 URL、无「防屏蔽」冗文），收件箱粘贴激活并写入/读取 PocketBase `lucky_shares` 数据库以驱动店老板熟人八卦彩蛋；内置 `admin / 112233` 离线/云端统一测试账号登录与自动合并存档 |
| `src/game/card-grading.js` | **卡片磨损度百分比、双轨珍稀评分与炼金合成引擎（代码完整保留，当前由功能开关暂隐）**：含 `0.00%~100.00%` 磨损、`SSS~C / SP 千年遗物` 评级、超越百分比稀缺分、实体多副本数据、一键智能分解（孤本保护）、5 合 1 低磨升阶、2 合 1 同名降磨精修与缺卡定向锻造 |
| `src/game/reveal-choreography.js` | **翻卡蓄力与多阶跃迁演出编排器**：按压下沉 `0.15s` → 松手回弹 → 低阶直翻 / 高阶连续多阶时间线与停拍爆开节奏 |
| `src/input/motion-shake.js` | **手机物理摇一摇体感验包控制器**：`DeviceMotionEvent` 加速度峰值检测与 iOS 13+ HTTPS 授权，联动「我的」中心开关与摇包功能 |
| `src/audio/bgm-engine.js`, `voice-engine.js`, `shake-sfx.js`, `src/sound.js` | 双轨交叉淡入淡出 BGM、54 张 III~VI 阶角色语音（左上方纯说话人浮标）、11 条真实 Foley 摇包音效（支持听声鉴卡 `exactSequence` 精准逐卡错拍发声）、Web Audio 合成音效（含三 IP 专属撕包音效与仿 iOS 清脆双音店老板通知音 `shopkeeperNotify`） |
| `src/textures.js`, `src/render/light-jet.js`, `vfx.js`, `stage-pack.js`, `shaders.js`, `card-renderer.js`, `gallery-stage.js`, `src/ui/multi-stage.js` | 离屏贴图烘焙与 PixiJS v8 WebGL2 渲染管线：**三 IP 专属上下压边（铂金星芒蕾丝 / 黑钛滚花铆钉 / 暖金青海波水引）**、**三 IP 专属开包动效舞台与飘落粒子（极光魔法阵与苍月草 / 领域黑闪闪电与封印符纸 / 水火呼吸月牙斩与余烬藤花）**、暗房/白昼穹拱展厅、白昼高饱和深描边宝石粒子、3D 卡面着色器（含受开关控制的磨损通道）与零遮挡 3D 赏卡展台 |
| `src/config/game-config.js`, `src/game/profile.js`, `src/game/engine.js` | **全局数值与功能开关中心**：`GAME_CONFIG.features.gradingAndAlchemy = false` 总开关（控制隐藏评分/磨损/炼金全部 UI、Shader 与 6 项专属成就/占卜线索，并自动切换重复卡即时凝结星尘 + `110` 星尘自选契约定价）；成就总数 86 项（开关关闭时活跃 80 项，均改为手动领取奖励）；免费占卜每日 1 次 / 每周上限 2 次 |
| `src/cards-config.js`, `src/packs-registry.js`, `src/gacha.js` | 6 阶稀有度常量、三大正式卡包注册表（93 张卡，含各 IP `bagStyle` 压边与开包风格配置）及严格对齐概率图鉴的五槽抽卡引擎 |
| `public/assets/audio/` | `bgm/`（6 首 80kbps 立体声 MP3，10.97 MB）、`sfx/`（11 条 CC0 音效 MP3，0.09 MB）、`voices/`（54 条 III~VI 阶角色语音 MP3，2.29 MB） |

---

## 4. 当前已收录三大正式卡包（总计 93 张，0 占位包）

| IP / Pack ID | 名称 | 卡数 | 稀有度分布 | LIVE 动态卡 | 卡包压边 & 开包专属特效 (`bagStyle`) | 专属无人物卡背 |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| `frieren` / `frieren-s01` | 葬送的芙莉莲 · S01 旅途典藏包 | **40** | C10 / R8 / H8 / U5 / S7 / L2 | `032` & `033`（GIF 占位动卡） | `atelier`：铂金星芒蕾丝压边 · 星月极光与六芒魔法阵 · 苍月草与金星粒子 | 鎏金翠玉魔法星盘 |
| `jjk` / `jjk-s01` | 咒术回战 · J01 领域展开典藏包 | **19** | C4 / R4 / H4 / U3 / S3 / L1 | `019_jjk-live-yuji-divergent.mp4` | `cursed`：黑钛交叉滚花铆钉压边 · 暗紫领域裂隙与黑闪闪电 · 红字封印符纸与紫晶碎 | 深渊六眼无下限咒印结界 |
| `kny` / `kny-s01` | 鬼灭之刃 · K01 呼吸剑影典藏包 | **34** | C6 / R7 / H8 / U7 / S5 / L1 | `034_kny-live-inosuke-tempest.mp4` | `haori`：暖金青海波与水引压边 · 水火双呼吸浪焰与月牙日轮斩 · 余烬水花与藤花瓣 | 绯金日轮麻叶和风织纹 |

---

## 5. 功能开关与暂隐模块说明

- **`GAME_CONFIG.features.gradingAndAlchemy`**（位于 `src/config/game-config.js`，当前默认 **`false`**）：
  - 评分（SSS~C / 双轨珍稀分）、磨损度百分比（0.00%~100.00% + Shader 边缘做旧）、实体多副本抽屉与工坊「炼金」（智能分解 / 5 合 1 升阶 / 2 合 1 精修 / 缺卡锻造）全套底层与前端代码均完整保留在仓库中。
  - 开关为 `false` 时：自动给 `<html>` 挂 `.grading-alchemy-hidden`，彻底隐藏「炼金」选项卡（恢复 4 选项卡单行）、图鉴排序/品相/可锻标签、3D 展台鉴定条与副本抽屉、「我的」/账号/成就页的珍稀分与 SSS 统计、磨损 Shader 以及 6 项评分炼金成就和占卜线索；同时自动恢复**经典重复卡即时凝结星尘**与 `110` 星尘「自选典藏契约」定价，确保经济闭环畅通。
  - 后续简化重构该系统后，仅需改为 `true` 即可重新启用调试。

---

## 6. 已定型的用户核心审美与技术约束（后续迭代务必遵守！）

1. **移动端优先与全局对齐规范（基准 `402×740`，兼顾 `360×640` 与 `1280×800`）**：
   - 顶部控件统一半高上边距；底部常驻 4 格对称导航栏（抽卡 / 图鉴 / 工坊 / 我的）；一级页签为原生实底全屏页，不显示右上角 `×`；
   - **全局返回栈路由约束**：从「我的」「工坊」「卡包展馆」进入任意子弹窗或 3D 展台后，关闭/返回必须精确回到来源页签；
   - **轻通透暗化磨砂遮罩**：所有弹窗/气泡弹出时让背景适度暗化并保留触发来源可见性；
   - **共用顶部通知横幅（`#pullBanner`）**：保持紧凑圆角卡片尺寸与极简短中文副标（如 `切换卡包`），卡包盒展开时自动下移避免遮挡，并支持向上淡出退场。
2. **抽卡大厅、三 IP 包装、店老板与听声鉴卡规范**：
   - 大厅顶部采用「卡包盒 + 库存」左右并排；右侧竖排工具列为「摇包 / 道具背包 / 听声鉴卡」；首页保底说明单行不换行（富文本高亮数字 + 稀有度徽章），本命守护不常驻霸占首页；
   - **摇包与功能解锁节奏**：卡包盒保持第 3 天解锁门槛；摇包功能经老板提示解锁（先解锁听声，粒子光效由成就解锁），同步开放听声鉴卡，每次解锁配聚光引导动画；
   - **店老板对话气泡**：标题精简为 `店老板`，无右上角关闭按钮，无老板语音仅文字 + 仿 iOS 清脆双音通知提示音，右侧仅展示短好感等级（`Lv.1 初识`~`Lv.4 挚友`）或 2~4 字场景标签，按字数自适应显示后平滑向上渐隐；
   - **听声鉴卡**：标题居中于试音包上方，隐藏练耳入口，无试音包下方提示文案，底部 6 阶选项仅保留图标 + 英文等级名（无中文副标），严格执行 3 摇全覆盖 5 卡排期。
3. **翻卡总览、图鉴、工坊与 3D 展台规范**：
   - 单包叠翻居中无底栏；3+2 抽卡结果总览加大上下排间距防止阴影闪烁，底部去除「再来一包」改为保底进度+剩余包数，点击下方任意空白区域返回抽卡台；
   - **图鉴**：白昼模式非选中筛选按钮需清晰可见轮廓与图标；卡牌下方仅显示纯中文名；
   - **工坊**：4 选项卡为 `图标 + 2 字短名`（兑换 / 成就 / 分享 / 手札）；成就奖励全部手动领取（支持一键领取）；好运分享口令严格 **≤20 字符**且不出现「加密口令 · 防屏蔽」冗文；免费占卜仅保留每日 1 次 / 每周上限 2 次；
   - **3D 赏卡展台**：实时上下对称居中，右上固定「本命爱心 → 语音喇叭 → 调参图标」，调参向下展开纯图标胶囊（翻背 / 逆闪 / 棱镜），卡片永不缩小。
4. **音频、缓存与核心概率不变量**：
   - 6 首 BGM（10.97 MB）、54 条 III~VI 阶角色语音（44 真实声优 + 10 占位 TTS）、`prism-media-v2` 缓存与 `gacha.js` 五槽概率、后悔卡原子回滚约束保持不变。

---

## 7. 外部原始素材与参考资产目录

- **原始图片/视频素材库**：`D:\AI-coding\draw-pack-flo\pic-download\asset\`
  - 已导入：`sousou no frieren\`（38 独特原画）、`Jujutsu Kaisen\`（18 图 + 1 MP4）、`kimetsu no yaiba\`（33 图 + 1 MP4）
  - 尚未使用（可用于后续新增卡包）：`chainsaw man\`、`Gintama\`、`fav\`
- **角色语音原始整理目录**：
  - `D:\AI-coding\draw-pack-flo\pic-download\voice\jjk_kimetsu_30chars_complete_bundle`
  - `D:\AI-coding\draw-pack-flo\pic-download\voice\frieren`

---

## 8. 后续迭代待办（按优先级）

1. **评分、磨损与合成系统二期精简重设计**：
   - 当前版本完整代码已沉淀在 `src/game/card-grading.js` 并由 `GAME_CONFIG.features.gradingAndAlchemy = false` 开关隔离，待后续确定更轻量直觉的交互方案后再精简重开。
2. **素材品质持续升级**：
   - 替换剩余 10 条占位日语 TTS 为真实动漫声优原声切片；替换芙莉莲 S01 2 张占位 GIF LIVE 卡为高清 MP4 视频卡；按需扩充电锯人 / 银魂等新 IP 卡包。
3. **正式云端后端与实体 NFC / PWA 实机联调**：
   - 当前 Cloud Run 托管纯前端静态预览（游客本地存档 + 内置 `admin / 112233` 全解锁演示账号）；正式上线时将 `dist/` 与 PocketBase（含 `server/pb_migrations/`）部署至带 HTTPS 域名的服务器，启用跨设备真实云存档与好友好运数据库八卦联动，写入 `https://<your-domain>/?src=nfc` 至 NFC 贴纸完成实机碰一碰联调。

---

## 9. 新对话开场推荐提示词（直接复制使用）

```text
请先阅读项目根目录下的 docs/PROJECT_HANDOFF.md 了解完整架构、功能开关、当前进度与既定设计规范，检查 git status 后确认本地预览环境，然后我们继续在这个项目上进行下一步迭代：[填写你的新需求]
```
