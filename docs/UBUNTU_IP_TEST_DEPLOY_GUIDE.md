# 阿里云轻量服务器（Ubuntu 24.04 · 未备案无域名）实测部署与迁移保姆级手册

> **适用场景**：阿里云轻量应用服务器、系统镜像 **Ubuntu 24.04**、**尚未备案 / 暂无域名**、希望把 **游戏前台（`draw-pack-flo`）+ 运营后台（`prism-admin`）** 部署上去做公网实测，并支持**本地一键打包 → 服务端一键更新 → 未来零丢档整机迁移**。  
> **阅读前提**：无需任何服务器或后端基础，按本文逐条复制命令即可跑通；后续更换电脑或迁移新服务器时，直接按**第 3 节（换电脑一键打包）**与**第 5 节（完整服务器迁移对照手册）**逐项核对即可。

---

## 一、先给结论：推荐「零 Docker 单文件三合一」方案

**不需要安装 Docker、不需要安装 Nginx/Caddy、不需要在服务器上安装 Node.js 或 Git！**

本项目后端核心是开源单文件程序 **PocketBase v0.40.6**，它自带网页服务器，只需 **1 个程序 + 1 个端口（`8080`）**，就能同时托管全部 4 个入口，而且**同域名同端口，零跨域报错**：

| 访问地址（把 `你的公网IP` 换成阿里云实例 IP） | 对应功能 |
| --- | --- |
| `http://你的公网IP:8080/` | **PRISM 游戏前台**（抽卡、图鉴、3D 展台、藏友展馆） |
| `http://你的公网IP:8080/admin/` | **PRISM 运营后台**（卡包/卡牌/兑换码/邮件/玩家/开关/台词；访问 `/admin` 会自动 301 跳转到 `/admin/`） |
| `http://你的公网IP:8080/_/` | **PocketBase 底层控制台**（数据库表查看、手动备份下载） |
| `http://你的公网IP:8080/api/health` | **健康检查接口**（看到 `API is healthy.` 即表示启动成功） |

> ℹ️ **已实测验证**：以上 `/opt/prism/` 单文件三合一目录结构已在本机 PocketBase v0.40.6 下完整跑通（`/`、`/admin`、`/admin/`、`/admin/assets/*`、`/api/health`、`/api/prism/bootstrap`、`/_/` 及一键导入默认数据 `/api/prism/admin/seed` 全部返回正常）。

### 为什么实测用 `8080` 端口而不是 `80` / `443`？
- 中国内地未备案的服务器，用 `80` / `443` 端口对外提供网页访问容易被运营商或防火墙拦截。
- **实测阶段使用 `8080` 端口**可以绕开 80/443 限制，直接用手机流量或 Wi-Fi 打开 `http://你的公网IP:8080/` 体验。
- 后续如果准备正式长期对外开放，再完成域名备案并按本文第 6 节无缝升级为 HTTPS 域名访问。

### 裸 IP（`http://`）实测时，哪些功能正常、哪些受浏览器限制？
- **✅ 95%+ 核心功能完全正常**：3D 全息卡面、开包动画与音效、品相鉴定 2.0（数字黑金标 / 五档品相 / 养护 / 大师精修）、亚克力鉴卡海报（PNG 下载）、账号注册登录与云端存档同步、邮件收发与领奖、兑换码核销、严格卡包白名单、藏友展馆「沾欧气」、8 位口令「帮好友擦擦卡」、4 项趣味榜单、NFC 链接参数测试（`http://你的公网IP:8080/?src=nfc`）。
- **⚠️ 3 个浏览器安全限制（纯 `http://` 正常现象，上 HTTPS 域名后自动恢复）**：
  1. **PWA 安装到桌面 & Service Worker 离线缓存**：现代浏览器规定仅在 `https://` 下启用（实测期间每次打开会直接从服务器拉取素材，稍慢一点但不影响功能）。
  2. **iOS Safari 体感摇手机验包**：苹果要求 `https://` 才能申请陀螺仪传感器权限（可先用界面上的点按按钮体验摇包）。
  3. **部分手机浏览器的「一键复制口令」按钮**：在 `http://` 下可能静默失败，直接长按选中弹窗里显示的 8 位口令（如 `PR7A9K2M`）手动复制即可。

---

## 二、服务器目录与系统文件地图（部署与迁移总览）

服务器上所有业务文件统一收拢在 **`/opt/prism/`**，外加 1 个系统自启服务配置文件 **`/etc/systemd/system/prism.service`**，整齐好找、迁移对照一目了然：

```text
/opt/prism/
├── pocketbase               # PocketBase v0.40.6 Linux 可执行主程序（需匹配服务器 CPU 架构 amd64/arm64）
├── deploy.sh                # 服务端一键解压发布脚本（自动预校验 → 停服 → 备份库 → 解压 → 迁移 → 启服 → 自检）
├── uploads/                 # 临时存放上传的 3 个 ZIP（game-dist.zip / admin-dist.zip / backend.zip，发布成功后自动清理）
├── backups/                 # 自动生成！每次 deploy.sh 发布前自动保存的 SQLite 数据库冷备快照（自动保留最近 5 份）
├── backend/                 # ← 来自 backend.zip（对应本地 project-admin\backend\）
│   ├── pb_migrations/       #   数据库表结构迁移脚本
│   ├── pb_hooks/            #   后端接口逻辑（白名单、邮件、兑换码、社交展馆、店老板台词等）
│   ├── seed/                #   默认游戏数据（prism-seed-data.json，含 3 IP 93 卡）
│   └── scripts/             #   辅助导出脚本
├── pb_public/               # ← 来自 game-dist.zip（对应本地 draw-pack-flo\dist\ 里面的全部内容）
│   ├── index.html           #   游戏前台入口页面（必须直接在这里，不能多套一层 dist/！）
│   ├── assets/              #   游戏 JS/CSS/字体/卡图/音频
│   └── admin/               # ← 来自 admin-dist.zip（对应本地 project-admin\admin-web\dist\ 里面的全部内容）
│       ├── index.html       #   运营后台入口页面
│       └── assets/          #   运营后台 JS/CSS
└── pb_data/                 # ⚠️【最高优先级核心数据】自动生成，迁移服务器时必须整目录冷备带走！
    ├── data.db              #   主数据库（所有玩家账号、存档、抽卡/保底、卡包/卡牌配置、邮件、兑换码、超管账号）
    ├── data.db-wal / -shm   #   SQLite 运行期事务日志（正常停服后会自动合并消失；绝对禁止只拷其中一个！）
    ├── auxiliary.db         #   请求日志数据库
    └── storage/             #   后台手动上传的所有卡图、封绘、音频、视频素材文件（迁移漏掉会裂图！）

/etc/systemd/system/prism.service   # systemd 后台托管与开机自启配置
```

> **铁律**：无论日常更新还是服务器迁移，**永远不要在未备份的情况下删除 `/opt/prism/pb_data/`**！

---

## 三、保姆级 7 步首次部署流程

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

### 第 2 步：在 Windows 电脑上一键拉取、编译并打包 3 个 ZIP

> ⚠️ **关键提醒**：前台和后台运行在同一个地址、同一个端口，所以 **`draw-pack-flo` 打包时千万不要配置 `VITE_POCKETBASE_URL`**（本地开发如果建过 `.env.local` 写了 `VITE_POCKETBASE_URL=http://127.0.0.1:8090`，请先注释或删掉），留空就会自动连当前访问的 `http://你的公网IP:8080`！

#### 方式 A（强烈推荐）：使用便携式单文件脚本 `一键拉取并打包.bat`

