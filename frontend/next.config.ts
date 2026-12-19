import type { NextConfig } from 'next';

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
