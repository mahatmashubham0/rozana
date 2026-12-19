import 'server-only';
export const publicOrigin = new URL(
  process.env.SITE_URL || process.env.WEB_ORIGIN || 'http://localhost:3000',
).origin;
