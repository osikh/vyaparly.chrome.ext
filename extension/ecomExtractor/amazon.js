// Amazon product page extractor.
// Exposes window._amazonExtract() — called by index.js.

function _amzText(sel) {
  return document.querySelector(sel)?.innerText?.trim() || '';
}

function _amzExtractImages() {
  const seen = new Set();
  const imgs = [];

  // Only accept CDN images from the main Amazon image host; skip overlays/badges
  function qualify(src) {
    if (!src) return null;
    if (!src.startsWith('https://m.media-amazon.com/images/I/')) return null;
    if (src.toLowerCase().includes('overlay')) return null;
    // Strip size/quality modifiers: "71abc._AC_US40_.jpg" → "71abc.jpg"
    return src.replace(/\._[A-Z_0-9,]+_\./g, '.');
  }

  const main = document.querySelector('#landingImage, #imgTagWrappingLink img');
  const mainUrl = qualify(main?.src);
  if (mainUrl) { seen.add(mainUrl); imgs.push(mainUrl); }

  document.querySelectorAll('#altImages li img, #imageBlock_feature_div img').forEach(img => {
    const url = qualify(img.src);
    if (url && !seen.has(url)) { seen.add(url); imgs.push(url); }
  });

  return imgs;
}

function _amzExtractColor() {
  const label = document.querySelector(
    '#variation_color_name .selection, ' +
    '#variation_color_name span[class*="selection"]'
  );
  if (label) return label.innerText.trim();

  // Older layout: detail bullets
  for (const li of document.querySelectorAll('#detailBullets_feature_div li')) {
    const spans = li.querySelectorAll('span');
    if (spans[0]?.innerText?.toLowerCase().includes('colour') ||
        spans[0]?.innerText?.toLowerCase().includes('color')) {
      return spans[1]?.innerText?.trim() || '';
    }
  }
  return '';
}

function _amzExtractDimensions() {
  // Product details table (newer layout)
  const tableRows = document.querySelectorAll(
    '#productDetails_techSpec_section_1 tr, ' +
    '#productDetails_detailBullets_sections1 tr'
  );
  for (const row of tableRows) {
    const header = row.querySelector('th')?.innerText?.toLowerCase() || '';
    if (header.includes('dimension') || header.includes('size')) {
      return row.querySelector('td')?.innerText?.trim() || '';
    }
  }

  // Older bullet layout
  for (const li of document.querySelectorAll('#detailBullets_feature_div li')) {
    const spans = li.querySelectorAll('span');
    if (spans[0]?.innerText?.toLowerCase().includes('dimension')) {
      return spans[1]?.innerText?.trim() || '';
    }
  }
  return '';
}

function _amzExtractRating() {
  const el = document.querySelector(
    'span[data-hook="rating-out-of-text"], ' +
    'i[data-hook="average-star-rating"] span.a-icon-alt, ' +
    '#averageCustomerReviews .a-icon-alt'
  );
  const match = el?.innerText?.match(/([\d.]+)/);
  return match ? match[1] : '';
}

function _amzExtractReviewCount() {
  const el = document.querySelector(
    '#acrCustomerReviewText, ' +
    'span[data-hook="total-review-count"]'
  );
  if (!el) return 0;
  const match = el.innerText.replace(/,/g, '').match(/\d+/);
  return match ? parseInt(match[0], 10) : 0;
}

function _amzExtractSales() {
  // "1K+ bought in past month" social proof badge
  const badge = document.querySelector(
    '#social-proofing-faceout-content-MAIN span, ' +
    'span[data-testid="social-proofing-faceout-content"]'
  );
  if (badge?.innerText?.trim()) return badge.innerText.trim();

  // Bestseller rank as fallback
  for (const li of document.querySelectorAll('#detailBulletsWrapper_feature_div li')) {
    if (li.innerText.toLowerCase().includes('best seller')) {
      return li.innerText.trim();
    }
  }
  return '';
}

function _amzExtractPrice() {
  const wrapper = document.querySelector('[data-csa-c-content-id="corePriceDisplay_desktop"]');
  if (!wrapper) return null;

  const lines = wrapper.innerText.split('\n').map(l => l.trim()).filter(Boolean);

  // Currency symbol = everything before the first digit on the first price line
  const currencyMatch = lines[0]?.match(/^([^\d]+)/);
  const currency_code = currencyMatch ? currencyMatch[1].trim() : '';

  // Selling price = first number on the first line
  const priceMatch = lines[0]?.match(/([\d,]+)/);
  const price = priceMatch ? parseInt(priceMatch[1].replace(/,/g, ''), 10) : null;

  // MRP = first line that contains "M.R.P." AND has a digit
  const mrpLine  = lines.find(l => l.includes('M.R.P.') && /\d/.test(l));
  const mrpMatch = mrpLine?.match(/([\d,]+)/);
  const mrp      = mrpMatch ? parseInt(mrpMatch[1].replace(/,/g, ''), 10) : null;

  return { price, mrp, currency_code };
}

function _amzSpecsFromTable(table, result, heading) {
  const rows = {};
  table.querySelectorAll('tr').forEach(row => {
    const key = row.querySelector('th')?.innerText?.replace(/\s+/g, ' ').trim();
    const val = row.querySelector('td')?.innerText?.replace(/\s+/g, ' ').trim();
    if (key && val) rows[key] = val;
  });
  if (Object.keys(rows).length > 0) result[heading] = rows;
}

function _amzExtractSpecs() {
  const result = {};

  // Primary: voyager-expander wrappers
  document.querySelectorAll('[data-csa-c-content-id="voyager-expander-btn"]').forEach(wrapper => {
    const heading = wrapper.querySelector('span')?.innerText?.trim();
    if (!heading) return;
    _amzSpecsFromTable(wrapper, result, heading);
  });
  if (Object.keys(result).length > 0) return result;

  // Fallback: #prodDetails — walk h3/table siblings in document order.
  // Rule: h3 sets the pending heading; the NEXT table claims it (h3→h3 discards the first).
  const container = document.getElementById('prodDetails');
  if (!container) return null;

  let pendingHeading = null;
  for (const el of container.querySelectorAll('h3, table')) {
    if (el.tagName === 'H3') {
      pendingHeading = el.innerText.trim(); // discard previous pending if no table followed
    } else if (el.tagName === 'TABLE' && pendingHeading) {
      _amzSpecsFromTable(el, result, pendingHeading);
      pendingHeading = null;
    }
  }

  return Object.keys(result).length > 0 ? result : null;
}

function _amzExtractDescription() {
  // Feature bullets are most reliable
  const bulletEls = document.querySelectorAll('#feature-bullets li span.a-list-item');
  if (bulletEls.length) {
    return Array.from(bulletEls)
      .map(b => b.innerText.trim())
      .filter(Boolean)
      .join('\n');
  }
  // Fallback: classic description section
  return _amzText('#productDescription p') || _amzText('#productDescription');
}

function _amazonExtract() {
  // Bail out on non-product pages (search, home, category, etc.)
  if (!document.getElementById('productTitle')) return null;

  return {
    source:      'amazon',
    url:         location.href,
    name:        _amzText('#productTitle'),
    description: _amzExtractDescription(),
    images:      _amzExtractImages(),
    color:       _amzExtractColor(),
    dimensions:  _amzExtractDimensions(),
    rating:      _amzExtractRating(),
    reviewCount: _amzExtractReviewCount(),
    totalSales:  _amzExtractSales(),
    specs:       _amzExtractSpecs(),
    price:       _amzExtractPrice(),
  };
}

window._amazonExtract = _amazonExtract;
