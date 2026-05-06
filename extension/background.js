importScripts('config.js');

function setBadge(connected) {
  chrome.action.setBadgeText({ text: connected ? 'ON' : '' });
  chrome.action.setBadgeBackgroundColor({ color: connected ? '#22c55e' : '#888888' });
}

chrome.runtime.onInstalled.addListener(() => {
  console.log('[WA Assistant] Extension installed. v0.2');
  chrome.alarms.create('check-token', { periodInMinutes: 1 });
});

// Recreate alarm if service worker restarts and alarm was lost
chrome.alarms.get('check-token', (alarm) => {
  if (!alarm) chrome.alarms.create('check-token', { periodInMinutes: 1 });
});

// Sync badge on service worker start
chrome.storage.local.get('token', (result) => setBadge(!!(result?.token)));

// Update badge immediately whenever token is stored or removed
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.token) setBadge(!!changes.token.newValue);
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== 'check-token') return;

  const { token } = await chrome.storage.local.get('token');
  if (!token) return;

  try {
    const res = await fetch(`${CONFIG.API_BASE}/extension/status`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) {
      await chrome.storage.local.remove(['token', 'waEmail']);
      // content.js storage.onChanged handles UI; badge updated via onChanged above
    }
  } catch {
    // network error — ignore, retry on next tick
  }
});
