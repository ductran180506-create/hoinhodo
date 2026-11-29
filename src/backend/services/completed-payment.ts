import type { Order } from '@/shared/types';

export function isCompletedPayment(order: Pick<Order, 'status' | 'orderCode' | 'amountVnd'>): boolean {
  const amount = Number(order.amountVnd);
  return order.status === 'completed' && Number.isFinite(amount) && amount > 0
    && !/^(CHECKIN_|LUCKY_|FREE_SPIN_|EXCHANGE_VIP|EX_VIP|ADMIN_)/i.test(order.orderCode);
}
