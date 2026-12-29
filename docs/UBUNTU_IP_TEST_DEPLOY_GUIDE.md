# 阿里云轻量服务器（Ubuntu 24.04 · 未备案无域名）实测部署保姆级指南

> **适用场景**：阿里云轻量应用服务器、系统镜像 **Ubuntu 24.04**、**尚未备案 / 暂无域名**、希望先把 **游戏前台（`draw-pack-flo`）+ 运营后台（`prism-admin`）** 一起部署上去做公网实测。  
> **阅读前提**：无需任何服务器或后端基础，按本文从第 1 步到第 7 步逐条复制命令即可跑通。

---

## 一、先给结论：完全可以！推荐「零 Docker 单文件三合一」方案

**不需要安装 Docker、不需要安装 Nginx/Caddy、不需要在服务器上安装 Node.js！**

本项目后端核心是开源单文件程序 **PocketBase v0.40.6**，它本身自带网页服务器，只需 **1 个程序 + 1 个端口（`8080`）**，就能同时把 4 个入口全部托管起来，而且**同域名同端口，零跨域报错**：

| 访问地址（把 `你的公网IP` 换成阿里云实例 IP） | 对应功能 |
| --- | --- |
| `http://你的公网IP:8080/` | **PRISM 游戏前台**（抽卡、图鉴、3D 展台、藏友展馆） |
| `http://你的公网IP:8080/admin/` | **PRISM 运营后台**（卡包/卡牌/兑换码/邮件/玩家/开关；访问 `/admin` 会自动 301 跳转到 `/admin/`） |
| `http://你的公网IP:8080/_/` | **PocketBase 底层控制台**（数据库表查看、手动备份下载） |
| `http://你的公网IP:8080/api/health` | **健康检查接口**（看到 `API is healthy.` 即表示启动成功） |

> ℹ️ **已实测验证**：以上 `/opt/prism/` 单文件三合一目录结构已在本机 PocketBase v0.40.6 下完整跑通（`/`、`/admin`、`/admin/`、`/admin/assets/*`、`/api/health`、`/api/prism/bootstrap`、`/_/` 及一键导入默认数据 `/api/prism/admin/seed` 全部返回正常）。

### 为什么实测用 `8080` 端口而不是 `80` / `443`？
- 中国内地未备案的服务器，用 `80` / `443` 端口对外提供网页访问容易被运营商或防火墙拦截。
- **实测阶段使用 `8080` 端口**可以绕开 80/443 限制，直接用手机流量或 Wi-Fi 打开 `http://你的公网IP:8080/` 体验。
- 后续如果准备正式长期对外开放，再完成域名备案并按本文末尾第 6 节无缝升级为 HTTPS 域名访问。

### 裸 IP（`http://`）实测时，哪些功能正常、哪些受浏览器限制？
- **✅ 95%+ 核心功能完全正常**：3D 全息卡面、开包动画与音效、品相鉴定 2.0（数字黑金标 / 五档品相 / 养护 / 大师精修）、亚克力鉴卡海报（PNG 下载）、账号注册登录与云端存档同步、邮件收发与领奖、兑换码核销、严格卡包白名单、藏友展馆「沾欧气」、8 位口令「帮好友擦擦卡」、4 项趣味榜单、NFC 链接参数测试（`http://你的公网IP:8080/?src=nfc`）。
- **⚠️ 3 个浏览器安全限制（纯 `http://` 正常现象，上 HTTPS 域名后自动恢复）**：
  1. **PWA 安装到桌面 & Service Worker 离线缓存**：现代浏览器规定仅在 `https://` 下启用（实测期间每次打开会直接从服务器拉取素材，稍慢一点但不影响功能）。
  2. **iOS Safari 体感摇手机验包**：苹果要求 `https://` 才能申请陀螺仪传感器权限（可先用界面上的点按按钮体验摇包）。
  3. **部分手机浏览器的「一键复制口令」按钮**：在 `http://` 下可能静默失败，直接长按选中弹窗里显示的 8 位口令（如 `PR7A9K2M`）手动复制即可。

---

## 二、服务器目录地图（最重要，先看懂这张图）

我们在服务器上统一把所有东西放在 **`/opt/prism/`** 这一个总目录里，整齐好找、不怕删错系统文件：

