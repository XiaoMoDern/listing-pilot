# STORE_LISTING.md — Chrome 商店上架物料（P1）

> 定价/名称/免费额度已于 2026-08-28 定稿，见下方。

## 已定决策

| 项 | 值 | 理由 |
|---|---|---|
| 定价 | **$4.99/月** | 零口碑期追转化；贴市场低价锚点（Sellesta $5） |
| 免费额度 | 3 次优化/天 | 暂不动；P1 改"评分永久免费、只限重写" |
| 名称 | **ListingPilot** | 清晰、无冲突、不再改 |

---

## 一、商店标题（≤132 字符，选 A）

**A（推荐）**：
```
ListingPilot — Amazon Listing Optimizer for AI Search (Alexa, ChatGPT, Perplexity)
```

B（备选）：
```
ListingPilot: AI Search Readiness Score + Listing Rewriter for Amazon Sellers
```

> 选 A 的理由：前 40 字符就出现核心词 "Amazon Listing Optimizer"，商店搜索靠标题前缀权重；"AI Search" 点名 2026 热点。

## 二、短描述（≤132 字符）

```
Score your Amazon listing's AI search readiness (0–100) and rewrite title, bullets & keywords in one click.
```

## 三、长描述（英文，直接粘贴）

```
Is your Amazon listing invisible to AI shopping assistants?

In 2026, buyers don't only type keywords — they ask Alexa for Shopping, ChatGPT, and Perplexity questions like "what's the best cooling bed sheets?" If your listing doesn't speak their language, your competitors get recommended instead of you.

ListingPilot fixes that. In one click, it:
1. Scores your listing's AI search readiness (0–100)
2. Shows exactly why you're losing points
3. Rewrites your title, bullet points, backend keywords, and Q&A — optimized for AI assistants AND Amazon's search algorithm

WHY IT WORKS
• Benefit-first bullets — "ideal for X", "perfect when Y" language AI assistants actually match
• Semantic titles — brand + product + key spec + use case, not keyword stuffing
• Q&A readiness — preempt the questions buyers ask aloud
• Conversational backend keywords — the terms shoppers type and speak

HOW IT WORKS
1. Open any Amazon product page
2. Click the ⚡ ListingPilot button
3. Get your score + optimized copy, ready to copy-paste

FREE vs PRO
• Free: 3 optimizations per day
• Pro ($4.99/mo): unlimited optimizations

PRIVACY
ListingPilot only reads the current product page when YOU click Optimize. It never tracks your browsing, never stores your data, and only sends the current listing's title and bullets to generate your optimization.

Disclaimer: ListingPilot is not affiliated with Amazon, OpenAI, or any marketplace.
```

## 四、关键词埋点（已内嵌进标题/描述）

`Amazon listing optimizer` · `AI search` · `Alexa for Shopping` · `ChatGPT` · `Perplexity` · `listing optimization` · `AI SEO` · `generative engine optimization` · `Amazon SEO` · `product listing`

## 五、截图分镜（5 张，商店要求 1280×800 或 640×400）

| # | 内容 | 拍摄时打开的页面 |
|---|---|---|
| 1 | ⚡ LP 悬浮球出现在商品页右下角（红框标出） | 任意 Amazon 商品页 |
| 2 | 低分报告：评分环 + "Why it loses points" 列表 | 找一个分数低的 listing（中文/关键词堆砌的更好） |
| 3 | 优化后标题 + 五点（Copy 按钮可见） | 同上，滚动到结果区 |
| 4 | 后端关键词 + Q&A 建议 | 同上，滚动到底部 |
| 5 | 前后对比（左边原 listing 截图，右边优化结果） | 用同一商品拼图 |

> 截图前的 UI 打磨建议：加一个左上角小 logo、评分环配色已经够用；悬浮球文字 `⚡ LP` 可改成更明确的 `⚡ Optimize`，商店截图更有说服力。

## 六、图标

- 128×128 PNG，主色 #131921 底 + #FF9900（亚马逊橙）闪电/箭头元素
- 可先用一个简单的 "LP" 字母 + 橙闪电，后续找 AI 生成精细版

## 七、待办顺序（P1）

1. Ray：creem.com 注册 → 建产品 $4.99/月 → 拿到 checkout/license 接入信息
2. AI：Worker 加 `/license` 端点（查 Creem API 验 license）+ popup 接真验证替换占位
3. Ray：Chrome 开发者账号 $5 → 上架
4. AI：Reddit 发布帖文案（r/FulfillmentByAmazon 等）
