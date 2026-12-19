# PRISM · 全息典藏拆包台 项目交接与架构总览

> **文档用途**：供新开对话窗口快速恢复完整项目上下文（技术架构、代码地图、已定型的产品/美术决策、素材路径、构建与验收规范、后续待办）。  
> **更新日期**：2026-12-19 | **当前分支**：`feat/prism-v2-upgrade`

---

## 1. 产品定位与最终目标

- **产品形态**：面向朋友间娱乐赠送的 **NFC 实体玩具联名全息抽卡 H5 / PWA Web 应用**（非商业化，零微信包体/审核限制）。
- **核心使用链路**：朋友用手机 NFC 碰一碰实体玩具（携带 `?nfc=1` 参数跳转）或直接访问网址 → 自主注册/登录极简账号（支持任意中文/英文昵称，无需短信/邮箱验证）→ 每日领取免费补给与首次 NFC 碰一碰随机好礼 → 手指横向撕开 3D 镀铝卡包 → 翻卡观赏 6 阶全息/视频 LIVE 卡 → 典藏册收集、3D 赏卡展台鉴赏、星尘工坊兑换与好友好运 Buff 分享 → 跨设备云端自动合并存档。
- **技术路线**：前端 **PixiJS v8 (`^8.9.2`) WebGL2 自定义 3D 透视着色器 + Vite 6 + `vite-plugin-pwa`**；后端 **PocketBase (`^0.29.0`)** 单文件云存档与账号服务（断网/无后端自动静默降级为本地 `localStorage` 游客模式）。

---

## 2. 本地开发环境与常用命令

- **操作系统 / Shell**：Windows（PowerShell 5.1；命令串联使用 `;`，不要用 `&&`）
- **项目根目录**：`d:\AI-coding\draw-pack-flo\project`
- **启动命令**：
  - 前端开发服（`http://127.0.0.1:4180/`）：`npm run dev`
  - 本地 PocketBase（`http://127.0.0.1:8090/`，Vite 已代理 `/api` 与 `/_`）：
    `.\server\bin\pocketbase.exe serve --http 127.0.0.1:8090 --dir server\pb_data --migrationsDir server\pb_migrations --publicDir dist`
  - 生产构建：`npm run build`（输出 `dist/`）
- **本地素材处理环境**：Python 3.13 + `Pillow` + `imageio_ffmpeg`（内含 `ffmpeg-win-x86_64` 可执行程序，可直接转码 WebP / MP4）。
- **全局验收工作流约束（已安装全局插件 `browser-verify-workflow`）**：
  - 每次前端改动并 `npm run build` 通过后，生成精简 4 段式 `.agent/VERIFY.md`（已加入 `.git/info/exclude` 防止误提交），派发独立 `browser` 子智能体（`Model: "flash"`）逐项验收并返回纯文本报告。
  - 若验收发现问题，**严禁直接自动改代码**，先向用户汇报问题清单等待确认；全部通过后自动删除 `.agent/VERIFY.md`。

---

## 3. 代码库与目录职责地图

