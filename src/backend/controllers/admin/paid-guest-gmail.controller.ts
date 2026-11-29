import { NextRequest, NextResponse } from 'next/server';
import { isAuthorizedAdmin } from '@/backend/auth/admin-auth';
import { paidGuestGmailEnabled } from '@/backend/auth/paid-guest-access';
import { db } from '@/backend/repositories/db';
import { listGmailClaims, reviewGmailClaim } from '@/backend/repositories/paid-guest-gmail';
import { isCompletedPayment } from '@/backend/services/completed-payment';

export async function GET(req: NextRequest) {
  if (!isAuthorizedAdmin(req)) return NextResponse.json({ message: 'Cần đăng nhập quản trị.' }, { status: 401 });
  if (!paidGuestGmailEnabled()) return NextResponse.json({ enabled: false, claims: [] });
  try {
    return NextResponse.json({ enabled: true, claims: await listGmailClaims() });
  } catch {
    return NextResponse.json({ message: 'Chưa tải được yêu cầu đối soát.' }, { status: 503 });
  }
}

export async function POST(req: NextRequest) {
  if (!isAuthorizedAdmin(req)) return NextResponse.json({ message: 'Cần đăng nhập quản trị.' }, { status: 401 });
  if (!paidGuestGmailEnabled()) return NextResponse.json({ message: 'Xác minh Gmail chưa được bật.' }, { status: 503 });
  const body = await req.json().catch(() => null);
  if (typeof body?.id !== 'string' || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(body.id)
    || !['approve', 'reject'].includes(body.action)) {
    return NextResponse.json({ message: 'Yêu cầu không hợp lệ.' }, { status: 400 });
  }

  try {
    let matchedOrder: { code: string; userId: string } | undefined;
    if (body.action === 'approve') {
      const orderCode = typeof body.orderCode === 'string' ? body.orderCode.trim() : '';
      const order = orderCode.length <= 100 ? db.getOrderByCode(orderCode) : undefined;
      if (!order || !isCompletedPayment(order) || !order.userId || db.getPaidGuestId(order.userId) !== order.userId) {
        return NextResponse.json({ message: 'Mã đơn phải thuộc một khách chưa đăng ký và đã thanh toán.' }, { status: 409 });
      }
      matchedOrder = { code: order.orderCode, userId: order.userId };
    }
    const saved = await reviewGmailClaim(body.id, matchedOrder);
    if (!saved) return NextResponse.json({ message: 'Không thể duyệt. Kiểm tra số tiền, trạng thái yêu cầu và liên kết Gmail hiện có.' }, { status: 409 });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ message: 'Chưa lưu được kết quả đối soát.' }, { status: 503 });
  }
}
