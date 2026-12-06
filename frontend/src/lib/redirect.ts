/** Accepts only same-site relative paths for ?next= redirects (no protocol, no //host, no backslashes) and strips the locale prefix. */
export function safeNext(next: string | null | undefined, fallback = '/'): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) return fallback;
  return next.replace(/^\/(bn|en)(?=\/|$)/, '') || '/';
}
