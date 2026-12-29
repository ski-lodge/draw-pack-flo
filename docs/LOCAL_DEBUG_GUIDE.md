# PRISM 双仓库本地全链路联调指南（Windows PowerShell）

本文档用于在你本地 Windows 电脑上同时启动并联调两个仓库：

| 仓库 | 本地路径 | 推荐分支 | 本地监听地址 | 职责 |
| :--- | :--- | :--- | :--- | :--- |
| **后端 + 运营后台（`prism-admin`）** | `D:\AI-coding\draw-pack-flo\project-admin` | `main` | PocketBase：`http://127.0.0.1:8090`<br>运营后台：`http://127.0.0.1:5178` | 数据库、严格白名单 `bootstrap`、邮件/兑换码核销接口、9 大后台管理页面 |
| **游戏前端（`draw-pack-flo`）** | `D:\AI-coding\draw-pack-flo\project` | `feat/prism-admin-integration` | 游戏前端：`http://127.0.0.1:4180` | PixiJS 抽卡台、图鉴、工坊、邮件信箱、移动端 `402×740` 体验 |

> **为什么本地调试不需要折腾跨域？**  
> `project\vite.config.js`（4180）与 `project-admin\admin-web\vite.config.ts`（5178）都已内置 `/api` 与 `/_` 反向代理至 `http://127.0.0.1:8090`。  
> 因此只要先启动 `8090` 端口的 PocketBase，再分别启动 `5178` 和 `4180`，前后端自动同源直连，**零跨域报错**。

---

## 一、首次环境准备（仅需做一次）

### 1. 确认两个仓库都处于最新代码分支
在 PowerShell 中分别同步最新代码：

```powershell
# 1) 同步后端与运营后台仓库
cd D:\AI-coding\draw-pack-flo\project-admin
git fetch origin
git checkout main
git pull

# 2) 同步游戏前端对接分支
cd D:\AI-coding\draw-pack-flo\project
git fetch origin
git checkout feat/prism-admin-integration
git pull
```

### 2. 下载 PocketBase v0.40.6 Windows 可执行文件（关键：版本必须为 v0.23+ / v0.40.6）
> ⚠️ **不要**复用旧版 PocketBase v0.22 及以下版本！`prism-admin` 使用了新版 `_superusers` 集合与 JSVM 事务钩子，必须使用 **v0.40.6**（与阿里云 Docker 镜像版本完全一致）。

1. 下载地址（任选其一）：
   - 官方直链：`https://github.com/pocketbase/pocketbase/releases/download/v0.40.6/pocketbase_0.40.6_windows_amd64.zip`
   - 若国内下载慢，可用加速镜像：`https://gh-proxy.com/https://github.com/pocketbase/pocketbase/releases/download/v0.40.6/pocketbase_0.40.6_windows_amd64.zip`
2. 解压出 `pocketbase.exe`，放到：
   ```text
   D:\AI-coding\draw-pack-flo\project-admin\backend\bin\pocketbase.exe
   ```
   （`backend/bin/` 已加入 `.gitignore`，不会被 Git 提交。）

> **PowerShell 一键下载解压命令（可选）：**
> ```powershell
> New-Item -ItemType Directory -Force -Path D:\AI-coding\draw-pack-flo\project-admin\backend\bin | Out-Null
> Invoke-WebRequest -Uri "https://github.com/pocketbase/pocketbase/releases/download/v0.40.6/pocketbase_0.40.6_windows_amd64.zip" -OutFile "$env:TEMP\pb.zip"
> Expand-Archive -Path "$env:TEMP\pb.zip" -DestinationPath D:\AI-coding\draw-pack-flo\project-admin\backend\bin -Force
> Remove-Item "$env:TEMP\pb.zip" -Force
> D:\AI-coding\draw-pack-flo\project-admin\backend\bin\pocketbase.exe --version
> ```

### 3. 安装两个前端的 npm 依赖（Node.js 22+）
```powershell
# 安装运营后台前端依赖
cd D:\AI-coding\draw-pack-flo\project-admin\admin-web
npm ci

# 安装游戏前端依赖
cd D:\AI-coding\draw-pack-flo\project
npm ci
```

