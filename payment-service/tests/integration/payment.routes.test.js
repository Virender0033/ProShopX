/**
 * Payment Service Integration Tests
 * Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7
 */

import { jest } from '@jest/globals';
import crypto from 'crypto';

jest.unstable_mockModule('../../utils/razorpay.js', () => ({
  createOrder: jest.fn().mockResolvedValue({ id: 'order_int_mock', amount: 50000 }),
  refundPayment: jest.fn().mockResolvedValue({ id: 'rfnd_int_mock', amount: 50000, status: 'processed' }),
  validateWebhookSignature: jest.fn().mockReturnValue(true),
}));

jest.unstable_mockModule('../../utils/orderService.js', () => ({
  default: jest.fn().mockResolvedValue(undefined),
  fetchOrderFromOrderService: jest.fn().mockResolvedValue({
    user: '64a1b2c3d4e5f6a7b8c9d0e1',
    totalAmount: 500,
  }),
}));

const { default: request } = await import('supertest');
const { createTestApp, generateToken, seedPayment } = await import('../helpers.js');
const { default: Payment } = await import('../../models/Payment.model.js');
const { default: mockNotifyOrderService } = await import('../../utils/orderService.js');
const { validateWebhookSignature: mockValidate } = await import('../../utils/razorpay.js');

import '../setup.js';

const app = createTestApp();

const userId = '64a1b2c3d4e5f6a7b8c9d0e1';
const userToken = generateToken(userId, 'user');
const adminToken = generateToken('64a1b2c3d4e5f6a7b8c9d0e2', 'admin');

function computeSig(orderId, paymentId) {
  return crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
}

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
          notes: { orderId, userId },
        },
      },
    },
  });
}

describe('POST /api/v1/payments/create-order', () => {
  test('valid JWT + body → 201, Payment document persisted', async () => {
    const res = await request(app)
      .post('/api/v1/payments/create-order')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ orderId: 'ord_int_1', amount: 500, userId });

    expect(res.status).toBe(201);
    expect(res.body.data).toHaveProperty('payment');

    const dbPayment = await Payment.findById(res.body.data.payment._id);
    expect(dbPayment).not.toBeNull();
    expect(dbPayment.orderId).toBe('ord_int_1');
  });
});

describe('POST /api/v1/payments/verify-payment', () => {
  test('valid signature → 200, Payment status updated to "paid"', async () => {
    const payment = await seedPayment({ user: userId, razorpayOrderId: 'order_int_verify' });
    const sig = computeSig('order_int_verify', 'pay_int_verify');

    const res = await request(app)
      .post('/api/v1/payments/verify-payment')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        razorpayOrderId: 'order_int_verify',
        razorpayPaymentId: 'pay_int_verify',
        razorpaySignature: sig,
      });

    expect(res.status).toBe(200);
    const updated = await Payment.findById(payment._id);
    expect(updated.status).toBe('paid');
  });
});

describe('POST /api/v1/payments/refund', () => {
  test('non-admin JWT → 403', async () => {
    const res = await request(app)
      .post('/api/v1/payments/refund')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ razorpayPaymentId: 'pay_int_refund', amount: 100 });

    expect(res.status).toBe(403);
  });

  test('valid admin JWT + razorpayPaymentId → 200, refund entry appended', async () => {
    await seedPayment({ razorpayPaymentId: 'pay_int_refund', status: 'paid', amount: 500 });

    const res = await request(app)
      .post('/api/v1/payments/refund')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ razorpayPaymentId: 'pay_int_refund', amount: 100 });

    expect(res.status).toBe(200);
    const updated = await Payment.findOne({ razorpayPaymentId: 'pay_int_refund' });
    expect(updated.refund.length).toBeGreaterThan(0);
  });
});

describe('GET /api/v1/payments/history/user', () => {
  test('valid JWT → only that user\'s payments', async () => {
    await seedPayment({ user: userId, orderId: 'ord_user_hist_1' });
    await seedPayment({ user: userId, orderId: 'ord_user_hist_2' });
    await seedPayment({ user: '64a1b2c3d4e5f6a7b8c9d0ff', orderId: 'ord_other_hist' });

    const res = await request(app)
      .get('/api/v1/payments/history/user')
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThanOrEqual(2);
    res.body.data.forEach((p) => {
      expect(p.user.toString()).toBe(userId);
    });
  });
});

describe('GET /api/v1/payments/history/admin', () => {
  test('admin JWT → all payments', async () => {
    await seedPayment({ orderId: 'ord_admin_hist_1' });

    const res = await request(app)
      .get('/api/v1/payments/history/admin')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  test('non-admin JWT → 403', async () => {
    const res = await request(app)
      .get('/api/v1/payments/history/admin')
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(403);
  });
});

describe('POST /api/v1/payments/webhook/razorpay', () => {
  test('valid signature + payment.captured → 200 { success: true }, status "paid"', async () => {
    mockValidate.mockReturnValue(true);

    const paymentId = 'pay_wh_int';
    const orderId = 'order_wh_int';
    const body = buildWebhookBody('payment.captured', paymentId, orderId);

    const res = await request(app)
      .post('/api/v1/payments/webhook/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', 'valid_sig')
      .send(Buffer.from(body));

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    const payment = await Payment.findOne({ razorpayPaymentId: paymentId });
    expect(payment).not.toBeNull();
    expect(payment.status).toBe('paid');
  });
});
