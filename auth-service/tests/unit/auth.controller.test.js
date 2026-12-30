/**
 * Auth Controller Unit Tests
 * Uses supertest + in-memory MongoDB (setup.js lifecycle).
 *
 * Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8
 */

import '../setup.js';
import request from 'supertest';
import { createTestApp, seedUser } from '../helpers.js';
import User from '../../models/user.model.js';

const app = createTestApp();

// ─── userRegister ────────────────────────────────────────────────────────────

describe('userRegister', () => {
  test('missing required field → 400 with descriptive error', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: 'a@b.com', password: '123' }); // no name

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/All fields are required/i);
  });

  test('duplicate email → 400 "User already exists"', async () => {
    await seedUser({ email: 'dup@test.com' });

    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Alice', email: 'dup@test.com', password: 'pass123' });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('User already exists');
  });

  test('valid unique credentials → 201 with user (no password) and token', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Bob', email: 'bob@test.com', password: 'pass123', role: 'admin' });

    expect(res.status).toBe(201);
    expect(res.body.data).toHaveProperty('user');
    expect(res.body.data.user).not.toHaveProperty('password');
    expect(res.body.data.user.role).toBe('user');
    expect(res.body.data).toHaveProperty('token');
    expect(typeof res.body.data.token).toBe('string');
  });
});

// ─── userLogin ───────────────────────────────────────────────────────────────

describe('userLogin', () => {
  test('missing credentials → 400', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'ghost@test.com' });

    expect(res.status).toBe(400);
  });

  test('unknown email → 401 "Invalid credentials"', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'ghost@test.com', password: 'pass' });

    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid credentials');
  });

  test('wrong password → 401 "Invalid credentials"', async () => {
    await seedUser({ email: 'user@test.com' });

    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'user@test.com', password: 'wrongpassword' });

    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid credentials');
  });

  test('correct credentials → 200 with user (no password) and token', async () => {
    await seedUser({ email: 'login@test.com' });

    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'login@test.com', password: 'password123' });

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveProperty('user');
    expect(res.body.data.user).not.toHaveProperty('password');
    expect(res.body.data).toHaveProperty('token');
    expect(typeof res.body.data.token).toBe('string');
  });
});

// ─── getMe ───────────────────────────────────────────────────────────────────

describe('getMe', () => {
  test('valid JWT, user exists → 200 without password field', async () => {
    const registerRes = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Carol', email: 'carol@test.com', password: 'pass123' });

    const { token } = registerRes.body.data;

    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data).not.toHaveProperty('password');
    expect(res.body.data).toHaveProperty('name', 'Carol');
    expect(res.body.data).toHaveProperty('email', 'carol@test.com');
  });

  test('user deleted after token issued → 404', async () => {
    const registerRes = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Dave', email: 'dave@test.com', password: 'pass123' });

    const { token, user } = registerRes.body.data;

    // Delete the user from DB to simulate a deleted account
    await User.findByIdAndDelete(user._id);

    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(404);
  });
});
