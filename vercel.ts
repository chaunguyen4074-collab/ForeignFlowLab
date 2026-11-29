function httpsOrigin(value: string | undefined, name: string): string {
  if (!value) throw new Error(`Set ${name} to the HTTPS origin that serves ForeignFlowLab.`);
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error(`${name} must be an HTTPS origin with no credentials, path, query or fragment.`);
  }
  return url.origin;
}

const data = httpsOrigin(process.env.FOREIGNFLOW_DATA_ORIGIN, 'FOREIGNFLOW_DATA_ORIGIN');
const pages = new URL(data).hostname.endsWith('.pages.dev');
const live = !pages && process.env.FOREIGNFLOW_LIVE_ORIGIN
  ? httpsOrigin(process.env.FOREIGNFLOW_LIVE_ORIGIN, 'FOREIGNFLOW_LIVE_ORIGIN') : data;

export const config = {
  framework: null,
  installCommand: 'cd UX/foreign-flow-lab && npx --yes bun@1.4.0 install --frozen-lockfile',
  buildCommand: 'npm --prefix UX/foreign-flow-lab run build && node scripts/package-vercel.mjs',
  outputDirectory: 'build-vercel',
  rewrites: [
    { source: '/react', destination: '/react/index.html' },
    { source: '/react/', destination: '/react/index.html' },
    { source: '/data.json', destination: `${data}/${pages ? 'data.json.gz' : 'data.json'}` },
    { source: '/research/:path*', destination: `${data}/research/:path*` },
    { source: '/api/live', destination: `${live}/${pages ? 'api/live.json' : 'api/live'}` },
  ],
  headers: [
    { source: '/', headers: [{ key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' }] },
    { source: '/data.json', headers: [{ key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' }] },
    { source: '/research/manifest.json', headers: [{ key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' }] },
    { source: '/api/live', headers: [{ key: 'Cache-Control', value: 'no-store' }] },
    { source: '/(.*)', headers: [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    ] },
  ],
};
