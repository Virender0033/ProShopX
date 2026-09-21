/**
 * notifyOrderService Unit Tests
 * Requirements: 6.12
 *
 * When axios.patch throws a network error, notifyOrderService should
 * create a PendingTask with type "ORDER_UPDATE" and the correct payload.
 */

import { jest } from '@jest/globals';

jest.unstable_mockModule('axios', () => ({
  default: {
    patch: jest.fn().mockRejectedValue(new Error('Network Error')),
  },
}));

const { default: notifyOrderService } = await import('../../utils/orderService.js');
const { default: PendingTask } = await import('../../models/PendingTask.model.js');

import '../setup.js';

describe('notifyOrderService — network failure', () => {
  test('creates a PendingTask with type "ORDER_UPDATE" and correct payload', async () => {
    const orderId = 'order_pending_test';
    const status = 'paid';

    await notifyOrderService(orderId, status);

    const task = await PendingTask.findOne({ type: 'ORDER_UPDATE' });
    expect(task).not.toBeNull();
    expect(task.type).toBe('ORDER_UPDATE');
    expect(task.payload.orderId).toBe(orderId);
    expect(task.payload.status).toBe(status);
  });
});
