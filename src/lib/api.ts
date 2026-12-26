export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'https://esic-campus-nav-api.onrender.com/api'
).replace(/\/+$/, '');
export const WS_BASE_URL = (
  import.meta.env.VITE_WS_BASE_URL || 'wss://esic-campus-nav-api.onrender.com/ws'
).replace(/\/+$/, '');

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem('esic_token');
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {}),
      },
    });

    if (res.status === 401) {
      localStorage.removeItem('esic_token');
      localStorage.removeItem('esic_user');
    }

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      const err = new Error(errBody.error || `Request failed (${res.status})`) as Error & {
        status?: number;
      };
      err.status = res.status;
      throw err;
    }

    if (res.status === 204) {
      return undefined as T;
    }

    return (await res.json()) as T;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export const api = {
  get: <T>(path: string) => request<T>(path, { method: 'GET' }),
  post: <T>(path: string, body: unknown) =>
    request<T>(path, { method: 'POST', body: JSON.stringify(body) }),
  patch: <T>(path: string, body: unknown) =>
    request<T>(path, { method: 'PATCH', body: JSON.stringify(body) }),
};
