# PRISM · 全息典藏拆包台 项目交接与开发规范总览

> **文档用途**：供新开对话窗口快速恢复完整项目上下文（技术架构、代码地图、已定型的产品/文案/整体 UI 视觉与交互规范、功能开关、测试账号、构建与发布流程、后续待办）。  
> **更新日期**：2026-12-29 | **当前分支**：`feat/grading-social-v2`（配套 `prism-admin` 同名分支）  
> **配套独立后台仓库**：`ski-lodge/prism-admin`（PocketBase v0.40.6 + React 19 运营后台 + Caddy 自动 HTTPS）  
> **线上静态预览（Google Cloud Run）**：`https://prism-pack-preview-16223970576.asia-southeast1.run.app`（项目 `feisty-oasis-34flp`，区域 `asia-southeast1`）  
> **全解锁内置测试账号**：账号 `admin`，密码 `112233`（兼容云端 PocketBase 与纯静态预览模式，内置 `Lv.4 知交` 店老板好感度、五档品相主卡及完整卡盒/图鉴/社交测试态）

---

## 1. 产品定位与核心闭环

- **产品形态**：面向朋友间娱乐赠送的 **NFC 实体玩具联名全息抽卡 H5 / PWA Web 应用**（非商业化，零微信包体/审核限制，**以现代手机端 `402×740` 为核心体验基准**，同时完整适配 `360×640` 短屏与桌面端 `1280×800` 及以上全分辨率）。
- **核心使用链路**：朋友用手机 NFC 碰一碰实体玩具（携带 `?nfc=1` 或 `?src=nfc` 参数跳转）或直接访问网址 → 启动时自动向 `prism-admin` 后端请求 `GET /api/prism/bootstrap`（纯静态/离线自动静默降级至内置配置），按当前账号**严格卡包白名单**动态同步可见卡包/卡牌、6 阶稀有度权重与保底、签语手札、道具、全局功能开关与未读邮件汇总 → 按当前已授权 IP 全量预加载并持久化缓存至 `prism-media-v2` → 自主注册/登录极简账号（支持中英文昵称，停用账号自动拦截）→ 查收**馆长邮件信箱**（支持全服通知与定向道具/卡牌/卡包白名单解锁附件原子领取）→ 每日领取免费补给、签语日历与 NFC 碰一碰随机好礼 → 单包撕开后延迟至**翻开卡牌瞬间**入库并弹出对应提醒 → 底部 4 格导航切换典藏册、星尘工坊与「我的」中心 → 3D 赏卡展台鉴赏、品相鉴定 2.0（数字黑金标/五档品相养护/亚克力鉴卡海报）、藏友展馆社交与跨设备云端自动合并存档。
- **技术路线**：前端 **PixiJS v8 (`^8.9.2`) WebGL2 自定义 3D 透视着色器 + Vite 6 + VitePWA Workbox (`dist/sw.js`) & 开发期 `public/sw.js`**；后端对接独立仓库 **`ski-lodge/prism-admin`**（PocketBase v0.40.6 单文件云存档、严格白名单配置、邮件系统与社交展馆/互助擦卡 API，支持过渡期通过 `.env.local` 中的 `VITE_POCKETBASE_URL` 跨域直连阿里云 HTTPS 后端，也支持后期 `dist/` 迁入阿里云同域直连，断网/纯静态预览自动静默降级为本地 `localStorage` 模式）。

---

## 2. 本地开发、云端预览与常用命令

- **本地项目根目录**：`d:\AI-coding\draw-pack-flo\project`（配套后台：`d:\AI-coding\draw-pack-flo\project-admin`；远程容器：`/home/antigravity/ski-lodge/draw-pack-flo`）
- **双仓库本地联调保姆级教程**：[`docs/LOCAL_DEBUG_GUIDE.md`](./LOCAL_DEBUG_GUIDE.md)（含 Windows PowerShell 三窗口启动、PocketBase v0.40.6 下载初始化、严格白名单与邮件联调清单、局域网真机调试与排障）
- **未备案无域名 · 阿里云 Ubuntu 24.04 裸 IP 实测部署（纯小白零 Docker）**：[`docs/UBUNTU_IP_TEST_DEPLOY_GUIDE.md`](./UBUNTU_IP_TEST_DEPLOY_GUIDE.md)（单文件 PocketBase 托管 `/` 游戏 + `/admin/` 后台 + `/api/*`，附完整目录地图与上传/启动/更新命令）
- **常用命令**：
  - 安装依赖（部署前执行过 `npm prune --omit=dev` 后，再次构建前必须先执行）：`npm ci`
  - 环境变量配置：复制 `.env.example` 为 `.env.local`，过渡期前端在 Cloud Run 联调阿里云后台时配置 `VITE_POCKETBASE_URL=https://api.your-domain.com`；同域部署或本地 Vite 代理时留空即可。
  - 前端开发服（`http://127.0.0.1:4180/`）：`npm run dev`（已代理 `/api` 与 `/_` 至 `127.0.0.1:8090`）
  - 生产构建：`npm run build`（输出 `dist/`）
  - 生产静态服务（Cloud Run 启动入口）：`npm start`（`node server/static-server.mjs`，监听 `PORT` 默认 `8080`，提供 `/healthz` 探活、Range 206 分段响应与直接访问媒体 403 防护）
