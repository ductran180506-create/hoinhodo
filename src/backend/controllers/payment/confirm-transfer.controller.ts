import { NextRequest } from 'next/server';
import { paymentResponse, requirePaymentReader } from '@/backend/auth/payment-access';
import { db } from '@/backend/repositories/db';
import { syncGmailSacombankPayments } from '@/backend/services/gmail-payment';
import { getUserBalanceAndVip } from '@/backend/services/vip-server';
import { getAdminOrderStatus, isOrderWaiting } from '@/shared/admin-order-status';

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const orderCode = body?.orderCode;
  if (typeof orderCode !== 'string' || !orderCode.trim()) {
    return paymentResponse({ success: false, message: 'Thiếu mã đơn hàng.' }, 400);
  }
  try {
    const reader = requirePaymentReader(req, body.userId);
    if (reader.response) return reader.response;
    let order = db.getOrderByCode(orderCode);
    if (!order || order.userId !== reader.userId) {
      return paymentResponse({ success: false, message: 'Không tìm thấy đơn hàng.' }, 404);
    }
    if (isOrderWaiting(order.status)) {
      if (getAdminOrderStatus(order, Date.now()) === 'pending') db.markOrderProcessing(orderCode);
      await syncGmailSacombankPayments(orderCode, true).catch(() => {});
      order = db.getOrderByCode(orderCode) ?? order;
    }
    const status = getAdminOrderStatus(order, Date.now());
    const wallet = await getUserBalanceAndVip(reader.userId);
    return paymentResponse({ success: true, status, completed: status === 'completed', isExpired: status === 'expired', ...wallet });
  } catch {
    return paymentResponse({ success: false, message: 'Chưa xác nhận được chuyển khoản.' }, 503);
  }
}
