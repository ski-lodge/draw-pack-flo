# PRISM · 后续收尾与上线操作手册（零后端基础版）

当前项目的**全部架构与游戏玩法已搭建完毕**（并已支持三大正式动漫 IP 卡包、听声鉴卡、店老板动态互动与 20 字内防屏蔽好运口令分享）。等你准备好「最终素材」与「备案好的国内域名 + 轻量服务器」后，直接按下面清单收尾即可。

---

## 一、常用数值、开关与文案修改入口

- **功能开关（如暂隐的评分/磨损/炼金系统 `features.gradingAndAlchemy`）、每日补给、大小保底次数、NFC 奖池权重、成就池**：
  全部集中在 [src/config/game-config.js](src/config/game-config.js)。
- **多 IP 与多卡包列表（含各 IP 压边样式 `bagStyle`、卡背、封面与卡池素材）**：
  集中在 [src/packs-registry.js](src/packs-registry.js)。
- **店老板对话台词库（时段/节日/缺勤/欧非八卦/赏赐/打烊）**：
  集中在 [src/config/shopkeeper-lines.js](src/config/shopkeeper-lines.js)。
- **默认全解锁测试账号**：
  账号 `admin`，密码 `112233`（后端自动由 `server/pb_migrations/1797268100_seed_admin_tester.js` 建档，纯静态预览也内置同步支持；正式对外开放前可删除该迁移脚本或在后台删除 `admin` 测试账号）。

---

## 二、本地开发与测试命令

1. **安装依赖（首次或执行过 `npm prune --omit=dev` 后）**：
   ```bash
   npm ci
   ```
2. **启动本地云存档后端（PocketBase）**：
   ```powershell
   .\server\bin\pocketbase.exe serve --http 127.0.0.1:8090 --dir server\pb_data --migrationsDir server\pb_migrations --publicDir dist
   ```
   - 可视化管理后台地址：`http://127.0.0.1:8090/_/`
   - 首次启动会自动应用 `server/pb_migrations/` 中的全部迁移（含云存档、好友好运口令表 `lucky_shares` 及测试账号 `admin`）。
3. **启动前端热更新开发台**：
   ```bash
   npm run dev
   ```
   - 浏览器打开：`http://127.0.0.1:4180/`
   - **测试 NFC 碰一碰每日随机奖励**：直接访问 `http://127.0.0.1:4180/?src=nfc`（或在开发模式下通过工坊弹窗底部的调试栏点击模拟 NFC 碰一碰）。

---

## 三、NFC 贴纸写入什么网址？

在手机免费 App **NFC Tools** 中选择 `写入 -> 添加记录 -> URL`，填入：

```text
https://你的备案域名/?src=nfc
```

- 如果某一个实体玩具想默认打开指定 IP 卡包（如 `frieren-s01` / `jjk-s01` / `kny-s01`），可写：
  `https://你的备案域名/?src=nfc&pack=jjk-s01`
- **切记不要勾选「锁定只读」**，保留以后随时修改网址的能力。
- 普通浏览器直接输入 `https://你的备案域名/` 也能正常登录、领每日补给和跨设备同步；但只有通过带 `?src=nfc` 的玩具触碰进入，才会额外触发**每日首次 NFC 随机奖励**。

---

## 四、云端预览（Google Cloud Run）与正式服务器（Ubuntu + PocketBase）上线步骤

### 方案 A：Google Cloud Run 纯前端静态预览（已配置）
- 线上地址：`https://prism-pack-preview-16223970576.asia-southeast1.run.app`（`feisty-oasis-34flp` / `asia-southeast1`）
- 更新部署：
  ```bash
  npm ci && npm run build && npm prune --omit=dev
  gcloud alpha run deploy prism-pack-preview --source . --project="feisty-oasis-34flp" --billing-project="feisty-oasis-34flp" --region=asia-southeast1 --allow-unauthenticated --no-build --base-image=nodejs22 --command="npm" --args="run,start" --run-upload --max=1 --no-cpu-boost --labels=managed-by=antigravity --quiet
  ```

### 方案 B：自有轻量服务器（Ubuntu + PocketBase 完整云存档 & 好友分享数据库）
1. 在本地打包前端静态产物：
   ```bash
   npm run build
   ```
2. 在你的 Ubuntu 服务器创建一个目录（如 `/opt/prism`），上传以下 3 项：
   - 本地打包好的 `dist/` 文件夹（改名为 `pb_public/`）
   - 本地的 `server/pb_migrations/` 文件夹（自动建表脚本，含 `lucky_shares` 与存档表）
   - Linux 版 `pocketbase` 单文件程序（从 PocketBase GitHub Release 下载 `linux_amd64.zip` 解压）
3. 首次设置你的管理员后台账号密码：
   ```bash
   ./pocketbase superuser upsert 你的邮箱 你的管理员强密码
   ```
4. 一行命令启动（自带免费 HTTPS SSL 证书自动申请与续期！）：
   ```bash
   sudo ./pocketbase serve yourdomain.com --dir ./pb_data --migrationsDir ./pb_migrations --publicDir ./pb_public
   ```
   *(正式运行时配置为 `systemd` 开机自启服务，服务器重启也会自动恢复运行。)*
