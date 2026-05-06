const WA_COMMANDS = [
  { key: 'order',          label: 'Order',             desc: 'Create a new order',           panel: 'order' },
  { key: 'complaint',      label: 'Complaint',         desc: 'Open a complaint ticket',      panel: 'complaint' },
  { key: 'note',           label: 'Add Note',          desc: 'Add a note for this user',     panel: 'note' },
  { key: 'address',        label: 'Address',           desc: 'Capture user address',         panel: 'address' },
  { key: 'products',       label: 'Show all products', desc: 'Send products PDF (todo)',     panel: 'products-pdf' },
  { key: 'select-product', label: 'Select product',    desc: 'Pick a product to send',       panel: 'select-product' },
];

let waChatInput    = null;
let waDropdown     = null;
let waMatches      = WA_COMMANDS.slice();
let waHighlighted  = 0;
let waJustExecuted = false;

function findChatInput() {
  return document.querySelector(
    'footer div[contenteditable="true"][role="textbox"], ' +
    '#main footer div[contenteditable="true"]'
  );
}

function getChatInputText(input) {
  return (input.innerText || '').replace(/​/g, '');
}

function clearChatInput(input) {
  if (!input) return;
  input.focus();
  const sel = window.getSelection();
  const range = document.createRange();
  range.selectNodeContents(input);
  sel.removeAllRanges();
  sel.addRange(range);
  document.execCommand('delete', false, null);
}

function insertIntoChatInput(text) {
  const input = findChatInput();
  if (!input) return;
  input.focus();
  document.execCommand('insertText', false, text);
}
window.insertIntoChatInput = insertIntoChatInput;

function ensureDropdown() {
  if (waDropdown) return waDropdown;
  waDropdown = document.createElement('div');
  waDropdown.id = 'wa-ai-cmd-dropdown';
  waDropdown.style.display = 'none';
  document.body.appendChild(waDropdown);
  return waDropdown;
}

function positionDropdown(input) {
  const r = input.getBoundingClientRect();
  waDropdown.style.left   = `${r.left}px`;
  waDropdown.style.bottom = `${window.innerHeight - r.top + 6}px`;
  waDropdown.style.width  = `${Math.min(Math.max(r.width, 280), 380)}px`;
}

function renderDropdown() {
  if (!waDropdown) return;
  if (waMatches.length === 0) {
    waDropdown.innerHTML = `<div class="wa-cmd-empty">No matching commands</div>`;
    return;
  }
  waDropdown.innerHTML = waMatches.map((cmd, i) => `
    <div class="wa-cmd-item${i === waHighlighted ? ' active' : ''}" data-idx="${i}">
      <span class="wa-cmd-label">~ ${cmd.label}</span>
      <span class="wa-cmd-desc">${cmd.desc}</span>
    </div>
  `).join('');
  waDropdown.querySelectorAll('.wa-cmd-item').forEach((el) => {
    el.addEventListener('mouseenter', () => {
      waHighlighted = parseInt(el.dataset.idx, 10);
      waDropdown.querySelectorAll('.wa-cmd-item').forEach((n, i) => {
        n.classList.toggle('active', i === waHighlighted);
      });
    });
    el.addEventListener('mousedown', (e) => {
      e.preventDefault();
      const idx = parseInt(el.dataset.idx, 10);
      executeCommand(waMatches[idx]);
    });
  });
}

function showDropdown(input) {
  ensureDropdown();
  waDropdown.style.display = 'block';
  positionDropdown(input);
  renderDropdown();
}

function hideDropdown() {
  if (waDropdown) waDropdown.style.display = 'none';
}

function isDropdownVisible() {
  return waDropdown && waDropdown.style.display === 'block';
}

function filterCommands(query) {
  const q = query.replace(/^~/, '').toLowerCase().trim();
  if (!q) return WA_COMMANDS.slice();
  return WA_COMMANDS.filter(
    (c) => c.label.toLowerCase().includes(q) || c.key.includes(q)
  );
}

function findCommandByText(text) {
  const t = text.replace(/^~/, '').toLowerCase().trim();
  return WA_COMMANDS.find(
    (c) => c.label.toLowerCase() === t || c.key === t
  );
}

function currentSender() {
  return typeof getSender === 'function' ? getSender() : 'Unknown';
}

function executeCommand(cmd) {
  if (!cmd) return;
  waJustExecuted = true;
  clearChatInput(waChatInput);
  hideDropdown();
  console.log('[WA Assistant] Command executed:', cmd.key);
  if (typeof setSidebarPanel === 'function') {
    setSidebarPanel(cmd.panel, { sender: currentSender() });
  }
}

function onChatInput() {
  setTimeout(() => {
    if (!waChatInput) return;
    if (waJustExecuted) {
      waJustExecuted = false;
      hideDropdown();
      return;
    }
    const text = getChatInputText(waChatInput);
    if (text.startsWith('~')) {
      waMatches = filterCommands(text);
      waHighlighted = 0;
      showDropdown(waChatInput);
    } else {
      hideDropdown();
    }
  }, 0);
}

function onChatKeyUp(e) {
  const NAV_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
                    'Enter', 'Tab', 'Escape', 'Shift', 'Control', 'Alt', 'Meta'];
  if (NAV_KEYS.includes(e.key)) return;
  onChatInput();
}

function onChatKeyDown(e) {
  if (!waChatInput) return;
  const text = getChatInputText(waChatInput);
  const isCmdLine = text.startsWith('~');
  const visible = isDropdownVisible();

  if (e.key === 'Escape' && visible) {
    e.stopPropagation();
    hideDropdown();
    return;
  }

  if (visible && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
    e.preventDefault();
    e.stopPropagation();
    if (waMatches.length === 0) return;
    waHighlighted =
      e.key === 'ArrowDown'
        ? (waHighlighted + 1) % waMatches.length
        : (waHighlighted - 1 + waMatches.length) % waMatches.length;
    renderDropdown();
    return;
  }

  if ((e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) && isCmdLine) {
    e.preventDefault();
    e.stopPropagation();
    if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
    const cmd =
      (visible && waMatches[waHighlighted]) || findCommandByText(text);
    if (!cmd) {
      console.log('[WA Assistant] Unknown command:', text);
      clearChatInput(waChatInput);
      hideDropdown();
      return;
    }
    executeCommand(cmd);
  }
}

function bindChatInput(input) {
  if (input.dataset.waCmdBound === 'true') return;
  input.dataset.waCmdBound = 'true';
  input.addEventListener('input', onChatInput);
  input.addEventListener('keyup', onChatKeyUp);
  input.addEventListener('keydown', onChatKeyDown, true);
  input.addEventListener('blur', () => setTimeout(hideDropdown, 150));
  console.log('[WA Assistant] Command palette bound to chat input');
}

function initCommandPalette() {
  setInterval(() => {
    const input = findChatInput();
    if (input && input !== waChatInput) {
      waChatInput = input;
      bindChatInput(input);
    }
    if (!input && isDropdownVisible()) hideDropdown();
    if (input && isDropdownVisible()) positionDropdown(input);
  }, 1000);
}
