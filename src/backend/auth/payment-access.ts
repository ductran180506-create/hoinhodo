import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUserId } from '@/backend/auth/user-auth';
import { paidGuestGmailRequired, requiresPaidGuestGmail } from '@/backend/auth/paid-guest-access';
import { db } from '@/backend/repositories/db';

export function paymentResponse(payload: object, status = 200) {
  return NextResponse.json(payload, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

export function requirePaymentReader(req: NextRequest, requestedId?: unknown) {
  const userId = getAuthenticatedUserId(req);
  if (!userId || !db.getUserById(userId)) {
    return { response: paymentResponse({ success: false, message: 'Vui lòng đăng nhập.' }, 401) };
  }
  if (requestedId != null && (typeof requestedId !== 'string' || db.getCanonicalReaderId(requestedId) !== userId)) {
    return { response: paymentResponse({ success: false, message: 'Phiên đăng nhập không khớp tài khoản.' }, 403) };
  }
  if (requiresPaidGuestGmail(req, userId)) return { response: paidGuestGmailRequired() };
  return { userId };
}