- **云端预览部署（Google Cloud Run Starter Tier）**：
  - 配置文件：`.firebaserc`（项目 `feisty-oasis-34flp`）、`Procfile`、`.gcloudignore`、`server/static-server.mjs`；
  - 标准流程：`npm ci && VITE_POCKETBASE_URL=https://api.your-domain.com npm run build && npm prune --omit=dev`（纯静态不连后端可省略 `VITE_POCKETBASE_URL`）→
    `CLOUDSDK_CORE_INTERACTIVE_UX_STYLE=OFF gcloud alpha run deploy prism-pack-preview --source . --project="feisty-oasis-34flp" --billing-project="feisty-oasis-34flp" --region=asia-southeast1 --allow-unauthenticated --no-build --base-image=nodejs22 --run-upload --max=1 --no-cpu-boost --labels=managed-by=antigravity --quiet`。
- **全局验收工作流约束（AI 开发验证规范）**：
  - 每次前端改动并 `npm run build` 通过后，以 **`402×740` 移动端视口**在真实浏览器下逐项验证交互与截图，优先使用新本地端口避免旧端口 `sw.js` 缓存干扰。
  - **AI 开发验证规范（仅验暗房）**：后续所有 AI 自动化浏览器实测、截屏与视觉验收**一律仅验证默认暗房场景（Darkroom）**，不再切换白昼主题重复跑用例或截双份图，以严格控制 Token 消耗并提升验证效率（仅在用户明确要求排查白昼模式视觉缺陷时再单独验证白昼）。

---

## 3. 代码库与目录职责地图

