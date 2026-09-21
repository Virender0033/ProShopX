import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import productRoutes from '../routes/product.route.js';
import errorMiddleware from '../middleware/error.middleware.js';
import Product from '../models/product.model.js';

export function createTestApp() {
  const app = express();
  app.use(cors());
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  app.use('/api/v1/products', productRoutes);
  app.use(errorMiddleware);
  return app;
}

export function generateToken(id, role) {
  return jwt.sign({ id, role }, process.env.JWT_SECRET, { expiresIn: '1d' });
}

export async function clearDatabase() {
  await mongoose.connection.db.dropDatabase();
}

export async function seedProduct(overrides = {}) {
  const defaults = {
    name: 'Test Product',
    description: 'A test product description',
    price: 99.99,
    category: 'Electronics',
    brand: 'TestBrand',
    stock: 10,
    image: 'https://mock.cloudinary.com/image.jpg',
    imagePublicId: 'mock_public_id',
  };
  return Product.create({ ...defaults, ...overrides });
}

// Pre-configured mock for ../utils/cloudinary.js
// Mirrors the default cloudinary export shape used by the product controller
export const mockCloudinaryUploader = {
  destroy: jest.fn().mockResolvedValue({ result: 'ok' }),
  upload: jest.fn().mockResolvedValue({
    secure_url: 'https://mock.cloudinary.com/image.jpg',
    public_id: 'mock_public_id',
  }),
};
