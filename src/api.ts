export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

interface ApiOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
}

export interface ApiInterceptorOptions {
  method: string;
  body?: unknown;
  signal?: AbortSignal;
}

type ApiInterceptor = (path: string, options: ApiInterceptorOptions) => unknown | Promise<unknown>;

// Demo Mode installs an in-memory transport here. While it is set, no request
// leaves the browser, so the real workspace can never be read or written.
let interceptor: ApiInterceptor | null = null;

export function setApiInterceptor(next: ApiInterceptor | null): void {
  interceptor = next;
}

export async function api<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const { method = 'GET', body, signal } = options;
  if (interceptor) return Promise.resolve(interceptor(path, { method, body, signal })) as Promise<T>;
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0);
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const message =
      payload && typeof payload === 'object' && 'error' in payload && typeof payload.error === 'string'
        ? payload.error
        : 'Something went wrong. Please try again.';
    if (response.status === 401 && !path.startsWith('/api/auth/')) {
      window.dispatchEvent(new CustomEvent('cadence:unauthorized'));
    }
    if (response.status === 402 && payload && typeof payload === 'object' && 'paywall' in payload) {
      window.dispatchEvent(new CustomEvent('cadence:paywall'));
    }
    throw new ApiError(message, response.status);
  }

  return payload as T;
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return 'Something went wrong. Please try again.';
}

export function isPaywallError(error: unknown): boolean {
  return error instanceof ApiError && error.status === 402;
}
