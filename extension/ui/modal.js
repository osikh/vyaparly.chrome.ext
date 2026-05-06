function showModal(title, contentHtml, onSubmit) {
  closeModal();

  const overlay = document.createElement('div');
  overlay.id = 'wa-modal-overlay';
  overlay.innerHTML = `
    <div class="wa-modal-card">
      <div class="wa-modal-header">
        <span class="wa-modal-title">${title}</span>
        <button class="wa-modal-close" type="button">×</button>
      </div>
      <div class="wa-modal-body">${contentHtml}</div>
    </div>
  `;
  document.body.appendChild(overlay);

  overlay.querySelector('.wa-modal-close').addEventListener('click', closeModal);
  overlay.addEventListener('click', e => { if (e.target === overlay) closeModal(); });

  if (typeof onSubmit !== 'function') return;

  const form = overlay.querySelector('form');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn   = form.querySelector('[type="submit"]');
    const errEl = form.querySelector('.wa-modal-err');
    if (btn)   { btn.disabled = true; btn.textContent = 'Saving…'; }
    if (errEl)   errEl.style.display = 'none';

    try {
      await onSubmit(Object.fromEntries(new FormData(form).entries()), form);
      closeModal();
      showToast('Saved successfully!');
    } catch (err) {
      if (errEl) { errEl.textContent = err.message; errEl.style.display = 'block'; }
      if (btn)   { btn.disabled = false; btn.textContent = 'Save'; }
    }
  });
}

function closeModal() {
  document.getElementById('wa-modal-overlay')?.remove();
}

function showToast(msg, isError = false) {
  const t = document.createElement('div');
  t.className = isError ? 'wa-toast wa-toast-error' : 'wa-toast';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3000);
}
