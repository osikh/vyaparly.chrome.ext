// ─ Module state ────────────────────────────────────────────
let _carouselIdx  = 0;
let _carouselImgs = [];
let _isEcomTab    = false;
let _timeInterval = null;

// ─ SVG / HTML helpers ──────────────────────────────────────
function _svgLogo() {
  return `<svg width="16" height="16" viewBox="0 0 16 16" fill="none">
    <path d="M2.5 3.5l5.5 8 5.5-8" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="8" cy="13.5" r="0.9" fill="#fff"/></svg>`;
}
function _svgSettings() {
  return `<svg width="14" height="14" viewBox="0 0 14 14" fill="none">
    <circle cx="7" cy="7" r="1.5" stroke="currentColor" stroke-width="1.4"/>
    <path d="M7 1v2M7 11v2M1 7h2M11 7h2M2.8 2.8l1.4 1.4M9.8 9.8l1.4 1.4M2.8 11.2l1.4-1.4M9.8 4.2l1.4-1.4"
          stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>`;
}
function _header(showSettings) {
  return `<div class="header">
    <div class="logo">${_svgLogo()}</div>
    <div class="header-text">
      <div class="header-title">Vyapar<span>Ly</span></div>
      <div class="header-sub">AI Commerce Assistant</div>
    </div>
    ${showSettings ? `<button class="settings-btn" id="btn-settings">${_svgSettings()}</button>` : ''}
  </div>`;
}
function _timeAgo(iso) {
  if (!iso) return '';
  const d = Date.now() - new Date(iso).getTime();
  if (d < 60e3)  return 'Recently';
  if (d < 36e5)  return Math.floor(d / 60e3)  + 'm ago';
  if (d < 864e5) return Math.floor(d / 36e5)  + 'h ago';
  return               Math.floor(d / 864e5) + 'd ago';
}

// ─ State 1: Not Connected ──────────────────────────────────
function renderLoggedOut(root) {
  root.innerHTML = `
    <div class="popup">
      ${_header(false)}
      <div class="content content--center">
        <div class="orb">
          <div class="orb-spinner"><div class="orb-dot"></div></div>
          <svg width="34" height="34" viewBox="0 0 34 34" fill="none">
            <circle cx="17" cy="17" r="13" stroke="#2db02a" stroke-width="1.2" stroke-dasharray="2 4" opacity="0.55"/>
            <path d="M17 9v8l5 3" stroke="#2db02a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </div>
        <div class="connect-title">Connect your workspace</div>
        <div class="connect-desc">Sign in to your VyaparLy dashboard to activate AI assistance in this browser.</div>
        <div class="steps-box">
          ${['Open your VyaparLy dashboard','Click the Connect button','Return here automatically'].map((s,i) =>
            `<div class="step"><div class="step-num">${i+1}</div><div class="step-text">${s}</div></div>`
          ).join('')}
        </div>
        <button class="cta-btn" id="btn-open-dashboard">
          Open Dashboard
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <path d="M4 2l4 4-4 4" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </button>
        <div class="waiting"><div class="waiting-dot"></div>Waiting for secure connection…</div>
      </div>
    </div>`;
  document.getElementById('btn-open-dashboard').addEventListener('click', () => {
    chrome.tabs.create({ url: CONFIG.BASE_URL }); window.close();
  });
}

// ─ State 2: Connected ──────────────────────────────────────
function renderConnected(root, email) {
  const ini = (email || '?').charAt(0).toUpperCase();
  root.innerHTML = `
    <div class="popup">
      ${_header(true)}
      <div class="content">
        <div class="identity-card">
          <div class="avatar-wrap">
            <div class="avatar">${ini}</div>
            <div class="avatar-dot"></div>
          </div>
          <div class="identity-info">
            <div class="identity-name">${email}</div>
            <div class="identity-email">VyaparLy Account</div>
          </div>
          <div class="identity-meta">
            <div class="synced-row"><div class="synced-dot"></div><span class="synced-label">Synced</span></div>
            <div class="platform-label">CHROME</div>
          </div>
        </div>
        <div class="section-title">
          <span class="section-label">Automations</span>
          <div class="section-line"></div>
        </div>
        <div id="feature-card" class="feature-card"></div>
        <div class="util-row">
          <button class="util-btn" id="btn-whatsapp"><span>💬</span>WhatsApp</button>
          <button class="util-btn" id="btn-dashboard"><span>↗</span>Dashboard</button>
          <button class="util-btn" id="btn-signout"><span>⎋</span>Sign out</button>
        </div>
      </div>
    </div>`;

  // Detect ecom tab first, then render feature card with real data
  chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
    _isEcomTab = !!(tab && /amazon\./i.test(tab.url || ''));
    chrome.storage.local.get(['ecom_last_product', 'ecom_extracted_items'], (s) => {
      _renderFeatureCard(s.ecom_last_product || null, s.ecom_extracted_items || []);
    });
  });

  document.getElementById('btn-dashboard').addEventListener('click', () => { chrome.tabs.create({ url: CONFIG.BASE_URL }); window.close(); });
  document.getElementById('btn-whatsapp').addEventListener('click',  () => { chrome.tabs.create({ url: 'https://web.whatsapp.com' }); window.close(); });
  document.getElementById('btn-signout').addEventListener('click',   () => chrome.storage.local.remove(['token', 'waEmail']));
  document.getElementById('btn-settings')?.addEventListener('click', () => { chrome.tabs.create({ url: CONFIG.BASE_URL + '/settings' }); window.close(); });
}

