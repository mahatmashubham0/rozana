import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { randomBytes, createHash } from 'node:crypto';
import type { Request, Response } from 'express';
import type { Prisma } from '@prisma/client';
import { Database } from '../../db';
import { secure } from '../../config';

export const randomToken = () => randomBytes(32).toString('base64url');
export const digest = (s: string) =>
  createHash('sha256').update(s).digest('hex');
const ACCESS = 15 * 60_000,
  SESSION = 30 * 86400_000;
export const cookieOptions = {
  httpOnly: true,
  secure,
  sameSite: 'lax' as const,
  path: '/',
};
export interface Actor {
  id: string;
  sessionId: string;
}
export type AuthRequest = Request & { actor: Actor };

function issue() {
  const access = randomToken(),
    refresh = randomToken();
  return {
    access,
    refresh,
    data: {
      tokenHash: digest(refresh),
      accessHash: digest(access),
      accessExpiresAt: new Date(Date.now() + ACCESS),
      lastUsedAt: new Date(),
    },
  };
}
function cookies(
  res: Response,
  tokens: ReturnType<typeof issue>,
  expires: Date,
) {
  res.cookie('access', tokens.access, {
    ...cookieOptions,
    maxAge: Math.min(ACCESS, expires.getTime() - Date.now()),
  });
  res.cookie('refresh', tokens.refresh, {
    ...cookieOptions,
    maxAge: expires.getTime() - Date.now(),
  });
}
@Injectable()
export class Sessions implements CanActivate {
  constructor(private db: Database) {}
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<AuthRequest>();
    if (!req.cookies.access) throw new UnauthorizedException();
    const now = new Date();
    const session = await this.db.session.findFirst({
      where: {
        accessHash: digest(req.cookies.access),
        accessExpiresAt: { gt: now },
        expiresAt: { gt: now },
        revokedAt: null,
        user: { disabledAt: null },
      },
    });
    if (!session) throw new UnauthorizedException();
    req.actor = { id: session.userId, sessionId: session.id };
    return true;
  }
  async start(tx: Prisma.TransactionClient, userId: string, agent?: string) {
    const tokens = issue(),
      expires = new Date(Date.now() + SESSION);
    await tx.session.create({
      data: {
        ...tokens.data,
        userId,
        userAgent: agent?.slice(0, 240),
        expiresAt: expires,
      },
    });
    return (res: Response) => cookies(res, tokens, expires);
  }
  async rotate(req: Request, res: Response) {
    if (!req.cookies.refresh) throw new UnauthorizedException();
    const tokens = issue();
    const session = await this.db.session.updateManyAndReturn({
      where: {
        tokenHash: digest(req.cookies.refresh),
        expiresAt: { gt: new Date() },
        revokedAt: null,
        user: { disabledAt: null },
      },
      data: tokens.data,
      select: { expiresAt: true },
    });
    if (!session.length)
      throw new UnauthorizedException('Session expired. Sign in again.');
    cookies(res, tokens, session[0].expiresAt);
  }
  async logout(req: Request, res: Response) {
    const matches: Prisma.SessionWhereInput[] = [];
    if (req.cookies.access)
      matches.push({ accessHash: digest(req.cookies.access) });
    if (req.cookies.refresh)
      matches.push({ tokenHash: digest(req.cookies.refresh) });
    if (matches.length)
      await this.db.session.updateMany({
        where: { OR: matches, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    res.clearCookie('access', cookieOptions);
    res.clearCookie('refresh', cookieOptions);
  }
  async list(actor: Actor) {
    const sessions = await this.db.session.findMany({
      where: {
        userId: actor.id,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: {
        id: true,
        userAgent: true,
        createdAt: true,
        lastUsedAt: true,
        expiresAt: true,
      },
      orderBy: { lastUsedAt: 'desc' },
    });
    return sessions.map((s) => ({ ...s, current: s.id === actor.sessionId }));
  }
  async revoke(actor: Actor, id: string) {
    await this.db.session.updateMany({
      where: { userId: actor.id, id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}
