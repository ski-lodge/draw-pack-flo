# PRISM · 全息典藏拆包台 项目交接与开发规范总览

> **文档用途**：供新开对话窗口快速恢复完整项目上下文（技术架构、代码地图、已定型的产品/文案/整体 UI 视觉与交互规范、功能开关、测试账号、构建与发布流程、后续待办）。  
> **更新日期**：2026-12-25 | **当前分支**：`feat/prism-v2-upgrade`  
> **线上静态预览（Google Cloud Run）**：`https://prism-pack-preview-16223970576.asia-southeast1.run.app`（项目 `feisty-oasis-34flp`，区域 `asia-southeast1`）  
> **全解锁内置测试账号**：账号 `admin`，密码 `112233`（兼容云端 PocketBase 与纯静态预览模式，内置 `Lv.4 知交` 店老板好感度及完整卡盒/图鉴测试态）

---

## 1. 产品定位与核心闭环

- **产品形态**：面向朋友间娱乐赠送的 **NFC 实体玩具联名全息抽卡 H5 / PWA Web 应用**（非商业化，零微信包体/审核限制，**以现代手机端 `402×740` 为核心体验基准**，同时完整适配 `360×640` 短屏与桌面端 `1280×800` 及以上全分辨率）。
- **核心使用链路**：朋友用手机 NFC 碰一碰实体玩具（携带 `?nfc=1` 或 `?src=nfc` 参数跳转）或直接访问网址 → 首次进入按当前 IP 全量预加载并持久化缓存至 `prism-media-v2`（仅展示百分比进度条与首进提示，完成后再次打开秒进，弱网抽卡零卡顿）→ 自主注册/登录极简账号（支持中英文昵称，无需短信/邮箱验证）→ 每日领取免费补给、签语日历与 NFC 碰一碰随机好礼 → 单包撕开后延迟至**翻开卡牌瞬间**入库并弹出对应提醒（杜绝翻前剧透）→ 连续丝滑无嗡鸣多阶光效跃迁演出、6 阶全息/视频 LIVE 卡、IP 专属纯音乐与 54 条角色语音 → 第 3 天解锁卡包盒与摇包听声/「听声鉴卡」独立玩法，并可随时通过「我的」或卡包盒顶部徽章进入**店老板 6 阶长线好感度系统**（每日 24 点上限，打听分阶情报与领取每日照拂）→ 底部 4 格导航切换典藏册、星尘工坊（含 20 字内好运口令分享与手动领奖成就池）与「我的」中心 → 3D 赏卡展台鉴赏与跨设备云端自动合并存档。
- **技术路线**：前端 **PixiJS v8 (`^8.9.2`) WebGL2 自定义 3D 透视着色器 + Vite 6 + VitePWA Workbox (`dist/sw.js`) & 开发期 `public/sw.js`**；后端 **PocketBase (`^0.29.0`)** 单文件云存档与账号/好运分享数据库服务（断网/纯静态预览自动静默降级为本地 `localStorage` 模式）；云端静态预览由零依赖 Node 22 HTTP 服务 `server/static-server.mjs`（支持 MP4/MP3 HTTP 206 Range 与直接导航/跨站盗链 `403` 防护）托管于 Google Cloud Run。

---

## 2. 本地开发、云端预览与常用命令

- **本地项目根目录**：`d:\AI-coding\draw-pack-flo\project`（远程容器：`/home/antigravity/ski-lodge/draw-pack-flo`）
- **常用命令**：
  - 安装依赖（部署前执行过 `npm prune --omit=dev` 后，再次构建前必须先执行）：`npm ci`
  - 前端开发服（`http://127.0.0.1:4180/`）：`npm run dev`
  - 本地 PocketBase（`http://127.0.0.1:8090/`，Vite 已代理 `/api` 与 `/_`）：
    `.\server\bin\pocketbase.exe serve --http 127.0.0.1:8090 --dir server\pb_data --migrationsDir server\pb_migrations --publicDir dist`
  - 生产构建：`npm run build`（输出 `dist/`）
  - 生产静态服务（Cloud Run 启动入口）：`npm start`（`node server/static-server.mjs`，监听 `PORT` 默认 `8080`，提供 `/healthz` 探活、Range 206 分段响应与直接访问媒体 403 防护）
