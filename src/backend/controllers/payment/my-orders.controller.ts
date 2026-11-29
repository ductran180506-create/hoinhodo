import { NextRequest } from 'next/server';
import { paymentResponse, requirePaymentReader } from '@/backend/auth/payment-access';
import { db } from '@/backend/repositories/db';
import { generateVietQrUrl } from '@/backend/services/vietqr';
import { getAdminOrderStatus, isOrderWaiting, orderQrSeconds, orderPendingSeconds } from '@/shared/admin-order-status';

const packageNames: Record<string, string> = {
  VIP_39K: '👑 Gói Hội Viên VIP 30 Ngày (+30 Điểm)',
  COIN_50K: '🍕 Gói 75 Điểm (50.000đ)',
  COIN_20K: '🥤 Gói 25 Điểm (20.000đ)',
  COIN_10K: '☕ Gói 15 Điểm (10.000đ)',
  TIP_COFFEE: '☕ Mời Cà Phê Tác Giả',
  EXCHANGE_VIP: '👑 Đổi 40 Điểm ➔ 7 Ngày VIP',
  CHECKIN: '🎁 Thưởng Điểm Danh Hàng Ngày',
  LUCKY: '🎡 Thưởng Vòng Quay May Mắn',
};

export async function GET(req: NextRequest) {
  try {
    const reader = requirePaymentReader(req, req.nextUrl.searchParams.get('userId'));
    if (reader.response) return reader.response;
    const now = Date.now();
    const orders = db.getAllOrders().filter(order => order.userId === reader.userId).map(order => {
      const createdAt = Date.parse(order.createdAt);
      const qrExpiresAt = createdAt + orderQrSeconds * 1000;
      const isSystemExpired = now >= createdAt + orderPendingSeconds * 1000;
      const remainingSec = Math.max(0, Math.floor((qrExpiresAt - now) / 1000));
      const status = getAdminOrderStatus(order, now);
      const code = order.orderCode;
      const packageType = code.includes('EXCHANGE_VIP') || code.includes('EX_VIP') ? 'EXCHANGE_VIP'
        : code.includes('CHECKIN') ? 'CHECKIN' : code.includes('LUCKY') ? 'LUCKY' : order.packageType;
      return {
        id: order.id, orderCode: code, amountVnd: order.amountVnd,
        coinsReceived: order.coinsReceived, vipDaysReceived: order.vipDaysReceived,
        packageType, packageName: packageNames[packageType] || '🎁 Quà Tặng / Phần Thưởng',
        status, createdAt: order.createdAt, expiresAt: new Date(qrExpiresAt).toISOString(),
        isExpired: status === 'expired', isSystemExpired, remainingSec,
        qrUrl: isOrderWaiting(status) && remainingSec > 0
          ? generateVietQrUrl({ amount: order.amountVnd, orderCode: code }) : '',
      };
    });
    const activePendingOrder = orders.find(order => isOrderWaiting(order.status)) ?? null;
    return paymentResponse({ success: true, orders, activePendingOrder });
  } catch {
    return paymentResponse({ success: false, message: 'Chưa đọc được lịch sử nạp.' }, 503);
  }
}
