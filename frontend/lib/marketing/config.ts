import 'server-only';
function value(name: string, pattern: RegExp) {
  const v = process.env[name]?.trim() || '';
  return pattern.test(v) ? v : '';
}
export const contactEmail = value(
  'PUBLIC_CONTACT_EMAIL',
  /^[a-zA-Z0-9._+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
);
export const verification = value(
  'SEARCH_CONSOLE_VERIFICATION',
  /^[\w-]{15,150}$/,
);
export function marketing() {
  const tags = {
    ga: value('GA4_ID', /^G-[A-Z0-9]{6,16}$/),
    gtm: value('GTM_ID', /^GTM-[A-Z0-9]{4,15}$/),
    meta: value('META_PIXEL_ID', /^\d{10,20}$/),
    ads: value('GOOGLE_ADS_ID', /^AW-\d{6,16}$/),
  };
  const labels = {
    registration_completed: value('ADS_REGISTRATION_LABEL', /^[\w-]{5,80}$/),
    subscription_request_submitted: value('ADS_REQUEST_LABEL', /^[\w-]{5,80}$/),
    subscription_activated: value('ADS_ACTIVATION_LABEL', /^[\w-]{5,80}$/),
    payment_completed: value('ADS_PAYMENT_LABEL', /^[\w-]{5,80}$/),
  };
  if (!Object.values(labels).some(Boolean)) tags.ads = '';
  const codes = (process.env.CAMPAIGN_CODES || '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => /^[a-z][a-z0-9_-]{1,39}$/.test(s))
    .slice(0, 100);
  return {
    enabled:
      process.env.MARKETING_ENABLED === 'true' &&
      Object.values(tags).some(Boolean),
    tags,
    labels,
    codes,
  };
}
