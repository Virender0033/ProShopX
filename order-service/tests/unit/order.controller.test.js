/**
 * Order Controller Unit Tests
 * Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6
 */

import '../setup.js';
import request from 'supertest';
import mongoose from 'mongoose';
import { createTestApp, generateToken, seedOrder } from '../helpers.js';

const app = createTestApp();

const validBody = {
  orderItems: [
    {
      product: new mongoose.Types.ObjectId().toString(),
      quantity: 2,
      price: 50,
    },
  ],
  shippingInfo: {
    address: '1 Main St',
    city: 'Testville',
    country: 'Testland',
    postalCode: '00000',
    phone: '5550001111',
  },
  totalAmount: 100,
  paymentInfo: { id: 'pay_abc', status: 'Pending' },
};

describe('createOrder', () => {
  const userId = new mongoose.Types.ObjectId().toString();
  const token = generateToken(userId, 'user');

  test('empty orderItems → 400 "No order items provided"', async () => {
    const res = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ ...validBody, orderItems: [] });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('No order items provided');
  });

  test('valid items → 201 with order', async () => {
    const res = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${token}`)
      .send(validBody);

    expect(res.status).toBe(201);
    expect(res.body.data).toHaveProperty('_id');
    expect(res.body.data.orderItems).toHaveLength(1);
  });

  test('paymentInfo.status === "Paid" → paidAt is a Date', async () => {
    const res = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ ...validBody, paymentInfo: { id: 'pay_paid', status: 'Paid' } });

    expect(res.status).toBe(201);
    expect(res.body.data.paidAt).toBeTruthy();
    expect(new Date(res.body.data.paidAt).toString()).not.toBe('Invalid Date');
  });
});

describe('getOrderById', () => {
  const userId = new mongoose.Types.ObjectId().toString();
  const token = generateToken(userId, 'user');

  test('non-existent ID → 404 "Order not found"', async () => {
    const fakeId = new mongoose.Types.ObjectId().toString();
    const res = await request(app)
      .get(`/api/v1/orders/${fakeId}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(404);
    expect(res.body.message).toBe('Order not found');
  });

  test('valid ID → 200 with order', async () => {
    const order = await seedOrder({ user: new mongoose.Types.ObjectId(userId) });
    const res = await request(app)
      .get(`/api/v1/orders/${order._id}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data._id).toBe(order._id.toString());
  });
});

describe('getMyOrders', () => {
  test('returns only orders belonging to req.user.id', async () => {
    const myUserId = new mongoose.Types.ObjectId();
    const otherUserId = new mongoose.Types.ObjectId();

    await seedOrder({ user: myUserId });
    await seedOrder({ user: myUserId });
    await seedOrder({ user: otherUserId });

    const token = generateToken(myUserId.toString(), 'user');
    const res = await request(app)
      .get('/api/v1/orders/my')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);
    res.body.data.forEach((order) => {
      expect(order.user).toBe(myUserId.toString());
    });
  });
});
