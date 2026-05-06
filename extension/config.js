// Switch to 'production' before shipping
const ENV = 'local';

const CONFIG = (() => {
  const isLocal = ENV === 'local';

  const BASE_URL = isLocal
    ? 'https://dev.vyaparly.com'
    : 'https://vyaparly.com';

  if (!isLocal) {
    // eslint-disable-next-line no-console
    console.log = () => {};
  }

  return {
    ENV,
    isLocal,
    BASE_URL,
    API_BASE: `${BASE_URL}/api/v1`,
  };
})();
