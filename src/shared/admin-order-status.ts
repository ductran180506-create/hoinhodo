import type { Order } from '@/shared/types';

export const orderQrSeconds = 10 * 60;
export const orderPendingSeconds = 15 * 60;
export const orderReconciliationWindowMs = 48 * 60 * 60 * 1000;

export function isOrderWaiting(status: Order['status']): boolean {
  return status === 'pending' || status === 'processing';
}

export function getAdminOrderStatus(order: Pick<Order, 'status' | 'createdAt'>, now: number): Order['status'] {
  const createdAt = Date.parse(order.createdAt);
  return isOrderWaiting(order.status) && now - createdAt >= orderPendingSeconds * 1000
    ? 'expired'
    : order.status;
}
