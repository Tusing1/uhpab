const fallback = '/dashboard';
const localOrigin = 'https://app.invalid';

/** History state is untrusted; only a rooted, same-site page can follow sign-in. */
export function loginReturnPath(value: unknown): string {
  if (typeof value !== 'string' || value.length > 4096 || !value.startsWith('/') ||
      value.startsWith('//') || /[\\\u0000-\u0020\u007f]/.test(value)) return fallback;
  try {
    const path = value.split(/[?#]/, 1)[0];
    const decodedPath = decodeURIComponent(path);
    if (decodedPath.startsWith('//') || /[\\\u0000-\u001f\u007f]/.test(decodedPath) ||
        /%(?:2f|5c|25)/i.test(path)) return fallback;
    const url = new URL(value, localOrigin);
    if (url.origin !== localOrigin || url.pathname.startsWith('//') ||
        /^\/(?:login|register|forgot-password)\/*$/i.test(decodeURIComponent(url.pathname))) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}

export function authDestination(from: unknown, search: string): string | undefined {
  const value = from ?? new URLSearchParams(search).get('returnTo');
  return value == null ? undefined : loginReturnPath(value);
}

export function authLink(page: '/login' | '/register', destination?: string) {
  if (!destination) return page;
  return page + '?' + new URLSearchParams({ returnTo: loginReturnPath(destination) });
}
