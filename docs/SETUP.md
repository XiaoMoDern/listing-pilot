# SETUP.md — 保姆级部署手册

> 给 Ray 的操作手册，跟着编号做，每步都写了"打开什么、点什么、看到什么算成功"。
> 全程约 20 分钟。卡在任何一步，截图发给 AI。

---

## 第 0 步：确认你已经有的东西（1 分钟）

| 需要 | 怎么确认 | 没有的话 |
|---|---|---|
| Node.js | Win+R → 输入 `cmd` 回车 → 黑窗口里输 `node -v` → 显示版本号（如 v20.x） | 去 https://nodejs.org 下 LTS 版安装，一路下一步 |
| Chrome 浏览器 | 你天天用 | —— |
| 能访问 amazon.com | 浏览器打开 https://www.amazon.com 能出首页 | 打不开就需要你自己的网络手段 |

---

## 第 1 步：拿 DeepSeek API Key（3 分钟）

1. 打开 **https://platform.deepseek.com**
2. 右上角注册/登录（手机号即可，国内直连）
3. 登录后点左侧菜单 **「API keys」**
4. 点 **「创建 API key」**，名字随便填（比如 `listing-pilot`）
5. **⚠️ 关键**：弹出来的 key 只显示这一次 → 立刻复制，存到记事本，格式 `sk-xxxxxxxx...`
6. 点左侧菜单 **「充值」** → 充 $2（约 ¥15，够测几千次；首次可能要实名）

**✅ 这步完成的标准**：记事本里躺着一个 `sk-` 开头的字符串。

---

## 第 2 步：注册 Cloudflare 账号（2 分钟，已有跳过）

1. 打开 **https://dash.cloudflare.com/sign-up**
2. 邮箱注册（免费套餐，不用绑卡）
3. 登录成功即可，别的什么都不用点

---

## 第 3 步：部署 Worker（8 分钟）

打开终端（Win+R → `cmd`），逐条输入：

### 3.1 安装 wrangler（Cloudflare 的部署工具）

```
npm install -g wrangler
```

等进度条走完（1-2 分钟）。输 `wrangler --version` 显示版本号 = 成功。
（报 "wrangler 不是内部或外部命令" → 关掉终端重开再试）

### 3.2 登录 Cloudflare

```
wrangler login
```

浏览器会自动弹出 Cloudflare 授权页 → 点 **Allow** → 终端显示 `Successfully logged in`。

> ⚠️ 首次使用可能先问 `What would you like your workers.dev subdomain to be?`
> ——这是让你给账号起一个**个人子域**（一次性，小写字母/数字/连字符，如 `wszdev`）。
> 你所有 Worker 的网址都是 `https://<worker名>.<你输的子域>.workers.dev`。
> 随便起个能长期接受的，回车后继续登录授权流程。

### 3.3 进入 worker 目录

```
cd /d F:\dev-knowledge-base\listing-pilot\worker
```

### 3.4 设置第一个 secret（DeepSeek key）

```
wrangler secret put DEEPSEEK_API_KEY
```

回车后终端会等你在下一行粘贴 → 粘贴第 1 步那个 `sk-` 开头的字符串 → 回车。
看到 `Uploaded secret DEEPSEEK_API_KEY` = 成功。

### 3.5 设置第二个 secret（插件和 Worker 之间的暗号）

先生成一个随机暗号，cmd 里跑：

```
powershell -Command "[guid]::NewGuid().ToString('N')"
```

会输出 32 位随机串（如 `3f5a8b1c9d4e6f708192a3b4c5d6e7f80`）→ **存到记事本（插件那边还要用）**，然后：

```
wrangler secret put AUTH_TOKEN
```

粘贴你生成的暗号 → 回车。

### 3.6 部署

```
wrangler deploy
```

成功后终端最后几行会打印类似：

```
https://listing-pilot-worker.你的子域.workers.dev
```

**把这个网址复制到记事本**（下一步要用）。

### 3.7 验证 Worker 活着

浏览器打开：`https://listing-pilot-worker.你的子域.workers.dev/health`

看到 `{"ok":true,"service":"listing-pilot-worker",...}` = Worker 部署成功。🎉

---

## 第 4 步：装 Chrome 插件（3 分钟）

