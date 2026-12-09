import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AppError } from '../../common/app-error.js';
import { str } from '../../common/utils/str.js';
import { PaymentsService, type SettleOutcome } from './payments.service.js';

const VNPAY_IPN: Partial<
  Record<SettleOutcome, { RspCode: string; Message: string }>
> = {
  confirmed: { RspCode: '00', Message: 'Confirm Success' },
  failed: { RspCode: '00', Message: 'Confirm Success' },
  refund: { RspCode: '00', Message: 'Confirm Success' },
  duplicate: { RspCode: '00', Message: 'Confirm Success' },
  already: { RspCode: '02', Message: 'Order already confirmed' },
  not_found: { RspCode: '01', Message: 'Order not found' },
  amount_mismatch: { RspCode: '04', Message: 'Invalid amount' },
};

const shown = (o: SettleOutcome | undefined, fallback: 'pending' | 'failed') =>
  o === 'confirmed' || o === 'already'
    ? 'success'
    : o === 'failed'
      ? 'failed'
      : fallback;

/**
 * Gateway callbacks. Only IPNs (server to server) and status queries change
 * anything; the return pages only verify, reconcile, and send the browser on
 * to the web app's result page.
 */
@Public()
@SkipThrottle()
@Controller('payments')
export class PaymentsController {
  constructor(
    @Inject(PaymentsService) private readonly payments: PaymentsService,
  ) {}

  @Get('config')
  config() {
    return {
      mode: this.payments.cfg.mode,
      providers: this.payments.cfg.providers,
    };
  }

  // VNPay: IPN is a GET, answered with JSON RspCode.
  @Get('vnpay/ipn')
  async vnpayIpn(@Query() query: Record<string, unknown>) {
    try {
      const r = this.payments.gateway('vnpay').verifyCallback(query);
      if (!r) return { RspCode: '97', Message: 'Invalid signature' };
      const { outcome } = await this.payments.settle('vnpay', r);
      return VNPAY_IPN[outcome] ?? { RspCode: '99', Message: 'Unknown error' };
    } catch {
      return { RspCode: '99', Message: 'Unknown error' };
    }
  }

  @Get('vnpay/return')
  async vnpayReturn(
    @Query() query: Record<string, unknown>,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const r = this.payments.gateway('vnpay').verifyCallback(query);
    if (!r) return res.redirect(303, this.payments.resultUrl(null, 'failed'));
    await this.payments.reconcile('vnpay', r.txnRef, req.ip ?? '');
    return this.finish(
      res,
      r.txnRef,
      r.outcome === 'failed' ? 'failed' : 'pending',
    );
  }

  // MoMo: IPN is a JSON POST, answered with 204.
  @Post('momo/ipn')
  @HttpCode(204)
  async momoIpn(@Body() body: Record<string, unknown>) {
    const r = this.payments.gateway('momo').verifyCallback(body);
    if (!r) throw new AppError(400, 'INVALID_SIGNATURE', 'Invalid signature');
    await this.payments.settle('momo', r);
  }

  @Get('momo/return')
  async momoReturn(
    @Query() query: Record<string, unknown>,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const r = this.payments.gateway('momo').verifyCallback(query);
    if (!r) return res.redirect(303, this.payments.resultUrl(null, 'failed'));
    await this.payments.reconcile('momo', r.txnRef, req.ip ?? '');
    return this.finish(
      res,
      r.txnRef,
      r.outcome === 'failed' ? 'failed' : 'pending',
    );
  }

  private async finish(
    res: Response,
    txnRef: string,
    fallback: 'pending' | 'failed',
  ) {
    const appointmentId = await this.payments.appointmentIdOf(txnRef);
    return res.redirect(
      303,
      this.payments.resultUrl(
        appointmentId,
        fallback === 'failed' ? 'failed' : 'pending',
      ),
    );
  }

  // Mock gateway (PAYMENT_MODE=mock only).
  @Get('mock/checkout')
  @Header('Cache-Control', 'no-store')
  async mockCheckout(
    @Query('ref') ref: string,
    @Query('sig') sig: string,
    @Res() res: Response,
  ) {
    const mock = this.payments.mock;
    if (
      !mock ||
      typeof ref !== 'string' ||
      typeof sig !== 'string' ||
      !mock.verifyCheckout(ref, sig)
    ) {
      throw new AppError(404, 'NOT_FOUND', 'Not found');
    }
    const txn = await this.payments.findPending(ref);
    if (!txn)
      return res.redirect(
        303,
        this.payments.resultUrl(
          await this.payments.appointmentIdOf(ref),
          'pending',
        ),
      );
    const form = (outcome: string, label: string, color: string) =>
      `<form method="post" action="complete"><input type="hidden" name="ref" value="${ref}"><input type="hidden" name="outcome" value="${outcome}"><input type="hidden" name="sig" value="${mock.sign(ref, outcome)}"><button style="background:${color}">${label}</button></form>`;
    res.setHeader(
      'Content-Security-Policy',
      `default-src 'none'; style-src 'unsafe-inline'; form-action 'self' ${new URL(this.payments.cfg.appUrl).origin}`,
    );
    res.type('html')
      .send(`<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Cổng thanh toán giả lập</title>
<style>body{font-family:system-ui,sans-serif;background:#f4f7fa;display:grid;place-items:center;min-height:100vh;margin:0}main{background:#fff;padding:32px;border-radius:16px;max-width:380px;width:100%;box-shadow:0 8px 30px #0001}h1{font-size:18px;margin:0 0 4px}.amount{font-size:32px;font-weight:700;margin:16px 0}.note{color:#b45309;background:#fef3c7;padding:8px 12px;border-radius:8px;font-size:13px}button{width:100%;padding:12px;border:0;border-radius:10px;color:#fff;font-size:15px;font-weight:600;margin-top:12px;cursor:pointer}</style>
<main><h1>Cổng thanh toán giả lập</h1><div>Mã giao dịch: ${ref}</div><div class="amount">${txn.amount.toLocaleString('vi-VN')} đ</div><p class="note">PAYMENT_MODE=mock: không có tiền thật. Dùng để test luồng đặt lịch.</p>${form('succeeded', 'Thanh toán thành công', '#0b7a75')}${form('failed', 'Thanh toán thất bại', '#b91c1c')}</main></html>`);
  }

  @Post('mock/complete')
  async mockComplete(
    @Body() body: Record<string, unknown>,
    @Res() res: Response,
  ) {
    const mock = this.payments.mock;
    if (!mock) throw new AppError(404, 'NOT_FOUND', 'Not found');
    const txn = await this.payments.findPending(str(body.ref));
    const r = mock.verifyCallback({ ...body, amount: txn?.amount ?? -1 });
    if (!r) throw new AppError(400, 'INVALID_SIGNATURE', 'Invalid signature');
    const { outcome, appointmentId } = await this.payments.settle('mock', r);
    return res.redirect(
      303,
      this.payments.resultUrl(appointmentId ?? null, shown(outcome, 'pending')),
    );
  }
}
