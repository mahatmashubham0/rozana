import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';

function checkStartup(settings, source = '') {
  return spawnSync(process.execPath, ['-e', "require('./backend/dist/config');" + source], {
    encoding: 'utf8',
    env: {
      ...process.env,
      NODE_ENV: 'production',
      WEB_ORIGIN: 'https://preview.example.test',
      ALLOW_PREVIEW_WITHOUT_SMTP: 'false',
      SMTP_URL: '',
      MAIL_FROM: '',
      ...settings,
    },
  });
}

test('production requires HTTPS and mail unless an email-free preview is explicitly selected', () => {
  const preview = { ALLOW_PREVIEW_WITHOUT_SMTP: 'true' };
  for (const settings of [
    {},
    { ...preview, WEB_ORIGIN: 'http://example.test' },
    { ...preview, MAIL_FROM: 'mail@example.test' },
    { ...preview, SMTP_URL: 'smtps://smtp.example.test' },
  ]) {
    const result = checkStartup(settings);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Set an HTTPS WEB_ORIGIN/);
  }
  const result = checkStartup(
    { ...preview, SMTP_URL: 'smtps://smtp.example.test', MAIL_FROM: 'mail@example.test' },
    "require('node:assert/strict').equal(require('./backend/dist/config').recoveryEnabled, true);",
  );
  assert.equal(result.status, 0, result.stderr);
});

test('a preview without SMTP reports recovery unavailable and creates no reset token', () => {
  const result = checkStartup({ ALLOW_PREVIEW_WITHOUT_SMTP: 'true' }, `
    const assert = require('node:assert/strict');
    const { AuthController } = require('./backend/dist/auth/auth.controller');
    const controller = new AuthController({ forgot: () => assert.fail('Unexpected reset request') });
    assert.equal(controller.options().passwordRecovery, false);
    assert.throws(() => controller.forgot({ email: 'test@example.test' }), { status: 503 });
  `);
  assert.equal(result.status, 0, result.stderr);
});
