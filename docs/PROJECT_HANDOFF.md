# PRISM · 全息典藏拆包台 项目交接与架构总览

> **文档用途**：供新开对话窗口快速恢复完整项目上下文（技术架构、代码地图、已定型的产品/美术决策、素材路径、构建与验收规范、后续待办）。  
> **更新日期**：2026-12-20 | **当前分支**：`feat/prism-v2-upgrade`

---

## 1. 产品定位与最终目标

- **产品形态**：面向朋友间娱乐赠送的 **NFC 实体玩具联名全息抽卡 H5 / PWA Web 应用**（非商业化，零微信包体/审核限制，手机端为核心使用场景，同时完整适配桌面端全分辨率）。
- **核心使用链路**：朋友用手机 NFC 碰一碰实体玩具（携带 `?nfc=1` 参数跳转）或直接访问网址 → 自主注册/登录极简账号（支持任意中文/英文昵称，无需短信/邮箱验证）→ 每日领取免费补给、签语日历与首次 NFC 碰一碰随机好礼 → 单包撕开、卡包盒挑包验包多选连拆或五连抽 → 翻卡观赏 6 阶全息/视频 LIVE 卡并聆听 IP 专属纯音乐与 V/VI 阶角色台词语音 → 典藏册收集、3D 赏卡展台鉴赏、星尘工坊兑换与好友好运 Buff 分享 → 跨设备云端自动合并存档。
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
- **本地素材处理环境**：Python 3.13 + `Pillow` + `imageio_ffmpeg`（内含 `ffmpeg-win-x86_64` 可执行程序，可直接转码 WebP / MP4）+ `edge-tts`（用于生成占位角色台词语音）。
- **全局验收工作流约束（已安装全局插件 `browser-verify-workflow`）**：
  - 每次前端改动并 `npm run build` 通过后，生成精简 4 段式 `.agent/VERIFY.md`（已加入 `.git/info/exclude` 防止误提交），派发独立全新 `browser` 子智能体（`Model: "flash"`）逐项验收并返回纯文本报告。
  - 若验收发现问题，**严禁直接自动改代码**，先向用户汇报问题清单等待确认；全部通过后自动删除 `.agent/VERIFY.md`。

---

## 3. 代码库与目录职责地图

