import { timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { hasReaderLoginCredential } from '@/backend/auth/legacy-reader';
import { paidGuestGmailEnabled, paidGuestGmailRequired } from '@/backend/auth/paid-guest-access';
import { readerView, setReaderSession } from '@/backend/auth/reader-session';
import { db } from '@/backend/repositories/db';

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  if (body?.mode === 'register') {
    return NextResponse.json({ success: false, message: 'Đăng ký tài khoản mới bằng mã xác minh email.' }, { status: 410 });
  }
  const identifier = typeof body?.phone === 'string' ? body.phone.trim().replace(/\s+/g, '') : '';
  const pin = typeof body?.pin === 'string' ? body.pin : '';
  if (!identifier || identifier.length > 100 || !pin || pin.length > 100) {
    return NextResponse.json({ success: false, message: 'Vui lòng nhập tài khoản và mật khẩu cũ.' }, { status: 400 });
  }
  try {
    if (paidGuestGmailEnabled() && db.getPaidGuestId(identifier)) return paidGuestGmailRequired();
    const user = db.getUserByPhone(identifier);
    if (user && (db.getCanonicalReaderId(user.id) !== user.id || (user.hasVerifiedContact && !hasReaderLoginCredential(user.pin)))) {
      return NextResponse.json({ success: false, message: 'Dùng mã email để đăng nhập tài khoản này.' }, { status: 400 });
    }
    const provided = Buffer.from(pin);
    const expected = Buffer.from(user?.pin || '');
    if (!user || provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
      await new Promise(resolve => setTimeout(resolve, 400));
      return NextResponse.json({ success: false, message: 'Tài khoản hoặc mật khẩu cũ không chính xác.' }, { status: 401 });
    }
    const response = NextResponse.json({
      success: true,
      user: readerView(user),
      wallet: { balance: db.getWallet(user.id).balance },
    });
    setReaderSession(response, user.id, false, req.nextUrl.protocol === 'https:');
    return response;
  } catch {
    return NextResponse.json({ success: false, message: 'Chưa đăng nhập được, vui lòng thử lại.' }, { status: 503 });
  }
}
