import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import errorMiddleware from '../middleware/error.middleware.js';
import authRoutes from '../routes/auth.route.js';
import User from '../models/user.model.js';

export function createTestApp() {
  const app = express();
  app.use(cors());
  app.use(express.json());
  app.use('/api/v1/auth', authRoutes);
  app.use(errorMiddleware);
  return app;
}

export function generateToken(id, role) {
  return jwt.sign({ id, role }, process.env.JWT_SECRET, { expiresIn: '1d' });
}

export async function clearDatabase() {
  await mongoose.connection.db.dropDatabase();
}

export async function seedUser(overrides = {}) {
  const hashedPassword = await bcrypt.hash('password123', 10);
  const defaults = {
    name: 'Test User',
    email: 'test@example.com',
    password: hashedPassword,
    role: 'user',
  };
  return User.create({ ...defaults, ...overrides });
}
