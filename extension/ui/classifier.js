const ORDER_KW = [
  "order", "place order", "bhej do", "chahiye", "send", "book",
  "cod", "cash on delivery", "qty", "quantity", "kitne", "kitna",
];

const COMPLAINT_KW = [
  "problem", "issue", "complaint", "return", "refund",
  "replace", "defect", "damage", "galat", "wrong item",
  "late", "delay", "not received",
];

const ADDRESS_KW = [
  "address", "addr", "pin", "pincode", "landmark",
  "near", "street", "road", "sector", "block", "village",
  "city", "state",
];

const TH = { order: 4, complaint: 4, address: 4 };

function normalize(t) {
  return t
    .toLowerCase()
    .replace(/[^\w\s₹.,/-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function scoreMessage(msg) {
  const t = normalize(msg.text);
  const score = { order: 0, complaint: 0, address: 0 };

  ORDER_KW.forEach((k) => { if (t.includes(k)) score.order += 2; });
  COMPLAINT_KW.forEach((k) => { if (t.includes(k)) score.complaint += 2; });
  ADDRESS_KW.forEach((k) => { if (t.includes(k)) score.address += 2; });

  if (/₹\s?\d+/.test(t))     score.order   += 2;
  if (/\b\d{5,6}\b/.test(t)) score.address += 2; // PIN-like
  if (t.length > 40 && t.includes(",")) score.address += 1;

  return score;
}

function aggregateScores(windowMsgs) {
  return windowMsgs.reduce(
    (acc, m) => {
      const s = scoreMessage(m);
      acc.order     += s.order;
      acc.complaint += s.complaint;
      acc.address   += s.address;
      return acc;
    },
    { order: 0, complaint: 0, address: 0 }
  );
}

// dedup: chatName → { hash: lastSeenMs }
const _seenEvents = {};
const DEDUP_TTL_MS = 5 * 60 * 1000;

function _eventHash(type, msgs) {
  const tail = msgs.slice(-2).map((m) => m.text).join("|");
  return `${type}::${tail}`;
}

function _isDuplicate(chatName, hash) {
  const seen = _seenEvents[chatName]?.[hash];
  return seen && (Date.now() - seen) < DEDUP_TTL_MS;
}

function _markSeen(chatName, hash) {
  if (!_seenEvents[chatName]) _seenEvents[chatName] = {};
  _seenEvents[chatName][hash] = Date.now();
}

// Returns a candidate event object or null.
// Only call this after an incoming message lands.
function classify(chatName) {
  const log = window.waChatLog?.[chatName];
  if (!log || log.messages.length === 0) return null;

  const win    = log.messages.filter((m) => m.direction === 'IN').slice(-5);
  const scores = aggregateScores(win);

  // Priority: complaint > order > address
  let type = null;
  if (scores.complaint >= TH.complaint)     type = "complaint";
  else if (scores.order >= TH.order)        type = "order";
  else if (scores.address >= TH.address)    type = "address";
  if (!type) return null;

  const hash = _eventHash(type, win);
  if (_isDuplicate(chatName, hash)) return null;
  _markSeen(chatName, hash);

  const snippet = win.map((m) => `[${m.direction}] ${m.text}`).join("\n");
  const amount  = win
    .map((m) => m.text.match(/₹\s?\d[\d,]*/)?.[0])
    .filter(Boolean)
    .pop() || null;

  return { type, chatName, snippet, scores, amount, ts: Date.now() };
}