**本地目录结构**（例如 `C:\Users\lc\anicards\`，或换新电脑后任意新建的空目录如 `D:\anicards\`）：
```text
C:\Users\lc\anicards\
├── 一键拉取并打包.bat      # 双击即可完成全部拉取、编译与打包
├── draw-pack-flo\          # 自动创建并克隆/拉取游戏前台仓库（公开库）
├── project-admin\          # 自动创建并克隆/拉取运营后台仓库（私有库）
└── zippack\                # 自动创建并输出/覆盖 3 个成品压缩包
    ├── game-dist.zip
    ├── admin-dist.zip
    └── backend.zip
```

**脚本特性（支持零配置换新电脑）**：
1. **自动定位所在目录**：直接根据脚本自身位置确定根目录，换盘符或换电脑**不需要修改脚本里的任何路径**。
2. **空目录自动初始化**：换新电脑只需安装好 **Git** 与 **Node.js (LTS)**，新建一个空文件夹（如 `D:\anicards`），把 `一键拉取并打包.bat` 放进去双击即可：
   - 三个子文件夹不存在时会自动创建并自动 `git clone` 两个仓库（`ski-lodge/prism-admin` 为私有库，首次克隆会自动弹出 GitHub 浏览器登录授权一次即可）；
   - 三个子文件夹已存在时直接 `git fetch + checkout + pull`，不重复克隆。
3. **自动防错与加速**：
   - 自动扫描 `draw-pack-flo\.env*`，发现误配 `VITE_POCKETBASE_URL` 时立即红字报警中止，避免误把 `localhost` 发上公网；
   - 按 `package-lock.json` 的 SHA256 哈希智能判断是否需要重跑 `npm ci`，平时没改依赖时秒过，改了依赖自动重装；
   - 使用 Windows 系统自带 `tar.exe -a -cf` 打包（路径分隔符为标准 `/`，Linux `unzip` 零警告），自动覆盖 `zippack\` 内旧包，且自动剔除 `backend/pb_data`、`bin`、`pocketbase.exe` 等本地测试垃圾文件；
   - 无论成功还是报错末尾都会 `pause` 暂停，彻底避免双击闪退。

**一次性生成脚本命令**（在 Windows 打开 **PowerShell**，把第一行 `$RootDir` 改成你的实际目录，整段复制粘贴回车即可自动生成标准 Windows `CRLF` + UTF-8 无 BOM 格式的 `.bat`，**不要手动从浏览器复制文本另存为 `.bat`，容易混入 Unix `LF` 换行符导致双击闪退**）：

```powershell
$RootDir = "C:\Users\lc\anicards"
New-Item -ItemType Directory -Force -Path $RootDir | Out-Null

$batContent = @'
@echo off
setlocal
set "BAT_SELF=%~f0"
set "WORK_ROOT=%~dp0"
if "%WORK_ROOT:~-1%"=="\" set "WORK_ROOT=%WORK_ROOT:~0,-1%"
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$m='#__PS_'+'START__'; $t=[IO.File]::ReadAllText($env:BAT_SELF,[Text.UTF8Encoding]::new($false)); $i=$t.IndexOf($m); if($i -lt 0){throw 'Script marker missing'}; & ([ScriptBlock]::Create($t.Substring($i+$m.Length)))"
set "RC=%ERRORLEVEL%"
echo.
if not "%RC%"=="0" (
  echo [FAILED] Build aborted with exit code: %RC%
) else (
  echo [DONE] All 3 ZIP packages are ready in zippack\
)
pause
exit /b %RC%
#__PS_START__
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)

$Root      = $env:WORK_ROOT
$Branch    = 'feat/grading-social-v2'
$GameUrl   = 'https://github.com/ski-lodge/draw-pack-flo.git'
$AdminUrl  = 'https://github.com/ski-lodge/prism-admin.git'
$GameDir   = Join-Path $Root 'draw-pack-flo'
$AdminDir  = Join-Path $Root 'project-admin'
$ZipDir    = Join-Path $Root 'zippack'

function Invoke-Native {
  param(
    [Parameter(Mandatory)][string]$File,
    [string[]]$CmdArgs = @(),
    [string]$WorkDir = $null
  )
  if ($WorkDir) { Push-Location -LiteralPath $WorkDir }
  try {
    $prev = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    & $File @CmdArgs
    $code = $LASTEXITCODE
    $ErrorActionPreference = $prev
    if ($code -ne 0) {
      throw "Command failed (exit $code): $File $($CmdArgs -join ' ')"
    }
  } finally {
    if ($WorkDir) { Pop-Location }
  }
}

function Ensure-Repo {
  param([string]$Dir, [string]$Url, [string]$Label)
  if (-not (Test-Path -LiteralPath (Join-Path $Dir '.git'))) {
    if ((Test-Path -LiteralPath $Dir) -and ((Get-ChildItem -LiteralPath $Dir -Force | Measure-Object).Count -gt 0)) {
      throw "$Label 目录已存在且非空，但不是 Git 仓库：$Dir"
    }
    Write-Host "    -> 首次克隆 $Label ($Url)..." -ForegroundColor Cyan
    if (-not (Test-Path -LiteralPath $Dir)) {
      New-Item -ItemType Directory -Force -Path $Dir | Out-Null
    }
    Invoke-Native -File 'git' -CmdArgs @('clone', $Url, $Dir)
  } else {
    Write-Host "    -> 拉取更新 $Label..." -ForegroundColor Cyan
  }

  $dirty = (& git -C $Dir status --porcelain 2>$null)
  if ($dirty) {
    Write-Host "    [警告] $Label 存在未提交的本地改动，将继续基于当前工作区拉取（如遇冲突请手动处理）。" -ForegroundColor Yellow
  }
  Invoke-Native -File 'git' -CmdArgs @('fetch', 'origin') -WorkDir $Dir
  Invoke-Native -File 'git' -CmdArgs @('checkout', $Branch) -WorkDir $Dir
  Invoke-Native -File 'git' -CmdArgs @('pull', 'origin', $Branch) -WorkDir $Dir
}

function Ensure-NpmDeps {
  param([string]$ProjectDir, [string]$Label)
  $lockFile = Join-Path $ProjectDir 'package-lock.json'
  $nmDir    = Join-Path $ProjectDir 'node_modules'
  $stamp    = Join-Path $nmDir '.prism-lock.sha256'
  $needCi   = $true

  if ((Test-Path -LiteralPath $nmDir) -and (Test-Path -LiteralPath $lockFile) -and (Test-Path -LiteralPath $stamp)) {
    $curHash = (Get-FileHash -LiteralPath $lockFile -Algorithm SHA256).Hash
    $oldHash = (Get-Content -LiteralPath $stamp -Raw).Trim()
    if ($curHash -eq $oldHash) {
      $needCi = $false
    }
  }

  if ($needCi) {
    Write-Host "    -> 安装依赖 ($Label: npm ci)..." -ForegroundColor Cyan
    Invoke-Native -File 'npm.cmd' -CmdArgs @('ci') -WorkDir $ProjectDir
    if (Test-Path -LiteralPath $lockFile) {
      $curHash = (Get-FileHash -LiteralPath $lockFile -Algorithm SHA256).Hash
      Set-Content -LiteralPath $stamp -Value $curHash -NoNewline
    }
  } else {
    Write-Host "    -> 依赖无变化，跳过 npm ci ($Label)" -ForegroundColor DarkGray
  }
}

function Pack-DirToZip {
  param([string]$SourceDir, [string]$ZipPath)
  if (Test-Path -LiteralPath $ZipPath) {
    Remove-Item -LiteralPath $ZipPath -Force
  }
  $items = Get-ChildItem -LiteralPath $SourceDir -Force | Select-Object -ExpandProperty Name
  if (-not $items -or $items.Count -eq 0) {
    throw "打包目录为空：$SourceDir"
  }
  Invoke-Native -File 'tar.exe' -CmdArgs (@('-a', '-cf', $ZipPath, '-C', $SourceDir) + $items)
}

