// ecomExtractor — routes to the right site extractor and persists the result.
// Extraction is MANUAL: triggered by the popup sending { type: 'ecom-extract' }.
// Results are stored in:
//   chrome.storage.local → "ecom_last_product"   (single, always latest)
//   chrome.storage.local → "ecom_extracted_items" (array; existing entries updated by id)

(function () {
  const host = location.hostname;

  const EXTRACTORS = {
    amazon: () => typeof window._amazonExtract === 'function' ? window._amazonExtract() : null,
  };

  function pickExtractor() {
    if (host.includes('amazon.')) return EXTRACTORS.amazon;
    return null;
  }

  // ── FNV-1a 32-bit → base-36  (max 7 chars, same hash for same string) ─────
  function _hashId(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h = (Math.imul(h ^ str.charCodeAt(i), 0x01000193)) >>> 0;
    }
    return h.toString(36); // e.g. "1z3kq8f"
  }

  // ── Clean URL: strip noise, keep canonical form ───────────────────────────
  function _cleanUrl(url, source) {
    try {
      const u = new URL(url);
      if (source === 'amazon') {
        // Keep only /dp/{ASIN} — everything else is tracking/referral noise
        const m = u.pathname.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})/i);
        if (m) return `${u.origin}/dp/${m[1]}`;
      }
      // Generic: strip query params and fragment, trim trailing slash
      return `${u.origin}${u.pathname.replace(/\/$/, '')}`;
    } catch {
      return url;
    }
  }

  // ── Upsert into the accumulated array (match by id, update if found) ──────
  function _upsert(item) {
    chrome.storage.local.get({ ecom_extracted_items: [] }, (store) => {
      const items = store.ecom_extracted_items;
      const idx   = items.findIndex(i => i.id === item.id);
      if (idx >= 0) items[idx] = item; // update existing
      else          items.push(item);  // new product
      chrome.storage.local.set({ ecom_extracted_items: items });
    });
  }

  function run(sendResponse) {
    const extractor = pickExtractor();
    if (!extractor) {
      sendResponse && sendResponse({ ok: false, reason: 'unsupported site' });
      return;
    }

    const data = extractor();
    if (!data || !data.name) {
      sendResponse && sendResponse({ ok: false, reason: 'not a product page' });
      return;
    }

    const cleanUrl  = _cleanUrl(data.url || location.href, data.source);
    const id        = _hashId(cleanUrl);
    const available = !!(data.price && data.price.price);

    const item = {
      ...data,
      id,
      url:         cleanUrl,
      available,
      extractedAt: new Date().toISOString(),
    };

    window.ecomLastProduct = item;
    chrome.storage.local.set({ ecom_last_product: item });
    _upsert(item);

    console.log(`[ecomExtractor] ${available ? '✓' : '✗ unavailable'} "${item.name}" id:${id}`, item);
    sendResponse && sendResponse({ ok: true });
  }

  // Listen for manual trigger from popup
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg.type === 'ecom-extract') {
      run(sendResponse);
      return true; // keep channel open for async sendResponse
    }
  });
})();
