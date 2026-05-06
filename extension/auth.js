async function doLogout() {
  try { await WA_API.logout(); } catch (_) {}

  await new Promise(r => chrome.storage.local.remove(['token', 'waEmail'], r));
  window.waToken = null;

  // Update topbar user display
  const nameEl = document.getElementById('wa-user-name');
  if (nameEl) nameEl.textContent = 'Not Connected';

  const dd = document.getElementById('wa-user-dropdown');
  if (dd) dd.style.display = 'none';

  if (typeof closeModal === 'function') closeModal();
  if (typeof focusSidebarConnect === 'function') focusSidebarConnect();
}
