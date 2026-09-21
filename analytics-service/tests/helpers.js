import express from 'express';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import analyticsRoutes from '../routes/analytics.route.js';
import errorMiddleware from '../middlewares/error.middleware.js';
import Order from '../models/order.model.js';
import Product from '../models/product.model.js';

export function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/analytics', analyticsRoutes);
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

export async function seedProduct(overrides = {}) {
  const defaults = {
    name: 'Test Product',
    description: 'A test product description',
    price: 99.99,
    category: 'Test Category',
    brand: 'Test Brand',
    stock: 10,
  };
  return Product.create({ ...defaults, ...overrides });
}
