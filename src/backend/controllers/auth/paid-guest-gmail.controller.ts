import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { paidGuestGmailEnabled } from '@/backend/auth/paid-guest-access';
import { generateGmailSessionToken } from '@/backend/auth/user-auth';
import { db } from '@/backend/repositories/db';
import { invalidateGmailChallenge, saveGmailChallenge, consumeGmailChallenge, type ClaimDetails } from '@/backend/repositories/paid-guest-gmail';
import { createGmailCode, hashGmailCode, normalizeGmail, sendGmailCode } from '@/backend/services/gmail-verification';

const invalidCode = 'Mã xác minh không đúng hoặc đã hết hạn.';

function claimDetails(body: Record<string, unknown>): ClaimDetails | null {
  const orderCode = typeof body.orderCode === 'string' ? body.orderCode.trim() : '';
  const bankReference = typeof body.bankReference === 'string' ? body.bankReference.trim() : '';
  const amountVnd = body.amountVnd;
  const transferDate = body.transferDate;
  if (!orderCode || orderCode.length > 100 || !bankReference || bankReference.length > 100
    || /[\u0000-\u001f\u007f]/.test(orderCode + bankReference)
    || typeof amountVnd !== 'number' || !Number.isInteger(amountVnd) || amountVnd <= 0 || amountVnd > 2_147_483_647
    || typeof transferDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(transferDate)) return null;

  const date = new Date(`${transferDate}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== transferDate || date.getUTCFullYear() < 2000) return null;
  return { orderCode, bankReference, amountVnd, transferDate };
}

export async function GET() {
  return NextResponse.json({ enabled: paidGuestGmailEnabled() }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: NextRequest) {
  if (!paidGuestGmailEnabled()) return NextResponse.json({ message: 'Xác minh Gmail chưa được bật.' }, { status: 503 });
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') return NextResponse.json({ message: 'Dữ liệu không hợp lệ.' }, { status: 400 });

  try {
    if (body.action === 'send') {
      const email = normalizeGmail(body.email);
      if (!email || (body.kind !== 'claim' && body.kind !== 'login')) {
        return NextResponse.json({ message: 'Vui lòng nhập địa chỉ Gmail hợp lệ.' }, { status: 400 });
      }
      const claim = body.kind === 'claim' ? claimDetails(body) : null;
      if (body.kind === 'claim' && !claim) {
        return NextResponse.json({ message: 'Vui lòng kiểm tra mã đơn, mã giao dịch, số tiền và ngày chuyển khoản.' }, { status: 400 });
      }
      const id = randomUUID();
      const code = createGmailCode();
      const issued = await saveGmailChallenge({ id, email, codeHash: hashGmailCode(id, code), claim: claim ?? undefined });
      if (!issued) return NextResponse.json({ message: 'Bạn đã yêu cầu mã gần đây. Vui lòng đợi rồi thử lại.' }, { status: 429 });
      try {
        await sendGmailCode(email, code);
      } catch {
        await invalidateGmailChallenge(id);
        return NextResponse.json({ message: 'Chưa gửi được mã Gmail. Vui lòng thử lại sau.' }, { status: 503 });
      }
      return NextResponse.json({ success: true, challengeId: id });
    }

    if (body.action !== 'verify' || typeof body.challengeId !== 'string' || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(body.challengeId)
      || typeof body.code !== 'string' || !/^\d{6}$/.test(body.code)) {
      return NextResponse.json({ message: invalidCode }, { status: 400 });
    }
    const result = await consumeGmailChallenge(body.challengeId, hashGmailCode(body.challengeId, body.code));
    if (!result || result.status === 'invalid') return NextResponse.json({ message: invalidCode }, { status: 400 });
    if (result.status !== 'approved' || !result.userId || !result.email) {
      return NextResponse.json({ success: true, status: result.status });
    }
    const user = db.getUserById(result.userId);
    if (!user) {
      return NextResponse.json({ message: 'Chưa tìm thấy hồ sơ đã liên kết. Vui lòng liên hệ hỗ trợ.' }, { status: 409 });
    }
    const response = NextResponse.json({
      success: true,
      status: 'approved',
      user: {
        id: user.id,
        email: result.email,
        phone: user.phone && user.phone !== user.id ? user.phone : '',
        name: user.name && user.name !== user.id ? user.name : result.email.split('@')[0],
        isVip: db.isVip(user.id),
        vipUntil: user.vipUntil,
      },
    });
    response.cookies.set('user_session', generateGmailSessionToken(user.id), {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 30 * 24 * 60 * 60,
    });
    return response;
  } catch {
    return NextResponse.json({ message: 'Chưa xử lý được xác minh Gmail. Vui lòng thử lại sau.' }, { status: 503 });
  }
}

export async function DELETE() {
  const response = NextResponse.json({ success: true });
  response.cookies.set('user_session', '', { httpOnly: true, path: '/', maxAge: 0 });
  return response;
}
