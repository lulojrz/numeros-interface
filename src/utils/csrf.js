let csrfCache = null;
let csrfRequest = null;

const obtenerTokenCsrf = async () => {
  if (csrfCache) return csrfCache;
  if (csrfRequest) return csrfRequest;

  const api = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
  if (!api) throw new Error('No está configurada la URL del backend.');

  csrfRequest = fetch(`${api}/csrf`, {
    method: 'GET',
    credentials: 'include',
    headers: { Accept: 'application/json' }
  })
    .then(async response => {
      if (!response.ok) {
        throw new Error(`No se pudo obtener el token CSRF (HTTP ${response.status}).`);
      }

      const contentType = response.headers.get('content-type') || '';
      const data = contentType.includes('application/json')
        ? await response.json()
        : await response.text();
      const token = typeof data === 'string' ? data : data?.token || data?.csrfToken;
      if (typeof token !== 'string' || !token) {
        throw new Error('El endpoint /csrf no devolvió un token válido.');
      }

      csrfCache = {
        name: data.headerName || 'X-XSRF-TOKEN',
        token
      };
      return csrfCache;
    })
    .finally(() => {
      csrfRequest = null;
    });

  return csrfRequest;
};

export const obtenerHeadersCsrf = async () => {
  const csrf = await obtenerTokenCsrf();
  return { [csrf.name]: csrf.token };
};

export const fetchConCsrf = async (url, options = {}) => {
  const method = (options.method || 'GET').toUpperCase();
  const headers = new Headers(options.headers || {});

  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const csrfHeaders = await obtenerHeadersCsrf();
    Object.entries(csrfHeaders).forEach(([name, value]) => {
      if (!headers.has(name)) headers.set(name, value);
    });
  }

  const response = await fetch(url, {
    ...options,
    method,
    headers,
    credentials: options.credentials || 'include'
  });

  if (response.status === 403 || (typeof url === 'string' && url.endsWith('/usuarios/login'))) {
    csrfCache = null;
  }
  return response;
};