| 路径 | 核心职责 |
| :--- | :--- |
| `index.html` | 页面 DOM 结构：响应式顶栏与移动端抽屉菜单 `#mobileMenuPopover`、独立双通道音频控制台 `#audioMixerPopover`、WebGL 画布挂载点、多包实景舞台覆盖层 `#multiStageLayer`、卡包盒 `#packBoxTray` 与老板气泡 `#shopkeeperBubble`、3D 赏卡展台 HUD/右侧可收缩竖向工具栏、开发版验包核查面板 `#devShakeInspector` 及各典藏弹窗 |
| `src/main.js` | 应用主入口：PixiJS v8 初始化、物理撕包与翻卡交互、主循环 `tick()`、卡包盒会话与老板催促/抽卡反应联动、独立 BGM/SFX 音量控制台绑定、原生 WebGL 多包舞台调度、开发调试栏（`#devDebugBar`，正式构建自动隐藏） |
| `src/styles.css` | 全部暗房/白昼双光效 UI 样式、移动端优先全分辨率适配、宝石道具视觉体系、日历签语 8 阶特效、音频控制台与多包卡池/飞行代理层样式 |
| `src/ui/multi-stage.js` | **原生 WebGL 多包与 3D 叠放卡堆控制器**：复用 2~5 个真实 `FoilPackRenderer` 实体卡包与真实 `Card3DView` 叠放卡堆（同屏最多 5 张实时复用释放），实现 240Hz 弹簧逐包入场、同步撕裂爆包、Tier I/II 弧线自动飞入 `#stageCardPool`、高阶卡点击下一张或 `z-index: 68` 置顶拖拽入池 |
| `src/audio/bgm-engine.js` | 真·双轨 Deck A/B 流式等功率交叉淡入淡出 BGM 引擎：支持三大 IP 常态纯音乐 MP3 + 欧皇全闪包进阶主题 MP3，支持语音柔和闪避（Ducking）、独立开关与 0–100% 音量调节 |
| `src/audio/voice-engine.js` | Tier V (`SECRET`) & Tier VI (`LIVE`) 人物台词语音引擎：按需加载播放 MP3、联动顶部双语电影感字幕 `#voiceCaption`、独立 SFX 音量控制与静音优雅降级 |
| `src/audio/shake-sfx.js` | 真实 Foley 摇包验包音效引擎：驱动 11 条 CC0 真实音效 MP3，每次摇包随机触发包内 1~3 张卡片对应稀有度音效（叠加播放，`0.10~0.20s` 随机错峰延迟），并提供开发版 6 阶单测接口 |
| `src/sound.js` | Web Audio 实时合成交互音效控制器：含铝箔揉捏/撕裂、翻卡和弦、徽章点亮 `badgeDing`、欧皇爆包号角、卡片滑入卡池 `cardSwipe` 与独立 `sfxMuted` / `sfxVolume` 控制 |
| `src/config/voice-lines.js` | 三大 IP 常态与欧皇包 BGM 路径配置（`PACK_BGM_CONFIG`）及 19 张 V/VI 阶卡牌中日双语台词与语音文件路径映射 |
| `src/config/fortunes.js` | 100 条原创日常签语与 8 大签种特效色彩配置（含稀有签种、今日宜忌与光效令牌） |
| `src/ui/fortune-calendar.js` | 签语手札月历视图组件：默认仅展示当天签语，支持按月翻页手动点选历史日期回看，日历日期格与 8 阶签种颜色特效同步 |
| `src/cards-config.js` | 6 阶稀有度常量 `RARITY_META`（已锁定 Tier II `rare` = 冰蓝 `#3ad8ff`、Tier III `holo` = 紫晶 `#9b6bff`）、异画工艺 `FOIL_VARIANTS`、主力卡池 `FRIEREN_S01_CARDS`（40 张） |
| `src/packs-registry.js` | 多 IP 注册表 `IP_CATALOG`：收录「葬送的芙莉莲 · S01」「咒术回战 · J01」「鬼灭之刃 · K01」三大正式卡包（共 93 张实图/视频卡） |
| `src/gacha.js` | 6 阶概率抽卡引擎：前 3 槽/第 4 槽/第 5 命中槽严格对齐 `RARITY_CODEX`（54% / 31.3% / 11.5% / 3.2%），含小保底/大保底、心愿单 60% 定轨、幸运加持 Buff、欧皇全闪包与逆闪/棱镜异画判定 |
| `src/physics.js` | 3D 透视投影 `PERSPECTIVE=1400`、4×4 矩阵旋转、弹簧动力学 `SpringValue`、撕口曲线生成 |
| `src/textures.js` | 离屏高清卡面烘焙（全幅卡 `720×1280` 纯净原画；低阶卡无底块遮挡 + 独立悬浮中英文卡名贴图 `getCardFloatingTextTexture`）、铝箔卡包正/背面、6 阶纯图标宝石纹章与 2 款异画纯图标徽章烘焙 |
| `src/render/shaders.js` | 全部 PixiJS v8 WebGL2 着色器：`PERSPECTIVE_3D_VERT`、双光效竖纹玻璃展厅背景、铝箔卡包、翻牌前窄幅圆点粒子 (`CARD_MIST_AURA_FRAG`)、翻牌后 5 阶 AE 精雕流光边框 (`CARD_BORDER_FX_FRAG`)、6 阶全息/逆闪/棱镜/随角异色卡面 (`CARD_FRONT_FRAG`)、星盘卡背 |
| `src/render/card-renderer.js` | `Card3DView`：管理单卡多层金属厚度边、正/背面、两阶段边框特效、翻面纯净展示 → 提前 0.8s 悬浮中英文字显现 → 左上角等级徽章「叮」点亮 → 重复卡星尘向上渐隐浮升，及 `liveMedia` 帧驱动 |
| `src/render/live-media.js` | Tier-6 LIVE 媒体驱动：原生支持 `.gif` 与高清 `.mp4/.webm` 帧同步播放 |
| `src/render/gallery-stage.js` | 独立 3D 赏卡展台：单卡全屏 360° 拖拽侧视/背视、松手最短弧回正正面、右侧可收缩竖向工具栏（设为本命/光学调参/角色语音）、异画永久点亮（`160 星尘`）与底部收藏胶片条 |
| `src/render/stage-pack.js` | 3D 铝箔补充包渲染器 `FoilPackRenderer`（支持多包独立 `baseX/baseY/baseZ` 偏移与 `destroy()` 资源释放）与双光效建筑展厅背景 |
| `src/render/light-jet.js` & `vfx.js` | 撕包光束喷发、翻卡冲击波与彩屑、**摇包动态追踪撕口两端 1×1 荧光像素粒子溢出系统**（每张卡 20 粒 × 5 张 = 100 粒，左右双向发散且实时跟随晃动卡包坐标） |
| `src/ui/icons.js` | 全套多渐变宝石矢量 SVG 图标（单调递增唯一渐变 ID 防 DOM 碰撞）、6 阶宝石纹章、5 阶藏家头衔纹章、异画纯图标与道具图标 |
| `src/config/game-config.js` | 核心数值配置：每日补给（1 包/日、上限 20）、保底档位、卡包盒解锁条件与各 IP 独立扩容上限（3 天解锁、初始 2 包、上限 5 包、稀世「典藏扩盒令」680 星尘 / 1% NFC / 高难成就 / 0.8% 欧皇包掉落）、异画升华 `foilUpgradeCost: 160`、73 项成就配置 |
| `src/game/profile.js` | 玩家存档规范化 `normalizeProfile`（含 `packBoxes` 各 IP 独立槽位、366 天签语记录）、本地持久化与跨设备智能并集合并 `mergeProfiles` |
| `src/game/engine.js` | 每日签到/NFC 结算、抽卡后统计/成就解锁、后悔卡完整原子回滚（禁止用于欧皇全闪包与开发免费包，回滚恢复消耗的幸运加持/签语/统计）、自选契约、异画升华与 IP 卡盒扩容 |
| `src/game/lucky-share.js` | 每周 1 次「今日获得 Buff」分享口令（`PRISM-BUFF-...`）编解码、收件箱管理与 48 小时冷却校验 |
| `public/assets/audio/` | 音频资产目录：`bgm/`（3 IP 常态 + 3 IP 欧皇包共 6 首 48kHz MP3）、`sfx/`（11 条 CC0 摇包/验包音效 MP3）、`voices/`（19 条 V/VI 阶角色日语语音占位 MP3） |
| `docs/AUDIO_ASSETS.md` | 音频目录结构与用户后续替换自定义 BGM / 角色语音指南 |
| `scripts/prepare-all-packs.py` & `generate-placeholder-voices.py` | 媒体素材批处理脚本与 Neural TTS 占位角色语音生成脚本 |

