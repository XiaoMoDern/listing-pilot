# DEVELOPMENT.md

> 自足文档：新对话先读这份。最后更新 2026-08-28。

## 背景速览

Ray（前端开发，转 AI 应用层）的副业现金流项目。目标：Chrome 商店卖订阅插件，Creem 收款（支付宝到账），不碰营业执照。选品调研见 `E:\WorkBuddy\2026-08-27-10-43-55\chrome插件选品调研报告.md`。

商业模型：免费 3 次优化/天 → 分数低产生焦虑 → Pro 订阅（**$4.99/月，2026-08-28 已定**）无限次。

> 战略风险（已识别）：listing 优化是"低频一次性"任务，纯月订阅天然高流失。$4.99 是短期验证付费意愿；长期留存靠 P2 高频功能（竞品追踪/排名监控/周报）。P1 改进项：评分设为永久免费、只限重写。

## 架构

```
┌─────────────────────────────┐
│ content.js (Amazon 商品页)   │
│  抓取 title/bullets/brand…  │
│  Shadow DOM 侧边栏 UI        │
└──────────┬──────────────────┘
           │ chrome.runtime.sendMessage({type:'OPTIMIZE', listing})
┌──────────▼──────────────────┐
│ service-worker.js (后台)     │
│  配额(3/天, chrome.storage)  │
│  license 占位（有 key 即无限）│
└──────────┬──────────────────┘
           │ fetch POST (X-Api-Key)
┌──────────▼──────────────────┐
│ Cloudflare Worker            │
│  鉴权 → DeepSeek API         │
│  SYSTEM_PROMPT 是产品核心资产 │
└─────────────────────────────┘
```

## 消息协议（extension 内部）

| type | 方向 | payload | 响应 |
|---|---|---|---|
| `OPTIMIZE` | content→bg | `{listing}` | `{ok, data}` 或 `{ok:false, error, retryable, quota?}` |
| `GET_QUOTA` | popup→bg | — | `{quota:{date,count}, licensed, limit}` |

data 结构（Worker 返回）：`{score, scoreReasons[], title, bullets[], keywords[], questions[{q,a}], warnings[]}`

## 配额语义

- key：`chrome.storage.local.quota = {date:'YYYY-MM-DD', count:N}`，跨天自动清零
- **只有 Worker 调用成功才 increment**；失败/超时不扣
- licenseKey 存在即绕过配额（P1 换成真验证）

## 军规（来自竞品差评教训，不可违反）

1. **稳定性是生死线**——Summary Webpage 8 万用户死于 "Something went wrong"。任何失败路径必须有：明确错误文案 + 可重试按钮
2. **key 永不下发插件端**——extension 代码在商店里人人可下载
3. 改 content.js 后要刷新 Amazon 页面；改 service-worker 后要在 chrome://extensions 点刷新

## 路线图

### P0 本地可跑（当前）
- [x] 骨架：manifest/content/background/popup/worker
- [ ] Ray：部署 Worker + Chrome 实测一条链路
- [ ] 修 Amazon 选择器兼容性问题（预期会有，等实测反馈）
- [ ] prompt 调优：用 3-5 个真实 listing 测输出质量

### P1 上架准备
- [x] Creem 开户 + 建产品 ListingPilot Pro **$4.99/月**（prod_6bxpRf8NPMN8IwQStMfwgJ，License Key 已开）2026-08-28
- [x] Worker `/license` 端点 + popup Activate 按钮 + background 真验证（2026-08-28，待 Ray 部署+测试卡验证）
- [ ] Ray：`wrangler secret put CREEM_API_KEY`（设置→API 密钥 里拿）→ `wrangler deploy` → 测试卡 4242 全链路验证（见 SETUP.md 第 7 步）
- [ ] 上线时：换 creem_live_ key 重新 secret put + deploy
- [ ] 图标 + 商店素材（截图 5 张：低分报告→优化结果 对比）——分镜见 `docs/STORE_LISTING.md`
- [x] 商店 listing 文案——见 `docs/STORE_LISTING.md`（2026-08-28 起草）
- [ ] Chrome 开发者账号 $5（双币卡）
- [ ] 上架审核 → 发布帖（Reddit r/FulfillmentByAmazon 等卖家社区）
- [ ] 改进：评分永久免费、只限重写（拆分 /score 端点）

### P2 增长
- [ ] 竞品 listing 对比分析
- [ ] 多平台（Shopify/eBay/Etsy 页面适配）
- [ ] A+ content 建议、图片 alt 检查

## 当前卡点 / 待办

（每次会话更新这里）

- 2026-08-28：骨架完成（⚠️ 初版漏写 manifest.json / popup.js / worker/index.js 三个文件，当天已补齐并核对 9 个文件齐全）
- 2026-08-28：新增 docs/SETUP.md 保姆级部署手册（Ray 按 0-6 步操作）
- 等待 Ray：部署 Worker + Chrome 实测一条链路 → 反馈选择器兼容性 / prompt 质量
