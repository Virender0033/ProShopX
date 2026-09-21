/**
 * Order Admin Tests
 * Requirements: 4.7, 4.8
 */

import '../setup.js';
import request from 'supertest';
import mongoose from 'mongoose';
import { createTestApp, generateToken, seedOrder } from '../helpers.js';

const app = createTestApp();

describe('getAllOrders', () => {
  beforeEach(async () => {
    // Seed a couple of orders from different users
    await seedOrder({ user: new mongoose.Types.ObjectId() });
    await seedOrder({ user: new mongoose.Types.ObjectId() });
  });

  test('admin role → 200 with all orders', async () => {
    const adminToken = generateToken(new mongoose.Types.ObjectId().toString(), 'admin');
    const res = await request(app)
      .get('/api/v1/orders')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(2);
  });

  test('non-admin role → 403', async () => {
    const userToken = generateToken(new mongoose.Types.ObjectId().toString(), 'user');
    const res = await request(app)
      .get('/api/v1/orders')
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(403);
  });
});