```text
/opt/prism/
├── pocketbase               # PocketBase v0.40.6 Linux 可执行主程序
├── uploads/                 # 临时存放你上传的 3 个 ZIP 压缩包（解压完可删）
├── backend/                 # ← 来自本地 D:\AI-coding\draw-pack-flo\project-admin\backend\
│   ├── pb_migrations/       #   数据库表结构脚本
│   ├── pb_hooks/            #   后端接口逻辑（白名单、邮件、兑换码、社交展馆等）
│   └── seed/                #   默认游戏数据（prism-seed-data.json，含 3 IP 93 卡）
├── pb_public/               # ← 来自本地 D:\AI-coding\draw-pack-flo\project\dist\ 里面的全部内容
│   ├── index.html           #   游戏前台入口页面（必须直接在这里，不能多套一层 dist/！）
│   ├── assets/              #   游戏 JS/CSS/字体/卡图/音频
│   └── admin/               # ← 来自本地 D:\AI-coding\draw-pack-flo\project-admin\admin-web\dist\ 里面的全部内容
│       ├── index.html       #   运营后台入口页面
│       └── assets/          #   运营后台 JS/CSS
└── pb_data/                 # 自动生成！存放全部玩家存档、上传的卡图/BGM、后台配置
                             # ⚠️ 极其重要：以后更新代码绝对不要删除 pb_data/！
```

---

## 三、保姆级 7 步部署流程

### 第 1 步：在阿里云控制台放行 `TCP 8080` 端口

> 很多人部署完打不开网页，90% 都是忘了这一步。

1. 登录 **阿里云控制台** → 搜索并进入 **轻量应用服务器**。
2. 点击你的 Ubuntu 24.04 实例进入详情页。
3. 左侧菜单点击 **防火墙**（或「安全」→「防火墙」）。
4. 点击 **添加规则**：
   - 应用类型：`自定义`
   - 协议：`TCP`
   - 端口范围：`8080`
   - 备注：`PRISM 实测`
5. 点击 **确定** 保存。同时记下页面上显示的 **公网 IP**（下文都写作 `你的公网IP`）。

---

### 第 2 步：在你的 Windows 电脑上打包成品并压成 3 个 ZIP

在电脑上打开 **PowerShell**，先确保两个项目都切到了最新分支 **`feat/grading-social-v2`** 并拉取最新代码，然后编译成成品并压缩。

> ⚠️ **关键提醒**：这次前台和后台在同一个地址、同一个端口运行，所以 **`draw-pack-flo` 打包时千万不要配置 `VITE_POCKETBASE_URL`**（如果有 `.env.local` 写了 `VITE_POCKETBASE_URL=...`，请先暂时改名或删掉那一行），留空就会自动连当前访问的 `http://你的公网IP:8080`！

复制下面整段命令到 Windows PowerShell 分段执行：

```powershell
# 1) 更新并打包游戏前台（draw-pack-flo）
cd D:\AI-coding\draw-pack-flo\project
git fetch origin
git checkout feat/grading-social-v2
git pull origin feat/grading-social-v2

# 若之前建过 .env.local 且里面有 VITE_POCKETBASE_URL，先确认是否需要注释掉
if (Test-Path .env.local) { Get-Content .env.local }

npm ci
npm run build

# 2) 更新并打包运营后台前端（prism-admin/admin-web）
cd D:\AI-coding\draw-pack-flo\project-admin
git fetch origin
git checkout feat/grading-social-v2
git pull origin feat/grading-social-v2

cd admin-web
npm ci
npm run build

# 3) 在 D:\AI-coding\draw-pack-flo\deploy-zips 下生成 3 个待上传压缩包
$out = "D:\AI-coding\draw-pack-flo\deploy-zips"
New-Item -ItemType Directory -Force -Path $out | Out-Null
Remove-Item -Force "$out\*.zip" -ErrorAction SilentlyContinue

# 注意：使用 dist\* 而不是 dist，避免解压后多套一层 dist/ 目录
Compress-Archive -Path "D:\AI-coding\draw-pack-flo\project\dist\*" -DestinationPath "$out\game-dist.zip" -Force
Compress-Archive -Path "D:\AI-coding\draw-pack-flo\project-admin\admin-web\dist\*" -DestinationPath "$out\admin-dist.zip" -Force
Compress-Archive -Path "D:\AI-coding\draw-pack-flo\project-admin\backend\*" -DestinationPath "$out\backend.zip" -Force

Get-ChildItem $out
```