### 4. 初始化本地 PocketBase 数据库与超级管理员账号
```powershell
cd D:\AI-coding\draw-pack-flo\project-admin

# 1) 执行全部数据库表迁移（含 profiles / lucky_shares / 后台 10 张新表 / 内置测试玩家 admin）
.\backend\bin\pocketbase.exe migrate up `
  --dir=.\pb_data `
  --migrationsDir=.\backend\pb_migrations

# 2) 创建本地后台超级管理员账号（邮箱和密码可自行修改）
.\backend\bin\pocketbase.exe superuser upsert admin@prism.local prism123456 `
  --dir=.\pb_data `
  --migrationsDir=.\backend\pb_migrations
```

---

## 二、日常联调启动步骤（开 3 个 PowerShell 窗口）

### 窗口 1：启动 PocketBase 后端（端口 `8090`）
```powershell
cd D:\AI-coding\draw-pack-flo\project-admin
.\backend\bin\pocketbase.exe serve `
  --http=127.0.0.1:8090 `
  --dir=.\pb_data `
  --migrationsDir=.\backend\pb_migrations `
  --hooksDir=.\backend\pb_hooks `
  --origins="http://127.0.0.1:4180,http://localhost:4180,http://127.0.0.1:5178,http://localhost:5178"
```
看到以下输出即启动成功：
```text
Server started at http://127.0.0.1:8090
├─ REST API:  http://127.0.0.1:8090/api/
└─ Dashboard: http://127.0.0.1:8090/_/
```
> 提示：开发期不加 `--dev=false` 可以保留 SQL/请求日志方便排障；修改 `backend/pb_hooks/` 下的 JS 后 PocketBase 会自动热重载。

### 窗口 2：启动 PRISM 运营后台前端（端口 `5178`）
```powershell
cd D:\AI-coding\draw-pack-flo\project-admin\admin-web
npm run dev
```
浏览器打开 **`http://127.0.0.1:5178/`**：
1. 输入刚创建的超管账号：`admin@prism.local` / `prism123456`（后端地址保持默认 `http://127.0.0.1:5178`，会自动通过 Vite 代理到 `8090`）。
2. 首次登录后在 **「运营总览」** 点击 **「一键导入默认数据」**，1 秒导入 3 大 IP、3 卡包、93 张卡、6 阶稀有度、100 支手札与 8 类道具。

### 窗口 3：启动 PRISM 游戏前端（端口 `4180`）
```powershell
cd D:\AI-coding\draw-pack-flo\project
npm run dev
```
> 确保 `D:\AI-coding\draw-pack-flo\project\.env.local` **不存在**，或其中 `VITE_POCKETBASE_URL=` 留空（这样会自动走 `vite.config.js` 的 `/api` 代理直连 `8090`）。

浏览器打开 **`http://127.0.0.1:4180/`**，按 `F12` → `Ctrl+Shift+M` 切换手机模拟器并选择自定义尺寸 **`402 × 740`** 即可按真实移动端规范联调！

---

## 三、推荐完整联调验证清单（从零跑通核心闭环）

启动完 3 个窗口并完成后台「一键导入默认数据」后，按以下顺序测试即可验证所有前后端联动：

1. **验证严格卡包白名单（游客态）**
   - 在游戏端 `http://127.0.0.1:4180/` 点击左上角卡包切换 → 打开「卡包展馆」。
   - 预期：默认仅显示 **1 个卡包**（`S01 · 旅途典藏包`），`J01` 与 `K01` 被服务端白名单严格过滤。
2. **验证中文账号注册/登录与云存档同步**
   - 方式 A：在后台 `http://127.0.0.1:5178/` → **「玩家账号」** → **「新建玩家」**（如用户名 `阿星`、密码 `123456`，仅勾选 `frieren-s01`）。
   - 方式 B：直接在游戏端「我的」→「登录同步」自主注册新账号（会自动赋予默认白名单卡包）。
   - 也可用内置测试账号 `admin` / `112233` 登录（默认已开放全部 3 个卡包）。
