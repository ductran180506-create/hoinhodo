import { NextRequest } from 'next/server';
import { paymentResponse, requirePaymentReader } from '@/backend/auth/payment-access';
import { db } from '@/backend/repositories/db';
import { syncGmailSacombankPayments } from '@/backend/services/gmail-payment';
import { getUserBalanceAndVip } from '@/backend/services/vip-server';
import { getAdminOrderStatus, isOrderWaiting } from '@/shared/admin-order-status';

export async function GET(req: NextRequest) {
  const orderCode = req.nextUrl.searchParams.get('orderCode');
  if (!orderCode) return paymentResponse({ success: false, message: 'Thiếu mã đơn.' }, 400);
  try {
    const reader = requirePaymentReader(req);
    if (reader.response) return reader.response;
    let order = db.getOrderByCode(orderCode);
    if (!order || order.userId !== reader.userId) {
      return paymentResponse({ success: false, message: 'Không tìm thấy đơn hàng.' }, 404);
    }
    if (isOrderWaiting(order.status)) {
      await syncGmailSacombankPayments(order.orderCode).catch(() => {});
      order = db.getOrderByCode(orderCode) ?? order;
    }
    const status = getAdminOrderStatus(order, Date.now());
    const wallet = await getUserBalanceAndVip(reader.userId);
    return paymentResponse({ success: true, status, completed: status === 'completed', isExpired: status === 'expired', ...wallet });
  } catch {
    return paymentResponse({ success: false, message: 'Chưa kiểm tra được đơn hàng.' }, 503);
  }
}
