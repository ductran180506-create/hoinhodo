import { NextRequest, NextResponse } from 'next/server';
import { paidGuestGmailRequired, requiresPaidGuestGmail } from '@/backend/auth/paid-guest-access';
import { getAuthenticatedUserId } from '@/backend/auth/user-auth';
import { isSqlWriteConflict } from '@/backend/lib/mssql';
import { db } from '@/backend/repositories/db';
import { timeUntilVietnamMidnight, vietnamDay } from '@/backend/services/vietnam-calendar';

const rewards = [1, 1, 2, 2, 2, 2, 5];

export async function GET(req: NextRequest) {
  const userId = req.nextUrl.searchParams.get('userId');
  if (userId && requiresPaidGuestGmail(req, userId)) return paidGuestGmailRequired();
  const now = Date.now();
  const todayStr = vietnamDay(now);
  const yesterday = vietnamDay(now, -1);
  const current = userId ? db.getCheckin(userId, todayStr) : undefined;
  const previous = userId ? db.getCheckin(userId, yesterday) : undefined;
  const streak = current?.streak ?? (previous && previous.streak < rewards.length ? previous.streak : 0);
  return NextResponse.json({
    success: true, isGuest: !userId, canCheckIn: !current, todayStr, streak, rewards,
    lastCheckInDate: current?.day ?? previous?.day ?? null,
    nextReward: rewards[streak % rewards.length], timeLeftMs: timeUntilVietnamMidnight(now),
  });
}

const alreadyChecked = () => NextResponse.json({
  success: false, alreadyChecked: true, message: 'Hôm nay bạn đã nhận quà rồi.',
}, { status: 409 });

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const userId = body?.userId;
  if (typeof userId === 'string' && requiresPaidGuestGmail(req, userId)) return paidGuestGmailRequired();
  if (typeof userId !== 'string' || !userId || getAuthenticatedUserId(req) !== userId) {
    return NextResponse.json({ success: false, message: 'Vui lòng đăng nhập để điểm danh.' }, { status: 401 });
  }
  const now = Date.now();
  const day = vietnamDay(now);
  try {
    if (db.getCheckin(userId, day)) return alreadyChecked();
    const previous = db.getCheckin(userId, vietnamDay(now, -1));
    const newStreak = (previous?.streak ?? 0) % rewards.length + 1;
    const reward = rewards[newStreak - 1];
    const newBalance = db.recordCheckin(userId, day, newStreak, reward);
    if (newBalance === undefined) return alreadyChecked();
    return NextResponse.json({
      success: true, reward, newStreak, newBalance, isDay7Jackpot: newStreak === rewards.length,
      message: `Điểm danh ngày ${newStreak} thành công, nhận ${reward} Điểm.`,
    });
  } catch (error) {
    if (isSqlWriteConflict(error) && db.getCheckin(userId, day)) return alreadyChecked();
    return NextResponse.json({ success: false, message: 'Chưa lưu được điểm danh. Vui lòng thử lại.' }, { status: 503 });
  }
}
