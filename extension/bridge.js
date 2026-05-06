// Runs on vyaparly.com and vyaparly.com pages.
// Listens for window.postMessage from the dashboard "Connect Extension" button,
// stores the token, and sends an ACK back so the dashboard knows it worked.

const _BRIDGE_ORIGINS = [
  'https://vyaparly.com',
  'https://dev.vyaparly.com',
];

window.addEventListener('message', async (event) => {
  if (event.source !== window) return;
  if (!_BRIDGE_ORIGINS.includes(event.origin)) { 
    console.error("Unknown origin... ", event.origin, event)
    return
  };

  if (event.data?.type === 'wa-extension-login') {
    const { token, email, requestId } = event.data;
    try {
      await chrome.storage.local.set({ token, waEmail: email });
      window.postMessage(
        { type: 'wa-extension-login-ack', requestId, ok: true },
        event.origin
      );
    } catch {
      window.postMessage(
        { type: 'wa-extension-login-ack', requestId, ok: false },
        event.origin
      );
    }
    return;
  }

  if (event.data?.type === 'wa-extension-logout') {
    await chrome.storage.local.remove(['token', 'waEmail']);
  }
});
