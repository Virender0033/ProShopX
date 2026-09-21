/**
 * Property Test: Order invariants on creation
 * Validates: Requirement 5.7
 *
 * FOR ALL valid order creation payloads:
 * - totalAmount > 0
 * - orderStatus === "Processing" by default
 */

import '../setup.js';
import request from 'supertest';
import mongoose from 'mongoose';
import { createTestApp, generateToken } from '../helpers.js';

const app = createTestApp();

const userId = new mongoose.Types.ObjectId().toString();
const token = generateToken(userId, 'user');

const orderVariants = [
  {
    label: 'single item, price 100',
    orderItems: [{ product: new mongoose.Types.ObjectId().toString(), quantity: 1, price: 100 }],
    totalAmount: 100,
  },
  {
    label: 'two items, price 250',
    orderItems: [
      { product: new mongoose.Types.ObjectId().toString(), quantity: 2, price: 50 },
      { product: new mongoose.Types.ObjectId().toString(), quantity: 1, price: 150 },
    ],
    totalAmount: 250,
  },
  {
    label: 'large order, price 9999',
    orderItems: [{ product: new mongoose.Types.ObjectId().toString(), quantity: 10, price: 999.9 }],
    totalAmount: 9999,
  },
];

const shippingInfo = {
  address: '1 Property St',
  city: 'Proptown',
  country: 'Testland',
  postalCode: '99999',
  phone: '1112223333',
};

describe('Property: order invariants on creation (Requirement 5.7)', () => {
  orderVariants.forEach(({ label, orderItems, totalAmount }) => {
    it(`totalAmount > 0 and orderStatus === "Processing" — ${label}`, async () => {
      const res = await request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${token}`)
        .send({
          orderItems,
          shippingInfo,
          totalAmount,
          paymentInfo: { id: 'pay_prop', status: 'Pending' },
        });

      expect(res.status).toBe(201);
      expect(res.body.data.totalAmount).toBeGreaterThan(0);
      expect(res.body.data.orderStatus).toBe('Processing');
    });
  });
});
