/**
 * Order Service Integration Tests
 * Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6
 */

import '../setup.js';
import request from 'supertest';
import mongoose from 'mongoose';
import { createTestApp, generateToken, seedOrder } from '../helpers.js';
import Order from '../../models/order.model.js';

const app = createTestApp();

const validOrderBody = {
  orderItems: [
    {
      product: new mongoose.Types.ObjectId().toString(),
      quantity: 1,
      price: 200,
    },
  ],
  shippingInfo: {
    address: '10 Test Ave',
    city: 'Testburg',
    country: 'Testland',
    postalCode: '11111',
    phone: '9990001111',
  },
  totalAmount: 200,
  paymentInfo: { id: 'pay_int_test', status: 'Pending' },
};

describe('POST /api/v1/orders', () => {
  it('valid JWT + body → 201, order persisted', async () => {
    const userId = new mongoose.Types.ObjectId().toString();
    const token = generateToken(userId, 'user');

    const res = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${token}`)
      .send(validOrderBody);

    expect(res.status).toBe(201);
    expect(res.body.data).toHaveProperty('_id');

    const dbOrder = await Order.findById(res.body.data._id);
    expect(dbOrder).not.toBeNull();
    expect(dbOrder.totalAmount).toBe(200);
  });
});

describe('GET /api/v1/orders/my', () => {
  it('valid JWT → only that user\'s orders', async () => {
    const myId = new mongoose.Types.ObjectId();
    const otherId = new mongoose.Types.ObjectId();

    await seedOrder({ user: myId });
    await seedOrder({ user: myId });
    await seedOrder({ user: otherId });

    const token = generateToken(myId.toString(), 'user');
    const res = await request(app)
      .get('/api/v1/orders/my')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);
  });
});

describe('GET /api/v1/orders/:id', () => {
  it('valid JWT + valid ID → 200 with order', async () => {
    const userId = new mongoose.Types.ObjectId();
    const order = await seedOrder({ user: userId });
    const token = generateToken(userId.toString(), 'user');

    const res = await request(app)
      .get(`/api/v1/orders/${order._id}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data._id).toBe(order._id.toString());
  });

  it('non-existent ID → 404', async () => {
    const token = generateToken(new mongoose.Types.ObjectId().toString(), 'user');
    const fakeId = new mongoose.Types.ObjectId().toString();

    const res = await request(app)
      .get(`/api/v1/orders/${fakeId}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(404);
  });
});

describe('GET /api/v1/orders', () => {
  it('admin JWT → 200 all orders', async () => {
    await seedOrder({ user: new mongoose.Types.ObjectId() });
    const adminToken = generateToken(new mongoose.Types.ObjectId().toString(), 'admin');

    const res = await request(app)
      .get('/api/v1/orders')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it('non-admin JWT → 403', async () => {
    const userToken = generateToken(new mongoose.Types.ObjectId().toString(), 'user');

    const res = await request(app)
      .get('/api/v1/orders')
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(403);
  });
});
