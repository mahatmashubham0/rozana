import type { NextConfig } from 'next';

// A hosted build must never proxy browser credentials to the local defaults.
if (process.env.NETLIFY === 'true' && process.env.CONTEXT !== 'dev') {
  for (const key of ['API_ORIGIN', 'SITE_URL']) {
    const value = process.env[key];
    if (!value?.startsWith('https://') || new URL(value).origin !== value) {
      throw new Error(`Set ${key} to its HTTPS origin without a path or trailing slash.`);
    }
  }
}

const config: NextConfig = {
  distDir: process.env.RAZONA_BROWSER_TEST === '1' ? '.next-browser' : '.next',
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination:
          (process.env.API_ORIGIN || 'http://127.0.0.1:3301') + '/api/:path*',
      },
    ];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
        ],
      },
    ];
  },
};
export default config;
