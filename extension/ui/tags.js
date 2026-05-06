window.waTagState = {
  activeTag:         null,
  tags:              [],   // from GET /tags (custom tag names known to backend)
  customTabs:        [],   // persisted in chrome.storage.local
  customersByTag:    {},   // { tagName: [customer...] } — API cache
  allCustomers:      null, // cache for system tag filtering
  customerTagsCache: {},   // { customerId: [tagName...] } — local write-through cache
};

const WA_SYSTEM_TABS = ['All', 'New Orders', 'Recurring', 'Obnoxious', 'Payment Issue'];

// ── Init ─────────────────────────────────────────────────────

async function loadTagsOnInit() {
  await new Promise(r =>
    chrome.storage.local.get(['waCustomTabs'], d => {
      window.waTagState.customTabs = d.waCustomTabs || [];
      r();
    })
  );

  _restoreCustomTabs();

  // Background fetch — non-blocking
  WA_API.get('/tags')
    .then(tags => { window.waTagState.tags = Array.isArray(tags) ? tags : []; })
    .catch(() => {});
}

function _restoreCustomTabs() {
  window.waTagState.customTabs.forEach(name => _appendCustomTabButton(name, false));
}

// ── Tab click handler ─────────────────────────────────────────

function handleTabClick(btn) {
  const tabbar = document.getElementById('wa-ai-tabbar');
  if (!tabbar) return;

  const tag = btn.dataset.tab;

  // All tab works without connection (no API needed)
  if (tag !== 'All' && !window.waToken) {
    if (typeof focusSidebarConnect === 'function') focusSidebarConnect();
    return;
  }

  if (tag === '+') {
    showCreateTagModal();
    return; // + stays un-highlighted
  }

  tabbar.querySelectorAll('[data-tab]').forEach(b => b.classList.remove('wa-tab-active'));
  btn.classList.add('wa-tab-active');

  if (tag === 'All') {
    clearChatFilter();
  } else {
    filterChatsByTag(tag);
  }
}

// ── Chat list filtering ───────────────────────────────────────

function _normPhone(str) {
  return (str || '').replace(/[\s\-\(\)\+‎]/g, '');
}

function _chatMatchesCust(chatTitle, customer) {
  const title = (chatTitle || '').trim();

  // Phone number match
  if (/^[\d\s\+\-\(\)‎]{7,}$/.test(title)) {
    const norm  = _normPhone(title);
    const cNorm = _normPhone(customer.mobile_number || '');
    if (cNorm && (cNorm.endsWith(norm) || norm.endsWith(cNorm))) return true;
  }

  // Name match (case-insensitive substring)
  if (customer.name) {
    const cName = customer.name.trim().toLowerCase();
    const tLow  = title.toLowerCase();
    if (cName && (cName === tLow || tLow.includes(cName))) return true;
  }

  return false;
}

function _chatItems() {
  return Array.from(document.querySelectorAll('[data-testid="cell-frame-container"]'));
}

function _chatTitle(item) {
  const el = item.querySelector('[data-testid="cell-frame-title"]') ||
             item.querySelector('span[title]');
  return el ? (el.getAttribute('title') || el.textContent || '') : '';
}

function _chatRow(item) {
  let el = item;
  for (let i = 0; i < 5; i++) {
    if (!el.parentElement) break;
    const p = el.parentElement;
    if (p.getAttribute('role') === 'listitem' || p.tagName === 'LI') return p;
    el = p;
  }
  return item.parentElement || item;
}

function _applyFilter(customers) {
  _chatItems().forEach(item => {
    const matched = customers.some(c => _chatMatchesCust(_chatTitle(item), c));
    _chatRow(item).style.display = matched ? '' : 'none';
  });
}

function clearChatFilter() {
  _chatItems().forEach(item => { _chatRow(item).style.display = ''; });
  window.waTagState.activeTag = null;
}

async function filterChatsByTag(tagName) {
  window.waTagState.activeTag = tagName;
  try {
    let customers;
    if (tagName === 'New Orders') {
      const all = await _allCustomers();
      customers = all.filter(c => (c.orders_count ?? 0) === 1);
    } else if (tagName === 'Recurring') {
      const all = await _allCustomers();
      customers = all.filter(c => (c.orders_count ?? 0) >= 2);
    } else {
      customers = await _customersForTag(tagName);
    }
    _applyFilter(customers);
  } catch (e) {
    console.error('[WA Assistant] filterChatsByTag failed:', e);
    if (typeof showToast === 'function') showToast(e.message || 'Filter failed', true);
  }
}

