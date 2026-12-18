function unsafe(value: string): boolean {
  return value.includes('\\') || [...value].some((char) => char.charCodeAt(0) <= 32 || char.charCodeAt(0) === 127);
}

export function sanitizeAuthNext(raw: string | undefined): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || unsafe(raw)) return '/';
  const base = 'https://moviedekho.invalid';
  try {
    const target = new URL(raw, base);
    const decoded = decodeURIComponent(target.pathname);
    if (target.origin !== base || decoded.startsWith('//') || unsafe(decoded) ||
        ['/login', '/profiles'].includes(decoded)) return '/';
    return target.pathname + target.search + target.hash;
  } catch {
    return '/';
  }
}
