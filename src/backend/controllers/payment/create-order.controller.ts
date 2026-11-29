import { NextRequest } from 'next/server';
import { paymentResponse, requirePaymentReader } from '@/backend/auth/payment-access';
import { isSqlWriteConflict } from '@/backend/lib/mssql';
import { db } from '@/backend/repositories/db';
import { generateOrderCode, generateVietQrUrl, DEFAULT_BANK_CONFIG } from '@/backend/services/vietqr';
import { syncGmailSacombankPayments } from '@/backend/services/gmail-payment';
import { isOrderWaiting, orderPendingSeconds, orderQrSeconds, orderReconciliationWindowMs } from '@/shared/admin-order-status';
import type { Order, OrderPackage } from '@/shared/types';
import { randomUUID } from 'node:crypto';

const packages = {
  COIN_10K: { amount: 10000, coins: 15, vipDays: 0, name: 'Gói 15 Điểm (Ủng hộ 10k)' },
  COIN_20K: { amount: 20000, coins: 25, vipDays: 0, name: 'Gói 25 Điểm (Ủng hộ 20k)' },
  COIN_50K: { amount: 50000, coins: 75, vipDays: 0, name: 'Gói 75 Điểm (Ủng hộ 50k)' },
  VIP_39K: { amount: 39000, coins: 30, vipDays: 30, name: 'Gói Hội Viên VIP 30 Ngày (+ Tặng 30 Điểm)' },
};

function respondWithOrder(order: Order, reused: boolean) {
  const createdAt = Date.parse(order.createdAt);
  const packageName = order.packageType === 'TIP_COFFEE' ? 'Mời Cà Phê Tác Giả' : packages[order.packageType]?.name;
  return paymentResponse({
    success: true,
    reused,
    order: {
      id: order.id, orderCode: order.orderCode, amountVnd: order.amountVnd,
      packageType: order.packageType, packageName: packageName || 'Nạp điểm',
      coinsReceived: order.coinsReceived, vipDaysReceived: order.vipDaysReceived,
      qrUrl: order.status === 'completed' ? '' : generateVietQrUrl({ amount: order.amountVnd, orderCode: order.orderCode }),
      status: order.status, createdAt: order.createdAt,
      expiresAt: new Date(createdAt + orderPendingSeconds * 1000).toISOString(),
      displayExpiresAt: new Date(createdAt + orderQrSeconds * 1000).toISOString(),
      durationSeconds: orderQrSeconds, actualDurationSeconds: orderPendingSeconds,
      bankInfo: {
        bankId: DEFAULT_BANK_CONFIG.bankId,
        accountNo: DEFAULT_BANK_CONFIG.accountNo,
        accountName: DEFAULT_BANK_CONFIG.accountName,
      },
    },
  });
}

async function checkPreviousRecharge(userId: string, previousOrderCode: unknown) {
  db.refreshState();
  const oldest = Date.now() - orderReconciliationWindowMs;
  const recent = db.getAllOrders().filter(order => order.userId === userId && order.packageType !== 'TIP_COFFEE'
    && order.amountVnd > 0 && Date.parse(order.createdAt) >= oldest);
  const requested = recent.find(order => order.orderCode === previousOrderCode);
  if (requested?.status === 'completed') return requested;

  const pending = recent.filter(order => isOrderWaiting(order.status));
  if (requested) pending.sort((a, b) => Number(b.orderCode === requested.orderCode) - Number(a.orderCode === requested.orderCode));
  if (!pending.length) return undefined;

  await syncGmailSacombankPayments(undefined, true).catch(() => {});
  db.refreshState();
  for (const order of pending) {
    const checked = db.getOrderByCode(order.orderCode);
    if (checked?.status === 'completed') return checked;
  }
  return undefined;
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const packageType = body?.packageType;
  if (packageType !== 'TIP_COFFEE' && (typeof packageType !== 'string' || !Object.hasOwn(packages, packageType))) {
    return paymentResponse({ success: false, message: 'Gói thanh toán không hợp lệ.' }, 400);
  }

  try {
    const reader = requirePaymentReader(req, body.userId);
    if (reader.response) return reader.response;
    const isTip = packageType === 'TIP_COFFEE';
    if (!isTip) {
      const completed = await checkPreviousRecharge(reader.userId, body.previousOrderCode);
      if (completed) return respondWithOrder(completed, true);
    }
    const customAmount = Number(body.customAmount ?? 10000);
    if (isTip && (!Number.isSafeInteger(customAmount) || customAmount < 5000 || customAmount > 2_147_483_647)) {
      return paymentResponse({ success: false, message: 'Số tiền mời cà phê không hợp lệ.' }, 400);
    }
    const tip = isTip ? body.tipDetails : undefined;
    if (tip && (typeof tip.storyId !== 'string' || !Number.isInteger(tip.chapterIndex)
      || !db.getChapterByIndex(tip.storyId, tip.chapterIndex))) {
      return paymentResponse({ success: false, message: 'Tập truyện không hợp lệ.' }, 400);
    }
    const pkg = isTip
      ? { amount: customAmount, coins: Math.floor(customAmount / 500), vipDays: 0 }
      : packages[packageType as keyof typeof packages];
    const now = Date.now();
    const createdAt = new Date(now).toISOString();
    const orderData = {
      id: `ord-${randomUUID()}`,
      userId: reader.userId,
      packageType: packageType as OrderPackage,
      amountVnd: pkg.amount,
      coinsReceived: pkg.coins,
      vipDaysReceived: pkg.vipDays,
      status: 'pending' as const,
      tipDetails: tip ? {
        storyId: tip.storyId,
        chapterIndex: tip.chapterIndex,
        message: typeof tip.message === 'string' ? tip.message.trim().slice(0, 500) : undefined,
        isPrivate: tip.isPrivate === true,
      } : undefined,
      createdAt,
    };
    let order;
    try {
      order = db.createOrder({ ...orderData, orderCode: generateOrderCode(packageType) });
    } catch (error) {
      if (!isSqlWriteConflict(error)) throw error;
      order = db.createOrder({ ...orderData, orderCode: generateOrderCode(packageType) });
    }
    return respondWithOrder(order, order.id !== orderData.id);
  } catch {
    return paymentResponse({ success: false, message: 'Chưa tạo được đơn hàng.' }, 503);
  }
}
