# PRISM · 后续收尾与上线操作手册（零后端基础版）

当前项目的**全部架构与游戏玩法已搭建完毕**。等你准备好「最终卡牌素材」与「备案好的国内域名 + 轻量服务器」后，直接按下面清单收尾即可。

---

## 一、常用数值与文案修改入口（随时可自己改）

- **每日补给数、20 包库存上限、大小保底次数、NFC 奖池权重、每日签语文案、14 项成就**：
  全部集中在 [src/config/game-config.js](file:///d:/AI-coding/draw-pack-flo/project/src/config/game-config.js)。
- **多 IP 与多卡包列表（替换占位素材）**：
  集中在 [src/packs-registry.js](file:///d:/AI-coding/draw-pack-flo/project/src/packs-registry.js)。

---

## 二、本地开发与测试命令

1. **启动本地云存档后端（PocketBase）**：
   ```powershell
   .\server\bin\pocketbase.exe serve --http 127.0.0.1:8090 --dir server\pb_data --migrationsDir server\pb_migrations --publicDir dist
   ```
   - 可视化管理后台地址：`http://127.0.0.1:8090/_/`
2. **启动前端热更新开发台**：
   ```powershell
   npm run dev
   ```
   - 浏览器打开：`http://127.0.0.1:4180/`
   - **测试 NFC 碰一碰每日随机奖励**：直接访问 `http://127.0.0.1:4180/?src=nfc`（或在右上角「🏆 成就」弹窗底部的开发调试栏点击「模拟每日 NFC 碰一碰」）。

---

## 三、NFC 贴纸写入什么网址？

在手机免费 App **NFC Tools** 中选择 `写入 -> 添加记录 -> URL`，填入：

```text
https://你的备案域名/?src=nfc
```

- 如果某一个玩具想默认打开指定 IP 卡包（例如 `astra-s01`），可写：
  `https://你的备案域名/?src=nfc&pack=astra-s01`
- **切记不要勾选「锁定只读」**，保留以后随时修改网址的能力。
- 普通浏览器直接输入 `https://你的备案域名/` 也能正常登录、领每日 1 包补给和跨设备同步；但只有通过带 `?src=nfc` 的玩具触碰进入，才会额外触发**每日首次 NFC 随机奖励**。

---

## 四、国内轻量服务器（Ubuntu）上线极简步骤（收尾时我也可全程带你跑）

1. 在本地电脑打包前端静态产物：
   ```powershell
   npm run build
   ```
2. 在你的 Ubuntu 轻量服务器上创建一个目录（如 `/opt/prism`），把以下 3 样东西传上去：
   - 本地打包好的 `dist/` 文件夹（改名为 `pb_public/`）
   - 本地的 `server/pb_migrations/` 文件夹（自动建表脚本）
   - Linux 版 `pocketbase` 单文件程序（从 PocketBase GitHub Release 下载 `linux_amd64.zip` 解压即可）
3. 首次设置你的管理员后台账号密码：
   ```bash
   ./pocketbase superuser upsert 你的邮箱 你的管理员强密码
   ```
4. 一行命令启动（自带免费 HTTPS SSL 证书自动申请与续期！）：
   ```bash
   sudo ./pocketbase serve yourdomain.com --dir ./pb_data --migrationsDir ./pb_migrations --publicDir ./pb_public
   ```
   *(正式运行时配置为 `systemd` 开机自启服务，服务器重启也会自动恢复运行。)*