3. **验证邮件系统 + 道具发放 + 随邮件解锁卡包白名单**
   - 在后台进入 **「邮件系统」** → **「发送新邮件」**：
     - 标题填：`本地联调大礼包`
     - 范围选：全服玩家（或定向选刚创建的玩家）
     - 附件填：`补充包 3`、`星尘 200`、`心愿定轨符 1`，并勾选 **「随邮件解锁卡包：J01 · 领域展开典藏包」**，可选再附赠 1 张指定卡（如 `jjk-live-yuji-divergent` + `棱镜星尘`）
     - 点击「确认发送邮件」。
   - 回到游戏端刷新页面（或在「我的」→「邮件信箱」点右上角刷新图标）：
     - 预期：顶部弹出纯中文推送提醒，「我的」底部导航、大厅右侧信箱图标和「我的」信箱行均显示红点角标；
     - 点进 **「邮件信箱」** → 点击 **「领取附件」**；
     - 预期：立即弹出中文领取结果提示、星尘和卡包实时增加，再次打开「卡包展馆」，**`J01 · 领域展开典藏包` 已实时解锁出现**，而未授权的 `K01` 仍保持隐藏！
4. **验证后台改档 & 一键快照回滚**
   - 在后台 **「玩家账号」** 点击该玩家的 **「全部数据」**，修改星尘或补充包数量后点击 **「保存存档（自动备份快照）」**。
   - 切到 **「历史快照」** 标签可看到自动留存的修改前版本，点击 **「回滚到此版本」** 即可还原。
5. **验证动态配置热生效（稀有度 / 道具 / 手札 / 停用账号）**
   - 在后台 **「等级与活动」** 修改大保底或星尘转化，点 **「模拟连抽 100 包」** 立即验算出货手感，或开启 **「限时活动增益」** 后刷新游戏端，顶栏将自动亮起限时增益角标。
   - 在后台将测试玩家状态改为 **「停用」**，游戏端刷新或重新登录会被 `403 ACCOUNT_BANNED` 拦截并退出。
6. **验证 v2 运营增强闭环（裁剪压缩 / 礼盒二维码 / 店老板彩蛋 / 一键备份）**
   - 在 **「卡包与卡牌」** 上传一张非 `9:16` 图片，自动弹出交互式裁剪/旋转编辑器，确认后自动压制为高清 WebP + 缩略图；在 **「IP 系列」** 可上传专属大厅 BGM。
   - 在 **「兑换码/礼盒」** 生成兑换码（如 `GIFT2026` 并勾选解锁卡包），点击 **「二维码」** 生成带 `?redeem=CODE` 的实体礼盒直领二维码；在游戏端「我的 → 礼盒兑换码」或直接访问 `?redeem=GIFT2026` 即可一键核销领奖。
   - 在 **「店老板与日志」** 新增定向个人彩蛋并切到 **「后台操作审计日志」** 查看全部变更留痕；在 **「运营总览」** 可一键执行 **「全站健康体检」** 与 **「全站备份下载」**（ZIP 快照）。

---

## 四、进阶调试场景

### 场景 A：本地模拟「阶段一：Cloud Run 跨域连阿里云后端」
如果你想在本地专门验证**跨域（CORS）+ 独立后端地址**模式（不走 Vite `/api` 代理）：
1. 在 `D:\AI-coding\draw-pack-flo\project\.env.local` 中写入：
   ```dotenv
   VITE_POCKETBASE_URL=http://127.0.0.1:8090
   ```
2. 重启窗口 3 的 `npm run dev`（或执行 `npm run build && PORT=4199 node server/static-server.mjs`）。
3. 确保窗口 1 PocketBase 的 `--origins` 包含当前游戏前端地址（如 `http://127.0.0.1:4180,http://127.0.0.1:4199`）。
4. 此时在浏览器 Network 面板可看到所有 `/api/prism/bootstrap`、`/api/prism/mails` 与 `/api/files/...` 均直接跨域请求 `127.0.0.1:8090`。
5. 联调结束后记得删除 `.env.local` 或清空 `VITE_POCKETBASE_URL`，以免影响后续同域打包。

