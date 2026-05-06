function waitForWhatsApp() {
  return new Promise((resolve) => {
    const interval = setInterval(() => {
      const app = document.querySelector('#app');
      if (app) {
        clearInterval(interval);
        resolve();
      }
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
let msgSeq          = 0; // global counter for same-minute tiebreaking

// Session-only chat history keyed by contact name
// { "Wife": { messages: [{id, direction, timestamp, date, seq, contact, text}], seenIds: Set } }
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

// "5:27 AM, 5/2/2026" → Date object; returns null if unparseable
function parseWaDate(raw) {
  // raw = "5:27 AM, 5/2/2026" → rearrange to "5/2/2026 5:27 AM"
  const parts = raw.split(', ');
  if (parts.length !== 2) return null;
  const d = new Date(`${parts[1]} ${parts[0]}`);
  return isNaN(d) ? null : d;
}

function parseMsgNode(msgEl) {
  const isOut = !!msgEl.querySelector('.message-out');
  const isIn  = !!msgEl.querySelector('.message-in');
  if (!isOut && !isIn) return null;

  // data-pre-plain-text format: "[5:27 AM, 5/2/2026] ROYAL: "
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
    timestamp: match[1],           // "5:27 AM, 5/2/2026"
    date:      parseWaDate(match[1]),
    seq:       msgSeq++,           // tiebreaker: DOM insertion order within same minute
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
    console.log('[WA Assistant] New message — full log:', window.waChatLog[chatName]?.messages);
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

async function init() {
  console.log('[WA Assistant] Waiting for WhatsApp to load...');
  await waitForWhatsApp();
  console.log('[WA Assistant] WhatsApp detected. Injecting UI...');

  injectTopbar();
  injectSidebar();
  showNotification();
  adjustLayout();
  observeMessages();
  initCommandPalette();
}

init();