- **云端预览部署（Google Cloud Run Starter Tier）**：
  - 配置文件：`.firebaserc`（项目 `feisty-oasis-34flp`）、`Procfile`、`.gcloudignore`、`server/static-server.mjs`；
  - 标准流程：`npm ci && npm run build && npm prune --omit=dev` →
    `CLOUDSDK_CORE_INTERACTIVE_UX_STYLE=OFF gcloud alpha run deploy prism-pack-preview --source . --project="feisty-oasis-34flp" --billing-project="feisty-oasis-34flp" --region=asia-southeast1 --allow-unauthenticated --no-build --base-image=nodejs22 --run-upload --max=1 --no-cpu-boost --labels=managed-by=antigravity --quiet`。
- **全局验收工作流约束**：
  - 每次前端改动并 `npm run build` 通过后，必须以 **`402×740`（暗房 + 白昼双主题）为主**在真实浏览器下逐项验证交互与截图，优先使用新本地端口避免旧端口 `sw.js` 缓存干扰。

---

## 3. 代码库与目录职责地图

| 路径 | 核心职责 |
| :--- | :--- |
| `vite.config.js` & `public/sw.js` | **统一持久化媒体缓存（`prism-media-v2`）**：生产 Workbox 与开发 SW 均对 `/assets/**` 执行 Cache-First + HTTP 206 Range 支持，保障 IP 全量预加载后离线/弱网零卡顿 |
| `server/static-server.mjs`, `Procfile`, `.gcloudignore`, `.firebaserc` | **Google Cloud Run 轻量静态预览托管**：零依赖 Node 22 HTTP 服务，支持 Range 206、`index.html`/`sw.js` 禁缓存、`/healthz` 探活，以及对 `assets/cards/`、`assets/thumbs/`、`assets/audio/voices/` 拦截地址栏直接打开（`navigate/document`）与跨站盗链（`cross-site`）返回 `403` |
| `server/pb_migrations/` | **PocketBase 数据库迁移脚本**：用户云存档表、`1797268000_lucky_shares.js`（好友好运口令集合 `lucky_shares`）、`1797268100_seed_admin_tester.js`（初始化全解锁测试账号 `admin` / `112233`） |
| `src/assets-preloader.js` | **按当前 IP 全量预加载管理器**：首次进入或切换至未缓存 IP 时并发落盘当前 IP 全部图片/动卡/语音/BGM 至 `prism-media-v2`，后续启动秒进跳过进度层，避免抽卡中途弱网卡顿 |
| `src/ui/notification-center.js` | **手机推送式统一顶部通知中心**：统一承接系统提示、高罕出货、心愿达成、今日首签与店老板对话；顶部紧贴 `6px`（浏览器内 `<= 8px`），最多露 3 层叠层排队、仅最前主卡倒计时并逐条递补，支持**上滑**与**左滑**双手势跟手关闭；成就通知 `#achToast` 独立管理，无通知时顶部原位弹出，有通知时实时贴靠叠层下方 `10px` |
| `index.html` | 页面 DOM 结构：顶部卡包切换与星尘余额栏、卡包盒与库存并排条（含 `Lv.X` 店老板快捷入口）、右侧竖排纯图标工具列、手机推送统一通知层（`#mobileNotifyRoot`）、4 格移动端底部主导航（`#mobileBottomNav`）、全屏一级页签（图鉴 `#binderModal` / 工坊 `#achModal` / 我的 `#mobileProfileModal`）、纯中文概率图鉴（`#codexModal`）、店老板好感度弹窗（`#shopkeeperModal`）、3D 展台（`#galleryView`）、精简加载层（`#packPreloadOverlay`）与按需说明气泡（`#infoPopoverLayer`） |
| `src/main.js` | 应用主入口：PixiJS v8 初始化、着色器预热、物理撕包与翻卡即时结算（单抽/连抽均按真实 `RARITY_META` 阶位提取最高卡供店老板祝贺，未翻卡退出自动静默补录）、统一返回栈（`modalReturnStack` + `galleryReturnContext`）、听声鉴卡与聚光引导、纯中文概率图鉴渲染、店老板好感度弹窗、3×2 道具背包、消耗型「心愿定轨符」与高稀有度道具统一二次确认弹窗、ADMIN「清空当前包/全部收集」测试工具及 `isGradingAlchemyEnabled()` 门控 |
| `src/styles.css` | **暗房/白昼双光效完整样式体系（Sections 1–22）**：含移动端优先布局、双主题磨砂与实底面板、Section 21 手机推送顶部通知栈（含左滑/上滑退场）、Section 22 精简「我的」2×2 入口网格与 3×2 道具背包、概率图鉴结构化规则列表及店老板好感度暗房/白昼双主题完整样式 |
| `src/game/shopkeeper.js` & `src/config/shopkeeper-lines.js` | **店老板 6 阶长线好感度与动态事件引擎**：`Lv.1 初识`~`Lv.6 镇店贵宾`（`0 / 120 / 360 / 780 / 1450 / 2400`，满级约 100~150 天），严格执行**每日 24 点好感上限**；融合到店问候（`+4`）、抽卡打卡与累计抽卡天数里程碑（`+6` + `7/15/30/60/100 天`嘉奖）、柜台闲聊（`+3 × 2`）、好运分享/好友口碑（`+5 / +3`）、打听情报（`+2`）与赔礼复工（`+4`）；按等级阶梯升级每日情报精度（账本提醒 → 掂包手感 → 精选槽位+秘闻 → 单槽/双槽稀有度透视 → 全盒密报）与每日照拂奖励（Lv.3+ 概率加赠心愿定轨符） |
| `src/audio/bgm-engine.js`, `voice-engine.js`, `shake-sfx.js`, `src/sound.js` | **全平台精准控音音频架构**：BGM 与角色语音统一采用 Web Audio `AudioBufferSourceNode` + `GainNode`（解决移动端 WebView `<audio>` 绕过增益问题），SFX `master` 位于 `compressor` 之后，全通道统一应用人耳感知曲线 `Math.pow(v, 1.85)`；首次进入即预解码并在允许自动播放或首次有效手势时立即起播；翻卡跃迁去除所有低频嗡鸣与持续底噪，仅留清透 C Maj9 上行晶莹琶音 |
| `src/game/engine.js` & `src/game/profile.js` | **延迟翻卡入库引擎、消耗型定轨与无损云存档合并**：`settlePackBurst` 撕包阶段仅扣券与记录历史、`unlockCardInProfile` 在翻卡瞬间入库/凝结星尘、`finalizePackSettlement` 全翻或退出时原子落账保底与战绩；`activateWishCard` / `clearWishCard` 实现消耗 1 张「心愿定轨符」定轨（抽中后自动完成消耗）；`clearPackCollectionProgress` 供 ADMIN 清空单包/全馆收集度便于测试；`profile.js` 完整支持 6 类道具（含 `wish`）与 `shopkeeper` 好感日限额的多端合并 |
| `src/game/lucky-share.js` & `src/game/cloud-sync.js` | **≤20 字符好运口令分享 & 云端同步**：`PR#...` / `PR$...` 短口令支持全部 6 类 Buff（含 `wish` 心愿定轨符），分享与收礼同步驱动店老板好友口碑与分享好感度；内置 `admin / 112233` 离线/云端统一登录（预置 5 张心愿定轨符与完整测试工具） |
| `src/game/sound-challenge.js` & `src/ui/feature-guide.js` | 「听声鉴卡」每日 3 次 100% 全覆盖 5 卡盲测玩法与新功能解锁聚光引导 |
| `src/game/card-grading.js` | 卡片磨损度、双轨珍稀评分与炼金合成引擎（代码完整保留，当前由 `gradingAndAlchemy = false` 暂隐） |
| `src/game/reveal-choreography.js`, `src/render/*`, `src/ui/multi-stage.js` | 翻卡蓄力与连续多阶平滑光效跃迁编排（平滑释放尾韵、无突兀断帧）、三 IP 定制压边与开包舞台特效、暗房/白昼穹拱展厅、3D 卡面着色器与零遮挡 3D 展台 |
| `src/config/game-config.js`, `src/cards-config.js`, `src/packs-registry.js`, `src/gacha.js` | 全局开关与数值、规范中文卡名提取器 `getCardCnName(def)`（全部 93 张卡均具备纯中文 `cnName`）、面向玩家的 `RARITY_CODEX` / `CRAFT_CODEX`（纯规则/概率/星尘转化）、三大正式卡包（93 张卡）及五槽概率引擎（每个 `entry` 均附带真实 `rank`） |
| `public/assets/audio/` | `bgm/`（6 首立体声 MP3，10.97 MB）、`sfx/`（11 条 Foley 音效 MP3）、`voices/`（54 条 III~VI 阶角色语音 MP3） |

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
  - 评分（SSS~C / 双轨珍稀分）、磨损度百分比（0.00%~100.00% + Shader 边缘做旧）、实体多副本抽屉与工坊「炼金」（智能分解 / 5 合 1 升阶 / 2 合 1 精修 / 缺卡锻造）完整代码均保留在仓库中。
  - 关闭时自动挂 `html.grading-alchemy-hidden`，隐藏全部评分/磨损/炼金 UI、Shader 与 6 项专属成就/占卜线索，并自动切换为**经典重复卡即时凝结星尘**（异画闪膜重复卡额外 ×1.5）与 `110` 星尘「自选典藏契约」循环。