---

## 4. 当前已收录三大正式卡包（总计 93 张，0 占位包）

| IP / Pack ID | 名称 | 卡数 | 稀有度分布 | LIVE 动态卡 | 专属 BGM |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `frieren` / `frieren-s01` | 葬送的芙莉莲 · S01 旅途典藏包 | **40** | C10 / R8 / H8 / U5 / S7 / L2 | `032` & `033`（GIF 占位动卡） | `frieren.mp3` + `frieren-god.mp3` |
| `jjk` / `jjk-s01` | 咒术回战 · J01 领域展开典藏包 | **19** | C4 / R4 / H4 / U3 / S3 / L1 | `019_jjk-live-yuji-divergent.mp4` | `jjk.mp3` + `jjk-god.mp3` |
| `kny` / `kny-s01` | 鬼灭之刃 · K01 呼吸剑影典藏包 | **34** | C6 / R7 / H8 / U7 / S5 / L1 | `034_kny-live-inosuke-tempest.mp4` | `kny.mp3` + `kny-god.mp3` |

---

## 5. 已定型的用户核心审美与技术约束（后续迭代务必遵守！）

1. **LIVE 动卡技术路线锁定视频文件（`.mp4` / `.webm`）**：严禁再推 Live2D / 深度图方案；统一使用高清短视频（`720×1280`, 30fps, H.264 `yuv420p`, `-an -movflags +faststart`）驱动 `live-media.js`。
2. **稀有度色阶与无遮挡卡面规范**：
   - **色阶锁定**：Tier II（`rare` 星轨稀有）= **冰蓝 (`#3ad8ff`)**，Tier III（`holo` 全息虹彩）= **紫晶 (`#9b6bff`)**，Tier IV（`ultra`）= 鎏金，Tier V（`secret`）= 秘藏粉金，Tier VI（`live`）= 极光青金。
   - **卡面零遮挡与揭晓节奏**：已移除抽卡结果下方的矩形结果条；卡面严禁叠加 `LIVE`、`SECRET RARE` 等文字分类标，保留中文名+英文名纯悬浮无底块显示（卡牌编号仅在典藏册与赏卡展台出现）；翻面后先展示短暂纯净完整卡画 → 悬浮卡名显现 → 左上角稀有度宝石徽章「叮」点亮；重复卡转化星尘采用向上渐隐浮升动画防止遮挡。
3. **3D 赏卡展台规范**：
   - 取消自动巡航与分享好运按钮，松手沿最短弧回正正面，关闭边框粒子与流光特效；顶部居中对称标题 + 右侧可收缩竖向工具栏（设为本命 / 光学调参 / 角色语音）；闪膜永久点亮按钮精简为 `[星尘图标] 160星尘`。
