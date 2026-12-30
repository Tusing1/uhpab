import {pilotPaths, pilotTopics} from './practicePilot';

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

export function authLink(page: '/login' | '/register' | '/forgot-password', destination?: string) {
  if (!destination) return page;
  return page + '?' + new URLSearchParams({ returnTo: loginReturnPath(destination) });
}

// Keep arbitrary query strings, project identifiers and titles out of emails.
// Ordinary sign-in still uses the original local route, including deep links.
const destinations = new Map([
  ['/dashboard', 'your dashboard'],
  ['/school-access', 'school access'],
  ['/getting-started', 'the research guide'],
  ['/projects', 'your research projects'],
  ['/projects/practice?pilot=43', 'the guided practice pilot'],
  ...pilotPaths.map((path,i):[string,string]=>[path,'the '+pilotTopics[i]+' practice pilot']),
  ['/projects/new', 'your new project'],
  ['/projects/new?type=proposal', 'your proposal'],
  ['/projects/new?type=proposal&from=signup', 'your proposal'],
  ['/projects/new?type=report', 'your report'],
  ['/research-topic-generator', 'the topic builder'],
  ['/research-topic-generator?from=signup&type=proposal', 'the topic builder'],
  ['/document-analysis', 'the document checker'],
  ['/guidelines', 'the UHPAB guidelines'],
  ['/content-improvement', 'your writing tools'],
  ['/humanizer', 'your wording review'],
  ['/plagiarism-checker', 'your source review'],
  ['/defence-slides', 'your defence slides'],
  ['/chapter-work', 'your chapter'],
  ['/marking-guide', 'the marking guide'],
  ['/premium', 'the Premium plan'],
  ['/premium?billing=annual', 'the annual Premium plan'],
  ['/premium?billing=monthly', 'the monthly Premium plan'],
  ['/settings', 'your settings'],
  ['/feedback', 'feedback and support'],
]);

export function describeDestination(path: string) {
  return destinations.get(path) ?? 'your research workspace';
}

export function emailDestination(path?: string) {
  return path && destinations.has(path) ? path : fallback;
}
