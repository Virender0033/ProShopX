/**
 * Auth Service Integration Tests
 * Requirements: 3.1, 3.2, 3.3, 3.4, 3.5
 */

import '../setup.js';
import request from 'supertest';
import { createTestApp, generateToken, seedUser } from '../helpers.js';
import User from '../../models/user.model.js';

const app = createTestApp();

describe('POST /api/v1/auth/register', () => {
  it('valid body → 201 and user persisted in DB', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Alice', email: 'alice@example.com', password: 'secret123' });

    expect(res.status).toBe(201);
    expect(res.body.data.token).toBeDefined();

    const dbUser = await User.findOne({ email: 'alice@example.com' });
    expect(dbUser).not.toBeNull();
    expect(dbUser.name).toBe('Alice');
  });

  it('duplicate email → 400', async () => {
    await seedUser({ email: 'dup@example.com' });

    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Dup', email: 'dup@example.com', password: 'secret123' });

    expect(res.status).toBe(400);
  });
});

describe('POST /api/v1/auth/login', () => {
  it('valid credentials → 200 with JWT', async () => {
    await seedUser({ email: 'login@example.com' });

    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'login@example.com', password: 'password123' });

    expect(res.status).toBe(200);
    expect(res.body.data.token).toBeDefined();
    expect(typeof res.body.data.token).toBe('string');
  });
});

describe('GET /api/v1/auth/me', () => {
  it('valid Bearer token → 200 with profile', async () => {
    const user = await seedUser({ email: 'me@example.com' });
    const token = generateToken(user._id.toString(), user.role);

    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.email).toBe('me@example.com');
    expect(res.body.data.password).toBeUndefined();
  });

  it('without token → 401', async () => {
    const res = await request(app).get('/api/v1/auth/me');
    expect(res.status).toBe(401);
  });
});
