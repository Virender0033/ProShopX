/**
 * Auth Middleware Unit Tests
 * Requirements: 2.9, 2.10, 2.11
 */

import '../setup.js';
import request from 'supertest';
import express from 'express';
import jwt from 'jsonwebtoken';
import errorMiddleware from '../../middleware/error.middleware.js';
import authmiddleware from '../../middleware/auth.middleware.js';

function createMiddlewareTestApp() {
  const app = express();
  app.use(express.json());
  app.get('/protected', authmiddleware, (req, res) => {
    res.status(200).json({ user: req.user });
  });
  app.use(errorMiddleware);
  return app;
}

const app = createMiddlewareTestApp();

describe('authmiddleware — no Authorization header', () => {
  test('missing header → 401 "Unauthorized"', async () => {
    const res = await request(app).get('/protected');
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Unauthorized');
  });

  test('non-Bearer scheme → 401 "Unauthorized"', async () => {
    const res = await request(app)
      .get('/protected')
      .set('Authorization', 'Token somevalue');
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Unauthorized');
  });
});

describe('authmiddleware — invalid token', () => {
  test('malformed token → 401 "Invalid token"', async () => {
    const res = await request(app)
      .get('/protected')
      .set('Authorization', 'Bearer not.a.valid.jwt');
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid token');
  });

  test('expired token → 401 "Invalid token"', async () => {
    const expiredToken = jwt.sign(
      { id: 'user123', role: 'user' },
      process.env.JWT_SECRET,
      { expiresIn: '0s' }
    );
    const res = await request(app)
      .get('/protected')
      .set('Authorization', `Bearer ${expiredToken}`);
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid token');
  });

  test('wrong secret → 401 "Invalid token"', async () => {
    const wrongToken = jwt.sign({ id: 'user123', role: 'user' }, 'wrong-secret');
    const res = await request(app)
      .get('/protected')
      .set('Authorization', `Bearer ${wrongToken}`);
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid token');
  });
});

describe('authmiddleware — valid token', () => {
  test('valid token → 200, req.user populated', async () => {
    const token = jwt.sign(
      { id: 'abc123', role: 'user' },
      process.env.JWT_SECRET,
      { expiresIn: '1d' }
    );
    const res = await request(app)
      .get('/protected')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ id: 'abc123', role: 'user' });
  });
});
