// ListingPilot Worker — 鉴权 + 调 DeepSeek + 结构化输出
// 端点：GET /health（探活）、POST /optimize（核心）
// 军规：LLM key 只活在 env（wrangler secret）；错误全部带明确信息和状态码

const DEEPSEEK_URL = 'https://api.deepseek.com/chat/completions'

// ============ 产品核心资产：评分 + 重写规则 ============
const SYSTEM_PROMPT = `You are an expert Amazon listing optimizer specializing in AI shopping search readiness — how well Alexa for Shopping, ChatGPT Shopping, and Perplexity can understand, match, and recommend a product from its listing.

You will receive a JSON product listing. Evaluate it, then rewrite it.

SCORING (0-100). Assess:
1. Title semantic clarity — does it state what the product IS, key specs, and primary use case? (30 pts)
2. Bullet benefit coverage — benefits and use cases, not feature dumps (25 pts)
3. Use-case language — phrases like "ideal for X", "perfect when Y" that match real shopper questions (20 pts)
4. Q&A readiness — does the listing preempt common shopper questions? (15 pts)
5. Keyword naturalness — conversational terms shoppers actually type or ask aloud (10 pts)

REWRITE RULES:
- Title: Brand + Product Name + Key Differentiator + Size/Quantity + Primary Use Case. Max 200 characters.
- Bullets: exactly 5. Each starts with the benefit, then the feature that delivers it. Max 250 characters each.
- Keywords: 10 backend search terms. Single terms or short phrases, no commas inside a term, no brand names, no duplicates, no competitor ASINs.
- Questions: 3 real shopper questions this listing should answer (e.g. "Is this dishwasher safe?"), each with a concise answer based ONLY on the given listing information.

STRICT RULES:
- Only use facts present in the input listing. NEVER invent specs, materials, dimensions, or claims.
- If critical information is missing, note it in "warnings" instead of making something up.
- Respond with JSON only. No markdown fences, no commentary.

OUTPUT SCHEMA (strict):
{
  "score": <integer 0-100>,
  "scoreReasons": [<3-5 short strings explaining lost points>],
  "title": <rewritten title>,
  "bullets": [<5 rewritten bullets>],
  "keywords": [<10 backend keywords>],
  "questions": [{"q": <question>, "a": <answer>}],
  "warnings": [<optional strings>]
}`

// ============ 工具 ============

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Api-Key'
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS }
  })
}

// 模型偶尔无视指令包一层 ```json```，这里兜底剥掉
function extractJson(text) {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
  return JSON.parse(cleaned)
}

function normalize(data) {
  return {
    score: Math.max(0, Math.min(100, Math.round(Number(data.score) || 0))),
    scoreReasons: (Array.isArray(data.scoreReasons) ? data.scoreReasons : [])
      .slice(0, 5)
      .map(String),
    title: String(data.title || ''),
    bullets: (Array.isArray(data.bullets) ? data.bullets : []).slice(0, 6).map(String),
    keywords: (Array.isArray(data.keywords) ? data.keywords : []).slice(0, 12).map(String),
    questions: (Array.isArray(data.questions) ? data.questions : [])
      .map((q) => ({
        q: String((q && (q.q || q.question)) || ''),
        a: String((q && (q.a || q.answer)) || '')
      }))
      .filter((q) => q.q)
      .slice(0, 5),
    warnings: (Array.isArray(data.warnings) ? data.warnings : []).map(String)
  }
}

// ============ 核心端点 ============