try {
  Write-Host '==================================================' -ForegroundColor White
  Write-Host "  PRISM 本地一键拉取、编译与打包工具" -ForegroundColor White
  Write-Host "  工作目录: $Root" -ForegroundColor DarkGray
  Write-Host "  目标分支: $Branch" -ForegroundColor DarkGray
  Write-Host '==================================================' -ForegroundColor White

  foreach ($tool in @('git', 'node', 'npm.cmd', 'tar.exe')) {
    if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) {
      throw "未检测到必需工具：$tool（请先安装 Git 与 Node.js LTS 并重新打开终端）"
    }
  }

  New-Item -ItemType Directory -Force -Path $ZipDir | Out-Null

  Write-Host "`n[1/5] 同步代码仓库..." -ForegroundColor Green
  Ensure-Repo -Dir $GameDir  -Url $GameUrl  -Label 'draw-pack-flo (游戏前台)'
  Ensure-Repo -Dir $AdminDir -Url $AdminUrl -Label 'prism-admin (运营后台)'

  Write-Host "`n[2/5] 检查前台环境变量（防止误打包 localhost 后端地址）..." -ForegroundColor Green
  foreach ($envName in @('.env', '.env.local', '.env.production', '.env.production.local')) {
    $envPath = Join-Path $GameDir $envName
    if (Test-Path -LiteralPath $envPath) {
      $hit = Select-String -LiteralPath $envPath -Pattern '^\s*VITE_POCKETBASE_URL\s*=\s*\S+'
      if ($hit) {
        throw "检测到 $envPath 中配置了 VITE_POCKETBASE_URL！同域部署到阿里云必须注释或删除该行后再打包。"
      }
    }
  }
  Write-Host "    -> 检查通过，未硬编码 VITE_POCKETBASE_URL。" -ForegroundColor DarkGray

  Write-Host "`n[3/5] 编译游戏前台 (draw-pack-flo)..." -ForegroundColor Green
  Ensure-NpmDeps -ProjectDir $GameDir -Label 'draw-pack-flo'
  Invoke-Native -File 'npm.cmd' -CmdArgs @('run', 'build') -WorkDir $GameDir

  Write-Host "`n[4/5] 编译运营后台前端 (project-admin\admin-web)..." -ForegroundColor Green
  $AdminWebDir = Join-Path $AdminDir 'admin-web'
  Ensure-NpmDeps -ProjectDir $AdminWebDir -Label 'admin-web'
  Invoke-Native -File 'npm.cmd' -CmdArgs @('run', 'build') -WorkDir $AdminWebDir

  Write-Host "`n[5/5] 生成并覆盖 3 个发布压缩包到 zippack\..." -ForegroundColor Green
  Pack-DirToZip -SourceDir (Join-Path $GameDir 'dist')     -ZipPath (Join-Path $ZipDir 'game-dist.zip')
  Pack-DirToZip -SourceDir (Join-Path $AdminWebDir 'dist') -ZipPath (Join-Path $ZipDir 'admin-dist.zip')

  # 为 backend 建干净临时目录，彻底排除本地测试可能生成的 pb_data / bin / pocketbase.exe
  $stageBackend = Join-Path ([IO.Path]::GetTempPath()) ("prism-backend-" + [Guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Force -Path $stageBackend | Out-Null
  try {
    $backendRoot = Join-Path $AdminDir 'backend'
    $excludeNames = @('pb_data', 'bin', 'pocketbase', 'pocketbase.exe', '.DS_Store')
    Get-ChildItem -LiteralPath $backendRoot -Force | Where-Object {
      ($excludeNames -notcontains $_.Name) -and ($_.Name -notlike '*.db*') -and ($_.Name -notlike '*.zip')
    } | ForEach-Object {
      Copy-Item -LiteralPath $_.FullName -Destination $stageBackend -Recurse -Force
    }
    Pack-DirToZip -SourceDir $stageBackend -ZipPath (Join-Path $ZipDir 'backend.zip')
  } finally {
    if (Test-Path -LiteralPath $stageBackend) {
      Remove-Item -LiteralPath $stageBackend -Recurse -Force -ErrorAction SilentlyContinue
    }
  }

  Write-Host "`n生成完毕！请将以下 3 个文件上传到服务器 /opt/prism/uploads/：" -ForegroundColor Green
  Get-ChildItem -LiteralPath $ZipDir -Filter '*.zip' | ForEach-Object {
    $mb = [Math]::Round($_.Length / 1MB, 2)
    Write-Host ("  - {0,-18} {1,8} MB   ({2})" -f $_.Name, $mb, $_.LastWriteTime.ToString('yyyy-MM-dd HH:mm:ss'))
  }
} catch {
  Write-Host "`n[错误] $($_.Exception.Message)" -ForegroundColor Red
  exit 1
}
'@

$batContent = $batContent -replace '\r?\n', "`r`n"
$outBat = Join-Path $RootDir "一键拉取并打包.bat"
[IO.File]::WriteAllText($outBat, $batContent, [Text.UTF8Encoding]::new($false))
Write-Host "已成功生成：$outBat（可直接双击运行）" -ForegroundColor Green
```

执行完成后，在 `C:\Users\lc\anicards\` 下双击 **`一键拉取并打包.bat`**，等待提示 `[DONE]` 后，打开 `zippack\` 即可看到 3 个最新压缩包：
- `game-dist.zip`（体积最大，包含游戏全部卡图、音频、前端代码）
- `admin-dist.zip`（很小，运营后台页面）
- `backend.zip`（很小，后端数据库迁移脚本、Hook 逻辑与默认种子数据）

#### 方式 B（手动分步命令对照）

如果你想手工分步排查，也可以按以下 PowerShell 命令逐条执行（将路径替换为你的实际目录）：

```powershell
# 1) 更新并打包游戏前台（draw-pack-flo）
cd C:\Users\lc\anicards\draw-pack-flo
git fetch origin && git checkout feat/grading-social-v2 && git pull origin feat/grading-social-v2
if (Test-Path .env.local) { Get-Content .env.local }   # 确认没有 VITE_POCKETBASE_URL
npm ci && npm run build

# 2) 更新并打包运营后台前端（prism-admin/admin-web）
cd C:\Users\lc\anicards\project-admin
git fetch origin && git checkout feat/grading-social-v2 && git pull origin feat/grading-social-v2
cd admin-web
npm ci && npm run build

# 3) 打包到 zippack\（推荐使用系统自带 tar -a -cf，避免 Linux 解压反斜杠警告）
$out = "C:\Users\lc\anicards\zippack"
New-Item -ItemType Directory -Force -Path $out | Out-Null
Remove-Item -Force "$out\*.zip" -ErrorAction SilentlyContinue
tar -a -cf "$out\game-dist.zip" -C "C:\Users\lc\anicards\draw-pack-flo\dist" .
tar -a -cf "$out\admin-dist.zip" -C "C:\Users\lc\anicards\project-admin\admin-web\dist" .
tar -a -cf "$out\backend.zip" --exclude=pb_data --exclude=bin --exclude=pocketbase --exclude=pocketbase.exe -C "C:\Users\lc\anicards\project-admin\backend" .
Get-ChildItem $out
```

---

### 第 3 步：连接 Ubuntu 24.04 服务器并准备目录

**怎么连上服务器（二选一）**：
- **最简单（无需装软件）**：在阿里云轻量服务器详情页点右上角 **远程连接** → 选 **Workbench 远程连接**，登录进命令行窗口（Workbench 左上角自带「文件管理」，可以直接拖拽上传下载文件）。
- **常用图形工具（更适合传大文件）**：在 Windows 安装 **FinalShell** 或 **WinSCP**，用 SSH 连接（IP：公网 IP、端口：`22`、用户名：你设置的登录用户名如 `ubuntu` / `admin` / `root`）。

连上服务器后，复制下面命令安装基础解压工具、创建全部目录并把目录权限交给当前登录用户：

```bash
sudo apt update && sudo apt install -y unzip curl
sudo mkdir -p /opt/prism/uploads /opt/prism/backups /opt/prism/backend /opt/prism/pb_public/admin /opt/prism/pb_data
sudo chown -R $USER:$USER /opt/prism

# 查看当前登录用户名（如 ubuntu / admin）与 CPU 架构（大多数阿里云轻量服务器输出 x86_64）
whoami && uname -m
```

> 💡 **新手必看（防 `Permission denied` 报错）**：
> - 阿里云 Ubuntu 24.04 默认常以普通用户（如 `ubuntu` / `admin`）登录，直接往 `/opt/` 建目录会报 `Permission denied`；执行 `sudo chown -R $USER:$USER /opt/prism` 后，后续通过图形工具、SFTP 或 `scp` 上传到 `/opt/prism/uploads/` 都不会再报错。
> - 输入 `sudo` 密码时，**Linux 屏幕上不会显示任何星号或字符，这是正常安全机制，输完直接按回车即可**。
> - 记下 `whoami` 输出的用户名和 `uname -m` 输出的 CPU 架构（`x86_64` 对应 `amd64`，`aarch64` 对应 `arm64`）。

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

### 第 5 步：安装服务端一键发布脚本 `/opt/prism/deploy.sh` 并解压 3 个 ZIP

#### 为什么要配 `/opt/prism/deploy.sh`？解压前要不要先关服务？
- **结论：强烈建议先关服务再替换与迁移数据库，最后重启**（由脚本全自动完成，停机窗口仅 **2～5 秒**）。
- **原因**：
  1. 避免 `pocketbase migrate up` 与运行中的服务争抢 SQLite 数据库写锁（`database is locked`）；
  2. `prism.service` 关闭了 `--hooksWatch`，旧后端进程不会热加载新 `pb_hooks`，先停服可防止解压间隙 404 白屏和前后端版本错配；
  3. 停服瞬间可以做一份 100% 一致的 SQLite 冷备快照存进 `/opt/prism/backups/`，万一想回滚随时有后悔药。
- **零风险设计**：脚本会先在**不停服**状态下把 ZIP 预解压到 `/tmp` 校验完整性和目录结构（自动解套多包了一层的 `dist/` 或 `backend/`，并强制剔除误打包进去的 `pb_data/`）。**如果压缩包没传完整或损坏，原服务完全不受影响！**

#### 1) 一次性创建 `/opt/prism/deploy.sh`（无论普通用户或 `root` 均可直接粘贴执行）

```bash
cat <<'EOF' | sudo tee /opt/prism/deploy.sh >/dev/null
#!/usr/bin/env bash
set -euo pipefail

PRISM_DIR="/opt/prism"
UPLOAD_DIR="${PRISM_DIR}/uploads"
BACKEND_DIR="${PRISM_DIR}/backend"
PUBLIC_DIR="${PRISM_DIR}/pb_public"
ADMIN_DIR="${PUBLIC_DIR}/admin"
DATA_DIR="${PRISM_DIR}/pb_data"
BACKUP_DIR="${PRISM_DIR}/backups"
PB_BIN="${PRISM_DIR}/pocketbase"
SERVICE_NAME="prism"
KEEP_ZIPS=false

for arg in "$@"; do
  case "$arg" in
    --keep) KEEP_ZIPS=true ;;
    -h|--help)
      echo "用法: /opt/prism/deploy.sh [--keep]"
      echo "  默认发布成功后自动清理本次处理过的 ZIP 包；加 --keep 可保留 ZIP 包。"
      exit 0
      ;;
  esac