---

## 6. 文案精简与面向玩家表达规范（后续开发必须遵守）

1. **纯中文简洁标题与规范中文卡名，杜绝英文泄漏与截断**：
   - 弹窗及子页面主标题统一使用简洁纯中文（如 `概率图鉴`、`店老板好感度`），**禁止**添加导致移动端出现 `...` 省略号的英文前缀/双语拼接（如 `RARITY & CRAFT CODEX · ...`）。
   - 弹窗顶部无必要不放第一行长装饰副标题（如已删除的“六阶光学稀有度纹章…”），直接突出主标题与核心内容。
   - **所有顶部通知、确认弹窗、店老板对话、本命守护寄语与好友分享中的卡牌名称必须统一调用 `getCardCnName(def)` 输出纯中文卡名**，严禁直接拼接 `def.name` 导致玩家看到英文卡名；顶部通知栏小标题也必须经 `BANNER_KICKER_MAP` 归一化为纯中文。
2. **彻底清除非面向玩家的开发/渲染技术术语**：
   - 概率图鉴、卡面说明、道具/系统气泡等所有面向玩家的文案，**禁止出现**“原生帧级动态画面”“112° 衍射光栅”“Color Flop 随角异色”“激光蚀刻金属拉丝”“碎冰钻石多面体切面”等图形学/工程术语。
   - 所有玩法说明一律围绕玩家真正关心的核心信息组织：**出现规则、获取概率、保底机制、星尘转化数值与奖励作用**（例如异画闪膜卡片图标右侧不加工艺标签，正文结构化展示「出现规则」「出现概率」「星尘转化」）。