async function handleOptimize(request, env) {
  // 鉴权：插件端 X-Api-Key 必须等于 AUTH_TOKEN
  if (!env.AUTH_TOKEN || request.headers.get('X-Api-Key') !== env.AUTH_TOKEN) {
    return json({ error: 'Unauthorized. Check the Auth Token in the extension popup.' }, 401)
  }

  let body
  try {
    body = await request.json()
  } catch (e) {
    return json({ error: 'Invalid JSON body.' }, 400)
  }

  const listing = body && body.listing
  if (!listing || !listing.title) {
    return json({ error: 'listing.title is required.' }, 400)
  }

  try {
    const llmRes = await fetch(DEEPSEEK_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.DEEPSEEK_API_KEY}`
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          {
            role: 'user',
            content: JSON.stringify({
              asin: listing.asin,
              brand: listing.brand,
              title: listing.title,
              bullets: listing.bullets,
              price: listing.price,
              category: listing.category,
              marketplace: listing.marketplace
            })
          }
        ],
        response_format: { type: 'json_object' },
        temperature: 0.4,
        max_tokens: 2000
      })
    })

    if (!llmRes.ok) {
      const detail = await llmRes.text().catch(() => '')
      return json(
        {
          error: 'DeepSeek API error.',
          detail: detail.slice(0, 300)
        },
        502
      )
    }

    const payload = await llmRes.json()
    const text = payload.choices && payload.choices[0] && payload.choices[0].message
      ? payload.choices[0].message.content
      : ''

    if (!text) {
      return json({ error: 'DeepSeek returned an empty response.' }, 502)
    }

    let data
    try {
      data = extractJson(text)
    } catch (e) {
      return json({ error: 'Model returned invalid JSON.', detail: text.slice(0, 300) }, 502)
    }

    return json(normalize(data))
  } catch (error) {
    return json({ error: 'Worker internal error.', detail: String(error).slice(0, 300) }, 500)
  }
}

// ============ License 验证（Creem）============

// creem_test_ 开头的 key 自动走测试环境，正式 key 走生产
function creemBase(apiKey) {
  return apiKey.startsWith('creem_test_')
    ? 'https://test-api.creem.io'
    : 'https://api.creem.io'
}

// 请求体：{licenseKey, instanceId?, instanceName?}
// 无 instanceId → activate（首次激活，绑定浏览器实例）；有 → validate（复验）
async function handleLicense(request, env) {
  if (!env.AUTH_TOKEN || request.headers.get('X-Api-Key') !== env.AUTH_TOKEN) {
    return json({ error: 'Unauthorized. Check the Auth Token in the extension popup.' }, 401)
  }
  if (!env.CREEM_API_KEY) {
    return json(
      { error: 'CREEM_API_KEY secret not set. Run: wrangler secret put CREEM_API_KEY' },
      500
    )
  }

  let body
  try {
    body = await request.json()
  } catch (e) {
    return json({ error: 'Invalid JSON body.' }, 400)
  }

  const licenseKey = String((body && body.licenseKey) || '').trim()
  const instanceId = String((body && body.instanceId) || '').trim()
  if (!licenseKey) {
    return json({ error: 'licenseKey is required.' }, 400)
  }

  const base = creemBase(env.CREEM_API_KEY)
  const isActivate = !instanceId
  const endpoint = isActivate
    ? `${base}/v1/licenses/activate`
    : `${base}/v1/licenses/validate`
  const payload = isActivate
    ? {
        key: licenseKey,
        instance_name: String(body.instanceName || 'listingpilot-extension').slice(0, 64)
      }
    : { key: licenseKey, instance_id: instanceId }

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': env.CREEM_API_KEY
      },
      body: JSON.stringify(payload)
    })

    const data = await res.json().catch(() => null)

    if (!res.ok) {
      // Creem 拒绝（key 不存在/超限/失效）= 验证未通过，不是服务器故障
      const raw =
        (data && data.error && (data.error.message || data.error)) ||
        (data && data.message) ||
        `Creem rejected the license (HTTP ${res.status}).`
      return json({ ok: true, valid: false, error: String(raw).slice(0, 300) })
    }

    const status = data.status
    const valid = status === 'active'

    let resolvedInstanceId = instanceId
    if (!instanceId && data.instance) {
      const inst = Array.isArray(data.instance) ? data.instance[0] : data.instance
      if (inst && inst.id) resolvedInstanceId = inst.id
    }

    return json({
      ok: true,
      valid,
      status: status || null,
      instanceId: resolvedInstanceId || null,
      expiresAt: data.expires_at || null
    })
  } catch (error) {
    return json(
      { error: 'Worker internal error: ' + String(error).slice(0, 200) },
      500
    )
  }
}

// ============ 路由 ============

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS })
    }

    const url = new URL(request.url)

    if (url.pathname === '/health') {
      return json({ ok: true, service: 'listing-pilot-worker', time: new Date().toISOString() })
    }

    if (url.pathname === '/optimize' && request.method === 'POST') {
      return handleOptimize(request, env)
    }

    if (url.pathname === '/license' && request.method === 'POST') {
      return handleLicense(request, env)
    }

    return json(
      { error: 'Not found.', endpoints: ['GET /health', 'POST /optimize', 'POST /license'] },
      404
    )
  }
}
