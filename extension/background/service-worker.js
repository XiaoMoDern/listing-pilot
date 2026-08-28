// ListingPilot background service worker
// 职责：配额管理（免费 3 次/天）+ 代理调用 Cloudflare Worker + Creem license 真验证
// 军规：任何失败都要返回明确的 error 信息，绝不静默 —— 稳定性是生死线

const FREE_DAILY_LIMIT = 3
const REQUEST_TIMEOUT_MS = 60000
const LICENSE_TIMEOUT_MS = 20000

// ---------- 配额 ----------

function today() {
  return new Date().toISOString().slice(0, 10)
}

async function getQuota() {
  const { quota } = await chrome.storage.local.get('quota')
  if (!quota || quota.date !== today()) {
    return { date: today(), count: 0 }
  }
  return quota
}

async function incrementQuota() {
  const quota = await getQuota()
  quota.count += 1
  await chrome.storage.local.set({ quota })
  return quota
}

async function hasLicense() {
  const { licenseStatus } = await chrome.storage.local.get('licenseStatus')
  return Boolean(licenseStatus && licenseStatus.valid)
}

// ---------- 调用 Worker ----------

async function getWorkerConfig() {
  return chrome.storage.local.get(['workerUrl', 'authToken'])
}

async function callWorker(listing) {
  const { workerUrl, authToken } = await getWorkerConfig()

  if (!workerUrl) {
    return {
      ok: false,
      error:
        'Worker URL not configured. Open the ListingPilot popup and set it first.',
      retryable: false
    }
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

  try {
    const response = await fetch(workerUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Api-Key': authToken || ''
      },
      body: JSON.stringify({ listing }),
      signal: controller.signal
    })

    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      return {
        ok: false,
        error: `Worker error (HTTP ${response.status}). ${detail.slice(0, 200)}`,
        retryable: response.status >= 500 || response.status === 429
      }
    }

    const data = await response.json()
    if (!data || typeof data.score !== 'number') {
      return { ok: false, error: 'Worker returned unexpected data.', retryable: true }
    }
    return { ok: true, data }
  } catch (error) {
    if (error.name === 'AbortError') {
      return { ok: false, error: 'Request timed out. Please retry.', retryable: true }
    }
    return { ok: false, error: `Network error: ${error.message}`, retryable: true }
  } finally {
    clearTimeout(timer)
  }
}

// ---------- License（Creem）----------

// workerUrl 指向 /optimize，license 端点同域换路径
async function callWorkerLicense(payload) {
  const { workerUrl, authToken } = await getWorkerConfig()

  if (!workerUrl) {
    return { ok: false, error: 'Worker URL not configured. Open the popup and set it first.' }
  }

  const licenseUrl = workerUrl.replace(/\/optimize\/?$/, '') + '/license'
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), LICENSE_TIMEOUT_MS)

  try {
    const response = await fetch(licenseUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Api-Key': authToken || ''
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    })

    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      return {
        ok: false,
        error: `Worker error (HTTP ${response.status}). ${detail.slice(0, 200)}`
      }
    }

    return await response.json()
  } catch (error) {
    if (error.name === 'AbortError') {
      return { ok: false, error: 'License request timed out. Please retry.' }
    }
    return { ok: false, error: `Network error: ${error.message}` }
  } finally {
    clearTimeout(timer)
  }
}

// 每个浏览器实例一个稳定 instanceName（Creem 激活时绑定设备）
async function getInstanceName() {
  const { instanceName } = await chrome.storage.local.get('instanceName')
  if (instanceName) return instanceName
  const name = 'lp-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
  await chrome.storage.local.set({ instanceName: name })
  return name
}

async function saveLicenseStatus(valid, instanceId, key) {
  await chrome.storage.local.set({
    licenseStatus: { valid, instanceId: instanceId || null, key: key || null, checkedAt: Date.now() }
  })
}

// ---------- 消息入口 ----------

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === 'OPTIMIZE') {
    ;(async () => {
      const licensed = await hasLicense()
      if (!licensed) {
        const quota = await getQuota()
        if (quota.count >= FREE_DAILY_LIMIT) {
          sendResponse({
            ok: false,
            error: `Free limit reached (${FREE_DAILY_LIMIT}/day). Upgrade to Pro for unlimited optimizations.`,
            retryable: false,
            quota
          })
          return
        }
      }

      const result = await callWorker(message.listing)

      // 只有成功才扣配额 —— 失败不收钱
      if (result.ok && !licensed) {
        result.quota = await incrementQuota()
      }
      sendResponse(result)
    })()
    return true // async sendResponse
  }

  if (message.type === 'GET_QUOTA') {
    ;(async () => {
      const quota = await getQuota()
      const licensed = await hasLicense()
      sendResponse({ quota, licensed, limit: FREE_DAILY_LIMIT })
    })()
    return true
  }

  // 首次激活：绑定当前浏览器实例
  if (message.type === 'ACTIVATE_LICENSE') {
    ;(async () => {
      const key = String(message.licenseKey || '').trim()
      if (!key) {
        sendResponse({ ok: false, error: 'Please enter your license key first.' })
        return
      }
      const instanceName = await getInstanceName()
      const res = await callWorkerLicense({ licenseKey: key, instanceName })
      if (res && res.ok && res.valid) {
        await saveLicenseStatus(true, res.instanceId, key)
      } else {
        await saveLicenseStatus(false, null, key)
      }
      sendResponse(res)
    })()
    return true
  }

  // 复验（popup 打开时静默刷新，订阅取消后 license 会失效）
  if (message.type === 'VALIDATE_LICENSE') {
    ;(async () => {
      const { licenseStatus } = await chrome.storage.local.get('licenseStatus')
      const key = String(message.licenseKey || (licenseStatus && licenseStatus.key) || '').trim()
      if (!key) {
        sendResponse({ ok: false, error: 'No license key stored.' })
        return
      }
      const res = await callWorkerLicense({
        licenseKey: key,
        instanceId: (licenseStatus && licenseStatus.instanceId) || ''
      })
      if (res && res.ok) {
        await saveLicenseStatus(
          Boolean(res.valid),
          res.instanceId || (licenseStatus && licenseStatus.instanceId) || null,
          key
        )
      }
      sendResponse(res)
    })()
    return true
  }
})