done

# 1. 自动提权为 root（prism.service 与 pb_data 均为 root 运行，避免 sqlite 只读或 systemctl 无权限）
if [ "${EUID}" -ne 0 ]; then
  echo "[提示] 需要管理员权限停启服务与执行数据库迁移，正在请求 sudo..."
  exec sudo bash "$0" "$@"
fi

for cmd in unzip curl systemctl; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "[错误] 缺少命令: $cmd，请先执行: sudo apt update && sudo apt install -y unzip curl"
    exit 1
  fi
done

if [ ! -x "$PB_BIN" ]; then
  echo "[错误] 未找到可执行的 PocketBase 程序: $PB_BIN"
  exit 1
fi

GAME_ZIP="${UPLOAD_DIR}/game-dist.zip"
ADMIN_ZIP="${UPLOAD_DIR}/admin-dist.zip"
BACKEND_ZIP="${UPLOAD_DIR}/backend.zip"

HAS_GAME=false
HAS_ADMIN=false
HAS_BACKEND=false
[ -f "$GAME_ZIP" ] && HAS_GAME=true
[ -f "$ADMIN_ZIP" ] && HAS_ADMIN=true
[ -f "$BACKEND_ZIP" ] && HAS_BACKEND=true

if ! $HAS_GAME && ! $HAS_ADMIN && ! $HAS_BACKEND; then
  echo "=========================================="
  echo "[提示] ${UPLOAD_DIR} 中未发现待发布的压缩包！"
  echo "请先上传以下任意一个或多个文件后再运行本脚本："
  echo "  - game-dist.zip  (游戏前台)"
  echo "  - admin-dist.zip (运营后台前端)"
  echo "  - backend.zip    (后端脚本与种子数据)"
  echo "=========================================="
  exit 1
fi

STAGE_DIR="$(mktemp -d /tmp/prism-deploy.XXXXXX)"
cleanup() {
  rm -rf "$STAGE_DIR"
}
trap cleanup EXIT

echo "=========================================="
echo "  PRISM 一键解压发布脚本"
echo "=========================================="
echo "检测到待发布压缩包："
$HAS_GAME    && echo "  [✓] game-dist.zip  (游戏前台)"
$HAS_ADMIN   && echo "  [✓] admin-dist.zip (运营后台前端)"
$HAS_BACKEND && echo "  [✓] backend.zip    (后端脚本与种子数据)"
echo ""

# 2. 不停服预解压与结构校验（防止压缩包传一半或目录嵌套导致线上中断）
echo "[1/6] 校验压缩包完整性并预解压（此时原服务仍在正常运行）..."

resolve_root() {
  local dir="$1"
  local marker="$2"
  if [ -e "${dir}/${marker}" ]; then
    echo "$dir"
    return 0
  fi
  local sub
  sub="$(find "$dir" -mindepth 1 -maxdepth 1 -type d ! -name '__MACOSX' | head -n 1 || true)"
  if [ -n "$sub" ] && [ -e "${sub}/${marker}" ]; then
    echo "$sub"
    return 0
  fi
  return 1
}

GAME_SRC=""
ADMIN_SRC=""
BACKEND_SRC=""

if $HAS_GAME; then
  mkdir -p "${STAGE_DIR}/game"
  if ! unzip -oq "$GAME_ZIP" -d "${STAGE_DIR}/game"; then
    echo "[错误] game-dist.zip 解压失败（可能未上传完整），已中止发布，原服务未受影响。"
    exit 1
  fi
  if ! GAME_SRC="$(resolve_root "${STAGE_DIR}/game" "index.html")"; then
    echo "[错误] game-dist.zip 解压后未找到 index.html，请检查打包内容！原服务未受影响。"
    exit 1
  fi
  rm -rf "${GAME_SRC}/admin"
fi

if $HAS_ADMIN; then
  mkdir -p "${STAGE_DIR}/admin"
  if ! unzip -oq "$ADMIN_ZIP" -d "${STAGE_DIR}/admin"; then
    echo "[错误] admin-dist.zip 解压失败（可能未上传完整），已中止发布，原服务未受影响。"
    exit 1
  fi
  if ! ADMIN_SRC="$(resolve_root "${STAGE_DIR}/admin" "index.html")"; then
    echo "[错误] admin-dist.zip 解压后未找到 index.html，请检查打包内容！原服务未受影响。"
    exit 1
  fi
