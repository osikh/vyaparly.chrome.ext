window.waContactInfo = window.waContactInfo || {};

// Matches phone numbers: optional +, digits/spaces/dashes/parens, 7–20 chars
// Includes the zero-width non-joiner (‎) WhatsApp occasionally injects
const _PHONE_RE = /^[\d\s+\-()‎‏]{7,20}$/;

function parseContactDrawer(text) {
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  if (lines.length < 2) return null;

  // Group chats start with "Group info"
  if (lines[0] === 'Group info') return { type: 'group' };
  if (lines[0] !== 'Contact info') return null;

  // ── Business chat ────────────────────────────────────────────
  // Verified:   Name → Phone → Category
  // Unverified: Phone → Name → Category
  if (lines.includes('This is a business account.')) {
    // Verified:   Name(1) → Phone(2) → Category(3)
    // Unverified: Phone(1) → Name(2)  → Category(3)
    let name, phone;
    if (_PHONE_RE.test(lines[1])) {
      phone = lines[1];
      name  = lines[2] || '';
    } else {
      name  = lines[1];
      phone = _PHONE_RE.test(lines[2]) ? lines[2] : '';
    }
    const verified = !_PHONE_RE.test(lines[1]);
    const category = (lines[3] == 'Add' ? '' : lines[3]) || '';
    const email    = lines.find(l => /^[^\s@]+@[^\s@]+\.[^\s]+$/.test(l)) || '';
    return { type: 'business', verified, name, phone, category, email };
  }

  // ── Personal chat ─────────────────────────────────────────
  // When no name is saved, lines[1] is the phone number itself
  let name, phone;
  // Unknown contact
  if (_PHONE_RE.test(lines[1])) {
    name  = lines[2]?.includes("~") ? lines[2].replace("~", "") : '';
    phone = lines[1];
  } else {
    name  = lines[1] || '';
    phone = _PHONE_RE.test(lines[2]) ? lines[2] : '';
  }

  const aboutIdx = lines.indexOf('About');
  const about    = (aboutIdx !== -1 && lines[aboutIdx + 1]) ? lines[aboutIdx + 1] : '';
  return { type: 'personal', name, phone, about };
}

function _closeContactDrawer() {
  const btn =
    document.querySelector('[data-testid="btn-back"]') ||
    document.querySelector('button[aria-label="Back"]') ||
    document.querySelector('button[aria-label="Close"]');
  if (btn) btn.click();
}

function extractContactInfo(chatName) {
  if (window.waContactInfo[chatName]) return;

  // If drawer is already open (edge case), read it directly
  const existing = document.querySelector('[data-testid="chat-info-drawer"]');
  if (existing) {
    const info = parseContactDrawer(existing.innerText);
    if (info && info.type !== 'group') {
      window.waContactInfo[chatName] = info;
      console.log('[WA Assistant] Contact info (from open drawer):', info);
    }
    return;
  }

  const header = document.querySelector(
    '#main[data-testid="conversation-panel-wrapper"] ' +
    'header[data-testid="conversation-header"] ' +
    'div[data-testid="conversation-info-header"]'
  );
  if (!header) return;

  header.click();

  let attempts = 0;
  const poll = setInterval(() => {
    const drawer = document.querySelector('[data-testid="chat-info-drawer"]');
    if (!drawer) {
      if (++attempts > 30) clearInterval(poll); // 3 s timeout
      return;
    }

    // Wait until at least 3 lines are rendered (type, name, phone)
    const lines = drawer.innerText.split('\n').filter(l => l.trim());
    if (lines.length < 3) {
      if (++attempts > 30) clearInterval(poll);
      return;
    }

    clearInterval(poll);
    const info = parseContactDrawer(drawer.innerText);

    _closeContactDrawer();

    if (!info || info.type === 'group') return;

    window.waContactInfo[chatName] = info;
    console.log('[WA Assistant] Contact info extracted:', info);
  }, 100);
}