| 路径 | 核心职责 |
| :--- | :--- |
| `vite.config.js` & `public/sw.js` | **统一持久化媒体缓存（`prism-media-v2`）**：生产 Workbox 与开发 SW 均放行 `/admin/` 路由（兼容阿里云同域部署），并对 `/assets/**` 及后台上传的 `/api/files/**` 媒体执行 Cache-First + HTTP 206 Range 支持 |
| `.env.example` | 后端连接地址环境变量模板（`VITE_POCKETBASE_URL`），支持 Cloud Run 跨域直连阿里云后台与同域留空自动切换 |
| `server/static-server.mjs`, `Procfile`, `.gcloudignore`, `.firebaserc` | **Google Cloud Run 轻量静态预览托管**：零依赖 Node 22 HTTP 服务，支持 Range 206、`index.html`/`sw.js` 禁缓存、`/healthz` 探活，以及对 `assets/cards/`、`assets/thumbs/`、`assets/audio/voices/` 拦截地址栏直接打开（`navigate/document`）与跨站盗链（`cross-site`）返回 `403` |
| `server/pb_migrations/` | **PocketBase 基础迁移脚本**（完整后台表结构与业务 Hook 维护于独立仓库 `ski-lodge/prism-admin`） |
| `src/assets-preloader.js` | **按当前 IP 全量预加载管理器**：首次进入或切换至未缓存 IP 时并发落盘当前 IP 全部图片/动卡/语音/BGM（兼容跨域 CORS `/api/files/` 素材）至 `prism-media-v2`，后续启动秒进跳过进度层 |
| `src/game/remote-bootstrap.js` | **`prism-admin` 远端动态配置同步器**：将 `GET /api/prism/bootstrap` 下发的严格白名单卡包/卡牌、6 阶稀有度与五槽概率权重、大小保底、100 支签语、8 类道具定价/NFC 权重与自定义语音统一热更新至前端运行态 |
| `src/ui/mail-inbox.js` | **馆长邮件信箱控制器**：管理桌面顶栏 `#topMailBtn`、大厅右侧 `#stageMailBtn`、「我的」入口 `#mpMailBtn` 与底部导航角标 `#mTabMailBadge`，承接 `#mailModal`（暗房/白昼双主题）查收、已读标记与服务端事务级原子领奖（支持 `grantPacks` 领奖后实时刷新并解锁新卡包） |
| `src/ui/notification-center.js` | **手机推送式统一顶部通知中心**：统一承接系统提示、邮件提醒、高罕出货、心愿达成、今日首签与店老板对话；顶部紧贴 `6px`（浏览器内 `<= 8px`），最多露 3 层叠层排队、仅最前主卡倒计时并逐条递补，支持**上滑**与**左滑**双手势跟手关闭；成就通知 `#achToast` 独立管理 |
| `src/ui/fortune-calendar.js` & `src/ui/icons.js` | **签语手札日历与矢量纹章体系**：日历支持月切换（`«`/`»`）、单日跨月切换（`‹`/`›`）与「今日」复位；`icons.js` 提供 6 阶稀有度纹章（含白昼 II 阶高对比样式）、双异画工艺徽章与 4 阶成就勋章 |
| `index.html` | 页面 DOM 结构：含桌面顶栏信箱按钮 `#topMailBtn`、大厅右侧信箱按钮 `#stageMailBtn`、底部导航角标 `#mTabMailBadge`、「我的」信箱入口 `#mpMailBtn` 及纯中文标题邮件弹窗 `#mailModal` |
| `src/main.js` | 应用主入口：启动/登录/注册/手动同步/登出全流程自动同步 `syncRemoteBootstrapConfig`（先校验严格白名单再预加载素材，零授权卡包友好拦截）、集成 `mailInbox` 返回栈与原子领奖刷新、以及既有 WebGL 抽卡/图鉴/工坊/店老板完整逻辑 |
| `src/styles.css` | **暗房/白昼双光效完整样式体系（Sections 1–25）**：新增 Section 25 邮件信箱暗房/白昼双主题卡片、附件标签、红点角标与严格白名单空态样式 |
| `src/game/shopkeeper.js` & `src/config/shopkeeper-lines.js` | **店老板 6 阶长线好感度与动态事件引擎**：`Lv.1 初识`~`Lv.6 镇店贵宾`，每日 24 点好感上限 |
| `src/audio/bgm-engine.js`, `voice-engine.js`, `shake-sfx.js`, `src/sound.js` | **全平台精准控音音频架构**：Web Audio `GainNode` 感知曲线 `Math.pow(v, 1.85)`，支持后台动态上传角色语音 URL |
| `src/game/engine.js` & `src/game/profile.js` | **延迟翻卡入库引擎、消耗型定轨与无损云存档合并** |
| `src/game/lucky-share.js` & `src/game/cloud-sync.js` | **≤20 字符好运口令分享 & `prism-admin` 云端对接控制器**：新增 `resolveRemoteFileUrl`、`ACCOUNT_BANNED` 停用拦截、`fetchBootstrap`、`fetchMails`、`markMailRead`、`claimMail`（领奖前自动冲刷防抖存档防丢卡） |
| `src/game/sound-challenge.js` & `src/ui/feature-guide.js` | 「听声鉴卡」每日 3 次 100% 全覆盖 5 卡盲测玩法与新功能解锁聚光引导 |
| `src/ui/slab-poster.js` | **纯 Canvas 亚克力封盒「典藏鉴卡海报」生成器**：输出 `720×1180` 高清 PNG（`#posterModal` 预览与一键保存），内置 8 档金属铭牌渐变主题 |
| `src/ui/social-hub.js` | **「藏友展馆」社交展柜与趣味榜单控制器（`#socialModal`）**：3 槽位「我的展柜」、藏友展馆卡墙与每日「沾欧气 👍」（`+5` 星尘）、8 位口令「帮好友擦擦卡」（`-16%` 磨损 / `+15` 星尘）以及 4 项趣味吉尼斯榜（最洁净无瑕 / 千年遗物 / 靓号藏家 / 金标藏家） |
| `src/game/card-grading.js` | **品相鉴定 2.0 核心引擎**：8 档视觉显著区分的数字黑金标评级（`10★` 黑金无瑕 / `10` 璀璨金标 / `R10` 千年遗物 / `9`~`1`）、五档品相分类（`无瑕 / 崭新 / 轻痕 / 战痕 / 遗物`，每档至多保留最佳 1 张并自动进化继承最高异画）、经典重复卡即时凝结星尘、品相养护预览与馆藏分统计（与 `prism-admin` 服务端 `evaluateServerCardGrade` 严格一致） |
| `src/game/reveal-choreography.js`, `src/render/*`, `src/ui/multi-stage.js` | 翻卡蓄力与连续多阶平滑光效跃迁编排、三 IP 定制压边与开包舞台特效、暗房/白昼穹拱展厅、3D 卡面着色器（含 `uWear >= 0.0` 总开关门控，默认 `-1` 零磨损渲染 + 5 档明显视觉做旧与面部清晰保护）、3D 展台单一可点击数字评级胶囊 |
| `src/config/game-config.js`, `src/cards-config.js`, `src/packs-registry.js`, `src/gacha.js` | 支持 `applyRemoteCatalog` 动态卡包/卡牌热替换与严格白名单过滤、`GAME_CONFIG.features.gradingSystem` 全局开关与账号进度解锁门控函数（`isGradingGlobalEnabled` / `isGradingUnlockedForProfile` / `isSocialHubUnlockedForProfile` 等）、动态五槽权重抽卡与大保底定向秘藏 |
| `public/assets/audio/` | `bgm/`（6 首立体声 MP3，10.97 MB）、`sfx/`（11 条 Foley 音效 MP3）、`voices/`（54 条 III~VI 阶角色语音 MP3） |

