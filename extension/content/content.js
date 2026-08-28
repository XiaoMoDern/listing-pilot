// ListingPilot content script
// 职责：识别 Amazon 商品页 → 抓取 listing → 注入侧边栏 UI → 展示优化结果
// 无构建依赖（MV3 content script 不支持 ES module import），单文件自足
// 军规：每个状态都要有明确 UI（loading/error/result），错误必须带重试按钮

;(function () {
  'use strict'

  const HOST_ID = 'listingpilot-host'

  // ==================== 数据抓取 ====================

  function getAsin() {
    const m = location.pathname.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})/)
    return m ? m[1] : ''
  }

  function scrapeListing() {
    const title =
      document.querySelector('#productTitle')?.textContent?.trim() || ''
    const bullets = Array.from(
      document.querySelectorAll('#feature-bullets li span.a-list-item')
    )
      .map((el) => el.textContent.trim())
      .filter((t) => t && !/^see more/i.test(t))
    const brand =
      document
        .querySelector('#bylineInfo')
        ?.textContent?.replace(/^(Visit the|Brand:)\s*/i, '')
        .replace(/ Store$/i, '')
        .trim() || ''
    const price =
      document.querySelector('.a-price .a-offscreen')?.textContent?.trim() || ''
    const crumbs = Array.from(
      document.querySelectorAll('#wayfinding-breadcrumbs_feature_div a')
    ).map((a) => a.textContent.trim())

    return {
      asin: getAsin(),
      title,
      bullets,
      brand,
      price,
      category: crumbs.join(' > '),
      marketplace: location.hostname
    }
  }

  function isProductPage() {
    return Boolean(document.getElementById('productTitle'))
  }

  // ==================== UI（Shadow DOM 隔离样式） ====================

  const CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; font-family: -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
    .panel {
      position: fixed; top: 0; right: 0; bottom: 0; width: 380px;
      background: #ffffff; border-left: 1px solid #e3e6e6;
      box-shadow: -4px 0 16px rgba(0,0,0,.12); z-index: 2147483647;
      display: flex; flex-direction: column; overflow: hidden;
    }
    .header {
      padding: 14px 16px; background: #131921; color: #fff;
      display: flex; justify-content: space-between; align-items: center;
    }
    .header .brand { font-weight: 700; font-size: 15px; }
    .header .brand span { color: #f90; }
    .header button {
      background: none; border: none; color: #ccc; font-size: 18px;
      cursor: pointer; line-height: 1; padding: 4px;
    }
    .header button:hover { color: #fff; }
    .body { flex: 1; overflow-y: auto; padding: 16px; }
    .hint { color: #565959; font-size: 13px; line-height: 1.6; }
    .cta {
      width: 100%; padding: 12px; margin-top: 12px; border: none; border-radius: 8px;
      background: #f90; color: #131921; font-size: 15px; font-weight: 700;
      cursor: pointer;
    }
    .cta:hover { background: #fa8900; }
    .cta:disabled { background: #ccc; color: #888; cursor: default; }
    .spinner {
      width: 28px; height: 28px; margin: 40px auto;
      border: 3px solid #e3e6e6; border-top-color: #f90; border-radius: 50%;
      animation: spin 0.8s linear infinite;
    }
    @keyframes spin { to { transform: rotate(360deg); } }
    .loading-text { text-align: center; color: #565959; font-size: 13px; }
    .error {
      background: #fff3f3; border: 1px solid #f5c2c2; border-radius: 8px;
      padding: 12px; color: #a12622; font-size: 13px; line-height: 1.5;
    }
    .error button { margin-top: 8px; }
    .score-wrap { text-align: center; margin-bottom: 16px; }
    .score {
      width: 92px; height: 92px; border-radius: 50%; margin: 0 auto 8px;
      display: flex; align-items: center; justify-content: center;
      font-size: 30px; font-weight: 800; color: #fff;
    }
    .score.good { background: #1a8f3c; }
    .score.mid { background: #dd7d00; }
    .score.bad { background: #c40000; }
    .score-label { font-size: 13px; color: #565959; }
    .section { margin-top: 16px; }
    .section h3 {
      font-size: 13px; margin: 0 0 6px; color: #131921;
      text-transform: uppercase; letter-spacing: 0.4px;
      display: flex; justify-content: space-between; align-items: center;
    }
    .copy-btn {
      background: #f0f2f2; border: 1px solid #d5d9d9; border-radius: 4px;
      font-size: 11px; padding: 3px 8px; cursor: pointer; color: #0f1111;
    }
    .copy-btn:hover { background: #e3e6e6; }
    .card {
      background: #f7f8f8; border: 1px solid #e3e6e6; border-radius: 8px;
      padding: 10px 12px; font-size: 13px; line-height: 1.55; color: #0f1111;
    }
    .card ul { margin: 0; padding-left: 18px; }
    .card li { margin: 4px 0; }
    .tags { display: flex; flex-wrap: wrap; gap: 6px; }
    .tag {
      background: #eef4ff; border: 1px solid #c5d8f0; border-radius: 12px;
      padding: 2px 10px; font-size: 12px; color: #1a4d8f;
    }
    .qa { margin: 8px 0; }
    .qa .q { font-weight: 600; }
    .qa .a { color: #565959; }
    .footer-note { margin-top: 16px; font-size: 12px; color: #888; text-align: center; }
  `

  function el(tag, attrs, children) {
    const node = document.createElement(tag)
    if (attrs) {
      for (const key of Object.keys(attrs)) {
        if (key === 'style') node.style.cssText = attrs[key]
        else if (key.startsWith('on')) node.addEventListener(key.slice(2), attrs[key])
        else node.setAttribute(key, attrs[key])
      }
    }
    ;(children || []).forEach((child) => {
      node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child)
    })
    return node
  }

  let panelBody = null
  let currentListing = null

  function mountPanel() {
    if (document.getElementById(HOST_ID)) return

    const host = document.createElement('div')
    host.id = HOST_ID
    const root = host.attachShadow({ mode: 'open' })

    const style = document.createElement('style')
    style.textContent = CSS
    root.appendChild(style)

    const panel = el('div', { class: 'panel' }, [
      el('div', { class: 'header' }, [
        el('div', { class: 'brand' }, ['Listing', el('span', null, ['Pilot'])]),
        el('button', { title: 'Close', onclick: () => host.remove() }, ['×'])
      ]),
      (panelBody = el('div', { class: 'body' }, []))
    ])
    root.appendChild(panel)
    document.documentElement.appendChild(host)
    renderIdle()
  }

  // ---------- 状态渲染 ----------

  function renderIdle() {
    panelBody.innerHTML = ''
    const listing = scrapeListing()
    currentListing = listing

    panelBody.appendChild(
      el('div', { class: 'hint' }, [
        'Analyze this listing for AI shopping search readiness (Alexa for Shopping, ChatGPT, Perplexity) and get an optimized rewrite.'
      ])
    )
    if (listing.asin) {
      panelBody.appendChild(
        el('div', { class: 'hint', style: 'margin-top:8px;' }, [`ASIN: ${listing.asin}`])
      )
    }
    const btn = el(
      'button',
      {
        class: 'cta',
        onclick: () => {
          if (!currentListing || !currentListing.title) {
            renderError('No product title found on this page.', false)
            return
          }
          optimize(currentListing)
        }
      },
      ['⚡ Optimize for AI Search']
    )
    panelBody.appendChild(btn)
  }

  function renderLoading() {
    panelBody.innerHTML = ''
    panelBody.appendChild(el('div', { class: 'spinner' }, []))
    panelBody.appendChild(
      el('div', { class: 'loading-text' }, ['Analyzing listing… (~15s)'])
    )
  }

  function renderError(message, retryable) {
    panelBody.innerHTML = ''
    const box = el('div', { class: 'error' }, [message])
    if (retryable) {
      box.appendChild(
        el('button', { class: 'copy-btn', onclick: () => optimize(currentListing) }, ['Retry'])
      )
    }
    panelBody.appendChild(box)
  }

  function scoreClass(score) {
    if (score >= 75) return 'good'
    if (score >= 50) return 'mid'
    return 'bad'
  }

  function copySection(title, getText) {
    return el('button', {
      class: 'copy-btn',
      onclick: async (event) => {
        try {
          await navigator.clipboard.writeText(getText())
          event.target.textContent = 'Copied!'
          setTimeout(() => (event.target.textContent = 'Copy'), 1500)
        } catch (e) {
          event.target.textContent = 'Failed'
        }
      }
    }, ['Copy'])
  }

  function renderResult(data) {
    panelBody.innerHTML = ''

    // 评分
    const scoreWrap = el('div', { class: 'score-wrap' }, [
      el('div', { class: `score ${scoreClass(data.score)}` }, [String(data.score)]),
      el('div', { class: 'score-label' }, ['AI Search Readiness Score /100'])
    ])
    panelBody.appendChild(scoreWrap)

    // 扣分原因
    if (data.scoreReasons && data.scoreReasons.length) {
      panelBody.appendChild(sectionEl('Why it loses points', null, [
        el('div', { class: 'card' }, [
          el('ul', null, data.scoreReasons.map((r) => el('li', null, [r])))
        ])
      ]))
    }

    // 优化后标题
    if (data.title) {
      panelBody.appendChild(sectionEl('Optimized Title', () => data.title, [
        el('div', { class: 'card' }, [data.title])
      ]))
    }

    // 优化后五点
    if (data.bullets && data.bullets.length) {
      const bulletsText = data.bullets.map((b, i) => `${i + 1}. ${b}`).join('\n')
      panelBody.appendChild(sectionEl('Optimized Bullets', () => bulletsText, [
        el('div', { class: 'card' }, [el('ul', null, data.bullets.map((b) => el('li', null, [b])))])
      ]))
    }

    // 关键词建议
    if (data.keywords && data.keywords.length) {
      panelBody.appendChild(sectionEl('Backend Keywords', () => data.keywords.join(', '), [
        el('div', { class: 'tags' }, data.keywords.map((k) => el('span', { class: 'tag' }, [k])))
      ]))
    }

    // Q&A 建议
    if (data.questions && data.questions.length) {
      panelBody.appendChild(sectionEl('Questions to Answer', null, [
        el('div', { class: 'card' }, data.questions.map((q) =>
          el('div', { class: 'qa' }, [
            el('div', { class: 'q' }, ['Q: ' + (q.q || q.question || '')]),
            el('div', { class: 'a' }, ['A: ' + (q.a || q.answer || '')])
          ])
        ))
      ]))
    }

    panelBody.appendChild(
      el('div', { class: 'footer-note' }, ['Always review AI output before publishing.'])
    )
  }

  function sectionEl(title, getText, children) {
    const h3 = el('h3', null, [title])
    if (getText) h3.appendChild(copySection(title, getText))
    const wrap = el('div', { class: 'section' }, [h3])
    children.forEach((c) => wrap.appendChild(c))
    return wrap
  }

  // ==================== 与 background 通信 ====================

  function optimize(listing) {
    renderLoading()
    chrome.runtime.sendMessage({ type: 'OPTIMIZE', listing }, (res) => {
      if (chrome.runtime.lastError) {
        renderError('Extension error: ' + chrome.runtime.lastError.message, true)
        return
      }
      if (!res) {
        renderError('No response from background. Please retry.', true)
        return
      }
      if (!res.ok) {
        renderError(res.error || 'Unknown error.', res.retryable !== false)
        return
      }
      renderResult(res.data)
    })
  }

  // ==================== 入口：只注入一个悬浮球，点击展开面板 ====================

  function mountFab() {
    if (document.getElementById('listingpilot-fab')) return
    const fab = document.createElement('div')
    fab.id = 'listingpilot-fab'
    fab.textContent = '⚡ LP'
    fab.title = 'ListingPilot — Optimize this listing'
    Object.assign(fab.style, {
      position: 'fixed',
      bottom: '80px',
      right: '20px',
      zIndex: '2147483646',
      background: '#131921',
      color: '#f90',
      fontWeight: '700',
      fontSize: '13px',
      padding: '10px 14px',
      borderRadius: '20px',
      cursor: 'pointer',
      boxShadow: '0 2px 10px rgba(0,0,0,.3)',
      userSelect: 'none'
    })
    fab.addEventListener('click', mountPanel)
    document.documentElement.appendChild(fab)
  }

  if (isProductPage()) {
    mountFab()
  }
})()
