import express from 'express';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import orderRoutes from '../routes/order.route.js';
import errorMiddleware from '../middlewares/error.middleware.js';
import Order from '../models/order.model.js';

export function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/orders', orderRoutes);
  app.use(errorMiddleware);
  return app;
}

export function generateToken(id, role) {
  return jwt.sign({ id, role }, process.env.JWT_SECRET, { expiresIn: '1d' });
}

export async function clearDatabase() {
  await mongoose.connection.db.dropDatabase();
}

export async function seedOrder(overrides = {}) {
  const defaults = {
    user: new mongoose.Types.ObjectId(),
    orderItems: [
      {
        product: new mongoose.Types.ObjectId(),
        quantity: 1,
        price: 100,
      },
    ],
    shippingInfo: {
      address: '123 Test St',
      city: 'Test City',
      country: 'Test Country',
      postalCode: '12345',
      phone: '1234567890',
    },
    paymentInfo: {
      id: 'pay_test123',
      status: 'Paid',
    },
    orderStatus: 'Processing',
    totalAmount: 100,
  };
  return Order.create({ ...defaults, ...overrides });
}
