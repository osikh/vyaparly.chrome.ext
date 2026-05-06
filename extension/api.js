const WA_API = (() => {
  const BASE = CONFIG.API_BASE;

  function getToken() {
    return new Promise(resolve =>
      chrome.storage.local.get(['token'], r => resolve(r.token || null))
    );
  }

  async function request(method, path, body) {
    const token = await getToken();
    const headers = { 'Content-Type': 'application/json', 'Accept': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    let res;
    try {
      res = await fetch(`${BASE}${path}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new Error('Network error — is the server running?');
    }

    if (res.status === 401) {
      chrome.storage.local.remove(['token', 'waEmail']);
      window.waToken = null;
      if (typeof focusSidebarConnect === 'function') focusSidebarConnect();
      throw new Error(`Session expired. Reconnect via ${CONFIG.BASE_URL}.`);
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const firstValidation = data.errors
        ? Object.values(data.errors)[0]?.[0]
        : null;
      const msg = firstValidation || data.message || `Server error ${res.status}`;
      throw Object.assign(new Error(msg), { status: res.status, errors: data.errors });
    }
    return data;
  }

  return {
    BASE,
    get:    path        => request('GET',    path),
    post:   (path, b)   => request('POST',   path, b),
    put:    (path, b)   => request('PUT',    path, b),
    delete: path        => request('DELETE', path),
    login:  (email, pw) => request('POST', '/auth/token', { email, password: pw, device_name: 'chrome-extension' }),
    logout: ()          => request('POST', '/auth/logout'),
  };
})();