---

## 4. 当前已收录三大正式卡包（总计 93 张，0 占位包）

| IP / Pack ID | 名称 | 卡数 | 稀有度分布 | LIVE 动态卡 | 卡包压边 & 开包专属特效 (`bagStyle`) | 专属无人物卡背 |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| `frieren` / `frieren-s01` | 葬送的芙莉莲 · S01 旅途典藏包 | **40** | C10 / R8 / H8 / U5 / S7 / L2 | `032` & `033`（GIF 占位动卡） | `atelier`：铂金星芒蕾丝压边 · 星月极光与六芒魔法阵 · 苍月草与金星粒子 | 鎏金翠玉魔法星盘 |
| `jjk` / `jjk-s01` | 咒术回战 · J01 领域展开典藏包 | **19** | C4 / R4 / H4 / U3 / S3 / L1 | `019_jjk-live-yuji-divergent.mp4` | `cursed`：黑钛交叉滚花铆钉压边 · 暗紫领域裂隙与黑闪闪电 · 红字封印符纸与紫晶碎 | 深渊六眼无下限咒印结界 |
| `kny` / `kny-s01` | 鬼灭之刃 · K01 呼吸剑影典藏包 | **34** | C6 / R7 / H8 / U7 / S5 / L1 | `034_kny-live-inosuke-tempest.mp4` | `haori`：暖金青海波与水引压边 · 水火双呼吸浪焰与月牙日轮斩 · 余烬水花与藤花瓣 | 绯金日轮麻叶和风织纹 |

---

## 5. 功能开关与品相鉴定 2.0 / 社交展馆架构

- **全局总开关 + 进度解锁（`GAME_CONFIG.features.gradingSystem`，同步 `gradingAndAlchemy` 与后台 `settings.features`）**：
  - 总开关关闭时自动挂载 `html.grading-alchemy-hidden`，**100% 隐藏**所有品相角标、鉴定卡、鉴卡海报、社交展馆入口，并将 WebGL Shader `uWear` 置为 `-1`（零磨损渲染）；
  - 默认解锁模式 `'progress'`（可选 `'always'`）：**品相鉴定**在 `loginDays >= 2 || packsOpened >= 3` 时自动解锁；**藏友展馆**在 `loginDays >= 3 || packsOpened >= 5` 时自动解锁，并持久化于 `profile.unlocks.grading` / `profile.unlocks.socialHub`（`prism-admin` 玩家管理页可单人覆盖，`admin / 112233` 默认全开并自带 `#adminToggleGradingBtn` 与 `#adminSeedDemoGradesBtn` 测试按钮）；
  - 支持 4 个独立子开关：`enableWearShader`、`enablePolishCare`、`enableSlabPoster`、`enableSocialHub`。
