const BLOCKED_PREFIXES = ['/data/', '/scripts/', '/functions/'];
const BLOCKED_FILES = new Set([
  '/wrangler.toml',
  '/.env.example',
  '/.env',
  '/.dev.vars',
  '/.gitignore',
  '/README.md',
  '/package.json',
  '/package-lock.json',
]);

export async function onRequest(context) {
  const { pathname } = new URL(context.request.url);
  if (BLOCKED_FILES.has(pathname) || BLOCKED_PREFIXES.some((p) => pathname.startsWith(p))) {
    return new Response('Not Found', {
      status: 404,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  }
  return context.next();
}
