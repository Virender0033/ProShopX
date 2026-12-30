/**
 * Payment Webhook Handler Tests
 * Requirements: 6.7, 6.8, 6.9
 */

import { jest } from '@jest/globals';
import crypto from 'crypto';

jest.unstable_mockModule('../../utils/razorpay.js', () => ({
  createOrder: jest.fn(),
  refundPayment: jest.fn(),
  validateWebhookSignature: jest.fn(),
}));

jest.unstable_mockModule('../../utils/orderService.js', () => ({
  default: jest.fn().mockResolvedValue(undefined),
  fetchOrderFromOrderService: jest.fn(),
}));

const { default: request } = await import('supertest');
const { createTestApp, seedPayment } = await import('../helpers.js');
const { default: Payment } = await import('../../models/Payment.model.js');
const { validateWebhookSignature: mockValidate } = await import('../../utils/razorpay.js');
const { default: mockNotifyOrderService } = await import('../../utils/orderService.js');

import '../setup.js';

const app = createTestApp();

function buildWebhookBody(eventName, paymentId, orderId) {
  return JSON.stringify({
    event: eventName,
    payload: {
      payment: {
        entity: {
          id: paymentId,
          order_id: orderId,
          amount: 50000,
          currency: 'INR',
          notes: { orderId, userId: 'user_test' },
        },
      },
    },
  });
}

function validSig(rawBody) {
  return crypto
    .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET)
    .update(rawBody)
    .digest('hex');
}

describe('webhookHandler', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('invalid webhook signature → 400 { success: false }', async () => {
    mockValidate.mockReturnValue(false);

    const body = buildWebhookBody('payment.captured', 'pay_wh1', 'order_wh1');
    const res = await request(app)
      .post('/api/v1/payments/webhook/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', 'badsig')
      .send(Buffer.from(body));

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  test('payment.captured event → status "paid" + notifyOrderService called', async () => {
    mockValidate.mockReturnValue(true);
    mockNotifyOrderService.mockResolvedValue(undefined);

    const paymentId = 'pay_captured_wh';
    const orderId = 'order_captured_wh';
    const body = buildWebhookBody('payment.captured', paymentId, orderId);

    const res = await request(app)
      .post('/api/v1/payments/webhook/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', validSig(body))
      .send(Buffer.from(body));

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    const payment = await Payment.findOne({ razorpayPaymentId: paymentId });
    expect(payment).not.toBeNull();
    expect(payment.status).toBe('paid');
    expect(mockNotifyOrderService).toHaveBeenCalledWith(orderId, 'paid');
  });

  test('payment.failed event → status "failed" + notifyOrderService called', async () => {
    mockValidate.mockReturnValue(true);
    mockNotifyOrderService.mockResolvedValue(undefined);

    const paymentId = 'pay_failed_wh';
    const orderId = 'order_failed_wh';
    const body = buildWebhookBody('payment.failed', paymentId, orderId);

    const res = await request(app)
      .post('/api/v1/payments/webhook/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', validSig(body))
      .send(Buffer.from(body));

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    const payment = await Payment.findOne({ razorpayPaymentId: paymentId });
    expect(payment).not.toBeNull();
    expect(payment.status).toBe('failed');
    expect(mockNotifyOrderService).toHaveBeenCalledWith(orderId, 'failed');
  });
});