| 路径 | 核心职责 |
| :--- | :--- |
| `index.html` | 页面 DOM 结构：顶部状态栏、WebGL 画布挂载点、3D 赏卡展台 HUD/光学调参栏、卡包展馆、典藏册、图鉴、星尘工坊/成就/分享/签语弹窗、账号与 NFC 弹窗 |
| `src/main.js` | 应用主入口：PixiJS v8 初始化、物理撕包与翻卡交互、主循环 `tick()`、UI 弹窗联动、结算条、开发调试栏（`#devDebugBar`，开发模式可见） |
| `src/styles.css` | 全部暗房/白昼双光效 UI 样式、响应式布局、Flex 防挤压弹窗布局（`.binder-grid`/`.codex-scroll`/`.sanctuary-pane` 使用 `flex: 1 1 auto; min-height: 0`，头部/选项卡/工具栏全部 `flex-shrink: 0`） |
| `src/cards-config.js` | 6 阶稀有度常量 `RARITY_META`、异画工艺 `FOIL_VARIANTS`、`makeCard()`（支持 `assetSubdir`）、主力卡池 `FRIEREN_S01_CARDS`（40 张） |
| `src/packs-registry.js` | 多 IP 注册表 `IP_CATALOG`：收录「葬送的芙莉莲 · S01」「咒术回战 · J01」「鬼灭之刃 · K01」三大正式卡包（共 93 张实图/视频卡） |
| `src/gacha.js` | 6 阶概率抽卡引擎：小保底/大保底、心愿单 60% 定轨优先、幸运加持 Buff、欧皇全闪包、逆闪/棱镜异画随机判定 |
| `src/physics.js` | 3D 透视投影 `PERSPECTIVE=1400`、4×4 矩阵旋转（`m4RotateX/Y/Z`）、弹簧动力学 `SpringValue`、撕口曲线生成 |
| `src/textures.js` | 离屏高清卡面烘焙（全幅卡 `720×1280` 纯净原画；有框卡 `540×960` 带艺术雕刻金属字铭牌与右上纯图标稀有度徽槽）、铝箔卡包正/背面、6 阶纯图标宝石纹章与 2 款异画纯图标徽章烘焙 |
| `src/render/shaders.js` | 全部 PixiJS v8 WebGL2 着色器：`PERSPECTIVE_3D_VERT`、双光效竖纹玻璃展厅背景、铝箔卡包、**翻牌前窄幅无丝线圆点粒子 (`CARD_MIST_AURA_FRAG`)**、**翻牌后 5 阶 AE 精雕流光边框 (`CARD_BORDER_FX_FRAG`)**、6 阶全息/逆闪/棱镜/随角异色/3D 浮雕卡面 (`CARD_FRONT_FRAG`)、星盘卡背 |
| `src/render/card-renderer.js` | `Card3DView`：管理单卡 7 层金属厚度边、正/背面、两阶段边框特效（翻牌前 `auraMesh` / 翻牌后 `borderFxMesh`）、3D 悬浮纯图标角标（`crestMesh`/`stampMesh`/`newMesh`）及 `liveMedia` 帧驱动；支持 `showBorderMist` 开关 |
| `src/render/live-media.js` | Tier-6 LIVE 媒体驱动：原生支持 `.gif`（`pixi.js/gif`）与 `.mp4/.webm`（升级至高清 `540×960`、优先 `requestVideoFrameCallback` 帧同步、静音自动播放兜底、离屏 1.2s 自动暂停省电） |
| `src/render/gallery-stage.js` | 独立 3D 赏卡展台：单卡全屏 360° 拖拽侧视/背视、松手最短弧丝滑回正正面、光学滑块与异画升华、底部收藏胶片条（禁用边框粒子与边框特效） |
| `src/render/stage-pack.js` | 3D 铝箔补充包渲染与顶部手撕物理形变、双光效建筑展厅背景 |
| `src/render/light-jet.js` & `vfx.js` | 撕包瞬间光束喷发、翻卡冲击波、星芒火花与 3D 彩纸屑（抽卡结果常驻舞台无全屏旋转光束与升降气泡） |
| `src/render/art-text.js` | Canvas 金属浮雕艺术字绘制（搭配 `@fontsource/cinzel` / `cinzel-decorative` / `jetbrains-mono`） |
| `src/ui/icons.js` | 全套矢量 SVG 图标、6 阶宝石纹章 `getRarityCrestSvg`、5 阶藏家头衔纹章、2 款异画纯图标 `getFoilCraftSvg` |
| `src/config/game-config.js` | 核心数值配置：每日补给（1 包/日、上限 20）、保底档位、星尘凝结与工坊商店、6 阶与工艺图鉴文案、73 项成就配置（14 可见 + 59 隐藏含 6 节日） |
| `src/game/profile.js` | 玩家存档规范化 `normalizeProfile`、本地持久化与跨设备智能并集合并 `mergeProfiles`（含 `revealedHints`、`festivalKeys`、`daily.todayBuffs`、分享收件箱合并） |
| `src/game/engine.js` | 每日签到/NFC 结算、抽卡后统计/节日计数/成就解锁、正向情绪签语、星尘占卜隐藏线索、后悔卡回滚、自选契约兑换、异画永久升华 |
| `src/game/lucky-share.js` | 每周 1 次「今日获得 Buff」分享口令（`PRISM-BUFF-...`）编解码、收件箱管理与 48 小时使用冷却校验 |
| `src/game/date-utils.js` | 公历与 2025–2028 农历传统节日判定 |
| `src/game/cloud-sync.js` | PocketBase SDK 封装：自主注册/登录、防抖静默上云、断网降级 |
| `server/pb_migrations/` | PocketBase 自动迁移脚本：`users` 放宽至 6 位密码 + `profiles` 严格行级权限云存档表 |
| `scripts/prepare-all-packs.py` | 统一多 IP 素材批处理脚本（原图 → 9:16/600px 高清 WebP + 240px 缩略图；MP4 → 无声 30fps `720×1280` H.264 `yuv420p` + `faststart` + 封面帧抽取） |
| `vite.config.js` | Vite 代理 `/api` `/_` 到 `127.0.0.1:8090` + Workbox PWA `CacheFirst` 缓存 `/assets/` 媒体 |

---

## 4. 当前已收录三大正式卡包（总计 93 张，0 占位包）

| IP / Pack ID | 名称 | 卡数 | 稀有度分布 | LIVE 动态卡 |
| :--- | :--- | :---: | :--- | :--- |
| `frieren` / `frieren-s01` | 葬送的芙莉莲 · S01 旅途典藏包 | **40** | C10 / R8 / H8 / U5 / S7 / L2 | `032` & `033`（GIF 占位动卡，保留老卡 ID 兼容） |
| `jjk` / `jjk-s01` | 咒术回战 · J01 领域展开典藏包 | **19** | C4 / R4 / H4 / U3 / S3 / L1 | `019_jjk-live-yuji-divergent.mp4`（虎杖悠仁，高清 MP4） |
| `kny` / `kny-s01` | 鬼灭之刃 · K01 呼吸剑影典藏包 | **34** | C6 / R7 / H8 / U7 / S5 / L1 | `034_kny-live-inosuke-tempest.mp4`（伊之助，高清 MP4） |

