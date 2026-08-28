# ListingPilot

> Amazon listing 的 AI 购物搜索就绪度评分 + 一键优化（Chrome 插件 + Cloudflare Worker）
> 目标用户：海外亚马逊卖家 ｜ 变现：免费 3 次/天 + Pro 订阅（Creem 收款，P1 接入）

## 定位（为什么做这个）

- 2026 亚马逊官方免费送 AI Listing Generator（90 万卖家用过）——纯"AI 重写文案"已被商品化，不做主卖点
- 差异化：**AI 购物搜索就绪度**（Alexa for Shopping / ChatGPT / Perplexity 能否"看懂"并推荐你的 listing）——卖家焦虑正在被市场教育，Chrome 商店无统治者插件
- 评分制造焦虑（付费动机），重写解决焦虑（付费价值）
- 调研依据：`E:\WorkBuddy\2026-08-27-10-43-55\chrome插件选品调研报告.md`

## 目录结构

```
listing-pilot/
├── extension/                 # Chrome 插件（无构建，直接加载）
│   ├── manifest.json          # MV3
│   ├── content/content.js     # 抓 listing + 侧边栏 UI（Shadow DOM）
│   ├── background/service-worker.js  # 配额(3/天) + 代理调 Worker
│   └── popup/                 # 设置 Worker URL / Token / License + 配额展示
├── worker/                    # Cloudflare Worker
│   ├── index.js               # /optimize（鉴权+调 DeepSeek）+ /health
│   └── wrangler.toml
└── docs/DEVELOPMENT.md        # 架构 / 消息协议 / 路线图
```

## 跑起来（本地调试）

**第一步：起 Worker（Ray 自己跑，联网命令不进沙箱）**

```bash
cd F:/dev-knowledge-base/listing-pilot/worker
npm install -g wrangler   # 已装跳过
wrangler login
wrangler secret put DEEPSEEK_API_KEY   # 粘贴 DeepSeek 平台的 key
wrangler secret put AUTH_TOKEN         # 自己编一个长随机串，如 openssl rand -hex 16
wrangler deploy
# 记下输出的 https://listing-pilot-worker.<你的子域>.workers.dev
```

DeepSeek key 在 https://platform.deepseek.com 创建（充 $2 够测很久）。

**第二步：装插件**

1. Chrome 打开 `chrome://extensions` → 开发者模式 → 加载已解压的扩展程序 → 选 `extension/` 目录
2. 点插件图标（拼图块里找 ListingPilot）→ 填 Worker URL（上一步的地址 + `/optimize` 结尾）和 Auth Token → Save
3. 打开任意 Amazon 商品页 → 右下角出现 `⚡ LP` 悬浮球 → 点击 → Optimize for AI Search

**验证 Worker 通不通**：浏览器直接访问 `https://xxx.workers.dev/health`，返回 `{"ok":true,...}` 即通。

## 技术决策

| 决策 | 理由 |
|---|---|
| 无构建（纯 JS，不用 Vite/crxjs） | 零依赖、加载即测、Ray 能读懂每个文件；UI 复杂了再迁 Vue |
| LLM key 只放 Worker | 插件代码是公开的，key 放插件里必被盗刷 |
| 免费额度只在成功后扣 | 失败不收钱（差评教训：Summary Webpage 死于报错还不给说法） |
| 评分放第一步 | 免费用户也能看分数 → 分数低 = 付费动机，天然转化漏斗 |

## 已知坑 / TODO

- [ ] Amazon 各站点 DOM 选择器差异（当前按 .com 写，遇 .de/.co.jp 需 Ray 实测反馈再修）
- [ ] popup 里加 /health 一键自检按钮
- [ ] P1: Creem 接入（license key 验证走 Worker `/license` 端点）
- [ ] P1: 图标（当前用默认拼图图标）
- [ ] P2: 竞品 listing 对比、A+ 内容建议

## 分工约定

- **Ray 跑**：wrangler 部署、DeepSeek 充值、Chrome 实测、站点兼容性反馈
- **AI 写**：代码、prompt 调优、bug 修复
