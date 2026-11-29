import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { paidGuestGmailRequired, requiresPaidGuestGmail } from '@/backend/auth/paid-guest-access';
import { getAuthenticatedUserId } from '@/backend/auth/user-auth';
import { db } from '@/backend/repositories/db';
import { timeUntilVietnamMidnight, vietnamDay } from '@/backend/services/vietnam-calendar';

export async function GET(req: NextRequest) {
  const userId = req.nextUrl.searchParams.get('userId');
  if (userId && requiresPaidGuestGmail(req, userId)) return paidGuestGmailRequired();
  const settings = db.getLuckyWheelSettings();
  const now = Date.now();
  const todayStr = vietnamDay(now);
  const spins = db.getLuckyWheelHistory();
  const recentUserSpins = userId ? spins.filter(spin => spin.userId === userId) : [];
  const usedFreeSpin = recentUserSpins.some(spin => spin.spinType === 'free' && vietnamDay(Date.parse(spin.createdAt)) === todayStr);
  return NextResponse.json({
    success: true, canFreeSpin: settings.freeSpinDaily && !usedFreeSpin, costCoins: settings.spinCostCoins,
    todayStr, timeLeftMs: timeUntilVietnamMidnight(now), prizes: settings.prizes.map(({ weight, ...prize }) => prize),
    recentWinners: spins.filter(spin => spin.prizeType !== 'none').slice(0, 6)
      .map(spin => ({ name: spin.userName ? `${spin.userName.slice(0, 2)}***` : 'Độc giả', prize: spin.prizeLabel, timeAgo: '' })),
    recentUserSpins: recentUserSpins.slice(0, 5),
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const userId = body?.userId;
    const spinType = body?.spinType ?? 'free';
    if (typeof userId === 'string' && requiresPaidGuestGmail(req, userId)) return paidGuestGmailRequired();
    if (typeof userId !== 'string' || !userId || getAuthenticatedUserId(req) !== userId) {
      return NextResponse.json({ success: false, message: 'Vui lòng đăng nhập để quay thưởng.' }, { status: 401 });
    }
    if (spinType !== 'free' && spinType !== 'coins') {
      return NextResponse.json({ success: false, message: 'Loại lượt quay không hợp lệ.' }, { status: 400 });
    }
    const settings = db.getLuckyWheelSettings();
    if (spinType === 'free' && !settings.freeSpinDaily) {
      return NextResponse.json({ success: false, needCoins: true, message: 'Lượt quay miễn phí đang tắt.' }, { status: 409 });
    }
    const weights = settings.prizes.map(prize => Math.max(0, Number(prize.weight) || 0));
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    if (total <= 0) return NextResponse.json({ success: false, message: 'Vòng quay chưa được cấu hình.' }, { status: 503 });
    let running = Math.random() * total;
    const prizeIndex = weights.findIndex(weight => (running -= weight) < 0);
    const prize = settings.prizes[prizeIndex];
    const user = db.getUserById(userId);
    const result = db.recordLuckyWheelSpin({
      id: randomUUID(), userId, userName: user?.name || user?.phone || 'Độc giả', userPhone: user?.phone,
      userEmail: user?.email, spinType, costCoins: spinType === 'coins' ? Math.max(0, settings.spinCostCoins) : 0,
      prizeId: prize.id, prizeLabel: prize.label, prizeSublabel: prize.sublabel, prizeIcon: prize.icon, prizeType: prize.type,
      prizeValue: prize.value, createdAt: new Date().toISOString(),
    });
    if (result.status === 'insufficient') return NextResponse.json({
      success: false, insufficientBalance: true, balance: result.balance, message: 'Số dư không đủ để quay thưởng.',
    }, { status: 400 });
    if (result.status === 'used') return NextResponse.json({
      success: false, needCoins: true, message: 'Hôm nay bạn đã dùng lượt quay miễn phí.',
    }, { status: 409 });
    const { weight, ...publicPrize } = prize;
    return NextResponse.json({
      success: true, prizeIndex, prize: publicPrize, spinType, newBalance: result.balance,
      isVip: Boolean(result.vipUntil && Date.parse(result.vipUntil) > Date.now()), vipUntil: result.vipUntil,
    });
  } catch {
    return NextResponse.json({ success: false, message: 'Chưa lưu được lượt quay. Vui lòng thử lại.' }, { status: 503 });
  }
}