// ─ Feature card ────────────────────────────────────────────
function _renderFeatureCard(lastProduct, items) {
  const card = document.getElementById('feature-card');
  if (!card) return;

  _carouselImgs = lastProduct?.images || [];
  if (_carouselIdx >= _carouselImgs.length) _carouselIdx = 0;

  const count    = items.length;
  const p        = lastProduct;
  const discount = (p?.price?.price && p?.price?.mrp && p.price.mrp > p.price.price)
    ? Math.round((1 - p.price.price / p.price.mrp) * 100) : null;

  const SOURCE_COLOR = { amazon: '#ff9900', flipkart: '#2874f0', meesho: '#f43397', blinkit: '#f7c22a' };
  const dotColor    = SOURCE_COLOR[p?.source] || '#8590a0';
  const sourceLabel = (p?.source || '').toUpperCase();

  const imgHtml = _carouselImgs.length
    ? `<img src="${_carouselImgs[_carouselIdx]}" class="carousel-img-el" onerror="this.style.display='none'">`
    : `<div class="carousel-placeholder">
        <svg width="48" height="40" viewBox="0 0 48 40" fill="none">
          <rect x="1" y="1" width="46" height="38" rx="5" stroke="rgba(255,255,255,.1)" stroke-width="1.5"/>
          <circle cx="14" cy="14" r="5" stroke="rgba(255,255,255,.1)" stroke-width="1.5"/>
          <path d="M1 28l12-9 9 7 7-5 18 12" stroke="rgba(255,255,255,.08)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        <span>Open a product page</span>
      </div>`;

  const dotsHtml = _carouselImgs.length > 1
    ? _carouselImgs.map((_, i) =>
        `<div class="carousel-dot${i === _carouselIdx ? ' carousel-dot--active' : ''}" data-i="${i}"></div>`
      ).join('') : '';

  card.innerHTML = `
    <div class="scan-wave-wrap"><div class="scan-wave"></div></div>

    <div class="fc-header">
      <div class="fc-icon">
        <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
          <path d="M10 1.5l1.8 4.2 4.2 1.8-4.2 1.8L10 13.5l-1.8-4.2-4.2-1.8 4.2-1.8L10 1.5z" fill="#fff"/>
          <circle cx="15.5" cy="15.5" r="2" fill="#fff" opacity="0.85"/>
        </svg>
      </div>
      <div class="fc-title-wrap">
        <div class="fc-title">Auto Product Extraction</div>
        <div class="fc-status">
          <div class="fc-ping-wrap"><div class="ping-core"></div><div class="ping-ring"></div></div>
          <span class="fc-status-label">${_isEcomTab ? 'Ready · Extract now' : 'Active · Watching'}</span>
        </div>
      </div>
      ${count ? `<div class="fc-count-pill">
        <span class="fc-count-num">${count}</span>
        <span class="fc-count-label">Extracted</span>
      </div>` : ''}
    </div>

    <div class="product-preview">
      <div class="product-img-area">
        <div class="img-shimmer"></div>
        <div class="carousel-frame" id="fc-img-frame">${imgHtml}</div>
        ${sourceLabel ? `<div class="source-badge">
          <div class="source-dot" style="background:${dotColor};box-shadow:0 0 4px ${dotColor}80"></div>
          <span>${sourceLabel}</span>
        </div>` : ''}
        <span class="time-badge" id="fc-time-badge">${_timeAgo(p?.extractedAt)}</span>
        ${_carouselImgs.length > 1 ? `
          <button class="carousel-arrow carousel-arrow--prev" id="fc-prev">
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none"><path d="M6.5 1.5l-3 3 3 3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </button>
          <button class="carousel-arrow carousel-arrow--next" id="fc-next">
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none"><path d="M3.5 1.5l3 3-3 3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </button>` : ''}
        ${dotsHtml ? `<div class="carousel-dots" id="fc-dots">${dotsHtml}</div>` : ''}
      </div>
      ${p ? `<div class="product-info">
        <div class="product-name">${p.name || '—'}</div>
        <div class="product-meta">
          ${p.rating ? `<svg width="11" height="11" viewBox="0 0 11 11" fill="none"><path d="M5.5 1l1.36 2.78 3.07.45-2.22 2.16.52 3.05L5.5 8l-2.73 1.44.52-3.05L1.07 4.23l3.07-.45L5.5 1z" fill="#f5c46b"/></svg>
            <span class="meta-rating">${p.rating}</span>` : ''}
          ${p.reviewCount ? `<span class="meta-reviews">(${Number(p.reviewCount).toLocaleString()})</span>` : ''}
        </div>
        ${p.available === false
          ? `<div class="unavailable-badge">
               <svg width="10" height="10" viewBox="0 0 10 10" fill="none"><circle cx="5" cy="5" r="4" stroke="currentColor" stroke-width="1.3"/><path d="M3 5h4" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>
               UNAVAILABLE
             </div>`
          : p.price ? `<div class="price-row">
              <span class="price-currency">${p.price.currency_code || ''}</span>
              <span class="price-value">${p.price.price?.toLocaleString() || '—'}</span>
              ${p.price.mrp ? `<span class="price-mrp">${p.price.currency_code || ''}${p.price.mrp.toLocaleString()}</span>` : ''}
              ${discount ? `<div class="price-badge">${discount}% OFF</div>` : ''}
            </div>` : ''
        }
      </div>` : ''}
    </div>

    <button class="extract-cta" id="btn-extract" ${!_isEcomTab ? 'disabled' : ''}>
      <svg width="13" height="13" viewBox="0 0 14 14" fill="none">
        <path d="M7 1.5l1.3 3 3 1.3-3 1.3L7 10l-1.3-3-3-1.3 3-1.3L7 1.5z" fill="#fff"/>
        <circle cx="11.5" cy="11.5" r="1.3" fill="#fff" opacity="0.85"/>
      </svg>
      ${_isEcomTab ? 'Extract from this page' : 'Open a product page first'}
    </button>

    <div class="fc-actions" id="fc-actions">
      <button class="fca-btn fca-btn--upload" id="btn-upload" ${!count ? 'disabled' : ''}>
        <svg width="11" height="11" viewBox="0 0 12 12" fill="none"><path d="M6 8V2M3.5 4.5L6 2l2.5 2.5M2 9.5h8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
        Upload
      </button>
      <button class="fca-btn fca-btn--export" id="btn-export" ${!count ? 'disabled' : ''}>
        <svg width="11" height="11" viewBox="0 0 12 12" fill="none"><path d="M6 2v6M3.5 5.5L6 8l2.5-2.5M2 9.5h8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
        Export
      </button>
      <button class="fca-btn fca-btn--clear" id="btn-clear" ${!count ? 'disabled' : ''}>
        <svg width="11" height="11" viewBox="0 0 12 12" fill="none"><path d="M2.5 3h7M4.5 3V2a1 1 0 011-1h1a1 1 0 011 1v1M3.5 3l.4 6.5a1 1 0 001 .9h2.2a1 1 0 001-.9L8.5 3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
        Clear
      </button>
    </div>`;

  // Live time badge — tick every 30 s
  if (_timeInterval) clearInterval(_timeInterval);
  if (p?.extractedAt) {
    _timeInterval = setInterval(() => {
      const badge = document.getElementById('fc-time-badge');
      if (badge) badge.textContent = _timeAgo(p.extractedAt);
      else clearInterval(_timeInterval);
    }, 30_000);
  }

  // Carousel navigation (update image + dots without re-rendering whole card)
  if (_carouselImgs.length > 1) {
    document.getElementById('fc-prev')?.addEventListener('click', () => {
      _carouselIdx = (_carouselIdx - 1 + _carouselImgs.length) % _carouselImgs.length;
      _updateCarouselDisplay();
    });
    document.getElementById('fc-next')?.addEventListener('click', () => {
      _carouselIdx = (_carouselIdx + 1) % _carouselImgs.length;
      _updateCarouselDisplay();
    });
    document.getElementById('fc-dots')?.querySelectorAll('.carousel-dot').forEach(dot => {
      dot.addEventListener('click', () => { _carouselIdx = +dot.dataset.i; _updateCarouselDisplay(); });
    });
  }

  // Extract
  document.getElementById('btn-extract')?.addEventListener('click', () => {
    const btn = document.getElementById('btn-extract');
    btn.disabled = true;
    btn.innerHTML = 'Extracting…';
    chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
      if (!tab) return;
      chrome.tabs.sendMessage(tab.id, { type: 'ecom-extract' }, (resp) => {
        if (chrome.runtime.lastError || !resp?.ok) {
          btn.innerHTML = 'Failed — refresh and retry'; btn.disabled = false;
        }
        // onChanged listener handles the UI refresh automatically
      });
    });
  });

  // Upload
  document.getElementById('btn-upload')?.addEventListener('click', async () => {
    const btn = document.getElementById('btn-upload');
    btn.textContent = 'Uploading…'; btn.disabled = true;
    try {
      await _uploadItems(items);
      btn.textContent = '✓ Done';
    } catch (e) {
      btn.textContent = 'Upload'; btn.disabled = false; btn.title = e.message;
    }
  });

  // Export
  document.getElementById('btn-export')?.addEventListener('click', () => {
    if (items.length) _exportCSV(items);
  });

  // Clear → inline confirm
  document.getElementById('btn-clear')?.addEventListener('click', () => {
    const actionsEl = document.getElementById('fc-actions');
    if (!actionsEl) return;
    actionsEl.innerHTML = `
      <div class="clear-confirm">
        <span class="clear-msg">Are you sure? This action is not reversible.</span>
        <button class="clear-yes" id="btn-confirm-yes">Yes, Clear All</button>
        <button class="clear-cancel" id="btn-confirm-cancel">Cancel</button>
      </div>`;
    document.getElementById('btn-confirm-yes').addEventListener('click', () => {
      chrome.storage.local.remove(['ecom_extracted_items', 'ecom_last_product']);
      // onChanged fires → _renderFeatureCard auto-refreshes
    });
    document.getElementById('btn-confirm-cancel').addEventListener('click', () => {
      chrome.storage.local.get(['ecom_last_product', 'ecom_extracted_items'], (s) => {
        _renderFeatureCard(s.ecom_last_product || null, s.ecom_extracted_items || []);
      });
    });
  });
}

