import { config } from 'dotenv';
import { resolve } from 'node:path';
config({ path: resolve(__dirname, '../../.env'), quiet: true });
config({
  path: resolve(__dirname, '../../../frontend/.env.local'),
  quiet: true,
});

export const production = process.env.NODE_ENV === 'production';
export const webOrigin = new URL(
  process.env.WEB_ORIGIN || 'http://localhost:3000',
).origin;
export const secure = webOrigin.startsWith('https://');
export const brand = process.env.PLATFORM_NAME?.trim() || 'Razona';
export const googleReady = Boolean(
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
);
// Only an explicitly selected preview can start without email delivery.
// A partially configured sender still fails startup.
export const recoveryEnabled = !(
  production &&
  process.env.ALLOW_PREVIEW_WITHOUT_SMTP === 'true' &&
  !process.env.SMTP_URL &&
  !process.env.MAIL_FROM
);
if (
  production &&
  (!secure || (recoveryEnabled && (!process.env.SMTP_URL || !process.env.MAIL_FROM)))
) {
  throw Error(
    'Set an HTTPS WEB_ORIGIN, SMTP_URL and MAIL_FROM before production startup.',
  );
}

export const chromiumPath = process.env.CHROMIUM_EXECUTABLE_PATH;
export const port = Number(process.env.PORT || 3301);
export const databaseUrl = process.env.APP_DATABASE_URL;
export const googleClient = {
  id: process.env.GOOGLE_CLIENT_ID,
  secret: process.env.GOOGLE_CLIENT_SECRET,
};
export const mailConfig = {
  url: process.env.SMTP_URL,
  from: process.env.MAIL_FROM,
  directory: process.env.MAIL_DIR || resolve(__dirname, '../../.mail'),
};

export const paymentWebhookSecret = process.env.PAYMENT_WEBHOOK_SECRET;
export const deliveryOtpSecret = process.env.DELIVERY_OTP_SECRET;
