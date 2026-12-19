import type { MetadataRoute } from 'next';
import { publicOrigin } from '@/lib/public-origin';
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: ['/', '/api/public/images/'],
      disallow: [
        '/api/',
        '/login',
        '/register',
        '/forgot-password',
        '/compare',
        '/favourites',
        '/tracking/',
        '/vendor',
        '/customer',
        '/account',
        '/my-plans',
        '/sessions',
        '/onboarding/',
        '/join/',
        '/renew',
        '/continue',
        '/reset-password',
      ],
    },
    sitemap: publicOrigin + '/sitemap.xml',
  };
}
