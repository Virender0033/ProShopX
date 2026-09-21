/**
 * Payment Controller Unit Tests
 * Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.10, 6.11
 *
 * Strategy: Use in-memory MongoDB + mock razorpay.js and orderService.js
 * via jest.unstable_mockModule (ESM-compatible mocking).
 */

import { jest } from '@jest/globals';

// Mock external modules before any imports that use them
jest.unstable_mockModule('../../utils/razorpay.js', () => ({
  createOrder: jest.fn().mockResolvedValue({ id: 'order_mock123', amount: 5000000 }),
  refundPayment: jest.fn().mockResolvedValue({ id: 'rfnd_mock123', amount: 5000000, status: 'processed' }),
  validateWebhookSignature: jest.fn().mockReturnValue(true),
}));

jest.unstable_mockModule('../../utils/orderService.js', () => ({
  default: jest.fn().mockResolvedValue(undefined),
}));

const { default: request } = await import('supertest');
const { createTestApp, generateToken, seedPayment } = await import('../helpers.js');
const { default: Payment } = await import('../../models/Payment.model.js');
const { createOrder: mockRpCreateOrder, refundPayment: mockRpRefund } = await import('../../utils/razorpay.js');
const { default: mockNotifyOrderService } = await import('../../utils/orderService.js');

import '../setup.js';

const app = createTestApp();

const userId = '64a1b2c3d4e5f6a7b8c9d0e1';
const token = generateToken(userId, 'user');

// ─── createRazorpayOrder ──────────────────────────────────────────────────────

describe('createRazorpayOrder', () => {
  test('missing orderId → 400', async () => {
    const res = await request(app)
      .post('/api/v1/payments/create-order')
      .set('Authorization', `Bearer ${token}`)
      .send({ amount: 500, userId });

    expect(res.status).toBe(400);
  });

  test('missing amount → 400', async () => {
    const res = await request(app)
      .post('/api/v1/payments/create-order')
      .set('Authorization', `Bearer ${token}`)
      .send({ orderId: 'ord_1', userId });

    expect(res.status).toBe(400);
  });

  test('missing userId → 400', async () => {
    const res = await request(app)
      .post('/api/v1/payments/create-order')
      .set('Authorization', `Bearer ${token}`)
      .send({ orderId: 'ord_1', amount: 500 });

    expect(res.status).toBe(400);
  });

  test('duplicate idempotencyKey → 200 with existing record', async () => {
    const existing = await seedPayment({ idempotencyKey: 'idem_key_001' });

    const res = await request(app)
      .post('/api/v1/payments/create-order')
      .set('Authorization', `Bearer ${token}`)
      .send({ orderId: 'ord_new', amount: 500, userId, idempotencyKey: 'idem_key_001' });

    expect(res.status).toBe(200);
    expect(res.body.data._id).toBe(existing._id.toString());
  });

  test('valid input → 201 with order and payment', async () => {
    const res = await request(app)
      .post('/api/v1/payments/create-order')
      .set('Authorization', `Bearer ${token}`)
      .send({ orderId: 'ord_valid', amount: 500, userId });

    expect(res.status).toBe(201);
    expect(res.body.data).toHaveProperty('order');
    expect(res.body.data).toHaveProperty('payment');
    expect(mockRpCreateOrder).toHaveBeenCalled();
  });
});

// ─── verifyPayment ────────────────────────────────────────────────────────────

describe('verifyPayment', () => {
  test('valid HMAC signature → 200 status "paid"', async () => {
    const payment = await seedPayment({ razorpayOrderId: 'order_verify_ok' });

    // Compute a valid signature
    const { createHmac } = await import('crypto');
    const body = `order_verify_ok|pay_verify_ok`;
    const sig = createHmac('sha256', process.env.RAZORPAY_KEY_SECRET).update(body).digest('hex');

    const res = await request(app)
      .post('/api/v1/payments/verify-payment')
      .set('Authorization', `Bearer ${token}`)
      .send({
        razorpayOrderId: 'order_verify_ok',
        razorpayPaymentId: 'pay_verify_ok',
        razorpaySignature: sig,
      });

    expect(res.status).toBe(200);
    const updated = await Payment.findById(payment._id);
    expect(updated.status).toBe('paid');
  });

  test('invalid signature → 400 "Invalid signature"', async () => {
    const res = await request(app)
      .post('/api/v1/payments/verify-payment')
      .set('Authorization', `Bearer ${token}`)
      .send({
        razorpayOrderId: 'order_bad_sig',
        razorpayPaymentId: 'pay_bad_sig',
        razorpaySignature: 'invalidsignature',
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Invalid signature');
  });

  test('valid signature but no matching payment → 404', async () => {
    const { createHmac } = await import('crypto');
    const body = `order_no_record|pay_no_record`;
    const sig = createHmac('sha256', process.env.RAZORPAY_KEY_SECRET).update(body).digest('hex');

    const res = await request(app)
      .post('/api/v1/payments/verify-payment')
      .set('Authorization', `Bearer ${token}`)
      .send({
        razorpayOrderId: 'order_no_record',
        razorpayPaymentId: 'pay_no_record',
        razorpaySignature: sig,
      });

    expect(res.status).toBe(404);
  });
});

// ─── refundPayment ────────────────────────────────────────────────────────────

describe('refundPayment', () => {
  test('missing razorpayPaymentId → 400', async () => {
    const res = await request(app)
      .post('/api/v1/payments/refund')
      .set('Authorization', `Bearer ${token}`)
      .send({ amount: 100 });

    expect(res.status).toBe(400);
  });

  test('valid razorpayPaymentId → 200 with refund entry appended', async () => {
    await seedPayment({ razorpayPaymentId: 'pay_refund_test' });

    const res = await request(app)
      .post('/api/v1/payments/refund')
      .set('Authorization', `Bearer ${token}`)
      .send({ razorpayPaymentId: 'pay_refund_test', amount: 100 });

    expect(res.status).toBe(200);
    expect(mockRpRefund).toHaveBeenCalledWith('pay_refund_test', expect.any(Number));

    const updated = await Payment.findOne({ razorpayPaymentId: 'pay_refund_test' });
    expect(updated.refund.length).toBeGreaterThan(0);
  });
});
