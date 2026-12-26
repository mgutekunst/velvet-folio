export function safeReturnUrl(value: string | null | undefined, fallback: string): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) {
    return fallback;
  }

  const path = value.split(/[?#]/, 1)[0];
  if (path === '/welcome') {
    return fallback;
  }

  return value;
}
