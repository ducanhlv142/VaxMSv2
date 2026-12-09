import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.js';
import type { OnlineProvider } from '../../entities/index.js';

export type PaymentMode = Env['PAYMENT_MODE'];

const DEFAULT_URLS = {
  sandbox: {
    vnpayPay: 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html',
    vnpayApi: 'https://sandbox.vnpayment.vn/merchant_webapi/api/transaction',
    momo: 'https://test-payment.momo.vn',
  },
  production: {
    vnpayPay: 'https://pay.vnpay.vn/vpcpay.html',
    vnpayApi: 'https://merchant.vnpay.vn/merchant_webapi/api/transaction',
    momo: 'https://payment.momo.vn',
  },
} as const;

/** Which gateways run, against which environment, with which keys: all from env, nothing in code. */
@Injectable()
export class PaymentConfig {
  readonly mode: PaymentMode;
  readonly timeoutMinutes: number;
  readonly appUrl: string;
  readonly apiUrl: string;
  readonly vnpay: {
    tmnCode: string;
    hashSecret: string;
    payUrl: string;
    apiUrl: string;
  } | null;
  readonly momo: {
    partnerCode: string;
    accessKey: string;
    secretKey: string;
    endpoint: string;
  } | null;

  constructor(@Inject(ConfigService) config: ConfigService<Env, true>) {
    const get = <K extends keyof Env>(k: K) =>
      config.get(k, { infer: true }) as Env[K];
    this.mode = get('PAYMENT_MODE');
    this.timeoutMinutes = get('PAYMENT_TIMEOUT_MINUTES');
    this.appUrl = get('APP_URL').replace(/\/$/, '');
    this.apiUrl = (get('PUBLIC_API_URL') ?? get('APP_URL')).replace(/\/$/, '');
    const urls =
      this.mode === 'production'
        ? DEFAULT_URLS.production
        : DEFAULT_URLS.sandbox;
    this.vnpay =
      this.mode !== 'mock' && get('VNPAY_TMN_CODE') && get('VNPAY_HASH_SECRET')
        ? {
            tmnCode: get('VNPAY_TMN_CODE'),
            hashSecret: get('VNPAY_HASH_SECRET'),
            payUrl: get('VNPAY_PAY_URL') ?? urls.vnpayPay,
            apiUrl: get('VNPAY_API_URL') ?? urls.vnpayApi,
          }
        : null;
    this.momo =
      this.mode !== 'mock' &&
      get('MOMO_PARTNER_CODE') &&
      get('MOMO_ACCESS_KEY') &&
      get('MOMO_SECRET_KEY')
        ? {
            partnerCode: get('MOMO_PARTNER_CODE'),
            accessKey: get('MOMO_ACCESS_KEY'),
            secretKey: get('MOMO_SECRET_KEY'),
            endpoint: (get('MOMO_ENDPOINT') ?? urls.momo).replace(/\/$/, ''),
          }
        : null;
  }

  /** Online methods customers can pick. In mock mode both go through the fake gateway. */
  get providers(): OnlineProvider[] {
    if (this.mode === 'mock') return ['vnpay', 'momo'];
    return [
      ...(this.vnpay ? (['vnpay'] as const) : []),
      ...(this.momo ? (['momo'] as const) : []),
    ];
  }
}