4. **音频与声学系统规范**：
   - 切 IP 或触发欧皇包时必须通过双轨 Deck A/B 平滑交叉淡入淡出真实纯音乐 MP3；顶栏（及移动端菜单）提供独立双通道音频控制台 `#audioMixerPopover`，分别控制背景音乐（BGM）与交互音效/角色语音（SFX）开关及 0–100% 音量并持久化至 `localStorage['prism-audio-settings-v1']`。
   - 摇包验包采用实时跟随卡包晃动的撕口两端 `1×1` 荧光微粒溢出（每卡 20 粒 × 5 卡 = 100 粒，左右两侧随机发散，颜色对应 5 卡真实等级）+ 随机 1~3 张卡音效叠加播放（`0.10~0.20s` 错峰延迟）；已永久隐藏 `#gestureHint` 说明文字；开发版保留 `#devShakeInspector` 核查面板（正式构建自动隐藏）。
5. **卡包盒、老板彩蛋与多包实景舞台体验一致性规范**：
   - **卡包盒（`#packBoxTray`）**：累计签到 3 天开放，各 IP 槽位独立（初始 2 包，上限 5 包，通过极稀有「典藏扩盒令」单选 IP 扩容）；反复切换/摇包触发老板催促气泡（向上渐显/渐隐动画），抽卡完成后老板会根据结果给出 6 档差异化反应；库存足够时支持卡盒多选连拆。
   - **多包连抽与五连抽必须与单包保持 100% WebGL 视觉一致性**：**严禁使用廉价静态 CSS 假卡包或静态假卡背替代**；多包排布必须复用原生 WebGL `FoilPackRenderer`，主舞台待翻叠放卡堆必须复用原生 WebGL `Card3DView`（完整保留原版动态卡背、悬念光晕、3D 翻转与全息着色器）；一次爆包后 **等级 I（`common`）与等级 II（`rare`）** 卡片均沿弧线自动飞入旁侧卡池 `#stageCardPool`，等级 III（`holo`）及以上高阶卡叠放主舞台，支持点击下一张或直接用手指/鼠标拖入卡池（拖拽时切换至最高层级 `z-index: 68` 代理卡确保永不被卡池压住）。
6. **逻辑与概率不变量**：
   - `gacha.js` 五槽概率已通过 20,000 次蒙特卡洛验证并严格对齐图鉴公示；后悔卡原子回滚禁止用于欧皇全闪包与开发免费包；`syncBoxSlotsWithPityAndWish()` 保证卡盒预生成包与保底/心愿单状态一致。

---

## 6. 外部原始素材与参考资产目录

- **原始图片/视频素材库**：`D:\AI-coding\draw-pack-flo\pic-download\asset\`
  - 已导入：`sousou no frieren\`（全部 38 独特原画）、`Jujutsu Kaisen\`（18 图 + 1 MP4）、`kimetsu no yaiba\`（33 图 + 1 MP4）
  - 尚未使用（可用于后续新增卡包）：`chainsaw man\`（4 张）、`Gintama\`（4 张）、`fav\`（含 1 张 29MB 高清芙莉莲原画）
- **边框特效参考视频**：`D:\AI-coding\draw-pack-flo\exp\share_d1b97247e5a7729c49f8ed7a5bfc8bd01797608207728.mp4`

---

## 7. 后续迭代待办（按优先级）

1. **素材品质持续升级**：
   - 将 V/VI 阶角色占位日语语音（`public/assets/audio/voices/*.mp3`）逐步替换为真实动漫声优原声切片；
   - 为「葬送的芙莉莲 · S01」替换 2 张占位 GIF LIVE 卡为高清 MP4 视频卡；
   - 扩充 `chainsaw man`（电锯人）、`Gintama`（银魂）等新 IP 卡包并复用 `scripts/prepare-all-packs.py` 入库。
2. **线上部署与实体 NFC 联调（待用户备齐域名/服务器）**：
   - 将 `dist/` 静态产物与 PocketBase 一起部署至轻量云服务器并配置 HTTPS 域名；
   - 写入 `https://<your-domain>/?nfc=1` 到实体 NFC 芯片，实机测试 iOS/Android 手机触碰唤起、跨设备云存档同步与 PWA 添加到主屏幕。
3. **赠礼个性化定制**：
   - 定制赠礼纪念信笺文案（替换成送给特定朋友的专属祝福语）。

---

## 8. 新对话开场推荐提示词（直接复制使用）

```text
请先阅读项目根目录下的 docs/PROJECT_HANDOFF.md 了解完整架构、当前进度与既定设计规范，检查 git status 后确认本地预览环境（Vite 4180 + PocketBase 8090），然后我们继续在这个项目上进行下一步迭代：[填写你的新需求]
```
