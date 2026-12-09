/** What the payments service needs from VNPay, MoMo and the mock gateway. */
export interface CreatePaymentInput {
  txnRef: string;
  amount: number;
  orderInfo: string;
  clientIp: string;
  createdAt: Date;
  expiresAt: Date;
}

/** A gateway's verified word on one transaction (from a callback or a status query). */
export interface GatewayResult {
  txnRef: string;
  /** In VND. */
  amount: number;
  outcome: 'succeeded' | 'failed' | 'pending';
  providerTransactionId: string | null;
  resultCode: string;
  raw: Record<string, unknown>;
}

export interface PaymentGateway {
  createPaymentUrl(input: CreatePaymentInput): Promise<string>;
  /** Parses and verifies a callback (IPN or return redirect). `null` when the signature is wrong. */
  verifyCallback(params: Record<string, unknown>): GatewayResult | null;
  /** Asks the gateway for the transaction's state (when the IPN could not reach us). */
  query(input: {
    txnRef: string;
    amount: number;
    createdAt: Date;
    clientIp: string;
  }): Promise<GatewayResult>;
}