function _updateCarouselDisplay() {
  const frame  = document.getElementById('fc-img-frame');
  const dotsEl = document.getElementById('fc-dots');
  if (frame && _carouselImgs[_carouselIdx]) {
    frame.innerHTML = `<img src="${_carouselImgs[_carouselIdx]}" class="carousel-img-el carousel-fade" onerror="this.style.display='none'">`;
  }
  dotsEl?.querySelectorAll('.carousel-dot').forEach((d, i) => {
    d.classList.toggle('carousel-dot--active', i === _carouselIdx);
  });
}

// ─ CSV / Upload ─────────────────────────────────────────────
function _exportCSV(items) {
  const flat = items.map(it => ({
    source: it.source||'', name: it.name||'', currency: it.price?.currency_code||'',
    price: it.price?.price??'', mrp: it.price?.mrp??'', rating: it.rating||'',
    reviewCount: it.reviewCount||'', color: it.color||'', dimensions: it.dimensions||'',
    totalSales: it.totalSales||'', images: (it.images||[]).join(' | '),
    url: it.url||'', extractedAt: it.extractedAt||'',
  }));
  const cols   = Object.keys(flat[0]);
  const escape = v => `"${String(v).replace(/"/g, '""')}"`;
  const csv    = [cols.join(','), ...flat.map(r => cols.map(c => escape(r[c])).join(','))].join('\n');
  const url    = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  Object.assign(document.createElement('a'), { href: url, download: `vyaparly-${Date.now()}.csv` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

async function _uploadItems(items) {
  const { token } = await new Promise(r => chrome.storage.local.get('token', r));
  const resp = await fetch(CONFIG.API_BASE + '/products/batch-import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
    body: JSON.stringify({ products: items }),
  });
  if (!resp.ok) throw new Error(`Upload failed (${resp.status})`);
  return resp.json();
}

// ─ Bootstrap ───────────────────────────────────────────────
function boot() {
  const root = document.getElementById('root');
  chrome.storage.local.get(['token', 'waEmail'], ({ token, waEmail }) => {
    if (token) renderConnected(root, waEmail || '');
    else       renderLoggedOut(root);
  });
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  // Auth change → full re-render
  if (changes.token) { boot(); return; }
  // Product/items change → update only the feature card in real-time
  if (changes.ecom_last_product || changes.ecom_extracted_items) {
    chrome.storage.local.get(['ecom_last_product', 'ecom_extracted_items'], (s) => {
      _renderFeatureCard(s.ecom_last_product || null, s.ecom_extracted_items || []);
    });
  }
});

boot();
