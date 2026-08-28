// ListingPilot popup — 读取/保存设置 + 展示当日配额

const $ = (id) => document.getElementById(id)

async function renderQuota() {
  chrome.runtime.sendMessage({ type: 'GET_QUOTA' }, (res) => {
    if (chrome.runtime.lastError || !res) {
      $('quota').textContent = 'Quota unavailable (reload the extension).'
      return
    }
    if (res.licensed) {
      $('quota').innerHTML = '<b>Pro ✓</b> — unlimited optimizations'
    } else {
      const left = Math.max(0, res.limit - res.quota.count)
      $('quota').innerHTML =
        `Today: <b>${res.quota.count}/${res.limit}</b> used — <b>${left}</b> optimization${left === 1 ? '' : 's'} left`
    }
  })
}

async function loadSettings() {
  const { workerUrl = '', authToken = '', licenseKey = '' } =
    await chrome.storage.local.get(['workerUrl', 'authToken', 'licenseKey'])
  $('workerUrl').value = workerUrl
  $('authToken').value = authToken
  $('licenseKey').value = licenseKey

  // 已有 key → 打开 popup 时静默复验（订阅取消后自动失效）
  if (licenseKey) {
    chrome.runtime.sendMessage({ type: 'VALIDATE_LICENSE', licenseKey }, (res) => {
      if (chrome.runtime.lastError || !res) return
      if (res.ok && res.valid) {
        setLicenseStatus('✓ Pro active — unlimited optimizations', 'ok')
      } else if (res.ok) {
        setLicenseStatus('✗ ' + (res.error || 'License is not active.'), 'fail')
      }
    })
  }
}

function setLicenseStatus(text, cls) {
  const el = $('licenseStatus')
  el.textContent = text
  el.className = 'license-status' + (cls ? ' ' + cls : '')
}

document.addEventListener('DOMContentLoaded', () => {
  loadSettings()
  renderQuota()

  // 激活 license（填 key 后点此按钮，走 Creem 真验证）
  $('activate').addEventListener('click', () => {
    const key = $('licenseKey').value.trim()
    if (!key) {
      setLicenseStatus('Please enter your license key first.', 'fail')
      return
    }
    setLicenseStatus('Activating…')
    chrome.runtime.sendMessage({ type: 'ACTIVATE_LICENSE', licenseKey: key }, (res) => {
      if (chrome.runtime.lastError || !res) {
        setLicenseStatus('Error: no response from background.', 'fail')
        return
      }
      if (res.ok && res.valid) {
        setLicenseStatus('✓ Pro activated — unlimited optimizations', 'ok')
        renderQuota()
      } else if (res.ok) {
        setLicenseStatus('✗ ' + (res.error || 'License is not active.'), 'fail')
      } else {
        setLicenseStatus('✗ ' + (res.error || 'Activation failed.'), 'fail')
      }
    })
  })

  $('save').addEventListener('click', async () => {
    await chrome.storage.local.set({
      workerUrl: $('workerUrl').value.trim(),
      authToken: $('authToken').value.trim(),
      licenseKey: $('licenseKey').value.trim()
    })
    $('savedMsg').textContent = 'Saved ✓'
    setTimeout(() => {
      $('savedMsg').textContent = ''
    }, 1500)
    renderQuota()
  })
})