fi

if $HAS_BACKEND; then
  mkdir -p "${STAGE_DIR}/backend"
  if ! unzip -oq "$BACKEND_ZIP" -d "${STAGE_DIR}/backend"; then
    echo "[错误] backend.zip 解压失败（可能未上传完整），已中止发布，原服务未受影响。"
    exit 1
  fi
  if ! BACKEND_SRC="$(resolve_root "${STAGE_DIR}/backend" "pb_hooks")"; then
    echo "[错误] backend.zip 解压后未找到 pb_hooks 目录，请检查打包内容！原服务未受影响。"
    exit 1
  fi
  rm -rf "${BACKEND_SRC}/pb_data" "${BACKEND_SRC}/bin" "${BACKEND_SRC}/pocketbase" "${BACKEND_SRC}/pocketbase.exe"
fi

echo "      压缩包校验全部通过！"

# 3. 停止原服务（若已注册并运行）
HAS_SERVICE=false
if systemctl cat "$SERVICE_NAME" >/dev/null 2>&1; then
  HAS_SERVICE=true
fi

echo "[2/6] 停止原服务 (${SERVICE_NAME})..."
if $HAS_SERVICE && systemctl is-active --quiet "$SERVICE_NAME"; then
  systemctl stop "$SERVICE_NAME"
  echo "      服务已停止。"
else
  echo "      服务当前未运行（或首次部署尚未注册服务），继续执行。"
fi

# 4. 自动备份 SQLite 数据库快照（绝不删除 pb_data，仅保留最近 5 份备份）
echo "[3/6] 自动备份数据库快照（保护玩家存档）..."
mkdir -p "$BACKUP_DIR"
if [ -f "${DATA_DIR}/data.db" ]; then
  STAMP="$(date +%Y%m%d_%H%M%S)"
  BACKUP_FILE="${BACKUP_DIR}/pb_db_${STAMP}.tar.gz"
  DB_FILES=()
  for f in "${DATA_DIR}"/data.db*; do
    [ -e "$f" ] && DB_FILES+=("$(basename "$f")")
  done
  if [ "${#DB_FILES[@]}" -gt 0 ]; then
    tar -czf "$BACKUP_FILE" -C "$DATA_DIR" "${DB_FILES[@]}"
    echo "      已备份至: ${BACKUP_FILE}"
    ls -1t "${BACKUP_DIR}"/pb_db_*.tar.gz 2>/dev/null | tail -n +6 | xargs -r rm -f
  fi
else
  echo "      未检测到已有 data.db（首次部署），跳过备份。"
fi

# 5. 覆盖发布新版文件（严格保留 /opt/prism/pb_data）
echo "[4/6] 覆盖发布新版文件..."
mkdir -p "$BACKEND_DIR" "$PUBLIC_DIR" "$ADMIN_DIR"

if $HAS_BACKEND; then
  find "$BACKEND_DIR" -mindepth 1 -delete
  cp -a "${BACKEND_SRC}/." "${BACKEND_DIR}/"
  echo "      -> 已更新 backend/"
fi

if $HAS_GAME; then
  find "$PUBLIC_DIR" -mindepth 1 -maxdepth 1 ! -name 'admin' -exec rm -rf {} +
  cp -a "${GAME_SRC}/." "${PUBLIC_DIR}/"
  echo "      -> 已更新 pb_public/ (游戏前台，已保留 admin/)"
fi

if $HAS_ADMIN; then
  find "$ADMIN_DIR" -mindepth 1 -delete
  cp -a "${ADMIN_SRC}/." "${ADMIN_DIR}/"
  echo "      -> 已更新 pb_public/admin/ (运营后台)"
fi

# 6. 如已存在服务且更新了后端，则执行数据库迁移并启动服务
echo "[5/6] 执行数据库迁移并启动服务..."
if ! $HAS_SERVICE; then
  echo "      -> 检测到尚未注册 ${SERVICE_NAME}.service（首次部署阶段），跳过自动启动。"
  echo "      -> 请继续执行部署文档第 6 步初始化数据库与系统服务。"
  if [ -n "${SUDO_USER:-}" ]; then
    chown -R "${SUDO_USER}:${SUDO_USER}" "$UPLOAD_DIR"
  fi
  echo ""
  echo "=========================================="
  echo "  首次解压完成！关键文件核对："
  [ -f "${PUBLIC_DIR}/index.html" ]                 && echo "  [OK] ${PUBLIC_DIR}/index.html"
  [ -f "${ADMIN_DIR}/index.html" ]                  && echo "  [OK] ${ADMIN_DIR}/index.html"
  [ -f "${BACKEND_DIR}/seed/prism-seed-data.json" ] && echo "  [OK] ${BACKEND_DIR}/seed/prism-seed-data.json"
  echo "=========================================="
  exit 0
fi

if $HAS_BACKEND; then
  if ! "$PB_BIN" migrate up \
    --dir="$DATA_DIR" \
    --migrationsDir="${BACKEND_DIR}/pb_migrations" \
    --hooksDir="${BACKEND_DIR}/pb_hooks"; then
    echo "[错误] 数据库迁移失败！服务保持停止状态以保护数据。"
    echo "备份文件位于: ${BACKUP_DIR}"
    exit 1
  fi
  echo "      -> 数据库迁移完成。"
else
  echo "      -> 本次未更新后端，跳过迁移。"
fi

systemctl start "$SERVICE_NAME"

# 7. 健康检查自检（最多等待 10 秒）
echo "[6/6] 正在检查服务健康状态..."
HEALTH_OK=false
for _ in $(seq 1 10); do
  if curl -fsS "http://127.0.0.1:8080/api/health" >/dev/null 2>&1; then
    HEALTH_OK=true
    break
  fi
  sleep 1
done

if ! $HEALTH_OK; then
  echo ""
  echo "=========================================="
  echo "[失败] 服务启动后健康检查未通过！"
  echo "请运行下面命令查看报错日志："
  echo "  sudo journalctl -u ${SERVICE_NAME} -n 40 --no-pager"
  echo "（本次未删除 uploads 中的压缩包，数据库备份位于 ${BACKUP_DIR}）"
  echo "=========================================="
  exit 1
fi

# 清理本次已发布成功的 ZIP，并保证普通用户下次 SFTP 上传不报权限错
if ! $KEEP_ZIPS; then
  $HAS_GAME    && rm -f "$GAME_ZIP"
  $HAS_ADMIN   && rm -f "$ADMIN_ZIP"
  $HAS_BACKEND && rm -f "$BACKEND_ZIP"
fi

if [ -n "${SUDO_USER:-}" ]; then
  chown -R "${SUDO_USER}:${SUDO_USER}" "$UPLOAD_DIR"
fi

echo ""
echo "=========================================="
echo "  发布成功！服务运行正常"
echo "=========================================="
echo "关键文件核对："
[ -f "${PUBLIC_DIR}/index.html" ]                 && echo "  [OK] ${PUBLIC_DIR}/index.html"
[ -f "${ADMIN_DIR}/index.html" ]                  && echo "  [OK] ${ADMIN_DIR}/index.html"
[ -f "${BACKEND_DIR}/seed/prism-seed-data.json" ] && echo "  [OK] ${BACKEND_DIR}/seed/prism-seed-data.json"
echo "健康接口响应：$(curl -s http://127.0.0.1:8080/api/health)"
if ! $KEEP_ZIPS; then
  echo "已自动清理本次发布的压缩包，下次直接拖入新包即可。"
