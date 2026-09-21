/**
 * Property Test: Password is always stored hashed
 * Validates: Requirement 3.6
 *
 * FOR ALL valid registration payloads, THE Auth_Service SHALL store a
 * bcrypt-hashed password, never the plaintext password.
 */

import '../setup.js';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createTestApp } from '../helpers.js';
import User from '../../models/user.model.js';

const app = createTestApp();

const plaintextPasswords = [
  'simple123',
  'P@ssw0rd!',
  'aVeryLongPasswordThatIsStillValid99',
  '12345678',
  'correct-horse-battery-staple',
  'Tr0ub4dor&3',
  'hunter2',
  '        ', // spaces only — still a valid string
];

describe('Property: password is always stored hashed (Requirement 3.6)', () => {
  plaintextPasswords.forEach((plaintext, index) => {
    it(`stored password is bcrypt hash, not plaintext — case ${index + 1}: "${plaintext.trim() || '<spaces>'}"`, async () => {
      const email = `user${index}@property.test`;

      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({ name: `User ${index}`, email, password: plaintext });

      expect(res.status).toBe(201);

      const dbUser = await User.findOne({ email });
      expect(dbUser).not.toBeNull();

      // Property 1: stored value must NOT equal the plaintext
      expect(dbUser.password).not.toBe(plaintext);

      // Property 2: bcrypt.compare must confirm the stored value is the hash of the plaintext
      const matches = await bcrypt.compare(plaintext, dbUser.password);
      expect(matches).toBe(true);
    });
  });
});
