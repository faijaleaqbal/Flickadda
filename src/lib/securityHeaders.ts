export function isWatchPath(path: string): boolean {
  return path === '/watch' || path.startsWith('/watch/');
}

export function contentSecurityPolicy(path: string, isDev = false): string {
  if (path === '/api/avatar') return "default-src 'none'; style-src 'unsafe-inline'; sandbox; frame-ancestors 'none'";
  const frames = ['https://www.youtube-nocookie.com', 'https://accounts.google.com'];
  if (isWatchPath(path)) frames.push('https://nxsha.space', 'https://nhdapi.com', 'https://vidsrc.sh');
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''} https://accounts.google.com/gsi/client`,
    "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
    "img-src 'self' data: blob: https://image.tmdb.org https://images.metahub.space https://static.tvmaze.com https://upload.wikimedia.org https://accounts.google.com",
    "font-src 'self'",
    `connect-src 'self' https://accounts.google.com${isDev ? ' ws: wss:' : ''}`,
    `frame-src ${frames.join(' ')}`,
    "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'",
  ].join('; ');
}