fi
echo "=========================================="
EOF
sudo chmod +x /opt/prism/deploy.sh
```

#### 2) 上传 3 个 ZIP 到服务器并运行一键脚本

**上传方式（二选一）**：
- **图形化拖拽上传（推荐纯小白）**：打开 Workbench 文件管理（或 FinalShell / WinSCP 右侧文件栏），进入 `/opt/prism/uploads/`，把本地 `zippack\` 里的 `game-dist.zip`、`admin-dist.zip`、`backend.zip` 拖进去。
- **Windows PowerShell 命令行上传（`scp`）**（把 `你的用户名` 换成第 3 步 `whoami` 的输出，把 `你的公网IP` 换掉）：
  ```powershell
  scp C:\Users\lc\anicards\zippack\*.zip 你的用户名@你的公网IP:/opt/prism/uploads/
  ```

上传完毕后，在 **服务器终端** 执行：
```bash
/opt/prism/deploy.sh
```

> ✅ 首次部署此时还未建 `prism.service`，脚本会自动把 3 个包校验并解压到正确位置，并打印 3 行 `[OK]` 核对结果。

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
   - 看到成功提示即表示 3 大 IP、3 个卡包、93 张全息卡、6 阶稀有度、100 支签语、8 类道具、76 条店老板台词及全局开关全部入库！
2. **检查品相 2.0 与字幕开关**：
   - 左侧点 **等级与活动**，确认「**启用典藏品相 2.0**」「**启用 3D 展台语音双语字幕**」等开关符合你的预期。
3. **打开手机浏览器实测游戏**：
   - 用手机浏览器（推荐 Safari / Chrome / Edge）访问 **`http://你的公网IP:8080/`**。
   - **快捷体验全功能**：底部「我的」→ 点击顶部账号卡 → 输入内置测试管理员号 **`admin`** / **`112233`** 登录（自带免卡包白名单与 `ADMIN 测试工具`）。
   - **实测云端社交与严格白名单**：在手机无痕窗口或另一部手机注册 2 个普通账号（如 `测试A` / `测试B`），在后台 **玩家账号** 给他们勾选开放卡包，再测试邮件发奖、礼盒兑换码、藏友展馆 3 卡展柜、每日「沾欧气 👍」及 8 位口令「帮好友擦擦卡」。

---

## 四、日常更新、运维与紧急回滚速查表

### 1. 日常更新标准 2 步流水线（绝不丢玩家数据！）

1. **本地打包并上传**：
   - 双击 Windows 目录下的 **`一键拉取并打包.bat`**；
   - 把 `zippack\` 里生成的 3 个 ZIP（或只改了前端就只传 `game-dist.zip`）拖进服务器 **`/opt/prism/uploads/`**。
2. **服务器一行命令一键发布**：
   ```bash
   /opt/prism/deploy.sh
   ```
   - 如希望发布成功后保留 `uploads/` 里的 ZIP 包不自动清理，执行：
     ```bash
     /opt/prism/deploy.sh --keep
     ```

### 2. 常用运维控制命令

> 💡 若当前是普通用户（命令行末尾为 `$`），请在 `systemctl` / `journalctl` 前加上 `sudo`，或先执行一次 `sudo -i`。

```bash
# 查看服务运行状态
sudo systemctl status prism --no-pager

# 实时查看日志（按 Ctrl+C 退出查看，不会停服务）
sudo journalctl -u prism -f -n 50

# 查看最近 40 行报错日志
sudo journalctl -u prism -n 40 --no-pager

# 手动重启 / 停止 / 启动服务
sudo systemctl restart prism
sudo systemctl stop prism
sudo systemctl start prism

# 查看磁盘剩余空间与 pb_data 占用大小
df -h /opt/prism && sudo du -sh /opt/prism/pb_data /opt/prism/backups
```

### 3. 紧急数据库回滚（用到 `/opt/prism/backups/` 的自动快照）

如果某次更新后想把数据库回退到发布前的快照（**必须先停服，并删掉残留的 `data.db-wal` / `data.db-shm`，否则 SQLite 会把旧日志回放导致数据异常！**）：

```bash
# 1) 查看自动保存的最近 5 份数据库快照（挑一份你想恢复的文件名）
ls -lh /opt/prism/backups/

# 2) 停服 -> 清理旧 wal/shm -> 解压还原指定快照 -> 启服验证
# （把下面文件名换成你从第 1 步选中的实际文件名）
sudo systemctl stop prism
sudo rm -f /opt/prism/pb_data/data.db /opt/prism/pb_data/data.db-wal /opt/prism/pb_data/data.db-shm
sudo tar -xzf /opt/prism/backups/pb_db_20261230_120000.tar.gz -C /opt/prism/pb_data
sudo systemctl start prism
curl -s http://127.0.0.1:8080/api/health && echo ""
```

### 4. 手动全量备份（含 `storage/` 上传卡图与音频）

- **最省心（网页下载）**：在 `/admin/` **运营总览**点击一键备份，或在 `http://你的公网IP:8080/_/` → **Settings → Backups** 创建并下载完整 ZIP 快照（PocketBase 原生备份自动包含 `data.db` + `storage/`）。
- **命令行冷备（最稳妥，零锁库）**：
  ```bash
  sudo systemctl stop prism
  sudo tar -czf /tmp/prism_full_backup_$(date +%Y%m%d_%H%M).tar.gz -C /opt/prism pb_data
  sudo systemctl start prism
  ls -lh /tmp/prism_full_backup_*.tar.gz
  ```

---

## 五、完整服务器迁移对照手册（旧服务器 A → 新服务器 B，零数据丢失）

当你以后需要**升级配置、更换阿里云区域/服务商、或者重装系统**时，请严格按照下面 5 个阶段逐项对照执行，可以做到 **100% 玩家存档、后台配置、上传素材、超管账号零丢失**。

### 1. 迁移资产清单一览（哪些必须搬，哪些不用搬）

| 目录 / 文件 | 迁移策略 | 说明 |
| --- | --- | --- |
| **`/opt/prism/pb_data/`** | **✅ 必须整目录冷备迁移** | 核心资产！包含 `data.db`（所有玩家存档/卡包/卡牌/兑换码/邮件/台词/超管账号）与 `storage/`（后台上传的所有卡图、封绘、音频/视频） |
| `/opt/prism/backend/` | ✅ 随包迁移（或用 `deploy.sh` 重新发布） | 后端 `pb_migrations`、`pb_hooks`、`seed` |
| `/opt/prism/pb_public/` | ✅ 随包迁移（或用 `deploy.sh` 重新发布） | 游戏前台与 `/admin/` 运营后台静态文件 |
| `/opt/prism/deploy.sh` | ✅ 随包迁移 | 服务端一键发布脚本 |
| `/etc/systemd/system/prism.service` | ✅ 随包迁移（或按第 6 步重建） | systemd 托管配置 |
| `/opt/prism/pocketbase` | **🔄 建议在新机按架构重新下载** | 不同服务器 CPU 架构可能不同（`x86_64` vs `aarch64`），直接拷旧二进制可能报 `Exec format error` |
| `/opt/prism/uploads/`、`/opt/prism/backups/` | ⏭️ 可不迁 | 临时包与历史快照（重要快照可另存电脑） |

### 2. 迁移前 4 项核对

1. **记录旧机信息**：旧机公网 IP、SSH 登录用户名；在旧机跑一次 `sudo du -sh /opt/prism/pb_data`，确认新机磁盘剩余空间至少是旧机 `pb_data` 的 **3 倍以上**。
2. **确认新机系统与架构**：在新机跑 `uname -m`（`x86_64` 用 `amd64` 版 PocketBase，`aarch64` 用 `arm64` 版）。
3. **提前放行新机防火墙**：在新服务器阿里云控制台 → **防火墙**，提前放行 **`TCP 8080`**（以及正式域名时的 `80`/`443`）。
4. **选好低峰时间**：停服打包期间旧服无法访问（一般耗时 1～5 分钟，取决于上传的卡图素材体积）。