执行完成后，打开 `D:\AI-coding\draw-pack-flo\deploy-zips\` 应该能看到 3 个文件：
- `game-dist.zip`（体积最大，包含游戏全部卡图、音频、前端代码）
- `admin-dist.zip`（很小，运营后台页面）
- `backend.zip`（很小，后端数据库脚本与默认种子数据）

---

### 第 3 步：连接 Ubuntu 24.04 服务器并准备目录

**怎么连上服务器（二选一）**：
- **最简单（无需装软件）**：在阿里云轻量服务器详情页直接点右上角 **远程连接** → 选 **Workbench 远程连接**，登录进黑底白字的命令行窗口（Workbench 左上角自带「文件管理」，可以直接拖拽上传文件！）。
- **常用图形工具（更适合传大文件）**：在 Windows 安装 **FinalShell** 或 **WinSCP**，用 SSH 连接（IP：公网 IP、端口：`22`、用户名：`root` 或你设置的密码）。

连上服务器后，复制下面命令安装基础解压工具、创建目录并把目录权限交给当前登录用户：

```bash
sudo apt update && sudo apt install -y unzip curl
sudo mkdir -p /opt/prism/uploads /opt/prism/backend /opt/prism/pb_public/admin /opt/prism/pb_data
sudo chown -R $USER:$USER /opt/prism

# 查看当前登录用户名（如 ubuntu / admin）与 CPU 架构（大多数阿里云轻量服务器输出 x86_64）
whoami && uname -m
```

> 💡 **新手必看（防 `Permission denied` 报错）**：
> - 阿里云 Ubuntu 24.04 默认常以普通用户（如 `ubuntu` / `admin`）登录，直接往 `/opt/` 建目录会报 `Permission denied`；执行 `sudo chown -R $USER:$USER /opt/prism` 后，第 4、5 步通过图形工具、SFTP 或 `scp` 上传/解压到 `/opt/prism/` 都不会再报错。
> - 输入 `sudo` 密码时，**Linux 屏幕上不会显示任何星号或字符，这是正常安全机制，输完直接按回车即可**。
> - 记下 `whoami` 输出的用户名，第 5 步如果用 `scp` 上传会用到。

---

### 第 4 步：把 PocketBase v0.40.6 主程序放进 `/opt/prism/`

**方式 A（先试试在服务器直接命令行下载，使用国内加速镜像）**：

```bash
cd /opt/prism

# 如果第 3 步 uname -m 输出的是 x86_64（绝大多数都是这个）：
curl -fL --retry 3 \
  "https://gh-proxy.com/https://github.com/pocketbase/pocketbase/releases/download/v0.40.6/pocketbase_0.40.6_linux_amd64.zip" \
  -o /opt/prism/uploads/pb.zip

# （只有当 uname -m 输出 aarch64 时，才改用下面这条代替上面那条：）
# curl -fL --retry 3 "https://gh-proxy.com/https://github.com/pocketbase/pocketbase/releases/download/v0.40.6/pocketbase_0.40.6_linux_arm64.zip" -o /opt/prism/uploads/pb.zip

unzip -o /opt/prism/uploads/pb.zip pocketbase -d /opt/prism/
chmod +x /opt/prism/pocketbase
/opt/prism/pocketbase --version
```

> 看到输出 `pocketbase version 0.40.6` 就成功了！

**方式 B（如果服务器下载慢或报错，用你电脑浏览器下载后上传）**：
1. 在 Windows 浏览器打开：`https://github.com/pocketbase/pocketbase/releases/tag/v0.40.6`
2. 下载 **`pocketbase_0.40.6_linux_amd64.zip`**（如果 `uname -m` 是 `aarch64` 则下 `arm64` 版）。
3. 把它上传到服务器 **`/opt/prism/uploads/`** 并改名为 `pb.zip`，然后执行上面最后 3 行 `unzip` / `chmod` / `--version` 命令。

---

### 第 5 步：上传 3 个 ZIP 到服务器并解压到位

