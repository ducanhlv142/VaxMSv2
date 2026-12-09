import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { str } from '../../../common/utils/str.js';
import type {
  CreatePaymentInput,
  GatewayResult,
  PaymentGateway,
} from './gateway.js';

/**
 * A fake gateway inside the API, for development without gateway accounts:
 * its checkout page lets the developer choose success or failure, which
 * then goes through the same settlement code as a real IPN. Signed with a
 * key that only lives in this process. Refused in production by env checks.
 */
export class MockGateway implements PaymentGateway {
  private readonly key = randomBytes(32);
  private readonly pending = new Map<string, number>();

  constructor(private readonly checkoutUrl: string) {}

  sign(txnRef: string, outcome = ''): string {
    return createHmac('sha256', this.key)
      .update(`${txnRef}|${outcome}`)
      .digest('hex');
  }

  async createPaymentUrl(i: CreatePaymentInput): Promise<string> {
    this.pending.set(i.txnRef, i.amount);
    return `${this.checkoutUrl}?ref=${encodeURIComponent(i.txnRef)}&sig=${this.sign(i.txnRef)}`;
  }

  verifyCheckout(txnRef: string, sig: string): boolean {
    return safeEqual(sig, this.sign(txnRef));
  }

  verifyCallback(p: Record<string, unknown>): GatewayResult | null {
    const ref = str(p.ref);
    const outcome = str(p.outcome);
    if (!safeEqual(str(p.sig), this.sign(ref, outcome))) return null;
    if (outcome !== 'succeeded' && outcome !== 'failed') return null;
    return {
      txnRef: ref,
      amount: Number(p.amount),
      outcome,
      providerTransactionId:
        outcome === 'succeeded' ? `MOCK${Date.now()}` : null,
      resultCode: outcome === 'succeeded' ? '0' : '1006',
      raw: { ref, outcome },
    };
  }

  async query(i: { txnRef: string; amount: number }): Promise<GatewayResult> {
    return {
      txnRef: i.txnRef,
      amount: i.amount,
      outcome: 'pending',
      providerTransactionId: null,
      resultCode: 'pending',
      raw: {},
    };
  }
}

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
