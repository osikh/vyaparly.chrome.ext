function waitForWhatsApp() {
  return new Promise((resolve) => {
    const interval = setInterval(() => {
      const app = document.querySelector('#app');
      if (app) { clearInterval(interval); resolve(); }
    }, 500);
  });
}

function adjustLayout() {
  const app = document.querySelector('#app');
  if (!app) return;
  app.style.marginTop   = '80px';
  app.style.height      = 'calc(100vh - 80px)';
  app.style.marginRight = '300px';
  app.style.width       = 'calc(100% - 300px)';
}

let activeObserver  = null;
let currentChatName = null;
let msgSeq          = 0;

window.waChatLog = {};

function getSender() {
  return (
    document
      .querySelector(
        '#main[data-testid="conversation-panel-wrapper"] ' +
        'header[data-testid="conversation-header"] ' +
        'div[data-testid="conversation-info-header"] span:first-child'
      )
      ?.innerText || 'Unknown'
  );
}

function parseWaDate(raw) {
  const parts = raw.split(', ');
  if (parts.length !== 2) return null;
  const d = new Date(`${parts[1]} ${parts[0]}`);
  return isNaN(d) ? null : d;
}

function parseMsgNode(msgEl) {
  const isOut = !!msgEl.querySelector('.message-out');
  const isIn  = !!msgEl.querySelector('.message-in');
  if (!isOut && !isIn) return null;

  const copyable = msgEl.querySelector('.copyable-text[data-pre-plain-text]');
  if (!copyable) return null;

  const raw   = copyable.getAttribute('data-pre-plain-text');
  const match = raw?.match(/^\[(.+?)\]\s(.+?):\s*$/);
  if (!match) return null;

  const textEl = msgEl.querySelector('[data-testid="selectable-text"]');
  const text   = textEl?.innerText?.trim();
  if (!text) return null;

  return {
    id:        msgEl.getAttribute('data-id'),
    direction: isOut ? 'OUT' : 'IN',
    timestamp: match[1],
    date:      parseWaDate(match[1]),
    seq:       msgSeq++,
    contact:   match[2],
    text,
  };
}

function sortMessages(messages) {
  messages.sort((a, b) => {
    if (a.date && b.date) {
      const diff = a.date - b.date;
      if (diff !== 0) return diff;
    }
    return a.seq - b.seq;
  });
}

function storeMsg(chatName, msg) {
  if (!window.waChatLog[chatName]) {
    window.waChatLog[chatName] = { messages: [], seenIds: new Set() };
  }
  const log = window.waChatLog[chatName];
  if (msg.id && log.seenIds.has(msg.id)) return;
  if (msg.id) log.seenIds.add(msg.id);
  log.messages.push(msg);
  sortMessages(log.messages);
}

function loadExistingMessages(chatName) {
  const panel = document.querySelector(
    '#main[data-testid="conversation-panel-wrapper"] ' +
    'div[data-testid="conversation-panel-body"]'
  );
  if (!panel) return;

  panel.querySelectorAll('[data-id]').forEach((el) => {
    const msg = parseMsgNode(el);
    if (msg) storeMsg(chatName, msg);
  });

  const count = window.waChatLog[chatName]?.messages.length ?? 0;
  console.log(`[WA Assistant] Loaded ${count} messages for: ${chatName}`);
}

function processAddedNode(node, chatName) {
  if (node.nodeType !== 1) return;
  const candidates = [];
  if (node.hasAttribute('data-id')) candidates.push(node);
  node.querySelectorAll('[data-id]').forEach((el) => candidates.push(el));
  candidates.forEach((el) => {
    const msg = parseMsgNode(el);
    if (!msg) return;
    storeMsg(chatName, msg);

    if (msg.direction !== 'IN') return;
    const event = classify(chatName);
    if (event) {
      console.log(
        `[WA Assistant] DETECTED ${event.type.toUpperCase()} in "${chatName}" | scores:`,
        event.scores,
        '| snippet:', event.snippet
      );
      showEventCard(event);
    }
  });
}

function attachObserverTo(target, chatName) {
  if (activeObserver) activeObserver.disconnect();

  loadExistingMessages(chatName);

  activeObserver = new MutationObserver((mutations) => {
    mutations.forEach((mutation) => {
      mutation.addedNodes.forEach((node) => processAddedNode(node, chatName));
    });
  });

  activeObserver.observe(target, { childList: true, subtree: true });
  console.log('[WA Assistant] Observer attached — chat:', chatName);

  // Extract contact info for personal/business chats (skips groups automatically)
  setTimeout(() => extractContactInfo(chatName), 2000);
}

function observeMessages() {
  setInterval(() => {
    const chatBody = document.querySelector(
      '#main[data-testid="conversation-panel-wrapper"] ' +
      'div[data-testid="conversation-panel-body"]'
    );
    const chatName = getSender();

    if (chatBody && chatName !== currentChatName) {
      currentChatName = chatName;
      attachObserverTo(chatBody, chatName);
    }
  }, 1000);
}

function bootExtension() {
  console.log('[WA Assistant] Injecting UI...');
  injectTopbar();
  injectSidebar();
  showNotification();
  adjustLayout();
  loadTagsOnInit();
  observeMessages();
  initCommandPalette();
}

async function init() {
  console.log('[WA Assistant] Waiting for WhatsApp...');
  await waitForWhatsApp();

  const { token, waEmail } = await new Promise(r =>
    chrome.storage.local.get(['token', 'waEmail'], d => r(d))
  );
  window.waToken = token || null;

  bootExtension(); // always boot — sidebar shows connect panel when not connected

  // Re-sync when WhatsApp tab comes back to foreground (storage events can be
  // missed while the tab is hidden and Chrome throttles background content scripts)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    chrome.storage.local.get(['token', 'waEmail'], ({ token, waEmail }) => {
      const wasConnected = !!window.waToken;
      const isConnected  = !!token;
      window.waToken = token || null;
      if (isConnected === wasConnected) return; // no change, leave UI alone
      if (isConnected) {
        if (typeof setTopbarUser === 'function') setTopbarUser(waEmail || 'Account');
        if (typeof setSidebarPanel === 'function') setSidebarPanel(null);
      } else {
        if (typeof setTopbarUser === 'function') setTopbarUser(null);
        if (typeof focusSidebarConnect === 'function') focusSidebarConnect();
      }
    });
  });

  // React when dashboard connects/disconnects the extension
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (!changes.token) return;

    window.waToken = changes.token.newValue || null;

    if (window.waToken) {
      chrome.storage.local.get('waEmail', ({ waEmail }) => {
        if (typeof setTopbarUser === 'function') setTopbarUser(waEmail || 'Account');
      });
      if (typeof setSidebarPanel === 'function') setSidebarPanel(null);
      if (typeof showToast === 'function') showToast('Connected to VyaparLy!');
    } else {
      if (typeof setTopbarUser === 'function') setTopbarUser(null);
      if (typeof focusSidebarConnect === 'function') focusSidebarConnect();
    }
  });
}

init();
