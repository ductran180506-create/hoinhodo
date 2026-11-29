import { NextRequest, NextResponse } from 'next/server';
import { readerView } from '@/backend/auth/reader-session';
import { getAuthenticatedUserId, getGmailAuthenticatedUserId } from '@/backend/auth/user-auth';
import { googleReaderEnabled } from '@/backend/auth/google-reader';
import { paidGuestGmailEnabled, requiresPaidGuestGmail } from '@/backend/auth/paid-guest-access';
import { db } from '@/backend/repositories/db';
import { getApprovedGmailLink } from '@/backend/repositories/paid-guest-gmail';
import { readerEmailEnabled } from './reader-contact.controller';

const hint = (value: unknown) => typeof value === 'string' && value.length > 0 && value.length <= 100 ? value : undefined;

export async function POST(req: NextRequest) {
  const options = { googleEnabled: googleReaderEnabled(req), emailEnabled: readerEmailEnabled(), recoveryEnabled: paidGuestGmailEnabled() };
  const respond = (payload: object) => NextResponse.json({ ...options, ...payload }, { headers: { 'Cache-Control': 'no-store' } });
  try {
    const id = getAuthenticatedUserId(req);
    const user = id ? db.getUserById(id) : undefined;
    if (user) {
      if (requiresPaidGuestGmail(req, user.id)) return respond({ requiresGmail: true });
      const verifiedEmail = getGmailAuthenticatedUserId(req) === user.id ? await getApprovedGmailLink(user.id) : undefined;
      return respond({ user: readerView(user, verifiedEmail), balance: db.getWallet(user.id).balance });
    }

    const body = await req.json().catch(() => null);
    const deviceId = hint(body?.deviceId);
    const orderCode = hint(body?.orderCode);
    const savedUser = hint(body?.userId);
    const requiresGmail = options.recoveryEnabled && Boolean(deviceId || orderCode || savedUser)
      && Boolean(db.getPaidGuestFromDevice(deviceId, orderCode, savedUser));
    return respond({ requiresGmail });
  } catch {
    return NextResponse.json({ ...options, message: 'Chưa kiểm tra được phiên đăng nhập.' }, { status: 503 });
  }
}
