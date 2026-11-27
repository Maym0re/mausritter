/** Only allow same-site relative redirects after sign-in (prevents open redirects). */
export function safeNext(value: string | null | undefined, fallback = '/campaigns'): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return fallback;
  return value;
}
