function showNotification() {
  if (sessionStorage.getItem('wa-assistant-notified')) return;

  const notify = document.createElement('div');
  notify.id = 'wa-assistant-notify';
  notify.textContent = 'Hey Boss! May I help you?';
  document.body.appendChild(notify);

  sessionStorage.setItem('wa-assistant-notified', '1');

  setTimeout(() => notify.remove(), 5000);
}