1. Chrome 地址栏输入 **chrome://extensions** 回车
2. 打开右上角的 **「开发者模式」** 开关
3. 点左上角 **「加载已解压的扩展程序」**
4. 选择文件夹 **`F:\dev-knowledge-base\listing-pilot\extension`**
   （⚠️ 注意是 `extension` 这个文件夹，不是 `listing-pilot` 根目录）
5. 列表里出现 **ListingPilot** 卡片 = 装好了
6. 点 Chrome 右上角拼图块 🧩 → 找到 ListingPilot → 点📌固定到工具栏

---

## 第 5 步：配置插件（1 分钟）

1. 点工具栏上的 ListingPilot 图标 → 弹出设置窗
2. 填三个框：
   - **Worker URL**：`https://listing-pilot-worker.你的子域.workers.dev/optimize`
     （⚠️ 一定是第 3 步那个网址，结尾多了 `/optimize`）
   - **Auth Token**：第 3.5 步你自己编的那个暗号
   - **License Key**：留空（免费版）
3. 点 **Save Settings** → 显示 `Saved ✓`
4. 弹窗顶部显示 `Today: 0/3 used` = 配置成功

---

## 第 6 步：实测（2 分钟）

1. 打开任意亚马逊商品页，比如：
   **https://www.amazon.com/dp/B08N5WRWNW**
   （或随便搜一个商品点进详情页）
2. 页面**右下角**出现橙色 `⚡ LP` 悬浮球（没有 → 见下方排障表）
3. 点悬浮球 → 右侧展开面板 → 点 **⚡ Optimize for AI Search**
4. 等约 15 秒 → 出现**彩色评分环**（分数/100）+ 优化后标题 + 五点 + 关键词

**✅ 全链路通了。截图发 AI，顺便说说输出的质量怎么样。**

---

## 排障表

| 现象 | 原因 | 解决 |
|---|---|---|
| 页面右下角没有 ⚡ LP 悬浮球 | 不是商品详情页，或 DOM 选择器不兼容 | 确认 URL 里有 `/dp/`；还不行截图整页发我 |
| 面板报 `Worker URL not configured` | popup 没保存成功 | 重开 popup 检查 URL 有没有空格，重新 Save |
| 面板报 `Worker error (HTTP 401)` | 暗号不一致 | 对比 popup 的 Auth Token 和 3.5 步设的 AUTH_TOKEN 是否一字不差 |
| 面板报 `Worker error (HTTP 502)` + DeepSeek 字样 | DeepSeek key 错 / 没充值 | 回 platform.deepseek.com 检查 key 和余额 |
| 面板报 `Request timed out` | 模型响应慢 | 点 Retry；连续超时发我 |
| `wrangler deploy` 报错 | 各种可能 | 终端报错整屏截图发我 |
| /health 打不开 | URL 拼错 / 部署没成功 | 核对 3.6 的输出地址，结尾加 `/health` |
| 免费额度显示 0/3 但点优化就报 limit | 系统日期变更 | 重开 popup 看配额；还错发我 |

---

## 第 7 步（P1）：接入 Creem 收款

前提：Creem 已建好产品 ListingPilot Pro（$4.99/月，License Key 已开启）。

### 7.1 给 Worker 加 Creem API key

cmd 进入 worker 目录后：

```
cd /d F:/dev-knowledge-base/listing-pilot/worker
wrangler secret put CREEM_API_KEY
```

粘贴 Creem 后台 **设置 → API 密钥** 里创建的 API key（`creem_test_` 开头的是测试 key）→ 回车。

### 7.2 重新部署

```
wrangler deploy
```

### 7.3 端到端验证收钱链路（测试模式）

1. Creem 后台切到 **Test mode**（如果有 Test/Live 开关）
2. 浏览器打开 checkout 链接：`https://www.creem.io/payment/prod_6bxpRf8NPMN8IwQStMfwgJ`
3. 用测试卡付款：卡号 `4242 4242 4242 4242`，有效期/CVC 随便填未来值
4. 付款后会收到一个**测试 license key**（邮件或页面显示）
5. 插件 popup → License Key 粘贴 → 点 **Activate License**
6. 显示 `✓ Pro activated` = 收钱链路全通 🎉

### 7.4 注意

- `creem_test_` key + 测试卡 = 全程不扣真钱；上线时换 `creem_live_` key 重新 `wrangler secret put CREEM_API_KEY` + deploy
- 升级入口已在插件 popup 里（Upgrade to Pro — $4.99/mo 链接）