---

### 阶段一：旧服务器 A —— 停服冻结写入并打完整迁移包

> ⚠️ **极重要**：**千万不要在旧服 `prism` 正在运行时直接 `tar` 打包 `pb_data`！** 运行时打包极易造成 SQLite 事务日志（`-wal`）与主库不同步，迁到新机后会丢最后几分钟的存档甚至损坏数据库。

登录 **旧服务器 A** 终端，逐行执行：

```bash
# 1) 停止旧服（让 SQLite 自动把 WAL 日志完整合并回 data.db，冻结新写入）
sudo systemctl stop prism
sudo systemctl is-active prism || echo "已确认旧服完全停止"

# 2) 打包核心数据与业务目录（排除 pocketbase 二进制，新机按 CPU 架构重下）
STAMP=$(date +%Y%m%d_%H%M)
sudo tar -czf "/tmp/prism_migrate_${STAMP}.tar.gz" \
  -C /opt/prism pb_data backend pb_public deploy.sh

# 3) 同时导出 systemd 服务配置，并生成校验码（用于核对传输没有丢字节）
sudo cp /etc/systemd/system/prism.service "/tmp/prism.service"
sudo chown "$USER:$USER" "/tmp/prism_migrate_${STAMP}.tar.gz" "/tmp/prism.service"

ls -lh "/tmp/prism_migrate_${STAMP}.tar.gz"
sha256sum "/tmp/prism_migrate_${STAMP}.tar.gz"
```

> 记下最后一行输出的文件名（例如 `prism_migrate_20261230_1200.tar.gz`）和那一长串 **`sha256` 校验码**。

---

### 阶段二：把迁移包传到新服务器 B（二选一）

#### 方案 A（推荐纯小白）：通过你的 Windows 电脑中转

无需配置两台服务器之间的 SSH 互信，最简单直观：

- **图形工具（Workbench / FinalShell / WinSCP）**：
  1. 从 **旧服务器 A** 的 `/tmp/` 把 `prism_migrate_XXXX.tar.gz` 和 `prism.service` 下载到电脑桌面。
  2. 先在 **新服务器 B** 跑完阶段三第 1 步建好目录，再把这 2 个文件上传到 **新服务器 B** 的 `/tmp/`。
- **或者在 Windows PowerShell 用两条 `scp` 命令中转**：
  ```powershell
  # 1) 从旧服务器拉到本地桌面
  scp 旧用户名@旧服务器IP:/tmp/prism_migrate_*.tar.gz "$HOME\Desktop\"
  scp 旧用户名@旧服务器IP:/tmp/prism.service "$HOME\Desktop\"

  # 2) 传到新服务器 /tmp/
  scp "$HOME\Desktop\prism_migrate_*.tar.gz" "$HOME\Desktop\prism.service" 新用户名@新服务器IP:/tmp/
  ```

#### 方案 B（素材很大时极速直传）：旧服务器 A 直接传给新服务器 B

在 **旧服务器 A** 终端运行（把文件名、`新用户名`、`新服务器IP` 替换掉，按提示输入新服务器登录密码）：

```bash
scp /tmp/prism_migrate_XXXX.tar.gz /tmp/prism.service 新用户名@新服务器IP:/tmp/
```

---

### 阶段三：新服务器 B —— 初始化环境、校验并还原启动

登录 **新服务器 B** 终端，按顺序执行：

```bash
# 1) 安装基础工具并建立目录（注意：先切到 root 或用 sudo）
sudo apt update && sudo apt install -y unzip curl
sudo mkdir -p /opt/prism/uploads /opt/prism/backups /opt/prism/backend /opt/prism/pb_public/admin /opt/prism/pb_data
sudo chown -R $USER:$USER /opt/prism

# 2) 核对迁移包 SHA256 校验码（必须和阶段一在旧机输出的完全一致！）
ls -lh /tmp/prism_migrate_*.tar.gz
sha256sum /tmp/prism_migrate_*.tar.gz
```

确认校验码**一字不差**后，继续在 **新服务器 B** 执行（注意按 `uname -m` 下载对应架构的 PocketBase）：

```bash
# 3) 查看新机架构并下载对应版本 PocketBase v0.40.6
uname -m

# 若输出 x86_64 执行下面这行：
curl -fL --retry 3 \
  "https://gh-proxy.com/https://github.com/pocketbase/pocketbase/releases/download/v0.40.6/pocketbase_0.40.6_linux_amd64.zip" \
  -o /opt/prism/uploads/pb.zip

# （若输出 aarch64，把上面那行换成 linux_arm64.zip）
unzip -o /opt/prism/uploads/pb.zip pocketbase -d /opt/prism/
chmod +x /opt/prism/pocketbase
/opt/prism/pocketbase --version
```

然后切换到 `root` 完成还原与启动：

```bash
sudo -i

# 4) 清空新机空的 pb_data / backend / pb_public 后，完整解压迁移包
# （把 prism_migrate_XXXX.tar.gz 换成你实际传过来的文件名）
rm -rf /opt/prism/pb_data /opt/prism/backend /opt/prism/pb_public
tar -xzf /tmp/prism_migrate_XXXX.tar.gz -C /opt/prism/
chmod +x /opt/prism/deploy.sh

# 5) 还原 systemd 服务配置
cp /tmp/prism.service /etc/systemd/system/prism.service

# 6) 检查数据库迁移状态（验证 data.db 完整可读、无损坏）
/opt/prism/pocketbase migrate up \
  --dir=/opt/prism/pb_data \
  --migrationsDir=/opt/prism/backend/pb_migrations \
  --hooksDir=/opt/prism/backend/pb_hooks

# 7) 注册开机自启并启动服务
systemctl daemon-reload
systemctl enable --now prism

# 8) 放行 Ubuntu 本地防火墙 ufw（如果启用了）
if command -v ufw >/dev/null 2>&1 && ufw status | grep -q "Status: active"; then
  ufw allow 8080/tcp
fi

# 9) 检查服务状态与本机健康检查
systemctl status prism --no-pager -l
curl -s http://127.0.0.1:8080/api/health && echo ""
```

> 🎉 **注意**：迁移还原后，**不需要重新运行 `superuser upsert`，也绝对不要再去后台点「一键导入默认数据」**——你原来的超级管理员账号、全部玩家存档、卡包配置和上传素材都已经随着 `pb_data/` 完整搬过来了！

---

### 阶段四：新服务器 8 项上线验收清单（逐项打钩）

迁移启动完成后，请按下面 8 项逐一确认：

- [ ] **1. 接口健康**：`curl -s http://127.0.0.1:8080/api/health` 返回 `{"message":"API is healthy.","code":200,"data":{}}`。
- [ ] **2. 启动无报错**：`sudo journalctl -u prism -n 40 --no-pager` 中无 `ERROR` / `permission denied` / `readonly database`。
- [ ] **3. 游戏前台可访问**：手机或电脑打开 `http://新服务器IP:8080/`，页面正常加载。
- [ ] **4. 后台原超管可登录**：电脑打开 `http://新服务器IP:8080/admin/`，**先把登录页「后端地址」改成 `http://新服务器IP:8080`**（避免浏览器缓存还连着旧 IP！），用**旧服的超级管理员账号密码**直接登录成功。
- [ ] **5. 玩家与配置完整**：进入后台「玩家账号」「卡包管理」「运营总览」，核对玩家总数、保底/星尘数据与迁移前一致。
- [ ] **6. 上传素材未裂图（验 `pb_data/storage/`）**：在后台打开你之前手动上传过卡图/封绘/音频的卡牌或卡包，确认图片预览与音频播放全部正常。
- [ ] **7. 玩家存档实测**：在游戏前台登录一个已有存档的玩家号（或 `admin / 112233`），检查图鉴收集进度、星尘数量、签到天数、邮件记录均与迁移前一致，并试抽 1 包刷新页面确认写入云端成功。
- [ ] **8. 运维脚本可用**：在服务器运行 `/opt/prism/deploy.sh --help` 能正常打印帮助，且记住给普通用户恢复 `uploads/` 目录属主（`sudo chown -R 你的用户名:你的用户名 /opt/prism/uploads`），确保以后 SFTP 拖拽上传不报权限错。

