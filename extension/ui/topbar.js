function injectTopbar() {
  if (document.getElementById('wa-ai-topbar')) return;

  // ── Row 1: Menu bar ──────────────────────────────────────
  const menubar = document.createElement('div');
  menubar.id = 'wa-ai-topbar';
  menubar.innerHTML = `
    <img class="wa-logo" src="${chrome.runtime.getURL('assets/logo-name.png')}" alt="VyaparLy" />
    <nav class="wa-menu">
      <button data-menu="Analytics">Analytics</button>
      <button data-menu="My Products">My Products</button>
      <button data-menu="Support Tickets">Support Tickets</button>
      <button data-menu="Settings">Settings</button>
    </nav>
    <div class="wa-topbar-actions">
      <button class="wa-crud-btn" data-action="customer">+ Customer</button>
      <button class="wa-crud-btn" data-action="order">+ Order</button>
      <button class="wa-crud-btn" data-action="complaint">+ Complaint</button>
      <button class="wa-crud-btn" data-action="return">+ Return</button>
    </div>
    <div class="wa-topbar-spacer"></div>
    <div class="wa-user-profile">
      <button class="wa-user-btn" id="wa-user-btn">
        <span id="wa-user-name">Loading…</span>
        <span class="wa-user-caret">▾</span>
      </button>
      <div class="wa-user-dropdown" id="wa-user-dropdown" style="display:none">
        <button class="wa-dd-item" data-action="dashboard">Dashboard</button>
        <button class="wa-dd-item" data-action="logout">Logout</button>
      </div>
    </div>
  `;

  chrome.storage.local.get(['waEmail'], ({ waEmail }) => {
    const el = document.getElementById('wa-user-name');
    if (el) el.textContent = window.waToken ? (waEmail || 'Account') : 'Not Connected';
  });

  menubar.querySelectorAll('[data-menu]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (!window.waToken) { focusSidebarConnect(); return; }
      console.log('[WA Assistant] Menu clicked:', btn.dataset.menu);
    });
  });

  menubar.querySelectorAll('.wa-crud-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      if (!window.waToken) { focusSidebarConnect(); return; }
      openCrudModal(btn.dataset.action);
    });
  });

  // ── Row 2: Tab bar (customer segmentation) ──────────────
  const tabbar = document.createElement('div');
  tabbar.id = 'wa-ai-tabbar';
  tabbar.innerHTML = `
    <div class="wa-tabs">
      <button data-tab="All" class="wa-tab-active">All</button>
      <button data-tab="New Orders">New Orders</button>
      <button data-tab="Recurring">Recurring</button>
      <button data-tab="Obnoxious">Obnoxious</button>
      <button data-tab="Payment Issue">Payment Issue</button>
      <button data-tab="+" title="Create category">+</button>
    </div>
  `;

  tabbar.querySelectorAll('button').forEach(btn => {
    btn.addEventListener('click', () => handleTabClick(btn));
  });

  document.body.appendChild(menubar);
  document.body.appendChild(tabbar);

  // User dropdown toggle — one global listener so it also closes on outside click
  document.addEventListener('click', (e) => {
    const dd      = document.getElementById('wa-user-dropdown');
    const userBtn = document.getElementById('wa-user-btn');
    if (!dd) return;
    if (userBtn && userBtn.contains(e.target)) {
      dd.style.display = dd.style.display === 'none' ? 'block' : 'none';
      return;
    }
    if (!dd.contains(e.target)) dd.style.display = 'none';
  });

  menubar.querySelectorAll('.wa-dd-item').forEach(btn => {
    btn.addEventListener('click', () => {
      const dd = document.getElementById('wa-user-dropdown');
      if (dd) dd.style.display = 'none';
      if (btn.dataset.action === 'logout') {
        if (window.waToken) doLogout();
        else focusSidebarConnect();
      }
      if (btn.dataset.action === 'dashboard') window.open(WA_API.BASE.replace('/api/v1', ''), '_blank');
    });
  });
}

function setTopbarUser(email) {
  const el = document.getElementById('wa-user-name');
  if (!el) return;
  el.textContent = email || 'Not Connected';
}

// ── Helpers ──────────────────────────────────────────────

