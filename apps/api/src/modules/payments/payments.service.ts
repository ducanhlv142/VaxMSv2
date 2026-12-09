import { Inject, Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity.js';
import { AppError } from '../../common/app-error.js';
import { randomCode } from '../../common/utils/codes.js';
import { asciiText } from '../../common/utils/slug.js';
import {
  Appointment,
  PaymentTransaction,
  Slot,
  type OnlineProvider,
} from '../../entities/index.js';
import { AuditService } from '../audit/audit.service.js';
import { AppointmentNotifier } from '../booking/appointment-notifier.js';
import type { GatewayResult, PaymentGateway } from './gateways/gateway.js';
import { MockGateway } from './gateways/mock.gateway.js';
import { MomoGateway } from './gateways/momo.gateway.js';
import { VnpayGateway } from './gateways/vnpay.gateway.js';
import { PaymentConfig } from './payment-config.js';

export const MAX_ATTEMPTS_PER_APPOINTMENT = 10;

export type SettleOutcome =
  | 'confirmed' // paid, booking confirmed
  | 'failed' // gateway says the payment failed
  | 'pending'
  | 'refund' // paid, but the booking was cancelled or its seat is gone: refund
  | 'duplicate' // paid twice: the second one needs a refund
  | 'already' // this transaction was settled before
  | 'not_found'
  | 'amount_mismatch';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);
  readonly mock: MockGateway | null;
  private readonly gateways: Partial<Record<OnlineProvider, PaymentGateway>> =
    {};

  constructor(
    @Inject(DataSource) private readonly db: DataSource,
    @Inject(PaymentConfig) readonly cfg: PaymentConfig,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(AppointmentNotifier) private readonly notifier: AppointmentNotifier,
  ) {
    const api = `${cfg.apiUrl}/api/payments`;
    this.mock =
      cfg.mode === 'mock' ? new MockGateway(`${api}/mock/checkout`) : null;
    if (cfg.vnpay)
      this.gateways.vnpay = new VnpayGateway(cfg.vnpay, {
        returnUrl: `${api}/vnpay/return`,
      });
    if (cfg.momo)
      this.gateways.momo = new MomoGateway(cfg.momo, {
        returnUrl: `${api}/momo/return`,
        ipnUrl: `${api}/momo/ipn`,
      });
  }

  gateway(provider: OnlineProvider | 'mock'): PaymentGateway {
    const g = provider === 'mock' ? this.mock : this.gateways[provider];
    if (!g)
      throw new AppError(
        400,
        'PAYMENT_UNAVAILABLE',
        'Phương thức thanh toán này đang tạm ngưng',
      );
    return g;
  }

  /** Starts a new attempt (a new txnRef) and returns the gateway's payment page. */
  async initiate(
    a: Appointment,
    provider: OnlineProvider,
    clientIp: string,
  ): Promise<string> {
    const attempts = await this.db
      .getRepository(PaymentTransaction)
      .countBy({ appointmentId: a.id });
    if (attempts >= MAX_ATTEMPTS_PER_APPOINTMENT)
      throw new AppError(
        429,
        'TOO_MANY_ATTEMPTS',
        'Quá nhiều lần thử thanh toán, vui lòng liên hệ cơ sở',
      );
    const via: OnlineProvider | 'mock' = this.mock ? 'mock' : provider;
    const repo = this.db.getRepository(PaymentTransaction);
    const txn = await repo.save(
      repo.create({
        txnRef: `${a.code}${randomCode(6)}`,
        appointmentId: a.id,
        provider: via,
        mode: this.cfg.mode,
        amount: a.price,
        status: 'pending',
      }),
    );
    try {
      return await this.gateway(via).createPaymentUrl({
        txnRef: txn.txnRef,
        amount: txn.amount,
        orderInfo: asciiText(`Thanh toan lich tiem ${a.code}`),
        clientIp,
        createdAt: txn.createdAt,
        expiresAt: a.paymentDeadline ?? new Date(Date.now() + 15 * 60_000),
      });
    } catch (err) {
      await repo.update(
        { id: txn.id, status: 'pending' },
        {
          status: 'failed',
          resultCode: 'create_error',
          completedAt: new Date(),
        },
      );
      this.logger.error(
        `create payment ${txn.txnRef} via ${via} failed: ${(err as Error).message}`,
      );
      throw new AppError(
        502,
        'GATEWAY_ERROR',
        'Cổng thanh toán đang lỗi, vui lòng thử lại sau',
      );
    }
  }

  /**
   * Applies a verified gateway result, exactly once per transaction (row
   * lock + status check), after checking the amount. A successful payment
   * confirms the booking; one that arrives after the booking expired takes
   * its seat back if the slot still has one, else goes to refund.
   */
  async settle(
    provider: OnlineProvider | 'mock',
    r: GatewayResult,
  ): Promise<{ outcome: SettleOutcome; appointmentId?: string }> {
    const result = await this.db.transaction(async (em) => {
      const txn = await em
        .getRepository(PaymentTransaction)
        .createQueryBuilder('t')
        .setLock('pessimistic_write')
        .where('t.txnRef = :ref AND t.provider = :p', {
          ref: r.txnRef,
          p: provider,
        })
        .getOne();
      if (!txn) return { outcome: 'not_found' as const };
      if (r.amount !== txn.amount) {
        this.logger.warn(
          `payment ${txn.txnRef}: amount ${r.amount} != ${txn.amount}`,
        );
        return {
          outcome: 'amount_mismatch' as const,
          appointmentId: txn.appointmentId,
        };
      }
      if (txn.status !== 'pending')
        return {
          outcome: 'already' as const,
          appointmentId: txn.appointmentId,
        };
      if (r.outcome === 'pending')
        return {
          outcome: 'pending' as const,
          appointmentId: txn.appointmentId,
        };

      await em.getRepository(PaymentTransaction).update({ id: txn.id }, {
        status: r.outcome,
        providerTransactionId: r.providerTransactionId,
        resultCode: r.resultCode,
        rawResult: r.raw,
        completedAt: new Date(),
      } as QueryDeepPartialEntity<PaymentTransaction>);
      if (r.outcome === 'failed')
        return { outcome: 'failed' as const, appointmentId: txn.appointmentId };

      const appts = em.getRepository(Appointment);
      const a = await appts
        .createQueryBuilder('a')
        .setLock('pessimistic_write')
        .where('a.id = :id', { id: txn.appointmentId })
        .getOneOrFail();
      let outcome: SettleOutcome;
      if (a.paymentStatus !== 'unpaid') {
        outcome = 'duplicate';
      } else if (a.status === 'pending_payment') {
        await appts.update(
          { id: a.id },
          {
            status: 'confirmed',
            paymentStatus: 'paid',
            paymentDeadline: null,
            paidAt: new Date(),
          },
        );
        outcome = 'confirmed';
      } else if (a.status === 'expired' && (await this.retakeSeat(em, a))) {
        await appts.update(
          { id: a.id },
          {
            status: 'confirmed',
            paymentStatus: 'paid',
            paymentDeadline: null,
            paidAt: new Date(),
          },
        );
        outcome = 'confirmed';
      } else {
        await appts.update({ id: a.id }, { paymentStatus: 'refund_pending' });
        outcome = 'refund';
      }
      if (outcome !== 'confirmed') {
        await this.audit.record(
          {
            actorId: null,
            action: `payment.${outcome}`,
            targetType: 'appointment',
            targetId: a.id,
            data: { txnRef: txn.txnRef, amount: txn.amount },
          },
          em,
        );
      }
      return { outcome, appointmentId: a.id };
    });
    if (result.outcome === 'confirmed')
      void this.notifier.send(result.appointmentId!, 'paid');
    if (result.outcome === 'refund')
      void this.notifier.send(result.appointmentId!, 'refund');
    return result;
  }

  private async retakeSeat(
    em: import('typeorm').EntityManager,
    a: Appointment,
  ): Promise<boolean> {
    const res = await em
      .createQueryBuilder()
      .update(Slot)
      .set({ bookedCount: () => 'booked_count + 1' })
      .where("id = :id AND status = 'open' AND booked_count < capacity", {
        id: a.slotId,
      })
      .execute();
    return (res.affected ?? 0) > 0;
  }

  /**
   * After the customer comes back from the gateway: if the IPN hasn't
   * settled the transaction yet (e.g. a sandbox on a laptop the gateway can't
   * reach), ask the gateway directly.
   */
  async reconcile(
    provider: OnlineProvider,
    txnRef: string,
    clientIp: string,
  ): Promise<void> {
    const txn = await this.db
      .getRepository(PaymentTransaction)
      .findOneBy({ txnRef, provider });
    if (!txn || txn.status !== 'pending') return;
    try {
      const r = await this.gateway(provider).query({
        txnRef,
        amount: txn.amount,
        createdAt: txn.createdAt,
        clientIp,
      });
      await this.settle(provider, r);
    } catch (err) {
      this.logger.warn(
        `reconcile ${txnRef} via ${provider}: ${(err as Error).message}`,
      );
    }
  }

  async appointmentIdOf(txnRef: string): Promise<string | null> {
    const t = await this.db
      .getRepository(PaymentTransaction)
      .findOneBy({ txnRef });
    return t?.appointmentId ?? null;
  }

  async findPending(txnRef: string): Promise<PaymentTransaction | null> {
    return this.db
      .getRepository(PaymentTransaction)
      .findOneBy({ txnRef, provider: 'mock', status: 'pending' });
  }

  resultUrl(
    appointmentId: string | null,
    status: 'success' | 'failed' | 'pending',
  ): string {
    return appointmentId
      ? `${this.cfg.appUrl}/lich-hen/${appointmentId}?thanh-toan=${status}`
      : `${this.cfg.appUrl}/lich-hen`;
  }
}