**上传方式（二选一）**：
- **图形化拖拽上传（推荐纯小白）**：打开 Workbench 文件管理（或 FinalShell / WinSCP 右侧文件栏），进入 `/opt/prism/uploads/`，把 `D:\AI-coding\draw-pack-flo\deploy-zips\` 里的 `game-dist.zip`、`admin-dist.zip`、`backend.zip` 拖进去。
- **Windows PowerShell 命令行上传（`scp`）**：在你的 Windows PowerShell 里执行（把 `你的用户名` 换成第 3 步 `whoami` 的输出，如 `ubuntu` 或 `root`，把 `你的公网IP` 换掉，按提示输入服务器密码）：
  ```powershell
  scp D:\AI-coding\draw-pack-flo\deploy-zips\*.zip 你的用户名@你的公网IP:/opt/prism/uploads/
  ```

上传完毕后，回到 **服务器终端** 复制执行下面整段命令一键解压并检查：

```bash
# 1) 清空旧的前端与后端脚本目录（注意：绝不碰 /opt/prism/pb_data！）
rm -rf /opt/prism/backend/* /opt/prism/pb_public/*
mkdir -p /opt/prism/pb_public/admin

# 2) 解压到对应目录
unzip -o /opt/prism/uploads/backend.zip -d /opt/prism/backend/
unzip -o /opt/prism/uploads/game-dist.zip -d /opt/prism/pb_public/
unzip -o /opt/prism/uploads/admin-dist.zip -d /opt/prism/pb_public/admin/

# 3) 核对关键文件是否在正确位置（必须全部显示存在，不能报错！）
ls -la /opt/prism/pocketbase
ls -la /opt/prism/backend/seed/prism-seed-data.json
ls -la /opt/prism/pb_public/index.html
ls -la /opt/prism/pb_public/admin/index.html
```

> ✅ 核对要点：最后 4 行 `ls` 必须**一行都不报 `No such file or directory`**。如果报错，请翻到文末「排障 Q&A」第 2 条检查是不是多套了一层目录。

> ℹ️ **Windows 打包提示**：在部分 Windows PowerShell 版本中 `Compress-Archive` 生成的 ZIP 里路径分隔符可能是 `\`，如果 `unzip` 解压时报路径警告或文件平铺，建议在 Windows 里装好 7-Zip 或改用系统自带的 `tar -a -cf game-dist.zip *` 重新打包，再重新解压即可。

---

### 第 6 步：初始化数据库、创建管理员账号并配置开机自启

> 💡 **先切换到管理员身份**：因为下面需要写入 `/etc/systemd/system/prism.service` 并运行 `systemctl` / `ufw`，请先运行下面这一行切换到 `root`（看到命令行末尾从 `$` 变成 `#`），再整段复制运行后面的初始化命令：
> ```bash
> sudo -i
> ```

复制执行下面命令（**把 `换成你的后台邮箱` 和 `换成你的强密码_至少10位` 改成你自己记得住的账号密码**，这是用来登录 `/admin/` 运营后台的超级管理员账号，和游戏里测试玩家账号 `admin / 112233` 不是同一个！）：

```bash
# 1) 执行数据库迁移（创建全部表结构）
/opt/prism/pocketbase migrate up \
  --dir=/opt/prism/pb_data \
  --migrationsDir=/opt/prism/backend/pb_migrations \
  --hooksDir=/opt/prism/backend/pb_hooks

# 2) 创建后台超级管理员账号（密码至少 10 位）
/opt/prism/pocketbase superuser upsert "换成你的后台邮箱" "换成你的强密码_至少10位" \
  --dir=/opt/prism/pb_data \
  --migrationsDir=/opt/prism/backend/pb_migrations \
  --hooksDir=/opt/prism/backend/pb_hooks

# 3) 写入 systemd 系统服务配置（关掉 SSH 窗口后继续后台运行，服务器重启自动拉起）
cat >/etc/systemd/system/prism.service <<'EOF'
[Unit]
Description=PRISM Game & Admin Server (PocketBase)
After=network.target

[Service]
Type=simple
WorkingDirectory=/opt/prism
ExecStart=/opt/prism/pocketbase serve \
  --http=0.0.0.0:8080 \
  --dir=/opt/prism/pb_data \
  --migrationsDir=/opt/prism/backend/pb_migrations \
  --hooksDir=/opt/prism/backend/pb_hooks \
  --publicDir=/opt/prism/pb_public \
  --origins=* \
  --dev=false \
  --hooksWatch=false
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF

# 4) 启用并启动服务
systemctl daemon-reload
systemctl enable --now prism

# 5) 查看运行状态与本机自检
systemctl status prism --no-pager -l
curl -s http://127.0.0.1:8080/api/health
echo ""

# 6) 如果系统开启了 Ubuntu 自带防火墙 ufw，也一并放行 8080
if command -v ufw >/dev/null 2>&1 && ufw status | grep -q "Status: active"; then
  ufw allow 8080/tcp
fi
```

如果 `curl` 返回 `{"message":"API is healthy.","code":200,"data":{}}`，恭喜你，服务器已经成功跑起来了！

---

### 第 7 步：导入默认游戏数据 & 手机端全链路实测

1. **先初始化运营后台数据（必做！）**：
   - 电脑浏览器打开 **`http://你的公网IP:8080/admin/`**（注意末尾最好带 `/`，且检查登录页「后端地址」是 `http://你的公网IP:8080`）。
   - 用第 6 步创建的超级管理员邮箱与密码登录。
   - 登录后在 **运营总览** 页面顶部，点击 **「一键导入默认数据」**。
   - 看到成功提示即表示 3 大 IP、3 个卡包、93 张全息卡、6 阶稀有度、100 支签语、8 类道具及全局开关全部入库！
2. **检查品相 2.0 与社交开关**：
   - 左侧点 **等级与活动**，确认「**启用典藏品相 2.0**」开关已开启（如需立刻测试，可临时将解锁模式改为「全员立即开放」，测完再改回「按账号进度自动解锁」）。
3. **打开手机浏览器实测游戏**：
   - 用手机浏览器（推荐 Safari / Chrome / Edge）访问 **`http://你的公网IP:8080/`**。
   - **快捷体验全功能**：底部「我的」→ 点击顶部账号卡 → 输入内置测试号 **`admin`** / **`112233`** 登录（或在「我的」点「演示五档品相」）。
   - **实测云端社交与严格白名单**：在手机无痕窗口或另一部手机注册 2 个普通账号（如 `测试A` / `测试B`），在后台 **玩家账号** 给他们勾选开放卡包，再测试：
     - 邮件发奖与白名单解锁
     - 礼盒兑换码核销
     - 藏友展馆 3 卡展柜、每日「沾欧气 👍」
     - 8 位口令「帮好友擦擦卡」

---

## 四、纯小白日常运维速查表

### 1. 常用控制命令（在服务器终端运行）

> 💡 若当前是普通用户（命令行末尾为 `$`），请在每条 `systemctl` / `journalctl` 前加上 `sudo`，或先执行一次 `sudo -i`。

```bash
# 查看是否在运行
systemctl status prism --no-pager

# 实时查看日志（按 Ctrl+C 退出查看，不会停服务）
journalctl -u prism -f -n 50

# 重启服务（更新后端 backend/ 后必须执行）
systemctl restart prism

# 停止服务
systemctl stop prism
```

### 2. 以后代码改了，怎么只更新其中一部分？（绝不丢玩家数据！）

> **铁律**：无论怎么更新，**永远不要删除 `/opt/prism/pb_data/`**！

- **只更新游戏前台**：本地重新 `npm run build` 并压缩 `game-dist.zip` 上传到 `/opt/prism/uploads/`，然后运行（**注意保留 `admin` 子目录！**）：
  ```bash
  rm -rf /opt/prism/pb_public/assets /opt/prism/pb_public/index.html /opt/prism/pb_public/sw.js /opt/prism/pb_public/manifest.webmanifest /opt/prism/pb_public/registerSW.js /opt/prism/pb_public/workbox-*.js /opt/prism/pb_public/icon.svg
  unzip -o /opt/prism/uploads/game-dist.zip -d /opt/prism/pb_public/
  ```
  > 刷新浏览器即可看到新版，不用重启服务。

- **只更新运营后台前端**：上传新的 `admin-dist.zip` 后运行：
  ```bash
  rm -rf /opt/prism/pb_public/admin/*
  unzip -o /opt/prism/uploads/admin-dist.zip -d /opt/prism/pb_public/admin/
  ```

- **更新了后端脚本（`backend/pb_hooks`、`pb_migrations` 或 `seed`）**：上传新的 `backend.zip` 后运行：
  ```bash
  rm -rf /opt/prism/backend/*
  unzip -o /opt/prism/uploads/backend.zip -d /opt/prism/backend/
  /opt/prism/pocketbase migrate up --dir=/opt/prism/pb_data --migrationsDir=/opt/prism/backend/pb_migrations --hooksDir=/opt/prism/backend/pb_hooks
  systemctl restart prism
  ```

### 3. 一键备份存档与素材（强烈建议测试重要数据前备份一次）
- **最省心（网页操作）**：在后台 **运营总览** 点击一键备份生成 ZIP 快照，或在 `http://你的公网IP:8080/_/` → **Settings → Backups** 下载备份 ZIP。
- **命令行备份**：
  ```bash
  tar -czf /opt/prism/uploads/pb_data_backup_$(date +%Y%m%d_%H%M).tar.gz -C /opt/prism pb_data
  ```
  生成后用 Workbench / WinSCP 把 `/opt/prism/uploads/pb_data_backup_*.tar.gz` 下载回电脑保存即可。

---

## 五、新手 7 大高频排障 Q&A

1. **执行 `mkdir`、上传文件或 `unzip` 时报 `Permission denied`**
   - 原因是当前登录的是普通用户（如 `ubuntu` / `admin`），没有系统目录权限。
   - **建目录/上传/解压报权限错误**：执行 `sudo mkdir -p /opt/prism/uploads /opt/prism/backend /opt/prism/pb_public/admin /opt/prism/pb_data && sudo chown -R $USER:$USER /opt/prism`（输入密码时屏幕不显示任何字符，输完直接回车）。
   - **写入 `/etc/systemd/system/prism.service` 或执行 `systemctl` 报权限错误**：先运行 `sudo -i` 切到 `root`（提示符变为 `#`）后再执行。
2. **浏览器打不开 `http://你的公网IP:8080/`，一直转圈或提示超时**
   - 先在服务器终端跑 `curl http://127.0.0.1:8080/api/health`：
     - 如果**本机也不通**：跑 `journalctl -u prism -n 40 --no-pager` 看报错原因（常见为路径填错或权限没加 `chmod +x`）。
     - 如果**本机通、外网不通**：99% 是 **阿里云控制台防火墙没放行 TCP 8080**（回看第 1 步），或 Ubuntu `ufw` 防火墙拦截（运行 `ufw allow 8080/tcp`）。
3. **访问 `/` 是 404，或打开 `/admin/` 显示的是游戏页面**
   - 检查解压有没有多套一层目录！执行 `ls /opt/prism/pb_public` 应该直接看到 `index.html`、`assets`、`admin`；如果看到的是一个 `dist` 文件夹，说明压缩时把文件夹本身也压进去了。重新按第 2 步使用 `dist\*` 压缩，或执行 `mv /opt/prism/pb_public/dist/* /opt/prism/pb_public/` 移出来即可。
4. **打开运营后台登录后提示「无法连接后端服务」**
   - 检查是不是之前在本地连过 `http://127.0.0.1:8090` 留下了浏览器缓存！在 `/admin/` 登录页点击切换/修改后端地址，清空或填成 `http://你的公网IP:8080`（**不带末尾斜杠、不带 `/admin`**）。
5. **点「一键导入默认数据」提示「未找到内置种子文件」**
   - 说明 `backend.zip` 解压目录不对，运行 `ls -la /opt/prism/backend/seed/prism-seed-data.json` 核实；确保路径精确等于 `/opt/prism/backend/seed/prism-seed-data.json`。
6. **新注册玩家进游戏提示「没有可用卡包」或只看到 1 个包**
   - 这是正常的安全策略（**严格卡包白名单**已开启）。去 `http://你的公网IP:8080/admin/` → **玩家账号** → 点该玩家的 **「权限/账号」** 勾选开放卡包保存，玩家刷新游戏即可看到。
7. **为什么 `http://` 下手机装不了桌面 PWA / iOS 摇不了手机？**
   - 这不是 Bug，是所有现代手机浏览器对非 HTTPS 网页的安全限制。等域名备案完毕升级成 HTTPS 后，这些能力会自动全部恢复正常。

---

## 六、未来备案完成、绑定域名升级 HTTPS 的无缝迁移路径

当你的域名备案通过并解析到这台服务器公网 IP 后，**所有测试期间的玩家存档、卡图、配置都会 100% 无损保留**：

1. 备份一份 `/opt/prism/pb_data/` 到电脑。
2. 参照配套后台仓库 `prism-admin` 内的 `docs/ALIYUN_DEPLOY_GUIDE.md` 启用 Caddy 自动 HTTPS（`80`/`443` 端口放行后，Caddy 会自动申请免费 Let's Encrypt 证书并续签）：
   - 若改用 Docker 方案：先 `systemctl disable --now prism`，再把 `/opt/prism/pb_data/` 复制到 `/opt/prism-admin/pb_data/`、把游戏 `dist/*` 放到 `/opt/prism-admin/deploy/game-dist/`，按 `ALIYUN_DEPLOY_GUIDE.md` 启动即可。
   - 升级到 `https://你的域名/` 后，所有手机浏览器都会自动开启 PWA 桌面安装、离线秒进缓存、iOS 体感摇包与一键复制口令。