---

## 5. 已定型的用户核心审美与技术约束（后续迭代务必遵守！）

1. **LIVE 动卡技术路线已确定为视频文件（`.mp4` / `.webm`）**：此前验证过深度图 + RGB 遮罩类 Live2D 着色器方案，用户认为效果不理想并已彻底回退，**不要再推 Live2D / 深度图方案**；统一使用高质量短视频（`720×1280`, 30fps, H.264 `yuv420p`, `-an -movflags +faststart`）驱动 `live-media.js`。
2. **卡面零分类/等级/工艺文字**：所有卡片正面（无论全幅还是有框）**严禁叠加** `LIVE`、`LIVE RARE`、`SECRET RARE`、`逆闪异画`、`棱镜星尘` 或分类标签文字；仅使用高辨识度纯图标徽章（全幅卡左下稀有度宝石章 + 右下对称异画工艺章，彻底避开原画右上角标与底部居中角色名；有框卡收纳于下方铭牌右侧徽槽）。
3. **3D 赏卡展台交互与背景规范**：
   - 已彻底取消「自动巡航（Auto-Orbit）」功能；默认静止朝向正面（仅保留轻柔鼠标悬停全息视差），用手/鼠标拖拽可 360° 转向侧面与卡背，**松手后沿最短弧自动丝滑复位回正面**。
   - 展台内关闭一切边框粒子、漂浮星尘与外框流光特效（`showBorderMist: false`），保持纯净暗房柔和单色聚光与底部接触阴影。
4. **抽卡结果舞台两阶段边框特效规范**：
   - 取消早期全屏旋转光束与大小不一的上下升降粒子。
   - **翻牌前（背面悬念态）**：仅在紧致窄幅范围（`1.20×1.12`）展示**纯圆形柔和微粒点**，**严禁出现线条、拉丝或十字星芒**。
   - **翻牌后（正面结果态）**：翻牌前粒子立即消失，无缝替换为紧贴卡缘的 **5 阶 AE 精雕流光边框**（`RARE` 紫蓝淡出柔光双轨、`HOLO` 多色渐变流光丝带、`ULTRA` 鎏金倒角 + 紫晶微粒、`SECRET` 锐利内锚 + 星云外羽化、`LIVE` 极光多色编织星云 + 顶部冠冕微星），无矩形硬边、不糊化原画内部。

---

## 6. 外部原始素材与参考资产目录

- **原始图片/视频素材库**：`D:\AI-coding\draw-pack-flo\pic-download\asset\`
  - 已导入：`sousou no frieren\`（全部 38 独特原画）、`Jujutsu Kaisen\`（18 图 + 1 MP4，已去重视频首帧）、`kimetsu no yaiba\`（33 图 + 1 MP4）
  - 尚未使用（可用于后续新增卡包）：`chainsaw man\`（4 张）、`Gintama\`（4 张）、`fav\`（含 1 张 29MB 高清芙莉莲原画）
- **边框特效参考视频**：`D:\AI-coding\draw-pack-flo\exp\share_d1b97247e5a7729c49f8ed7a5bfc8bd01797608207728.mp4`（8 组 AE 卡牌流光边框合集）

---

## 7. 后续迭代待办（按优先级）

1. **补充更多 IP 卡包与视频 LIVE 卡**：
   - 为「葬送的芙莉莲 · S01」替换 2 张占位 GIF LIVE 卡为高清 MP4 视频卡；
   - 继续扩充 `chainsaw man`（电锯人）、`Gintama`（银魂）或其他新 IP 素材并复用 `scripts/prepare-all-packs.py` 一键入库。
2. **线上部署与实体 NFC 联调（待用户备齐域名/服务器）**：
   - 将 `dist/` 静态产物与 PocketBase 一起部署至轻量云服务器 / 反向代理配好 HTTPS 域名；
   - 将最终链接 `https://<your-domain>/?nfc=1` 写入 NFC 贴纸/芯片放入礼物玩具，实机测试 iOS/Android 手机触碰唤起、跨设备云存档同步与 PWA 添加到主屏幕。
3. **体验细节打磨（按需）**：
   - 移动端竖屏真机手势与 5 卡展开排版实测微调；
   - 赠礼纪念信笺文案定制（替换成送给特定朋友的专属祝福语）。

---

## 8. 新对话开场推荐提示词（直接复制使用）

```text
请先阅读项目根目录下的 docs/PROJECT_HANDOFF.md 了解完整架构、当前进度与既定设计规范，检查 git status 后确认本地预览环境（Vite 4180 + PocketBase 8090），然后我们继续在这个项目上进行下一步迭代：[填写你的新需求]
```