3. **纯入口按钮只做入口，不堆砌副标题说明**：
   - 承担导航或功能跳转职责的按钮（如「我的」页面中的 `3D 展台`、`概率图鉴`、`好运分享`）仅保留 `图标 + 精炼功能名`，**禁止**在按钮下方附加 `<small>` 解释文字；仅在需要呈现实时状态时允许放置极简徽章（如 `店老板` 右侧的 `Lv.X` 或未读红/绿点）。
   - 辅助说明统一收纳在按需点击的轻量说明图标（`info-tip-btn`）中，保持主界面零视觉噪音。
4. **加载与系统提示克制、不暴露内部工程细节**：
   - 首次进入与切换未缓存 IP 时的进度遮罩仅展示标题（`正在进入「IP · 编号」`）、百分比数字与进度条，底部仅提示**“仅首次进入需要加载，完成后再次打开即可秒进”**；严禁输出具体文件/素材数量（如 `12 / 116 项素材`）或“预热着色器/缓存素材”等工程口吻。
   - 好运口令严格 **≤20 字符**且不附加“加密口令 · 防屏蔽”等冗余说明；图鉴卡名仅显示纯中文名。

---

## 7. 游戏整体 UI 视觉与交互设计规范（后续统一开发基准）

### 7.1 视觉基调：暗房聚光（Darkroom）与白昼展厅（Daylight）双光效体系
- **核心气质**：轻奢典藏馆质感——通透毛玻璃、精致 1px 描边与内高光、克制的暖金（`#f3cf78` / `#ffe07d`）与翡翠（`#6ee7b7` / `#0e6f41`）点缀、清晰的层级对比与留白节奏，拒绝花哨高饱和拼贴与厚重阴影。
- **双主题强制同步约束**：新增任何弹窗、卡片、徽章、按钮或浮层，**必须同时编写暗房与白昼（`html[data-studio-light="day"]`）两套完整配色**，并在 `402×740` 下截图验收：
  - **暗房（默认）**：底面 `#0e1812`~`#16201a`，卡片 `rgba(255,255,255,0.03~0.04)` + `1px solid rgba(255,255,255,0.08~0.14)`，标题暖白/鎏金，正文 `rgba(242,248,246,0.92)`，次要信息 `rgba(214,226,220,0.68)`。
  - **白昼**：弹窗与页签底面统一 `linear-gradient(180deg, #f3f7f4 0%, #e9f0ec 100%)`，卡片 `#ffffff` + `rgba(18,44,32,0.13~0.22)` 轮廓，标题/关闭按钮深墨绿 `#102219`，强调金 `#8c5500`、强调翠 `#0e6f41`；**严禁出现白昼模式下弹窗外框仍为暗底或浅底配浅字的情况**。
