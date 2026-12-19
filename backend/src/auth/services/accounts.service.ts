import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma, SignupIntent } from '@prisma/client';
import { hash, verify, argon2id } from 'argon2';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createTransport } from 'nodemailer';
import { Database, lockAccount } from '../../db';
import { brand, production, webOrigin, mailConfig } from '../../config';
import { LoginDto, RegisterDto, ResetDto } from '../dto';
import { Sessions, digest, randomToken } from './sessions.service';

const passwordHash = (value: string) =>
  hash(value, {
    type: argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });
const duplicate = () =>
  new ConflictException(
    'This email already has an account. Use your original sign-in method.',
  );
const invalidReset = () =>
  new BadRequestException(
    'This reset link has expired or was already used. Request another link.',
  );

@Injectable()
export class Accounts {
  private readonly dummy = passwordHash(randomToken());
  constructor(
    private db: Database,
    private sessions: Sessions,
  ) { }

  async create(
    input: { name: string; email: string; role: SignupIntent },
    account: { provider: string; subject: string; passwordHash?: string },
    agent?: string,
  ) {
    try {
      return await this.db.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            name: input.name,
            email: input.email,
            signupIntent: input.role,
            emailVerifiedAt: account.provider === 'google' ? new Date() : null,
          },
          select: { id: true },
        });
        await tx.authAccount.create({ data: { ...account, userId: user.id } });
        return this.sessions.start(tx, user.id, agent);
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        throw duplicate();
      throw error;
    }
  }

  async register(body: RegisterDto, agent?: string) {
    return this.create(
      body,
      {
        provider: 'password',
        subject: body.email,
        passwordHash: await passwordHash(body.password),
      },
      agent,
    );
  }

  async login(body: LoginDto, agent?: string) {
    const account = await this.db.authAccount.findUnique({
      where: {
        provider_subject: { provider: 'password', subject: body.email },
      },
      include: { user: true },
    });
    const match = await verify(
      account?.passwordHash ?? (await this.dummy),
      body.password,
    );
    const fail = () =>
      new UnauthorizedException('Email or password is incorrect.');
    if (!match || !account?.passwordHash || account.user.disabledAt)
      throw fail();
    return this.db.$transaction(async (tx) => {
      // Serialize with password resets and reject a credential changed during hashing.
      await lockAccount(tx, account.userId);
      const current = await tx.authAccount.findUnique({
        where: { id: account.id },
      });
      if (current?.passwordHash !== account.passwordHash) throw fail();
      return this.sessions.start(tx, account.userId, agent);
    });
  }

  async google(
    subject: string,
    email: string,
    name: string,
    role: SignupIntent | undefined,
    agent?: string,
  ) {
    const account = await this.db.authAccount.findUnique({
      where: { provider_subject: { provider: 'google', subject } },
      include: { user: true },
    });
    if (account) {
      if (account.user.disabledAt) throw new UnauthorizedException();
      return this.db.$transaction((tx) =>
        this.sessions.start(tx, account.userId, agent),
      );
    }
    // Never attach an identity to an existing password login solely by matching email.
    if (await this.db.user.findUnique({ where: { email } })) throw duplicate();
    if (!role) throw new BadRequestException('Choose an account type first.');
    return this.create(
      { name, email, role },
      { provider: 'google', subject },
      agent,
    );
  }

  async forgot(email: string) {
    const account = await this.db.authAccount.findUnique({
      where: { provider_subject: { provider: 'password', subject: email } },
      include: { user: true },
    });
    if (!account || account.user.disabledAt) return;
    const token = randomToken();
    await this.db.$transaction(async (tx) => {
      await lockAccount(tx, account.userId);
      await tx.passwordResetToken.updateMany({
        where: { userId: account.userId, usedAt: null },
        data: { usedAt: new Date() },
      });
      await tx.passwordResetToken.create({
        data: {
          userId: account.userId,
          tokenHash: digest(token),
          expiresAt: new Date(Date.now() + 30 * 60_000),
        },
      });
    });
    const link = webOrigin + '/reset-password#token=' + token;
    const text =
      'Use this link within 30 minutes to reset your ' +
      brand +
      ' password.\n\n' +
      link +
      '\n\nIf you did not request a reset, ignore this message.';
    if (mailConfig.url) {
      await createTransport(mailConfig.url).sendMail({
        from: mailConfig.from,
        to: email,
        subject: 'Reset your ' + brand + ' password',
        text,
      });
    } else if (!production) {
      const dir = mailConfig.directory;
      await mkdir(dir, { recursive: true, mode: 0o700 });
      await writeFile(resolve(dir, digest(email) + '.txt'), text, {
        mode: 0o600,
      });
      Logger.log('Reset link delivered to the private development mailbox.');
    }
  }

  async reset(body: ResetDto) {
    const key = digest(body.token);
    const receipt = await this.db.passwordResetToken.findUnique({
      where: { tokenHash: key },
    });
    if (!receipt || receipt.usedAt || receipt.expiresAt <= new Date())
      throw invalidReset();
    const secret = await passwordHash(body.password);
    await this.db.$transaction(async (tx) => {
      const userId = receipt.userId;
      await lockAccount(tx, userId);
      const now = new Date();
      const result = await tx.passwordResetToken.updateMany({
        where: {
          tokenHash: key,
          usedAt: null,
          expiresAt: { gt: now },
          user: { disabledAt: null },
        },
        data: { usedAt: now },
      });
      if (!result.count) throw invalidReset();
      await tx.authAccount.updateMany({
        where: { userId, provider: 'password' },
        data: { passwordHash: secret },
      });
      await tx.user.update({
        where: { id: userId },
        data: { emailVerifiedAt: now },
      });
      await tx.session.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now },
      });
    });
  }
}
