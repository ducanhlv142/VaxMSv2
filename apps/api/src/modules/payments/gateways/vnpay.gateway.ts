import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { vnCompact } from '../../../common/utils/vn-time.js';
import type {
  CreatePaymentInput,
  GatewayResult,
  PaymentGateway,
} from './gateway.js';

/**
 * VNPAY PAY v2.1.0.
 * Hash: the vnp_* parameters except the hash itself, sorted by name,
 * URL-encoded as Java's URLEncoder does (space = '+'), joined with '&',
 * HMAC-SHA512 with the hash secret, hex.
 */
export class VnpayGateway implements PaymentGateway {
  constructor(
    private readonly cfg: {
      tmnCode: string;
      hashSecret: string;
      payUrl: string;
      apiUrl: string;
    },
    private readonly urls: { returnUrl: string },
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async createPaymentUrl(i: CreatePaymentInput): Promise<string> {
    const params: Record<string, string> = {
      vnp_Version: '2.1.0',
      vnp_Command: 'pay',
      vnp_TmnCode: this.cfg.tmnCode,
      vnp_Amount: String(i.amount * 100),
      vnp_CurrCode: 'VND',
      vnp_TxnRef: i.txnRef,
      vnp_OrderInfo: i.orderInfo,
      vnp_OrderType: 'other',
      vnp_Locale: 'vn',
      vnp_ReturnUrl: this.urls.returnUrl,
      vnp_IpAddr: normalizeIp(i.clientIp),
      vnp_CreateDate: vnCompact(i.createdAt),
      vnp_ExpireDate: vnCompact(i.expiresAt),
    };
    const query = signedQuery(params);
    return `${this.cfg.payUrl}?${query}&vnp_SecureHash=${hmac512(this.cfg.hashSecret, query)}`;
  }

  verifyCallback(raw: Record<string, unknown>): GatewayResult | null {
    const params: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (k.startsWith('vnp_') && typeof v === 'string') params[k] = v;
    }
    const given = params.vnp_SecureHash ?? '';
    delete params.vnp_SecureHash;
    delete params.vnp_SecureHashType;
    if (!safeEqualHex(given, hmac512(this.cfg.hashSecret, signedQuery(params))))
      return null;
    if (params.vnp_TmnCode !== this.cfg.tmnCode) return null;
    const ok =
      params.vnp_ResponseCode === '00' && params.vnp_TransactionStatus === '00';
    return {
      txnRef: params.vnp_TxnRef ?? '',
      amount: Math.round(Number(params.vnp_Amount ?? 0) / 100),
      outcome: ok ? 'succeeded' : 'failed',
      providerTransactionId: params.vnp_TransactionNo || null,
      resultCode: `${params.vnp_ResponseCode ?? ''}/${params.vnp_TransactionStatus ?? ''}`,
      raw: params,
    };
  }

  async query(i: {
    txnRef: string;
    amount: number;
    createdAt: Date;
    clientIp: string;
  }): Promise<GatewayResult> {
    const body: Record<string, string> = {
      vnp_RequestId: randomBytes(12).toString('hex'),
      vnp_Version: '2.1.0',
      vnp_Command: 'querydr',
      vnp_TmnCode: this.cfg.tmnCode,
      vnp_TxnRef: i.txnRef,
      vnp_OrderInfo: `Truy van ${i.txnRef}`,
      vnp_TransactionDate: vnCompact(i.createdAt),
      vnp_CreateDate: vnCompact(new Date()),
      vnp_IpAddr: normalizeIp(i.clientIp),
    };
    const data = [
      body.vnp_RequestId,
      body.vnp_Version,
      body.vnp_Command,
      body.vnp_TmnCode,
      body.vnp_TxnRef,
      body.vnp_TransactionDate,
      body.vnp_CreateDate,
      body.vnp_IpAddr,
      body.vnp_OrderInfo,
    ].join('|');
    body.vnp_SecureHash = hmac512(this.cfg.hashSecret, data);
    const res = await this.fetchFn(this.cfg.apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });
    const r = (await res.json()) as Record<string, string>;
    const respData = [
      r.vnp_ResponseId,
      r.vnp_Command,
      r.vnp_ResponseCode,
      r.vnp_Message,
      r.vnp_TmnCode,
      r.vnp_TxnRef,
      r.vnp_Amount,
      r.vnp_BankCode,
      r.vnp_PayDate,
      r.vnp_TransactionNo,
      r.vnp_TransactionType,
      r.vnp_TransactionStatus,
      r.vnp_OrderInfo,
      r.vnp_PromotionCode,
      r.vnp_PromotionAmount,
    ]
      .map((v) => v ?? '')
      .join('|');
    if (
      !safeEqualHex(
        r.vnp_SecureHash ?? '',
        hmac512(this.cfg.hashSecret, respData),
      )
    ) {
      throw new Error('VNPay querydr: invalid response signature');
    }
    const found = r.vnp_ResponseCode === '00';
    const status = r.vnp_TransactionStatus;
    return {
      txnRef: i.txnRef,
      amount: found ? Math.round(Number(r.vnp_Amount) / 100) : i.amount,
      // 01 = not completed yet; a missing transaction is still pending (the customer may be on the page).
      outcome:
        found && status === '00'
          ? 'succeeded'
          : found && status !== '01'
            ? 'failed'
            : 'pending',
      providerTransactionId: r.vnp_TransactionNo || null,
      resultCode: `${r.vnp_ResponseCode ?? ''}/${status ?? ''}`,
      raw: r,
    };
  }
}

/** URL-encodes like Java's URLEncoder (what VNPay's samples use): space as '+', and !'()~ escaped. */
export function javaUrlEncode(s: string): string {
  return encodeURIComponent(s)
    .replace(
      /[!'()~]/g,
      (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
    )
    .replace(/%20/g, '+');
}

/** The sorted, encoded `k=v&k=v` string VNPay signs. */
export function signedQuery(params: Record<string, string>): string {
  return Object.keys(params)
    .filter((k) => params[k] !== '' && params[k] != null)
    .sort()
    .map((k) => `${javaUrlEncode(k)}=${javaUrlEncode(params[k])}`)
    .join('&');
}

export function hmac512(secret: string, data: string): string {
  return createHmac('sha512', secret).update(data, 'utf8').digest('hex');
}

function safeEqualHex(a: string, b: string): boolean {
  const x = Buffer.from(a.toLowerCase());
  const y = Buffer.from(b.toLowerCase());
  return x.length === y.length && timingSafeEqual(x, y);
}

function normalizeIp(ip: string): string {
  const v = ip.replace(/^::ffff:/, '');
  return v.length >= 7 ? v.slice(0, 45) : '127.0.0.1';
}