- **字体层级**：装饰标题 `var(--font-art)`、UI 正文 `var(--font-ui)`、数值/百分比/等级 `var(--font-mono)`，优先紧凑字号（正文 `11.5px~13px`，标题 `14px~17px`），确保 `402×740` 单屏信息密度舒适且零横向溢出。

### 7.2 移动端布局秩序与路由规范（基准 `402×740`）
- **导航与弹窗层级**：
  - 底部常驻 4 格对称主导航（抽卡 / 图鉴 / 工坊 / 我的）；一级页签为原生实底全屏页，不显示右上角 `×`；
  - 二级弹窗（概率图鉴、店老板好感度、卡包展馆、账号、扩盒、纪念信笺等）统一使用 `.binder-sheet` 规范与轻通透暗化磨砂遮罩；
  - **全局返回栈（`pushModalReturnContext` / `closeSubModal`）**：所有子页面与 3D 展台关闭/返回时必须精准恢复来源页签（如从「我的」进「店老板好感度」或「概率图鉴」，关闭后回到「我的」）。
- **「我的」中心（`#mobileProfileModal`）**：账号卡片 → 3×2 道具背包（幸运 / 心愿 / 后悔 / 自选 / 欧皇 / 扩盒）→ 2×2 紧凑纯入口网格（`3D 展台` / `概率图鉴` / `好运分享` / `店老板 Lv.X`）→ 主题/音频双列偏好键 → 体感摇包行（`admin` 账号额外展示 2×4 测试工具条，含「清空当前包收集」与「清空全部收集」）。
- **抽卡大厅与卡包盒**：顶部「卡包盒 + 库存」左右并排（卡包盒头栏集成 `Lv.X` 好感徽章与柜台铃），右侧竖排纯图标工具列（摇包 / 道具背包 / 听声鉴卡），底部单行不换行富文本保底条；单包叠翻居中无底栏，3+2 结果总览底部去除「再来一包」改为单行保底进度+剩余包数，点击下方任意空白区域返回抽卡台。
- **3D 赏卡展台**：实时上下对称居中，右上固定「本命爱心 → 语音喇叭 → 调参图标」，调参向下展开纯图标胶囊（翻背 / 逆闪 / 棱镜），卡片永不缩小。

### 7.3 手机推送式统一顶部通知规范
- **统一入口**：系统提示、高罕出货、心愿达成、今日首签、店老板对话全部经由 `src/ui/notification-center.js` 从顶部下滑弹出并伴随轻脆推送音效（旧 `.pull-banner` / `.fortune-card` / `.shopkeeper-bubble` 已停用，禁止再各自弹窗）。
- **贴顶与防遮挡**：普通移动/桌面浏览器下通知容器顶距严格控制在 `6px`（`<= 8px`），仅 `@media (display-mode: standalone)` 叠加 `env(safe-area-inset-top)`；同时触发多条时以**前方主卡 + 后方最多 2 层叠层预览（总露出 ~17px）**排队显示，仅最前主卡独立倒计时并随退场递补下一条。
- **手势交互**：主卡设置 `touch-action: none`，支持**上滑**、**左滑**（跟手移动与渐隐，触发对应方向滑出动画）及轻点关闭。
- **成就独立通道**：`#achToast` 保持原视觉样式；无其他通知时按原顶部位置出现，有其他通知时动态计算叠层高度并实时贴靠在通知下方 `10px` 处。