- **精简品相鉴定 2.0（已退役厚重炼金页签，星尘工坊恒定 4 选项卡）**：
  - **数字黑金标（8 档差异化视觉）**：`10★` 黑金无瑕 / `10` 璀璨金标 / `R10` 千年遗物 / `9` 银标 / `8` 翡翠 / `7` 冰蓝 / `5-6` 青铜 / `1-4` 黑铁；
  - **五档品相收藏（每档至多保留最佳 1 张）**：`无瑕 / 崭新 / 轻痕 / 战痕 / 遗物`，重复抽卡自动按同档择优进化并无损继承最高异画闪膜，且**始终**走经典重复卡即时凝结星尘；
  - **3D 展台单一可点击评级胶囊 → 「典藏鉴定卡」（`#appraisalModal`）**：实时切换 5 档 3D 卡面质感、每日 3 次星尘「品相养护」（最高至 `10` 金标 `≤1.00%`，`R10` 遗物受时光封印不可抛光）、店老板 `Lv.3+` 每周 1 次免费「大师精修」（冲刺 `10★ ≤0.10%`）、生成 `720×1180` 亚克力鉴卡海报、发起 8 位 `PRxxxxxx` 求好友擦卡口令与陈列至镇馆展柜；
  - **图鉴 & 卡包展馆轻量化透出**：图鉴角标微缩数字评级 + 2 档排序（`编号序 / 品相优先`）；卡包展馆展示平均品相分徽章（`≥9.0` 点亮 `.is-gold-mastered` 金标满贯框）。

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
- **双主题编码与仅验暗房规范**：
  - **样式编写**：新增任何弹窗、卡片、徽章、按钮或浮层，代码层面仍须同步编写暗房与白昼（`html[data-studio-light="day"]`）两套完整配色；
  - **AI 验收口径（控制 Token 消耗与效率）**：后续所有 AI 自动化浏览器实测、截屏与视觉验收**一律仅验证默认暗房场景（`402×740` 移动端基准）**，不再切换白昼模式重复跑测试或截双份图；仅在用户明确要求排查白昼主题问题时才单独加测白昼。
  - **暗房（默认）**：底面 `#0e1812`~`#16201a`，卡片 `rgba(255,255,255,0.03~0.04)` + `1px solid rgba(255,255,255,0.08~0.14)`，标题暖白/鎏金，正文 `rgba(242,248,246,0.92)`，次要信息 `rgba(214,226,220,0.68)`。
  - **白昼**：弹窗与页签底面统一 `linear-gradient(180deg, #f3f7f4 0%, #e9f0ec 100%)`，卡片 `#ffffff` + `rgba(18,44,32,0.13~0.22)` 轮廓，标题/关闭按钮深墨绿 `#102219`，强调金 `#8c5500`、强调翠 `#0e6f41`；**严禁出现白昼模式下弹窗外框仍为暗底或浅底配浅字的情况**。
- **字体层级**：装饰标题 `var(--font-art)`、UI 正文 `var(--font-ui)`、数值/百分比/等级 `var(--font-mono)`，优先紧凑字号（正文 `11.5px~13px`，标题 `14px~17px`），确保 `402×740` 单屏信息密度舒适且零横向溢出。

### 7.2 移动端布局秩序与路由规范（基准 `402×740`）
- **导航与弹窗层级**：
  - 底部常驻 4 格对称主导航（抽卡 / 图鉴 / 工坊 / 我的）；一级页签为原生实底全屏页，不显示右上角 `×`；
  - 二级弹窗（概率图鉴、店老板好感度、卡包展馆、账号、扩盒、纪念信笺等）统一使用 `.binder-sheet` 规范与轻通透暗化磨砂遮罩；
  - **全局返回栈（`pushModalReturnContext` / `closeSubModal`）**：所有子页面与 3D 展台关闭/返回时必须精准恢复来源页签（如从「我的」进「店老板好感度」或「概率图鉴」，关闭后回到「我的」）。
