import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { paymentWebhookSecret } from '../../config';
import { TenantAccess } from '../../db';
import type { CallbackDto, InstallmentDto, RefundDto } from '../dto';
import { account, audit, money, paise, type Tx } from './account.helper';
import { SettlementService } from '../../billing/services/settlement.service';
import { CreditsService } from './credits.service';

@Injectable()
export class InstallmentsService {
  constructor(
    private access: TenantAccess,
    private credits: CreditsService,
    private settlement: SettlementService,
  ) {}
  report(
    actor: string,
    tenantId: string,
    id: string,
    dto: InstallmentDto,
    customer = false,
  ) {
    const run = async ({ tx, customerId }: { tx: Tx; customerId?: string }) => {
      const s = await account(tx, tenantId, id, customerId);
      const { operationKey, amountPaise, method } = dto;
      const reference = dto.reference.toUpperCase();
      const old = await tx.installment.findFirst({
        where: { tenantId, operationKey },
      });
      if (old) {
        if (
          old.actorId !== actor ||
          old.subscriptionId !== id ||
          old.amountPaise !== BigInt(amountPaise) ||
          old.method !== method ||
          old.reference !== reference
        )
          throw new ConflictException('Payment key reused.');
        return { id: old.id, status: old.status };
      }
      const created = await tx.installment.create({
        data: {
          tenantId,
          customerId: s.customerId,
          actorId: actor,
          subscriptionId: id,
          operationKey,
          amountPaise,
          method,
          reference,
        },
      });
      await audit(tx, actor, s, 'PAYMENT_REPORTED', {
        id: created.id,
        amountPaise,
      });
      return { id: created.id, status: created.status };
    };
    return customer
      ? this.access.customerScoped(actor, tenantId, run, true)
      : this.access.scopedMutation(actor, tenantId, false, run);
  }
  verify(
    actor: string,
    tenantId: string,
    id: string,
    successful: boolean,
    callback?: CallbackDto,
  ) {
    return this.access.scopedMutation(
      actor,
      tenantId,
      false,
      async (ctx) => {
        const { tx, today } = ctx;
        const row = await tx.installment.findFirst({ where: { tenantId, id } });
        if (!row) throw new NotFoundException('Installment not found.');
        if (
          callback &&
          (row.actorId !== actor ||
            row.amountPaise !== BigInt(callback.amountPaise) ||
            row.reference !== callback.reference ||
            row.method === 'CASH')
        )
          throw new BadRequestException('Checkout details do not match.');
        const status = successful ? 'SUCCESSFUL' : 'FAILED';
        if (row.status !== 'PENDING') {
          if (row.status !== status)
            throw new ConflictException('Payment has already been reconciled.');
          return { id, status, paymentId: row.paymentId };
        }
        const s = await account(tx, tenantId, row.subscriptionId);
        let paymentId: string | null = null;
        if (successful) {
          const customer = await tx.customer.findUniqueOrThrow({
            where: { tenantId_id: { tenantId, id: row.customerId } },
          });
          const receipt = await tx.payment.create({
            data: {
              tenantId,
              customerId: row.customerId,
              liveFrom: customer.liveFrom,
              method: row.method,
              operationKey: 'payment:' + id,
              paidOn: new Date(today),
              amount: money(row.amountPaise),
              externalTransactionId: row.reference,
              reference: row.reference,
            },
          });
          paymentId = receipt.id;
        }
        const changed = await tx.installment.updateMany({
          where: { tenantId, id, status: 'PENDING' },
          data: { paymentId, status, decidedAt: new Date() },
        });
        if (!changed.count)
          throw new ConflictException('Payment already settled.');
        await audit(tx, actor, s, 'PAYMENT_' + status, {
          id,
          paymentId,
          source: callback ? 'SIGNED_CALLBACK' : 'VENDOR',
        });
        if (successful) {
          await this.credits.grant(tx, s, today, actor, false);
          await this.settlement.apply(ctx, s.customerId);
        }
        return { id, status, paymentId };
      },
      'This receipt reference has already been verified.',
    );
  }
  callback(
    dto: CallbackDto,
    bytes: Buffer | undefined,
    timestamp?: string,
    signature?: string,
  ) {
    if (
      !bytes ||
      !timestamp ||
      !/^\d{10}$/.test(timestamp) ||
      Math.abs(Date.now() / 1000 - Number(timestamp)) > 300 ||
      !signature ||
      !/^[a-f0-9]{64}$/.test(signature) ||
      !paymentWebhookSecret ||
      paymentWebhookSecret.length < 32
    )
      throw new UnauthorizedException();
    const digest = createHmac('sha256', paymentWebhookSecret)
      .update(timestamp + '.')
      .update(bytes)
      .digest();
    if (!timingSafeEqual(digest, Buffer.from(signature, 'hex')))
      throw new UnauthorizedException();
    return this.verify(
      dto.vendorUserId,
      dto.tenantId,
      dto.installmentId,
      dto.successful,
      dto,
    );
  }
  refund(actor: string, tenantId: string, id: string, dto: RefundDto) {
    return this.access.scopedMutation(
      actor,
      tenantId,
      false,
      async ({ tx }) => {
        const payment = await tx.payment.findFirst({
          where: { tenantId, id },
          include: {
            installment: true,
            refunds: true,
            paymentAllocations: true,
          },
        });
        if (!payment?.installment)
          throw new NotFoundException(
            'Verified subscription receipt not found.',
          );
        const prior = await tx.refund.findFirst({
          where: { tenantId, operationKey: dto.operationKey },
        });
        if (prior) {
          if (
            prior.paymentId !== id ||
            paise(prior.amount) !== BigInt(dto.amountPaise) ||
            prior.reason !== dto.reason
          )
            throw new ConflictException('Refund key reused.');
          return { id: prior.id };
        }
        const used = [...payment.refunds, ...payment.paymentAllocations].reduce(
          (v, p) =>
            v + paise(p.amount) - ('released' in p ? paise(p.released) : 0n),
          0n,
        );
        if (used + BigInt(dto.amountPaise) > paise(payment.amount))
          throw new BadRequestException(
            'Refund exceeds the unallocated payment.',
          );
        const row = await tx.refund.create({
          data: {
            tenantId,
            paymentId: id,
            reason: dto.reason,
            operationKey: dto.operationKey,
            amount: money(BigInt(dto.amountPaise)),
          },
        });
        await audit(
          tx,
          actor,
          await account(tx, tenantId, payment.installment.subscriptionId),
          'REFUND_POSTED',
          { paymentId: id, id: row.id, ...dto },
        );
        return { id: row.id };
      },
    );
  }
}