// ── Data fetching (cached) ────────────────────────────────────

async function _customersForTag(tagName) {
  if (window.waTagState.customersByTag[tagName]) return window.waTagState.customersByTag[tagName];
  const res  = await WA_API.get('/tags/' + encodeURIComponent(tagName) + '/customers');
  const list = Array.isArray(res) ? res : (res.data || []);
  window.waTagState.customersByTag[tagName] = list;
  return list;
}

async function _allCustomers() {
  if (window.waTagState.allCustomers) return window.waTagState.allCustomers;
  const all  = [];
  let   page = 1;
  for (;;) {
    const res  = await WA_API.get('/customers?page=' + page);
    const data = res.data || (Array.isArray(res) ? res : []);
    all.push(...data);
    if (!res.last_page || page >= res.last_page) break;
    page++;
  }
  window.waTagState.allCustomers = all;
  return all;
}

// ── All tag names available (for pickers) ────────────────────

function allTagNames() {
  return Array.from(new Set([
    ...WA_SYSTEM_TABS.slice(1), // skip 'All'
    ...window.waTagState.customTabs,
    ...window.waTagState.tags,
  ]));
}

// ── Custom category creation ──────────────────────────────────

function showCreateTagModal() {
  showModal('Create Category', `
    <form class="wa-form">
      <label>Category Name
        <input name="name" placeholder="e.g. VIP, Bulk Buyer…" required maxlength="100">
      </label>
      <div class="wa-modal-err" style="display:none"></div>
      <button type="submit">Create</button>
    </form>
  `, async (data) => {
    const name = (data.name || '').trim();
    if (!name) throw new Error('Name is required.');
    const taken = new Set([...WA_SYSTEM_TABS, ...window.waTagState.customTabs, ...window.waTagState.tags]);
    if (taken.has(name)) throw new Error('Category already exists.');
    await createCustomTag(name);
  });
}

async function createCustomTag(name) {
  const trimmed = name.trim();
  if (!window.waTagState.customTabs.includes(trimmed)) {
    window.waTagState.customTabs.push(trimmed);
    await new Promise(r =>
      chrome.storage.local.set({ waCustomTabs: window.waTagState.customTabs }, r)
    );
  }
  _appendCustomTabButton(trimmed, true);
}

function _appendCustomTabButton(name, autoSelect) {
  const tabbar = document.getElementById('wa-ai-tabbar');
  if (!tabbar) return;

  const escaped = CSS.escape(name);
  const existing = tabbar.querySelector('[data-tab="' + escaped + '"]');
  if (existing) {
    if (autoSelect) handleTabClick(existing);
    return;
  }

  const btn = document.createElement('button');
  btn.dataset.tab = name;
  btn.textContent = name;
  btn.addEventListener('click', () => handleTabClick(btn));

  const plusBtn = tabbar.querySelector('[data-tab="+"]');
  const tabs    = tabbar.querySelector('.wa-tabs');
  if (tabs) tabs.insertBefore(btn, plusBtn);

  if (autoSelect) handleTabClick(btn);
}

// ── Tag assignment API calls (used from sidebar) ─────────────

async function addTagToCustomer(customerId, tagName) {
  await WA_API.post('/customers/' + customerId + '/tags', { tag: tagName });
  delete window.waTagState.customersByTag[tagName];
  window.waTagState.allCustomers = null;

  const cache = window.waTagState.customerTagsCache;
  if (!cache[customerId]) cache[customerId] = [];
  if (!cache[customerId].includes(tagName)) cache[customerId].push(tagName);

  if (!window.waTagState.tags.includes(tagName)) window.waTagState.tags.push(tagName);
}

async function removeTagFromCustomer(customerId, tagName) {
  await WA_API.delete('/customers/' + customerId + '/tags/' + encodeURIComponent(tagName));
  delete window.waTagState.customersByTag[tagName];
  window.waTagState.allCustomers = null;

  const cache = window.waTagState.customerTagsCache;
  if (cache[customerId]) {
    cache[customerId] = cache[customerId].filter(t => t !== tagName);
  }
}