function _mobileFieldHtml(senderVal) {
  return `
    <label>Mobile Number (required)
      <input name="mobile_number" type="tel" placeholder="+91XXXXXXXXXX"
             value="${senderVal}" required>
    </label>
  `;
}

function _currentSenderMobile() {
  const sender = typeof getSender === 'function' ? getSender() : '';
  return /^[\d\s+\-()‎]{7,20}$/.test(sender.trim())
    ? sender.trim().replace(/[\s‎]/g, '')
    : '';
}

// ── CRUD modal launcher ───────────────────────────────────

function openCrudModal(action) {
  const mobile = _currentSenderMobile();
  const mobileField = _mobileFieldHtml(mobile);

  if (action === 'customer') {
    showModal('New Customer', `
      <form class="wa-form">
        ${mobileField}
        <label>Name<input name="name" placeholder="Customer name"></label>
        <label>Note<textarea name="note" rows="2" placeholder="Optional note"></textarea></label>
        <div class="wa-modal-err" style="display:none"></div>
        <button type="submit">Save Customer</button>
      </form>
    `, async (data) => {
      await WA_API.post('/customers', {
        mobile_number: data.mobile_number,
        name:  data.name  || undefined,
        note:  data.note  || undefined,
      });
    });

  } else if (action === 'order') {
    showModal('New Order', `
      <form class="wa-form">
        ${mobileField}
        <label>Customer Name (optional)<input name="cust_name" placeholder="For lookup"></label>
        <label>Product ID (UUID)
          <input name="product_id" placeholder="Paste UUID from dashboard" required>
        </label>
        <label>Quantity<input name="quantity" type="number" min="1" value="1" required></label>
        <label>Delivery Name<input name="name" placeholder="Recipient name" required></label>
        <label>Address Line 1<input name="address1" required></label>
        <label>City<input name="city" required></label>
        <label>State<input name="state" required></label>
        <label>Pincode<input name="pincode" required></label>
        <label>Note<textarea name="note" rows="2"></textarea></label>
        <div class="wa-modal-err" style="display:none"></div>
        <button type="submit">Create Order</button>
      </form>
    `, async (data) => {
      const customer = await WA_API.post('/customers/find-or-create', {
        mobile_number: data.mobile_number,
        name: data.cust_name || undefined,
      });
      await WA_API.post('/orders', {
        customer_id: customer.id,
        product_id:  data.product_id,
        quantity:    parseInt(data.quantity, 10),
        name:        data.name,
        address1:    data.address1,
        city:        data.city,
        state:       data.state,
        pincode:     data.pincode,
        note:        data.note || undefined,
      });
    });

  } else if (action === 'complaint') {
    showModal('New Complaint', `
      <form class="wa-form">
        ${mobileField}
        <label>Description<textarea name="description" rows="4" required></textarea></label>
        <label>Status
          <select name="status">
            <option value="pending" selected>Pending</option>
            <option value="resolved">Resolved</option>
          </select>
        </label>
        <div class="wa-modal-err" style="display:none"></div>
        <button type="submit">File Complaint</button>
      </form>
    `, async (data) => {
      const customer = await WA_API.post('/customers/find-or-create', {
        mobile_number: data.mobile_number,
      });
      await WA_API.post('/complaints', {
        customer_id: customer.id,
        description: data.description,
        status:      data.status,
      });
    });

  } else if (action === 'return') {
    showModal('New Return', `
      <form class="wa-form">
        <label>Order ID (UUID)
          <input name="order_id" placeholder="Paste order UUID" required>
        </label>
        <label>Status
          <select name="status">
            <option value="requested" selected>Requested</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
        </label>
        <label>Refund Status
          <select name="refund_status">
            <option value="pending" selected>Pending</option>
            <option value="done">Done</option>
          </select>
        </label>
        <label>Note<textarea name="note" rows="2"></textarea></label>
        <div class="wa-modal-err" style="display:none"></div>
        <button type="submit">Create Return</button>
      </form>
    `, async (data) => {
      await WA_API.post('/returns', {
        order_id:      data.order_id,
        status:        data.status,
        refund_status: data.refund_status,
        note:          data.note || undefined,
      });
    });
  }
}
