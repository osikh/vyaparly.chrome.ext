importScripts('config.js');

chrome.runtime.onInstalled.addListener(() => {
  console.log('[WA Assistant] Extension installed. v0.2');
  chrome.alarms.create('check-token', { periodInMinutes: 1 });
});

// Recreate alarm if service worker restarts and alarm was lost
chrome.alarms.get('check-token', (alarm) => {
  if (!alarm) chrome.alarms.create('check-token', { periodInMinutes: 1 });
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
      // content.js listens to storage.onChanged and will show the connect panel
    }
  } catch {
    // network error — ignore, will retry on next alarm tick
  }
});
