/**
 * Razorpay Utility Tests — validateWebhookSignature
 * Requirements: 6.13, 6.14
 */

import '../setup.js';
import crypto from 'crypto';
import { validateWebhookSignature } from '../../utils/razorpay.js';

function computeExpectedSig(rawBody) {
  return crypto
    .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET)
    .update(rawBody)
    .digest('hex');
}

describe('validateWebhookSignature', () => {
  test('matching signature → true', () => {
    const rawBody = Buffer.from(JSON.stringify({ event: 'payment.captured' }));
    const sig = computeExpectedSig(rawBody);

    const result = validateWebhookSignature(rawBody, sig);
    expect(result).toBe(true);
  });

  test('non-matching signature → false', () => {
    const rawBody = Buffer.from(JSON.stringify({ event: 'payment.captured' }));
    const result = validateWebhookSignature(rawBody, 'invalidsignature');
    expect(result).toBe(false);
  });

  test('empty signature → false', () => {
    const rawBody = Buffer.from('{}');
    const result = validateWebhookSignature(rawBody, '');
    expect(result).toBe(false);
  });

  test('null signature → false', () => {
    const rawBody = Buffer.from('{}');
    const result = validateWebhookSignature(rawBody, null);
    expect(result).toBe(false);
  });
});
