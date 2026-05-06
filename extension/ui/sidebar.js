function injectSidebar() {
  if (document.getElementById('wa-ai-sidebar')) return;

  const sidebar = document.createElement('div');
  sidebar.id = 'wa-ai-sidebar';
  sidebar.innerHTML = `
    <div class="wa-sb-header">
      <h3 id="wa-sb-title">Assistant Panel</h3>
      <button class="wa-sb-close" title="Close panel">×</button>
    </div>
    <div id="wa-sb-content">
      <p class="wa-sb-hint">Type <code>~</code> in the chat box to see commands.</p>
    </div>
  `;
  document.body.appendChild(sidebar);

  sidebar.querySelector('.wa-sb-close').addEventListener('click', () => setSidebarPanel(null));

  // Show connect panel immediately if not authenticated
  if (!window.waToken) {
    setTimeout(() => setSidebarPanel('connect'), 0);
  }
}

// ── Connect panel entry point ─────────────────────────────────

function focusSidebarConnect() {
  setSidebarPanel('connect');
  // Pulse the CTA button to draw attention
  setTimeout(() => {
    const btn = document.getElementById('wa-connect-cta');
    if (!btn) return;
    btn.classList.remove('wa-connect-btn-pulse');
    void btn.offsetWidth; // force reflow to restart animation
    btn.classList.add('wa-connect-btn-pulse');
  }, 60);
}

const PANEL_RENDERERS = {
  'connect':        renderConnectPanel,
  'order':          renderOrderPanel,
  'complaint':      renderComplaintPanel,
  'note':           renderNotePanel,
  'address':        renderAddressPanel,
  'products-pdf':   renderProductsPdfPanel,
  'select-product': renderSelectProductPanel,
};

function setSidebarPanel(name, ctx = {}) {
  const title   = document.getElementById('wa-sb-title');
  const content = document.getElementById('wa-sb-content');
  if (!title || !content) return;

  const renderer = name && PANEL_RENDERERS[name];
  if (!renderer) {
    title.textContent = 'Assistant Panel';
    const sender = typeof getSender === 'function' ? getSender() : '';
    content.innerHTML = `
      <div id="wa-tag-widget"></div>
      <p class="wa-sb-hint">Type <code>~</code> in the chat box to see commands.</p>
    `;
    _renderTagWidget(content.querySelector('#wa-tag-widget'), sender);
    return;
  }
  renderer(title, content, ctx);
}

// ── Helpers ──────────────────────────────────────────────

function _mobileFromCtx(ctx) {
  const s = ctx.sender || '';
  return /^[\d\s+\-()‎]{7,20}$/.test(s.trim())
    ? s.trim().replace(/[\s‎]/g, '')
    : '';
}

function _mobileField(ctx) {
  const val = _mobileFromCtx(ctx);
  return `
    <label>Mobile Number (required)
      <input name="mobile_number" type="tel" placeholder="+91XXXXXXXXXX" value="${val}" required>
    </label>
  `;
}

// ── Panel renderers ───────────────────────────────────────

function renderConnectPanel(title, content) {
  title.textContent = 'VyaparLy';
  content.innerHTML = `
    <div class="wa-connect-panel">
      <img src="${chrome.runtime.getURL('assets/logo-name.png')}"
           class="wa-connect-logo" alt="VyaparLy">
      <p class="wa-connect-status">Not Connected</p>
      <p class="wa-connect-hint">
        Log into your VyaparLy dashboard and click<br>
        <strong>"Connect Extension"</strong> to get started.
      </p>
      <a href="${CONFIG.BASE_URL}" target="_blank"
         class="wa-connect-btn" id="wa-connect-cta">
        Open ${CONFIG.isLocal ? 'dev.vyaparly.com' : 'vyaparly.com'} ↗
      </a>
    </div>
  `;
}

function renderOrderPanel(title, content, ctx) {
  title.textContent = `New Order${ctx.sender ? ' — ' + ctx.sender : ''}`;
  content.innerHTML = `
    <form class="wa-form" data-form="order">
      ${_mobileField(ctx)}
      <label>Product ID (UUID)
        <input name="product_id" placeholder="Paste UUID from dashboard" required>
      </label>
      <label>Quantity<input name="quantity" type="number" min="1" value="1" required></label>
      <label>Delivery Name<input name="delivery_name" placeholder="Recipient name" required></label>
      <label>Address<input name="address1" required></label>
      <label>City<input name="city" required></label>
      <label>State<input name="state" required></label>
      <label>Pincode<input name="pincode" required></label>
      <label>Note<textarea name="note" rows="2" placeholder="Delivery instructions, etc."></textarea></label>
      <p class="wa-sb-err" style="display:none"></p>
      <button type="submit">Create Order</button>
    </form>
  `;
  bindForm(content, 'order', ctx);
}