- **「我的」中心（`#mobileProfileModal`）**：账号卡片 → 3×2 道具背包（幸运 / 心愿 / 后悔 / 自选 / 欧皇 / 扩盒）→ 2×2 紧凑纯入口网格（`3D 展台` / `概率图鉴` / `好运分享` / `店老板 Lv.X`）→ 主题/音频双列偏好键 → 体感摇包行（`admin` 账号额外展示 2×4 测试工具条，含「清空当前包收集」与「清空全部收集」）。
- **抽卡大厅与卡包盒**：顶部「卡包盒 + 库存」左右并排（卡包盒头栏集成 `Lv.X` 好感徽章与柜台铃；点击靠后卡包保持横向定位不回弹、杜绝移动端粘性双边框；切包仅在全部槽位切至第二遍后按低频计入老板对话，摇包频率不变），右侧竖排纯图标工具列（摇包 / 道具背包 / 听声鉴卡），底部单行不换行富文本保底条；单包叠翻居中无底栏，3+2 结果总览底部采用上下双行居中布局（单行完整保底进度 + 独立剩余包数胶囊，绝不互相遮挡），点击下方任意空白区域返回抽卡台。
- **典藏图鉴与概率图鉴**：图鉴内隐藏自选契约/定轨符顶部横幅提示，卡面左下角仅保留 `NO. XXX` 隐藏总数；概率图鉴中逆闪异画与棱镜星尘共用一套规则卡片展示。
- **3D 赏卡展台**：隐藏卡面自身悬浮卡名；顶栏改为**中文主标题 + 英文副标题**，元信息精简为 `稀有度徽章 + NO. XXX + ×数量 + 已解锁异画闪膜工艺徽章`；白昼主题下强化 II 阶（稀有）冰蓝徽章深色描边与高对比填充，避免融入浅色背景；实时上下对称居中，右上固定「本命爱心 → 语音喇叭 → 调参图标」，卡片永不缩小。
- **星尘工坊 · 成就与签语手札**：
  - **成就页**：按「待领取奖励置顶 → 占卜线索 → 进行中里程碑（按完成度降序）→ 已领取成就档案（默认折叠收起，展开后支持分类筛选）」分组呈现，重构四阶（铜/银/金/极光）专属左纹章勋章卡片（完整适配暗房/白昼双主题）；
  - **签语手札**：日历顶栏同时支持按月切换（`«` / `»`）与按单日跨月步进（`‹` / `›`）及一键返回「今日」。

### 7.3 手机推送式统一顶部通知规范
- **统一入口**：系统提示、高罕出货、心愿达成、今日首签、店老板对话全部经由 `src/ui/notification-center.js` 从顶部下滑弹出并伴随轻脆推送音效（旧 `.pull-banner` / `.fortune-card` / `.shopkeeper-bubble` 已停用，禁止再各自弹窗）。
- **贴顶与防遮挡**：普通移动/桌面浏览器下通知容器顶距严格控制在 `6px`（`<= 8px`），仅 `@media (display-mode: standalone)` 叠加 `env(safe-area-inset-top)`；同时触发多条时以**前方主卡 + 后方最多 2 层叠层预览（总露出 ~17px）**排队显示，仅最前主卡独立倒计时并随退场递补下一条。
- **手势交互**：主卡设置 `touch-action: none`，支持**上滑**、**左滑**（跟手移动与渐隐，触发对应方向滑出动画）及轻点关闭。
- **成就独立通道**：`#achToast` 保持原视觉样式；无其他通知时按原顶部位置出现，有其他通知时动态计算叠层高度并实时贴靠在通知下方 `10px` 处。

### 7.4 抽卡体验、高阶道具防误触与底层不变量
- **双档保底规则**：每 5 包小保底必出「鎏金（ULTRA）及以上」，每 15 包大保底必出「秘藏（SECRET）」（LIVE 保持为纯拆包偶遇与欧皇包惊喜，不再进入大保底）。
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

1. **品相鉴定 2.0 与社交展馆（已完成 ✅）**：
   - 数字黑金标（8 档视觉区分）、五档品相收藏与 Shader 做旧、典藏鉴定卡与品相养护、亚克力鉴卡海报（`720×1180` PNG）、好友擦卡互助（`PRxxxxxx`）与藏友展馆 4 项趣味榜单均已落地在 `feat/grading-social-v2`，支持全局开关与账号进度解锁控制。后续可按需扩展好友展柜互动评论或赛季周期榜单。
2. **素材品质持续升级**：
   - 替换剩余 10 条占位日语 TTS 为真实动漫声优原声切片；替换芙莉莲 S01 2 张占位 GIF LIVE 卡为高清 MP4 视频卡；按需扩充电锯人 / 银魂等新 IP 卡包。
3. **正式云端后端与实体 NFC / PWA 实机联调**：
   - 当前 Cloud Run 托管纯前端静态预览（游客本地存档 + 内置 `admin / 112233` 全解锁演示账号）；正式上线时将 `dist/` 与 `prism-admin` 部署至带 HTTPS 域名的阿里云轻量服务器，写入 `https://<your-domain>/?src=nfc` 至 NFC 贴纸完成实机碰一碰联调。

---

## 10. 新对话开场推荐提示词（直接复制使用）

```text
请先阅读项目根目录下的 docs/PROJECT_HANDOFF.md，严格遵循其中的文案精简规范、暗房/白昼整体 UI 设计规范与技术约束，检查 git status 后确认本地预览环境，然后我们继续在这个项目上进行下一步迭代：[填写你的新需求]
```
