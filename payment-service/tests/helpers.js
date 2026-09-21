import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { jest } from '@jest/globals';
import paymentRoutes from '../routes/payment.route.js';
import errorMiddleware from '../middlewares/error.middleware.js';
import Payment from '../models/Payment.model.js';

export function createTestApp() {
  const app = express();

  // Webhook route needs raw body — must be registered before express.json()
  app.use('/api/v1/payments/webhook/razorpay', express.raw({ type: 'application/json' }));

  app.use(cors());
  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true }));

  app.use('/api/v1/payments', paymentRoutes);
  app.use(errorMiddleware);

  return app;
}

export function generateToken(id, role) {
  return jwt.sign({ id, role }, process.env.JWT_SECRET, { expiresIn: '1d' });
}

export async function clearDatabase() {
  await mongoose.connection.db.dropDatabase();
}

export async function seedPayment(overrides = {}) {
  const defaults = {
    orderId: new mongoose.Types.ObjectId().toString(),
    razorpayOrderId: 'order_test123',
    amount: 50000,
    currency: 'INR',
    status: 'created',
    user: new mongoose.Types.ObjectId(),
    email: 'test@example.com',
    contact: '9999999999',
  };
  return Payment.create({ ...defaults, ...overrides });
}

export const mockNotifyOrderService = jest.fn();
