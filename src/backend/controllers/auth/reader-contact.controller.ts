import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { readerView, setReaderSession } from '@/backend/auth/reader-session';
import { paidGuestGmailEnabled } from '@/backend/auth/paid-guest-access';
import { db } from '@/backend/repositories/db';
import { invalidateReaderEmailCode, issueReaderEmailCode, signInVerifiedReader, consumeReaderEmailCode } from '@/backend/repositories/reader-identities';
import { createGmailCode, hashGmailCode, normalizeGmail, normalizeReaderEmail, sendGmailCode } from '@/backend/services/gmail-verification';

export function readerEmailEnabled() {
  return Boolean(process.env.ADMIN_SECRET_KEY?.trim() && process.env.GMAIL_USER?.trim() && process.env.GMAIL_APP_PASSWORD?.trim());
}

export async function POST(req: NextRequest) {
  if (!readerEmailEnabled()) return NextResponse.json({ message: 'Gửi mã email chưa được bật.' }, { status: 503 });
  const body = await req.json().catch(() => null);
  try {
    if (body?.action === 'send') {
      const email = normalizeReaderEmail(body.email);
      if (!email || (body.intent !== 'login' && body.intent !== 'register')) {
        return NextResponse.json({ message: 'Vui lòng nhập địa chỉ email hợp lệ.' }, { status: 400 });
      }
      const id = randomUUID();
      const code = createGmailCode();
      if (!await issueReaderEmailCode(id, email, body.intent, hashGmailCode(id, code))) {
        return NextResponse.json({ message: 'Bạn đã yêu cầu mã gần đây. Vui lòng thử lại sau.' }, { status: 429 });
      }
      try {
        await sendGmailCode(email, code);
      } catch {
        await invalidateReaderEmailCode(id);
        return NextResponse.json({ message: 'Chưa gửi được mã email. Vui lòng thử lại sau.' }, { status: 503 });
      }
      return NextResponse.json({ success: true, challengeId: id });
    }
    if (body?.action !== 'verify' || typeof body.challengeId !== 'string' || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(body.challengeId)
      || typeof body.code !== 'string' || !/^\d{6}$/.test(body.code)) {
      return NextResponse.json({ message: 'Mã xác minh không hợp lệ.' }, { status: 400 });
    }
    const confirmed = await consumeReaderEmailCode(body.challengeId, hashGmailCode(body.challengeId, body.code));
    if (!confirmed?.email || !confirmed.intent) {
      return NextResponse.json({ message: 'Mã xác minh không đúng hoặc đã hết hạn.' }, { status: 400 });
    }
    const account = await signInVerifiedReader(confirmed.email, confirmed.intent);
    if (!account.userId) {
      return NextResponse.json({
        message: account.status === 'review' ? 'Yêu cầu khôi phục đang chờ admin đối soát.'
          : account.status === 'conflict' ? 'Email này có hai hồ sơ cần admin đối chiếu. Dữ liệu cũ vẫn được lưu.' : 'Email này chưa đăng ký.',
        requiresGmail: account.status === 'review',
        canRequestRecovery: account.status === 'unlinked' && paidGuestGmailEnabled() && Boolean(normalizeGmail(confirmed.email)),
      }, { status: 409 });
    }
    db.refreshState();
    const user = db.getUserById(account.userId);
    if (!user) return NextResponse.json({ message: 'Chưa tải được tài khoản, vui lòng thử lại.' }, { status: 503 });
    const response = NextResponse.json({ success: true, user: readerView(user, confirmed.email), balance: db.getWallet(user.id).balance });
    setReaderSession(response, user.id, Boolean(account.restored), req.nextUrl.protocol === 'https:');
    return response;
  } catch {
    return NextResponse.json({ message: 'Chưa xử lý được xác minh email. Vui lòng thử lại sau.' }, { status: 503 });
  }
}