function renderComplaintPanel(title, content, ctx) {
  title.textContent = `New Complaint${ctx.sender ? ' — ' + ctx.sender : ''}`;
  content.innerHTML = `
    <form class="wa-form" data-form="complaint">
      ${_mobileField(ctx)}
      <label>Description<textarea name="description" rows="5" required></textarea></label>
      <label>Status
        <select name="status">
          <option value="pending" selected>Pending</option>
          <option value="resolved">Resolved</option>
        </select>
      </label>
      <p class="wa-sb-err" style="display:none"></p>
      <button type="submit">File Complaint</button>
    </form>
  `;
  bindForm(content, 'complaint', ctx);
}

function renderNotePanel(title, content, ctx) {
  title.textContent = `Add Note${ctx.sender ? ' — ' + ctx.sender : ''}`;
  content.innerHTML = `
    <form class="wa-form" data-form="note">
      ${_mobileField(ctx)}
      <label>Note<textarea name="note" rows="5" placeholder="Anything to remember about this customer…" required></textarea></label>
      <p class="wa-sb-err" style="display:none"></p>
      <button type="submit">Save Note</button>
    </form>
  `;
  bindForm(content, 'note', ctx);
}

function renderAddressPanel(title, content, ctx) {
  title.textContent = `Address${ctx.sender ? ' — ' + ctx.sender : ''}`;
  content.innerHTML = `
    <form class="wa-form" data-form="address">
      ${_mobileField(ctx)}
      <label>Line 1<input name="address1" required></label>
      <label>Line 2<input name="address2"></label>
      <label>City<input name="city" required></label>
      <label>State<input name="state"></label>
      <label>Pincode<input name="pincode"></label>
      <p class="wa-sb-err" style="display:none"></p>
      <button type="submit">Save Address</button>
    </form>
  `;
  bindForm(content, 'address', ctx);
}

function renderProductsPdfPanel(title, content, ctx) {
  title.textContent = 'All Products (PDF)';
  content.innerHTML = `
    <p class="wa-sb-hint">PDF send not implemented yet.</p>
    <p class="wa-sb-hint">Recipient: <strong>${ctx.sender || 'Unknown'}</strong></p>
  `;
}

function renderSelectProductPanel(title, content, ctx) {
  title.textContent = 'Select Product';
  content.innerHTML = `
    <p class="wa-sb-hint">Click a product to insert it into the chat box.</p>
    <div class="wa-products"></div>
  `;

  const list = content.querySelector('.wa-products');

  WA_API.get('/products').then(res => {
    const items = res.data || res;
    if (!Array.isArray(items) || items.length === 0) {
      list.innerHTML = `<p class="wa-sb-hint">No products found.</p>`;
      return;
    }
    list.innerHTML = items.map(p => `
      <button class="wa-product" data-name="${p.name}" data-price="${p.price ?? ''}">
        <span class="wa-product-name">${p.name}</span>
        <span class="wa-product-price">${p.price ?? ''}</span>
      </button>
    `).join('');
    list.querySelectorAll('.wa-product').forEach(btn => {
      btn.addEventListener('click', () => {
        const text = btn.dataset.price
          ? `${btn.dataset.name} — ${btn.dataset.price}`
          : btn.dataset.name;
        if (typeof window.insertIntoChatInput === 'function') window.insertIntoChatInput(text);
      });
    });
  }).catch(() => {
    list.innerHTML = `<p class="wa-sb-hint">Could not load products.</p>`;
  });
}

// ── Customer tag widget (default panel) ──────────────────────

