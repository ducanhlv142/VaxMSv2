import { createHmac, timingSafeEqual } from 'node:crypto';
import { str } from '../../../common/utils/str.js';
import type {
  CreatePaymentInput,
  GatewayResult,
  PaymentGateway,
} from './gateway.js';

/** MoMo resultCodes that are not final: the payment may still succeed. */
const PENDING_CODES = new Set([1000, 7000, 7002]);

/**
 * MoMo one-time payment (captureWallet), API v2. Signatures are HMAC-SHA256
 * hex over `key=value&…` with the keys in the order the docs give
 * (alphabetical), values raw (not URL-encoded).
 */
export class MomoGateway implements PaymentGateway {
  constructor(
    private readonly cfg: {
      partnerCode: string;
      accessKey: string;
      secretKey: string;
      endpoint: string;
    },
    private readonly urls: { returnUrl: string; ipnUrl: string },
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async createPaymentUrl(i: CreatePaymentInput): Promise<string> {
    const req = {
      partnerCode: this.cfg.partnerCode,
      requestId: i.txnRef,
      orderId: i.txnRef,
      amount: i.amount,
      orderInfo: i.orderInfo,
      redirectUrl: this.urls.returnUrl,
      ipnUrl: this.urls.ipnUrl,
      requestType: 'captureWallet',
      extraData: '',
      lang: 'vi',
    };
    const raw = sigString({
      accessKey: this.cfg.accessKey,
      amount: req.amount,
      extraData: req.extraData,
      ipnUrl: req.ipnUrl,
      orderId: req.orderId,
      orderInfo: req.orderInfo,
      partnerCode: req.partnerCode,
      redirectUrl: req.redirectUrl,
      requestId: req.requestId,
      requestType: req.requestType,
    });
    const res = await this.fetchFn(
      `${this.cfg.endpoint}/v2/gateway/api/create`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...req,
          signature: hmac256(this.cfg.secretKey, raw),
        }),
        signal: AbortSignal.timeout(30_000),
      },
    );
    const body = (await res.json()) as {
      resultCode?: number;
      message?: string;
      payUrl?: string;
    };
    if (body.resultCode !== 0 || !body.payUrl) {
      throw new Error(
        `MoMo create failed: ${body.resultCode} ${body.message ?? ''}`,
      );
    }
    return body.payUrl;
  }

  verifyCallback(p: Record<string, unknown>): GatewayResult | null {
    const s = (k: string) => str(p[k]);
    const raw = sigString({
      accessKey: this.cfg.accessKey,
      amount: s('amount'),
      extraData: s('extraData'),
      message: s('message'),
      orderId: s('orderId'),
      orderInfo: s('orderInfo'),
      orderType: s('orderType'),
      partnerCode: s('partnerCode'),
      payType: s('payType'),
      requestId: s('requestId'),
      responseTime: s('responseTime'),
      resultCode: s('resultCode'),
      transId: s('transId'),
    });
    if (!safeEqualHex(s('signature'), hmac256(this.cfg.secretKey, raw)))
      return null;
    if (s('partnerCode') !== this.cfg.partnerCode) return null;
    return this.result(
      s('orderId'),
      Number(s('amount')),
      Number(s('resultCode')),
      s('transId'),
      p,
    );
  }

  async query(i: { txnRef: string; amount: number }): Promise<GatewayResult> {
    const requestId = `${i.txnRef}Q${Date.now()}`;
    const raw = sigString({
      accessKey: this.cfg.accessKey,
      orderId: i.txnRef,
      partnerCode: this.cfg.partnerCode,
      requestId,
    });
    const res = await this.fetchFn(
      `${this.cfg.endpoint}/v2/gateway/api/query`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          partnerCode: this.cfg.partnerCode,
          requestId,
          orderId: i.txnRef,
          lang: 'vi',
          signature: hmac256(this.cfg.secretKey, raw),
        }),
        signal: AbortSignal.timeout(30_000),
      },
    );
    const r = (await res.json()) as Record<string, unknown>;
    if (str(r.orderId) !== i.txnRef)
      throw new Error('MoMo query: response for another order');
    return this.result(
      i.txnRef,
      Number(r.amount ?? i.amount),
      Number(r.resultCode),
      str(r.transId),
      r,
    );
  }

  private result(
    txnRef: string,
    amount: number,
    code: number,
    transId: string,
    raw: Record<string, unknown>,
  ): GatewayResult {
    return {
      txnRef,
      amount,
      // 9000 = authorized: final for one-step (auto-capture) payments.
      outcome:
        code === 0 || code === 9000
          ? 'succeeded'
          : PENDING_CODES.has(code)
            ? 'pending'
            : 'failed',
      providerTransactionId: transId && transId !== '0' ? transId : null,
      resultCode: String(code),
      raw,
    };
  }
}

export function sigString(fields: Record<string, string | number>): string {
  return Object.entries(fields)
    .map(([k, v]) => `${k}=${v}`)
    .join('&');
}

export function hmac256(secret: string, data: string): string {
  return createHmac('sha256', secret).update(data, 'utf8').digest('hex');
}

function safeEqualHex(a: string, b: string): boolean {
  const x = Buffer.from(a.toLowerCase());
  const y = Buffer.from(b.toLowerCase());
  return x.length === y.length && timingSafeEqual(x, y);
}