### 7.4 抽卡体验、高阶道具防误触与底层不变量
- **翻卡即时入库防剧透 & 精准高光判定**：撕包瞬间不提前入库与弹提醒；每张卡在翻面揭晓的那一刻才写入图鉴/凝结星尘并触发高罕/心愿/成就通知；全翻结算时按 `RARITY_META` 真实阶位（同阶异画优先）提取最高卡用于店老板祝贺与历史战绩记录；未翻完退出或页面关闭时静默补录，后悔卡整包原子回滚不变。
- **高稀有度道具与高额消费强制二次确认**：凡涉及消耗不可逆道具或高额星尘的操作——包括**自选典藏契约**、**心愿定轨符**（已作为消耗型道具，45 星尘工坊兑换/NFC/店老板 Lv.3+ 照拂获取，定轨抽中后自动消耗）、**后悔卡**、**典藏扩盒令**、**欧皇全闪包**装填、星尘工坊 `≥100` 星尘高阶兑换及 3D 展台异画解锁——**必须**经由 `#infoPopoverLayer`（`openInfoBubble`）弹出明确标注消耗数量与目标卡中文名的二次确认框，杜绝图鉴点击误消耗。
- **丝滑跃迁与纯净听感**：翻卡升阶保持连续平滑光效推进与释放尾韵，严禁引入低频持续嗡鸣声；BGM/SFX/语音全部走 Web Audio `GainNode` 感知曲线 `v^1.85`，首次进入自动预解码并解锁开播。
- **长线养成节奏**：店老板好感度等长期成长系统必须设置**每日获取上限**（当前 `24 点/天`）与多月跨度成长曲线（`Lv.1~Lv.6` 需 `0~2400` 点，含抽卡天数里程碑与好友分享维度），保证高阶情报与每日照拂的长期追求价值。
- **资源缓存与防盗链**：维持按 IP 全量预加载入 `prism-media-v2` 保证弱网流畅，同时保留静态服务端对媒体路径的直接导航/跨站 `403` 防护；6 首 BGM、54 条角色语音与 `gacha.js` 五槽概率不变量保持不变。

---

## 8. 外部原始素材与参考资产目录

- **原始图片/视频素材库**：`D:\AI-coding\draw-pack-flo\pic-download\asset\`
  - 已导入：`sousou no frieren\`（38 独特原画）、`Jujutsu Kaisen\`（18 图 + 1 MP4）、`kimetsu no yaiba\`（33 图 + 1 MP4）
  - 尚未使用（可用于后续新增卡包）：`chainsaw man\`、`Gintama\`、`fav\`
- **角色语音原始整理目录**：
  - `D:\AI-coding\draw-pack-flo\pic-download\voice\jjk_kimetsu_30chars_complete_bundle`
  - `D:\AI-coding\draw-pack-flo\pic-download\voice\frieren`

---

## 9. 后续迭代待办（按优先级）

1. **评分、磨损与合成系统二期精简重设计**：
   - 完整代码已沉淀在 `src/game/card-grading.js` 并由 `GAME_CONFIG.features.gradingAndAlchemy = false` 开关隔离，待后续确定更轻量直觉的交互方案后再精简重开。
2. **素材品质持续升级**：
   - 替换剩余 10 条占位日语 TTS 为真实动漫声优原声切片；替换芙莉莲 S01 2 张占位 GIF LIVE 卡为高清 MP4 视频卡；按需扩充电锯人 / 银魂等新 IP 卡包。
3. **正式云端后端与实体 NFC / PWA 实机联调**：
   - 当前 Cloud Run 托管纯前端静态预览（游客本地存档 + 内置 `admin / 112233` 全解锁演示账号）；正式上线时将 `dist/` 与 PocketBase（含 `server/pb_migrations/`）部署至带 HTTPS 域名的服务器，写入 `https://<your-domain>/?src=nfc` 至 NFC 贴纸完成实机碰一碰联调。

---

## 10. 新对话开场推荐提示词（直接复制使用）

```text
请先阅读项目根目录下的 docs/PROJECT_HANDOFF.md，严格遵循其中的文案精简规范、暗房/白昼整体 UI 设计规范与技术约束，检查 git status 后确认本地预览环境，然后我们继续在这个项目上进行下一步迭代：[填写你的新需求]
```