### 场景 B：局域网手机真机调试（同一 Wi-Fi 下用手机访问电脑）
1. 在 PowerShell 运行 `ipconfig` 查看电脑局域网 IP（例如 `192.168.1.25`）。
2. 启动 PocketBase 监听 `0.0.0.0:8090`（放行该 IP Origin）：
   ```powershell
   cd D:\AI-coding\draw-pack-flo\project-admin
   .\backend\bin\pocketbase.exe serve `
     --http=0.0.0.0:8090 `
     --dir=.\pb_data `
     --migrationsDir=.\backend\pb_migrations `
     --hooksDir=.\backend\pb_hooks `
     --origins="*"
   ```
3. 启动游戏前端监听 `0.0.0.0:4180`：
   ```powershell
   cd D:\AI-coding\draw-pack-flo\project
   npx vite --host 0.0.0.0 --port 4180
   ```
4. 手机连接同一 Wi-Fi 后浏览器访问 `http://192.168.1.25:4180/` 即可真机测试（注意：iOS 体感摇包传感器需 HTTPS，HTTP 下可正常测试抽卡、图鉴、白名单与邮件信箱）。

### 场景 C：使用 Docker Desktop 本地一键起后端（免下载 pocketbase.exe）
如果你电脑已装 Docker Desktop，也可以直接在 `project-admin` 根目录用容器启动后端（包含编译后的运营后台 `/admin/`）：
```powershell
cd D:\AI-coding\draw-pack-flo\project-admin
Copy-Item .env.example .env
# 编辑 .env，将 PRISM_DOMAIN 改为 :80，PB_ORIGINS 加上 http://127.0.0.1:4180
docker compose up -d --build
```
启动后访问 `http://127.0.0.1/admin/` 登录运营后台，并在 `project\.env.local` 设置 `VITE_POCKETBASE_URL=http://127.0.0.1` 即可联调。

---

## 五、常见问题排查（Windows 高频坑）

| 现象 | 原因 | 解决方法 |
| :--- | :--- | :--- |
| 后台登录提示 `404` 或 `Failed to authenticate` | 使用了旧版 PocketBase（< v0.23）或未执行 `superuser upsert` | 运行 `.\backend\bin\pocketbase.exe --version` 确认为 `0.40.6`，重新执行本文第 1.4 节两条初始化命令 |
| 游戏端一直显示旧版界面或旧缓存资源 | 浏览器注册了旧端口的 `sw.js` Service Worker 缓存 | Chrome DevTools (`F12`) → **Application → Storage → Clear site data**（或直接开无痕窗口访问） |
| 窗口 1 提示 `bind: Only one usage of each socket address` | `8090` 端口被上次残留的 `pocketbase.exe` 占用 | PowerShell 执行 `Get-Process pocketbase -ErrorAction SilentlyContinue \| Stop-Process -Force` 后重启 |
| 后台点「一键导入默认数据」报找不到 `prism-seed-data.json` | 启动 `pocketbase.exe` 时当前工作目录不对或 `--hooksDir` 路径写错 | 确认先 `cd D:\AI-coding\draw-pack-flo\project-admin`，再使用相对路径 `--hooksDir=.\backend\pb_hooks` 启动 |
| 想彻底清空本地测试数据库重来 | 本地测试脏数据太多 | 先停止窗口 1 的 PocketBase，删除 `D:\AI-coding\draw-pack-flo\project-admin\pb_data` 文件夹，再重新执行第 1.4 节 `migrate up` 与 `superuser upsert` 即可 |
| 游戏前端登录 `admin / 112233` 看不到邮件 | 后端 `8090` 没启动，游戏自动降级为了本地演示版 `admin` | 确保窗口 1 PocketBase 正在运行，退出 `admin` 后重新登录即可接入云端 `admin` 并同步邮件 |