function _renderTagWidget(container, sender) {
  if (!sender || sender === 'Unknown' || !container) {
    if (container) container.style.display = 'none';
    return;
  }

  container.innerHTML = `
    <div class="wa-tag-widget">
      <div class="wa-tag-widget-header">
        <span class="wa-tag-contact" title="${sender}">${sender}</span>
        <button class="wa-tag-load-btn" id="wa-tag-load-btn">Load Tags</button>
      </div>
      <div class="wa-tag-pills" id="wa-tag-pills"></div>
      <div class="wa-tag-add-row" id="wa-tag-add-row" style="display:none">
        <input class="wa-tag-input" id="wa-tag-input" list="wa-tag-datalist"
               placeholder="Tag name…" maxlength="100" autocomplete="off">
        <datalist id="wa-tag-datalist"></datalist>
        <button class="wa-tag-confirm-btn" id="wa-tag-confirm-btn">Add</button>
        <button class="wa-tag-cancel-btn" id="wa-tag-cancel-btn">✕</button>
      </div>
    </div>
  `;

  let customerId = null;

  const loadBtn    = container.querySelector('#wa-tag-load-btn');
  const pillsEl    = container.querySelector('#wa-tag-pills');
  const addRow     = container.querySelector('#wa-tag-add-row');
  const tagInput   = container.querySelector('#wa-tag-input');
  const datalist   = container.querySelector('#wa-tag-datalist');
  const confirmBtn = container.querySelector('#wa-tag-confirm-btn');
  const cancelBtn  = container.querySelector('#wa-tag-cancel-btn');

  function renderPills(tags) {
    const pills = tags.map(t => `
      <span class="wa-tag-pill">
        ${t}<button class="wa-tag-pill-x" data-tag="${t}" title="Remove">×</button>
      </span>`).join('');
    pillsEl.innerHTML = pills +
      `<button class="wa-tag-add-inline-btn">+ Tag</button>`;

    pillsEl.querySelectorAll('.wa-tag-pill-x').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!customerId) return;
        try {
          await removeTagFromCustomer(customerId, btn.dataset.tag);
          renderPills(window.waTagState.customerTagsCache[customerId] || []);
          if (typeof showToast === 'function') showToast('Tag removed');
        } catch (e) {
          if (typeof showToast === 'function') showToast(e.message, true);
        }
      });
    });

    pillsEl.querySelector('.wa-tag-add-inline-btn')?.addEventListener('click', openAddRow);
  }

  function openAddRow() {
    datalist.innerHTML = (typeof allTagNames === 'function' ? allTagNames() : [])
      .map(n => `<option value="${n}">`).join('');
    addRow.style.display = 'flex';
    tagInput.value = '';
    tagInput.focus();
  }

  loadBtn.addEventListener('click', async () => {
    loadBtn.disabled = true;
    loadBtn.textContent = 'Loading…';
    try {
      const mobile = /^[\d\s+\-()‎]{7,20}$/.test(sender.trim())
        ? sender.trim().replace(/[\s‎]/g, '')
        : null;
      if (!mobile) throw new Error('Not a phone number — open a customer chat first.');

      const customer = await WA_API.post('/customers/find-or-create', { mobile_number: mobile });
      customerId = customer.id;

      // Try to get tags from customer detail
      let tags = window.waTagState.customerTagsCache[customerId] || [];
      try {
        const detail = await WA_API.get('/customers/' + customerId);
        if (Array.isArray(detail.tags)) {
          tags = detail.tags.map(t => (typeof t === 'string' ? t : (t.tag || t.name || '')));
          window.waTagState.customerTagsCache[customerId] = tags;
        }
      } catch (_) {}

      loadBtn.style.display = 'none';
      renderPills(tags);
    } catch (e) {
      loadBtn.disabled = false;
      loadBtn.textContent = 'Load Tags';
      if (typeof showToast === 'function') showToast(e.message, true);
    }
  });

  confirmBtn.addEventListener('click', async () => {
    const tagName = (tagInput.value || '').trim();
    if (!tagName || !customerId) return;
    confirmBtn.disabled = true;
    try {
      await addTagToCustomer(customerId, tagName);
      renderPills(window.waTagState.customerTagsCache[customerId] || []);
      addRow.style.display = 'none';
      if (typeof showToast === 'function') showToast('Tag added!');
    } catch (e) {
      if (typeof showToast === 'function') showToast(e.message, true);
    } finally {
      confirmBtn.disabled = false;
    }
  });

  cancelBtn.addEventListener('click', () => { addRow.style.display = 'none'; });

  tagInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); confirmBtn.click(); }
    if (e.key === 'Escape') cancelBtn.click();
  });
}

// ── API-wired form submission ─────────────────────────────

function bindForm(content, kind, ctx) {
  const form = content.querySelector('form');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn   = form.querySelector('[type="submit"]');
    const errEl = form.querySelector('.wa-sb-err');
    if (btn)   { btn.disabled = true; btn.textContent = 'Saving…'; }
    if (errEl)   errEl.style.display = 'none';

    const data   = Object.fromEntries(new FormData(form).entries());
    const mobile = data.mobile_number || _mobileFromCtx(ctx);

    try {
      if (kind === 'order') {
        const customer = await WA_API.post('/customers/find-or-create', {
          mobile_number: mobile,
        });
        await WA_API.post('/orders', {
          customer_id: customer.id,
          product_id:  data.product_id,
          quantity:    parseInt(data.quantity, 10),
          name:        data.delivery_name,
          address1:    data.address1,
          city:        data.city,
          state:       data.state,
          pincode:     data.pincode,
          note:        data.note || undefined,
        });

      } else if (kind === 'complaint') {
        const customer = await WA_API.post('/customers/find-or-create', {
          mobile_number: mobile,
        });
        await WA_API.post('/complaints', {
          customer_id: customer.id,
          description: data.description,
          status:      data.status || 'pending',
        });

      } else if (kind === 'note') {
        const customer = await WA_API.post('/customers/find-or-create', { mobile_number: mobile });
        await WA_API.put(`/customers/${customer.id}`, { note: data.note });

      } else if (kind === 'address') {
        const customer = await WA_API.post('/customers/find-or-create', { mobile_number: mobile });
        await WA_API.put(`/customers/${customer.id}`, {
          address1: data.address1,
          address2: data.address2 || undefined,
          city:     data.city,
          state:    data.state    || undefined,
          pincode:  data.pincode  || undefined,
        });
      }

      content.innerHTML = `<p class="wa-sb-hint" style="color:#37a92f">Saved successfully.</p>`;
      if (typeof showToast === 'function') showToast('Saved!');

    } catch (err) {
      if (errEl) {
        errEl.textContent   = err.message || 'Failed to save.';
        errEl.style.display = 'block';
        errEl.style.color   = '#e05a5a';
      }
      if (btn) { btn.disabled = false; btn.textContent = 'Save'; }
    }
  });
}
