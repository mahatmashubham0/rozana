import {
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { OAuth2Client, CodeChallengeMethod } from 'google-auth-library';
import { createHash } from 'node:crypto';
import { isEmail } from 'class-validator';
import type { Request, Response } from 'express';
import type { SignupIntent } from '@prisma/client';
import { googleReady, webOrigin, googleClient } from '../../config';
import { cookieOptions, randomToken, digest } from './sessions.service';
import { Accounts } from './accounts.service';

const callback = webOrigin + '/api/auth/google/callback';
const intent = (value: unknown): SignupIntent | undefined =>
  value === 'VENDOR' || value === 'CUSTOMER' ? value : undefined;
const options = { ...cookieOptions, path: '/api/auth/google' };
@Injectable()
export class GoogleLogin {
  private readonly client = new OAuth2Client(
    googleClient.id,
    googleClient.secret,
    callback,
  );
  constructor(private accounts: Accounts) {}
  start(res: Response, role: unknown) {
    if (!googleReady)
      throw new ServiceUnavailableException(
        'Google sign-in is not configured.',
      );
    const verifier = randomToken();
    const purpose = intent(role) ?? 'login';
    res.cookie('google_flow', verifier + '.' + purpose, {
      ...options,
      maxAge: 600000,
    });
    const url = this.client.generateAuthUrl({
      scope: ['openid', 'email', 'profile'],
      prompt: 'select_account',
      state: digest(verifier + purpose),
      nonce: digest('nonce:' + verifier),
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: CodeChallengeMethod.S256,
    });
    res.redirect(url);
  }
  async finish(req: Request, res: Response) {
    res.clearCookie('google_flow', options);
    const [verifier, purpose] = String(req.cookies.google_flow || '').split(
      '.',
    );
    if (
      !googleReady ||
      !verifier ||
      !purpose ||
      req.query.state !== digest(verifier + purpose) ||
      typeof req.query.code !== 'string'
    )
      throw new UnauthorizedException();
    const { tokens } = await this.client.getToken({
      code: req.query.code,
      codeVerifier: verifier,
      redirect_uri: callback,
    });
    if (!tokens.id_token) throw new UnauthorizedException();
    const ticket = await this.client.verifyIdToken({
      idToken: tokens.id_token,
      audience: googleClient.id,
    });
    const payload = ticket.getPayload();
    if (
      !payload?.email_verified ||
      !payload.email ||
      !isEmail(payload.email) ||
      !payload.sub ||
      (payload as { nonce?: string }).nonce !== digest('nonce:' + verifier)
    )
      throw new UnauthorizedException();
    const send = await this.accounts.google(
      payload.sub,
      payload.email.toLowerCase(),
      (payload.name || payload.email.split('@')[0]).slice(0, 80),
      intent(purpose),
      req.get('user-agent'),
    );
    send(res);
    res.redirect(webOrigin + '/continue');
  }
}