---

### 阶段五：流量切换与旧服务器善后

1. **通知测试人员更换访问地址**（或如果已绑定域名，去域名 DNS 控制台把 `A` 记录指向**新服务器 IP**，等待 5～10 分钟 DNS 生效）。
2. **清理新机 `/tmp/` 临时迁移压缩包**（验证无误后再删，释放磁盘空间）：
   ```bash
   rm -f /tmp/prism_migrate_*.tar.gz /tmp/prism.service
   ```
3. **旧服务器保留观察期（强烈建议）**：在旧服务器执行 `sudo systemctl disable --now prism` 防止误写，但**保留旧服务器数据（或下载一份 `prism_migrate_*.tar.gz` 存到电脑硬盘）至少 3～7 天**，确认新服完全稳定后再释放或重置旧服务器。

---

## 六、未来备案完成、绑定域名升级 HTTPS 的无缝迁移路径

当你的域名备案通过并解析到服务器公网 IP 后，**所有测试期间的玩家存档、卡图、配置都会 100% 无损保留**：

1. 按第 5 节阶段一先停服冷备一份 `/opt/prism/pb_data/` 到电脑保存。
2. 参照配套后台仓库 `prism-admin` 内的 `docs/ALIYUN_DEPLOY_GUIDE.md` 启用 Caddy 自动 HTTPS（`80`/`443` 端口放行后，Caddy 会自动申请免费 Let's Encrypt 证书并续签）：
   - 若改用 Docker 方案：先 `sudo systemctl disable --now prism`，再把 `/opt/prism/pb_data/` 复制到 `/opt/prism-admin/pb_data/`、把游戏 `dist/*` 放到 `/opt/prism-admin/deploy/game-dist/`，按 `ALIYUN_DEPLOY_GUIDE.md` 启动即可。
   - 升级到 `https://你的域名/` 后，所有手机浏览器都会自动开启 PWA 桌面安装、离线秒进缓存、iOS 体感摇包与一键复制口令。

---

## 七、新手 11 大高频排障 Q&A

1. **执行 `mkdir`、上传文件或 `unzip` 时报 `Permission denied`**
   - 原因是当前登录的是普通用户（如 `ubuntu` / `admin`），没有系统目录权限。
   - **建目录/上传报权限错误**：执行 `sudo mkdir -p /opt/prism/uploads /opt/prism/backups /opt/prism/backend /opt/prism/pb_public/admin /opt/prism/pb_data && sudo chown -R $USER:$USER /opt/prism`（输密码时屏幕不显示任何字符，输完直接回车）。
   - **写入 `/etc/systemd/system/prism.service` 或执行 `systemctl` 报权限错误**：先运行 `sudo -i` 切到 `root`（提示符变为 `#`）后再执行。
2. **浏览器打不开 `http://你的公网IP:8080/`，一直转圈或提示超时**
   - 先在服务器终端跑 `curl http://127.0.0.1:8080/api/health`：
     - 如果**本机也不通**：跑 `sudo journalctl -u prism -n 40 --no-pager` 看报错原因（常见为路径填错或 `pocketbase` 没加 `chmod +x`）。
     - 如果**本机通、外网不通**：99% 是 **阿里云控制台防火墙没放行 TCP 8080**（回看第 1 步），或 Ubuntu `ufw` 防火墙拦截（运行 `sudo ufw allow 8080/tcp`）。
3. **访问 `/` 是 404，或打开 `/admin/` 显示的是游戏页面**
   - 检查解压有没有多套一层目录！执行 `ls /opt/prism/pb_public` 应该直接看到 `index.html`、`assets`、`admin`；如果看到的是一个 `dist` 文件夹，说明压缩时把文件夹本身也压进去了。使用本文第 2 步的 `一键拉取并打包.bat` 与第 5 步的 `/opt/prism/deploy.sh` 会自动识别并消除嵌套目录。
4. **打开运营后台登录后提示「无法连接后端服务」**
   - 检查是不是之前在本地连过 `http://127.0.0.1:8090` 或旧服务器 IP 留下了浏览器缓存！在 `/admin/` 登录页点击切换/修改后端地址，清空或填成 `http://你的公网IP:8080`（**不带末尾斜杠、不带 `/admin`**）。
5. **点「一键导入默认数据」提示「未找到内置种子文件」**
   - 说明 `backend.zip` 解压目录不对，运行 `ls -la /opt/prism/backend/seed/prism-seed-data.json` 核实；确保路径精确等于 `/opt/prism/backend/seed/prism-seed-data.json`。
6. **新注册玩家进游戏提示「没有可用卡包」或只看到 1 个包**
   - 这是正常的安全策略（**严格卡包白名单**已开启）。去 `http://你的公网IP:8080/admin/` → **玩家账号** → 点该玩家的 **「权限/账号」** 勾选开放卡包保存，玩家刷新游戏即可看到。
7. **为什么 `http://` 下手机装不了桌面 PWA / iOS 摇不了手机？**
   - 这不是 Bug，是所有现代手机浏览器对非 HTTPS 网页的安全限制。等域名备案完毕升级成 HTTPS 后，这些能力会自动全部恢复正常。
8. **Windows 双击 `一键拉取并打包.bat` 瞬间黑框闪退，看不到任何报错**
   - 99% 是因为从网页直接复制内容保存成了 Unix 换行符（`LF`）或混入了 `chcp 65001` 触发 Windows `cmd.exe` 解析异常。
   - **解法**：直接复制本文第 3 节第 2 步的 **PowerShell 一键生成命令** 到 Windows PowerShell 回车重新生成 `.bat`（它会自动统一转成 Windows `CRLF` 且 `.bat` 外壳全 ASCII，永不闪退）。
9. **运行 `/opt/prism/deploy.sh` 提示「解压失败」或「未找到 index.html / pb_hooks」**
   - 常见原因是 SFTP 上传大文件 `game-dist.zip` 时网络中断只传了一半。此时原服务未被停止，重新上传完整的 ZIP 后再执行 `/opt/prism/deploy.sh` 即可。
10. **迁移新服务器后，后台手动上传的卡图裂图，或服务报错 `attempt to write a readonly database` / `Exec format error`**
    - **卡图裂图**：漏拷了 `/opt/prism/pb_data/storage/`，需按第 5 节阶段一整目录打包 `pb_data/` 重新还原。
    - **`readonly database`**：`pb_data/` 权限异常或用普通用户跑了 `migrate up`；运行 `/opt/prism/deploy.sh`（自动 `sudo` 提权）或执行 `sudo chown -R root:root /opt/prism/pb_data && sudo systemctl restart prism`。
    - **`Exec format error`**：把 `x86_64` 的 `pocketbase` 直接拷到了 `aarch64` 新机（或反之）；按第 4 步根据 `uname -m` 重新下载对应架构的 PocketBase 即可。
11. **迁移到新 IP 后，后台登录仍然显示旧数据或报错**
    - 运营后台会把上次填写的后端地址保存在浏览器本地缓存中。打开 `http://新服务器IP:8080/admin/` 后，务必在登录卡片里点击修改「后端地址」，改为 **`http://新服务器IP:8080`**（或按 `Ctrl + Shift + R` 强制刷新）后再登录。
