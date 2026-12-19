// Only these names and pre-approved campaign codes can reach the tag frame.
export const events = [
  'page_view',
  'location_selected',
  'category_viewed',
  'vendor_viewed',
  'search_performed',
  'plan_viewed',
  'join_vendor_clicked',
  'registration_completed',
  'subscription_request_submitted',
  'subscription_activated',
  'payment_completed',
  'become_a_vendor_clicked',
] as const;
export type MarketingEvent = (typeof events)[number];
export const preference = 'campaign.permission.v1',
  consentChange = 'campaign.consent',
  dispatch = 'campaign.event',
  registration = 'campaign.signup',
  attribution = 'campaign.source';
export const privacySignal = () =>
  navigator.doNotTrack === '1' ||
  (navigator as Navigator & { globalPrivacyControl?: boolean })
    .globalPrivacyControl === true;
export function permission(): number {
  try {
    if (privacySignal()) return 0;
    const since = Number(localStorage.getItem(preference));
    return since > 0 &&
      since <= Date.now() &&
      Date.now() - since < 180 * 86400000
      ? since
      : 0;
  } catch {
    return 0;
  }
}
export function track(name: MarketingEvent) {
  if (!permission()) return;
  window.dispatchEvent(new CustomEvent(dispatch, { detail: name }));
}
export function completedSignup() {
  try {
    if (permission()) sessionStorage.setItem(registration, String(Date.now()));
  } catch {}
}
